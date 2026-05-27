import os
from datetime import datetime, timezone
from functools import lru_cache

import cohere
import tiktoken
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_core.documents import Document
from langchain_ollama import OllamaLLM
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langsmith.run_helpers import traceable, set_run_metadata
from rank_bm25 import BM25Okapi

from database import get_db

CHROMA_DIR = "chroma_db"
COHERE_API_KEY = os.environ.get("COHERE_API_KEY", "")

# ─────────────────────────────────────────
# Cached singletons
# ─────────────────────────────────────────

@lru_cache(maxsize=1)
def get_embeddings():
    return HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")


@lru_cache(maxsize=1)
def get_vectorstore():
    return Chroma(
        persist_directory=CHROMA_DIR,
        embedding_function=get_embeddings(),
        collection_name="rag_docs",
    )


# ─────────────────────────────────────────
# Fetch all raw chunks from Chroma (shared)
# ─────────────────────────────────────────

@traceable(run_type="chain", name="Fetch Chroma Chunks")
def fetch_all_chunks(session_id: str = "") -> list[Document]:
    """Pulls every stored chunk from ChromaDB once (shared by BM25 + vector)."""
    raw = get_vectorstore()._collection.get(include=["documents", "metadatas"])
    docs = [
        Document(page_content=text, metadata=meta)
        for text, meta in zip(raw["documents"], raw["metadatas"])
        if not session_id or meta.get("session_id") == session_id
    ]
    return docs


# ─────────────────────────────────────────
# BM25 Search
# ─────────────────────────────────────────

@traceable(run_type="retriever", name="BM25 Search")
def bm25_search(query: str, all_docs: list[Document], top_k: int = 10) -> list[Document]:
    if not all_docs:
        return []

    tokenized_corpus = [doc.page_content.lower().split() for doc in all_docs]
    bm25 = BM25Okapi(tokenized_corpus)
    scores = bm25.get_scores(query.lower().split())

    scored = sorted(zip(all_docs, scores), key=lambda x: x[1], reverse=True)
    results = [doc for doc, score in scored[:top_k] if score > 0]

    print(f"[BM25] Returned {len(results)} chunks")
    return results


# ─────────────────────────────────────────
# Vector Search
# ─────────────────────────────────────────

@traceable(run_type="retriever", name="Vector Search")
def vector_search(query: str, session_id: str = "", top_k: int = 10) -> list[Document]:
    chroma_filter = {"session_id": session_id} if session_id else None
    results = get_vectorstore().similarity_search(query, k=top_k, filter=chroma_filter)

    print(f"[Vector] Returned {len(results)} chunks")
    return results


# ─────────────────────────────────────────
# Hybrid Search — Parallel BM25 + Vector
# ─────────────────────────────────────────

@traceable(run_type="chain", name="Hybrid Search")
def hybrid_search(query: str, session_id: str = "", top_k: int = 10) -> list[Document]:
    """Runs BM25 then vector search sequentially (sequential to keep LangSmith trace hierarchy intact)."""

    all_docs = fetch_all_chunks(session_id)

    bm25_results = bm25_search(query, all_docs, top_k)
    vector_results = vector_search(query, session_id, top_k)

    seen: set[str] = set()
    merged: list[Document] = []

    for doc in vector_results + bm25_results:
        key = doc.page_content.strip()
        if key not in seen:
            seen.add(key)
            merged.append(doc)

    print(f"[Hybrid] Merged {len(vector_results)} vector + {len(bm25_results)} BM25 → {len(merged)} unique chunks")
    return merged


# ─────────────────────────────────────────
# Cohere Reranking
# ─────────────────────────────────────────

@traceable(run_type="chain", name="Rerank Chunks")
def cohere_rerank(query: str, docs: list[Document], top_n: int = 5) -> list[tuple[Document, float]]:
    if not COHERE_API_KEY or not docs:
        print("[Rerank] No Cohere key — using cross-encoder fallback (BAAI/bge-reranker-base)")
        from sentence_transformers import CrossEncoder
        cross_encoder = CrossEncoder("BAAI/bge-reranker-base")
        pairs = [[query, doc.page_content] for doc in docs]
        scores = cross_encoder.predict(pairs)
        scored = sorted(zip(docs, scores), key=lambda x: x[1], reverse=True)
        return [(doc, float(score)) for doc, score in scored[:top_n]]

    co = cohere.Client(COHERE_API_KEY)
    texts = [doc.page_content for doc in docs]

    response = co.rerank(
        model="rerank-english-v3.0",
        query=query,
        documents=texts,
        top_n=top_n,
    )

    reranked = [(docs[r.index], r.relevance_score) for r in response.results]

    print(f"[Rerank] Cohere reranked {len(docs)} → top {len(reranked)} chunks")
    for i, r in enumerate(response.results):
        print(f"  #{i+1} score={r.relevance_score:.4f} | {texts[r.index][:120]}...")

    return reranked


# ─────────────────────────────────────────
# Token estimation
# ─────────────────────────────────────────

_ENCODING = None


def _get_encoding():
    global _ENCODING
    if _ENCODING is None:
        try:
            _ENCODING = tiktoken.get_encoding("cl100k_base")
        except Exception:
            _ENCODING = None
    return _ENCODING


def estimate_tokens(text: str) -> int:
    enc = _get_encoding()
    if enc:
        return len(enc.encode(text))
    return max(1, len(text) // 4)


LLM_MODEL = "llama3.2:latest"

# Approx $/1K tokens for local Ollama (zero, but useful to show "cost avoided")
COST_PER_1K_INPUT = 0.0
COST_PER_1K_OUTPUT = 0.0


# ─────────────────────────────────────────
# Main RAG Query (LangSmith tracing kept)
# ─────────────────────────────────────────

@traceable(run_type="chain", name="RAG Query")
def run_rag_query(query: str, session_id: str = "") -> dict:
    if session_id:
        set_run_metadata(session_id=session_id)

    print("\n" + "=" * 60)
    print(f"[RAG] Query: {query}")
    if session_id:
        print(f"[RAG] Session: {session_id}")
    print("=" * 60)

    # Step 1 — Parallel hybrid retrieval
    candidates = hybrid_search(query, session_id=session_id, top_k=10)
    print(f"\n[Hybrid] {len(candidates)} unique candidate chunks")

    # Step 2 — Cohere rerank → top 5
    final_chunks = cohere_rerank(query, candidates, top_n=5)
    print(f"\n[Final] {len(final_chunks)} chunks sent to Ollama")
    for doc, score in final_chunks:
        print(f"  Chunk (score={score:.4f}): {doc.page_content[:300]}...")
        print(f"  Metadata: {doc.metadata}\n")

    # Step 3 — Build prompt and call Ollama
    context = "\n\n---\n\n".join(doc.page_content for doc, _ in final_chunks)
    prompt = f"""You are a helpful assistant. Answer the question using ONLY the context below.
If the answer is not in the context, say "I don't know based on the provided documents."

Context:
{context}

Question: {query}

Answer:"""

    llm = OllamaLLM(model=LLM_MODEL, base_url="http://localhost:11434")
    answer = llm.invoke(prompt)

    prompt_tokens = estimate_tokens(prompt)
    completion_tokens = estimate_tokens(answer)

    source_chunks = [
        {
            "filename": doc.metadata.get("source", "unknown"),
            "page": doc.metadata.get("page"),
            "char_start": doc.metadata.get("start_index"),
            "excerpt": doc.page_content[:200],
            "score": score,
        }
        for doc, score in final_chunks
    ]

    result = {
        "answer": answer,
        "source_chunks": source_chunks,
        "usage": {
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": prompt_tokens + completion_tokens,
        },
    }

    return result


# ─────────────────────────────────────────
# Ingestion (unchanged)
# ─────────────────────────────────────────

@traceable(run_type="chain", name="Delete Session Vectors")
def delete_session_vectors(session_id: str):
    """Delete all vector embeddings for a given session_id from ChromaDB."""
    try:
        get_vectorstore()._collection.delete(where={"session_id": session_id})
        print(f"[ChromaDB] Deleted vectors for session {session_id}")
    except Exception as e:
        print(f"[ChromaDB] Error deleting vectors for session {session_id}: {e}")


@traceable(run_type="chain", name="Ingest Document")
def process_and_ingest_document(file_path: str, filename: str, session_id: str, user_id: str) -> int:
    if filename.endswith(".pdf"):
        loader = PyPDFLoader(file_path)
    else:
        loader = TextLoader(file_path, encoding="utf-8")

    docs = loader.load()
    splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=150, add_start_index=True)
    chunks = splitter.split_documents(docs)

    for chunk in chunks:
        chunk.metadata["session_id"] = session_id

    get_vectorstore().add_documents(chunks)

    db = get_db()
    db.documents.insert_one({
        "user_id": user_id,
        "session_id": session_id,
        "filename": filename,
        "chunks": len(chunks),
        "uploaded_at": datetime.now(timezone.utc),
    })

    return len(chunks)