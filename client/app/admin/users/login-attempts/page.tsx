"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api, toUTCDate } from "@/lib/api";

type LoginAttempt = {
  id: string;
  user_id: string;
  email: string;
  timestamp: string;
};

export default function LoginAttempts() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [attempts, setAttempts] = useState<LoginAttempt[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.push("/login");
      return;
    }
    api.getLoginAttempts().then((d) => setAttempts(d.attempts)).catch((err) => setError(err.message));
  }, [user, loading, router]);

  if (loading) return <div className="text-center text-[var(--muted)]">Loading auth...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Login Attempts</h1>
      <p className="text-sm text-[var(--muted)]">Recent {attempts.length} login events</p>

      {error && <p className="text-red-400">{error}</p>}

      <div className="border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-sm text-[var(--muted)]">
              <th className="py-3 px-4 font-medium">Email</th>
              <th className="py-3 px-4 font-medium">Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((a) => (
              <tr key={a.id} className="border-b border-[var(--border)] hover:bg-white/[0.02]">
                <td className="py-3 px-4">{a.email}</td>
                <td className="py-3 px-4 text-[var(--muted)] text-sm">
                  {toUTCDate(a.timestamp).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
