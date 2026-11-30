# MCA College Knowledge Assistant — Offline RAG Backend

This directory contains the Python **FastAPI + ChromaDB + Ollama (Gemma)** backend for fully offline Retrieval-Augmented Generation over MCA college documents.

## 1. Install & Prepare Local Models in Ollama

```bash
ollama pull gemma4
ollama pull nomic-embed-text
OLLAMA_ORIGINS="*" ollama serve
```

## 2. Install Python Dependencies & Start FastAPI

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python ingest.py            # Optional: pre-index ./data/*.md into ./chroma_db
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

## 3. Start the React Frontend

In the project root:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The React app automatically detects `http://localhost:8000` (FastAPI + ChromaDB) and `http://localhost:11434` (Ollama Gemma).
