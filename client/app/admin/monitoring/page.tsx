"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

type TrendDay = {
  date: string;
  runs: number;
  tokens: number;
  errors: number;
};

type LangSmithStats = {
  total_runs: number;
  error_count: number;
  error_rate: number;
  total_tokens: number;
  avg_latency: number;
  p50_latency: number;
  p99_latency: number;
  estimated_cost: number;
  trends: TrendDay[];
};

type Run = {
  id: string;
  name: string;
  run_type: string;
  status: string;
  latency_seconds: number | null;
  tokens: number;
  error: string | null;
  start_time: string | null;
};

export default function MonitoringPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<LangSmithStats | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [sharing, setSharing] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [trendMode, setTrendMode] = useState<"tokens" | "runs">("tokens");

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.push("/login");
      return;
    }
    Promise.all([
      api.getLangSmithStats().then(setStats),
      api.getLangSmithRuns().then((d) => setRuns(d.runs)),
    ]).catch((err) => setError(err.message));
  }, [user, loading, router]);

  const handleShare = async (runId: string) => {
    try {
      const { url } = await api.shareLangSmithRun(runId);
      setSharing((prev) => ({ ...prev, [runId]: url }));
      window.open(url, "_blank");
    } catch {
      setSharing((prev) => ({ ...prev, [runId]: "error" }));
    }
  };

  if (loading) return <div className="text-center text-[var(--muted)]">Loading auth...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">LangSmith Monitoring</h1>

      {error && <p className="text-red-400">{error}</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPI
          label="Total Tokens"
          value={stats ? stats.total_tokens.toLocaleString() : "—"}
          sub="Past 7 days"
        />
        <KPI
          label="Avg Latency"
          value={stats ? `${stats.avg_latency}s` : "—"}
          sub={`P50: ${stats?.p50_latency ?? "—"}s · P99: ${stats?.p99_latency ?? "—"}s`}
        />
        <KPI
          label="Error Rate"
          value={stats ? `${(stats.error_rate * 100).toFixed(1)}%` : "—"}
          sub={`${stats?.error_count ?? "—"} / ${stats?.total_runs ?? "—"} runs`}
        />
        <KPI
          label="Total Runs"
          value={stats ? String(stats.total_runs) : "—"}
          sub="Past 7 days"
        />
      </div>

      {stats && stats.trends.length > 0 && (
        <TrendChart trends={stats.trends} mode={trendMode} onToggle={() => setTrendMode(trendMode === "tokens" ? "runs" : "tokens")} />
      )}

      <div className="border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden">
        <h2 className="text-lg font-semibold p-4 border-b border-[var(--border)]">
          Recent Traces
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                <th className="text-left p-3">Name</th>
                <th className="text-left p-3">Type</th>
                <th className="text-left p-3">Status</th>
                <th className="text-right p-3">Latency</th>
                <th className="text-right p-3">Tokens</th>
                <th className="text-right p-3">Trace</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[var(--muted)]">
                    No traces found. Make sure LangSmith tracing is active.
                  </td>
                </tr>
              ) : (
                runs.map((run) => (
                  <tr key={run.id} className="border-b border-[var(--border)] hover:bg-white/5">
                    <td className="p-3 font-medium">{run.name}</td>
                    <td className="p-3 text-[var(--muted)]">{run.run_type}</td>
                    <td className="p-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                          run.status === "error"
                            ? "bg-red-900/50 text-red-300"
                            : "bg-green-900/50 text-green-300"
                        }`}
                      >
                        {run.status}
                      </span>
                      {run.status === "error" && run.error && (
                        <p className="text-xs text-red-400 mt-1 truncate max-w-48" title={run.error}>
                          {run.error}
                        </p>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {run.latency_seconds != null ? `${run.latency_seconds}s` : "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {run.tokens.toLocaleString()}
                    </td>
                    <td className="p-3 text-right">
                      {sharing[run.id] === "error" ? (
                        <span className="text-xs text-red-400">Failed</span>
                      ) : sharing[run.id] ? (
                        <a
                          href={sharing[run.id]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:underline text-xs"
                        >
                          Open
                        </a>
                      ) : (
                        <button
                          onClick={() => handleShare(run.id)}
                          className="text-xs text-blue-400 hover:underline cursor-pointer"
                        >
                          View Trace
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KPI({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="border border-[var(--border)] rounded-lg p-5 bg-[var(--surface)]">
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      <p className="text-xs text-[var(--muted)] mt-1">{sub}</p>
    </div>
  );
}

function TrendChart({ trends, mode, onToggle }: { trends: TrendDay[]; mode: "tokens" | "runs"; onToggle: () => void }) {
  const vals = trends.map((d) => (mode === "tokens" ? d.tokens : d.runs));
  const max = Math.max(...vals, 1);

  return (
    <div className="border border-[var(--border)] rounded-lg p-5 bg-[var(--surface)]">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Daily {mode === "tokens" ? "Token Usage" : "Run Count"}</h2>
        <button onClick={onToggle} className="text-xs text-blue-400 hover:underline cursor-pointer">
          Show {mode === "tokens" ? "runs" : "tokens"}
        </button>
      </div>
      <div className="flex items-end gap-1 h-40">
        {trends.map((d) => {
          const v = mode === "tokens" ? d.tokens : d.runs;
          const h = (v / max) * 100;
          return (
            <div key={d.date} className="flex-1 flex flex-col items-center">
              <span className="text-xs text-[var(--muted)] mb-1">{v.toLocaleString()}</span>
              <div
                className="w-full bg-white/80 rounded-t"
                style={{ height: `${h}%`, minHeight: v > 0 ? "4px" : "0" }}
                title={`${d.date}: ${v.toLocaleString()} ${mode}`}
              />
              <span className="text-xs text-[var(--muted)] mt-1 truncate w-full text-center">
                {d.date.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
