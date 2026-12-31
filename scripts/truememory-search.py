"""Run only the reviewed free provider from the operator's TrueMemory checkout."""
import asyncio
import hashlib
import json
import os
import pathlib
import sys
import types

PIN = "fc8a0d85b6fb6e88deb9f1c13dfd750ceaeb82d0bcaa1d569636f524a51b41a4"


async def main():
    router = pathlib.Path(sys.argv[1]) / "backend/services/search_router.py"
    source = router.read_text(encoding="utf8")
    if hashlib.sha256(source.encode()).hexdigest() != PIN:
        raise ValueError("Unsupported TrueMemory revision")
    module = types.ModuleType("true_router")
    sys.modules[module.__name__] = module
    exec(compile(source, str(router), "exec"), module.__dict__)
    query = sys.stdin.buffer.read(1024).decode("utf8")
    try:
        if os.environ.get("SEARXNG_URL"):
            hits = await module._search_searxng(query, 5, 6)
        else:
            hits = await module._search_ddg(query, 5, 6)
    except Exception as exc:
        print(json.dumps({"error": "source_http_202" if str(exc) == "DDG returned 202" else "source_unavailable"}))
        return
    print(json.dumps(hits))


if __name__ == "__main__":
    asyncio.run(main())
