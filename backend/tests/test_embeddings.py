"""Tests for embeddings storage and recall, with get_embedding monkeypatched."""
import uuid
from unittest.mock import patch

import duckdb


def _mock_embedding(text: str, profile=None) -> list[float]:
    return [0.1, 0.2, 0.3, 0.4, 0.5]


def test_store_then_recall_by_similarity():
    """Stored embeddings are retrieved by cosine similarity with recency bonus."""
    conn = duckdb.connect(":memory:")
    from agent.embeddings import init_table, store_turn, recall

    init_table(conn)
    project_id = str(uuid.uuid4())
    t1, t2, t3 = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())

    with patch("agent.embeddings.get_embedding", _mock_embedding):
        store_turn(conn, t1, project_id, "gamma ray log values", _mock_embedding(""))
        store_turn(conn, t2, project_id, "density porosity crossplot", _mock_embedding(""))
        store_turn(conn, t3, project_id, "neutron porosity reading", _mock_embedding(""))

    with patch("agent.embeddings.get_embedding", _mock_embedding):
        results = recall(conn, "gamma ray", project_id, {}, limit=2)

    assert len(results) == 2
    assert results[0]["thread_id"] == t1
    assert results[0]["content"] == "gamma ray log values"
    assert 0 < results[0]["score"] <= 1.01
    assert results[1]["thread_id"] in (t2, t3)
    assert "content" in results[1]


def test_recall_filters_by_project():
    """Only rows for the matching project_id are returned."""
    conn = duckdb.connect(":memory:")
    from agent.embeddings import init_table, store_turn, recall

    init_table(conn)
    p1, p2 = str(uuid.uuid4()), str(uuid.uuid4())

    with patch("agent.embeddings.get_embedding", _mock_embedding):
        store_turn(conn, "t1", p1, "data from project A", _mock_embedding(""))
        store_turn(conn, "t2", p2, "data from project B", _mock_embedding(""))

    with patch("agent.embeddings.get_embedding", _mock_embedding):
        results = recall(conn, "data", p1, {}, limit=5)

    assert len(results) == 1
    assert results[0]["thread_id"] == "t1"


def test_store_uses_uuid_id():
    """Stored rows have a TEXT primary key, not INTEGER."""
    conn = duckdb.connect(":memory:")
    from agent.embeddings import init_table, store_turn

    init_table(conn)
    with patch("agent.embeddings.get_embedding", _mock_embedding):
        store_turn(conn, "t1", "p1", "test", _mock_embedding(""))
    row = conn.execute("SELECT id, typeof(id) FROM agent_memory_embeddings").fetchone()
    assert row is not None
    assert row[1] == "TEXT" or row[1] == "VARCHAR"
    assert isinstance(row[0], str) and len(row[0]) > 10


def test_empty_project_returns_empty():
    conn = duckdb.connect(":memory:")
    from agent.embeddings import init_table, recall
    init_table(conn)
    with patch("agent.embeddings.get_embedding", _mock_embedding):
        results = recall(conn, "anything", str(uuid.uuid4()), {}, limit=5)
    assert results == []


def test_get_embedding_prefers_embedding_base_url():
    from agent import http_json
    from agent.embeddings import get_embedding

    calls = []

    def fake_request(method, url, body, headers, retries=1):
        calls.append({"method": method, "url": url, "body": body})
        return {"data": [{"embedding": [0.1, 0.2]}]}

    profile = {
        "base_url": "http://127.0.0.1:8080/v1",
        "embedding_base_url": "http://127.0.0.1:8082/v1/",
        "embedding_model": "embeddinggemma-2",
    }
    with patch.object(http_json, "request_json", fake_request):
        result = get_embedding("hello", profile)

    assert result == [0.1, 0.2]
    assert calls[0]["url"] == "http://127.0.0.1:8082/v1/embeddings"
    assert calls[0]["body"] == {"input": "hello", "model": "embeddinggemma-2"}


def test_get_embedding_falls_back_to_base_url():
    from agent import http_json
    from agent.embeddings import get_embedding

    calls = []

    def fake_request(method, url, body, headers, retries=1):
        calls.append({"url": url, "body": body})
        return {"data": [{"embedding": [0.3]}]}

    profile = {"base_url": "https://api.openai.com/v1", "embedding_base_url": "", "embedding_model": ""}
    with patch.object(http_json, "request_json", fake_request):
        result = get_embedding("hi", profile)

    assert result == [0.3]
    assert calls[0]["url"] == "https://api.openai.com/v1/embeddings"
    assert calls[0]["body"]["model"] == "text-embedding-3-small"


def test_get_embedding_blank_text_skips_http():
    from agent import http_json
    from agent.embeddings import get_embedding

    with patch.object(http_json, "request_json") as request_mock:
        assert get_embedding("   ", {"base_url": "http://x/v1"}) is None
    request_mock.assert_not_called()
