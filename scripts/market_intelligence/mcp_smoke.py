#!/usr/bin/env python3
"""Read-only live smoke tests for the three Iranian marketplace MCP servers.

Runs each upstream server as a local stdio subprocess. It does not write to Supabase,
does not persist credentials, and never treats fuzzy marketplace matches as confirmed SKUs.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime, timezone
from typing import Any

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SOURCES = {
    "digikala": {
        "package": "digikala-mcp==0.6.4",
        "command": "digikala-mcp",
        "env": "DIGIKALA_MCP_PROXY",
        "search_tool": "dk_search",
        "query": "تلویزیون",
        "version": "0.6.4",
    },
    "torob": {
        "package": "torob-mcp==0.2.4",
        "command": "torob-mcp",
        "env": "TOROB_MCP_PROXY",
        "search_tool": "tb_search",
        "query": "تلویزیون",
        "version": "0.2.4",
    },
    "technolife": {
        "package": "technolife-mcp==0.5.4",
        "command": "technolife-mcp",
        "env": "TECHNOLIFE_MCP_PROXY",
        "search_tool": "tl_search",
        "query": "تلویزیون",
        "version": "0.5.4",
    },
}

def compact_result(result: Any) -> dict[str, Any]:
    blocks = []
    for item in getattr(result, "content", []) or []:
        if getattr(item, "text", None):
            raw = item.text
            try:
                blocks.append(json.loads(raw))
            except (ValueError, TypeError):
                blocks.append({"text_preview": raw[:1200]})
    return {"isError": bool(getattr(result, "isError", False)), "content": blocks}

async def probe(name: str, query: str, timeout: int) -> dict[str, Any]:
    cfg = SOURCES[name]
    env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "UV_CACHE_DIR", "SSL_CERT_FILE", "SSL_CERT_DIR")}
    proxy = os.getenv(cfg["env"], "").strip()
    if proxy:
        env[cfg["env"]] = proxy
    params = StdioServerParameters(
        command="uvx",
        args=["--from", cfg["package"], cfg["command"]],
        env=env,
    )
    started = datetime.now(timezone.utc)
    record: dict[str, Any] = {
        "source": name, "package_version": cfg["version"], "query": query,
        "currency_from_upstream": "IRT", "currency_label": "Toman",
        "started_at": started.isoformat(), "status": "failed",
    }
    try:
        async with stdio_client(params) as (read, write):
            async with ClientSession(read, write) as session:
                await asyncio.wait_for(session.initialize(), timeout=timeout)
                tools = await asyncio.wait_for(session.list_tools(), timeout=timeout)
                tool_names = [t.name for t in tools.tools]
                record["tool_count"] = len(tool_names)
                record["search_tool_available"] = cfg["search_tool"] in tool_names
                if cfg["search_tool"] not in tool_names:
                    raise RuntimeError(f"Expected search tool {cfg['search_tool']} missing; tools={tool_names}")
                args = {"query": query}
                if name == "digikala":
                    args["in_stock_only"] = True
                if name == "torob":
                    args.update({"limit": 10, "page": 0, "available_only": True})
                if name == "technolife":
                    args.update({"limit": 10, "page": 0, "in_stock": True})
                result = await asyncio.wait_for(
                    session.call_tool(cfg["search_tool"], arguments=args), timeout=timeout
                )
                data = compact_result(result)
                record["is_error"] = data["isError"]
                record["result_preview"] = data["content"]
                products = []
                for block in data["content"]:
                    if isinstance(block, dict):
                        products.extend(block.get("products") or block.get("results") or [])
                record["result_count"] = len(products)
                record["sample_titles"] = [
                    str(p.get("title") or p.get("name") or p.get("title_fa") or "")[:180]
                    for p in products[:5] if isinstance(p, dict)
                ]
                if data["isError"]:
                    raise RuntimeError("Upstream MCP returned isError=true")
                record["status"] = "success" if products else "empty"
                if not products:
                    record["warning"] = "Request completed but returned no products; do not infer source outage."
    except asyncio.TimeoutError:
        record["error"] = f"Timed out after {timeout}s"
    except Exception as exc:
        record["error"] = f"{type(exc).__name__}: {str(exc)[:1200]}"
    record["finished_at"] = datetime.now(timezone.utc).isoformat()
    return record

async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sources", default="all", help="all or comma-separated: digikala,torob,technolife")
    parser.add_argument("--query", default="تلویزیون", help="Single query (backward-compatible)")
    parser.add_argument("--queries", default="", help="Comma-separated AV pilot queries")
    parser.add_argument("--timeout", type=int, default=90)
    parser.add_argument("--output", default="mcp-smoke-results.json")
    args = parser.parse_args()
    selected = list(SOURCES) if args.sources == "all" else [x.strip() for x in args.sources.split(",") if x.strip()]
    invalid = sorted(set(selected) - set(SOURCES))
    if invalid:
        parser.error("Unknown source(s): " + ", ".join(invalid))
    queries = [q.strip() for q in (args.queries or args.query).split(",") if q.strip()]
    results = []
    # Sequential calls per server reduce burst/rate-limit risk, especially on Torob.
    for name in selected:
        for query in queries:
            results.append(await probe(name, query, args.timeout))
    payload = {
        "schema_version": 1,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": "AV marketplace read-only smoke test; query-level results are not SKU matches",
        "queries": queries,
        "results": results,
        "summary": {r["source"]: r["status"] for r in results},
    }
    text = json.dumps(payload, ensure_ascii=False, indent=2)
    with open(args.output, "w", encoding="utf-8") as f:
        f.write(text + "\n")
    print(text)
    return 0 if all(r["status"] in ("success", "empty") for r in results) else 1

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
