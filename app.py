"""Vercel's ASGI entry point."""

import os
import sys
from pathlib import Path

from fastapi import FastAPI


def create_vercel_app() -> FastAPI:
    """Point runtime model caches at the function's writable scratch space."""
    if os.environ.get("VERCEL") == "1":
        sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))
        os.environ.setdefault("HF_HOME", "/tmp/finaudit-hf")
        os.environ.setdefault("FINAUDIT_MODEL_CACHE", "/tmp/finaudit-models")
        if database_url := os.environ.get("DATABASE_URL"):
            os.environ.setdefault("FINAUDIT_DATABASE_URL", database_url)
    from finaudit_rag.api import create_app

    return create_app()


app = create_vercel_app()
