"""Guardrails that run on every draft, whether it came from the AI or the rules."""
import re

AREAS = ["goal", "users", "pages", "features", "content", "design",
         "deadline", "budget", "responsibilities", "done"]

AREA_LABELS = {
    "goal": "Goal", "users": "Target users", "pages": "Pages / screens",
    "features": "Features", "content": "Content", "design": "Design",
    "deadline": "Deadline", "budget": "Budget",
    "responsibilities": "Responsibilities", "done": "Definition of done",
}

# Which missing details each persona sees first (most costly first).
PERSONA_ORDER = {
    "developer": ["goal", "features", "done", "deadline", "responsibilities",
                  "users", "pages", "content", "budget", "design"],
    "designer": ["goal", "design", "pages", "content", "users", "deadline",
                 "budget", "features", "done", "responsibilities"],
    "manager": ["goal", "responsibilities", "deadline", "done", "budget",
                "features", "users", "pages", "content", "design"],
}

QUESTIONS = {
    "goal": "What problem should this solve, and how will you know it worked?",
    "users": "Who will use it, and on which devices?",
    "pages": "Which pages or screens do you need in the first version?",
    "features": "Which actions must a visitor or user be able to complete?",
    "content": "Who supplies the text, images and data, and by when?",
    "design": "Can you share a brand kit or two or three reference sites you like?",
    "deadline": "What exact date do you need this by, and is it fixed?",
    "budget": "What budget range should we plan within?",
    "responsibilities": "Who approves the work, and who does each part?",
    "done": "What must be true for you to accept the work as finished?",
}

VAGUE = ["modern", "clean", "asap", "soon", "simple", "nice", "attractive",
         "interactive", "user friendly", "user-friendly", "professional",
         "fast", "quickly", "better", "improve", "some", "etc", "basic",
         "cool", "fancy", "good looking", "responsive", "urgent",
         "as soon as possible", "a few", "several", "something like"]

VAGUE_RE = re.compile(r"\b(" + "|".join(re.escape(w) for w in VAGUE) + r")\b", re.I)
HEDGE_RE = re.compile(r"\b(maybe|might|probably|possibly|not sure|i think|if possible|perhaps)\b|\?", re.I)
INTERNAL_RE = re.compile(r"\b(margin|profit|our rate|internal only|internal note|do not tell|don't tell|mark ?up)\b", re.I)
CHANGE_RE = re.compile(r"\b(instead|actually|change|changed|rather|not anymore|no longer|drop|remove|cancel|scrap)\b", re.I)


def vague_words(text):
    return sorted({m.group(0).lower() for m in VAGUE_RE.finditer(text or "")})


def verify(item, sources):
    """No exact quote, no 'Confirmed'."""
    item = dict(item)
    item["flags"] = [f for f in item.get("flags", []) if f == "contradiction"]
    quote = (item.get("quote") or "").strip()
    found = bool(quote) and any(quote in s for s in sources)

    if item["status"] != "missing" and not found:
        item["status"] = "unclear" if quote else "missing"
        item["quote"] = ""
        item["reason"] = "No exact quote in the request supports this, so it is not confirmed."
        item["flags"].append("quote not found")
        return item
    if item["status"] == "missing":
        item["quote"] = ""
        return item

    words = vague_words(quote)
    if words:
        item["flags"] += [f"vague: {w}" for w in words]
    if item["status"] == "confirmed":
        if words and item["area"] in ("design", "deadline", "budget", "done", "users"):
            item["status"] = "unclear"
            item["reason"] = f"“{words[0]}” can be read in more than one way."
        elif HEDGE_RE.search(quote):
            item["status"] = "unclear"
            item["reason"] = "The wording is tentative, so it needs a clear yes."
    if INTERNAL_RE.search(quote):
        item["internal"] = True
    return item


def finish(items, ai_questions, persona, sources):
    """Verify quotes, fill checklist gaps, then rank questions and deliverables."""
    order = PERSONA_ORDER.get(persona, PERSONA_ORDER["developer"])
    checked = [verify(i, sources) for i in items if i.get("area") in AREAS]

    for area in AREAS:
        if not any(i["area"] == area for i in checked):
            checked.append({
                "area": area, "status": "missing", "quote": "", "flags": [],
                "text": "To be confirmed",
                "reason": "The request says nothing about this.",
                "internal": False, "source": "checklist",
            })

    rank = {"missing": 0, "unclear": 1, "confirmed": 2}
    checked.sort(key=lambda i: (order.index(i["area"]), rank[i["status"]]))
    for n, item in enumerate(checked):
        item["id"] = f"i{n}"

    by_area = {q["area"]: q["text"] for q in ai_questions if q.get("area") in AREAS}
    questions = []
    for area in order:
        rows = [i for i in checked if i["area"] == area and not i["internal"]]
        open_rows = [i for i in rows if i["status"] != "confirmed"]
        if not open_rows:
            continue
        text = by_area.get(area)
        if not text:
            first = open_rows[0]
            if first["status"] == "unclear" and first["quote"]:
                text = f"You wrote “{first['quote']}”. What exactly do you mean?"
            else:
                text = QUESTIONS[area]
        questions.append({"area": area, "text": text})
    questions = questions[:5]

    deliverables = [i["text"] for i in checked
                    if i["status"] == "confirmed" and not i["internal"]
                    and i["area"] in ("goal", "pages", "features", "content")]
    return {"items": checked, "questions": questions,
            "deliverables": list(dict.fromkeys(deliverables))}


def merge_update(previous, result, reply):
    """Keep user edits and earlier confirmations when a client reply arrives."""
    keep, clashes = [], set()
    for old in previous:
        if old.get("source") == "user":
            if CHANGE_RE.search(reply) and any(n["area"] == old["area"] and n.get("quote")
                                               and n["quote"] in reply for n in result["items"]):
                old = dict(old, flags=["contradiction"])
            keep.append(old)
        elif old.get("status") == "confirmed":
            same = any(n.get("quote") == old.get("quote") and n["area"] == old["area"]
                       for n in result["items"])
            newer = [n for n in result["items"] if n["area"] == old["area"]
                     and n.get("quote") and n["quote"] in reply]
            # A second deadline or budget conflicts even without words like "instead".
            differs = old["area"] in ("deadline", "budget") and any(
                n["quote"] != old.get("quote") for n in newer)
            if newer and (differs or CHANGE_RE.search(reply)):
                clashes.add(old["area"])
                keep.append(dict(old, status="unclear", flags=["contradiction"],
                                 reason="The latest reply may change this. Please decide."))
            elif not same:
                keep.append(old)
    answered = {i["area"] for i in result["items"] if i["status"] == "confirmed"
                and i.get("quote") and i["quote"] in reply}
    result = dict(result, items=[i for i in result["items"] if not (
        i["status"] != "confirmed" and i["area"] in answered
        and i.get("quote", "") not in reply)])
    user_areas = {i["area"] for i in keep if i.get("source") == "user"}
    kept_keys = {(i["area"], i.get("quote")) for i in keep}
    fresh = []
    for item in result["items"]:
        if item["area"] in user_areas and not (item.get("quote") and item["quote"] in reply):
            continue
        if (item["area"], item.get("quote")) in kept_keys and item.get("quote"):
            continue
        fresh.append(item)
    kept_areas = {i["area"] for i in keep}
    fresh = [i for i in fresh if not (i["status"] == "missing" and i["area"] in kept_areas)]
    fresh = [dict(i, status="unclear", flags=["contradiction"],
                  reason="This conflicts with an earlier statement. Please decide.")
             if i["area"] in clashes and i.get("quote") and i["quote"] in reply else i
             for i in fresh]
    return keep + fresh
