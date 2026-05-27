"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api, toUTCDate } from "@/lib/api";

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  last_login: string | null;
  chat_count: number;
};

export default function UserManagement() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.push("/login");
      return;
    }
    api.getUsers().then((d) => setUsers(d.users)).catch((err) => setError(err.message));
  }, [user, loading, router]);

  if (loading) return <div className="text-center text-[var(--muted)]">Loading auth...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">User Management</h1>
      <p className="text-sm text-[var(--muted)]">{users.length} total users</p>

      {error && <p className="text-red-400">{error}</p>}

      <div className="border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-sm text-[var(--muted)]">
              <th className="py-3 px-4 font-medium">Name</th>
              <th className="py-3 px-4 font-medium">Email</th>
              <th className="py-3 px-4 font-medium">Role</th>
              <th className="py-3 px-4 font-medium">Chats</th>
              <th className="py-3 px-4 font-medium">Last Login</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--border)] hover:bg-white/[0.02]">
                <td className="py-3 px-4">{u.name}</td>
                <td className="py-3 px-4 text-[var(--muted)]">{u.email}</td>
                <td className="py-3 px-4">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                    u.role === "admin" ? "bg-yellow-500/20 text-yellow-400" : "bg-blue-500/20 text-blue-400"
                  }`}>
                    {u.role}
                  </span>
                </td>
                <td className="py-3 px-4">{u.chat_count}</td>
                <td className="py-3 px-4 text-[var(--muted)] text-sm">
                  {u.last_login ? toUTCDate(u.last_login).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", }) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
