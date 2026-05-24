"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type Session = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export default function Home() {
  const { user, loading } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchSessions = useCallback(async () => {
    try {
      const data = await api.listSessions();
      setSessions(data.sessions);
    } catch {
      // ignore
    }
  }, []);

  const fetchMessages = useCallback(async (sessionId: string) => {
    try {
      const data = await api.getMessages(sessionId);
      setMessages(data.messages);
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchSessions();
    } else {
      setSessions([]);
      setActiveSessionId(null);
      setMessages([]);
    }
  }, [user, fetchSessions]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleNewChat = async () => {
    try {
      const session = await api.createSession();
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      setMessages([]);
      inputRef.current?.focus();
    } catch {
      // ignore
    }
  };

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    fetchMessages(sessionId);
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    try {
      await api.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch {
      // ignore
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !activeSessionId || sending) return;

    let sessionId = activeSessionId;

    if (!sessionId) {
      try {
        const session = await api.createSession();
        setSessions((prev) => [session, ...prev]);
        sessionId = session.id;
        setActiveSessionId(session.id);
      } catch {
        return;
      }
    }

    setInput("");
    setSending(true);

    const tempUserMsg: Message = { id: "temp-user", role: "user", content: text };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const data = await api.sendMessage(sessionId, text);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== "temp-user"),
        { id: data.user_message.id, role: "user", content: data.user_message.content },
        { id: data.assistant_message.id, role: "assistant", content: data.assistant_message.content },
      ]);
      fetchSessions();
    } catch {
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== "temp-user"),
        { id: "temp-user", role: "user", content: text },
        { id: "temp-error", role: "assistant", content: "Something went wrong. Please try again." },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (loading) {
    return <div className="flex flex-1 items-center justify-center text-[var(--muted)]">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <h1 className="text-4xl font-bold mb-4">RAG Chatbot</h1>
        <div className="space-y-4">
          <p className="text-lg text-[var(--muted)]">Upload documents and chat with your data.</p>
          <div className="flex gap-4 justify-center">
            <a href="/login" className="bg-white text-black px-6 py-2 rounded hover:bg-gray-200">Login</a>
            <a href="/register" className="border border-[var(--border)] px-6 py-2 rounded hover:bg-[var(--surface)]">Register</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 overflow-hidden bg-[var(--background)]">
      {sidebarOpen && (
        <aside className="w-64 flex-shrink-0 flex flex-col border-r border-[var(--border)] bg-[var(--surface)]">
          <div className="p-3">
            <button
              onClick={handleNewChat}
              className="w-full border border-[var(--border)] rounded-lg py-2 px-3 text-sm text-[var(--foreground)] hover:bg-white/5 transition-colors"
            >
              + New Chat
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {sessions.length === 0 && (
              <p className="text-xs text-[var(--muted)] text-center px-4 py-8">No chats yet</p>
            )}
            {sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => handleSelectSession(s.id)}
                className={`group flex items-center gap-2 px-3 py-2 mx-2 rounded-lg cursor-pointer text-sm mb-0.5 transition-colors ${
                  activeSessionId === s.id
                    ? "bg-white/10 font-medium text-[var(--foreground)]"
                    : "text-[var(--muted)] hover:bg-white/5 hover:text-[var(--foreground)]"
                }`}
              >
                <span className="flex-1 truncate">{s.title}</span>
                <button
                  onClick={(e) => handleDeleteSession(e, s.id)}
                  className="opacity-0 group-hover:opacity-100 text-[var(--muted)] hover:text-red-400 transition-opacity text-xs"
                  title="Delete"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </aside>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center gap-2 px-4 py-2 border-b border-[var(--border)] bg-[var(--surface)]">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-[var(--muted)] hover:text-[var(--foreground)] text-lg leading-none"
            title="Toggle sidebar"
          >
            ☰
          </button>
          {!activeSessionId && (
            <span className="text-sm text-[var(--muted)]">Select a chat or start a new one</span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-6">
          {!activeSessionId && messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <h2 className="text-2xl font-semibold mb-2">RAG Chatbot</h2>
              <p className="text-[var(--muted)] mb-4">Ask questions about your documents.</p>
              <button onClick={handleNewChat} className="bg-white text-black px-6 py-2 rounded-lg hover:bg-gray-200 transition-colors">
                Start a new chat
              </button>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`mb-6 ${m.role === "user" ? "text-right" : "text-left"}`}>
              <div
                className={`inline-block max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-white text-black rounded-br-md"
                    : "bg-[var(--surface)] text-[var(--foreground)] rounded-bl-md border border-[var(--border)]"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {sending && (
            <div className="text-left mb-6">
              <div className="inline-block bg-[var(--surface)] border border-[var(--border)] rounded-2xl rounded-bl-md px-4 py-2.5 text-sm text-[var(--muted)]">
                <span className="animate-pulse">Thinking...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div className="max-w-3xl mx-auto flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={activeSessionId ? "Ask a question about your documents..." : "Create a new chat to get started"}
              disabled={!activeSessionId || sending}
              className="flex-1 border border-[var(--border)] rounded-lg px-4 py-2.5 text-sm text-[var(--foreground)] bg-[var(--background)] focus:outline-none focus:ring-2 focus:ring-white/30 disabled:opacity-50 placeholder:text-[var(--muted)]"
            />
            <button
              onClick={handleSend}
              disabled={!activeSessionId || !input.trim() || sending}
              className="bg-white text-black px-4 py-2 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50 transition-colors"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
