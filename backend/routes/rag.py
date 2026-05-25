import os
from auth import get_current_user
from database import get_db
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from services.rag_service import CHROMA_DIR, get_embeddings, get_vectorstore, run_rag_query, process_and_ingest_document

router = APIRouter(tags=["rag"])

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

    chunk_count = process_and_ingest_document(path, file.filename, session_id, str(user["_id"]))

    return {"message": f"Ingested {chunk_count} chunks from {file.filename}", "filename": file.filename}

@router.post("/chat")
def chat(query: str = Form(...)):
    answer = run_rag_query(query)
    return {"query": query, "answer": answer}
