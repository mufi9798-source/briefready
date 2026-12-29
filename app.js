"use strict";
const LABELS = {goal:"Goal",users:"Target users",pages:"Pages / screens",features:"Features",content:"Content",design:"Design",deadline:"Deadline",budget:"Budget",responsibilities:"Responsibilities",done:"Definition of done"};
const HELP = {goal:"Ask what problem it solves.",users:"Ask who uses it and on what device.",pages:"List each screen and get a yes.",features:"Ask what a user must be able to do.",content:"Agree who supplies text and images.",design:"Ask for a brand kit or reference sites.",deadline:"Get a calendar date.",budget:"Get a range in writing.",responsibilities:"Name one approver.",done:"Write an acceptance test."};
const WHY = {goal:"Affects scope: every feature choice depends on the goal.",users:"Affects scope: users and devices change what must be built and tested.",pages:"Affects cost: each screen adds design and build work.",features:"Affects cost and timeline: features are the largest share of work.",content:"Affects timeline: late content delays the launch.",design:"Affects cost: unclear taste leads to repeated revisions.",deadline:"Affects the deadline: without a date, nothing can be planned.",budget:"Affects cost and scope: it sets what can be included.",responsibilities:"Affects timeline: work stalls with no approver or owner.",done:"Affects scope: it decides when the work is finished."};
const SECTIONS = {overview:"Project overview",objectives:"Objectives",users:"Target users",confirmed:"Confirmed requirements",deliverables:"Deliverables",timeline:"Timeline and dependencies",acceptance:"Acceptance criteria",missing:"Missing decisions"};
const SAMPLES = {
  cafe:"Hi, build an interactive website for our cafe. Make it modern and clean. We want the menu online and maybe table booking. Need it ASAP.",
  outage:"Our mailing service went down last night after a security notice about a new virus. Update the service ASAP. I think some customer emails were affected.",
  relay:"Push these updates to the client portal by Friday: add CSV export to the report page. Priya will approve it. Internal note: keep our margin at 30%."
};
const STORE = "briefready-drafts";
const $ = id => document.getElementById(id);
const all = q => document.querySelectorAll(q);
let drafts = [], current = null, tab = "analysis";

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}
const button = (text, onclick, className = "") => el("button", {type: "button", textContent: text, onclick, className});

const bri = (pose, className) => el("img", {src: `bri/${pose}.svg`, className: "bri " + className, alt: ""});

function say(message, busy = false, pose = busy ? "loading" : "") {
  const status = $("status");
  status.textContent = message;
  if (pose) status.prepend(bri(pose, "bri-toast"));
  status.className = busy ? "busy" : "";
  clearTimeout(say.timer);
  if (message && !busy) say.timer = setTimeout(() => status.textContent = "", 5000);
}
function save() {
  if (current) current.updated = Date.now();
  try { localStorage.setItem(STORE, JSON.stringify(drafts)); }
  catch (e) { say("This browser is not allowing drafts to be saved."); }
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const box = el("textarea", {value: text});
    document.body.append(box); box.select(); document.execCommand("copy"); box.remove();
  }
  say("Copied.");
}

/* Brief sections are generated from the requirement lines until the user edits one. */
function generate(key) {
  const rows = current.items.filter(i => !i.internal);
  const yes = (...areas) => rows.filter(i => i.status === "confirmed" && areas.includes(i.area));
  const list = (items, label = false) => items.length
    ? items.map(i => `- ${label ? LABELS[i.area] + ": " : ""}${i.text}`).join("\n") : "To be confirmed";
  if (key === "overview") return yes("goal").map(i => i.text).join("\n") || "To be confirmed";
  if (key === "objectives") return list(yes("goal", "features"));
  if (key === "users") return list(yes("users"));
  if (key === "confirmed") {
    const found = rows.filter(i => i.status === "confirmed");
    if (!found.length) return "To be confirmed";
    return found.map(i => `- ${LABELS[i.area]}: ${i.text}` + (i.source === "user" ? " (user edited)" : i.quote ? ` (from: "${i.quote}")` : "")).join("\n");
  }
  if (key === "deliverables") return current.deliverables.filter(d => d.text).map(d => `[${d.checked ? "x" : " "}] ${d.text}`).join("\n") || "To be confirmed";
  if (key === "timeline") {
    const value = area => yes(area).map(i => i.text).join("; ") || "To be confirmed";
    return `Deadline: ${value("deadline")}\nResponsibilities: ${value("responsibilities")}\nContent dependency: ${value("content")}`;
  }
  if (key === "acceptance") return list(yes("done"));
  const open = rows.filter(i => i.status !== "confirmed");
  return open.length ? open.map(i => `- ${LABELS[i.area]} (${i.status}): ${i.text}`).join("\n") : "None";
}
const sectionText = key => current.edits[key] ?? generate(key);

function fullBrief() {
  const quote = text => text.split("\n").map(l => "> " + l).join("\n");
  const parts = [current.title.toUpperCase(), "", "Original request:", quote(current.request)];
  current.replies.forEach((r, n) => parts.push("", `Client reply ${n + 1}:`, quote(r)));
  if (current.reading) parts.push("", "Chosen reading: " + current.reading);
  for (const [key, name] of Object.entries(SECTIONS)) parts.push("", name.toUpperCase(), sectionText(key));
  parts.push("", "QUESTIONS FOR THE CLIENT", current.questions.map((q, n) => `${n + 1}. ${q.text}`).join("\n") || "None");
  return parts.join("\n");
}

function refreshSections() {
  for (const key of Object.keys(SECTIONS)) {
    const box = $("section-" + key);
    if (!box) continue;
    const edited = current.edits[key] !== undefined;
    if (!edited) box.value = generate(key);
    $("badge-" + key).textContent = edited ? "User Edited" : current.mode === "ai" ? "AI Draft" : "Rule Draft";
    $("reset-" + key).hidden = !edited;
  }
}
function changed() { refreshSections(); save(); }

function renderSections() {
  $("sections").replaceChildren(...Object.entries(SECTIONS).map(([key, name]) => {
    const box = el("textarea", {id: "section-" + key, rows: ["confirmed", "missing"].includes(key) ? 8 : 3, value: sectionText(key), ariaLabel: name});
    box.oninput = () => { current.edits[key] = box.value; changed(); };
    const reset = button("Reset", () => { delete current.edits[key]; changed(); });
    reset.id = "reset-" + key;
    return el("div", {className: "card"},
      el("div", {className: "row between"}, el("h3", {textContent: name}),
        el("span", {className: "row"}, el("span", {className: "tag", id: "badge-" + key}), reset, button("Copy", () => copy(box.value)))),
      box);
  }));
  refreshSections();
}

function itemCard(item) {
  const select = el("select", {ariaLabel: "Status of " + LABELS[item.area]});
  for (const s of ["confirmed", "unclear", "missing"]) select.append(el("option", {value: s, textContent: s[0].toUpperCase() + s.slice(1)}));
  select.value = item.status;
  const badge = el("span", {className: "tag", textContent: item.source === "user" ? "User Edited" : item.source === "ai" ? "AI Draft" : "Rule Draft"});
  const input = el("textarea", {rows: 2, value: item.text, ariaLabel: LABELS[item.area]});
  const touch = () => { item.source = "user"; badge.textContent = "User Edited"; changed(); };
  input.oninput = () => { item.text = input.value; touch(); };
  select.onchange = () => { item.status = select.value; item.flags = []; touch(); renderBoard(); };
  const head = el("div", {className: "row"}, el("strong", {textContent: LABELS[item.area]}), badge, select);
  if (item.flags?.includes("contradiction")) head.append(el("span", {className: "tag clash", textContent: "Contradiction"}));
  if (item.internal) head.append(el("span", {className: "tag", textContent: "Internal: not copied"}));
  const card = el("div", {className: "card item"}, head, input);
  if (item.quote) card.append(el("div", {}, "Quote: ", el("q", {textContent: item.quote})));
  card.append(el("div", {className: "muted", textContent: item.reason + (item.status === "confirmed" ? "" : " " + HELP[item.area])}));
  return card;
}

function renderBoard() {
  $("board").replaceChildren(...["confirmed", "unclear", "missing"].map(status => {
    const rows = current.items.filter(i => i.status === status);
    const title = status[0].toUpperCase() + status.slice(1);
    return el("div", {className: "group " + status}, el("h3", {textContent: `${title} (${rows.length})`}),
      ...(rows.length ? rows.map(itemCard) : [el("p", {className: "muted", textContent: "Nothing here."})]));
  }));
  const open = current.items.filter(i => i.status !== "confirmed").length;
  $("bri-state").src = `bri/${open ? "need-details" : "success"}.svg`;
  $("bri-message").textContent = open ? `${open} ${open === 1 ? "point needs" : "points need"} more detail.` : "Every point is marked confirmed.";
  const clash = current.items.some(i => i.flags?.includes("contradiction"));
  $("clash").hidden = !clash;
  $("clash").textContent = "A reply contradicts an earlier statement. Check the flagged lines under Analysis and set their status yourself.";
}

function progress() {
  const done = current.deliverables.filter(d => d.checked).length, total = current.deliverables.length;
  $("progress").value = total ? done / total : 0;
  $("progress-text").textContent = total ? `${done} of ${total} complete` : "No items yet. Add one below.";
}
function renderChecklist() {
  $("checklist").replaceChildren(...current.deliverables.map(d => {
    const box = el("input", {type: "checkbox", checked: d.checked, ariaLabel: "Complete"});
    box.onchange = () => { d.checked = box.checked; progress(); changed(); };
    const text = el("input", {type: "text", value: d.text, placeholder: "Deliverable", ariaLabel: "Deliverable"});
    text.oninput = () => { d.text = text.value; changed(); };
    const remove = button("✕", () => { current.deliverables.splice(current.deliverables.indexOf(d), 1); renderChecklist(); changed(); });
    remove.ariaLabel = "Remove item";
    return el("li", {}, box, text, remove);
  }));
  progress();
}

function renderQuestions() {
  $("questions").replaceChildren(...current.questions.map((q, n) => {
    const box = el("textarea", {rows: 2, value: q.text, ariaLabel: "Question " + (n + 1)});
    box.oninput = () => { q.text = box.value; save(); };
    return el("div", {className: "card"},
      el("div", {className: "row between"}, el("strong", {textContent: `Priority ${n + 1}: ${LABELS[q.area] || "Question"}`}),
        button("Copy", () => copy(box.value))),
      box, el("div", {className: "muted", textContent: "Why it matters. " + (WHY[q.area] || "")}));
  }));
  if (!current.questions.length) $("questions").append(el("div", {className: "bri-state"}, bri("success", "bri-panel"), el("p", {textContent: "No open questions."})));
}

function showTab(name) {
  tab = name;
  all("[data-tab]").forEach(b => b.ariaSelected = String(b.dataset.tab === name));
  all("[data-panel]").forEach(p => p.hidden = p.dataset.panel !== name);
}

function renderBrief() {
  $("title").value = current.title;
  $("mode").textContent = current.mode === "ai" ? "AI Draft. Quotes checked in Python." : "Basic mode: keyword rules, no AI.";
  $("notice").hidden = !current.notice;
  $("notice").textContent = current.notice;
  $("original").textContent = [current.request, ...current.replies.map((r, n) => `\nReply ${n + 1}: ${r}`)].join("\n");
  $("readings").replaceChildren();
  if (current.readings?.length === 2) {
    $("readings").append(el("h3", {textContent: "Two possible readings"}));
    current.readings.forEach(r => {
      const value = `${r.label}: ${r.detail}`;
      const radio = el("input", {type: "radio", name: "reading", checked: current.reading === value});
      radio.onchange = () => { current.reading = value; save(); };
      $("readings").append(el("label", {}, radio, " " + value));
    });
  }
  renderBoard(); renderSections(); renderChecklist(); renderQuestions(); showTab(tab);
}

function draftRow(d) {
  const open = d.items.filter(i => i.status !== "confirmed").length;
  return el("div", {className: "card draft"},
    el("div", {}, el("strong", {textContent: d.title}), el("div", {className: "muted", textContent: `${new Date(d.updated).toLocaleString()} · ${open} open points`})),
    button("Open", () => { current = d; tab = "analysis"; location.hash = "brief"; route(); }),
    button("Delete", () => {
      if (!confirm(`Delete "${d.title}"?`)) return;
      drafts = drafts.filter(x => x !== d);
      if (current === d) current = null;
      save(); route();
    }));
}
function renderList(node, rows) {
  node.replaceChildren(...(rows.length ? rows.map(draftRow) : [el("div", {className: "bri-state"}, bri("empty", "bri-panel"), el("p", {textContent: "No saved briefs yet. Create one and I’ll keep it here."}))]));
}

function route() {
  let view = location.hash.slice(1) || "home";
  if (!["home", "overview", "new", "workspace", "brief"].includes(view)) view = "home";
  if (view === "brief" && !current) view = "workspace";
  $("view-home").hidden = view !== "home";
  $("shell").hidden = view === "home";
  for (const name of ["overview", "new", "workspace", "brief"]) $("view-" + name).hidden = view !== name;
  all("[data-nav]").forEach(a => a.ariaCurrent = a.dataset.nav === view ? "page" : null);
  const sorted = [...drafts].sort((a, b) => b.updated - a.updated);
  if (view === "overview") {
    const items = drafts.flatMap(d => d.items);
    $("stats").replaceChildren(...[["Saved briefs", drafts.length], ["Confirmed points", items.filter(i => i.status === "confirmed").length], ["Open points", items.filter(i => i.status !== "confirmed").length]]
      .map(([name, n]) => el("div", {}, el("b", {textContent: n}), name)));
    renderList($("recent"), sorted.slice(0, 3));
  }
  if (view === "workspace") renderList($("drafts"), sorted);
  if (view === "brief") renderBrief();
  scrollTo(0, 0);
}

async function analyze(reply) {
  const draft = reply ? current : null;
  const text = draft ? draft.request : $("request").value.trim();
  if (!text) { say("Paste a client request first."); return; }
  const persona = draft ? draft.persona : $("persona").value;
  const replies = draft ? [...draft.replies, reply] : [];
  const buttons = [$("analyze"), $("update")];
  buttons.forEach(b => b.disabled = true);
  say("Analyzing… this can take up to a minute.", true);
  const timer = new AbortController();
  const timeout = setTimeout(() => timer.abort(), 58000);
  try {
    const response = await fetch("/api/review", {
      method: "POST", headers: {"Content-Type": "application/json"}, signal: timer.signal,
      body: JSON.stringify({text, persona, replies, previous: draft ? draft.items : []})
    });
    const data = await response.json().catch(() => ({error: "The server did not respond properly."}));
    if (!response.ok) throw new Error(data.error || "The analysis failed.");
    // A reply adds deliverables but never removes or unticks the user's own list.
    const deliverables = draft ? [...draft.deliverables] : [];
    data.deliverables.forEach(t => { if (!deliverables.some(d => d.text === t)) deliverables.push({text: t, checked: false}); });
    const result = {...data, deliverables, request: text, persona, replies};
    if (draft) Object.assign(draft, result);
    else {
      current = {...result, id: Date.now(), title: text.replace(/^(hi|hello|hey)\b[,! ]*/i, "").split(/[.!?\n]/)[0].slice(0, 60) || "Untitled brief", edits: {}, reading: ""};
      drafts.push(current);
      tab = "analysis";
      $("request").value = ""; $("count").textContent = "0 / 6000";
    }
    $("reply").value = "";
    save();
    say(draft ? "Brief updated. Check the changed lines." : "Draft ready. Check each point before sending.", false, "success");
    if (draft) { if (location.hash === "#brief" && current === draft) renderBrief(); }
    else { location.hash = "brief"; route(); }
  } catch (error) {
    say((error.name === "AbortError" ? "That took too long." : error.message) + " Your text is kept. Try again.");
  } finally {
    clearTimeout(timeout);
    buttons.forEach(b => b.disabled = false);
  }
}

function inputChanged() {
  const text = $("request").value;
  $("count").textContent = `${text.length} / 6000`;
  const risky = /(password|api[_ -]?key|secret|cvv)\s*[:=]|\b\d{10}\b|\b(?:\d[ -]?){13,16}\b|\bsk-[A-Za-z0-9]{10,}|AIza[\w-]{20,}/i.test(text);
  $("sensitive").hidden = !risky;
  $("sensitive").textContent = "This looks like it contains a password, key, card or phone number. Remove it before analyzing.";
}

$("request").oninput = inputChanged;
all("[data-sample]").forEach(b => b.onclick = () => { $("request").value = SAMPLES[b.dataset.sample]; inputChanged(); });
all("[data-new]").forEach(b => b.onclick = () => { location.hash = "new"; });
all("[data-tab]").forEach(b => b.onclick = () => showTab(b.dataset.tab));
$("analyze").onclick = () => analyze();
$("update").onclick = () => { const r = $("reply").value.trim(); if (r) analyze(r); else say("Paste the client's reply first."); };
$("title").oninput = () => { current.title = $("title").value || "Untitled brief"; save(); };
$("add-item").onclick = () => { current.deliverables.push({text: "", checked: false}); renderChecklist(); changed(); };
$("copy-all").onclick = () => copy(fullBrief());
$("copy-questions").onclick = () => copy(current.questions.map((q, n) => `${n + 1}. ${q.text}`).join("\n"));
addEventListener("hashchange", route);

try { drafts = JSON.parse(localStorage.getItem(STORE)) || []; } catch (e) { drafts = []; }
current = [...drafts].sort((a, b) => b.updated - a.updated)[0] || null;
route();
