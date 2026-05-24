"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const user = await login(email, password);
      router.push(user.role === "admin" ? "/admin" : "/");
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 p-8">
        <h1 className="text-2xl font-bold text-center">Login</h1>
        {error && <p className="text-red-400 text-sm text-center">{error}</p>}
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border border-[var(--border)] rounded px-3 py-2 bg-[var(--surface)] text-[var(--foreground)] placeholder:text-[var(--muted)]"
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border border-[var(--border)] rounded px-3 py-2 bg-[var(--surface)] text-[var(--foreground)] placeholder:text-[var(--muted)]"
          required
        />
        <button
          type="submit"
          className="w-full bg-white text-black rounded py-2 hover:bg-gray-200"
        >
          Login
        </button>
        <p className="text-sm text-center text-[var(--muted)]">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="text-[var(--foreground)] underline">Register</Link>
        </p>
      </form>
    </div>
  );
}
