const select = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const views = { workspace: "Workspace", sources: "Source library", evaluation: "Evaluation" };
const question = select("#question");
const form = select("#question-form");
const submit = select("#submit");
const answer = select("#answer");
const status = select("#evidence-state");
const menu = select(".menu");
const rail = select(".rail");
const theme = select("#theme");
const sourceSearch = select("#source-search");
const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const examples = [
  ["Revenue growth", "Calculate Infosys's standalone year-over-year growth in revenue from operations from FY2024 to FY2025, expressed as a percentage."],
  ["Annual figure", "What was Infosys's standalone FY2024 revenue from operations?"],
  ["RBI KYC policy", "In the RBI's June 2025 KYC FAQ, when does an account-based relationship trigger mandatory KYC?"],
  ["Missing evidence", "What was Infosys's standalone FY2029 revenue from operations?"],
];
const metrics = [
  ["Numerical accuracy", "correct_numeric", "numeric"],
  ["Correct abstentions", "correct_abstentions", "unanswerable"],
  ["Answerable coverage", "answered", "answerable"],
  ["Strict citation matches", "correct_citations", "answered"],
];
let documents = [];
let benchmark;
let loadingData = true;
let filter = "all";
let chartMode = "chart";
let busy = false;
let queried = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function icon(name) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  const use = document.createElementNS(namespace, "use");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

function externalLink(url, label, className) {
  const link = element("a", undefined, className);
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return element("span", label);
    link.href = parsed.href;
  } catch {
    return element("span", label);
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("aria-label", label);
  return link;
}

function citationLink(citation, compact = false) {
  const label = `${citation.title}, PDF page ${citation.page}`;
  const link = externalLink(citation.url, `Open ${label}`, "citation");
  if (link.tagName !== "A") return link;
  if (compact) link.classList.add("citation-compact");
  else link.append(icon("file"));
  link.append(element("span", compact ? `p. ${citation.page}` : label), icon("external"));
  return link;
}

function closeMenu() {
  rail.classList.remove("open");
  menu.setAttribute("aria-expanded", "false");
}

function renderRoute(moveFocus = false) {
  const requested = location.hash.slice(1);
  const current = Object.hasOwn(views, requested) ? requested : "workspace";
  for (const view of all(".view")) view.hidden = view.id !== current;
  for (const link of all("[data-view]")) {
    if (link.dataset.view === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  select("#crumb").textContent = views[current];
  document.title = `FinAudit | ${views[current]}`;
  closeMenu();
  if (window.scrollY) window.scrollTo(0, 0);
  if (moveFocus) {
    const heading = select(`#${current} h1`);
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function setTheme(value) {
  document.documentElement.dataset.theme = value;
  const isDark = value === "dark";
  theme.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
  theme.replaceChildren(icon(isDark ? "sun" : "moon"));
  try { localStorage.setItem("finaudit-theme", value); } catch { /* Private mode may block storage. */ }
}

function setAnswerState(state, label) {
  status.dataset.state = state;
  status.textContent = label;
}

function renderCalculation(result, preview) {
  const card = element("div", undefined, "answer-card");
  const description = {
    yoy_change: `Year-over-year change · ${result.operands[0]?.metric ?? "annual statement"}`,
    operating_margin: "Operating margin",
    operating_margin_change: "Operating margin change",
  };
  card.append(element("p", preview ? "Infosys standalone revenue growth" :
    description[result.operation] || "Annual calculation", "answer-desc"));
  const value = element("div", money.format(Number(result.result)), "answer-value");
  value.append(element("small", result.unit));
  card.append(value, element("p", result.formula, "formula"));
  const table = element("table", undefined, "operands");
  const header = element("tr");
  for (const label of ["Source cell", "Amount", "PDF"]) {
    const cell = element("th", label);
    cell.scope = "col";
    header.append(cell);
  }
  table.createTHead().append(header);
  const body = table.createTBody();
  for (const operand of result.operands) {
    const row = body.insertRow();
    row.insertCell().textContent = `${operand.metric} · ${operand.period}`;
    row.insertCell().textContent = `${money.format(Number(operand.amount))} ${operand.unit}`;
    row.insertCell().append(citationLink(operand.citation, true));
  }
  card.append(table);
  if (result.operands[0]) card.append(citationLink(result.operands[0].citation));
  answer.append(card);
}

function renderLookup(lookup) {
  const card = element("div", undefined, "answer-card");
  card.append(element("p", `${lookup.metric} · ${lookup.period} · ${lookup.scope}`, "answer-desc"));
  const value = element("div", money.format(Number(lookup.amount)), "answer-value");
  value.append(element("small", lookup.unit));
  card.append(value, citationLink(lookup.citation));
  answer.append(card);
}

function renderResult(result) {
  answer.replaceChildren();
  if (result.status === "abstained") {
    setAnswerState("abstained", "Abstained");
    const alert = element("div", undefined, "answer-card");
    alert.append(element("strong", "Insufficient evidence"), element("p", result.reason, "answer-desc"));
    answer.append(alert);
  } else {
    setAnswerState("answered", result.calculation ? "Calculated" : result.lookup ? "Reported figure" : "Cited excerpt");
    if (result.calculation) renderCalculation(result.calculation, false);
    if (result.lookup) renderLookup(result.lookup);
    for (const excerpt of result.excerpts ?? []) {
      const card = element("div", undefined, "answer-card");
      card.append(element("blockquote", excerpt.quote), citationLink(excerpt.citation));
      answer.append(card);
    }
  }
  const details = element("details", undefined, "request-details");
  details.append(element("summary", "Masked question"), element("p", result.redacted_question));
  answer.append(details);
}

async function runQuery(event) {
  event.preventDefault();
  if (busy) return;
  const value = question.value.trim();
  if (!value) {
    question.setCustomValidity("Enter a research question.");
    question.reportValidity();
    return;
  }
  busy = true;
  queried = true;
  submit.disabled = true;
  form.setAttribute("aria-busy", "true");
  submit.textContent = "Checking sources…";
  setAnswerState("loading", "Searching");
  answer.replaceChildren(element("p", "Checking the indexed documents…", "empty"));
  try {
    const response = await fetch("/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: value }),
      signal: AbortSignal.timeout(45000),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "The query could not be completed.");
    renderResult(data);
  } catch (error) {
    setAnswerState("error", "Unavailable");
    const message = error.name === "TimeoutError" ? "The request timed out. Try again." :
      error instanceof TypeError || error instanceof SyntaxError ? "Could not reach the service. Try again." : error.message;
    answer.replaceChildren(element("p", message, "answer-card"));
  } finally {
    busy = false;
    submit.disabled = false;
    form.removeAttribute("aria-busy");
    submit.replaceChildren("Run query ", icon("arrow"));
  }
}

function updateQuestion() {
  question.setCustomValidity("");
  select("#character-count").textContent = `${question.value.length} / 1000`;
}

function renderSources() {
  const holder = select("#source-list");
  const search = sourceSearch.value.trim().toLowerCase();
  const found = documents.filter((doc) => (filter === "all" || doc.kind === filter) &&
    `${doc.issuer} ${doc.title} ${doc.id}`.toLowerCase().includes(search));
  holder.replaceChildren();
  select("#source-count").textContent = loadingData ? "Loading corpus" :
    documents.length ? `${found.length} of ${documents.length} documents` : "Source library unavailable";
  if (!found.length && !loadingData) {
    holder.append(element("p", documents.length ? "No documents match your filters." : "Reload the page to retry.", "empty"));
  }
  for (const doc of found) {
    const row = element("article", undefined, "source-row");
    const file = element("span", undefined, "panel-icon");
    file.append(icon("file"));
    const title = element("div");
    title.append(element("h3", doc.title), element("p", `${doc.issuer} · ${doc.kind === "filing" ? "Company filing" : "Regulatory document"}`));
    const open = externalLink(doc.url, `Open ${doc.title} PDF`, "icon-button");
    if (open.tagName === "A") {
      open.title = "Open PDF";
      open.append(icon("external"));
    }
    row.append(file, title, element("span", `${doc.pages} pages`, "page-count"), open);
    holder.append(row);
  }
}

function renderBenchmark() {
  const overview = select("#overview-stats");
  const detail = select("#benchmark-detail");
  overview.replaceChildren();
  detail.replaceChildren();
  if (!benchmark) {
    const label = loadingData ? "Loading saved results" : "Benchmark data unavailable";
    overview.append(element("p", label, "empty"));
    detail.append(element("p", label, "empty"));
    return;
  }
  const { baseline, candidate } = benchmark;
  const items = metrics.map(([label, hits, total]) => ({
    label,
    baseline: [baseline[hits], baseline[total]],
    candidate: [candidate[hits], candidate[total]],
  }));
  for (const item of items) {
    const stat = element("div", undefined, "stat");
    stat.append(element("strong", percent.format(item.candidate[0] / item.candidate[1])), element("span", item.label));
    overview.append(stat);
  }
  if (chartMode === "table") {
    const table = element("table", undefined, "benchmark-table");
    const header = table.createTHead().insertRow();
    for (const title of ["Metric", "Vector baseline", "FinAudit"]) {
      const heading = element("th", title);
      heading.scope = "col";
      header.append(heading);
    }
    const body = table.createTBody();
    for (const item of items) {
      const row = body.insertRow();
      const heading = element("th", item.label);
      heading.scope = "row";
      row.append(heading);
      for (const [hits, total] of [item.baseline, item.candidate]) row.insertCell().textContent = `${hits}/${total} · ${percent.format(hits / total)}`;
    }
    const row = body.insertRow();
    row.append(element("th", "Local uncached p95"));
    for (const run of [baseline, candidate]) row.insertCell().textContent = `${run.p95_seconds.toFixed(3)} s`;
    detail.append(table);
    return;
  }
  const legend = element("div", undefined, "chart-legend");
  legend.append(element("span", "Vector baseline"), element("span", "FinAudit"));
  detail.append(legend);
  for (const item of items) {
    const row = element("div", undefined, "chart-row");
    row.append(element("h3", item.label));
    for (const key of ["baseline", "candidate"]) {
      const [hits, total] = item[key];
      const ratio = hits / total;
      const line = element("div", undefined, "bar-line");
      const track = element("div", undefined, "bar-track");
      const bar = element("div", undefined, `bar ${key}`);
      bar.style.width = `${ratio * 100}%`;
      track.setAttribute("aria-hidden", "true");
      track.append(bar);
      const label = element("span", percent.format(ratio));
      label.prepend(element("span", `${key === "baseline" ? "Vector baseline" : "FinAudit"}: `, "sr-only"));
      line.append(track, label);
      row.append(line);
    }
    detail.append(row);
  }
}

function renderExample() {
  if (queried) return;
  const report = documents.find((doc) => doc.id === "infosys-fy25-annual");
  if (!report) return;
  const citation = { title: report.title, page: 264, url: `${report.url}#page=264` };
  const operands = [["FY2025", 136592], ["FY2024", 128933]].map(([period, amount]) => ({
    metric: "Revenue from operations", period, amount, unit: "INR crore", citation,
  }));
  answer.replaceChildren();
  renderCalculation({ result: "5.94", unit: "%", formula: "(current − prior) / prior × 100", operands }, true);
}

async function loadWorkspace() {
  try {
    const response = await fetch("/workspace-data", { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("Workspace data unavailable");
    const data = await response.json();
    documents = data.documents;
    benchmark = data.benchmark;
    select("#rail-count").textContent = `${documents.length} snapshots · ${documents.reduce((pages, doc) => pages + doc.pages, 0)} pages`;
  } catch {
    if (!queried) {
      setAnswerState("error", "Unavailable");
      answer.replaceChildren(element("p", "The example could not be loaded. You can still submit a question.", "empty"));
    }
  } finally {
    loadingData = false;
    renderSources();
    renderBenchmark();
    renderExample();
  }
}

async function checkService() {
  const indicator = select("#connection");
  let online = false;
  try {
    online = (await fetch("/healthz", { signal: AbortSignal.timeout(6500) })).ok;
  } catch { /* The status indicator shows that the API could not be reached. */ }
  indicator.dataset.online = String(online);
  indicator.querySelector("span").textContent = online ? "Service ready" : "Service unavailable";
}

for (const [label, prompt] of examples) {
  const button = element("button", label);
  button.type = "button";
  button.append(icon("arrow"));
  button.addEventListener("click", () => {
    question.value = prompt;
    updateQuestion();
    question.focus();
  });
  select("#examples").append(button);
}
for (const button of all("[data-filter]")) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    for (const option of all("[data-filter]")) option.setAttribute("aria-pressed", String(option === button));
    renderSources();
  });
}
for (const button of all("[data-chart]")) {
  button.addEventListener("click", () => {
    chartMode = button.dataset.chart;
    for (const option of all("[data-chart]")) option.setAttribute("aria-pressed", String(option === button));
    renderBenchmark();
  });
}
try { setTheme(localStorage.getItem("finaudit-theme") === "dark" ? "dark" : "light"); }
catch { setTheme("light"); }
theme.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
menu.addEventListener("click", () => menu.setAttribute("aria-expanded", String(rail.classList.toggle("open"))));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && rail.classList.contains("open")) {
    closeMenu();
    menu.focus();
  }
});
document.addEventListener("pointerdown", (event) => {
  if (!rail.contains(event.target) && !menu.contains(event.target)) closeMenu();
});
question.addEventListener("input", updateQuestion);
question.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    form.requestSubmit();
  }
});
sourceSearch.addEventListener("input", renderSources);
form.addEventListener("submit", runQuery);
select(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  select("#main").focus();
});
window.addEventListener("hashchange", () => renderRoute(true));
renderRoute();
renderSources();
renderBenchmark();
void loadWorkspace();
void checkService();
