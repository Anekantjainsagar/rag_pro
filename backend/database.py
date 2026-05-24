import os
from pymongo import MongoClient

MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("DB_NAME", "rag_chatbot")

client = MongoClient(MONGO_URL, tls=True, tlsAllowInvalidCertificates=True)
db = client[DB_NAME]

def get_db():
    return db
