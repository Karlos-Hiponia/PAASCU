const areas = [
  { id: "1", name: "Leadership and Governance", subareas: [
    ["1.1", "Vision-Mission"], ["1.2", "Leadership and Management"], ["1.3", "Strategic Management"],
    ["1.4", "Policy Formulation and Implementation"], ["1.5", "Risk Management"]
  ] },
  { id: "2", name: "Quality Assurance", subareas: [
    ["2.1", "Internal Quality Assurance System"], ["2.2", "External Quality Assurance"]
  ] },
  { id: "3", name: "Resource Management", subareas: [
    ["3.1", "Human Resources"], ["3.2", "Financial Resources"], ["3.3", "Learning, Physical, and IT Resources"]
  ] },
  { id: "4", name: "Teaching-Learning", subareas: [
    ["4.1", "Curricular Programs"], ["4.2", "Teaching and Learning Methods"], ["4.3", "Assessment Methods"]
  ] },
  { id: "5", name: "Student Services", subareas: [
    ["5.1", "Student Recruitment, Admission, and Placement"], ["5.2", "Student Services Programs and Support"]
  ] },
  { id: "6", name: "External Relations", subareas: [
    ["6.1", "Networks, Linkages, and Partnerships"], ["6.2", "Community Engagement and Service"]
  ] },
  { id: "7", name: "Research", subareas: [
    ["7.1", "Research Management and Collaboration"], ["7.2", "Intellectual Property Rights and Ethics in Research"]
  ] },
  { id: "8", name: "Results", subareas: [
    ["8.1", "Educational Results"], ["8.2", "Community Engagement and Service Results"],
    ["8.3", "Research Results"], ["8.4", "Financial and Competitiveness Results"]
  ] }
].map(area => ({ ...area, subareas: area.subareas.map(([id, name]) => ({ id, name })) }));

const areaLookup = Object.fromEntries(areas.flatMap(area =>
  area.subareas.map(subarea => [subarea.id, { area: area.name, ...subarea }])
));
const programs = [
  { code: "BSIT", name: "BS Information Technology", focus: "Priority program" },
  { code: "BSIS", name: "BS Information Systems", focus: "CCS program" },
  { code: "BSCS", name: "BS Computer Science", focus: "CCS program" },
  { code: "BSEMC", name: "BS Entertainment and Multimedia Computing", focus: "Priority program" }
];
const colleges = [
  { name: "College of Computer Studies", status: "Initial implementation" },
  { name: "College of Agriculture", status: "Future expansion — not operational" },
  { name: "College of Business and Management", status: "Future expansion — not operational" },
  { name: "College of Nursing", status: "Future expansion — not operational" },
  { name: "College of Education", status: "Future expansion — not operational" }
];
const roles = {
  system_admin: {
    name: "System Administrator", fullName: "System Administrator Demo", initials: "SA",
    pages: ["dashboard", "programs", "areas", "documents", "ssr", "review", "reports", "administration", "settings"]
  },
  sqmo: {
    name: "SQMO User", fullName: "SQMO Demo User", initials: "SQ",
    pages: ["dashboard", "programs", "areas", "documents", "ssr", "review", "reports", "settings"]
  },
  committee: {
    name: "Self-Survey Working Committee", fullName: "Committee Demo User", initials: "CD",
    pages: ["dashboard", "programs", "areas", "documents", "ssr", "settings"]
  }
};

const demoDocuments = [
  { id: "DEMO-01", title: "DEMO — Faculty qualifications summary", description: "Illustrative metadata only; no institutional source document is included.", keywords: "faculty qualifications credentials human resources", program: "BSIT", area: "3.1", status: "Pending Review", updated: "2026-09-15", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-02", title: "DEMO — Curriculum map record", description: "Illustrative metadata only; does not describe an approved program curriculum.", keywords: "curriculum mapping program outcomes course", program: "BSEMC", area: "4.1", status: "Draft", updated: "2026-09-12", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-03", title: "DEMO — Teaching methods record", description: "Illustrative metadata only; no supporting evidence is stored.", keywords: "teaching learning methods instruction", program: "BSIT", area: "4.2", status: "Needs Revision", updated: "2026-09-10", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-04", title: "DEMO — Student services record", description: "Illustrative metadata only; not an institutional student-services report.", keywords: "student services support", program: "BSIS", area: "5.2", status: "Submitted", updated: "2026-09-08", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-05", title: "DEMO — Research activity record", description: "Illustrative metadata only; no research results or evidence are asserted.", keywords: "research activities collaboration", program: "BSCS", area: "7.1", status: "Resubmitted", updated: "2026-09-06", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-06", title: "DEMO — Learning resources record", description: "Illustrative metadata only; no institutional inventory is included.", keywords: "learning physical IT resources laboratory", program: "BSEMC", area: "3.3", status: "Needs Update", updated: "2026-08-20", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-07", title: "DEMO — Community engagement record", description: "Illustrative metadata only; no partner, activity, or outcome is verified.", keywords: "community engagement service partnership", program: "BSIT", area: "6.2", status: "Missing", updated: "", uploadedBy: "Demo account", file: "" },
  { id: "DEMO-08", title: "DEMO — Assessment methods record", description: "Illustrative metadata only; not an approved assessment plan.", keywords: "assessment methods learning outcomes", program: "BSIS", area: "4.3", status: "Under Review", updated: "2026-09-02", uploadedBy: "Demo account", file: "" }
];

const currentRole = "sqmo";
const currentUser = roles[currentRole];
const state = {
  page: "dashboard",
  program: "BSIT",
  query: "",
  status: "all",
  area: "all",
  notificationsRead: true
};
let toastTimer;
const main = document.getElementById("mainContent");
const modal = document.getElementById("modalBackdrop");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function programName(code) {
  return programs.find(program => program.code === code)?.name || code;
}

function statusTag(status) {
  const slug = status.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `<span class="status status-${slug}">${escapeHtml(status)}</span>`;
}

function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.textContent = "", 3200);
}

function closeNavigation() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarScrim").classList.remove("open");
  document.getElementById("mobileMenu").setAttribute("aria-expanded", "false");
}

function setPage(page) {
  if (!currentUser.pages.includes(page)) {
    toast("This section is not available for the assigned demo role.");
    return;
  }
  state.page = page;
  closeNavigation();
  document.getElementById("profileMenu").hidden = true;
  document.getElementById("notificationMenu").hidden = true;
  renderPage();
  window.scrollTo(0, 0);
}

function renderPage() {
  const pages = {
    dashboard: renderDashboard,
    programs: renderPrograms,
    areas: renderAreas,
    documents: renderDocuments,
    ssr: renderSsr,
    review: renderReview,
    reports: renderReports,
    administration: renderAdministration,
    settings: renderSettings
  };
  (pages[state.page] || renderDashboard)();
  document.querySelectorAll(".side-link").forEach(link => {
    link.classList.toggle("active", link.dataset.page === state.page);
    link.hidden = !currentUser.pages.includes(link.dataset.page);
  });
}

function pageHeading(title, description, action = "") {
  return `<section class="page-heading"><div><p class="eyebrow">COLLEGE OF COMPUTER STUDIES</p><h1>${title}</h1><p>${description}</p></div>${action}</section>`;
}

function summaryCard(label, value, note) {
  return `<article class="summary-card"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`;
}

function renderDashboard() {
  const docs = demoDocuments.filter(doc => doc.program === state.program);
  const pending = docs.filter(doc => ["Submitted", "Under Review", "Pending Review", "Resubmitted"].includes(doc.status)).length;
  const revision = docs.filter(doc => doc.status === "Needs Revision").length;
  const missing = docs.filter(doc => doc.status === "Missing").length;
  const areaRows = areas.map(area => {
    const subareaRecords = docs.filter(doc => area.subareas.some(subarea => subarea.id === doc.area));
    return `<tr><td><strong>Area ${area.id} — ${escapeHtml(area.name)}</strong></td><td>${area.subareas.length} sub-areas</td><td>${subareaRecords.length} demo records</td><td>${subareaRecords.length ? "Illustrative" : "No demo record"}</td></tr>`;
  }).join("");
  const activityRows = docs.slice(0, 4).map(doc =>
    `<tr><td>${escapeHtml(doc.title)}</td><td>${escapeHtml(doc.status)}</td><td>${dateLabel(doc.updated)}</td></tr>`
  ).join("");

  main.innerHTML = `${pageHeading("Dashboard", `Accreditation preparation overview for ${escapeHtml(programName(state.program))}.`)}
    <section class="selector-row panel">
      <label class="inline-field">Academic program<select id="programSelector">${programOptions(state.program)}</select></label>
      <label class="inline-field">Accreditation cycle<select disabled aria-label="Accreditation cycle"><option>Not configured</option></select></label>
      <span class="inline-note">No SQMO-approved instrument or completion rules are loaded.</span>
    </section>
    <section class="summary-grid" aria-label="Documentation summary">
      ${summaryCard("Total Applicable Requirements", "—", "Approved criteria not loaded")}
      ${summaryCard("Verified Requirements", "—", "Human-verified records only")}
      ${summaryCard("Pending Review", pending, "Illustrative demo records")}
      ${summaryCard("Needs Revision", revision, "Illustrative demo records")}
      ${summaryCard("Missing Requirements", "—", `${missing} demo records marked missing; not a requirements count`)}
      ${summaryCard("Verified Documentation Progress", "—", "Requires approved requirements and completion rules")}
    </section>
    <p class="callout"><strong>Progress is not calculated.</strong> The approved survey instrument and SQMO completion rules are not available in this preview. Demo record statuses are not accreditation results or verified requirements.</p>
    <section class="dashboard-grid">
      <article class="panel"><div class="panel-heading"><div><h2>Progress by PAASCU area</h2><p>Area taxonomy from the project brief; record counts are demo-only.</p></div><button class="text-button" data-page="areas">View areas</button></div>
        <div class="table-scroll"><table class="data-table"><thead><tr><th>AREA</th><th>SUB-AREAS</th><th>LINKED DEMO RECORDS</th><th>READINESS</th></tr></thead><tbody>${areaRows}</tbody></table></div>
      </article>
      <article class="panel"><div class="panel-heading"><div><h2>Outstanding items</h2><p>Official requirement tracking is not configured.</p></div></div>
        <div class="empty-panel"><span class="empty-icon">i</span><strong>No approved requirement checklist</strong><p>Import an approved instrument and configure completion rules before calculating readiness.</p><button class="button" data-page="areas">Review instrument baseline</button></div>
      </article>
      <article class="panel"><div class="panel-heading"><div><h2>Recent document activity</h2><p>Illustrative metadata only · ${docs.length} records for ${escapeHtml(state.program)}</p></div><button class="text-button" data-page="documents">All documents</button></div>
        <div class="table-scroll"><table class="data-table"><thead><tr><th>DEMO RECORD</th><th>STATUS</th><th>UPDATED</th></tr></thead><tbody>${activityRows || emptyRow(3, "No demonstration records for this program.")}</tbody></table></div>
      </article>
      <article class="panel"><div class="panel-heading"><div><h2>Notifications</h2><p>Live event notifications are not connected in this preview.</p></div></div>
        <div class="empty-panel compact-empty"><strong>No notifications</strong><p>Submission, feedback, and verification alerts require the application backend.</p></div>
      </article>
    </section>`;
}

function programOptions(selected) {
  return programs.map(program => `<option value="${program.code}" ${program.code === selected ? "selected" : ""}>${program.code} — ${escapeHtml(program.name)}</option>`).join("");
}

function renderPrograms() {
  const cards = programs.map(program => `<article class="program-card panel">
    <div class="program-card-top"><span class="program-code">${program.code}</span><span class="status status-demo">${program.focus}</span></div>
    <h2>${escapeHtml(program.name)}</h2><p>College of Computer Studies</p>
    <div class="program-card-footer"><span>${demoDocuments.filter(doc => doc.program === program.code).length} illustrative demo records</span>
      <button class="button" data-action="select-program" data-program="${program.code}">Open workspace</button></div>
  </article>`).join("");
  main.innerHTML = `${pageHeading("Academic Programs", "CCS programs in the initial implementation scope.")}
    <p class="callout"><strong>Priority during development:</strong> BSIT and BSEMC. BSIS and BSCS are supported in the program model. The records shown are illustrative, not institutional data.</p>
    <section class="program-grid">${cards}</section>
    <section class="panel expansion-panel"><div class="panel-heading"><div><h2>Future college support</h2><p>Database and application design should accommodate additional colleges; these are not operational in this implementation.</p></div></div>
      <div class="future-colleges">${colleges.slice(1).map(college => `<div><span>${escapeHtml(college.name)}</span><small>${escapeHtml(college.status)}</small></div>`).join("")}</div>
    </section>`;
}

function renderAreas() {
  const areaCards = areas.map(area => `<article class="area-card panel">
    <div class="area-card-title"><span class="area-number">${area.id}</span><div><h2>Area ${area.id} — ${escapeHtml(area.name)}</h2><p>${area.subareas.length} sub-area${area.subareas.length === 1 ? "" : "s"}</p></div></div>
    <ul class="subarea-list">${area.subareas.map(subarea => `<li><span class="subarea-code">${subarea.id}</span><span>${escapeHtml(subarea.name)}</span></li>`).join("")}</ul>
  </article>`).join("");
  main.innerHTML = `${pageHeading("Accreditation Areas", "Configurable area taxonomy and survey instrument baseline.")}
    <p class="callout"><strong>Baseline status: proposed, pending SQMO confirmation.</strong> These 8 areas and 23 sub-areas reflect the project brief only. Official standards, criteria, guide questions, and suggested evidence have not been provided and are not invented here.</p>
    <section class="instrument-summary panel"><div><span class="eyebrow">SURVEY INSTRUMENT LIBRARY</span><h2>Arts &amp; Sciences, Business, and Education · 2025 revised baseline</h2><p>Taxonomy only · No source instrument imported · Not approved for program assignment</p></div><span class="status status-draft">Draft baseline</span></section>
    <section class="area-grid">${areaCards}</section>`;
}

function matchingDocuments() {
  const terms = state.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return demoDocuments.filter(doc => {
    const details = areaLookup[doc.area];
    const searchable = [
      doc.title, doc.description, doc.keywords, doc.id, doc.program, programName(doc.program),
      doc.area, `area ${doc.area.split(".")[0]}`, details?.area, details?.name,
      doc.status, doc.uploadedBy, doc.file
    ].join(" ").toLowerCase();
    return (state.program === "all" || doc.program === state.program)
      && (state.area === "all" || doc.area === state.area)
      && (state.status === "all" || doc.status === state.status)
      && terms.every(term => searchable.includes(term));
  });
}

function renderDocuments() {
  const docs = matchingDocuments();
  const rows = docs.length ? docs.map(doc => {
    const area = areaLookup[doc.area];
    return `<tr>
      <td><span class="doc-name">${escapeHtml(doc.title)}</span><span class="doc-type">Demonstration metadata only · ${escapeHtml(doc.id)}</span></td>
      <td>${escapeHtml(doc.program)}</td><td>${escapeHtml(doc.area)} · ${escapeHtml(area.name)}</td>
      <td>${statusTag(doc.status)}</td><td>${dateLabel(doc.updated)}</td>
      <td><div class="table-actions"><button data-action="view-document" data-id="${doc.id}">Details</button><button data-action="file-unavailable" data-id="${doc.id}">File</button></div></td>
    </tr>`;
  }).join("") : emptyRow(6, "No demonstration records match these filters.");
  main.innerHTML = `${pageHeading("Documents", "Central document repository preview. Search covers authorized metadata only in the production design.")}
    <section class="panel">
      <div class="panel-heading"><div><h2>Document repository</h2><p>${docs.length} illustrative record${docs.length === 1 ? "" : "s"} · No original files stored</p></div><button class="button button-primary" data-action="upload-unavailable">Upload document</button></div>
      <div class="filter-row">
        <input id="documentSearch" type="search" value="${escapeHtml(state.query)}" placeholder="Search title, description, keywords, program, area, or status..." aria-label="Search document metadata">
        <select id="documentProgram" aria-label="Filter by academic program"><option value="all" ${state.program === "all" ? "selected" : ""}>All CCS programs</option>${programOptions(state.program)}</select>
        <select id="statusFilter" aria-label="Filter by status"><option value="all">All statuses</option>${documentStatuses().map(status => `<option value="${status}" ${state.status === status ? "selected" : ""}>${status}</option>`).join("")}</select>
      </div>
      <p class="search-note">Both search bars use the same local keyword matcher in this demo. Semantic search, vector retrieval, file access controls, and protected storage are not implemented.</p>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>DOCUMENT / RECORD</th><th>PROGRAM</th><th>AREA / SUB-AREA</th><th>STATUS</th><th>LAST UPDATED</th><th>ACTIONS</th></tr></thead><tbody id="documentRows">${rows}</tbody></table></div>
    </section>`;
}

function documentStatuses() {
  return ["Draft", "Submitted", "Under Review", "Needs Revision", "Resubmitted", "Pending Review", "Verified", "Missing", "Needs Update"];
}

function emptyRow(columns, message) {
  return `<tr><td colspan="${columns}" class="empty-state">${escapeHtml(message)}</td></tr>`;
}

function renderSsr() {
  const areaOptions = areas.map(area => `<optgroup label="Area ${area.id} — ${escapeHtml(area.name)}">${area.subareas.map(subarea => `<option value="${subarea.id}">${subarea.id} — ${escapeHtml(subarea.name)}</option>`).join("")}</optgroup>`).join("");
  const evidence = demoDocuments.filter(doc => doc.program === state.program);
  main.innerHTML = `${pageHeading("Self-Survey Reports", "SSR narrative workspace for assigned programs, areas, and requirements.")}
    <p class="callout"><strong>Do not enter confidential or institutional narrative content in this static preview.</strong> Drafts are not saved to a server. A criterion-level workspace is unavailable until an approved instrument and its criteria are loaded.</p>
    <section class="selector-row panel"><label class="inline-field">Academic program<select id="programSelector">${programOptions(state.program)}</select></label>
      <label class="inline-field">Accreditation cycle<select disabled><option>Not configured</option></select></label></section>
    <section class="workspace-grid">
      <article class="panel editor-panel"><div class="panel-heading"><div><span class="eyebrow">NARRATIVE DRAFT</span><h2>Prepare an SSR narrative</h2><p>Draft → Submitted → Under Review → Needs Revision → Resubmitted → Verified</p></div></div>
        <div class="form-grid">
          <label class="form-field full">Area and sub-area<select id="ssrArea">${areaOptions}</select></label>
          <label class="form-field full">Applicable criterion<input disabled placeholder="Criterion unavailable — approved instrument not loaded"></label>
          <label class="form-field full">Narrative<textarea rows="9" placeholder="Narrative editor preview. Do not enter real institutional records here." aria-label="SSR narrative editor"></textarea></label>
        </div>
        <div class="editor-footer"><span class="form-note">Save, revision history, and submission require a secure backend and criterion association.</span><div><button class="button" data-action="draft-unavailable" disabled>Save draft</button><button class="button button-primary" data-action="submit-unavailable" disabled>Submit for review</button></div></div>
      </article>
      <aside class="panel evidence-panel"><div class="panel-heading"><div><h2>Supporting evidence</h2><p>${escapeHtml(state.program)} · demo metadata</p></div></div>
        <p class="search-note">Evidence associations and original files are unavailable in this preview.</p>
        <div class="evidence-list">${evidence.map(doc => `<div class="evidence-item"><span class="evidence-icon">▧</span><span><strong>${escapeHtml(doc.title)}</strong><small>${escapeHtml(doc.area)} · ${escapeHtml(doc.status)}</small></span></div>`).join("") || `<p class="empty-state">No illustrative records for this program.</p>`}</div>
        <button class="button evidence-button" data-action="evidence-unavailable">Associate evidence</button>
      </aside>
    </section>`;
}

function renderReview() {
  const stages = ["Draft", "Submitted", "Under Review", "Needs Revision", "Resubmitted", "Verified"];
  main.innerHTML = `${pageHeading("Review and Verification", "SQMO review queue and recorded human decisions.")}
    <p class="callout"><strong>AI never verifies or approves documentation.</strong> Verification must be a recorded human decision by an authorized reviewer. Proposed workflow statuses remain subject to SQMO validation.</p>
    <section class="panel workflow-panel"><div class="panel-heading"><div><h2>Proposed SSR workflow</h2><p>Preserve the exact submitted version and full reviewer history when implemented.</p></div></div>
      <ol class="workflow-steps">${stages.map((stage, index) => `<li><span>${index + 1}</span><strong>${stage}</strong></li>`).join("")}</ol>
    </section>
    <section class="panel queue-panel"><div class="panel-heading"><div><h2>Pending submissions and reviews</h2><p>Only permission-authorized records should appear here.</p></div><select disabled aria-label="Review status filter"><option>All review statuses</option></select></div>
      <div class="empty-panel"><span class="empty-icon">✓</span><strong>No live review queue</strong><p>Review records, comments, timestamps, revision requests, and verification decisions need the Django backend. Demo records are not submissions.</p></div>
    </section>`;
}

function renderReports() {
  main.innerHTML = `${pageHeading("Reports", "Preparation summaries and document history for authorized programs.", `<button class="button button-primary" data-action="export-csv">Export demo CSV</button>`)}
    <p class="callout"><strong>Report scope:</strong> this export contains demonstration document metadata only. Readiness, verified requirements, and accreditation results are unavailable until an approved instrument and completion rules are configured.</p>
    <section class="selector-row panel report-filters">
      <label class="inline-field">College<select disabled><option>College of Computer Studies</option></select></label>
      <label class="inline-field">Academic program<select id="programSelector">${programOptions(state.program)}</select></label>
      <label class="inline-field">Accreditation cycle<select disabled><option>Not configured</option></select></label>
      <label class="inline-field">Review status<select disabled><option>All statuses</option></select></label>
    </section>
    <section class="report-grid">
      <article class="panel report-card"><span class="eyebrow">DOCUMENT INVENTORY</span><h2>Illustrative record statuses</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>STATUS</th><th>RECORDS</th></tr></thead><tbody>${documentStatuses().map(status => `<tr><td>${statusTag(status)}</td><td>${demoDocuments.filter(doc => doc.status === status && (state.program === "all" || doc.program === state.program)).length}</td></tr>`).join("")}</tbody></table></div></article>
      <article class="panel report-card"><span class="eyebrow">NOT AVAILABLE</span><h2>Readiness and verification reports</h2><p>Verified requirements, missing requirements, pending reviews, revision requests, and readiness percentages require authorized criterion records and human review history.</p><button class="button" data-page="areas">View baseline status</button></article>
    </section>`;
}

function renderAdministration() {
  main.innerHTML = `${pageHeading("Administration", "System administrator workspace.")}
    <p class="callout"><strong>This SQMO preview is not an administrator account.</strong> Account approval, role assignment, permissions, audit logs, and technical settings must be implemented and enforced in the backend.</p>
    <section class="panel"><div class="empty-panel"><strong>No user directory is connected</strong><p>Never grant access based on email domain alone. Institutional Google sign-in, individual approval, and server-side authorization are not configured.</p></div></section>`;
}

function renderSettings() {
  const integrations = [
    ["Institutional Google OAuth", "Not configured"],
    ["Django authentication and authorization", "Not implemented"],
    ["PostgreSQL / pgvector", "Not connected"],
    ["Protected document storage", "Not connected"],
    ["Local Ollama and Qwen3 4B", "Not connected"],
    ["Approved survey instrument", "Not supplied"],
    ["HTTPS and institutional deployment", "Not configured"]
  ];
  main.innerHTML = `${pageHeading("Settings", "Demonstration environment and integration status.")}
    <p class="callout">The requested production stack is React, Django, PostgreSQL with pgvector, and local AI services. The repository currently contains only a static HTML/CSS/JavaScript demo; no backend, package manifest, credentials, or deployment services are present.</p>
    <section class="panel settings-panel"><div class="panel-heading"><div><h2>Configuration checklist</h2><p>No credentials or confidential information are stored by this demo.</p></div></div>
      <div class="settings-list">${integrations.map(([name, status]) => `<div><span>${escapeHtml(name)}</span><span class="status status-unconfigured">${escapeHtml(status)}</span></div>`).join("")}</div>
    </section>
    <section class="panel settings-panel"><div class="panel-heading"><div><h2>Readiness checkpoints</h2><p>Proposed institutional configuration only.</p></div></div>
      <p class="settings-copy">80% and 100% checkpoints have not been enabled. They are not PAASCU rating thresholds and must not automatically approve progression. SQMO completion rules and human verification are required.</p>
    </section>`;
}

function openDocument(id) {
  const doc = demoDocuments.find(record => record.id === id);
  if (!doc) {
    toast("The demonstration record is no longer available.");
    return;
  }
  const area = areaLookup[doc.area];
  document.getElementById("modalTitle").textContent = doc.title;
  document.getElementById("modalEyebrow").textContent = "DEMONSTRATION METADATA";
  document.getElementById("modalContent").innerHTML = `<div class="detail-list">
    <div class="detail-item"><small>College</small><strong>College of Computer Studies</strong></div>
    <div class="detail-item"><small>Academic program</small><strong>${escapeHtml(doc.program)} — ${escapeHtml(programName(doc.program))}</strong></div>
    <div class="detail-item"><small>Area and sub-area</small><strong>Area ${escapeHtml(doc.area.split(".")[0])} · ${escapeHtml(area.area)} / ${escapeHtml(doc.area)} ${escapeHtml(area.name)}</strong></div>
    <div class="detail-item"><small>Accreditation cycle</small><strong>Not configured</strong></div>
    <div class="detail-item"><small>Survey instrument version</small><strong>Draft taxonomy only</strong></div>
    <div class="detail-item"><small>Standard / criterion</small><strong>Not available — source instrument not supplied</strong></div>
    <div class="detail-item"><small>Review status</small><strong>${statusTag(doc.status)}</strong></div>
    <div class="detail-item"><small>Last modified</small><strong>${dateLabel(doc.updated)}</strong></div>
    <div class="detail-item"><small>Uploaded on / version</small><strong>Not available</strong></div>
    <div class="detail-item"><small>Uploaded by</small><strong>${escapeHtml(doc.uploadedBy)}</strong></div>
    <div class="detail-item"><small>File reference</small><strong>Not stored</strong></div>
  </div><p class="role-note">${escapeHtml(doc.description)}</p><p class="form-note">This record has no original file, version history, criterion association, or access-control record.</p>`;
  modal.hidden = false;
  document.getElementById("modalClose").focus();
}

function closeModal() {
  modal.hidden = true;
}

function exportCsv() {
  const records = matchingDocuments();
  const columns = ["Demo record ID", "Document title", "Program", "Area", "Sub-area", "Status", "Last updated", "Uploaded by"];
  const rows = [columns, ...records.map(doc => [doc.id, doc.title, doc.program, areaLookup[doc.area].area, `${doc.area} ${areaLookup[doc.area].name}`, doc.status, dateLabel(doc.updated), doc.uploadedBy])];
  const safeCell = value => {
    const text = String(value ?? "");
    const guarded = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${guarded.replace(/"/g, '""')}"`;
  };
  const csv = rows.map(row => row.map(safeCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "paascu-demo-document-metadata.csv";
  link.click();
  URL.revokeObjectURL(url);
  toast("Demo metadata CSV exported; no institutional results are included.");
}

function showNotifications() {
  const menu = document.getElementById("notificationMenu");
  menu.innerHTML = `<strong>Notifications</strong><p>No notifications in this demo preview. Live notifications require recorded backend events and permission-checked recipients.</p>`;
  menu.hidden = !menu.hidden;
  document.getElementById("notificationToggle").setAttribute("aria-expanded", String(!menu.hidden));
}

document.addEventListener("click", event => {
  const target = event.target.closest("[data-page],[data-action]");
  if (!target) return;
  if (target.dataset.page) {
    event.preventDefault();
    setPage(target.dataset.page);
    return;
  }
  const { action, id } = target.dataset;
  if (action === "view-document") openDocument(id);
  else if (action === "file-unavailable") toast("Original files are not stored in this demonstration.");
  else if (action === "upload-unavailable") toast("File upload is disabled until protected institutional storage and backend validation are configured.");
  else if (action === "draft-unavailable" || action === "submit-unavailable" || action === "evidence-unavailable") toast("This action requires the secure application backend and approved criterion records.");
  else if (action === "select-program") {
    state.program = target.dataset.program;
    setPage("dashboard");
  } else if (action === "export-csv") exportCsv();
  else if (action === "close-modal") closeModal();
});

document.getElementById("headerSearchForm").addEventListener("submit", event => {
  event.preventDefault();
  state.query = document.getElementById("headerSearch").value;
  state.program = "all";
  state.status = "all";
  state.area = "all";
  setPage("documents");
});

main.addEventListener("input", event => {
  if (event.target.id !== "documentSearch") return;
  state.query = event.target.value;
  document.getElementById("headerSearch").value = state.query;
  const body = document.getElementById("documentRows");
  if (!body) return;
  const docs = matchingDocuments();
  body.innerHTML = docs.length ? docs.map(doc => {
    const area = areaLookup[doc.area];
    return `<tr><td><span class="doc-name">${escapeHtml(doc.title)}</span><span class="doc-type">Demonstration metadata only · ${escapeHtml(doc.id)}</span></td>
      <td>${escapeHtml(doc.program)}</td><td>${escapeHtml(doc.area)} · ${escapeHtml(area.name)}</td><td>${statusTag(doc.status)}</td><td>${dateLabel(doc.updated)}</td>
      <td><div class="table-actions"><button data-action="view-document" data-id="${doc.id}">Details</button><button data-action="file-unavailable" data-id="${doc.id}">File</button></div></td></tr>`;
  }).join("") : emptyRow(6, "No demonstration records match these filters.");
  const count = document.querySelector(".panel-heading p");
  if (count) count.textContent = `${docs.length} illustrative record${docs.length === 1 ? "" : "s"} · No original files stored`;
});

main.addEventListener("change", event => {
  if (event.target.id === "documentProgram") state.program = event.target.value;
  else if (event.target.id === "statusFilter") state.status = event.target.value;
  else if (event.target.id === "programSelector") state.program = event.target.value;
  if (["documentProgram", "statusFilter"].includes(event.target.id)) renderDocuments();
  else if (event.target.id === "programSelector") renderPage();
});

document.getElementById("profileToggle").addEventListener("click", () => {
  const menu = document.getElementById("profileMenu");
  menu.hidden = !menu.hidden;
  document.getElementById("profileToggle").setAttribute("aria-expanded", String(!menu.hidden));
  document.getElementById("notificationMenu").hidden = true;
});

document.getElementById("notificationToggle").addEventListener("click", showNotifications);
document.getElementById("mobileMenu").addEventListener("click", () => {
  const open = document.getElementById("sidebar").classList.toggle("open");
  document.getElementById("sidebarScrim").classList.toggle("open", open);
  document.getElementById("mobileMenu").setAttribute("aria-expanded", String(open));
});
document.getElementById("sidebarScrim").addEventListener("click", closeNavigation);
document.getElementById("modalClose").addEventListener("click", closeModal);
modal.addEventListener("click", event => {
  if (event.target === modal) closeModal();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeModal();
    document.getElementById("profileMenu").hidden = true;
    document.getElementById("notificationMenu").hidden = true;
    closeNavigation();
  }
});

document.getElementById("profileAvatar").textContent = currentUser.initials;
document.getElementById("profileName").textContent = currentUser.fullName;
document.getElementById("profileRole").textContent = currentUser.name;
document.getElementById("profileIdentity").textContent = `${currentUser.name} · demonstration identity`;
renderPage();
