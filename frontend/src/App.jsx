import { useEffect, useState } from "react";

function App() {
  const [apiStatus, setApiStatus] = useState("checking");

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      try {
        const response = await fetch("/api/health/", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Health check failed with HTTP ${response.status}`);
        }

        const result = await response.json();
        if (result.status !== "ok") {
          throw new Error("Health check returned an unexpected response");
        }

        setApiStatus("connected");
      } catch (error) {
        if (!controller.signal.aborted) {
          setApiStatus("unavailable");
        }
      }
    }

    checkApi();
    return () => controller.abort();
  }, []);

  const connected = apiStatus === "connected";
  const statusText = {
    checking: "Checking Django API…",
    connected: "Django API connected",
    unavailable: "Django API unavailable",
  }[apiStatus];

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-12 text-white">
      <section className="w-full max-w-2xl rounded-3xl border border-white/10 bg-slate-900 p-8 shadow-2xl sm:p-12">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-cyan-300">
          Internal pre-accreditation workspace
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
          PAASCU Accreditation Hub
        </h1>
        <p className="mt-4 text-lg text-slate-300">
          Computer Studies · IT, IS, CS, and EMC
        </p>
        <div
          className="mt-10 flex items-center gap-3 text-sm text-slate-200"
          role="status"
          aria-live="polite"
        >
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full ${
              connected
                ? "bg-emerald-400"
                : apiStatus === "unavailable"
                  ? "bg-rose-400"
                  : "animate-pulse bg-amber-300"
            }`}
          />
          {statusText}
        </div>
      </section>
    </main>
  );
}

export default App;
