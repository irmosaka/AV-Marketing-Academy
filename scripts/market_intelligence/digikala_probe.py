#!/usr/bin/env python3
"""Non-blocking smoke test for Digikala public product-detail endpoints.

Uses a known AV catalog item (Snowa 55SA710) and prints only field availability,
never the full upstream payload. No Supabase credentials are needed.
"""
from __future__ import annotations

import json
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

PRODUCT_ID = "21478361"
ENDPOINTS = (
    f"https://api.digikala.com/v2/product/{PRODUCT_ID}/",
    f"https://api.digikala.com/v1/product/{PRODUCT_ID}/",
    f"https://api.digikala.com/product/v1/products/{PRODUCT_ID}/",
)


def read_product(payload: dict) -> dict:
    data = payload.get("data") or {}
    return data.get("product") or data


def count_specs(product: dict) -> int:
    specs = product.get("specifications") or product.get("specs") or []
    if isinstance(specs, dict):
        specs = specs.get("groups") or specs.get("specifications") or []
    if not isinstance(specs, list):
        return 0
    total = 0
    for group in specs:
        if isinstance(group, dict):
            attrs = group.get("attributes") or group.get("items") or []
            total += len(attrs) if isinstance(attrs, list) else 0
    return total


def main() -> int:
    errors = []
    for endpoint in ENDPOINTS:
        req = Request(endpoint, headers={
            "User-Agent": "Mozilla/5.0 (compatible; AV-Market-Intelligence/1.0)",
            "Accept": "application/json",
        })
        try:
            with urlopen(req, timeout=20) as response:
                status = response.status
                payload = json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            location = exc.headers.get("Location") if exc.headers else None
            errors.append(f"{endpoint} -> HTTP {exc.code}" + (f" redirect={location}" if location else ""))
            print(f"[digikala-probe] {endpoint}: HTTP {exc.code}" + (f" redirect={location}" if location else ""))
            continue
        except (URLError, TimeoutError, json.JSONDecodeError) as exc:
            errors.append(f"{endpoint} -> {type(exc).__name__}: {exc}")
            print(f"[digikala-probe] {endpoint}: {type(exc).__name__}: {exc}")
            continue

        product = read_product(payload if isinstance(payload, dict) else {})
        variant = product.get("default_variant") or {}
        price = variant.get("price") or product.get("price") or {}
        title = product.get("title_fa") or product.get("title") or product.get("name")
        variants = product.get("variants") or []
        seller = variant.get("seller")
        rating = product.get("rating") or product.get("rating_data")
        specs = count_specs(product)
        has_price = isinstance(price, dict) and bool(price.get("selling_price") or price.get("selling_price_rial"))
        print(f"[digikala-probe] HTTP {status}; endpoint={endpoint}")
        print(f"[digikala-probe] title={'yes' if title else 'no'}; "
              f"price={'yes' if has_price else 'no'}; "
              f"spec_attributes={specs}; variants={len(variants) if isinstance(variants, list) else 0}; "
              f"seller={'yes' if seller else 'no'}; rating={'yes' if rating else 'no'}")
        if title or specs or has_price:
            return 0
        errors.append(f"{endpoint} -> JSON returned without expected product fields")

    print("[digikala-probe] No endpoint returned a recognizable product payload.")
    for error in errors:
        print("[digikala-probe] " + error)
    return 2


if __name__ == "__main__":
    sys.exit(main())
