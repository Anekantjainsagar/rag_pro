from datetime import datetime, timezone, timedelta
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from auth import get_admin_user
from database import get_db

def _z(dt: datetime) -> str:
    s = dt.isoformat()
    return s + "Z" if dt.tzinfo is None else s

router = APIRouter(prefix="/admin", tags=["admin"])

@router.get("/users")
def list_users(admin: dict = Depends(get_admin_user)):
    db = get_db()
    users = []
    for u in db.users.find().sort("last_login", -1):
        uid = str(u["_id"])
        chat_count = db.chat_sessions.count_documents({"user_id": uid})
        users.append({
            "id": uid,
            "email": u["email"],
            "name": u["name"],
            "role": u.get("role", "user"),
            "last_login": _z(u["last_login"]) if u.get("last_login") else None,
            "chat_count": chat_count,
        })
    return {"users": users}

@router.get("/stats")
def stats(admin: dict = Depends(get_admin_user)):
    db = get_db()
    total_users = db.users.count_documents({})
    total_docs = 0
    if "documents" in db.list_collection_names():
        total_docs = db.documents.count_documents({})
    return {"total_users": total_users, "total_documents": total_docs}

@router.get("/login-stats")
def login_stats(admin: dict = Depends(get_admin_user)):
    db = get_db()
    thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)
    pipeline = [
        {"$match": {"timestamp": {"$gte": thirty_days_ago}}},
        {"$group": {"_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$timestamp"}}, "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}},
        {"$project": {"date": "$_id", "count": 1, "_id": 0}},
    ]
    daily_logins = list(db.login_events.aggregate(pipeline))
    return {"daily_logins": daily_logins}

@router.get("/login-attempts")
def login_attempts(admin: dict = Depends(get_admin_user)):
    db = get_db()
    attempts = []
    for ev in db.login_events.find().sort("timestamp", -1).limit(200):
        attempts.append({
            "id": str(ev["_id"]),
            "user_id": ev["user_id"],
            "email": ev["email"],
            "timestamp": _z(ev["timestamp"]),
        })
    return {"attempts": attempts}

@router.get("/sessions")
def list_all_sessions(admin: dict = Depends(get_admin_user)):
    db = get_db()
    sessions = []
    for s in db.chat_sessions.find().sort("updated_at", -1):
        sid = str(s["_id"])
        msg_count = db.messages.count_documents({"session_id": sid})
        user = db.users.find_one({"_id": ObjectId(s["user_id"])})
        sessions.append({
            "id": sid,
            "title": s["title"],
            "user_id": s["user_id"],
            "user_email": user["email"] if user else "unknown",
            "user_name": user["name"] if user else "unknown",
            "message_count": msg_count,
            "created_at": _z(s["created_at"]),
            "updated_at": _z(s["updated_at"]),
        })
    return {"sessions": sessions}

@router.get("/sessions/{session_id}/messages")
def admin_get_messages(session_id: str, admin: dict = Depends(get_admin_user)):
    db = get_db()
    session = db.chat_sessions.find_one({"_id": ObjectId(session_id)})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    messages = []
    for m in db.messages.find({"session_id": session_id}).sort("timestamp", 1):
        msg = {
            "id": str(m["_id"]),
            "role": m["role"],
            "content": m["content"],
            "timestamp": _z(m["timestamp"]),
            "response_time_seconds": m.get("response_time_seconds"),
        }
        if m["role"] == "assistant" and m.get("source_chunks"):
            msg["source_chunks"] = m["source_chunks"]
        messages.append(msg)
    return {"messages": messages, "session": {
        "id": str(session["_id"]),
        "title": session["title"],
        "user_id": session["user_id"],
        "created_at": _z(session["created_at"]),
    }}

@router.delete("/messages/{message_id}")
def admin_delete_message(message_id: str, admin: dict = Depends(get_admin_user)):
    db = get_db()
    msg = db.messages.find_one({"_id": ObjectId(message_id)})
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    db.messages.delete_one({"_id": ObjectId(message_id)})
    return {"message": "Message deleted"}

@router.get("/documents")
def list_all_documents(admin: dict = Depends(get_admin_user)):
    db = get_db()
    docs = []
    for d in db.documents.find().sort("uploaded_at", -1):
        user = db.users.find_one({"_id": ObjectId(d["user_id"])})
        docs.append({
            "id": str(d["_id"]),
            "filename": d["filename"],
            "path": f"uploads/{d['filename']}",
            "chunks": d["chunks"],
            "uploaded_at": _z(d["uploaded_at"]),
            "session_id": d.get("session_id", ""),
            "user_email": user["email"] if user else "unknown",
            "user_name": user["name"] if user else "unknown",
        })
    return {"documents": docs}
