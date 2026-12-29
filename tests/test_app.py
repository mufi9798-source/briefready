import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))
import ai
from app import app
from checks import finish

CAFE = "Build an interactive website for our cafe. Make it modern. Need it ASAP."


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    return app.test_client()


def item(area, status, quote, **extra):
    return dict(area=area, status=status, text=quote or area, quote=quote,
                reason="", internal=False, source="ai", **extra)


def test_invented_quote_is_never_confirmed():
    out = finish([item("budget", "confirmed", "budget is 5000")], [], "developer", [CAFE])
    assert all(i["status"] != "confirmed" for i in out["items"])
    assert out["deliverables"] == []


def test_vague_deadline_is_unclear():
    out = finish([item("deadline", "confirmed", "Need it ASAP")], [], "developer", [CAFE])
    assert next(i for i in out["items"] if i["area"] == "deadline")["status"] == "unclear"


def test_basic_mode_works_without_key(client):
    data = client.post("/api/review", json={"text": CAFE}).get_json()
    assert data["mode"] == "basic"
    assert 0 < len(data["questions"]) <= 5
    assert any(i["status"] == "missing" for i in data["items"])
    assert all(i["quote"] in CAFE for i in data["items"] if i["quote"])


def test_ai_mode(client, monkeypatch):
    monkeypatch.setattr(ai, "analyse", lambda *a: {
        "items": [item("goal", "confirmed", "website for our cafe")],
        "questions": [], "readings": []})
    data = client.post("/api/review", json={"text": CAFE}).get_json()
    assert data["mode"] == "ai"
    assert data["deliverables"] == ["website for our cafe"]


def test_reply_keeps_user_edit_and_adds_new_fact(client):
    first = client.post("/api/review", json={"text": CAFE}).get_json()
    budget = next(i for i in first["items"] if i["area"] == "budget")
    budget.update(source="user", status="confirmed", text="Budget agreed by phone")
    data = client.post("/api/review", json={
        "text": CAFE, "replies": ["Deadline is 15 January."], "previous": first["items"]}).get_json()
    assert any(i["text"] == "Budget agreed by phone" and i["status"] == "confirmed" for i in data["items"])
    assert any("15 January" in i["quote"] for i in data["items"])


def test_reply_date_settles_vague_deadline(client):
    first = client.post("/api/review", json={"text": CAFE}).get_json()
    data = client.post("/api/review", json={
        "text": CAFE, "replies": ["Deadline is 15 January."], "previous": first["items"]}).get_json()
    assert [i["status"] for i in data["items"] if i["area"] == "deadline"] == ["confirmed"]
    assert not any(q["area"] == "deadline" for q in data["questions"])


def test_new_deadline_is_flagged_not_resolved(client):
    text = "Build a report page. Deadline is 10 January."
    first = client.post("/api/review", json={"text": text}).get_json()
    data = client.post("/api/review", json={
        "text": text, "replies": ["Deadline is 20 January."], "previous": first["items"]}).get_json()
    rows = [i for i in data["items"] if i["area"] == "deadline"]
    assert len(rows) == 2
    assert all(i["status"] == "unclear" and "contradiction" in i["flags"] for i in rows)


def test_internal_note_stays_out(client):
    text = "Build a report page. Internal note: keep our margin at 30%."
    data = client.post("/api/review", json={"text": text}).get_json()
    assert any(i["internal"] for i in data["items"])
    assert not any("margin" in d for d in data["deliverables"])


def test_bad_input(client):
    assert client.post("/api/review", json={"text": ""}).status_code == 400
    assert client.post("/api/review", json={"text": "a" * 6001}).status_code == 400
    assert client.post("/api/review", data="nope").status_code == 400


def test_page_loads(client):
    assert b"BriefReady" in client.get("/").data
