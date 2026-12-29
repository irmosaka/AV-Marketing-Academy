"""Scheduled, append-only price collection for the AV product catalog."""
from __future__ import annotations

import json
import os
import re
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from supabase import create_client

ROOT = Path(__file__).resolve().parents[2]
CATALOG_URL = "https://raw.githubusercontent.com/irmosaka/apple-to-apple/main/data/products.json"
TOROB_API_BASE = (os.getenv("TOROB_API_BASE") or "https://api.torob.com").strip().rstrip("/")
MODE = os.getenv("COLLECT_MODE", "both")
HEADERS = {"User-Agent": "AV-Market-Intelligence/1.0 (+scheduled market research)", "Accept": "application/json"}
S = requests.Session()
S.headers.update(HEADERS)
MARKET_HTTP_PROXY = os.getenv("MARKET_HTTP_PROXY", "").strip()
if MARKET_HTTP_PROXY:
    S.proxies.update({"http": MARKET_HTTP_PROXY, "https": MARKET_HTTP_PROXY})
retry = Retry(total=4, connect=3, read=3, status=4, backoff_factor=1.5, status_forcelist=(429, 500, 502, 503, 504), allowed_methods=frozenset(["GET"]))
adapter = HTTPAdapter(max_retries=retry, pool_connections=8, pool_maxsize=8)
S.mount("https://", adapter)
SB = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
BATCH = str(uuid.uuid4())


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def norm(s: Any) -> str:
    s = str(s or "").lower()
    return re.sub(r"[^\w\d]+", "", s, flags=re.UNICODE)


def category_of(p: dict) -> str | None:
    raw = str(p.get("category") or "").strip().lower()
    name = str(p.get("name") or "").lower()
    text = raw + " " + name
    if "تلویزیون" in text or "tv" == raw:
        return "tv"
    if any(x in text for x in ["مانیتور", "monitor"]):
        return "monitor"
    if any(x in text for x in ["ساندبار", "soundbar", "اسپیکر", "بلندگو", "speaker", "audio", "صوت"]):
        return "audio"
    if any(x in text for x in ["اندروید باکس", "tv box", "گیرنده", "پخش کننده", "دیجیتال"]):
        return "digital"
    return None


def dkp_id(url: str | None) -> str | None:
    m = re.search(r"dkp-(\d+)", str(url or ""), re.I)
    return m.group(1) if m else None


def positive_amount(amount: Any) -> int | None:
    """Return a positive source amount without changing its currency or scale."""
    try:
        value = int(float(amount))
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def import_catalog() -> int:
    response = S.get(CATALOG_URL, timeout=30)
    response.raise_for_status()
    data = response.json()
    count = 0
    for p in data.get("products", []):
        category = category_of(p)
        if category not in {"tv", "audio", "monitor", "digital"}:
            continue
        name = str(p.get("name") or "").strip()
        if not name:
            continue
        key = str(p.get("id") or norm(name))
        features = p.get("features") if isinstance(p.get("features"), dict) else {}
        payload = {
            "source_key": "apple-to-apple:" + key,
            "name": name,
            "brand": p.get("brand"),
            "model": model_from_title(name),
            "category": category,
            "product_type": p.get("category"),
            "own_brand": str(p.get("brand") or "").strip().lower() in ("اسنوا", "دوو", "snowa", "daewoo"),
            "image_url": p.get("image"),
            "digikala_url": p.get("digikalaUrl"),
            "digikala_product_id": dkp_id(p.get("digikalaUrl")),
            "features": features,
            "metadata": {"catalog_source": "apple-to-apple", "legacy_id": p.get("id"), "last_price_update": p.get("lastPriceUpdate")}
        }
        res = SB.table("market_products").upsert(payload, on_conflict="source_key").execute()
        row = (res.data or [None])[0]
        if row:
            count += 1
            old_price = p.get("price")
            amount = positive_amount(old_price)
            if amount and p.get("lastPriceUpdate"):
                existing = SB.table("market_price_observations").select("id").eq("product_id", row["id"]).eq("source", "legacy_catalog").eq("observed_at", p["lastPriceUpdate"]).limit(1).execute().data
                if not existing:
                    SB.table("market_price_observations").insert({
                        "product_id": row["id"], "source": "legacy_catalog",
                        "amount_raw": old_price, "currency": "IRT", "amount_toman": amount,
                        "availability": "unknown", "source_url": p.get("digikalaUrl"),
                        "observed_at": p["lastPriceUpdate"], "batch_id": BATCH,
                        "raw_payload": {"legacy_id": p.get("id"), "note": "Imported catalog snapshot; not a live observation"}
                    }).execute()
    # Bring the existing TV company/market price panel into the shared catalog.
    # Exact model + brand matching only; no speculative fuzzy product linking.
    try:
        legacy = SB.table("price_products").select("id,model,size,technology,price_brands(name),price_entries(list_type,amount,updated_at)").execute().data or []
        current = SB.table("market_products").select("id,brand,model,category").eq("category", "tv").execute().data or []
        index = {(norm(x.get("brand")), norm(x.get("model"))): x for x in current if x.get("brand") and x.get("model")}
        for item in legacy:
            brand_obj = item.get("price_brands") or {}
            brand = brand_obj.get("name") if isinstance(brand_obj, dict) else None
            model = item.get("model")
            key = (norm(brand), norm(model))
            product = index.get(key)
            if not product:
                result = SB.table("market_products").upsert({
                    "source_key": "price-products:" + str(item["id"]),
                    "name": (str(brand or "") + " " + str(model or "")).strip(),
                    "brand": brand, "model": model, "category": "tv",
                    "product_type": item.get("technology"), "technology": item.get("technology"),
                    "metadata": {"catalog_source": "existing_price_panel", "legacy_product_id": item["id"]}
                }, on_conflict="source_key").execute()
                product = (result.data or [None])[0]
                if product:
                    index[key] = product
            if not product:
                continue
            for entry in item.get("price_entries") or []:
                raw_amount = entry.get("amount")
                amount_rial = positive_amount(raw_amount)
                if not amount_rial:
                    continue
                source = "company" if entry.get("list_type") == "company" else "manual"
                observed = entry.get("updated_at") or now_iso()
                exists = SB.table("market_price_observations").select("id").eq("product_id", product["id"]).eq("source", source).eq("observed_at", observed).limit(1).execute().data
                if not exists:
                    SB.table("market_price_observations").insert({
                        "product_id": product["id"], "source": source,
                        "amount_raw": raw_amount, "currency": "IRR", "amount_rial": amount_rial,
                        "availability": "unknown", "observed_at": observed, "batch_id": BATCH,
                        "raw_payload": {"legacy_price_product_id": item["id"], "list_type": entry.get("list_type")}
                    }).execute()
    except Exception as e:
        raise RuntimeError(f"existing TV price panel import failed: {e}") from e
    return count


def model_from_title(title: str) -> str | None:
    # Preserve model-code candidates, but do not use fuzzy text as an automatic marketplace match.
    matches = re.findall(r"(?<![A-Z0-9])(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*[0-9])[A-Z0-9]+(?:-[A-Z0-9]+)?(?![A-Z0-9])", title.upper())
    return matches[-1] if matches else None


def digikala_product(product_id: str) -> dict:
    # Try the documented v2 product-detail route first; retain the older web route as fallback.
    urls = [
        f"https://api.digikala.com/v2/product/{product_id}/",
        f"https://api.digikala.com/v1/product/{product_id}/",
        f"https://api.digikala.com/product/v1/products/{product_id}/",
    ]
    errors = []
    for url in urls:
        try:
            r = S.get(url, timeout=30, allow_redirects=False)
            if r.status_code in (301, 302, 303, 307, 308):
                location = r.headers.get("Location")
                if not location:
                    errors.append(f"{url}: HTTP {r.status_code} without Location")
                    continue
                redirected = urljoin(url, location)
                if urlparse(redirected).netloc != "api.digikala.com":
                    errors.append(f"{url}: refused external redirect to {redirected}")
                    continue
                if redirected.rstrip("/") == url.rstrip("/"):
                    errors.append(f"{url}: HTTP {r.status_code} self-redirect")
                    continue
                r = S.get(redirected, timeout=30, allow_redirects=False)
                if r.status_code in (301, 302, 303, 307, 308):
                    errors.append(f"{url}: repeated HTTP {r.status_code} redirect")
                    continue
            r.raise_for_status()
            payload = r.json()
            if isinstance(payload, dict) and payload.get("data"):
                payload["_av_endpoint"] = r.url
                return payload
            errors.append(f"{url}: empty/unexpected JSON payload")
        except Exception as exc:
            errors.append(f"{url}: {exc}")
    raise RuntimeError(" | ".join(errors)[:1400])


def _dk_label(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, dict):
        for key in ("title_fa", "title", "name", "value", "label", "text"):
            if value.get(key) not in (None, ""):
                return _dk_label(value[key])
        return None
    if isinstance(value, list):
        parts = [_dk_label(x) for x in value]
        parts = [x for x in parts if x]
        return "، ".join(parts) if parts else None
    text = str(value).strip()
    return text or None


def digikala_features(product: dict, variant: dict, price_obj: dict) -> dict:
    features: dict[str, Any] = {}
    for key, label in (("title_fa", "عنوان دیجی‌کالا"), ("title", "عنوان دیجی‌کالا"),
                       ("brand", "برند دیجی‌کالا"), ("category", "دسته‌بندی دیجی‌کالا"),
                       ("description", "توضیحات دیجی‌کالا")):
        value = _dk_label(product.get(key))
        if value and label not in features:
            features[label] = value

    rating = product.get("rating") or product.get("rating_data") or {}
    if isinstance(rating, dict):
        rate = rating.get("rate") or rating.get("average_rate") or rating.get("rating")
        count = rating.get("count") or rating.get("rating_count") or rating.get("count_of_ratings")
        if rate is not None:
            try:
                rate_num = float(rate)
                features["امتیاز دیجی‌کالا"] = str(rate) + (" از ۵" if rate_num <= 5 else "")
            except (TypeError, ValueError):
                features["امتیاز دیجی‌کالا"] = str(rate)
        if count is not None:
            features["تعداد امتیازها"] = str(count)

    seller = variant.get("seller") or {}
    warranty = variant.get("warranty") or variant.get("warranty_info")
    seller_name = _dk_label(seller)
    warranty_name = _dk_label(warranty)
    if seller_name:
        features["فروشنده پیش‌فرض"] = seller_name
    if warranty_name:
        features["گارانتی"] = warranty_name
    discount = price_obj.get("discount_percent") or price_obj.get("discount")
    if discount not in (None, "", 0):
        features["درصد تخفیف"] = str(discount) + "٪"

    specs = product.get("specifications") or product.get("specs") or product.get("attributes") or []
    if isinstance(specs, dict):
        specs = specs.get("groups") or specs.get("specifications") or [specs]
    if isinstance(specs, list):
        for group in specs:
            if not isinstance(group, dict):
                continue
            attrs = group.get("attributes") or group.get("items") or group.get("specifications") or []
            if isinstance(attrs, dict):
                attrs = list(attrs.values())
            if not isinstance(attrs, list):
                continue
            for attr in attrs:
                if not isinstance(attr, dict):
                    continue
                name = _dk_label(attr.get("title") or attr.get("name") or attr.get("key"))
                value = _dk_label(attr.get("values") or attr.get("value") or attr.get("values_text"))
                if name and value:
                    features[name] = value

    for key, label in (("color", "رنگ"), ("size", "اندازه/سایز")):
        value = _dk_label(variant.get(key))
        if value:
            features[label] = value
    return features


def _dk_availability(variant: dict, product: dict) -> str:
    for obj in (variant, product):
        for key in ("marketable", "is_available", "available"):
            value = obj.get(key)
            if isinstance(value, bool):
                return "available" if value else "unavailable"
        status = str(obj.get("status") or obj.get("stock_status") or "").lower()
        if any(x in status for x in ("unavailable", "ناموجود", "out_of_stock")):
            return "unavailable"
        if any(x in status for x in ("available", "موجود", "marketable")):
            return "available"
    return "unknown"


def collect_digikala(products: list[dict]) -> tuple[int, int]:
    inserted = failed = 0
    for p in products:
        pid = p.get("digikala_product_id") or dkp_id(p.get("digikala_url"))
        if not pid:
            continue
        try:
            payload = digikala_product(str(pid))
            data = payload.get("data") or {}
            product = data.get("product") or data
            variant = product.get("default_variant") or {}
            price_obj = variant.get("price") or product.get("price") or {}
            amount = price_obj.get("selling_price") or price_obj.get("selling_price_rial")
            currency = "IRR"
            if amount is None and price_obj.get("selling_price_toman") is not None:
                amount, currency = price_obj.get("selling_price_toman"), "IRT"
            amount_value = positive_amount(amount)

            features = digikala_features(product, variant, price_obj)
            if features:
                existing = SB.table("market_products").select("features,metadata").eq("id", p["id"]).limit(1).execute().data or []
                old_features = (existing[0].get("features") or {}) if existing else {}
                old_metadata = (existing[0].get("metadata") or {}) if existing else {}
                merged = {**old_features, **features}
                image = product.get("images") or product.get("image") or {}
                if isinstance(image, list):
                    image = image[0] if image else {}
                image_url = _dk_label(image.get("url") or image.get("main_url")) if isinstance(image, dict) else None
                variants = product.get("variants") or []
                variant_preview = []
                if isinstance(variants, list):
                    for v in variants[:8]:
                        if isinstance(v, dict):
                            vp = v.get("price") or {}
                            variant_preview.append({
                                "id": v.get("id"),
                                "price_rial": vp.get("selling_price") if isinstance(vp, dict) else None,
                                "availability": _dk_availability(v, product),
                                "color": _dk_label(v.get("color")),
                                "seller": _dk_label(v.get("seller")),
                            })
                meta = {**old_metadata, "digikala_last_enriched_at": now_iso(),
                        "digikala_endpoint": payload.get("_av_endpoint"),
                        "digikala_variant_count": len(variants) if isinstance(variants, list) else None,
                        "digikala_variants_preview": variant_preview}
                update = {"features": merged, "metadata": meta}
                if image_url:
                    update["image_url"] = image_url
                SB.table("market_products").update(update).eq("id", p["id"]).execute()
                print(f"[digikala] enriched {p.get('name')}: {len(features)} feature fields", flush=True)

            if amount_value:
                seller = variant.get("seller") or {}
                seller_name = _dk_label(seller)
                availability = _dk_availability(variant, product)
                SB.table("market_price_observations").insert({
                    "product_id": p["id"], "source": "digikala", "seller_name": seller_name,
                    "amount_raw": amount, "currency": currency, "amount_toman": amount_value if currency == "IRT" else None, "amount_rial": amount_value if currency == "IRR" else None,
                    "availability": availability, "source_url": p.get("digikala_url"),
                    "observed_at": now_iso(), "batch_id": BATCH,
                    "raw_payload": {"product_id": pid, "variant_id": variant.get("id"),
                                    "price": price_obj, "endpoint": payload.get("_av_endpoint"),
                                    "availability": availability}
                }).execute()
                inserted += 1
            else:
                failed += 1
                print(f"[digikala] details fetched but no valid default-variant price for {pid}", file=sys.stderr)
            time.sleep(2.5)
        except Exception as e:
            failed += 1
            print(f"[digikala] {p.get('name')}: {e}", file=sys.stderr)
            time.sleep(6)
    return inserted, failed


def torob_search(query: str) -> dict:
    r = S.get(f"{TOROB_API_BASE}/v4/base-product/search/", params={"q": query, "page": 0, "size": 24, "sort": "popularity"}, timeout=25)
    r.raise_for_status()
    return r.json()


def collect_torob(products: list[dict]) -> tuple[int, int]:
    inserted = failed = 0
    for p in products:
        query = " ".join(x for x in [p.get("brand"), p.get("model"), p.get("name")] if x)
        try:
            data = torob_search(query[:180])
            results = data.get("results") or []
            model = norm(p.get("model"))
            title_norm = norm(p.get("name"))
            candidates = []
            for item in results:
                title = item.get("name") or item.get("title") or ""
                title_key = norm(title)
                # Require exact model code, or a near-exact title if no reliable model code exists.
                if model and model in title_key:
                    confidence = 0.99
                elif not model and title_key and (title_key in title_norm or title_norm in title_key):
                    confidence = 0.98
                else:
                    continue
                raw_price = item.get("price") or item.get("price_toman")
                price_toman = positive_amount(raw_price)
                if price_toman:
                    candidates.append((confidence, item, raw_price, price_toman))
            if not candidates:
                failed += 1
                print(f"[torob] no exact model/title match: {p.get('name')}", file=sys.stderr)
                time.sleep(2.5)
                continue
            candidates.sort(key=lambda x: x[3])
            confidence, item, raw_price, price_toman = candidates[0]
            source_url = item.get("web_url") or item.get("url") or item.get("more_info_url")
            external_id = str(item.get("prk") or item.get("id") or "")
            if external_id:
                SB.table("market_product_matches").upsert({
                    "product_id": p["id"], "source": "torob", "external_id": external_id,
                    "external_url": source_url, "external_title": item.get("name") or item.get("title"),
                    "match_method": "exact_model" if model else "reviewed_suggestion",
                    "confidence": confidence, "verified": False
                }, on_conflict="product_id,source").execute()
            SB.table("market_price_observations").insert({
                "product_id": p["id"], "source": "torob",
                "seller_name": item.get("shop_text") or item.get("shop_name"),
                "amount_raw": raw_price, "currency": "IRT", "amount_toman": price_toman,
                "availability": "available", "source_url": source_url,
                "observed_at": now_iso(), "batch_id": BATCH,
                "raw_payload": {"search_result": item, "match_confidence": confidence}
            }).execute()
            inserted += 1
            time.sleep(2.5)
        except Exception as e:
            failed += 1
            print(f"[torob] {p.get('name')}: {e}", file=sys.stderr)
            time.sleep(6)
    return inserted, failed


def ascii_digits(value: Any) -> str:
    table = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    return str(value or "").translate(table)


def price_from_text(value: Any) -> int | None:
    digits = re.sub(r"[^0-9]", "", ascii_digits(value))
    try:
        return int(digits) if digits else None
    except ValueError:
        return None


def brand_from_title(title: str) -> str | None:
    text = str(title or "").lower().replace("‌", " ")
    brands = [
        (("اسنوا", "snowa"), "اسنوا"), (("دوو", "daewoo"), "دوو"),
        (("سامسونگ", "samsung"), "سامسونگ"), (("ال جی", "ال‌جی", "lg"), "ال‌جی"),
        (("هایسنس", "hisense"), "هایسنس"), (("پاناسونیک", "panasonic"), "پاناسونیک"),
        (("سونی", "sony"), "سونی"), (("ایکس ویژن", "ایکس‌ویژن", "x.vision", "xvision"), "ایکس‌ویژن"),
        (("آیوا", "aiwa"), "آیوا"), (("تی سی ال", "تی‌سی‌ال", "tcl"), "تی‌سی‌ال"),
        (("جی پلاس", "جی‌پلاس", "gplus", "g-plus"), "جی‌پلاس"), (("جی وی سی", "جی‌وی‌سی", "jvc"), "جی‌وی‌سی"),
        (("توشیبا", "toshiba"), "توشیبا"), (("مکسن", "maxeon"), "مکسن"),
        (("دنای", "denay"), "دنای"), (("سام", "sam"), "سام")
    ]
    for keys, label in brands:
        if any(k in text for k in keys):
            return label
    return None


def product_for_snapshot(title: str, category: str, source: str, source_url: str | None) -> dict | None:
    brand = brand_from_title(title)
    model = model_from_title(title)
    dkp = dkp_id(source_url)
    product = None
    if dkp:
        found = SB.table("market_products").select("*").eq("digikala_product_id", dkp).limit(1).execute().data
        product = found[0] if found else None
    if not product and brand and model:
        found = SB.table("market_products").select("*").eq("brand", brand).eq("model", model).eq("category", category).limit(1).execute().data
        product = found[0] if found else None
    if not product:
        found = SB.table("market_products").select("*").eq("name", title).eq("category", category).limit(1).execute().data
        product = found[0] if found else None
    if product:
        return product
    size_match = re.search(r"(\\d{2,3})\\s*(?:اینچ|inch)", ascii_digits(title), re.I)
    size = int(size_match.group(1)) if size_match else None
    tech = "MiniLED" if re.search(r"mini\\s*led|miniled|مینی", title, re.I) else "OLED" if "oled" in title.lower() or "اولد" in title else "QLED" if "qled" in title.lower() or "کیو ال ای دی" in title else "LED" if "led" in title.lower() or "ال ای دی" in title else None
    source_key = "price-dashboard:" + source + ":" + (dkp or norm(title))
    payload = {
        "source_key": source_key, "name": title, "brand": brand, "model": model,
        "category": category, "own_brand": brand in ("اسنوا", "دوو"),
        "size_inches": size, "technology": tech, "digikala_url": source_url if dkp else None,
        "digikala_product_id": dkp, "metadata": {"catalog_source": "price-dashboard snapshot"}
    }
    result = SB.table("market_products").upsert(payload, on_conflict="source_key").execute()
    return (result.data or [None])[0]


def import_price_dashboard_snapshots() -> int:
    snapshots = [
        ("digikala", "tv", "2026-10-18", "https://raw.githubusercontent.com/irmosaka/price-dashboard/main/data/tv/digikala-2026-10-18.json"),
        ("torob", "tv", "2026-10-18", "https://raw.githubusercontent.com/irmosaka/price-dashboard/main/data/tv/torob-2026-10-18.json"),
        ("digikala", "monitor", "2026-08-22", "https://raw.githubusercontent.com/irmosaka/price-dashboard/main/data/it/digikala-2026-08-22.json"),
        ("digikala", "monitor", "2026-08-23", "https://raw.githubusercontent.com/irmosaka/price-dashboard/main/data/it/digikala-2026-08-23.json"),
        ("digikala", "monitor", "2026-08-24", "https://raw.githubusercontent.com/irmosaka/price-dashboard/main/data/it/digikala-2026-08-24.json"),
        ("digikala", "monitor", "2026-09-07", "https://raw.githubusercontent.com/irmosaka/price-dashboard/main/data/it/digikala-2026-09-07.json")
    ]
    inserted = 0
    errors = []
    for source, category, day, url in snapshots:
        try:
            response = S.get(url, timeout=60)
            response.raise_for_status()
            rows = response.json()
            observed = day + "T00:00:00+03:30"
            for row in rows:
                cards = []
                if source == "digikala":
                    title_keys = [k for k, v in row.items() if k.startswith("ellipsis-2") and isinstance(v, str) and len(v.strip()) > 5]
                    for title_key in title_keys:
                        suffix = title_key[len("ellipsis-2"):]
                        cards.append((row.get(title_key), row.get("flex" + suffix), row.get("block href" + suffix), row))
                else:
                    title = row.get("ProductCard_desktop_product-name__JwqeK")
                    price_text = row.get("ProductCard_desktop_product-price-text__y20OV")
                    link = row.get("ProductCard_desktop_productImageLink__fluSe href")
                    if title:
                        cards.append((title, price_text, link, row))
                for title, price_text, link, raw in cards:
                    if not title:
                        continue
                    if category == "monitor" and not any(w in title.lower() for w in ("مانیتور", "monitor")):
                        continue
                    if category == "tv" and "تلویزیون" not in title.lower() and "television" not in title.lower():
                        continue
                    amount = price_from_text(price_text)
                    amount_toman = positive_amount(amount)
                    if not amount_toman:
                        continue
                    product = product_for_snapshot(title, category, source, link)
                    if not product:
                        continue
                    exists = SB.table("market_price_observations").select("id").eq("product_id", product["id"]).eq("source", source).eq("observed_at", observed).limit(1).execute().data
                    if exists:
                        continue
                    SB.table("market_price_observations").insert({
                        "product_id": product["id"], "source": source, "amount_raw": amount,
                        "currency": "IRT", "amount_toman": amount_toman, "availability": "unknown",
                        "source_url": link, "observed_at": observed, "batch_id": BATCH,
                        "raw_payload": {"catalog_source": "price-dashboard", "snapshot_date": day, "raw_card": raw}
                    }).execute()
                    inserted += 1
        except Exception as e:
            errors.append(f"{source}/{category}/{day}: {e}")
            print(f"[price-dashboard snapshot] {source}/{category}/{day}: {e}", file=sys.stderr)
    return inserted, errors


def main():
    run_id = str(uuid.uuid4())
    start = now_iso()
    selected = MODE if MODE in {"both", "digikala", "torob", "catalog"} else "both"
    SB.table("market_ingestion_runs").insert({"id": run_id, "source": "catalog_import" if selected == "catalog" else selected, "status": "running", "started_at": start, "details": {"mode": selected, "batch_id": BATCH}}).execute()
    try:
        imported = import_catalog()
        snapshot_imported, snapshot_errors = import_price_dashboard_snapshots()
        rows = SB.table("market_products").select("id,name,brand,model,category,digikala_url,digikala_product_id,torob_url,active").eq("active", True).in_("category", ["tv", "audio", "monitor", "digital"]).execute().data or []
        total_inserted = total_failed = 0
        if selected in ("both", "digikala"):
            n, f = collect_digikala(rows); total_inserted += n; total_failed += f
        if selected in ("both", "torob"):
            n, f = collect_torob(rows); total_inserted += n; total_failed += f
        status = "success" if total_failed == 0 and not snapshot_errors else "partial" if total_inserted or imported or snapshot_imported else "failed"
        SB.table("market_ingestion_runs").update({
            "status": status, "finished_at": now_iso(), "products_attempted": len(rows),
            "observations_inserted": total_inserted, "products_failed": total_failed,
            "details": {"mode": selected, "catalog_products_imported": imported, "historical_snapshot_observations_imported": snapshot_imported, "historical_snapshot_errors": snapshot_errors, "batch_id": BATCH}
        }).eq("id", run_id).execute()
        print(f"[summary] mode={selected} catalog_products={imported} historical_observations={snapshot_imported} snapshot_errors={len(snapshot_errors)} live_observations={total_inserted} live_failures={total_failed} status={status}", flush=True)
        if status == "failed": raise SystemExit(1)
    except Exception as e:
        SB.table("market_ingestion_runs").update({"status": "failed", "finished_at": now_iso(), "error_summary": str(e)[:1500]}).eq("id", run_id).execute()
        raise


if __name__ == "__main__":
    main()
