<div align="center">

# BriefReady
### *From Ambiguity to Clarity.*

**An AI-powered project consultant that turns vague client requests, incident handoffs, and manager updates into structured, editable draft briefs—never treating a guess as a confirmed requirement.**

[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![Flask](https://img.shields.io/badge/Flask-Backend-000000?style=flat-square&logo=flask&logoColor=white)](https://flask.palletsprojects.com)
[![Gemini API](https://img.shields.io/badge/Gemini_API-Structured_JSON-4285F4?style=flat-square&logo=google&logoColor=white)](https://ai.google.dev)
[![Pydantic](https://img.shields.io/badge/Pydantic-Schema_Validation-E92063?style=flat-square&logo=pydantic&logoColor=white)](https://docs.pydantic.dev)
[![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com)
[![Team](https://img.shields.io/badge/Team-Duonix-0F766E?style=flat-square)](#team-duonix)

</div>

---

## Table of Contents
1. [The Problem & Solution](#the-problem--solution)
2. [End-to-End Workflow](#end-to-end-workflow)
3. [System Architecture & Module Mapping](#system-architecture--module-mapping)
4. [Deterministic Guardrail Matrix](#deterministic-guardrail-matrix)
5. [Persona Lens Mapping](#persona-lens-mapping)
6. [Core Features](#core-features)
7. [Quickstart — Run Locally](#quickstart--run-locally)
8. [Deploy on Vercel (Primary) & Render (Fallback)](#deploy-on-vercel-primary--render-fallback)
9. [Running Tests](#running-tests)
10. [Known Limits & Privacy](#known-limits--privacy)
11. [AI Disclosure](#ai-disclosure)
12. [Team Duonix](#team-duonix)

---

## The Problem & Solution
Informal requests routinely omit deliverables, aesthetics, root cause, owners, deadlines, and acceptance criteria. When builders fill those blanks by assumption, projects suffer from rework, scope creep, and unnecessary meetings.

**BriefReady** separates what is actually stated from what is assumed:
* **Confirmed** — Backed by an **exact substring quote** from the pasted source text.
* **Unclear** — Vague, tentative, or unverified wording flagged for clarification.
* **Missing** — Essential project details absent from the request entirely.

---

## End-to-End Workflow

```mermaid
flowchart LR
    A["Paste Request<br/>Max 6,000 chars"] --> B["Persona Lens<br/>Designer / Dev / Relay"]
    B --> C{"GEMINI_API_KEY<br/>set?"}
    C -->|Yes| D["ai.py<br/>Gemini JSON"]
    C -->|No / Err| E["rules.py<br/>Keyword Mode"]
    D --> F["Pydantic<br/>Schema Check"]
    E --> F
    F --> G["checks.py<br/>Quote + Regex"]
    G --> H["Board<br/>Confirmed / Unclear / Missing"]
    H --> I["Editable Brief<br/>& Checklist"]
    H --> J["Top 5 Questions<br/>by Impact"]
    J --> K["Client Reply<br/>Diff & Merge"]
    K -->|Re-check| H
    I --> L["Copy / Save<br/>localStorage"]

    classDef input fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#e0f2fe
    classDef gate fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#e0e7ff
    classDef engine fill:#082f49,stroke:#22d3ee,stroke-width:2px,color:#cffafe
    classDef output fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#eff6ff

    class A,B input
    class C,F,G gate
    class D,E,K engine
    class H,I,J,L output


```


## System Architecture & Module Mapping

```mermaid
graph TD
    subgraph Client ["Browser (public/)"]
        direction TB
        UI["HTML / CSS / JS<br/>Bricolage Grotesque & Atkinson Hyperlegible"]
        LS[("localStorage<br/>Drafts & Edits")]
        UI <--> LS
    end

    subgraph Server ["Flask Backend (Stateless)"]
        direction TB
        APP["app.py<br/>Routes & Input Caps"]
        AI["ai.py<br/>Gemini API + Pydantic"]
        CHK["checks.py<br/>Quote, Vague-Word & Merge Engine"]
        RUL["rules.py<br/>English Keyword Fallback"]
        APP --> AI
        APP --> RUL
        AI --> CHK
        RUL --> CHK
    end

    UI <-->|"JSON / HTTPS"| APP

    style Client fill:#0b132b,stroke:#38bdf8,stroke-width:2px,color:#e0f2fe
    style Server fill:#090d16,stroke:#818cf8,stroke-width:2px,color:#e0e7ff
    style UI fill:#172554,stroke:#60a5fa,stroke-width:2px,color:#eff6ff
    style LS fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#e0e7ff
    style APP fill:#172554,stroke:#38bdf8,stroke-width:2px,color:#e0f2fe
    style AI fill:#082f49,stroke:#22d3ee,stroke-width:2px,color:#cffafe
    style CHK fill:#082f49,stroke:#38bdf8,stroke-width:2px,color:#bae6fd
    style RUL fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#c7d2fe

```

| File / Folder | Responsibility | Key Guarantees |
| --- | --- | --- |
| `app.py` | Flask request routing, input bounds, and response serialization | Stateless execution; keeps `GEMINI_API_KEY` server-side |
| `ai.py` | Gemini API call with fixed JSON output shape validated by **Pydantic** | Rejects malformed LLM outputs before they reach the UI |
| `checks.py` | Exact-substring quote verification, vague/tentative regex scan, checklist gap audit, question ranking, and reply merge | **No exact quote = No `Confirmed` label**; flags contradictions |
| `rules.py` | Deterministic keyword-based fallback when AI is unavailable or unconfigured | Clearly labelled as **Basic Mode** in the UI |
| `public/` | Frontend UI (`HTML`, `CSS`, `JS`) using OFL fonts (**Bricolage Grotesque** & **Atkinson Hyperlegible**) | Side-by-side source view, inline editing, zero server-side draft storage |

---

## Deterministic Guardrail Matrix

| Input / Edge Case | Check in `checks.py` | Resulting UI State |
| --- | --- | --- |
| Model cites a quote not present verbatim in the request | Exact-substring match fails | Downgraded from `Confirmed` → `Unclear` / `Missing`; quote stripped |
| Vague terms (*"modern"*, *"simple"*, *"ASAP"*, *"soon"*) | Regex vague/tentative scan | Phrase highlighted; related specs stay `To be confirmed` |
| Client reply contradicts an earlier confirmed requirement | Reply merge comparison | Flagged as a contradiction; never auto-overwrites without user decision |
| `GEMINI_API_KEY` missing or API unreachable | Fallback router in `app.py` | Switches seamlessly to `rules.py` with a visible **Basic Mode** badge |
| User manually edits a brief item | Provenance tagger | Displays `User Edited` badge alongside `AI Draft` items |

---

## Persona Lens Mapping

| Persona | Typical Input Scenario | What BriefReady Prioritizes First |
| --- | --- | --- |
| **Designer** | Third-party ad agency receiving a cafe website order with no aesthetic, layout, or reference sites | Visual direction vs. concrete deliverables (page count, brand kit, states, revision caps) |
| **Web Developer** | Security team passing *"update this service for a new virus"* after an outage with no root cause | Affected modules, vulnerabilities/blast radius, routes, asset ownership, definition of done |
| **Manager / Relay** | Top-level *"push these updates"* passed down without owner split or acceptance criteria | Structured top-to-down directives vs. open dependencies to reduce meetings and rework |

---

## Core Features

* **Landing Page & Overview** — Clean SaaS workspace introducing BriefReady with quick navigation.
* **My Workspace** — Reopen, edit, copy, and delete saved drafts directly from browser `localStorage`.
* **Persona-Based Analysis** — Switch lenses across Designer, Web Developer, and Manager/Relay.
* **Requirement Board** — Side-by-side original request view with **Confirmed**, **Unclear**, and **Missing** cards.
* **Editable Brief Sections** — Auto-populated overview, objectives, users, deliverables, timeline, acceptance criteria, and missing decisions (`To be confirmed` for gaps).
* **Interactive Deliverables Checklist** — Add, edit, check off items, and track live completion progress.
* **Priority Client Questions** — Up to **5** questions ranked by impact on scope, cost, and deadlines, each with a clear rationale.
* **Client Reply Update** — Paste client answers to update the living brief and flag contradictions automatically.
* **One-Click Copy & Local Save** — Copy individual sections or the full brief anytime.

---

## Quickstart — Run Locally

```bash
pip install -r requirements.txt

# Optional: without GEMINI_API_KEY the app runs in Basic Mode (rules.py)
export GEMINI_API_KEY=your-key      # Linux / macOS
# set GEMINI_API_KEY=your-key       # Windows PowerShell: \$env:GEMINI_API_KEY="your-key"

python app.py                       # Opens at http://localhost:5000

```

| Environment Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | No | *(none)* | Google Gemini API key. If omitted, app runs in Basic Mode (`rules.py`). |
| `GEMINI_MODEL` | No | Default in `ai.py` | Override the Gemini model name without changing code. |

---

## Deploy on Vercel (Primary) & Render (Fallback)

### Vercel

1. Push this repository to a **public GitHub repository**.
2. Import the repository at [vercel.com/new](https://vercel.com/new).
3. Add environment variable **`GEMINI_API_KEY`** (and optionally **`GEMINI_MODEL`**).
4. Deploy.

### Render (Backup Option)

If serverless routing or runtime limits ever affect a live demo, deploy the same repository as a Python Web Service on Render with `GEMINI_API_KEY` configured in the environment tab.

---

## Running Tests

```bash
pip install pytest
python -m pytest

```

Tests cover schema validation, exact-substring quote checks, vague-word regex scanning, checklist gap detection, question ranking, and reply-merge contradiction flags.

---

## Known Limits & Privacy

* **Draft output only:** A matching quote proves the words exist in the source text—not that they were interpreted correctly. Always review before sending to a client.
* **Basic Mode language:** Keyword fallback (`rules.py`) reads English keywords only.
* **Zero server storage:** Saved briefs live strictly in browser `localStorage`; the server stores nothing between requests. Do not paste passwords, API keys, payment details, or sensitive personal contact information.

---

## AI Disclosure

* **Runtime AI:** BriefReady uses the **Google Gemini API** for structured requirement extraction when `GEMINI_API_KEY` is configured.
* **Development Assistance:** **Claude (Anthropic)** assisted in planning and writing parts of the codebase.
* **Typography:** Bricolage Grotesque & Atkinson Hyperlegible (Open Font License).

---

## Team Duonix

* **Shaik Jouzia Afreen H.** — Backend, AI Integration, Guardrails & Deployment
* **Mufidah Mehnaz MZ** — Frontend, UX Design & Testing

*Built for **CodeOfDuty Hackathon** — We Code Coders.*

