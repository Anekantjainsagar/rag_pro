# RAG Chatbot

A fully local, self-improving document Q&A system. It answers questions over your documents with the supporting source chunks, evaluates its own answers in the background, and fine-tunes itself with LoRA when answer quality drops.

## Demo

<!-- Add a screenshot or GIF here, for example: ![Demo](docs/demo.gif) -->

## How it works

1. **Ingestion:** takes all uploaded documents as input.
2. **Chunking:** sliding-window chunking with overlap, so context is not lost at chunk boundaries.
3. **Embedding:** `nomic-embed-text`, stored in ChromaDB.
4. **Hybrid retrieval:** semantic (vector) search and syntactic (BM25 keyword) search run together, and their results are merged with Reciprocal Rank Fusion (RRF).
5. **Reranking:** the fused candidates are reranked with the Cohere reranker.
6. **Generation:** Ollama runs Llama 3.2 (3B parameters) to generate the answer, returned together with the chunks it was grounded on.
7. **Evaluation:** RAGAS scores each response in the background.
8. **Fine-tuning:** when answer quality drops below 80%, LoRA fine-tuning is triggered on the accumulated evaluated batches.

## Stack

- **Frontend:** Next.js 16 + Tailwind CSS
- **Backend:** FastAPI + PyMongo + LangChain
- **Database:** MongoDB Atlas
- **Vector Store:** ChromaDB
- **Models:** Llama 3.2 3B via Ollama (LLM), nomic-embed-text (embeddings), Cohere Rerank
- **Retrieval:** hybrid semantic + BM25 with Reciprocal Rank Fusion
- **Evaluation and tuning:** RAGAS, LoRA

## Results

Evaluated with RAGAS on a 20-question test set: faithfulness improved from 60% to 85% and context precision from 75% to 88%.

## Setup

### Prerequisites

- Python 3.10+
- Node.js 20+
- MongoDB Atlas cluster (or local MongoDB)
- Ollama, with `llama3.2:3b` and `nomic-embed-text` pulled
- A Cohere API key for reranking

```bash
ollama pull llama3.2:3b
ollama pull nomic-embed-text
```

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
