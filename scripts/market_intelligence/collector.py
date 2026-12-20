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
from urllib.parse import urlparse

import requests
from supabase import create_client

ROOT = Path(__file__).resolve().parents[2]
CATALOG_URL = "https://raw.githubusercontent.com/irmosaka/apple-to-apple/main/data/products.json"
DIGIKALA_MCP_URL = os.getenv("DIGIKALA_MCP_URL", "").strip()
TOROB_API_BASE = os.getenv("TOROB_API_BASE", "https://api.torob.com").rstrip("/")
MODE = os.getenv("COLLECT_MODE", "both")
HEADERS = {"User-Agent": "AV-Market-Intelligence/1.0 (+scheduled market research)", "Accept": "application/json"}
S = requests.Session()
S.headers.update(HEADERS)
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
            "own_brand": str(p.get("type") or "").lower() == "own" or str(p.get("brand") or "").lower() in ("اسنوا", "دوو", "snowa", "daewoo"),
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
            if amount:
                SB.table("market_price_observations").insert({
                    "product_id": row["id"], "source": "legacy_catalog",
                    "amount_raw": old_price, "currency": "IRT", "amount_rial": amount,
                    "availability": "unknown", "source_url": p.get("digikalaUrl"),
                    "observed_at": p.get("lastPriceUpdate") or now_iso(), "batch_id": BATCH,
                    "raw_payload": {"legacy_id": p.get("id"), "note": "Imported catalog snapshot; not a live observation"}
                }).execute()
    return count


def model_from_title(title: str) -> str | None:
    # Preserve model-code candidates, but do not use fuzzy text as an automatic marketplace match.
    matches = re.findall(r"(?<!\w)[A-Z]{1,5}[-/]?[A-Z0-9]{2,12}(?!\w)", title.upper())
    return matches[-1] if matches else None


def mcp_call(tool: str, args: dict) -> dict:
    if not DIGIKALA_MCP_URL:
        raise RuntimeError("DIGIKALA_MCP_URL secret is not configured")
    payload = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": tool, "arguments": args}}
    r = S.post(DIGIKALA_MCP_URL, json=payload, headers={"Accept": "application/json, text/event-stream"}, timeout=60)
    if r.status_code == 429:
        raise RuntimeError("Digikala MCP rate limited (429)")
    r.raise_for_status()
    body = None
    for line in r.text.splitlines():
        if line.startswith("data: "):
            try: body = json.loads(line[6:])
            except json.JSONDecodeError: pass
    if body is None:
        body = r.json()
    if body.get("error"):
        raise RuntimeError(str(body["error"]))
    result = body.get("result") or {}
    if result.get("isError"):
        raise RuntimeError((result.get("content") or [{}])[0].get("text", "MCP error"))
    txt = (result.get("content") or [{}])[0].get("text")
    if not txt:
        raise RuntimeError("Empty Digikala MCP response")
    return json.loads(txt)


def collect_digikala(products: list[dict]) -> tuple[int, int]:
    inserted = failed = 0
    for p in products:
        url = p.get("digikala_url")
        pid = p.get("digikala_product_id") or dkp_id(url)
        if not pid:
            continue
        try:
            chart = mcp_call("product_price_chart", {"id": int(pid)})
            amount = chart.get("current_price_toman") if isinstance(chart, dict) else None
            if not amount:
                details = mcp_call("product_details", {"id": int(pid), "include_specs": False, "include_comments": 0})
                amount = details.get("price_toman") or details.get("price")
            amount_rial = rial(amount, "IRT")
            if amount_rial:
                SB.table("market_price_observations").insert({
                    "product_id": p["id"], "source": "digikala", "amount_raw": amount,
                    "currency": "IRT", "amount_rial": amount_rial, "availability": "available",
                    "source_url": url, "observed_at": now_iso(), "batch_id": BATCH,
                    "raw_payload": {"product_id": pid, "price_chart": chart}
                }).execute()
                inserted += 1
            else:
                failed += 1
            time.sleep(3)
        except Exception as e:
            failed += 1
            print(f"[digikala] {p.get('name')}: {e}", file=sys.stderr)
            time.sleep(8)
    return inserted, failed


def torob_search(query: str) -> dict:
    r = S.get(f"{TOROB_API_BASE}/v4/base-product/search/", params={"q": query, "page": 0}, timeout=25)
    r.raise_for_status()
    return r.json()


def collect_torob(products: list[dict]) -> tuple[int, int]:
    inserted = failed = 0
    for p in products:
        query = " ".join(x for x in [p.get("brand"), p.get("model"), p.get("name")] if x)
        try:
            data = torob_search(query[:180])
            results = data.get("results") or []
            target = norm(p.get("model") or p.get("name"))
            candidates = []
            for item in results:
                title = item.get("title") or item.get("name") or ""
                score = 1.0 if target and target in norm(title) else 0.0
                model = p.get("model")
                if model and norm(model) in norm(title): score = max(score, 0.98)
                if score >= 0.98 and item.get("prk") and item.get("search_id"):
                    candidates.append((score, item))
            if not candidates:
                # Search result is retained in run logs only; no speculative product link or price write.
                failed += 1
                time.sleep(2)
                continue
            item = candidates[0][1]
            detail_url = f"{TOROB_API_BASE}/v4/base-product/details/"
            d = S.get(detail_url, params={"prk": item["prk"], "search_id": item["search_id"]}, timeout=25)
            d.raise_for_status()
            detail = d.json()
            offers = detail.get("offers") or detail.get("shops") or detail.get("products") or []
            if isinstance(offers, dict): offers = [offers]
            written = 0
            for offer in offers:
                amount = offer.get("price") or offer.get("price_text") or offer.get("price_toman") or offer.get("price_value")
                if isinstance(amount, str): amount = re.sub(r"[^0-9]", "", amount)
                amount_rial = rial(amount, "IRT")
                if not amount_rial: continue
                SB.table("market_price_observations").insert({
                    "product_id": p["id"], "source": "torob", "seller_name": offer.get("shop_name") or offer.get("shop"),
                    "amount_raw": amount, "currency": "IRT", "amount_rial": amount_rial,
                    "availability": "available", "source_url": offer.get("url") or item.get("url"),
                    "observed_at": now_iso(), "batch_id": BATCH,
                    "raw_payload": {"search_item": item, "offer": offer}
                }).execute()
                inserted += 1; written += 1
            if not written: failed += 1
            time.sleep(3)
        except Exception as e:
            failed += 1
            print(f"[torob] {p.get('name')}: {e}", file=sys.stderr)
            time.sleep(6)
    return inserted, failed


def main():
    run_id = str(uuid.uuid4())
    start = now_iso()
    selected = MODE if MODE in {"both", "digikala", "torob", "catalog"} else "both"
    SB.table("market_ingestion_runs").insert({"id": run_id, "source": "catalog_import" if selected == "catalog" else "digikala" if selected == "digikala" else "torob" if selected == "torob" else "digikala", "status": "running", "started_at": start, "details": {"mode": selected, "batch_id": BATCH}}).execute()
    try:
        imported = import_catalog()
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
            "details": {"mode": selected, "catalog_products_imported": imported, "batch_id": BATCH}
        }).eq("id", run_id).execute()
        if status == "failed": raise SystemExit(1)
    except Exception as e:
        SB.table("market_ingestion_runs").update({"status": "failed", "finished_at": now_iso(), "error_summary": str(e)[:1500]}).eq("id", run_id).execute()
        raise


if __name__ == "__main__":
    main()
