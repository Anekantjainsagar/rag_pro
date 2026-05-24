"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";

export default function NavBar() {
  const { user, logout } = useAuth();

  return (
    <nav className="flex items-center justify-between px-8 py-4 border-b border-[var(--border)] bg-[var(--background)]">
      <Link href="/" className="font-bold text-lg text-[var(--foreground)]">RAG Chatbot</Link>
      <div className="flex items-center gap-4">
        {user ? (
          <>
            <span className="text-sm text-[var(--muted)]">
              {user.name} {user.role === "admin" && "(Admin)"}
            </span>
            {user.role === "admin" && (
              <Link href="/admin" className="text-sm underline text-[var(--foreground)]">Admin</Link>
            )}
            <button onClick={logout} className="text-sm text-red-400 hover:text-red-300">
              Logout
            </button>
          </>
        ) : (
          <>
            <Link href="/login" className="text-sm text-[var(--foreground)]">Login</Link>
            <Link
              href="/register"
              className="text-sm bg-white text-black px-3 py-1 rounded hover:bg-gray-200"
            >
              Register
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
