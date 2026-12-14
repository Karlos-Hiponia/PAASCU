import { useCallback, useEffect, useState } from "react";
import { ApiError, fetchManagedUsers, updateManagedUser } from "./api.js";

const roleLabels = {
  admin: "Admin",
  sqmo: "SQMO",
  college: "College",
};

function accessDraft(user) {
  return {
    role: user.role || "",
    collegeIds: user.colleges.map((college) => college.id),
  };
}

export default function UserManagement({ currentUserId }) {
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState("all");
  const [data, setData] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveErrors, setSaveErrors] = useState({});
  const [savingId, setSavingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await fetchManagedUsers({ query, pending });
      setData(result);
      setDrafts(
        Object.fromEntries(
          result.results.map((user) => [user.id, accessDraft(user)]),
        ),
      );
    } catch (error) {
      setLoadError(
        error instanceof ApiError && error.status === 401
          ? "Your session has expired. Sign in again to manage access."
          : error.message || "Unable to load user accounts.",
      );
    } finally {
      setLoading(false);
    }
  }, [query, pending]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function updateDraft(userId, update) {
    setDrafts((current) => ({
      ...current,
      [userId]: { ...current[userId], ...update },
    }));
    setSaveErrors((current) => ({ ...current, [userId]: "" }));
  }

  async function saveUser(user) {
    const draft = drafts[user.id];
    if (!draft) return;
    setSavingId(user.id);
    setSaveErrors((current) => ({ ...current, [user.id]: "" }));
    try {
      const updated = await updateManagedUser(user.id, {
        role: draft.role || null,
        college_ids: draft.role === "college" ? draft.collegeIds : [],
      });
      setData((current) => ({
        ...current,
        results: current.results.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      }));
      setDrafts((current) => ({
        ...current,
        [updated.id]: accessDraft(updated),
      }));
    } catch (error) {
      setSaveErrors((current) => ({
        ...current,
        [user.id]:
          error instanceof ApiError && error.status === 401
            ? "Your session has expired. Sign in again."
            : error.message || "Unable to update this account.",
      }));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section aria-labelledby="user-management-heading" className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-800">
          Administration
        </p>
        <h1
          className="mt-2 text-2xl font-bold tracking-tight text-slate-950"
          id="user-management-heading"
        >
          User Management
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Assign PAASCU roles and college access. Django staff and superuser
          permissions are managed separately and are not changed here.
        </p>
      </header>

      <form
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(queryInput.trim());
        }}
      >
        <label className="grid gap-1 text-sm font-semibold text-slate-700">
          Search name or email
          <input
            className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Search users"
            type="search"
            value={queryInput}
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-slate-700">
          Access status
          <select
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
            onChange={(event) => setPending(event.target.value)}
            value={pending}
          >
            <option value="all">All accounts</option>
            <option value="true">Pending access</option>
            <option value="false">Access assigned</option>
          </select>
        </label>
        <button
          className="min-h-11 self-end rounded-lg bg-blue-950 px-5 text-sm font-semibold text-white hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          type="submit"
        >
          Search
        </button>
      </form>

      {loadError && (
        <div
          className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          role="alert"
        >
          {loadError}
          <button
            className="ml-3 font-semibold underline"
            onClick={loadUsers}
            type="button"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600" role="status">
          Loading user accounts…
        </p>
      ) : data && !loadError ? (
        <>
          <p className="text-sm text-slate-600" role="status">
            {data.count} {data.count === 1 ? "account" : "accounts"} found
          </p>
          {data.results.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="font-semibold text-slate-800">No accounts found</p>
              <p className="mt-1 text-sm text-slate-600">
                Try a different name or email, or change the access-status filter.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {data.results.map((user) => {
                const draft = drafts[user.id] || accessDraft(user);
                const isSelf = user.id === currentUserId;
                return (
                  <li
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                    key={user.id}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-bold text-slate-950">
                          {user.name || user.username}
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          {user.email || user.username}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          user.access_pending
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {user.access_pending ? "Access pending" : "Access assigned"}
                      </span>
                    </div>

                    {user.access_pending && user.pending_reason && (
                      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                        {user.pending_reason}
                      </p>
                    )}

                    <div className="mt-5 grid gap-5 md:grid-cols-[minmax(220px,0.7fr)_minmax(0,1.3fr)]">
                      <label className="grid content-start gap-1 text-sm font-semibold text-slate-700">
                        PAASCU role
                        <select
                          aria-label={`PAASCU role for ${user.name || user.username}`}
                          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-normal text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                          disabled={isSelf}
                          onChange={(event) =>
                            updateDraft(user.id, {
                              role: event.target.value,
                              collegeIds:
                                event.target.value === "college"
                                  ? draft.collegeIds
                                  : [],
                            })
                          }
                          value={draft.role}
                        >
                          <option value="">No role · revoke access</option>
                          {Object.entries(roleLabels).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        {isSelf && (
                          <span className="mt-1 text-xs text-slate-500">
                            You cannot change your own role here.
                          </span>
                        )}
                      </label>

                      <fieldset
                        className="min-w-0"
                        disabled={draft.role !== "college"}
                      >
                        <legend className="text-sm font-semibold text-slate-700">
                          College assignments
                        </legend>
                        {draft.role === "college" ? (
                          data.colleges.length ? (
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              {data.colleges.map((college) => (
                                <label
                                  className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3 text-sm text-slate-800"
                                  key={college.id}
                                >
                                  <input
                                    checked={draft.collegeIds.includes(college.id)}
                                    className="h-4 w-4 accent-blue-900"
                                    onChange={(event) => {
                                      const collegeIds = event.target.checked
                                        ? [...draft.collegeIds, college.id]
                                        : draft.collegeIds.filter(
                                            (id) => id !== college.id,
                                          );
                                      updateDraft(user.id, { collegeIds });
                                    }}
                                    type="checkbox"
                                  />
                                  <span>
                                    <span className="font-semibold">{college.code}</span>{" "}
                                    {college.name}
                                  </span>
                                </label>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-sm text-slate-600">
                              No colleges are configured yet.
                            </p>
                          )
                        ) : (
                          <p className="mt-2 text-sm text-slate-500">
                            Choose the College role to manage college access.
                          </p>
                        )}
                      </fieldset>
                    </div>

                    {draft.role === "college" && draft.collegeIds.length === 0 && (
                      <p className="mt-4 text-sm text-amber-900">
                        This College account will remain pending until at least one college is assigned.
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                      <button
                        className="min-h-10 rounded-lg bg-blue-950 px-4 text-sm font-semibold text-white hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-wait disabled:opacity-60"
                        disabled={savingId === user.id}
                        onClick={() => saveUser(user)}
                        type="button"
                      >
                        {savingId === user.id ? "Saving…" : "Save access"}
                      </button>
                      {saveErrors[user.id] && (
                        <p className="text-sm text-rose-800" role="alert">
                          {saveErrors[user.id]}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
}
