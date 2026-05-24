from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends
from auth import get_admin_user
from database import get_db

router = APIRouter(prefix="/admin", tags=["admin"])

@router.get("/users")
def list_users(admin: dict = Depends(get_admin_user)):
    db = get_db()
    users = []
    for u in db.users.find().sort("last_login", -1):
        users.append({
            "id": str(u["_id"]),
            "email": u["email"],
            "name": u["name"],
            "role": u.get("role", "user"),
            "last_login": u.get("last_login").isoformat() if u.get("last_login") else None,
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
