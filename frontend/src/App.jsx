import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  fetchAccreditationRecord,
  fetchAccreditationRecords,
  fetchAuthConfig,
  fetchCurrentUser,
  fetchHealth,
  postJson,
  signOut as requestSignOut,
} from "./api.js";
import {
  ReadinessView,
  ReviewQueueView,
  SubmissionView,
} from "./WorkflowViews.jsx";
import UserManagement from "./UserManagement.jsx";

const roleLabels = {
  college: "College user",
  sqmo: "SQMO reviewer",
  admin: "Administrator",
};

const programNames = {
  IT: "Information Technology",
  IS: "Information Systems",
  CS: "Computer Science",
  EMC: "Entertainment and Multimedia Computing",
};

function initials(value = "") {
  return value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function Icon({ name, className = "h-5 w-5" }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    records: <><path d="M7 3h10l4 4v14H7z" /><path d="M17 3v5h4M10 12h8M10 16h8" /></>,
    review: <><path d="M4 5h16M4 12h8M4 19h8" /><path d="m16 16 2 2 4-5" /></>,
    admin: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0M19 8v6M16 11h6" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  };
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  );
}

function Alert({ children, tone = "error" }) {
  const styles =
    tone === "warning"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : tone === "info"
        ? "border-blue-100 bg-blue-50 text-blue-900"
        : "border-rose-200 bg-rose-50 text-rose-800";
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm leading-6 ${styles}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

function LoadingPanel({ label = "Loading…" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700" aria-hidden="true" />
      {label}
    </div>
  );
}

function PageHeading({ eyebrow, title, description, children }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">{eyebrow}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function RecordTable({ records, onOpen }) {
  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <p className="font-semibold text-slate-800">No accreditation records found</p>
        <p className="mt-2 text-sm text-slate-500">Records assigned to your access scope will appear here.</p>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <caption className="sr-only">Accreditation records visible to your account</caption>
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3">Program</th>
              <th className="px-5 py-3">College</th>
              <th className="px-5 py-3">Instrument version</th>
              <th className="px-5 py-3"><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((record) => (
              <tr key={record.id} className="hover:bg-slate-50">
                <td className="px-5 py-4">
                  <span className="block font-semibold text-slate-900">{record.academic_program.code}</span>
                  <span className="mt-1 block text-sm text-slate-600">{record.academic_program.name}</span>
                </td>
                <td className="px-5 py-4 text-sm text-slate-700">{record.college.name}</td>
                <td className="px-5 py-4">
                  <span className="block text-sm font-medium text-slate-800">{record.instrument_version.instrument_code}</span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {record.instrument_version.version_number} · {record.instrument_version.title}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <button
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    onClick={() => onOpen(record.id)}
                    type="button"
                  >
                    View <Icon name="arrow" className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecordsView({
  role,
  colleges,
  records,
  loading,
  error,
  onRetry,
  onOpen,
}) {
  const [collegeFilter, setCollegeFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("all");
  const collegeIds = new Set(colleges.map((college) => college.id));
  const programOptions =
    role === "college"
      ? ["IT", "IS", "CS", "EMC"]
      : [...new Set(records.map((record) => record.academic_program.code))].sort();
  const availableColleges = [
    ...new Map(
      [...colleges, ...records.map((record) => record.college)].map((college) => [
        college.id,
        college,
      ]),
    ).values(),
  ];
  const visibleRecords = records.filter((record) => {
    const matchesCollege =
      role !== "sqmo" ||
      collegeFilter === "all" ||
      String(record.college.id) === collegeFilter;
    const matchesProgram =
      programFilter === "all" ||
      record.academic_program.code === programFilter;
    const withinCollegeScope =
      role !== "college" || collegeIds.has(record.college.id);
    return matchesCollege && matchesProgram && withinCollegeScope;
  });

  return (
    <>
      <PageHeading
        eyebrow={role === "sqmo" ? "Cross-college review access" : "College access"}
        title="Accreditation records"
        description={
          role === "sqmo"
            ? "Read-only records across colleges. Review queues and readiness metrics belong to the future submission workflow."
            : "Records are limited by the college assignments managed by your administrator."
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        {role === "sqmo" && (
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            College
            <select className="min-h-10 min-w-48 rounded-lg border border-slate-300 bg-white px-3 text-sm" value={collegeFilter} onChange={(event) => setCollegeFilter(event.target.value)}>
              <option value="all">All colleges</option>
              {availableColleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}
            </select>
          </label>
        )}
        <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
          Program
          <select className="min-h-10 min-w-48 rounded-lg border border-slate-300 bg-white px-3 text-sm" value={programFilter} onChange={(event) => setProgramFilter(event.target.value)}>
            <option value="all">All programs</option>
            {programOptions.map((code) => (
              <option key={code} value={code}>
                {code}{programNames[code] ? ` · ${programNames[code]}` : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="ml-auto text-sm text-slate-500" aria-live="polite">
          {loading ? "Loading records…" : `${visibleRecords.length} ${visibleRecords.length === 1 ? "record" : "records"}`}
        </p>
      </div>
      {error ? (
        <div className="space-y-3">
          <Alert>{error}</Alert>
          <button className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onRetry} type="button">Try again</button>
        </div>
      ) : loading ? (
        <LoadingPanel label="Loading accreditation records…" />
      ) : (
        <RecordTable records={visibleRecords} onOpen={onOpen} />
      )}
    </>
  );
}

function RecordDetail({ record, loading, error, onBack, onRetry }) {
  if (loading) return <LoadingPanel label="Loading record details…" />;
  if (error) {
    return (
      <div className="space-y-4">
        <Alert>{error}</Alert>
        <div className="flex gap-3">
          <button className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold" onClick={onRetry} type="button">Try again</button>
          <button className="min-h-10 rounded-lg px-4 text-sm font-semibold text-blue-800 hover:bg-blue-50" onClick={onBack} type="button">Back to records</button>
        </div>
      </div>
    );
  }
  if (!record) return null;

  return (
    <>
      <button className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to records
      </button>
      <PageHeading eyebrow="Accreditation record" title={`${record.academic_program.code} · ${record.academic_program.name}`} description={record.college.name} />
      <section className="max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white" aria-labelledby="instrument-heading">
        <div className="border-b border-slate-200 px-6 py-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Assigned survey instrument</p>
          <h2 id="instrument-heading" className="mt-2 text-xl font-bold text-slate-900">{record.instrument_version.title}</h2>
        </div>
        <dl className="grid gap-0 sm:grid-cols-2">
          <div className="border-b border-slate-100 px-6 py-5 sm:border-r">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Instrument code</dt>
            <dd className="mt-2 font-semibold text-slate-900">{record.instrument_version.instrument_code}</dd>
          </div>
          <div className="border-b border-slate-100 px-6 py-5">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Version</dt>
            <dd className="mt-2 font-semibold text-slate-900">{record.instrument_version.version_number}</dd>
          </div>
          <div className="border-b border-slate-100 px-6 py-5 sm:border-r">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Program</dt>
            <dd className="mt-2 font-semibold text-slate-900">{record.academic_program.code} · {record.academic_program.name}</dd>
          </div>
          <div className="border-b border-slate-100 px-6 py-5">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">College</dt>
            <dd className="mt-2 font-semibold text-slate-900">{record.college.name}</dd>
          </div>
          {record.notes && (
            <div className="px-6 py-5 sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</dt>
              <dd className="mt-2 text-sm leading-6 text-slate-700">{record.notes}</dd>
            </div>
          )}
        </dl>
      </section>
    </>
  );
}

function DashboardOverview({
  user,
  records,
  recordsLoading,
  recordsError,
  onRetryRecords,
  onViewRecords,
}) {
  if (user.role === "admin") {
    return (
      <>
        <PageHeading eyebrow="Administration" title="Admin Dashboard" description="Review account access and assign PAASCU roles. Submission approval remains exclusive to SQMO reviewers." />
        <section className="max-w-3xl rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Signed-in account</p>
          <p className="mt-2 text-xl font-bold text-slate-900">{user.username}</p>
          <p className="mt-2 text-sm text-slate-600">Role: <span className="font-semibold text-slate-900">{roleLabels.admin}</span></p>
          <p className="mt-4 text-sm text-slate-600">Use User Management to find accounts, review pending access, and update role or college assignments.</p>
          {user.is_staff ? (
            <a className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-900 px-4 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700" href="/admin/">Open Django Admin <Icon name="arrow" className="h-4 w-4" /></a>
          ) : (
            <Alert tone="info">Django Admin is available only to accounts separately authorized as staff. The Admin role assignment alone does not grant staff access.</Alert>
          )}
        </section>
      </>
    );
  }

  if (user.role === "sqmo") {
    return (
      <>
        <PageHeading eyebrow="SQMO workspace" title="SQMO Dashboard" description="Review scoped accreditation records, criterion readiness, and submitted claims. Decisions remain an internal documentation review." />
        <section className="rounded-xl border border-blue-100 bg-blue-50 p-5 sm:p-6">
          <p className="font-semibold text-blue-950">Read-only record access</p>
          <p className="mt-2 text-sm leading-6 text-blue-900">Your SQMO role can view records across colleges. Use Readiness for required criterion coverage and Review Queue for claim-by-claim verification.</p>
          {recordsError ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="text-sm text-rose-800" role="alert">{recordsError}</span>
              <button className="min-h-10 rounded-lg border border-blue-200 bg-white px-3 text-sm font-semibold text-blue-900" onClick={onRetryRecords} type="button">Try again</button>
            </div>
          ) : recordsLoading ? (
            <p className="mt-4 text-sm text-blue-900" role="status">Loading accessible records…</p>
          ) : records.length === 0 ? (
            <p className="mt-4 text-sm text-blue-900">No accreditation records are currently available.</p>
          ) : (
            <p className="mt-4 text-sm text-blue-900">{records.length} accessible {records.length === 1 ? "record" : "records"}.</p>
          )}
          <button className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-900 px-4 text-sm font-semibold text-white hover:bg-blue-800" onClick={onViewRecords} type="button">Browse records <Icon name="arrow" className="h-4 w-4" /></button>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeading eyebrow="College workspace" title="College Dashboard" description="Review criterion coverage for your assigned colleges and programs, then draft required SSR responses." />
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Assigned colleges</h2>
        {user.colleges.length ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {user.colleges.map((college) => (
              <li key={college.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs font-bold uppercase tracking-wide text-blue-800">{college.code}</span>
                <span className="mt-1 block font-semibold text-slate-900">{college.name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Alert tone="warning">Access pending. An administrator must assign a college before you can view records.</Alert>
        )}
        {recordsError ? (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="text-sm text-rose-800" role="alert">{recordsError}</span>
            <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700" onClick={onRetryRecords} type="button">Try again</button>
          </div>
        ) : recordsLoading ? (
          <p className="mt-5 text-sm text-slate-600" role="status">Loading assigned records…</p>
        ) : (
          <p className="mt-5 text-sm text-slate-600">{records.length} {records.length === 1 ? "visible record" : "visible records"}.</p>
        )}
        <button className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-900 px-4 text-sm font-semibold text-white hover:bg-blue-800" onClick={onViewRecords} type="button">Browse records <Icon name="arrow" className="h-4 w-4" /></button>
      </section>
    </>
  );
}

function App() {
  const [apiStatus, setApiStatus] = useState("checking");
  const [authConfig, setAuthConfig] = useState(null);
  const [user, setUser] = useState(null);
  const [authState, setAuthState] = useState("loading");
  const [authError, setAuthError] = useState("");
  const [records, setRecords] = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [selectedRecordId, setSelectedRecordId] = useState(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailRetry, setDetailRetry] = useState(0);
  const [activePage, setActivePage] = useState("dashboard");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  const handleExpiredSession = useCallback(() => {
    setUser(null);
    setRecords([]);
    setSelectedRecord(null);
    setSelectedRecordId(null);
    setSelectedSubmissionId(null);
    setAuthState("expired");
  }, []);

  const loadRecords = useCallback(async () => {
    setRecordsLoading(true);
    setRecordsError("");
    try {
      const result = await fetchAccreditationRecords();
      setRecords(result.results);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        handleExpiredSession();
      } else {
        setRecordsError("Accreditation records are unavailable right now. Try again.");
      }
    } finally {
      setRecordsLoading(false);
    }
  }, [handleExpiredSession]);

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const [health, config] = await Promise.all([
          fetchHealth(),
          fetchAuthConfig(),
        ]);
        if (!active) return;
        if (health.status !== "ok") throw new Error("Health check failed.");
        setApiStatus("connected");
        setAuthConfig(config);

        try {
          const currentUser = await fetchCurrentUser();
          if (!active) return;
          setUser(currentUser);
          setAuthState("authenticated");
        } catch (error) {
          if (!active) return;
          if (error instanceof ApiError && error.status === 401) {
            setAuthState("signed-out");
          } else {
            setAuthState("error");
            setAuthError("Unable to load your account. Please refresh and try again.");
          }
        }

        const query = new URLSearchParams(window.location.search);
        const code = query.get("auth_error");
        if (code) {
          setAuthError(
            {
              domain: "Sign-in requires an account in the configured school domain.",
              unverified: "Google did not verify this account’s email address.",
              provider: "This sign-in provider is not allowed.",
              config: "Google sign-in is unavailable until server configuration is complete.",
            }[code] || "Google sign-in could not be completed.",
          );
          window.history.replaceState({}, "", window.location.pathname);
        }
      } catch {
        if (active) {
          setApiStatus("unavailable");
          setAuthState("error");
          setAuthError("The Hub could not connect to its services. Please try again later.");
        }
      }
    }
    initialize();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      authState === "authenticated" &&
      user &&
      !user.access_pending &&
      ["college", "sqmo"].includes(user.role)
    ) {
      loadRecords();
    } else {
      setRecords([]);
    }
  }, [authState, user, loadRecords]);

  useEffect(() => {
    if (selectedRecordId === null || authState !== "authenticated") return undefined;
    let active = true;
    async function loadDetail() {
      setDetailLoading(true);
      setDetailError("");
      setSelectedRecord(null);
      try {
        const record = await fetchAccreditationRecord(selectedRecordId);
        if (active) setSelectedRecord(record);
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          handleExpiredSession();
        } else if (error instanceof ApiError && error.status === 404) {
          setDetailError("This record is unavailable or outside your access scope.");
        } else {
          setDetailError("Record details could not be loaded. Try again.");
        }
      } finally {
        if (active) setDetailLoading(false);
      }
    }
    loadDetail();
    return () => {
      active = false;
    };
  }, [selectedRecordId, authState, handleExpiredSession, detailRetry]);

  const role = user?.role;
  const navItems = useMemo(() => {
    if (!user || user.access_pending) return [];
    if (role === "admin") {
      return [
        { id: "dashboard", label: "Admin Dashboard", icon: "home" },
        { id: "users", label: "User Management", icon: "admin" },
      ];
    }
    const items = [
      { id: "dashboard", label: role === "sqmo" ? "SQMO Dashboard" : "College Dashboard", icon: "home" },
      { id: "records", label: "Accreditation Records", icon: "records" },
      { id: "readiness", label: "Readiness", icon: "review" },
    ];
    if (role === "sqmo") {
      items.push({ id: "review", label: "Review Queue", icon: "review" });
    }
    return items;
  }, [user, role]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      await requestSignOut();
      setUser(null);
      setRecords([]);
      setSelectedRecordId(null);
      setSelectedSubmissionId(null);
      setSelectedRecord(null);
      setAuthState("signed-out");
      setAccountMenuOpen(false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        handleExpiredSession();
      } else {
        setSignOutError("Sign-out failed. Please try again.");
      }
    } finally {
      setSigningOut(false);
    }
  }

  function navigate(page) {
    setActivePage(page);
    setSelectedRecordId(null);
    setSelectedSubmissionId(null);
    setMobileNavOpen(false);
  }

  function openSubmission(submissionId) {
    setSelectedRecordId(null);
    setSelectedSubmissionId(submissionId);
  }

  async function startSubmission(recordId, criterionId) {
    return postJson("/api/submissions/", {
      record_id: recordId,
      criterion_id: criterionId,
    });
  }

  const apiStatusLabel = {
    checking: "Checking services",
    connected: "Services connected",
    unavailable: "Services unavailable",
  }[apiStatus];

  if (authState === "loading") {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-100 px-5">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <Brand />
          <div className="mt-8"><LoadingPanel label="Checking your sign-in and access…" /></div>
        </div>
      </main>
    );
  }

  if (authState === "signed-out" || authState === "expired" || authState === "error") {
    return (
      <SignInScreen
        apiStatus={apiStatus}
        authConfig={authConfig}
        authError={authError}
        authState={authState}
      />
    );
  }

  if (user.access_pending || !user.role) {
    return (
      <PendingAccessScreen
        user={user}
        onSignOut={handleSignOut}
        signingOut={signingOut}
        signOutError={signOutError}
      />
    );
  }

  const title =
    selectedSubmissionId !== null
      ? role === "sqmo" ? "Submission review" : "Criterion submission"
      : selectedRecordId !== null
      ? "Record details"
      : activePage === "records"
        ? "Accreditation records"
        : activePage === "readiness"
          ? "Readiness"
          : activePage === "review"
            ? "Review Queue"
            : activePage === "users"
              ? "User Management"
              : role === "admin"
                ? "Admin Dashboard"
                : role === "sqmo"
                  ? "SQMO Dashboard"
                  : "College Dashboard";

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm sm:px-7">
        <div className="flex items-center gap-3">
          <button
            aria-expanded={mobileNavOpen}
            aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
            className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 lg:hidden"
            onClick={() => setMobileNavOpen((open) => !open)}
            type="button"
          >
            {mobileNavOpen ? <Icon name="close" /> : <span aria-hidden="true">☰</span>}
          </button>
          <Brand compact />
        </div>
        <div className="flex items-center gap-3">
          <span className={`hidden items-center gap-2 text-xs sm:flex ${apiStatus === "connected" ? "text-emerald-800" : "text-rose-800"}`} role="status">
            <span className={`h-2 w-2 rounded-full ${apiStatus === "connected" ? "bg-emerald-500" : "bg-rose-500"}`} aria-hidden="true" />
            {apiStatusLabel}
          </span>
          <div className="relative">
            <button
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
              onClick={() => setAccountMenuOpen((open) => !open)}
              type="button"
            >
              <span className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-xs font-bold text-blue-900">{initials(user.username)}</span>
              <span className="hidden max-w-40 sm:block">
                <span className="block truncate text-sm font-semibold">{user.username}</span>
                <span className="block text-xs text-slate-500">{roleLabels[role] || role}</span>
              </span>
              <Icon name="chevron" className="h-4 w-4 text-slate-500" />
            </button>
            {accountMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl" role="menu" aria-label="Account menu">
                <p className="truncate px-2 py-2 text-sm font-semibold text-slate-800">{user.username}</p>
                <p className="px-2 pb-3 text-xs text-slate-500">{roleLabels[role] || role}</p>
                {signOutError && <p className="mb-2 px-2 text-xs text-rose-700" role="alert">{signOutError}</p>}
                <button className="min-h-10 w-full rounded-lg px-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-50" disabled={signingOut} onClick={handleSignOut} role="menuitem" type="button">
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex min-h-[calc(100vh-72px)] max-w-[1600px]">
        {mobileNavOpen && (
          <button aria-label="Close navigation" className="fixed inset-0 z-10 bg-slate-950/40 lg:hidden" onClick={() => setMobileNavOpen(false)} type="button" />
        )}
        <aside className={`fixed bottom-0 left-0 top-[72px] z-20 flex w-[280px] flex-col border-r border-slate-200 bg-white px-4 py-5 transition-transform lg:sticky lg:top-[72px] lg:h-[calc(100vh-72px)] lg:translate-x-0 ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"}`} aria-label="Workspace navigation">
          <p className="px-3 pb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Workspace</p>
          <nav className="grid gap-1" aria-label="Main navigation">
            {navItems.map((item) => (
              <button
                aria-current={activePage === item.id && selectedRecordId === null && selectedSubmissionId === null ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 ${activePage === item.id && selectedRecordId === null && selectedSubmissionId === null ? "bg-blue-50 text-blue-950" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
                key={item.id}
                onClick={() => navigate(item.id)}
                type="button"
              >
                <Icon name={item.icon} className="h-[18px] w-[18px]" />
                {item.label}
              </button>
            ))}
            {role === "admin" && user.is_staff && (
              <a className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700" href="/admin/">
                <Icon name="admin" className="h-[18px] w-[18px]" /> Django Admin
              </a>
            )}
          </nav>
          <div className="mt-auto rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-800">Internal pre-accreditation</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">This workspace is for internal documentation review, not an official PAASCU decision.</p>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-7 sm:px-7 lg:px-10 lg:py-9" id="main-content" tabIndex="-1">
          <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4">
            <p className="text-sm font-semibold text-slate-500">{title}</p>
            <span className="rounded-full bg-slate-200/70 px-3 py-1 text-xs font-semibold text-slate-600">{roleLabels[role] || role}</span>
          </div>
          {selectedSubmissionId !== null ? (
            <SubmissionView
              submissionId={selectedSubmissionId}
              role={role}
              onBack={() => setSelectedSubmissionId(null)}
            />
          ) : selectedRecordId !== null ? (
            <RecordDetail
              record={selectedRecord}
              loading={detailLoading}
              error={detailError}
              onBack={() => setSelectedRecordId(null)}
              onRetry={() => setDetailRetry((retry) => retry + 1)}
            />
          ) : activePage === "readiness" && ["college", "sqmo"].includes(role) ? (
            <ReadinessView
              role={role}
              onOpenSubmission={openSubmission}
              onStartDraft={startSubmission}
            />
          ) : activePage === "review" && role === "sqmo" ? (
            <ReviewQueueView onOpenSubmission={openSubmission} />
          ) : activePage === "users" && role === "admin" ? (
            <UserManagement currentUserId={user.id} />
          ) : activePage === "records" && ["college", "sqmo"].includes(role) ? (
            <RecordsView
              role={role}
              colleges={user.colleges}
              records={records}
              loading={recordsLoading}
              error={recordsError}
              onRetry={loadRecords}
              onOpen={setSelectedRecordId}
            />
          ) : (
            <DashboardOverview
              user={user}
              records={records}
              recordsLoading={recordsLoading}
              recordsError={recordsError}
              onRetryRecords={loadRecords}
              onViewRecords={() => navigate("records")}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-950 text-lg font-bold text-white" aria-hidden="true">P</span>
      <span>
        <span className={`block font-bold tracking-tight text-slate-950 ${compact ? "text-sm" : "text-base"}`}>PAASCU Accreditation Hub</span>
        <span className="mt-0.5 block text-xs text-slate-500">Computer Studies · IT, IS, CS, and EMC</span>
      </span>
    </div>
  );
}

function SignInScreen({ apiStatus, authConfig, authError, authState }) {
  const errorCode = new URLSearchParams(window.location.search).get("auth_error");
  const errorMessage =
    authError ||
    (errorCode === "domain"
      ? "Sign-in requires an account in the configured school domain."
      : errorCode === "unverified"
        ? "Google did not verify this account’s email address."
        : errorCode === "config"
          ? "Google sign-in is unavailable until server configuration is complete."
          : "");

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-slate-100 px-5 py-12">
      <div className="absolute inset-x-0 top-0 h-2 bg-blue-950" aria-hidden="true" />
      <div className="pointer-events-none absolute -left-32 top-20 h-80 w-80 rounded-full bg-blue-200/40 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-36 -right-20 h-96 w-96 rounded-full bg-cyan-100/70 blur-3xl" aria-hidden="true" />
      <section className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-10">
        <Brand />
        <p className="mt-10 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Internal pre-accreditation workspace</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">Welcome</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Sign in with your verified institutional Google account to continue. Access is assigned separately by an administrator.</p>

        {errorMessage && <div className="mt-6"><Alert>{errorMessage}</Alert></div>}
        {authState === "expired" && <div className="mt-6"><Alert tone="warning">Your session has expired. Sign in again to continue.</Alert></div>}
        {apiStatus === "unavailable" && <div className="mt-6"><Alert>Django API unavailable. Try again when the service is running.</Alert></div>}

        <div className="mt-8">
          {authConfig?.google_sign_in_enabled ? (
            <a className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-blue-950 px-4 text-sm font-semibold text-white hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700" href="/accounts/google/login/">
              <GoogleMark /> Continue with Google
            </a>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950" role="status">
              Google sign-in is not configured. Configure the OAuth client and permitted school domain to enable sign-in.
            </div>
          )}
        </div>
        <p className="mt-5 text-xs leading-5 text-slate-500">Signing in does not automatically grant a role or college access. An administrator must assign your permissions.</p>
        <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>Internal use only</span>
          <span role="status">{apiStatus === "connected" ? "Service available" : apiStatus === "checking" ? "Checking service…" : "Service unavailable"}</span>
        </div>
      </section>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.73 9.5 24 9.5Z" transform="translate(2 2)" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.14-3.09-.4-4.55H24v9.02h12.94a11.07 11.07 0 0 1-4.8 7.27l7.78 6.04c4.54-4.19 7.06-10.36 7.06-17.78Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" transform="translate(2 2)" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.77l-7.78-6.04c-2.16 1.45-4.92 2.31-8.12 2.31-6.27 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="translate(2 0)" />
    </svg>
  );
}

function PendingAccessScreen({ user, onSignOut, signingOut, signOutError }) {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-5 py-12">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
        <Brand />
        <p className="mt-10 text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Access request pending</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-950">Your account is signed in</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{user.username} is authenticated, but no role or college assignment is available yet. Contact your system administrator to request access.</p>
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950" role="status">
          Access is not granted by Google sign-in. Accreditation records remain unavailable until an administrator assigns your permissions.
        </div>
        {signOutError && <p className="mt-4 text-sm text-rose-700" role="alert">{signOutError}</p>}
        <button className="mt-6 min-h-11 rounded-lg bg-blue-950 px-5 text-sm font-semibold text-white hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50" disabled={signingOut} onClick={onSignOut} type="button">
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </section>
    </main>
  );
}

export default App;
