export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
  });

  if (!response.ok) {
    let message = `Request failed with HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body.detail) message = body.detail;
    } catch {
      // Keep the HTTP status as the surfaced error if the response is not JSON.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return null;
  return response.json();
}

export async function fetchCurrentUser() {
  return fetchJson("/api/me/");
}

export async function fetchManagedUsers({ query = "", pending = "all" } = {}) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (pending !== "all") params.set("pending", pending);
  const search = params.toString();
  return fetchJson(`/api/admin/users/${search ? `?${search}` : ""}`);
}

export async function updateManagedUser(id, access) {
  return patchJson(`/api/admin/users/${id}/`, access);
}

export async function fetchAccreditationRecords() {
  return fetchJson("/api/accreditation-records/");
}

export async function fetchAccreditationRecord(id) {
  return fetchJson(`/api/accreditation-records/${id}/`);
}

export async function fetchReadiness(filters = {}) {
  const params = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== "all" && value !== ""),
  );
  const query = params.toString();
  return fetchJson(`/api/readiness/${query ? `?${query}` : ""}`);
}

export async function fetchSubmission(id) {
  return fetchJson(`/api/submissions/${id}/`);
}

export async function fetchReviewQueue() {
  return fetchJson("/api/review-queue/");
}

export async function fetchSubmissionComparison(id) {
  return fetchJson(`/api/submissions/${id}/comparison/`);
}

async function csrfHeaders(headers = {}) {
  const { csrfToken } = await fetchJson("/api/auth/csrf/");
  return { ...headers, "X-CSRFToken": csrfToken };
}

export async function postJson(url, body = {}) {
  return fetchJson(url, {
    method: "POST",
    headers: await csrfHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
}

export async function patchJson(url, body = {}) {
  return fetchJson(url, {
    method: "PATCH",
    headers: await csrfHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
}

export async function postForm(url, formData) {
  return fetchJson(url, {
    method: "POST",
    headers: await csrfHeaders(),
    body: formData,
  });
}

export async function deleteJson(url) {
  return fetchJson(url, {
    method: "DELETE",
    headers: await csrfHeaders(),
  });
}

export async function fetchAuthConfig() {
  return fetchJson("/api/auth/config/");
}

export async function fetchHealth() {
  return fetchJson("/api/health/");
}

export async function signOut() {
  const { csrfToken } = await fetchJson("/api/auth/csrf/");
  return fetchJson("/api/auth/logout/", {
    method: "POST",
    headers: { "X-CSRFToken": csrfToken },
  });
}
