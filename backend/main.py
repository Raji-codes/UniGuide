import re
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ingest import ingest_default_corpus
from rag_engine import (
    DEFAULT_CHAT_MODEL,
    check_ollama_status,
    delete_document_by_id,
    extract_text_from_pdf,
    extract_title,
    get_collection,
    infer_category,
    is_corpus_initialized,
    list_indexed_documents,
    mark_corpus_initialized,
    ocr_image_with_gemma,
    retrieve_sources,
    stream_rag_chat,
    upsert_document,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    collection = get_collection()
    if collection.count() == 0 and not is_corpus_initialized():
        ingest_default_corpus()
        mark_corpus_initialized()
    elif collection.count() > 0 and not is_corpus_initialized():
        mark_corpus_initialized()
    yield


app = FastAPI(
    title="MCA College Knowledge Assistant API",
    description="Offline RAG backend powered by FastAPI, ChromaDB, and Ollama Gemma.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HistoryMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    history: List[HistoryMessage] = Field(default_factory=list)
    category: Optional[str] = None
    model: str = DEFAULT_CHAT_MODEL
    top_k: int = Field(default=4, ge=1, le=10)
    temperature: float = Field(default=0.2, ge=0.0, le=1.5)


class TextIngestRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    category: str = "Notices"
    content: str = Field(..., min_length=20)


@app.get("/api/health")
async def health():
    collection = get_collection()
    ollama = await check_ollama_status()
    return {
        "status": "ok",
        "vector_store": "chromadb",
        "chunk_count": collection.count(),
        "ollama": ollama,
    }


@app.get("/api/documents")
async def get_documents():
    return {"documents": list_indexed_documents()}


@app.post("/api/ingest/reindex")
async def reindex_corpus():
    total = ingest_default_corpus()
    mark_corpus_initialized()
    return {"status": "reindexed", "chunk_count": total}


@app.post("/api/ingest/text")
async def ingest_text(payload: TextIngestRequest):
    slug = re.sub(r"[^a-z0-9]+", "_", payload.title.lower()).strip("_")[:48] or "custom_doc"
    doc_id = f"custom_{slug}"
    chunks = upsert_document(
        doc_id=doc_id,
        title=payload.title.strip(),
        category=payload.category,
        source_file=f"{slug}.md",
        raw_text=payload.content.strip(),
    )
    return {"doc_id": doc_id, "chunks_indexed": chunks}


@app.post("/api/ingest/file")
async def ingest_file(
    file: UploadFile = File(...),
    category: Optional[str] = Form(default=None),
    title: Optional[str] = Form(default=None),
    model: Optional[str] = Form(default=None),
):
    filename = file.filename or "document.txt"
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    ocr_model = model.strip() if model and model.strip() else DEFAULT_CHAT_MODEL
    lower_name = filename.lower()
    try:
        if lower_name.endswith(".pdf"):
            text = await run_in_threadpool(extract_text_from_pdf, raw_bytes, ocr_model)
        elif lower_name.endswith((".png", ".jpg", ".jpeg", ".webp")):
            text = await run_in_threadpool(ocr_image_with_gemma, raw_bytes, ocr_model)
        elif lower_name.endswith((".md", ".txt", ".csv")):
            text = raw_bytes.decode("utf-8", errors="ignore")
        else:
            raise HTTPException(
                status_code=400,
                detail="Supported formats: .pdf, .png, .jpg, .jpeg, .webp, .md, .txt, .csv",
            )
    except HTTPException:
        raise
    except Exception as exc:
        detail = str(exc) or exc.__class__.__name__
        print(f"[ingest_file] extraction failed for {filename}: {detail}")
        raise HTTPException(status_code=422, detail=detail)

    if len(text.strip()) < 10:
        raise HTTPException(status_code=400, detail="Could not extract readable text from file.")

    resolved_title = title.strip() if title and title.strip() else extract_title(filename, text)
    resolved_category = category if category else infer_category(filename, text)
    slug = re.sub(r"[^a-z0-9]+", "_", filename.lower()).strip("_")[:48] or "uploaded"
    doc_id = f"upload_{slug}"

    try:
        chunks = await run_in_threadpool(
            upsert_document,
            doc_id,
            resolved_title,
            resolved_category,
            filename,
            text,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed while indexing into ChromaDB: {exc}",
        )
    return {
        "doc_id": doc_id,
        "title": resolved_title,
        "category": resolved_category,
        "chunks_indexed": chunks,
    }


@app.delete("/api/documents/{doc_id}")
async def delete_document(doc_id: str):
    removed = delete_document_by_id(doc_id)
    if removed == 0:
        raise HTTPException(status_code=404, detail="Document not found in ChromaDB.")
    return {"deleted_chunks": removed, "doc_id": doc_id}


@app.get("/api/search")
async def search_only(q: str, category: Optional[str] = None, top_k: int = 4):
    sources = retrieve_sources(q, category=category, top_k=top_k)
    return {"sources": sources}


@app.post("/api/chat")
async def chat_rag(request: ChatRequest):
    history_dicts = [{"role": m.role, "content": m.content} for m in request.history]
    generator = stream_rag_chat(
        question=request.question,
        history=history_dicts,
        category=request.category,
        model=request.model,
        top_k=request.top_k,
        temperature=request.temperature,
    )
    return StreamingResponse(generator, media_type="text/event-stream")
