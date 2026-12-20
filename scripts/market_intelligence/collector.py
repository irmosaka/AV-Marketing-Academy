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

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from supabase import create_client

ROOT = Path(__file__).resolve().parents[2]
CATALOG_URL = "https://raw.githubusercontent.com/irmosaka/apple-to-apple/main/data/products.json"
TOROB_API_BASE = os.getenv("TOROB_API_BASE", "https://api.torob.com").rstrip("/")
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


def rial(amount: Any, currency: str) -> int | None:
    try:
        n = int(float(amount))
    except (TypeError, ValueError):
        return None
    if n <= 0:
        return None
    return n * 10 if currency.upper() in ("IRT", "TOMAN", "تومان") else n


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
            amount = rial(old_price, "IRT")
            if amount and p.get("lastPriceUpdate"):
                existing = SB.table("market_price_observations").select("id").eq("product_id", row["id"]).eq("source", "legacy_catalog").eq("observed_at", p["lastPriceUpdate"]).limit(1).execute().data
                if not existing:
                    SB.table("market_price_observations").insert({
                        "product_id": row["id"], "source": "legacy_catalog",
                        "amount_raw": old_price, "currency": "IRT", "amount_rial": amount,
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
                amount_rial = rial(raw_amount, "IRR")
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
        print(f"[catalog] existing TV price panel import skipped: {e}", file=sys.stderr)
    return count


def model_from_title(title: str) -> str | None:
    # Preserve model-code candidates, but do not use fuzzy text as an automatic marketplace match.
    matches = re.findall(r"(?<![A-Z0-9])(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*[0-9])[A-Z0-9]+(?:-[A-Z0-9]+)?(?![A-Z0-9])", title.upper())
    return matches[-1] if matches else None


def digikala_product(product_id: str) -> dict:
    url = f"https://api.digikala.com/product/v1/products/{product_id}/"
    r = S.get(url, timeout=30)
    r.raise_for_status()
    return r.json()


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
            price_obj = variant.get("price") or {}
            # Digikala public product API reports monetary values in Rial.
            amount = price_obj.get("selling_price")
            amount_rial = rial(amount, "IRR")
            if amount_rial:
                SB.table("market_price_observations").insert({
                    "product_id": p["id"], "source": "digikala", "amount_raw": amount,
                    "currency": "IRR", "amount_rial": amount_rial, "availability": "available",
                    "source_url": p.get("digikala_url"), "observed_at": now_iso(), "batch_id": BATCH,
                    "raw_payload": {"product_id": pid, "variant_id": variant.get("id"), "price": price_obj}
                }).execute()
                inserted += 1
            else:
                failed += 1
                print(f"[digikala] no valid price in product payload for {pid}", file=sys.stderr)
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
                price_rial = rial(raw_price, "IRT")
                if price_rial:
                    candidates.append((confidence, item, raw_price, price_rial))
            if not candidates:
                failed += 1
                print(f"[torob] no exact model/title match: {p.get('name')}", file=sys.stderr)
                time.sleep(2.5)
                continue
            candidates.sort(key=lambda x: x[3])
            confidence, item, raw_price, price_rial = candidates[0]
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
                "amount_raw": raw_price, "currency": "IRT", "amount_rial": price_rial,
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
                    amount_rial = rial(amount, "IRT")
                    if not amount_rial:
                        continue
                    product = product_for_snapshot(title, category, source, link)
                    if not product:
                        continue
                    exists = SB.table("market_price_observations").select("id").eq("product_id", product["id"]).eq("source", source).eq("observed_at", observed).limit(1).execute().data
                    if exists:
                        continue
                    SB.table("market_price_observations").insert({
                        "product_id": product["id"], "source": source, "amount_raw": amount,
                        "currency": "IRT", "amount_rial": amount_rial, "availability": "unknown",
                        "source_url": link, "observed_at": observed, "batch_id": BATCH,
                        "raw_payload": {"catalog_source": "price-dashboard", "snapshot_date": day, "raw_card": raw}
                    }).execute()
                    inserted += 1
        except Exception as e:
            print(f"[price-dashboard snapshot] {source}/{category}/{day}: {e}", file=sys.stderr)
    return inserted


def main():
    run_id = str(uuid.uuid4())
    start = now_iso()
    selected = MODE if MODE in {"both", "digikala", "torob", "catalog"} else "both"
    SB.table("market_ingestion_runs").insert({"id": run_id, "source": "catalog_import" if selected == "catalog" else selected, "status": "running", "started_at": start, "details": {"mode": selected, "batch_id": BATCH}}).execute()
    try:
        imported = import_catalog()
        snapshot_imported = import_price_dashboard_snapshots()
        rows = SB.table("market_products").select("id,name,brand,model,category,digikala_url,digikala_product_id,torob_url,active").eq("active", True).in_("category", ["tv", "audio", "monitor", "digital"]).execute().data or []
        total_inserted = total_failed = 0
        if selected in ("both", "digikala"):
            n, f = collect_digikala(rows); total_inserted += n; total_failed += f
        if selected in ("both", "torob"):
            n, f = collect_torob(rows); total_inserted += n; total_failed += f
        status = "success" if total_failed == 0 else "partial" if total_inserted or imported else "failed"
        SB.table("market_ingestion_runs").update({
            "status": status, "finished_at": now_iso(), "products_attempted": len(rows),
            "observations_inserted": total_inserted, "products_failed": total_failed,
            "details": {"mode": selected, "catalog_products_imported": imported, "historical_snapshot_observations_imported": snapshot_imported, "batch_id": BATCH}
        }).eq("id", run_id).execute()
        if status == "failed": raise SystemExit(1)
    except Exception as e:
        SB.table("market_ingestion_runs").update({"status": "failed", "finished_at": now_iso(), "error_summary": str(e)[:1500]}).eq("id", run_id).execute()
        raise


if __name__ == "__main__":
    main()
