"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

type LoginDay = {
  date: string;
  count: number;
};

export default function AdminDashboard() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState({ total_users: 0, total_documents: 0 });
  const [loginStats, setLoginStats] = useState<LoginDay[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.push("/login");
      return;
    }
    Promise.all([
      api.getStats().then(setStats),
      api.getLoginStats().then((d) => setLoginStats(d.daily_logins)),
    ]).catch((err) => setError(err.message));
  }, [user, loading, router]);

  const maxCount = Math.max(...loginStats.map((d) => d.count), 1);

  if (loading) return <div className="text-center text-[var(--muted)]">Loading auth...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      {error && <p className="text-red-400">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-[var(--border)] rounded-lg p-5 bg-[var(--surface)]">
          <p className="text-3xl font-bold">{stats.total_users}</p>
          <p className="text-sm text-[var(--muted)] mt-1">Total Users</p>
        </div>
        <div className="border border-[var(--border)] rounded-lg p-5 bg-[var(--surface)]">
          <p className="text-3xl font-bold">{stats.total_documents}</p>
          <p className="text-sm text-[var(--muted)] mt-1">Total Documents</p>
        </div>
        <div className="border border-[var(--border)] rounded-lg p-5 bg-[var(--surface)]">
          <p className="text-3xl font-bold">
            {loginStats.reduce((sum, d) => sum + d.count, 0)}
          </p>
          <p className="text-sm text-[var(--muted)] mt-1">Logins (30 days)</p>
        </div>
      </div>

      <div className="border border-[var(--border)] rounded-lg p-5 bg-[var(--surface)]">
        <h2 className="text-lg font-semibold mb-4">Logins Over Time (Last 30 Days)</h2>
        {loginStats.length === 0 ? (
          <p className="text-[var(--muted)]">No login data yet.</p>
        ) : (
          <div className="flex items-end gap-1 h-40">
            {loginStats.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center">
                <span className="text-xs text-[var(--muted)] mb-1">{d.count}</span>
                <div
                  className="w-full bg-white rounded-t"
                  style={{ height: `${(d.count / maxCount) * 100}%`, minHeight: d.count > 0 ? "4px" : "0" }}
                  title={`${d.date}: ${d.count} logins`}
                />
                <span className="text-xs text-[var(--muted)] mt-1 truncate w-full text-center">
                  {d.date.slice(5)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
