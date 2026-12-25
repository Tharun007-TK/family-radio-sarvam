"""The Family Radio API. Phase 1 has only the health check; the endpoints come in Phase 2."""

from fastapi import FastAPI

app = FastAPI(title="Family Radio API")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
