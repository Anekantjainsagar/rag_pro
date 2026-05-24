import os
from datetime import datetime, timezone
from functools import lru_cache
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from langsmith.run_helpers import traceable, set_run_metadata
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_classic.chains import RetrievalQA
from langchain_ollama import OllamaLLM
from auth import get_current_user
from database import get_db

CHROMA_DIR = "chroma_db"

@lru_cache(maxsize=1)
def get_embeddings():
    return HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")

@lru_cache(maxsize=1)
def get_vectorstore():
    return Chroma(
        persist_directory=CHROMA_DIR,
        embedding_function=get_embeddings(),
        collection_name="rag_docs"
    )

router = APIRouter(tags=["rag"])

@traceable(run_type="chain", name="RAG Query")
def run_rag_query(query: str, session_id: str = ""):
    if session_id:
        set_run_metadata(session_id=session_id)

    print("\n" + "="*60)
    print(f"[RAG] Query: {query}")
    if session_id:
        print(f"[RAG] Session: {session_id}")
    print("="*60)

    filter = {}
    if session_id:
        filter = {"session_id": session_id}

    docs = get_vectorstore().similarity_search(query, k=3, filter=filter)
    print(f"\n[RETRIEVED] {len(docs)} chunks:")
    for i, doc in enumerate(docs):
        print(f"  Chunk {i+1}: {doc.page_content[:300]}...")
        print(f"  Source: {doc.metadata}")
        print()

    llm = OllamaLLM(model="llama3.2:latest", base_url="http://localhost:11434")
    qa = RetrievalQA.from_chain_type(
        llm=llm,
        retriever=get_vectorstore().as_retriever(search_kwargs={"k": 3, "filter": filter})
    )
    response = qa.invoke({"query": query})
    return response["result"]

@router.get("/documents/count")
def document_count(user: dict = Depends(get_current_user)):
    try:
        count = get_vectorstore()._collection.count()
    except Exception:
        count = 0
    return {"count": count}

@router.get("/documents")
def list_documents(session_id: str = "", user: dict = Depends(get_current_user)):
    db = get_db()
    query = {"user_id": str(user["_id"])}
    if session_id:
        query["session_id"] = session_id
    docs = []
    for d in db.documents.find(query).sort("uploaded_at", -1):
        docs.append({
            "id": str(d["_id"]),
            "filename": d["filename"],
            "chunks": d["chunks"],
            "uploaded_at": d["uploaded_at"].isoformat(),
            "session_id": d.get("session_id", ""),
        })
    return {"documents": docs}

@router.get("/documents/{doc_id}/content")
def get_document_content(doc_id: str, user: dict = Depends(get_current_user)):
    from bson import ObjectId
    db = get_db()
    doc = db.documents.find_one({"_id": ObjectId(doc_id), "user_id": str(user["_id"])})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    path = f"uploads/{doc['filename']}"
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found on disk")

    if doc["filename"].endswith(".pdf"):
        loader = PyPDFLoader(path)
    else:
        loader = TextLoader(path, encoding="utf-8")

    loaded = loader.load()
    pages = [p.page_content for p in loaded]
    return {"filename": doc["filename"], "pages": pages, "chunks": doc["chunks"]}

@router.post("/ingest")
async def ingest(
    file: UploadFile = File(...),
    session_id: str = Form(""),
    user: dict = Depends(get_current_user)
):
    os.makedirs("uploads", exist_ok=True)
    path = f"uploads/{file.filename}"

    with open(path, "wb") as f:
        f.write(await file.read())

    if file.filename.endswith(".pdf"):
        loader = PyPDFLoader(path)
    else:
        loader = TextLoader(path, encoding="utf-8")

    docs = loader.load()
    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    chunks = splitter.split_documents(docs)
    for chunk in chunks:
        chunk.metadata["session_id"] = session_id
    get_vectorstore().add_documents(chunks)

    db = get_db()
    db.documents.insert_one({
        "user_id": str(user["_id"]),
        "session_id": session_id,
        "filename": file.filename,
        "chunks": len(chunks),
        "uploaded_at": datetime.now(timezone.utc),
    })

    return {"message": f"Ingested {len(chunks)} chunks from {file.filename}", "filename": file.filename}

@router.post("/chat")
def chat(query: str = Form(...)):
    answer = run_rag_query(query)
    return {"query": query, "answer": answer}
