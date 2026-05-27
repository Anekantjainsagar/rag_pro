"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api, toUTCDate } from "@/lib/api";

type Session = {
  id: string;
  title: string;
  user_id: string;
  user_email: string;
  user_name: string;
  message_count: number;
  created_at: string;
  updated_at: string;
};

type SourceChunk = {
  filename: string;
  page?: number | null;
  char_start?: number;
  excerpt: string;
  score: number;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  response_time_seconds?: number;
  source_chunks?: SourceChunk[];
};

type SortKey = "user_email" | "title" | "message_count" | "updated_at";
type SortDir = "asc" | "desc";

function Modal({ session, onClose }: { session: Session; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    api.getAdminSessionMessages(session.id).then((d) => setMessages(d.messages)).finally(() => setLoading(false));
  }, [session.id]);

  const handleDelete = async (msgId: string) => {
    if (!confirm("Delete this message?")) return;
    setDeletingId(msgId);
    try {
      await api.deleteMessage(msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch {
      alert("Failed to delete message");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="bg-[var(--surface)] border border-[var(--border)] rounded-lg w-[90vw] max-w-4xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-bold truncate">{session.title}</h2>
            <p className="text-sm text-[var(--muted)]">
              {session.user_name} &lt;{session.user_email}&gt; &middot; {messages.length} messages
            </p>
          </div>
          <button onClick={onClose} className="ml-4 text-[var(--muted)] hover:text-[var(--foreground)] text-xl leading-none">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading ? (
            <div className="text-center text-[var(--muted)] py-8">Loading messages...</div>
          ) : messages.length === 0 ? (
            <div className="text-center text-[var(--muted)] py-8">No messages</div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[90%] lg:max-w-[75%] rounded-lg px-4 py-2 text-sm relative group ${
                    m.role === "user" ? "bg-blue-600/20 text-blue-300" : "bg-[var(--background)] text-[var(--foreground)]"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium opacity-70">{m.role === "user" ? "User" : "Assistant"}</span>
                    <span className="text-[10px] text-[var(--muted)]">{toUTCDate(m.timestamp).toLocaleTimeString()}</span>
                    {m.response_time_seconds && (
                      <span className="text-[10px] text-[var(--muted)]">({m.response_time_seconds}s)</span>
                    )}
                    <button
                      onClick={() => handleDelete(m.id)}
                      disabled={deletingId === m.id}
                      className="ml-auto text-[10px] text-red-400 opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-300 disabled:opacity-50"
                    >
                      {deletingId === m.id ? "..." : "Delete"}
                    </button>
                  </div>
                  <div className="whitespace-pre-wrap break-words">{m.content}</div>
                </div>

                {m.role === "assistant" && m.source_chunks && m.source_chunks.length > 0 && (
                  <div className="max-w-[90%] lg:max-w-[75%] mt-1 space-y-1 w-full">
                    {m.source_chunks.map((chunk, i) => (
                      <div key={i} className="text-[11px] text-[var(--muted)] bg-black/30 rounded px-3 py-1.5 border-l-2 border-yellow-600/40">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-yellow-500/80">📄 {chunk.filename}</span>
                          {chunk.page != null && <span>p.{chunk.page}</span>}
                          <span className="ml-auto">score: {chunk.score.toFixed(3)}</span>
                        </div>
                        <div className="mt-0.5 italic truncate">"{chunk.excerpt}"</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminChats() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("updated_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [modalSession, setModalSession] = useState<Session | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.push("/login");
      return;
    }
    api.getAdminSessions().then((d) => setSessions(d.sessions)).catch((err) => setError(err.message));
  }, [user, loading, router]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("desc"); }
  };

  const sorted = useMemo(() => {
    const filtered = sessions.filter((s) =>
      s.user_email.toLowerCase().includes(search.toLowerCase()) ||
      s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.user_name.toLowerCase().includes(search.toLowerCase())
    );
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "user_email": cmp = a.user_email.localeCompare(b.user_email); break;
        case "title": cmp = a.title.localeCompare(b.title); break;
        case "message_count": cmp = a.message_count - b.message_count; break;
        case "updated_at": cmp = toUTCDate(a.updated_at).getTime() - toUTCDate(b.updated_at).getTime(); break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [sessions, search, sortKey, sortDir]);

  const SortHeader = ({ label, sortKey: sk }: { label: string; sortKey: SortKey }) => (
    <th className="py-3 px-4 font-medium cursor-pointer select-none hover:text-[var(--foreground)]" onClick={() => toggleSort(sk)}>
      {label} {sortKey === sk ? (sortDir === "asc" ? "▲" : "▼") : ""}
    </th>
  );

  if (loading) return <div className="text-center text-[var(--muted)]">Loading auth...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">All Chats</h1>

      {error && <p className="text-red-400">{error}</p>}

      <div className="flex items-center gap-3">
        <input
          type="text"
          placeholder="Search by user email, name, or chat title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 border border-[var(--border)] rounded px-3 py-2 text-sm bg-[var(--surface)]"
        />
        <span className="text-sm text-[var(--muted)]">{sorted.length} chats</span>
      </div>

      <div className="border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-sm text-[var(--muted)]">
              <SortHeader label="User" sortKey="user_email" />
              <SortHeader label="Title" sortKey="title" />
              <SortHeader label="Messages" sortKey="message_count" />
              <SortHeader label="Last Activity" sortKey="updated_at" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => (
              <tr
                key={s.id}
                className="border-b border-[var(--border)] hover:bg-white/[0.02] cursor-pointer"
                onClick={() => setModalSession(s)}
              >
                <td className="py-3 px-4">
                  <div>{s.user_name}</div>
                  <div className="text-xs text-[var(--muted)]">{s.user_email}</div>
                </td>
                <td className="py-3 px-4 max-w-xs truncate">{s.title}</td>
                <td className="py-3 px-4">{s.message_count}</td>
                <td className="py-3 px-4 text-[var(--muted)] text-sm">
                  {toUTCDate(s.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr><td colSpan={4} className="py-8 text-center text-[var(--muted)]">No chats found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {modalSession && <Modal session={modalSession} onClose={() => setModalSession(null)} />}
    </div>
  );
}
