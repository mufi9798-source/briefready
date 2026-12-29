# BriefReady 

From Ambiguity to Clarity. Turns a vague project request into an editable draft brief: Confirmed, Unclear and Missing points,
quotes from the original, a deliverables checklist and client questions. Team Duonix.

## Run locally
    pip install -r requirements.txt
    export GEMINI_API_KEY=your-key   # optional; without it the app runs in basic mode
    python app.py                    # http://localhost:5000

## Deploy on Vercel
1. Push this folder to a public GitHub repository.
2. Import it at vercel.com/new.
3. Add the environment variable `GEMINI_API_KEY` (and `GEMINI_MODEL` to change the model), then deploy.

## How it works
- `ai.py`: Gemini call with a fixed JSON shape, validated by Pydantic.
- `checks.py`: no exact quote, no "Confirmed"; vague and tentative wording; checklist gaps; question ranking; reply merge.
- `rules.py`: keyword fallback when the AI is unavailable (less accurate, labelled in the UI).
- `public/`: HTML, CSS and JavaScript (fonts: Bricolage Grotesque and Atkinson Hyperlegible, OFL). Saved briefs stay in browser localStorage; the server stores nothing.

## Features
Landing page, overview, My Workspace (reopen and delete briefs), persona-based analysis, Confirmed / Unclear /
Missing board, editable brief sections, checklist with progress, up to five client questions with reasons,
client reply update with contradiction flags, copy and local save.

## Tests
    pip install pytest
    python -m pytest

## Limits
Output is a draft. A matching quote proves the words exist, not that they were read correctly.
Basic mode reads English keywords only.

## AI disclosure
The app uses the Gemini API. Claude (Anthropic) helped plan and write the code.
