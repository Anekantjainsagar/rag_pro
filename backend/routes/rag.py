import os
from functools import lru_cache
from fastapi import APIRouter, UploadFile, File, Form
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_classic.chains import RetrievalQA
from langchain_ollama import OllamaLLM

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

@router.post("/ingest")
async def ingest(file: UploadFile = File(...)):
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
    get_vectorstore().add_documents(chunks)

    return {"message": f"Ingested {len(chunks)} chunks from {file.filename}"}

@router.post("/chat")
def chat(query: str = Form(...)):
    llm = OllamaLLM(model="llama3.2", base_url="http://localhost:11434")
    qa = RetrievalQA.from_chain_type(
        llm=llm,
        retriever=get_vectorstore().as_retriever(search_kwargs={"k": 3})
    )
    response = qa.invoke({"query": query})
    return {"query": query, "answer": response["result"]}
