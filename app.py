import logging
from pathlib import Path

import requests
from flask import Flask, jsonify, request, send_from_directory

import ai
import rules
from checks import AREAS, PERSONA_ORDER, finish, merge_update

MAX_CHARS = 6000
PUBLIC = Path(__file__).parent / "public"

app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 200_000


def clean_previous(rows):
    out = []
    for r in rows if isinstance(rows, list) else []:
        if not isinstance(r, dict) or r.get("area") not in AREAS:
            continue
        if r.get("status") not in ("confirmed", "unclear", "missing"):
            continue
        out.append({
            "area": r["area"], "status": r["status"],
            "text": str(r.get("text", ""))[:600], "quote": str(r.get("quote", ""))[:600],
            "reason": str(r.get("reason", ""))[:300], "internal": bool(r.get("internal")),
            "source": str(r.get("source", ""))[:10],
            "flags": ["contradiction"] if "contradiction" in (r.get("flags") or []) else [],
        })
    return out[:80]


def why(error):
    """A short, safe reason for the fallback. Never includes the key or request text."""
    if isinstance(error, RuntimeError):
        return "GEMINI_API_KEY is not set on the server"
    if isinstance(error, requests.HTTPError) and error.response is not None:
        return f"Gemini error {error.response.status_code}"
    if isinstance(error, requests.Timeout):
        return "Gemini took too long"
    if isinstance(error, requests.RequestException):
        return "could not reach Gemini"
    return "Gemini sent an unreadable reply"


@app.post("/api/review")
def review():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(error="Send the request as JSON."), 400
    text = str(body.get("text", "")).strip()
    replies = [str(r).strip() for r in body.get("replies", []) if str(r).strip()][:10] \
        if isinstance(body.get("replies", []), list) else []
    persona = body.get("persona") if body.get("persona") in PERSONA_ORDER else "developer"
    if not text:
        return jsonify(error="Paste a project request first."), 400
    if len(text) + sum(map(len, replies)) > MAX_CHARS:
        return jsonify(error=f"Keep the request and replies under {MAX_CHARS} characters."), 400

    sources = [text, *replies]
    mode, notice, readings, questions = "ai", "", [], []
    try:
        draft = ai.analyse(text, replies, persona)
        items = [dict(i, source="ai") for i in draft["items"]]
        questions, readings = draft["questions"], draft["readings"][:2]
    except (RuntimeError, requests.RequestException, KeyError, IndexError, ValueError) as error:
        cause = why(error)
        app.logger.warning("AI unavailable: %s", cause)
        mode = "basic"
        notice = (f"The AI did not respond ({cause}), so this draft uses basic keyword checks. "
                  "Check each point, or try again.")
        items = rules.extract(sources)

    result = finish(items, questions, persona, sources)
    previous = clean_previous(body.get("previous"))
    if previous and replies:
        merged = merge_update(previous, result, replies[-1])
        user_rows = {id(i) for i in merged if i.get("source") == "user"}
        saved = [dict(i) for i in merged if id(i) in user_rows]
        result = finish([i for i in merged if id(i) not in user_rows], questions, persona, sources)
        # A user's own sign-off counts as evidence, so it skips the quote check.
        areas = {i["area"] for i in saved}
        rows = saved + [i for i in result["items"]
                        if not (i.get("source") == "checklist" and i["area"] in areas)]
        order = PERSONA_ORDER[persona]
        rows.sort(key=lambda i: order.index(i["area"]))
        for n, row in enumerate(rows):
            row["id"] = f"i{n}"
        result["items"] = rows
        settled = {a for a in AREAS if all(i["status"] == "confirmed" for i in rows if i["area"] == a)}
        result["questions"] = [q for q in result["questions"] if q["area"] not in settled]
        result["deliverables"] = [i["text"] for i in rows if i["status"] == "confirmed"
                                  and not i["internal"]
                                  and i["area"] in ("goal", "pages", "features", "content")]

    result["deliverables"] = list(dict.fromkeys(result["deliverables"]))
    return jsonify(mode=mode, notice=notice, readings=readings, **result)


@app.get("/")
def home():
    return send_from_directory(PUBLIC, "index.html")


@app.get("/<path:name>")
def static_files(name):
    return send_from_directory(PUBLIC, name)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    app.run(port=5000)
