# RAG Chatbot

A document Q&A chatbot powered by Retrieval-Augmented Generation (RAG).

## Stack

- **Frontend**: Next.js 16 + Tailwind CSS
- **Backend**: FastAPI + PyMongo + LangChain
- **Database**: MongoDB Atlas
- **Vector Store**: ChromaDB

## Setup

### Prerequisites

- Python 3.10+
- Node.js 20+
- MongoDB Atlas cluster (or local MongoDB)

### Backend

```bash
cd backend
python -m venv venv
.\venv\Scripts\activate      # Windows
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
