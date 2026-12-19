# RAG Chatbot

A fully local, self-improving document Q&A system. It answers questions over your documents with the supporting source chunks, evaluates its own answers in the background, and fine-tunes itself with LoRA as evaluated batches accumulate.

## How it works

1. **Ingestion:** takes all uploaded documents as input.
2. **Chunking:** sliding-window chunking with overlap, so context is not lost at chunk boundaries.
3. **Embedding:** `nomic-embed-text`, stored in ChromaDB.
4. **Hybrid retrieval:** semantic (vector) search and syntactic (keyword) search run together, and their results are merged with Reciprocal Rank Fusion (RRF).
5. **Reranking:** the fused candidates are reranked with the Cohere reranker.
6. **Generation:** Ollama generates the answer and returns it together with the chunks it was grounded on.
7. **Evaluation:** RAGAS scores each response in the background.
8. **Fine-tuning:** after a set number of evaluated batches, LoRA fine-tuning is triggered.

## Stack

- **Frontend:** Next.js 16 + Tailwind CSS
- **Backend:** FastAPI + PyMongo + LangChain
- **Database:** MongoDB Atlas
- **Vector Store:** ChromaDB
- **Models:** Ollama (LLM), nomic-embed-text (embeddings), Cohere Rerank
- **Evaluation and tuning:** RAGAS, LoRA

## Results

Evaluated with RAGAS on a 20-question test set: faithfulness improved from 60% to 85% and context precision from 75% to 88%.

## Setup

### Prerequisites

- Python 3.10+
- Node.js 20+
- MongoDB Atlas cluster (or local MongoDB)
- Ollama, with `nomic-embed-text` and your chosen LLM pulled
- A Cohere API key for reranking

### Backend

```bash
cd backend
python -m venv venv
.\venv\Scripts\activate # Windows
pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
# or on Windows: copy .env.example .env
```

Run the server:

```bash
uvicorn server:app --reload
```

### Frontend

```bash
cd client
npm install
npm run dev
```

## Usage

1. Open http://localhost:3000
2. Register an account
3. Upload documents and ask questions about them

## Environment Variables

See `.env.example` for all required variables.
