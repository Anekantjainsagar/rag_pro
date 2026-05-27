from dotenv import load_dotenv
load_dotenv()

import os
print(f"[LANGSMITH] TRACING_V2={os.getenv('LANGCHAIN_TRACING_V2')}")
print(f"[LANGSMITH] PROJECT={os.getenv('LANGCHAIN_PROJECT')}")
print(f"[LANGSMITH] API_KEY={'set' if os.getenv('LANGCHAIN_API_KEY') else 'MISSING'}")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from routes.auth import router as auth_router
from routes.admin import router as admin_router
from routes.rag import router as rag_router
from routes.chat import router as chat_router
from routes.langsmith import router as langsmith_router

app = FastAPI(title="RAG Chatbot")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(rag_router)
app.include_router(chat_router)
app.include_router(langsmith_router)

@app.get("/")
def root():
    return {"message": "RAG Chatbot API"}

if __name__ == "__main__":
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)