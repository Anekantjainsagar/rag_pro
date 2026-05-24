import time
from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from database import get_db
from auth import get_current_user
from routes.rag import run_rag_query

router = APIRouter(prefix="/chat", tags=["chat"])

class SendMessageRequest(BaseModel):
    content: str

@router.post("/sessions")
def create_session(user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc)
    session = {
        "user_id": str(user["_id"]),
        "title": "New Chat",
        "created_at": now,
        "updated_at": now,
    }
    result = db.chat_sessions.insert_one(session)
    return {
        "id": str(result.inserted_id),
        "title": session["title"],
        "created_at": session["created_at"].isoformat(),
        "updated_at": session["updated_at"].isoformat(),
    }

@router.get("/sessions")
def list_sessions(user: dict = Depends(get_current_user)):
    db = get_db()
    sessions = []
    for s in db.chat_sessions.find({"user_id": str(user["_id"])}).sort("updated_at", -1):
        sessions.append({
            "id": str(s["_id"]),
            "title": s["title"],
            "created_at": s["created_at"].isoformat(),
            "updated_at": s["updated_at"].isoformat(),
        })
    return {"sessions": sessions}

@router.delete("/sessions/{session_id}")
def delete_session(session_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    session = db.chat_sessions.find_one({"_id": ObjectId(session_id), "user_id": str(user["_id"])})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    db.chat_sessions.delete_one({"_id": ObjectId(session_id)})
    db.messages.delete_many({"session_id": session_id})
    return {"message": "Session deleted"}

@router.get("/sessions/{session_id}/messages")
def get_messages(session_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    session = db.chat_sessions.find_one({"_id": ObjectId(session_id), "user_id": str(user["_id"])})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    messages = []
    for m in db.messages.find({"session_id": session_id}).sort("timestamp", 1):
        messages.append({
            "id": str(m["_id"]),
            "role": m["role"],
            "content": m["content"],
            "timestamp": m["timestamp"].isoformat(),
            "response_time_seconds": m.get("response_time_seconds"),
        })
    return {"messages": messages}

@router.post("/sessions/{session_id}/messages")
def send_message(session_id: str, req: SendMessageRequest, user: dict = Depends(get_current_user)):
    db = get_db()
    session = db.chat_sessions.find_one({"_id": ObjectId(session_id), "user_id": str(user["_id"])})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    now = datetime.now(timezone.utc)

    user_msg = {
        "session_id": session_id,
        "role": "user",
        "content": req.content,
        "timestamp": now,
    }
    db.messages.insert_one(user_msg)

    start = time.time()
    try:
        print(f"\n[CHAT] Session: {session_id}")
        answer = run_rag_query(req.content, session_id=session_id)
        elapsed = round(time.time() - start, 2)
        print(f"\n[OLLAMA] Response ({elapsed}s): {answer[:400]}")
        print("="*60 + "\n")
    except Exception as e:
        elapsed = round(time.time() - start, 2)
        print(f"[ERROR] ({elapsed}s) {e}")
        answer = f"Sorry, I couldn't process your request. Error: {str(e)}"

    assistant_now = datetime.now(timezone.utc)
    assistant_msg = {
        "session_id": session_id,
        "role": "assistant",
        "content": answer,
        "timestamp": assistant_now,
        "response_time_seconds": elapsed,
    }
    db.messages.insert_one(assistant_msg)

    title = req.content[:50] + ("..." if len(req.content) > 50 else "")
    db.chat_sessions.update_one(
        {"_id": ObjectId(session_id)},
        {"$set": {"title": title, "updated_at": assistant_now}}
    )

    return {
        "user_message": {"id": str(user_msg["_id"]), "role": "user", "content": req.content, "timestamp": now.isoformat()},
        "assistant_message": {"id": str(assistant_msg["_id"]), "role": "assistant", "content": answer, "timestamp": assistant_now.isoformat()},
        "response_time_seconds": elapsed,
    }
