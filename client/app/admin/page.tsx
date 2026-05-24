"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  last_login: string | null;
};

type LoginDay = {
  date: string;
  count: number;
};

export default function AdminPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [stats, setStats] = useState({ total_users: 0, total_documents: 0 });
  const [loginStats, setLoginStats] = useState<LoginDay[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setError("Not logged in. Redirecting to login...");
      setTimeout(() => router.push("/login"), 1500);
      return;
    }
    if (user.role !== "admin") {
      setError(`Access denied. Your role is "${user.role}", admin required.`);
      setTimeout(() => router.push("/"), 2000);
      return;
    }
    Promise.all([
      api.getUsers().then((d) => setUsers(d.users)),
      api.getStats().then(setStats),
      api.getLoginStats().then((d) => setLoginStats(d.daily_logins)),
    ]).catch((err) => setError(err.message));
  }, [user, loading, router]);

  const maxCount = Math.max(...loginStats.map((d) => d.count), 1);

  if (loading) return <div className="p-8 text-center text-[var(--muted)]">Loading auth...</div>;

  return (
    <div className="max-w-4xl mx-auto p-8 space-y-8">
      <h1 className="text-3xl font-bold">Admin Panel</h1>

      <div className="grid grid-cols-2 gap-4">
        <div className="border border-[var(--border)] rounded p-4 bg-[var(--surface)]">
          <p className="text-2xl font-bold">{stats.total_users}</p>
          <p className="text-[var(--muted)]">Total Users</p>
        </div>
        <div className="border border-[var(--border)] rounded p-4 bg-[var(--surface)]">
          <p className="text-2xl font-bold">{stats.total_documents}</p>
          <p className="text-[var(--muted)]">Total Documents</p>
        </div>
      </div>

      {error && <p className="text-red-400">{error}</p>}

      <div>
        <h2 className="text-xl font-semibold mb-4">Logins Over Time (Last 30 Days)</h2>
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

      <div>
        <h2 className="text-xl font-semibold mb-4">Users</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-left">
              <th className="py-2">Name</th>
              <th className="py-2">Email</th>
              <th className="py-2">Role</th>
              <th className="py-2">Last Login</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--border)]">
                <td className="py-2">{u.name}</td>
                <td className="py-2 text-[var(--muted)]">{u.email}</td>
                <td className="py-2">{u.role}</td>
                <td className="py-2 text-[var(--muted)]">
                  {u.last_login ? new Date(u.last_login).toLocaleString() : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
