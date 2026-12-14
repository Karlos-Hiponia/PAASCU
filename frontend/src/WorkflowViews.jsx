import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  deleteJson,
  fetchReadiness,
  fetchReviewQueue,
  fetchSubmission,
  fetchSubmissionComparison,
  patchJson,
  postForm,
  postJson,
} from "./api.js";

const ratingLabels = {
  supported: "Supported",
  partially_supported: "Partially Supported",
  insufficient_evidence: "Insufficient Evidence",
};

const submissionLabels = {
  missing: "Missing",
  draft: "Draft",
  for_review: "For Review",
  returned: "Returned",
  approved: "Approved",
};

function Alert({ children, tone = "error" }) {
  const styles =
    tone === "warning"
      ? "border-amber-200 bg-amber-50 text-amber-950"
      : tone === "info"
        ? "border-blue-100 bg-blue-50 text-blue-950"
        : "border-rose-200 bg-rose-50 text-rose-900";
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm leading-6 ${styles}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

function StatusBadge({ value, label }) {
  const theme = {
    missing: "bg-slate-100 text-slate-700",
    draft: "bg-amber-100 text-amber-900",
    for_review: "bg-blue-100 text-blue-900",
    returned: "bg-orange-100 text-orange-900",
    approved: "bg-emerald-100 text-emerald-900",
    complete: "bg-emerald-100 text-emerald-900",
    failed: "bg-rose-100 text-rose-900",
    not_run: "bg-slate-100 text-slate-700",
    running: "bg-blue-100 text-blue-900",
  }[value] || "bg-slate-100 text-slate-700";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${theme}`}>{label || submissionLabels[value] || value}</span>;
}

function Heading({ eyebrow, title, description, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.15em] text-blue-700">{eyebrow}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function SelectFilter({ label, value, options, onChange, valueOf, labelOf }) {
  return (
    <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
      {label}
      <select
        className="min-h-10 min-w-40 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="all">All {label.toLowerCase()}s</option>
        {options.map((option) => (
          <option key={valueOf(option)} value={valueOf(option)}>
            {labelOf(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ReadinessView({ role, onOpenSubmission, onStartDraft }) {
  const [filters, setFilters] = useState({
    cycle: "all",
    version_id: "all",
    college_id: "all",
    program_id: "all",
    area_id: "all",
    sub_area_id: "all",
  });
  const [data, setData] = useState(null);
  const [filterOptions, setFilterOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchReadiness(filters);
      setData(result);
      setFilterOptions((current) => current || result.filters);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Readiness data is unavailable.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  function setFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function handleStart(row) {
    setStarting(`${row.record_id}:${row.criterion.id}`);
    setError("");
    try {
      const submission = await onStartDraft(row.record_id, row.criterion.id);
      onOpenSubmission(submission.id);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The draft could not be started.");
      await load();
    } finally {
      setStarting("");
    }
  }

  const versionOptions = filterOptions?.versions || [];
  const areaOptions = (filterOptions?.areas || []).filter(
    (area) => filters.version_id === "all" || String(area.version_id) === filters.version_id,
  );
  const subAreaOptions = (filterOptions?.sub_areas || []).filter(
    (subArea) =>
      filters.area_id === "all" ||
      String(subArea.area_id) === filters.area_id,
  );

  return (
    <section>
      <Heading
        eyebrow={role === "sqmo" ? "SQMO workspace" : "College workspace"}
        title="Readiness"
        description="Readiness is approved required criteria divided by all applicable required criteria. Each criterion is counted once per program and cycle; missing submissions remain in the denominator."
      />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-6">
        <SelectFilter label="Cycle" value={filters.cycle} options={(filterOptions?.cycles || []).map((cycle) => ({ cycle }))} valueOf={(item) => item.cycle} labelOf={(item) => item.cycle} onChange={(value) => setFilter("cycle", value)} />
        <SelectFilter label="Instrument version" value={filters.version_id} options={versionOptions} valueOf={(item) => item.id} labelOf={(item) => `${item.version_number} · ${item.title}`} onChange={(value) => setFilter("version_id", value)} />
        {role === "sqmo" && <SelectFilter label="College" value={filters.college_id} options={filterOptions?.colleges || []} valueOf={(item) => item.id} labelOf={(item) => item.name} onChange={(value) => setFilter("college_id", value)} />}
        <SelectFilter label="Program" value={filters.program_id} options={filterOptions?.programs || []} valueOf={(item) => item.id} labelOf={(item) => `${item.code} · ${item.name}`} onChange={(value) => setFilter("program_id", value)} />
        <SelectFilter label="Area" value={filters.area_id} options={areaOptions} valueOf={(item) => item.id} labelOf={(item) => `${item.code} · ${item.title}`} onChange={(value) => { setFilter("area_id", value); setFilter("sub_area_id", "all"); }} />
        <SelectFilter label="Sub-area" value={filters.sub_area_id} options={subAreaOptions} valueOf={(item) => item.id} labelOf={(item) => `${item.code} · ${item.title}`} onChange={(value) => setFilter("sub_area_id", value)} />
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-blue-50 text-lg font-bold text-blue-950">
          {data?.readiness.percent === null || data?.readiness.percent === undefined ? "—" : `${data.readiness.percent}%`}
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Criterion readiness</p>
          <p className="mt-1 font-semibold text-slate-900">
            {loading ? "Calculating…" : data?.readiness.label || "Not configured"}
          </p>
          <p className="mt-1 text-xs text-slate-500">AI review status is separate from submission status.</p>
        </div>
      </div>
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600" role="status">Loading criterion coverage…</div>
      ) : !data?.rows.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-900">{data?.readiness.label === "Not configured" ? "Not configured" : "No applicable criteria"}</p>
          <p className="mt-2 text-sm text-slate-600">No required criteria are configured for this selected instrument and scope. No official wording is inferred.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <caption className="sr-only">Required criterion coverage and submission state</caption>
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  {role === "sqmo" && <th className="px-4 py-3">College</th>}
                  <th className="px-4 py-3">Program / cycle</th>
                  <th className="px-4 py-3">Area / sub-area</th>
                  <th className="px-4 py-3">Required criterion</th>
                  <th className="px-4 py-3">Submission status</th>
                  <th className="px-4 py-3">AI review</th>
                  <th className="px-4 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((row) => (
                  <tr key={`${row.record_id}:${row.criterion.id}`} className="align-top hover:bg-slate-50">
                    {role === "sqmo" && <td className="px-4 py-4">{row.college.name}</td>}
                    <td className="px-4 py-4">
                      <strong className="block">{row.program.code} · {row.program.name}</strong>
                      <span className="mt-1 block text-xs text-slate-500">{row.cycle} · {row.instrument_version.version_number}</span>
                    </td>
                    <td className="px-4 py-4 text-slate-700">
                      {row.area.code} · {row.area.title}<span className="block text-xs text-slate-500">{row.sub_area.code} · {row.sub_area.title}</span>
                    </td>
                    <td className="max-w-sm px-4 py-4">
                      <strong>{row.criterion.code}</strong> · {row.criterion.title}
                      {row.criterion.is_sample && <span className="mt-1 block text-xs font-semibold text-amber-800">Sample criterion · not official PAASCU wording</span>}
                    </td>
                    <td className="px-4 py-4"><StatusBadge value={row.status} /></td>
                    <td className="px-4 py-4"><StatusBadge value={row.ai_status} label={row.ai_status === "not_run" ? "Not run" : row.ai_status === "complete" ? "Complete" : row.ai_status} /></td>
                    <td className="px-4 py-4 text-right">
                      {row.submission_id ? (
                        <button className="min-h-9 rounded-lg px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50" onClick={() => onOpenSubmission(row.submission_id)} type="button">Open submission</button>
                      ) : row.can_start_draft ? (
                        <button className="min-h-9 rounded-lg bg-blue-950 px-3 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50" disabled={starting !== ""} onClick={() => handleStart(row)} type="button">{starting === `${row.record_id}:${row.criterion.id}` ? "Starting…" : "Start draft"}</button>
                      ) : <span className="text-xs text-slate-400">No submission</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export function ReviewQueueView({ onOpenSubmission }) {
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setQueue(await fetchReviewQueue());
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The review queue is unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section>
      <Heading eyebrow="SQMO workspace" title="Review Queue" description="Review current submission attempts across authorized colleges. AI findings appear in each submission before the SQMO decision controls." />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600" role="status">Loading review queue…</div>
      ) : queue?.results.length ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {queue.results.map((submission) => (
            <button key={submission.id} className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 text-left hover:bg-slate-50 last:border-b-0" onClick={() => onOpenSubmission(submission.id)} type="button">
              <span>
                <strong className="block text-slate-950">{submission.record.college.name} · {submission.record.program.code} · {submission.criterion.code}</strong>
                <span className="mt-1 block text-sm text-slate-600">{submission.criterion.title} · Attempt {submission.current_attempt?.attempt_number}</span>
              </span>
              <span className="flex items-center gap-2"><StatusBadge value={submission.current_attempt?.ai_status} label={`AI ${submission.current_attempt?.ai_status || "not run"}`} /><span className="text-sm font-semibold text-blue-800">Review →</span></span>
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">No submissions are waiting for review.</div>
      )}
    </section>
  );
}

function EvidenceLink({ evidence }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 p-3">
      <span className="min-w-0">
        <a className="font-semibold text-blue-800 underline" href={evidence.download_url}>{evidence.label} · {evidence.filename} · v{evidence.version_number}</a>
        <span className="mt-1 block text-xs text-slate-500">Status: {evidence.status}{evidence.page ? ` · page ${evidence.page}` : ""}{!evidence.is_readable ? " · unreadable" : ""}</span>
        {evidence.excerpt && <span className="mt-1 block text-sm text-slate-700">“{evidence.excerpt}”</span>}
      </span>
      {!evidence.is_readable && <StatusBadge value="failed" label="Unreadable" />}
    </li>
  );
}

function ClaimCard({ finding, submissionId, onRefresh, canReview }) {
  const [rating, setRating] = useState(finding.ai_rating);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const judgements = finding.judgment;

  async function sendJudgment(acceptAI) {
    setBusy(true);
    setError("");
    try {
      await postJson(`/api/submissions/${submissionId}/findings/${finding.id}/judgment/`, {
        accept_ai: acceptAI,
        rating,
        reason,
      });
      await onRefresh();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The finding could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Material claim {finding.claim_index}</p>
          <p className="mt-2 font-semibold leading-6 text-slate-950">{finding.claim}</p>
        </div>
        <StatusBadge value={finding.ai_rating} label={`AI · ${finding.ai_rating_label}`} />
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-700">{finding.explanation}</p>
      <section className="mt-4" aria-label="Citations to frozen evidence">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Evidence citations · frozen for this attempt</h3>
        {finding.citations.length ? (
          <ul className="mt-2 grid gap-2">{finding.citations.map((evidence) => <EvidenceLink key={evidence.id} evidence={evidence} />)}</ul>
        ) : (
          <p className="mt-2 text-sm text-amber-800">No readable evidence citation is available for this claim.</p>
        )}
      </section>
      {judgements ? (
        <div className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">
          <strong>SQMO judgment: {judgements.rating_label}</strong>
          <p className="mt-1">{judgements.accepted_ai_rating ? "Accepted AI rating" : `Correction: ${judgements.reason}`}</p>
          <p className="mt-1 text-xs">Verified by {judgements.reviewer} · {new Date(judgements.reviewed_at).toLocaleString()}</p>
        </div>
      ) : canReview ? (
        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4">
          <p className="text-sm font-semibold text-slate-800">Verify this AI finding</p>
          <button className="min-h-10 justify-self-start rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50" disabled={busy} onClick={() => sendJudgment(true)} type="button">Accept AI rating</button>
          <label className="grid max-w-md gap-1.5 text-xs font-semibold text-slate-700">
            Corrected rating
            <select className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" value={rating} onChange={(event) => setRating(event.target.value)}>
              {Object.entries(ratingLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid max-w-xl gap-1.5 text-xs font-semibold text-slate-700">
            Reason for correction (required)
            <textarea className="min-h-20 rounded-lg border border-slate-300 p-3 text-sm font-normal" value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <button className="min-h-10 justify-self-start rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50" disabled={busy || rating === finding.ai_rating || reason.trim().length < 5} onClick={() => sendJudgment(false)} type="button">Save correction</button>
          {error && <Alert>{error}</Alert>}
        </div>
      ) : (
        <p className="mt-4 text-xs text-slate-500">SQMO verification is pending.</p>
      )}
    </article>
  );
}

function ComparisonPanel({ comparison }) {
  if (!comparison?.available) {
    return <p className="mt-3 text-sm text-slate-600">{comparison?.detail || "Comparison is available after a returned attempt is resubmitted."}</p>;
  }
  return (
    <div className="mt-4 grid gap-4">
      <section className="rounded-xl border border-orange-200 bg-orange-50 p-4">
        <h3 className="font-semibold text-orange-950">Previous SQMO return feedback</h3>
        <p className="mt-2 text-sm leading-6 text-orange-950">{comparison.previous_feedback}</p>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-orange-800">College response · current attempt</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{comparison.college_response}</p>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="font-semibold text-slate-950">Narrative changes</h3>
          {comparison.narrative_changes.length ? (
            <ul className="mt-3 grid gap-2">
              {comparison.narrative_changes.map((change, index) => (
                <li className="rounded-lg border border-slate-100 p-3 text-sm" key={`${change.type}:${index}`}>
                  <StatusBadge value={change.type === "added" ? "complete" : change.type === "removed" ? "returned" : "for_review"} label={change.type === "replace" ? "Edited" : change.type} />
                  {change.old_text && <p className="mt-2 text-rose-800 line-through">{change.old_text}</p>}
                  {change.new_text && <p className="mt-2 text-emerald-900">{change.new_text}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-600">No readable narrative changes.</p>}
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="font-semibold text-slate-950">Evidence versions</h3>
          {comparison.evidence_changes.length ? (
            <ul className="mt-3 grid gap-2">
              {comparison.evidence_changes.map((change, index) => (
                <li key={`${change.label}:${index}`} className="rounded-lg border border-slate-100 p-3">
                  <p className="mb-2 font-semibold text-slate-900">{change.type}: {change.label}</p>
                  {change.old && <EvidenceLink evidence={change.old} />}
                  {change.new && <div className="mt-2"><EvidenceLink evidence={change.new} /></div>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-600">No evidence version changes.</p>}
        </section>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="font-semibold text-slate-950">Claim rating changes</h3>
        {comparison.matched_claims.map((claim, index) => (
          <p className="mt-2 text-sm text-slate-700" key={`matched:${index}`}>{claim.claim} · {ratingLabels[claim.old_rating]} → {ratingLabels[claim.new_rating]}</p>
        ))}
        {comparison.removed_claims.map((claim, index) => <p className="mt-2 text-sm text-orange-800" key={`removed:${index}`}>Removed claim: {claim}</p>)}
        {comparison.new_claims.map((claim, index) => <p className="mt-2 text-sm text-blue-800" key={`new:${index}`}>New claim: {claim}</p>)}
        {!comparison.matched_claims.length && !comparison.removed_claims.length && !comparison.new_claims.length && <p className="mt-2 text-sm text-slate-600">No claim findings are available for comparison.</p>}
      </section>
    </div>
  );
}

export function SubmissionView({ submissionId, role, onBack }) {
  const [submission, setSubmission] = useState(null);
  const [narrative, setNarrative] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [evidenceLabel, setEvidenceLabel] = useState("");
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [evidenceExcerpt, setEvidenceExcerpt] = useState("");
  const [evidencePage, setEvidencePage] = useState("");
  const [feedback, setFeedback] = useState("");
  const [comparison, setComparison] = useState(null);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const isSQMO = role === "sqmo";
  const isCollege = role === "college";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchSubmission(submissionId);
      setSubmission(result);
      setNarrative(result.draft_narrative || "");
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Submission could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [submissionId]);

  useEffect(() => {
    load();
  }, [load]);

  const attempt = submission?.current_attempt;
  const findings = attempt?.findings || [];
  const judgedCount = useMemo(() => findings.filter((finding) => finding.judgment).length, [findings]);
  const canEdit = isCollege && submission?.can_edit;
  const canReview = isSQMO && submission?.status === "for_review" && attempt?.ai_status === "complete";

  async function saveDraft() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await patchJson(`/api/submissions/${submissionId}/draft/`, { narrative });
      setNotice("Draft saved.");
      await load();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Draft could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    if (!evidenceFile) return;
    setBusy(true);
    setError("");
    setNotice("");
    const formData = new FormData();
    formData.append("label", evidenceLabel);
    formData.append("file", evidenceFile);
    formData.append("excerpt", evidenceExcerpt);
    if (evidencePage) formData.append("page", evidencePage);
    try {
      await postForm(`/api/submissions/${submissionId}/evidence/`, formData);
      setEvidenceLabel("");
      setEvidenceFile(null);
      setEvidenceExcerpt("");
      setEvidencePage("");
      event.target.reset();
      setNotice("Evidence version added to the draft.");
      await load();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Evidence could not be uploaded.");
    } finally {
      setBusy(false);
    }
  }

  async function removeEvidence(versionId) {
    setBusy(true);
    setError("");
    try {
      await deleteJson(`/api/submissions/${submissionId}/evidence/${versionId}/`);
      await load();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Evidence could not be removed from this draft.");
    } finally {
      setBusy(false);
    }
  }

  async function submitDraft() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await patchJson(`/api/submissions/${submissionId}/draft/`, { narrative });
      const result = await postJson(`/api/submissions/${submissionId}/submit/`);
      setSubmission(result);
      setNarrative(result.draft_narrative || "");
      setNotice(result.current_attempt?.ai_status === "failed" ? "Submitted, but the AI check failed. SQMO can retry it." : "Submission sent for SQMO review.");
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "Submission could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  async function runDecision(decision) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await postJson(`/api/submissions/${submissionId}/decision/`, {
        decision,
        feedback,
      });
      setSubmission(result);
      setNarrative(result.draft_narrative || "");
      setNotice(decision === "approve" ? "Approved for internal documentation review." : "Returned with feedback to the College.");
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "The SQMO decision could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function retryAI() {
    setBusy(true);
    setError("");
    try {
      setSubmission(await postJson(`/api/submissions/${submissionId}/ai/retry/`));
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : "AI review could not be retried.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleComparison() {
    if (comparisonOpen) {
      setComparisonOpen(false);
      return;
    }
    if (!comparison) {
      try {
        setComparison(await fetchSubmissionComparison(submissionId));
      } catch (requestError) {
        setError(requestError instanceof ApiError ? requestError.message : "Comparison could not be loaded.");
        return;
      }
    }
    setComparisonOpen(true);
  }

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600" role="status">Loading submission…</div>;
  if (!submission) {
    return (
      <div className="space-y-4">
        <Alert>{error || "Submission is unavailable or outside your access scope."}</Alert>
        <button className="min-h-10 rounded-lg px-3 text-sm font-semibold text-blue-800" onClick={onBack} type="button">Back</button>
      </div>
    );
  }

  const currentEvidence = canEdit ? submission.draft_evidence : (attempt?.evidence || []);
  const hasPreviousReturned = Boolean(attempt?.previous_attempt_id);
  const materialCount = findings.length;
  const readyToApprove = canReview && judgedCount === materialCount;

  return (
    <section className="mx-auto max-w-6xl">
      <button className="mb-5 min-h-10 rounded-lg px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50" onClick={onBack} type="button">← Back to {isSQMO ? "Review Queue" : "Readiness"}</button>
      <Heading
        eyebrow={`Attempt workflow · ${submission.record.cycle}`}
        title={`${submission.criterion.code} · ${submission.criterion.title}`}
        description={`${submission.record.college.name} · ${submission.record.program.code} · ${submission.record.instrument_version.version_number}`}
      >
        <StatusBadge value={submission.status} />
      </Heading>
      {submission.criterion.is_sample && <div className="mb-4"><Alert tone="warning">This is clearly labeled sample criterion content, not official PAASCU wording.</Alert></div>}
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {notice && <div className="mb-4"><Alert tone="info">{notice}</Alert></div>}

      {isCollege && attempt?.status === "returned" && attempt.return_feedback && (
        <div className="mb-5"><Alert tone="warning"><strong>Previous SQMO feedback:</strong> {attempt.return_feedback}</Alert></div>
      )}
      {hasPreviousReturned && (
        <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-semibold text-blue-950">Resubmission comparison</p><p className="mt-1 text-sm text-blue-900">Current attempt {attempt.attempt_number} · previously returned attempt {attempt.attempt_number - 1}</p></div>
            <button className="min-h-10 rounded-lg border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-950 hover:bg-blue-100" onClick={toggleComparison} type="button">{comparisonOpen ? "Hide comparison" : "Compare attempts"}</button>
          </div>
          {comparisonOpen && <ComparisonPanel comparison={comparison} />}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-950">{canEdit ? "SSR narrative draft" : "Submitted SSR narrative"}</h2>
            {canEdit ? (
              <>
                <textarea className="mt-3 min-h-48 w-full rounded-lg border border-slate-300 p-3 text-sm leading-6" value={narrative} onChange={(event) => setNarrative(event.target.value)} aria-label="SSR narrative" />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50" disabled={busy} onClick={saveDraft} type="button">Save draft</button>
                  <button className="min-h-10 rounded-lg bg-blue-950 px-4 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50" disabled={busy || !narrative.trim()} onClick={submitDraft} type="button">{busy ? "Working…" : "Submit for review"}</button>
                </div>
              </>
            ) : (
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{attempt?.narrative || submission.draft_narrative || "No narrative submitted."}</p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-950">{canEdit ? "Draft evidence" : "Evidence frozen for this attempt"}</h2>
              {attempt?.evidence_warning && <StatusBadge value={attempt.evidence_warning === "Missing" ? "missing" : "failed"} label={attempt.evidence_warning} />}
            </div>
            {currentEvidence.length ? (
              <ul className="mt-3 grid gap-2">
                {currentEvidence.map((evidence) => (
                  <li key={evidence.id} className="relative">
                    <EvidenceLink evidence={evidence} />
                    {canEdit && <button className="mt-1 min-h-8 rounded px-2 text-xs font-semibold text-rose-800 hover:bg-rose-50" disabled={busy} onClick={() => removeEvidence(evidence.id)} type="button">Remove from this draft</button>}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-amber-800">Missing evidence is recorded for this submission attempt.</p>}
            {canEdit && (
              <form className="mt-5 grid gap-3 border-t border-slate-100 pt-4" onSubmit={handleUpload}>
                <h3 className="text-sm font-semibold text-slate-800">Upload a new evidence version</h3>
                <label className="grid max-w-xl gap-1.5 text-xs font-semibold text-slate-700">Evidence label<input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal" required value={evidenceLabel} onChange={(event) => setEvidenceLabel(event.target.value)} /></label>
                <label className="grid max-w-xl gap-1.5 text-xs font-semibold text-slate-700">File (20 MB max)<input className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" type="file" required onChange={(event) => setEvidenceFile(event.target.files?.[0] || null)} /></label>
                <label className="grid max-w-xl gap-1.5 text-xs font-semibold text-slate-700">Readable excerpt (optional; required for a text citation when file is not .txt)<textarea className="min-h-20 rounded-lg border border-slate-300 p-3 text-sm font-normal" value={evidenceExcerpt} onChange={(event) => setEvidenceExcerpt(event.target.value)} /></label>
                <label className="grid max-w-xs gap-1.5 text-xs font-semibold text-slate-700">Page (optional)<input className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal" type="number" min="1" value={evidencePage} onChange={(event) => setEvidencePage(event.target.value)} /></label>
                <button className="min-h-10 justify-self-start rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50" disabled={busy || !evidenceFile || !evidenceLabel.trim()} type="submit">{busy ? "Uploading…" : "Add evidence"}</button>
              </form>
            )}
          </section>
        </div>

        <div className="space-y-5">
          {attempt && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">AI review · attempt {attempt.attempt_number}</p><h2 className="mt-1 font-bold text-slate-950">Claim-by-claim findings</h2></div>
                <StatusBadge value={attempt.ai_status} label={`AI ${attempt.ai_status}`} />
              </div>
              {attempt.ai_simulated && <div className="mt-4"><Alert tone="warning">Simulated AI review · advisory only · not a live AI service</Alert></div>}
              {attempt.ai_status === "failed" && (
                <div className="mt-4 space-y-3">
                  <Alert>{attempt.ai_error || "AI review failed; retry is required before approval."}</Alert>
                  {isSQMO && <button className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50" disabled={busy} onClick={retryAI} type="button">Retry AI check</button>}
                </div>
              )}
              {attempt.ai_status === "complete" && (
                <div className="mt-4 grid gap-3">
                  <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><strong>AI–SQMO agreement:</strong> {attempt.comparison.reviewed} reviewed · {attempt.comparison.agreements} agreements · {attempt.comparison.corrections} corrections</p>
                  {findings.length ? findings.map((finding) => <ClaimCard key={finding.id} finding={finding} submissionId={submissionId} onRefresh={load} canReview={canReview} />) : <Alert tone="info">The completed check found no material narrative claims.</Alert>}
                </div>
              )}
              {attempt.ai_status === "running" && <p className="mt-3 text-sm text-slate-600" role="status">AI check is running…</p>}
              {attempt.ai_status === "not_run" && <p className="mt-3 text-sm text-slate-600">AI check has not run yet.</p>}
            </section>
          )}

          {isSQMO && submission.status === "for_review" && (
            <section className="rounded-xl border border-blue-100 bg-blue-50 p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-800">SQMO decision</p>
              <h2 className="mt-1 font-bold text-blue-950">Verify before internal approval</h2>
              <p className="mt-2 text-sm leading-6 text-blue-950">Approval is internal documentation review only. AI results are advisory and never set the approval status.</p>
              <div className="mt-4 grid gap-3">
                <label className="grid gap-1.5 text-xs font-semibold text-blue-950">
                  Return feedback
                  <textarea className="min-h-24 rounded-lg border border-blue-200 bg-white p-3 text-sm font-normal" value={feedback} onChange={(event) => setFeedback(event.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button className="min-h-10 rounded-lg border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-950 hover:bg-blue-100 disabled:opacity-50" disabled={busy || feedback.trim().length < 5} onClick={() => runDecision("return")} type="button">Return with feedback</button>
                  <button className="min-h-10 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50" disabled={busy || !readyToApprove} onClick={() => runDecision("approve")} type="button">Approve internally</button>
                </div>
                {!readyToApprove && <p className="text-xs text-blue-950">Approval requires a completed AI check and SQMO judgment for each material finding ({judgedCount}/{materialCount} verified).</p>}
              </div>
            </section>
          )}

          {submission.attempts.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold text-slate-950">Attempt history</h2>
              <ol className="mt-3 grid gap-3">
                {submission.attempts.map((history) => (
                  <li className="rounded-lg border border-slate-100 p-3" key={history.id}>
                    <div className="flex flex-wrap justify-between gap-2"><strong>Attempt {history.attempt_number}</strong><StatusBadge value={history.status} /></div>
                    <p className="mt-1 text-xs text-slate-500">Submitted {new Date(history.submitted_at).toLocaleString()} · AI {history.ai_status}</p>
                    {history.return_feedback && <p className="mt-2 text-sm text-orange-900">Return feedback: {history.return_feedback}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
