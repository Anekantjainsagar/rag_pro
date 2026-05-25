"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";

type SourceChunk = {
  filename: string;
  page?: number;
  char_start?: number;
  excerpt: string;
  score: number;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
  response_time?: number;
  source_chunks?: SourceChunk[];
};

type Session = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type Document = {
  id: string;
  filename: string;
  chunks: number;
  uploaded_at: string;
};

export default function Home() {
  const { user, loading } = useAuth();
  const [docCount, setDocCount] = useState<number | null>(null);
  const [checkingDocs, setCheckingDocs] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<Document | null>(null);
  const [docPages, setDocPages] = useState<string[]>([]);
  const [docPage, setDocPage] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedChunks, setExpandedChunks] = useState<Set<string>>(new Set());
  const [selectedChunk, setSelectedChunk] = useState<{msgId: string; chunkIdx: number} | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      setMessages(data.messages.map((m: any) => ({
        ...m,
        response_time: m.response_time_seconds,
        source_chunks: m.source_chunks || undefined,
      })));
    } catch {
      setMessages([]);
    }
  }, []);

  const fetchDocuments = useCallback(async () => {
    try {
      const data = await api.getDocuments(activeSessionId || undefined);
      setDocuments(data.documents);
    } catch {
      // ignore
    }
  }, [activeSessionId]);

  const checkDocuments = useCallback(async () => {
    try {
      const data = await api.getDocumentCount();
      setDocCount(data.count);
    } catch {
      setDocCount(0);
    } finally {
      setCheckingDocs(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      checkDocuments();
      fetchSessions();
      fetchDocuments();
    } else {
      setDocCount(null);
      setCheckingDocs(true);
      setSessions([]);
      setActiveSessionId(null);
      setMessages([]);
    }
  }, [user, checkDocuments, fetchSessions, fetchDocuments]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  useEffect(() => {
    if (activeSessionId && documents.length > 0) {
      if (!viewingDoc) {
        const doc = documents[0];
        setViewingDoc(doc);
        setDocPages([]);
        setDocPage(0);
        api.getDocumentContent(doc.id).then((data) => {
          setDocPages(data.pages || []);
        }).catch(() => setDocPages([]));
      }
    }
    if (activeSessionId && documents.length === 0) {
      setViewingDoc(null);
      setDocPages([]);
      setDocPage(0);
    }
  }, [activeSessionId, documents]);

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

  const handleViewDocument = async (doc: Document) => {
    if (viewingDoc?.id === doc.id) {
      setViewingDoc(null);
      setDocPages([]);
      setDocPage(0);
      return;
    }
    setViewingDoc(doc);
    setDocPages([]);
    setDocPage(0);
    try {
      const data = await api.getDocumentContent(doc.id);
      setDocPages(data.pages || []);
    } catch {
      setDocPages([]);
    }
  };

  const handleUpload = async () => {
    if (!uploadFile || uploading) return;
    setUploading(true);
    setUploadStatus(`Uploading ${uploadFile.name}...`);
    try {
      const session = await api.createSession();
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      await api.uploadDocument(uploadFile, session.id);
      setUploadStatus(`"${uploadFile.name}" uploaded successfully!`);
      setUploadedFileName(uploadFile.name);
      setUploadFile(null);
      setDocCount(1);
      inputRef.current?.focus();
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err: any) {
      setUploadStatus(`Error: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !activeSessionId || sending) return;

    let sessionId = activeSessionId;

    setInput("");
    setSending(true);

    const tempUserMsg: Message = { id: "temp-user", role: "user", content: text };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const data = await api.sendMessage(sessionId, text);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== "temp-user"),
        { id: data.user_message.id, role: "user", content: data.user_message.content, timestamp: data.user_message.timestamp },
        { id: data.assistant_message.id, role: "assistant", content: data.assistant_message.content, timestamp: data.assistant_message.timestamp, response_time: data.response_time_seconds, source_chunks: data.source_chunks },
      ]);
      fetchSessions();
    } catch {
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== "temp-user"),
        { id: "temp-user", role: "user", content: text, timestamp: new Date().toISOString() },
        { id: "temp-error", role: "assistant", content: "Something went wrong. Please try again.", timestamp: new Date().toISOString() },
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

  if (loading || (user && checkingDocs)) {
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

  if (docCount === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <h1 className="text-3xl font-bold mb-2">Welcome to RAG Chatbot</h1>
        <p className="text-[var(--muted)] mb-8">Upload a document to get started</p>

        <div className="w-full max-w-md border-2 border-dashed border-[var(--border)] rounded-xl p-8 bg-[var(--surface)]">
          <label className="flex flex-col items-center gap-3 cursor-pointer">
            <span className="text-3xl">📄</span>
            <span className="text-sm text-[var(--muted)]">
              {uploadFile ? uploadFile.name : "Click to select a PDF or text file"}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt"
              onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>
        </div>

        {uploadFile && !uploading && (
          <button
            onClick={handleUpload}
            className="mt-4 bg-white text-black px-6 py-2 rounded-lg hover:bg-gray-200 transition-colors"
          >
            Upload & Process
          </button>
        )}

        {uploading && (
          <div className="mt-4 flex items-center gap-2 text-sm text-[var(--muted)]">
            <span className="animate-pulse">Processing...</span>
          </div>
        )}

        {uploadStatus && !uploading && (
          <p className={`mt-4 text-sm ${uploadStatus.startsWith("Error") ? "text-red-400" : "text-green-400"}`}>
            {uploadStatus}
          </p>
        )}

        {uploadStatus.includes("successfully") && (
          <p className="mt-4 text-sm text-green-400">Redirecting to chat...</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-[var(--background)]">
      {sidebarOpen && (
        <aside className="w-64 flex-shrink-0 flex flex-col min-h-0 border-r border-[var(--border)] bg-[var(--surface)]">
          <div className="p-3 space-y-2">
            <button
              onClick={handleNewChat}
              className="w-full border border-[var(--border)] rounded-lg py-2 px-3 text-sm text-[var(--foreground)] hover:bg-white/5 transition-colors"
            >
              + New Chat
            </button>
            <label className="flex items-center justify-center gap-1 w-full border border-dashed border-[var(--border)] rounded-lg py-2 px-3 text-sm text-[var(--muted)] hover:bg-white/5 cursor-pointer transition-colors">
              <span>Upload</span>
              <input
                type="file"
                accept=".pdf,.txt"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    await api.uploadDocument(f, activeSessionId || undefined);
                    checkDocuments();
                    fetchDocuments();
                  } catch {
                    // ignore
                  }
                }}
              />
            </label>
          </div>
          <div className="flex-1 overflow-y-auto">
            {documents.length > 0 && (
              <div className="px-3 pt-3 pb-1">
                <p className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wide mb-1">Uploaded Documents</p>
                {documents.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => handleViewDocument(d)}
                    className={`flex items-center gap-1.5 px-2 py-1.5 my-0.5 rounded-lg text-xs truncate cursor-pointer transition-colors ${
                      viewingDoc?.id === d.id
                        ? "bg-white text-black font-semibold"
                        : "bg-white/5 text-[var(--foreground)] hover:bg-white/10"
                    }`}
                  >
                    <span>📄</span>
                    <span className="truncate">{d.filename}</span>
                  </div>
                ))}
              </div>
            )}
            {documents.length > 0 && <div className="border-t border-[var(--border)] mx-3" />}
            <div className="px-3 pt-3 pb-1">
              <p className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wide mb-1">Chats</p>
            </div>
            {sessions.length === 0 && (
              <p className="text-xs text-[var(--muted)] text-center px-4 py-4">No chats yet</p>
            )}
            {sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => handleSelectSession(s.id)}
                className={`group flex items-center gap-2 px-3 py-2 mx-2 rounded-lg cursor-pointer text-sm mb-0.5 transition-colors ${
                  activeSessionId === s.id
                    ? "bg-white text-black font-semibold border-l-2 border-white"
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

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="flex items-center gap-2 px-4 py-2 border-b border-[var(--border)] bg-[var(--surface)]">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="text-[var(--muted)] hover:text-[var(--foreground)] text-lg leading-none"
            title="Toggle sidebar"
          >
            ☰
          </button>
          {!activeSessionId ? (
            <span className="text-sm text-[var(--muted)]">Select a chat or start a new one</span>
          ) : null}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--surface)] m-3 rounded-xl border border-[var(--border)]">
          <div className="flex flex-col px-4 py-6">
            {!activeSessionId && messages.length === 0 && (
              <div className="flex flex-col items-center justify-center flex-1 py-20">
                <h2 className="text-2xl font-semibold mb-2">RAG Chatbot</h2>
                {documents.length > 0 && (
                  <p className="text-sm text-[var(--muted)] mb-1">
                    Uploaded: <span className="text-[var(--foreground)] font-medium">{documents.map(d => d.filename).join(", ")}</span>
                  </p>
                )}
                <p className="text-[var(--muted)] mb-4">Ask questions about your documents.</p>
                <button onClick={handleNewChat} className="bg-white text-black px-6 py-2 rounded-lg hover:bg-gray-200 transition-colors">
                  Start a new chat
                </button>
              </div>
            )}
            {activeSessionId && messages.length === 0 && documents.length === 0 && (
              <div className="flex flex-col items-center justify-center flex-1 py-20">
                <p className="text-[var(--muted)] text-lg mb-4">Upload a document to start chatting</p>
                <label className="flex flex-col items-center gap-2 cursor-pointer border-2 border-dashed border-[var(--border)] rounded-xl px-8 py-6 hover:bg-white/5 transition-colors">
                  <span className="text-2xl">📄</span>
                  <span className="text-sm text-[var(--muted)]">Click to select a PDF or text file</span>
                  <input
                    type="file"
                    accept=".pdf,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f || !activeSessionId) return;
                      try {
                        await api.uploadDocument(f, activeSessionId);
                        checkDocuments();
                        fetchDocuments();
                      } catch {
                        // ignore
                      }
                    }}
                  />
                </label>
              </div>
            )}
            {activeSessionId && messages.length === 0 && documents.length > 0 && (
              <div className="flex flex-col items-center justify-center flex-1 py-20">
                <p className="text-[var(--muted)] text-lg">Type something to start chatting</p>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`mb-4 ${m.role === "user" ? "text-right" : "text-left"}`}>
                <div
                  className={`inline-block max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-white text-black rounded-br-md border border-gray-300"
                      : "bg-[var(--background)] text-[var(--foreground)] rounded-bl-md border border-[var(--border)]"
                  }`}
                >
                  {m.content}
                </div>
                <div className={`mt-1 text-[11px] flex items-center gap-2 ${m.role === "user" ? "justify-end mr-1" : "justify-start ml-1"} text-[var(--muted)]`}>
                  <span>
                    {m.timestamp && (() => { const d = new Date(m.timestamp); const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000); return ist.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }); })()}
                    {m.role === "assistant" && m.response_time != null && <> · {m.response_time >= 60 ? `${Math.floor(m.response_time / 60)}m ${Math.round(m.response_time % 60)}s` : `${m.response_time.toFixed(2)}s`}</>}
                  </span>
                  {m.role === "assistant" && m.source_chunks && m.source_chunks.length > 0 && (
                    <button
                      onClick={() => {
                        const isOpen = expandedChunks.has(m.id);
                        setExpandedChunks((prev) => {
                          const next = new Set(prev);
                          if (isOpen) next.delete(m.id); else next.add(m.id);
                          return next;
                        });
                        if (isOpen) {
                          setSelectedChunk(null);
                          setDocPage(0);
                        }
                      }}
                       className={(expandedChunks.has(m.id) ? 'text-[var(--foreground)]' : 'text-[var(--muted)] hover:text-[var(--foreground)]')}
                      title={expandedChunks.has(m.id) ? 'Close source chunks' : 'View source chunks'}
                    >
                      {expandedChunks.has(m.id) ? (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 6L6 18"/><path d="M6 6l12 12"/>
                        </svg>
                      ) : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10"/>
                          <path d="M12 16v-4"/>
                          <path d="M12 8h.01"/>
                        </svg>
                      )}
                    </button>
                  )}
                </div>
                {m.role === "assistant" && m.source_chunks && expandedChunks.has(m.id) && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[75%]">
                    {m.source_chunks.map((chunk, idx) => {
                      const active = selectedChunk?.msgId === m.id && selectedChunk?.chunkIdx === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            setSelectedChunk(active ? null : { msgId: m.id, chunkIdx: idx });
                            const doc = documents.find((d) => d.filename === chunk.filename.replace("uploads/", ""));
                            if (doc) {
                              setViewingDoc(doc);
                              setDocPage(chunk.page ?? 0);
                              api.getDocumentContent(doc.id).then((data) => {
                                setDocPages(data.pages || []);
                              }).catch(() => setDocPages([]));
                            }
                          }}
                          className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer transition-colors shrink-0 ${
                            active
                              ? "border-white/40 bg-white/10"
                              : "border-[var(--border)] bg-white/[0.03] hover:bg-white/10"
                          }`}
                        >
                          <span className="text-[var(--muted)]">pg{chunk.page != null ? chunk.page + 1 : "—"}</span>
                          <span className="text-[var(--foreground)] font-medium ml-1">{(chunk.score * 100).toFixed(0)}%</span>
                          {active && (
                            <p className="text-[var(--muted)] mt-1 leading-relaxed whitespace-pre-wrap">{chunk.excerpt}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="text-left mb-6">
                <div className="inline-block bg-[var(--background)] border border-[var(--border)] rounded-2xl rounded-bl-md px-4 py-2.5 text-sm text-[var(--muted)]">
                  <span className="animate-pulse">Thinking...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {activeSessionId && documents.length > 0 && (
          <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="max-w-3xl mx-auto flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question about your documents..."
                disabled={sending}
                className="flex-1 border border-[var(--border)] rounded-lg px-4 py-2.5 text-sm text-[var(--foreground)] bg-[var(--background)] focus:outline-none focus:ring-2 focus:ring-white/30 disabled:opacity-50 placeholder:text-[var(--muted)]"
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || sending}
            className="bg-white text-black px-4 py-2 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50 transition-colors"
          >
            Send
          </button>
        </div>
      </div>
        )}
      </div>

      {viewingDoc && (
        <aside className="w-96 flex-shrink-0 flex flex-col min-h-0 border-l border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--border)]">
            <span className="text-sm font-medium truncate">{viewingDoc.filename}</span>
            <button
              onClick={() => { setViewingDoc(null); setDocPages([]); setDocPage(0); setSelectedChunk(null); }}
              className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm"
            >
              ✕
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 text-sm text-[var(--foreground)] leading-relaxed whitespace-pre-wrap font-mono">
            {docPages.length > 0 ? (() => {
              const pageText = docPages[docPage];
              const chunk = selectedChunk ? messages.find(m => m.id === selectedChunk.msgId)?.source_chunks?.[selectedChunk.chunkIdx] : null;
              if (chunk && pageText.includes(chunk.excerpt)) {
                const parts = pageText.split(chunk.excerpt);
                return parts.map((part, i) => i < parts.length - 1 ? [part, <mark key={i} className="bg-yellow-500/40 text-white rounded-sm">{chunk.excerpt}</mark>] : part).flat();
              }
              return pageText;
            })() : "Loading..."}
          </div>
          <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--border)] text-xs text-[var(--muted)]">
            <button
              onClick={() => setDocPage(Math.max(0, docPage - 1))}
              disabled={docPage === 0}
              className="px-3 py-1 rounded hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              ← Prev
            </button>
            <span>Page {docPages.length > 0 ? docPage + 1 : 0} of {docPages.length}</span>
            <button
              onClick={() => setDocPage(Math.min(docPages.length - 1, docPage + 1))}
              disabled={docPage >= docPages.length - 1}
              className="px-3 py-1 rounded hover:bg-white/5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              Next →
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
