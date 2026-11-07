const areas = {
  "3.1": { area: "Area 3 — Resource Management", name: "Human Resources" },
  "3.3": { area: "Area 3 — Resource Management", name: "Learning, Physical, and IT Resources" },
  "4.1": { area: "Area 4 — Teaching-Learning", name: "Curricular Programs" },
  "4.2": { area: "Area 4 — Teaching-Learning", name: "Teaching and Learning Methods" },
  "4.3": { area: "Area 4 — Teaching-Learning", name: "Assessment Methods" },
  "8.1": { area: "Area 8 — Results", name: "Educational Results" },
  "8.2": { area: "Area 8 — Results", name: "Community Engagement and Service Results" },
  "8.3": { area: "Area 8 — Results", name: "Research Results" }
};

const roles = {
  admin: { name: "CCS Administrator", label: "Administrator", initials: "CA", areas: Object.keys(areas) },
  coordinator: { name: "Liza Tan", label: "Accreditation Coordinator", initials: "LT", areas: Object.keys(areas) },
  area: { name: "Omar Valdez", label: "Area Coordinator", initials: "OV", areas: ["4.1", "4.2", "4.3"] },
  professor: { name: "Maria Santos", label: "Professor", initials: "MS", areas: ["4.1", "4.2", "4.3"] },
  viewer: { name: "Ana Cruz", label: "Viewer", initials: "AC", areas: Object.keys(areas) }
};

const seedDocuments = [
  ["Faculty Profile 2026", "3.1", "Faculty Record", "Complete", "2026-09-15", "Juan Dela Cruz", "Faculty profile, academic credentials, and current areas of expertise."],
  ["Faculty Qualifications", "3.1", "Evidence", "Complete", "2026-09-14", "Maria Santos", "Verified degrees, licenses, and professional qualifications."],
  ["Faculty Development Plan", "3.1", "Report", "For Review", "2026-09-13", "Maria Santos", "Annual faculty development activities and evaluation."],
  ["Staff Development Records", "3.1", "Faculty Record", "Needs Update", "2026-06-18", "Ana Cruz", "Professional development records for academic support staff."],
  ["Faculty Organization Chart", "3.1", "Policy", "Incomplete", "2026-08-11", "Juan Dela Cruz", "Current CCS reporting structure and academic responsibilities."],
  ["Laboratory Inventory", "3.3", "Evidence", "Complete", "2026-09-12", "Carlo Reyes", "Inventory of laboratories, equipment, and instructional use."],
  ["Computer Laboratory Equipment List", "3.3", "Evidence", "Needs Update", "2026-07-02", "Carlo Reyes", "Workstation and equipment register for computer laboratories."],
  ["IT Infrastructure Report", "3.3", "Report", "Complete", "2026-09-10", "Nina Flores", "Network resources, service coverage, and infrastructure availability."],
  ["Library Resources Report", "3.3", "Report", "For Review", "2026-09-06", "Nina Flores", "Print and digital holdings supporting computer studies programs."],
  ["Classroom and Facilities Maintenance Log", "3.3", "Evidence", "Outdated", "2025-12-18", "Carlo Reyes", "Facilities availability, maintenance schedule, and service history."],
  ["Curriculum Map", "4.1", "Curriculum Document", "Complete", "2026-09-16", "Liza Tan", "Course sequence and mapping of program outcomes."],
  ["Program Educational Objectives", "4.1", "Curriculum Document", "Complete", "2026-08-30", "Liza Tan", "Published program objectives and graduate capabilities."],
  ["Course Syllabus Collection", "4.1", "Curriculum Document", "For Review", "2026-09-11", "Maria Santos", "Course syllabi with outcomes, learning activities, and assessments."],
  ["Teaching Methodology Report", "4.2", "Report", "Incomplete", "2026-08-20", "Maria Santos", "Faculty teaching approaches and classroom activities."],
  ["Digital Learning Materials", "4.2", "Evidence", "Complete", "2026-09-08", "Maria Santos", "Technology-assisted learning resources for course sections."],
  ["Assessment Plan and Tools", "4.3", "Assessment Document", "Needs Update", "2026-07-21", "Maria Santos", "Assessment strategies, rubrics, and course outcome alignment."],
  ["Student Evaluation Report", "4.3", "Report", "For Review", "2026-09-03", "Ana Cruz", "Student performance evaluation and assessment feedback."],
  ["Student Achievement Report", "8.1", "Report", "Complete", "2026-09-16", "Omar Valdez", "Student achievement and learning outcome results."],
  ["Graduation Rate Report", "8.1", "Report", "Incomplete", "2026-08-12", "Omar Valdez", "Graduation, completion, retention, and progression results."],
  ["Community Outreach Report", "8.2", "Community Engagement Document", "Complete", "2026-09-05", "Ana Cruz", "Community projects, participation, partners, and service results."],
  ["Community Engagement Documentation", "8.2", "Evidence", "Missing", "", "Ana Cruz", "Supporting evidence for community partnerships and service-learning."],
  ["Research Publication List 2025", "8.3", "Research Document", "Needs Update", "2026-06-13", "Carlo Reyes", "Faculty and student publications and conference proceedings for 2025."],
  ["Faculty Research Report", "8.3", "Report", "For Review", "2026-09-02", "Carlo Reyes", "Faculty research projects, publications, and grant activity."],
  ["Student Research Projects", "8.3", "Research Document", "Missing", "", "Liza Tan", "Student-led research projects and presentation evidence."]
].map((row, index) => ({
  id: `DMS-${1001 + index}`, title: row[0], areaKey: row[1], type: row[2], status: row[3],
  updated: row[4], responsible: row[5], description: row[6], created: row[4] || "2026-01-15", file: ""
}));

const storageKey = "ccsPaascuDmsDocuments";
let documents = loadDocuments();
let activeRole = safeGet("ccsPaascuDemoRole") in roles ? safeGet("ccsPaascuDemoRole") : "professor";
let currentPage = "dashboard";
let currentArea = "all";
let currentQuery = "";
let activeDocumentQuery = "";
let toastTimer;
const main = document.getElementById("mainContent");
const modal = document.getElementById("modalBackdrop");

function safeGet(key) {
  try { return localStorage.getItem(key); }
  catch (error) { console.warn("Browser storage is unavailable:", error); return null; }
}
function loadDocuments() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? JSON.parse(saved) : seedDocuments.map(doc => ({ ...doc }));
  } catch (error) {
    console.error("Could not load saved demo documents:", error);
    return seedDocuments.map(doc => ({ ...doc }));
  }
}
function saveDocuments() {
  try { localStorage.setItem(storageKey, JSON.stringify(documents)); }
  catch (error) { console.error("Could not save demo documents:", error); toast("Could not save changes in browser storage."); }
}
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
function role() { return roles[activeRole]; }
function isManager() { return activeRole === "admin" || activeRole === "coordinator"; }
function canEdit(doc) {
  if (isManager()) return true;
  if (activeRole === "area") return role().areas.includes(doc.areaKey);
  return activeRole === "professor" && role().areas.includes(doc.areaKey) && doc.responsible === role().name;
}
function visibleDocuments() {
  return documents.filter(doc => role().areas.includes(doc.areaKey) && !doc.archived);
}
function toast(message) {
  const element = document.getElementById("toast");
  element.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.textContent = "", 2600);
}
function statusTag(status) {
  return `<span class="status ${String(status).toLowerCase().replace(/\s+/g, "-")}">${escapeHtml(status)}</span>`;
}
function updateRoleView() {
  const current = role();
  document.getElementById("profileAvatar").textContent = current.initials;
  document.getElementById("profileName").textContent = current.name;
  document.getElementById("profileRole").textContent = current.label;
  document.getElementById("roleSwitchList").innerHTML = Object.entries(roles).map(([key, value]) => `
    <button class="role-option ${activeRole === key ? "selected" : ""}" data-role="${key}">
      <span class="role-option-avatar">${value.initials}</span>
      <span><strong>${value.label}</strong><small>${value.name}</small></span>
    </button>`).join("");
  document.querySelectorAll(".admin-only").forEach(item => { item.hidden = !["admin", "coordinator"].includes(activeRole); });
  document.querySelectorAll("[data-area]").forEach(item => { item.hidden = !current.areas.includes(item.dataset.area); });
}
function setRole(nextRole) {
  if (!roles[nextRole]) return;
  activeRole = nextRole;
  try { localStorage.setItem("ccsPaascuDemoRole", nextRole); }
  catch (error) { console.warn("Could not save selected demo role:", error); }
  currentPage = "dashboard";
  currentArea = "all";
  currentQuery = "";
  activeDocumentQuery = "";
  updateRoleView();
  renderPage();
  document.getElementById("profileMenu").hidden = true;
}
function setPage(page) {
  if (["users"].includes(page) && activeRole !== "admin") {
    toast("Users is only available in the Administrator demo role.");
    return;
  }
  if (page === "reports" && !isManager()) {
    toast("Reports are only available to coordinators and administrators.");
    return;
  }
  currentPage = page;
  currentArea = "all";
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarScrim").classList.remove("open");
  renderPage();
  window.scrollTo(0, 0);
}
function setArea(area) {
  if (!role().areas.includes(area)) {
    toast("This sub-area is outside the current role's access.");
    return;
  }
  currentArea = area;
  currentPage = "documents";
  renderPage();
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarScrim").classList.remove("open");
}
function updateNavigation() {
  document.querySelectorAll(".side-link").forEach(link => {
    link.classList.toggle("active", link.dataset.page === currentPage && !currentArea);
    if (link.dataset.area) link.classList.toggle("active", currentPage === "documents" && link.dataset.area === currentArea);
  });
}
function renderPage() {
  const pages = { dashboard: renderDashboard, documents: renderDocuments, reports: renderReports, users: renderUsers };
  (pages[currentPage] || renderDashboard)();
  updateNavigation();
}

function renderDashboard() {
  const list = visibleDocuments();
  const cards = [
    ["Total Documents", list.length],
    ["Complete Documents", list.filter(doc => doc.status === "Complete" || doc.status === "Updated").length],
    ["Missing Documents", list.filter(doc => doc.status === "Missing").length],
    ["Needs Update", list.filter(doc => ["Needs Update", "Outdated"].includes(doc.status)).length]
  ];
  const areaNumbers = [...new Set(role().areas.map(key => key[0]))];
  const areaNames = { "3": "Resource Management", "4": "Teaching-Learning", "8": "Results" };
  const areaCards = areaNumbers.map(number => {
    const subareas = role().areas.filter(key => key.startsWith(number));
    return `<section class="area-card"><h2>Area ${number} — ${areaNames[number]}</h2><p>${subareas.length} sub-area${subareas.length === 1 ? "" : "s"} · ${list.filter(doc => doc.areaKey.startsWith(number)).length} documents</p>
      <div class="subarea-list">${subareas.map(key => {
        const meta = areas[key];
        const total = list.filter(doc => doc.areaKey === key).length;
        return `<div class="subarea-row"><span><b>${key}</b>${escapeHtml(meta.name)} · ${total} documents</span><button data-area="${key}">View documents</button></div>`;
      }).join("")}</div></section>`;
  }).join("");
  const heading = activeRole === "professor" ? `Welcome, ${role().name}` : `Welcome, ${role().name}`;
  main.innerHTML = `<section class="page-heading"><div><h1>${heading}</h1><p>CCS PAASCU document preparation overview for your assigned areas.</p></div><button class="button button-primary" data-page="documents">View documents</button></section>
    <section class="summary-grid">${cards.map(card => `<article class="summary-card"><span>${card[0]}</span><strong>${card[1]}</strong></article>`).join("")}</section>
    <h2 class="section-title">Accreditation Areas and Sub-Areas</h2><section class="area-grid">${areaCards}</section>`;
}

function filterDocuments() {
  const query = parseDocumentQuery(activeDocumentQuery);
  const status = document.getElementById("statusFilter")?.value || "all";
  return visibleDocuments().filter(doc => {
    const area = areas[doc.areaKey];
    const searchableText = [doc.title, doc.description, doc.keywords, doc.areaKey, area.name, area.area, doc.status, doc.responsible, doc.type]
      .join(" ").toLowerCase();
    const matchTerms = query.terms.every(term => searchableText.includes(term));
    const matchArea = !query.area || (query.area.length === 1
      ? doc.areaKey.startsWith(query.area)
      : doc.areaKey === query.area);
    const matchStatus = (!query.status || query.status.includes(doc.status)) && (status === "all" || doc.status === status);
    return matchTerms && matchArea && matchStatus && (currentArea === "all" || doc.areaKey === currentArea);
  });
}
function parseDocumentQuery(value) {
  let query = value.trim().toLowerCase();
  let areaFilter = "";
  const areaMatch = query.match(/\barea\s*(3|4|8)(?:\s*[.-]\s*(1|2|3))?\b/);
  if (areaMatch) {
    areaFilter = areaMatch[2] ? `${areaMatch[1]}.${areaMatch[2]}` : areaMatch[1];
    query = query.replace(areaMatch[0], " ");
  } else {
    const subareaMatch = query.match(/\b(3\.[13]|4\.[123]|8\.[123])\b/);
    if (subareaMatch) {
      areaFilter = subareaMatch[1];
      query = query.replace(subareaMatch[0], " ");
    }
  }
  Object.values(areas).forEach(({ name, area }) => {
    query = query.replace(name.toLowerCase(), " ").replace(area.toLowerCase(), " ");
  });

  let statusFilter = null;
  const statusPatterns = [
    { pattern: /\b(?:missing|missed)\b/, statuses: ["Missing"] },
    { pattern: /\b(?:needs?\s+(?:an?\s+)?updat(?:e|ing)|updat(?:e|ing)|outdated|overdue)\b/, statuses: ["Needs Update", "Outdated"] },
    { pattern: /\b(?:incomplete|unfinished)\b/, statuses: ["Incomplete"] },
    { pattern: /\b(?:for\s+review|pending\s+review|under\s+review)\b/, statuses: ["For Review"] },
    { pattern: /\b(?:complete|completed)\b/, statuses: ["Complete", "Updated"] },
    { pattern: /\bupdated\b/, statuses: ["Updated"] }
  ];
  for (const entry of statusPatterns) {
    if (entry.pattern.test(query)) {
      statusFilter = entry.statuses;
      query = query.replace(entry.pattern, " ");
      break;
    }
  }
  const ignoredWords = new Set(["a", "an", "and", "are", "all", "about", "by", "documents", "document", "find", "for", "in", "me", "need", "of", "show", "the", "to", "under", "which", "with", "related"]);
  const terms = query.replace(/[^\w\s.-]/g, " ").split(/\s+/).filter(term => term.length > 1 && !ignoredWords.has(term));
  return { area: areaFilter, status: statusFilter, terms };
}
function renderDocumentRows() {
  const rows = filterDocuments();
  const holder = document.getElementById("documentRows");
  if (!holder) return;
  holder.innerHTML = rows.length ? rows.map(doc => `<tr>
    <td><span class="doc-name">${escapeHtml(doc.title)}</span><span class="doc-type">${escapeHtml(doc.type)}</span></td>
    <td>${escapeHtml(doc.areaKey)} · ${escapeHtml(areas[doc.areaKey].name)}</td>
    <td>${statusTag(doc.status)}</td><td>${dateLabel(doc.updated)}</td>
    <td><div class="table-actions"><button data-action="view" data-id="${doc.id}">View</button><button data-action="download" data-id="${doc.id}">Download</button>${canEdit(doc) ? `<button data-action="edit" data-id="${doc.id}">Edit</button>` : ""}</div></td>
  </tr>`).join("") : `<tr><td colspan="5" class="empty-state">No documents match this search.</td></tr>`;
  document.getElementById("documentCount").textContent = `${rows.length} document${rows.length === 1 ? "" : "s"}`;
}
function renderDocuments() {
  const label = currentArea === "all" ? "Search Documents" : `${currentArea} — ${areas[currentArea].name}`;
  const uploadButton = activeRole === "viewer" ? "" : `<button class="button button-primary" data-action="upload">Upload Document</button>`;
  main.innerHTML = `<section class="page-heading"><div><h1>${label}</h1><p>Search, view, update, and download documents in your authorized areas.</p></div>${uploadButton}</section>
    <section class="panel"><div class="table-toolbar"><div><h2>Documents</h2><p id="documentCount"></p></div></div>
      <div class="filter-row"><input id="documentSearch" type="search" value="${escapeHtml(currentQuery)}" placeholder="Search names, descriptions, keywords, areas, or ask a question..." aria-label="Search documents">
      <select id="statusFilter" aria-label="Filter by document status"><option value="all">All statuses</option>${["Complete","Incomplete","Missing","Needs Update","For Review","Updated","Outdated"].map(s => `<option>${s}</option>`).join("")}</select></div>
      <p class="search-note">Natural-language search is simulated locally using document metadata; results are not generated by an AI service.</p>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>DOCUMENT NAME</th><th>SUB-AREA</th><th>STATUS</th><th>LAST UPDATED</th><th>ACTIONS</th></tr></thead><tbody id="documentRows"></tbody></table></div></section>`;
  renderDocumentRows();
}

function showModal(title, eyebrow, content) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalEyebrow").textContent = eyebrow;
  document.getElementById("modalContent").innerHTML = content;
  modal.hidden = false;
  document.getElementById("modalClose").focus();
}
function closeModal() { modal.hidden = true; }
function openDocument(id) {
  const doc = documents.find(item => item.id === id);
  if (!doc) return;
  const area = areas[doc.areaKey];
  showModal(doc.title, "DOCUMENT DETAILS", `<div class="detail-list">
    <div class="detail-item"><small>Sub-area</small><strong>${escapeHtml(doc.areaKey)} · ${escapeHtml(area.name)}</strong></div>
    <div class="detail-item"><small>Area</small><strong>${escapeHtml(area.area)}</strong></div>
    <div class="detail-item"><small>Status</small><strong>${statusTag(doc.status)}</strong></div>
    <div class="detail-item"><small>Last updated</small><strong>${dateLabel(doc.updated)}</strong></div>
    <div class="detail-item"><small>Document type</small><strong>${escapeHtml(doc.type)}</strong></div>
    <div class="detail-item"><small>Responsible person</small><strong>${escapeHtml(doc.responsible)}</strong></div>
    </div><p class="role-note">${escapeHtml(doc.description)}</p>
    <div class="modal-actions"><button class="button" data-action="download" data-id="${doc.id}">Download</button>${canEdit(doc) ? `<button class="button button-primary" data-action="edit" data-id="${doc.id}">Edit document</button>` : ""}</div>`);
}
function openEdit(doc = null) {
  const availableAreas = role().areas;
  if (doc && !canEdit(doc)) { toast("You cannot edit this document."); return; }
  if (!doc && activeRole === "viewer") { toast("Viewer access is read-only."); return; }
  const areaOptions = availableAreas.map(key => `<option value="${key}" ${doc?.areaKey === key ? "selected" : ""}>${key} · ${escapeHtml(areas[key].name)}</option>`).join("");
  const statusOptions = ["Complete","Incomplete","Missing","Needs Update","For Review","Updated","Outdated"];
  showModal(doc ? "Edit Document" : "Upload Document", "DOCUMENT INFORMATION", `<form id="documentForm"><div class="form-grid">
    <div class="form-field full"><label for="docTitle">Document name *</label><input id="docTitle" name="title" required maxlength="120" value="${escapeHtml(doc?.title || "")}"></div>
    <div class="form-field"><label for="docArea">Sub-area *</label><select id="docArea" name="areaKey" required>${areaOptions}</select></div>
    <div class="form-field"><label for="docType">Document type</label><select id="docType" name="type">${["Evidence","Exhibit","Report","Policy","Faculty Record","Curriculum Document","Assessment Document","Research Document","Other"].map(type => `<option ${doc?.type === type ? "selected" : ""}>${type}</option>`).join("")}</select></div>
    <div class="form-field"><label for="docStatus">Status</label><select id="docStatus" name="status">${statusOptions.map(status => `<option ${doc?.status === status || (!doc && status === "For Review") ? "selected" : ""}>${status}</option>`).join("")}</select></div>
    <div class="form-field"><label for="docResponsible">Responsible person</label><input id="docResponsible" name="responsible" required value="${escapeHtml(doc?.responsible || role().name)}" ${activeRole === "professor" ? "readonly" : ""}></div>
    <div class="form-field"><label for="docUpdated">Last updated</label><input id="docUpdated" name="updated" type="date" value="${doc?.updated || new Date().toISOString().slice(0,10)}"></div>
    <div class="form-field"><label for="docFile">File name</label><input id="docFile" name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.png"></div>
    <div class="form-field full"><label for="docKeywords">Search keywords</label><input id="docKeywords" name="keywords" value="${escapeHtml(doc?.keywords || "")}" placeholder="Comma-separated keywords"></div>
    <div class="form-field full"><label for="docDescription">Description</label><textarea id="docDescription" name="description">${escapeHtml(doc?.description || "")}</textarea><span class="form-note">Prototype stores document details and selected filename in this browser only, not file contents.</span></div>
    </div><div class="modal-actions"><button type="button" class="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">${doc ? "Save Changes" : "Add Document"}</button></div></form>`);
  document.getElementById("documentForm").addEventListener("submit", event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = event.currentTarget.elements.docFile.files[0];
    const values = {
      title: String(form.get("title")).trim(), areaKey: String(form.get("areaKey")),
      type: String(form.get("type")), status: String(form.get("status")),
      responsible: String(form.get("responsible")).trim(), updated: String(form.get("updated")),
      description: String(form.get("description")).trim(), keywords: String(form.get("keywords")).trim(),
      file: file?.name || doc?.file || ""
    };
    if (!values.title || !values.areaKey || !values.responsible) return;
    if (doc) Object.assign(doc, values);
    else documents.unshift({ ...values, id: `DMS-${Date.now()}`, created: values.updated });
    saveDocuments();
    closeModal();
    currentPage = "documents";
    renderPage();
    toast(doc ? "Document updated." : "Document added.");
  });
}
function downloadDocument(id) {
  const doc = documents.find(item => item.id === id);
  if (!doc) return;
  const content = [`Document: ${doc.title}`, `Area: ${areas[doc.areaKey].area}`, `Sub-area: ${doc.areaKey} ${areas[doc.areaKey].name}`, `Status: ${doc.status}`, `Last Updated: ${dateLabel(doc.updated)}`, `Responsible: ${doc.responsible}`, "", doc.description, "", "CCS PAASCU demo record. Original file content is not stored."].join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-record.txt`;
  link.click();
  URL.revokeObjectURL(url);
  toast("Document record downloaded.");
}

function renderReports() {
  const groups = [...new Set(role().areas.map(key => key[0]))];
  const reportAreas = groups.map(number => {
    const subKeys = role().areas.filter(key => key.startsWith(number));
    return `<section class="report-area"><h2>Area ${number} — ${number === "3" ? "Resource Management" : number === "4" ? "Teaching-Learning" : "Results"}</h2><table><tbody>${subKeys.map(key => {
      const docs = visibleDocuments().filter(doc => doc.areaKey === key);
      const complete = docs.filter(doc => ["Complete","Updated"].includes(doc.status)).length;
      return `<tr><td><strong>${key}</strong> · ${escapeHtml(areas[key].name)}</td><td>${docs.length} documents</td><td>${complete} complete</td><td>${docs.filter(doc => doc.status === "Missing").length} missing</td></tr>`;
    }).join("")}</tbody></table></section>`;
  }).join("");
  main.innerHTML = `<section class="page-heading"><div><h1>Reports</h1><p>Simple summary of documents by area and sub-area.</p></div><button class="button button-primary" data-action="export-csv">Export CSV</button></section>${reportAreas}`;
}
function renderUsers() {
  const matrix = [
    ["Administrator","View, upload, edit, reports, and users"],
    ["Accreditation Coordinator","Manage documents and generate reports"],
    ["Area Coordinator","Manage documents in assigned areas"],
    ["Professor","View assigned areas and submit own documents"],
    ["Viewer","View and download authorized documents only"]
  ];
  main.innerHTML = `<section class="page-heading"><div><h1>Users</h1><p>Demo roles and their main features.</p></div></section><section class="panel permission-grid"><table class="data-table"><thead><tr><th>ROLE</th><th>FEATURES</th></tr></thead><tbody>${matrix.map(item => `<tr><td><strong>${item[0]}</strong></td><td>${item[1]}</td></tr>`).join("")}</tbody></table></section><p class="role-note">Role access is for demonstration only and is not enforced by a server.</p>`;
}

function exportCsv() {
  const rows = [["Document Name","Sub-Area","Status","Last Updated","Responsible Person"], ...visibleDocuments().map(doc => [doc.title, `${doc.areaKey} ${areas[doc.areaKey].name}`, doc.status, dateLabel(doc.updated), doc.responsible])];
  const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "ccs-paascu-document-summary.csv";
  link.click();
  URL.revokeObjectURL(url);
  toast("CSV report exported.");
}

document.addEventListener("click", event => {
  const target = event.target.closest("[data-page],[data-area],[data-role],[data-action]");
  if (!target) return;
  if (target.dataset.page) { event.preventDefault(); setPage(target.dataset.page); return; }
  if (target.dataset.area) { setArea(target.dataset.area); return; }
  if (target.dataset.role) { setRole(target.dataset.role); return; }
  const { action, id } = target.dataset;
  if (action === "upload") openEdit();
  else if (action === "view") openDocument(id);
  else if (action === "download") downloadDocument(id);
  else if (action === "edit") openEdit(documents.find(doc => doc.id === id));
  else if (action === "close-modal") closeModal();
});
document.getElementById("mainContent").addEventListener("input", event => {
  if (event.target.id === "documentSearch") {
    currentQuery = event.target.value;
    activeDocumentQuery = currentQuery;
    renderDocumentRows();
  }
});
document.getElementById("mainContent").addEventListener("change", event => {
  if (event.target.id === "statusFilter") renderDocumentRows();
});
document.getElementById("profileToggle").addEventListener("click", () => {
  const menu = document.getElementById("profileMenu");
  menu.hidden = !menu.hidden;
  document.getElementById("profileToggle").setAttribute("aria-expanded", String(!menu.hidden));
});
document.getElementById("headerSearchForm").addEventListener("submit", event => {
  event.preventDefault();
  activeDocumentQuery = document.getElementById("headerSearch").value;
  currentPage = "documents";
  currentArea = "all";
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarScrim").classList.remove("open");
  renderPage();
  window.scrollTo(0, 0);
});
document.getElementById("mobileMenu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
  document.getElementById("sidebarScrim").classList.toggle("open");
});
document.getElementById("sidebarScrim").addEventListener("click", () => {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarScrim").classList.remove("open");
});
document.getElementById("modalClose").addEventListener("click", closeModal);
modal.addEventListener("click", event => { if (event.target === modal) closeModal(); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { closeModal(); document.getElementById("profileMenu").hidden = true; }
});

updateRoleView();
renderPage();
