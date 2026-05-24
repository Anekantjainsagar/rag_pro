from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from database import get_db
from auth import hash_password, verify_password, create_access_token, get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])

class RegisterRequest(BaseModel):
    email: str
    password: str
    name: str

class LoginRequest(BaseModel):
    email: str
    password: str

@router.post("/register")
def register(req: RegisterRequest):
    db = get_db()
    if db.users.find_one({"email": req.email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "email": req.email,
        "password": hash_password(req.password),
        "name": req.name,
        "role": "user",
    }
    result = db.users.insert_one(user)
    token = create_access_token({"sub": str(result.inserted_id), "role": "user"})
    return {
        "token": token,
        "user": {"id": str(result.inserted_id), "email": req.email, "name": req.name, "role": "user"},
    }

@router.post("/login")
def login(req: LoginRequest):
    db = get_db()
    user = db.users.find_one({"email": req.email})
    if not user or not verify_password(req.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    now = datetime.now(timezone.utc)
    db.users.update_one({"_id": user["_id"]}, {"$set": {"last_login": now}})
    db.login_events.insert_one({"user_id": str(user["_id"]), "email": user["email"], "timestamp": now})
    token = create_access_token({"sub": str(user["_id"]), "role": user.get("role", "user")})
    return {
        "token": token,
        "user": {"id": str(user["_id"]), "email": user["email"], "name": user["name"], "role": user.get("role", "user")},
    }

@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return {
        "id": str(user["_id"]),
        "email": user["email"],
        "name": user["name"],
        "role": user.get("role", "user"),
        "last_login": user.get("last_login").isoformat() if user.get("last_login") else None,
    }
