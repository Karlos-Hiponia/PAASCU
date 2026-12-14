import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "./App.jsx";

const collegeOne = { id: 1, code: "CCS", name: "College of Computer Studies" };
const collegeTwo = { id: 2, code: "ENG", name: "College of Engineering" };

const records = [
  {
    id: 11,
    college: collegeOne,
    academic_program: {
      id: 101,
      code: "IT",
      name: "Information Technology",
    },
    instrument_version: {
      id: 201,
      instrument_code: "PAASCU-DEMO",
      version_number: "DEMO-1.0",
      title: "Computer Studies Demo Instrument - Version 1",
    },
    notes: "IT record notes",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: 12,
    college: collegeOne,
    academic_program: {
      id: 102,
      code: "CS",
      name: "Computer Science",
    },
    instrument_version: {
      id: 201,
      instrument_code: "PAASCU-DEMO",
      version_number: "DEMO-1.0",
      title: "Computer Studies Demo Instrument - Version 1",
    },
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: 21,
    college: collegeTwo,
    academic_program: {
      id: 103,
      code: "IS",
      name: "Information Systems",
    },
    instrument_version: {
      id: 202,
      instrument_code: "PAASCU-DEMO",
      version_number: "DEMO-2.0",
      title: "Engineering Demo Instrument",
    },
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function installApi({
  user,
  records: recordList = [],
  detailErrorId,
  googleEnabled = true,
  managedUsers = [],
} = {}) {
  let userList = managedUsers.map((item) => ({ ...item }));
  const managementColleges = [
    { id: 1, code: "CCS", name: "College of Computer Studies" },
    { id: 2, code: "NUR", name: "College of Nursing" },
  ];
  const fetchMock = vi.fn(async (url, options = {}) => {
    if (url === "/api/health/") {
      return jsonResponse({ status: "ok" });
    }
    if (url === "/api/auth/csrf/") {
      return jsonResponse({ csrfToken: "test-csrf" });
    }
    if (url === "/api/auth/config/") {
      return jsonResponse({
        google_sign_in_enabled: googleEnabled,
        allowed_domain: googleEnabled ? "school.edu" : null,
      });
    }
    if (url === "/api/me/") {
      return user ? jsonResponse(user) : jsonResponse({ detail: "Authentication required." }, 401);
    }
    if (url === "/api/accreditation-records/") {
      return jsonResponse({ count: recordList.length, results: recordList });
    }
    if (url.startsWith("/api/admin/users/") && !url.match(/^\/api\/admin\/users\/\d+\/$/)) {
      const params = new URLSearchParams(String(url).split("?")[1] || "");
      const search = (params.get("q") || "").toLowerCase();
      const pendingFilter = params.get("pending") || "all";
      const filtered = userList.filter((item) => {
        const matchesSearch = !search ||
          `${item.name} ${item.email} ${item.username}`.toLowerCase().includes(search);
        const matchesPending = pendingFilter === "all" ||
          String(item.access_pending) === pendingFilter;
        return matchesSearch && matchesPending;
      });
      return jsonResponse({
        count: filtered.length,
        results: filtered,
        colleges: managementColleges,
        roles: [
          { value: "admin", label: "Admin" },
          { value: "sqmo", label: "SQMO" },
          { value: "college", label: "College" },
        ],
      });
    }
    const managedUserMatch = String(url).match(/^\/api\/admin\/users\/(\d+)\/$/);
    if (managedUserMatch && options.method === "PATCH") {
      const id = Number(managedUserMatch[1]);
      const body = JSON.parse(options.body);
      const updated = userList.find((item) => item.id === id);
      const colleges = managementColleges.filter((college) =>
        body.college_ids.includes(college.id),
      );
      Object.assign(updated, {
        role: body.role,
        colleges,
        access_pending: !body.role || (body.role === "college" && colleges.length === 0),
        access_status: !body.role || (body.role === "college" && colleges.length === 0)
          ? "pending"
          : "active",
        pending_reason: !body.role
          ? "Assign a role to grant access."
          : body.role === "college" && colleges.length === 0
            ? "Assign at least one college to enable College access."
            : "",
      });
      return jsonResponse(updated);
    }
    if (url === "/api/readiness/") {
      return jsonResponse({
        readiness: { approved: 0, applicable: 1, percent: 0, label: "0 of 1 required criteria approved" },
        filters: {
          cycles: ["2026 demo cycle"],
          colleges: [{ id: 1, name: collegeOne.name }],
          programs: [{ id: 101, code: "IT", name: "Information Technology" }],
          versions: [{ id: 201, version_number: "DEMO-1.0", title: "Computer Studies Demo Instrument" }],
          areas: [{ id: 301, code: "A1", title: "Sample area", version_id: 201 }],
          sub_areas: [{ id: 401, code: "A1.1", title: "Sample sub-area", area_id: 301 }],
        },
        rows: [{
          record_id: 11,
          cycle: "2026 demo cycle",
          college: collegeOne,
          program: { id: 101, code: "IT", name: "Information Technology" },
          instrument_version: { id: 201, version_number: "DEMO-1.0", title: "Computer Studies Demo Instrument" },
          area: { id: 301, code: "A1", title: "Sample area" },
          sub_area: { id: 401, code: "A1.1", title: "Sample sub-area" },
          standard: "S1",
          criterion: { id: 501, code: "SAMPLE-C1", title: "Sample criterion: evidence alignment", is_sample: true },
          status: "missing",
          ai_status: "not_run",
          submission_id: null,
          attempt_id: null,
          can_start_draft: true,
        }],
      });
    }
    if (url === "/api/submissions/" && options.method === "POST") {
      return jsonResponse({ id: 55 }, 201);
    }
    if (url === "/api/submissions/55/") {
      return jsonResponse({
        id: 55,
        status: "draft",
        draft_narrative: "",
        record: {
          id: 11,
          cycle: "2026 demo cycle",
          college: collegeOne,
          program: { id: 101, code: "IT", name: "Information Technology" },
          instrument_version: { id: 201, version_number: "DEMO-1.0", title: "Computer Studies Demo Instrument" },
        },
        criterion: { id: 501, code: "SAMPLE-C1", title: "Sample criterion: evidence alignment", description: "", is_sample: true },
        draft_evidence: [],
        current_attempt: null,
        attempts: [],
        can_edit: true,
      });
    }
    const detailMatch = String(url).match(/^\/api\/accreditation-records\/(\d+)\/$/);
    if (detailMatch) {
      const id = Number(detailMatch[1]);
      if (id === detailErrorId) {
        return jsonResponse({ detail: "Accreditation record not found." }, 404);
      }
      const record = recordList.find((item) => item.id === id) || records.find((item) => item.id === id);
      return record ? jsonResponse(record) : jsonResponse({ detail: "Not found" }, 404);
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("PAASCU role dashboards", () => {
  it("shows sign-in for signed-out users without bypassing unavailable auth", async () => {
    installApi();
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Welcome" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /continue with google/i })).toHaveAttribute(
      "href",
      "/accounts/google/login/",
    );
    expect(screen.getByText(/access is assigned separately/i)).toBeInTheDocument();
  });

  it("shows a clear disabled state when Google sign-in is not configured", async () => {
    installApi({ googleEnabled: false });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Welcome" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /continue with google/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Google sign-in is not configured/i)).toBeInTheDocument();
  });

  it("shows assigned college records, supports program filtering, and loads record detail", async () => {
    const fetchMock = installApi({
      user: {
        id: 1,
        username: "staff@school.edu",
        is_staff: false,
        role: "college",
        college_ids: [1],
        colleges: [collegeOne],
        can_approve_submissions: false,
        access_pending: false,
      },
      records: records.slice(0, 2),
    });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "College Dashboard" })).toBeInTheDocument();
    expect(screen.getByText("College of Computer Studies")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /browse records/i }));

    expect(await screen.findByRole("heading", { name: "Accreditation records" })).toBeInTheDocument();
    expect(screen.getByText("Information Technology")).toBeInTheDocument();
    const programSelect = screen.getByLabelText("Program");
    fireEvent.change(programSelect, { target: { value: "CS" } });
    expect(screen.queryByText("Information Technology")).not.toBeInTheDocument();
    expect(screen.getByText("Computer Science")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /view/i }));
    expect(await screen.findByRole("heading", { name: /Computer Science/ })).toBeInTheDocument();
    expect(screen.getByText("DEMO-1.0")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/accreditation-records/12/",
      expect.objectContaining({ credentials: "same-origin" }),
    );
  });

  it("shows cross-college SQMO records with both filters and no review actions", async () => {
    installApi({
      user: {
        id: 2,
        username: "reviewer@school.edu",
        is_staff: false,
        role: "sqmo",
        college_ids: [],
        colleges: [],
        can_approve_submissions: true,
        access_pending: false,
      },
      records,
    });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "SQMO Dashboard" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /browse records/i }));
    expect(await screen.findByText("Information Systems")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("College"), { target: { value: "2" } });
    expect(screen.getByText("Information Systems")).toBeInTheDocument();
    expect(screen.queryByText("Information Technology")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve|return|review submission/i })).not.toBeInTheDocument();
  });

  it("shows missing required criteria in College readiness and starts a scoped draft", async () => {
    installApi({
      user: {
        id: 1,
        username: "staff@school.edu",
        is_staff: false,
        role: "college",
        college_ids: [1],
        colleges: [collegeOne],
        can_approve_submissions: false,
        access_pending: false,
      },
    });
    render(<App />);
    await screen.findByRole("heading", { name: "College Dashboard" });
    fireEvent.click(screen.getByRole("button", { name: "Readiness" }));
    expect(await screen.findByText(/0 of 1 required criteria approved/i)).toBeInTheDocument();
    expect(screen.getByText("Missing")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start draft" }));
    expect(await screen.findByRole("heading", { name: /SAMPLE-C1 · Sample criterion/i })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "SSR narrative" })).toBeInTheDocument();
  });

  it("shows Admin account and links Django Admin only when is_staff is true", async () => {
    const user = {
      id: 3,
      username: "admin@school.edu",
      is_staff: true,
      role: "admin",
      college_ids: [],
      colleges: [],
      can_approve_submissions: false,
      access_pending: false,
    };
    installApi({ user });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Admin Dashboard" })).toBeInTheDocument();
    expect(screen.getAllByText("admin@school.edu")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /open django admin/i })).toHaveAttribute("href", "/admin/");
    expect(screen.queryByRole("button", { name: /approve/i })).not.toBeInTheDocument();
  });

  it("does not show the Django Admin link from the Admin role alone", async () => {
    installApi({
      user: {
        id: 5,
        username: "assigned-admin@example.invalid",
        is_staff: false,
        role: "admin",
        college_ids: [],
        colleges: [],
        can_approve_submissions: false,
        access_pending: false,
      },
    });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Admin Dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /django admin/i })).not.toBeInTheDocument();
    expect(screen.getByText(/available only to accounts separately authorized as staff/i)).toBeInTheDocument();
  });

  it("searches pending accounts and assigns a College role and college", async () => {
    const fetchMock = installApi({
      user: {
        id: 3,
        username: "admin@school.edu",
        is_staff: false,
        role: "admin",
        college_ids: [],
        colleges: [],
        can_approve_submissions: false,
        access_pending: false,
      },
      managedUsers: [{
        id: 91,
        username: "pending@school.edu",
        name: "Pending User",
        email: "pending@school.edu",
        role: null,
        colleges: [],
        access_pending: true,
        access_status: "pending",
        pending_reason: "Assign a role to grant access.",
      }],
    });
    render(<App />);

    await screen.findByRole("heading", { name: "Admin Dashboard" });
    fireEvent.click(screen.getByRole("button", { name: "User Management" }));
    expect(await screen.findByRole("heading", { name: "User Management" })).toBeInTheDocument();
    expect(await screen.findByText("Pending User")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search name or email"), {
      target: { value: "pending@school.edu" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    const roleSelect = await screen.findByRole("combobox", {
      name: "PAASCU role for Pending User",
    });
    fireEvent.change(roleSelect, { target: { value: "college" } });
    fireEvent.click(screen.getByLabelText(/CCS College of Computer Studies/));
    fireEvent.click(screen.getByRole("button", { name: "Save access" }));

    expect(await screen.findByText("Access assigned")).toBeInTheDocument();
    const updateCall = fetchMock.mock.calls.find(
      ([url, options]) => url === "/api/admin/users/91/" && options.method === "PATCH",
    );
    expect(updateCall[1].headers).toMatchObject({ "X-CSRFToken": "test-csrf" });
    expect(JSON.parse(updateCall[1].body)).toEqual({
      role: "college",
      college_ids: [1],
    });
  });

  it("shows pending access without loading records", async () => {
    const fetchMock = installApi({
      user: {
        id: 4,
        username: "new@school.edu",
        is_staff: false,
        role: null,
        college_ids: [],
        colleges: [],
        can_approve_submissions: false,
        access_pending: true,
      },
    });
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Your account is signed in" })).toBeInTheDocument();
    expect(screen.getByText(/administrator assigns your permissions/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/accreditation-records/",
      expect.anything(),
    );
  });

  it("shows a clear unavailable-record message for a detail 404", async () => {
    installApi({
      user: {
        id: 1,
        username: "staff@school.edu",
        is_staff: false,
        role: "college",
        college_ids: [1],
        colleges: [collegeOne],
        can_approve_submissions: false,
        access_pending: false,
      },
      records: records.slice(0, 2),
      detailErrorId: 11,
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /browse records/i }));
    fireEvent.click(await screen.findAllByRole("button", { name: /view/i }).then((buttons) => buttons[0]));
    expect(await screen.findByText(/record is unavailable or outside your access scope/i)).toBeInTheDocument();
  });
});
