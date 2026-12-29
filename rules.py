"""Basic mode: keyword rules used when the AI is unavailable."""
import re
from checks import HEDGE_RE, INTERNAL_RE, vague_words

PATTERNS = {
    "goal": r"\b(build|create|make|develop|design|need|want|fix|update|push|redesign|launch)\b",
    "users": r"\b(users?|customers?|students?|visitors?|clients?|staff|admins?|members?|audience|mobile|phones?|desktop)\b",
    "pages": r"\b(pages?|screens?|website|web ?site|app|dashboard|landing|portal|homepage)\b",
    "features": r"\b(log ?in|sign ?up|payments?|booking|bookings|order(ing)?|search|cart|chat|form|notifications?|upload|menu|reservations?|report|export)\b",
    "content": r"\b(photos?|images?|logo|text|content|copy|videos?|price list|data)\b",
    "design": r"\b(design|colou?rs?|theme|style|brand|modern|clean|minimal|layout|fonts?|look)\b",
    "deadline": r"\b(deadline|by (next )?(mon|tues|wednes|thurs|fri|satur|sun)day|by \d{1,2}|by (next )?(week|month)|before|asap|urgent|soon|tomorrow|today|tonight|jan(uary)?|feb(ruary)?|march|april|june|july|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|\d+ (days?|weeks?|months?))\b",
    "budget": r"(₹|\$|\brs\.? ?\d|\binr\b|\bbudget\b|\bcost\b|\bprice\b|\bmargin\b)",
    "responsibilities": r"\b(owner|assigned|will (send|provide|handle|approve|review)|approval|sign[- ]off|in charge|responsible)\b",
    "done": r"\b(done when|acceptance|success|finished when|complete when|must pass)\b",
}


def clauses(text):
    """Split into clauses that remain exact substrings of the input."""
    parts = re.split(r"(?<=[.!?;])\s+|\n+|,\s+(?=(?:and|but|also|we|it|the|make|add|need)\b)", text)
    return [p.strip().rstrip(".!;,") for p in parts if p and p.strip().rstrip(".!;,")]


def extract(sources):
    items, seen_goal = [], False
    for source in sources:
        for clause in clauses(source):
            clause = re.sub(r"^(hi|hello|hey)\b[,! ]*", "", clause, flags=re.I)
            for area, pattern in PATTERNS.items():
                if not re.search(pattern, clause, re.I):
                    continue
                if area == "goal":
                    if seen_goal:
                        continue
                    seen_goal = True
                vague = vague_words(clause)
                unclear = bool(HEDGE_RE.search(clause)) or (bool(vague) and area != "goal" and area != "pages")
                items.append({
                    "area": area,
                    "status": "unclear" if unclear else "confirmed",
                    "text": clause,
                    "quote": clause,
                    "reason": ("The wording is vague or tentative." if unclear
                               else "Stated in the request (matched by keyword)."),
                    "internal": bool(INTERNAL_RE.search(clause)),
                    "source": "rules",
                })
    return items
