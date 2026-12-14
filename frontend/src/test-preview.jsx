import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

if (!import.meta.env.DEV) {
  document.body.textContent =
    "This synthetic dashboard preview is available only in Vite development mode.";
} else {
  const search = new URLSearchParams(window.location.search);
  const role = search.get("role");
  const allowedRoles = ["college", "sqmo", "admin"];
  const selectedRole = allowedRoles.includes(role) ? role : "college";
  const collegeA = {
    id: 901,
    code: "CCS",
    name: "College of Computer Studies",
  };
  const collegeB = {
    id: 902,
    code: "COE",
    name: "College of Engineering",
  };
  const demoRecords = [
    {
      id: 9101,
      college: collegeA,
      academic_program: {
        id: 9201,
        code: "IT",
        name: "Information Technology",
      },
      instrument_version: {
        id: 9301,
        instrument_code: "DEMO-INSTRUMENT",
        version_number: "SAMPLE-1.0",
        title: "Synthetic Computer Studies Instrument",
      },
      notes: "Synthetic preview record; not institutional evidence.",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
    {
      id: 9102,
      college: collegeA,
      academic_program: {
        id: 9202,
        code: "CS",
        name: "Computer Science",
      },
      instrument_version: {
        id: 9301,
        instrument_code: "DEMO-INSTRUMENT",
        version_number: "SAMPLE-1.0",
        title: "Synthetic Computer Studies Instrument",
      },
      notes: "",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
    {
      id: 9103,
      college: collegeB,
      academic_program: {
        id: 9203,
        code: "IS",
        name: "Information Systems",
      },
      instrument_version: {
        id: 9302,
        instrument_code: "DEMO-INSTRUMENT",
        version_number: "SAMPLE-2.0",
        title: "Synthetic Engineering Instrument",
      },
      notes: "",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
  ];
  const demoUser = {
    id: 9400,
    username: `preview.${selectedRole}@example.invalid`,
    is_staff: selectedRole === "admin",
    role: selectedRole,
    college_ids: selectedRole === "college" ? [collegeA.id] : [],
    colleges: selectedRole === "college" ? [collegeA] : [],
    can_approve_submissions: selectedRole === "sqmo",
    access_pending: false,
  };
  const realFetch = window.fetch.bind(window);
  let signedIn = true;

  window.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string" ? input : input.url,
      window.location.origin,
    );
    if (!url.pathname.startsWith("/api/")) {
      return realFetch(input, init);
    }

    let responseBody;
    let status = 200;
    if (url.pathname === "/api/health/") {
      responseBody = { status: "ok" };
    } else if (url.pathname === "/api/auth/config/") {
      responseBody = {
        google_sign_in_enabled: false,
        allowed_domain: null,
      };
    } else if (url.pathname === "/api/me/") {
      if (signedIn) {
        responseBody = demoUser;
      } else {
        status = 401;
        responseBody = { detail: "Authentication required." };
      }
    } else if (url.pathname === "/api/accreditation-records/") {
      const visible =
        selectedRole === "college"
          ? demoRecords.filter((record) => record.college.id === collegeA.id)
          : demoRecords;
      responseBody = { count: visible.length, results: visible };
    } else if (/^\/api\/accreditation-records\/\d+\/$/.test(url.pathname)) {
      const recordId = Number(url.pathname.split("/").at(-2));
      const record = demoRecords.find((item) => item.id === recordId);
      if (!record || (selectedRole === "college" && record.college.id !== collegeA.id)) {
        status = 404;
        responseBody = { detail: "Accreditation record not found." };
      } else {
        responseBody = record;
      }
    } else if (url.pathname === "/api/auth/csrf/") {
      responseBody = { csrfToken: "test-only-csrf-token" };
    } else if (url.pathname === "/api/auth/logout/") {
      signedIn = false;
      responseBody = { signed_out: true };
    } else {
      status = 404;
      responseBody = { detail: "Not found." };
    }
    return new Response(JSON.stringify(responseBody), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };

  const banner = document.createElement("div");
  banner.textContent =
    "TEST-ONLY PREVIEW · Synthetic account and records · Not authenticated · Main app sign-in is unchanged";
  Object.assign(banner.style, {
    background: "#fff4d6",
    borderBottom: "1px solid #e8cf8f",
    color: "#704b11",
    font: "600 12px/1.5 system-ui, sans-serif",
    padding: "9px 16px",
    textAlign: "center",
  });
  document.getElementById("preview-banner").append(banner);

  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
