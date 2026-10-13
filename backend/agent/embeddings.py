from __future__ import annotations

import json
import logging
import time
import uuid
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)

_TABLE = "agent_memory_embeddings"


def init_table(conn) -> None:
    conn.execute(f"""
        CREATE TABLE IF NOT EXISTS {_TABLE} (
            id TEXT PRIMARY KEY,
            thread_id TEXT NOT NULL,
            project_id TEXT NOT NULL,
            content TEXT NOT NULL,
            embedding_json TEXT NOT NULL,
            created_at REAL NOT NULL
        )
    """)


def get_embedding(text: str, profile: dict) -> list[float] | None:
    if not text.strip():
        return None
    url = (profile.get("embedding_base_url") or profile.get("base_url") or "").rstrip("/") + "/embeddings"
    api_key = profile.get("api_key") or ""
    model = profile.get("embedding_model") or "text-embedding-3-small"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    from .http_json import request_json
    try:
        result = request_json("POST", url, {"input": text, "model": model}, headers, retries=1)
        return result["data"][0]["embedding"]
    except Exception as exc:
        logger.debug("embedding API call failed: %s", exc)
        return None


def store_turn(conn, thread_id: str, project_id: str, content: str, embedding: list[float]) -> None:
    conn.execute(
        f"INSERT INTO {_TABLE} (id, thread_id, project_id, content, embedding_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [str(uuid.uuid4()), thread_id, project_id, content, json.dumps(embedding), time.time()],
    )


def recall(
    conn, query_text: str, project_id: str, profile: dict, limit: int = 3,
) -> list[dict[str, Any]]:
    embedding = get_embedding(query_text, profile)
    if not embedding:
        return []
    rows = conn.execute(
        f"SELECT id, thread_id, content, embedding_json, created_at FROM {_TABLE} WHERE project_id = ?",
        [project_id],
    ).fetchall()
    scored: list[tuple[float, tuple]] = []
    now = time.time()
    for row in rows:
        e = json.loads(row[3])
        sim = _cosine(embedding, e)
        recency_bonus = 1.0 / (1.0 + (now - row[4]) / 3600.0)
        scored.append((sim * 0.7 + recency_bonus * 0.3, row))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [
        {"content": row[2][:500], "thread_id": row[1], "score": round(score, 3)}
        for score, row in scored[:limit]
    ]


def _cosine(a: list[float], b: list[float]) -> float:
    a_arr = np.array(a, dtype=np.float32)
    b_arr = np.array(b, dtype=np.float32)
    norm = float(np.linalg.norm(a_arr) * np.linalg.norm(b_arr))
    return float(np.dot(a_arr, b_arr) / norm) if norm else 0.0
