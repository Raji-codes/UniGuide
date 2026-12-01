import base64
import io
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, List, Optional

import chromadb
from chromadb.utils import embedding_functions
import httpx
from pypdf import PdfReader

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
DEFAULT_CHAT_MODEL = os.getenv("OLLAMA_CHAT_MODEL", "gemma4")
DEFAULT_EMBED_MODEL = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")
CHROMA_DB_DIR = os.getenv("CHROMA_DB_DIR", str(Path(__file__).parent / "chroma_db"))
COLLECTION_NAME = "mca_knowledge_base"

VALID_CATEGORIES = {"Syllabus", "Timetable", "Notices", "Attendance", "Placements"}


class OllamaAwareEmbeddingFunction(chromadb.EmbeddingFunction):
    """Uses local Ollama embeddings when available, with deterministic local fallback."""

    def __init__(self, base_url: str = OLLAMA_BASE_URL, model: str = DEFAULT_EMBED_MODEL):
        self.base_url = base_url
        self.model = model
        self._fallback = embedding_functions.DefaultEmbeddingFunction()

    def __call__(self, input: chromadb.Documents) -> chromadb.Embeddings:
        try:
            embeddings: List[List[float]] = []
            with httpx.Client(timeout=20.0) as client:
                for text in input:
                    resp = client.post(
                        f"{self.base_url}/api/embeddings",
                        json={"model": self.model, "prompt": text},
                    )
                    if resp.status_code != 200:
                        raise RuntimeError(f"Ollama embeddings returned {resp.status_code}")
                    data = resp.json()
                    vec = data.get("embedding")
                    if not vec:
                        raise RuntimeError("Empty embedding vector from Ollama")
                    embeddings.append(vec)
            return embeddings
        except Exception:
            return self._fallback(input)


_client = chromadb.PersistentClient(path=CHROMA_DB_DIR)
_embed_fn = OllamaAwareEmbeddingFunction()


def get_collection() -> chromadb.Collection:
    return _client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=_embed_fn,
        metadata={"hnsw:space": "cosine"},
    )


def infer_category(filename: str, text: str) -> str:
    lower = f"{filename} {text[:300]}".lower()
    if "syllabus" in lower or "credit" in lower or "semester" in lower and "mca101" in lower:
        return "Syllabus"
    if "timetable" in lower or "schedule" in lower or "lecture hall" in lower:
        return "Timetable"
    if "notice" in lower or "circular" in lower or "hackathon" in lower:
        return "Notices"
    if "attendance" in lower or "condonation" in lower or "detention" in lower:
        return "Attendance"
    if "placement" in lower or "cgpa" in lower or "internship" in lower or "t&p" in lower:
        return "Placements"
    return "Notices"


def extract_title(filename: str, text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    stem = Path(filename).stem.replace("_", " ").replace("-", " ").strip()
    return stem.title() or "College Document"


def chunk_markdown_text(text: str, max_chars: int = 750, overlap_chars: int = 120) -> List[Dict[str, str]]:
    """Splits markdown/text by section headings while preserving context."""
    lines = text.splitlines()
    sections: List[Dict[str, str]] = []
    current_section = "Overview"
    buffer: List[str] = []

    for line in lines:
        heading_match = re.match(r"^(#{1,3})\s+(.+)$", line.strip())
        if heading_match:
            if buffer:
                content = "\n".join(buffer).strip()
                if content:
                    sections.append({"section": current_section, "content": content})
                buffer = []
            current_section = heading_match.group(2).strip()
            buffer.append(line)
        else:
            buffer.append(line)

    if buffer:
        content = "\n".join(buffer).strip()
        if content:
            sections.append({"section": current_section, "content": content})

    if not sections:
        sections = [{"section": "Overview", "content": text.strip()}]

    chunks: List[Dict[str, str]] = []
    for sec in sections:
        content = sec["content"]
        if len(content) <= max_chars:
            chunks.append({"section": sec["section"], "content": content})
        else:
            start = 0
            while start < len(content):
                end = min(start + max_chars, len(content))
                if end < len(content):
                    newline_pos = content.rfind("\n", start + max_chars // 2, end)
                    if newline_pos != -1:
                        end = newline_pos
                piece = content[start:end].strip()
                if piece:
                    chunks.append({"section": sec["section"], "content": piece})
                if end >= len(content):
                    break
                start = max(0, end - overlap_chars)

    return chunks


def ocr_image_with_gemma(image_bytes: bytes, model: str = DEFAULT_CHAT_MODEL) -> str:
    """Uses local Ollama Gemma multimodal vision to transcribe text from an image."""
    b64 = base64.b64encode(image_bytes).decode("utf-8")
    payload = {
        "model": model or DEFAULT_CHAT_MODEL,
        "stream": False,
        "options": {"temperature": 0.0, "num_ctx": 8192},
        "messages": [
            {
                "role": "user",
                "content": (
                    "Transcribe all visible text from this college document or notice image verbatim into clean Markdown. "
                    "Preserve headings, bullet points, dates, course codes, room numbers, and tables accurately. "
                    "Output only the transcribed document text with no extra commentary."
                ),
                "images": [b64],
            }
        ],
    }
    try:
        with httpx.Client(timeout=120.0) as client:
            resp = client.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Ollama OCR returned {resp.status_code}: {resp.text}")
            data = resp.json()
            return ((data.get("message") or {}).get("content") or "").strip()
    except httpx.ConnectError as exc:
        raise RuntimeError(
            f"Cannot connect to Ollama at {OLLAMA_BASE_URL} for OCR. Make sure Ollama is running."
        ) from exc


def extract_text_from_pdf(file_bytes: bytes, model: str = DEFAULT_CHAT_MODEL) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    fitz_doc = None
    pages: List[str] = []

    try:
        for idx, page in enumerate(reader.pages, start=1):
            raw_extracted = (page.extract_text() or "").strip()
            extracted = re.sub(r"(?m)^\s*[•●▪◦‣]\s*", "- ", raw_extracted)
            if len(extracted) >= 30:
                pages.append(f"## Page {idx}\n{extracted}")
                continue

            # Page appears to be scanned / image-only: render via PyMuPDF and OCR with Gemma Vision
            if fitz_doc is None:
                try:
                    import fitz  # PyMuPDF
                except ImportError as exc:
                    if extracted:
                        pages.append(f"## Page {idx}\n{extracted}")
                        continue
                    raise RuntimeError(
                        "Scanned PDF detected, but pymupdf is not installed. Run: pip install -r requirements.txt"
                    ) from exc
                fitz_doc = fitz.open(stream=file_bytes, filetype="pdf")

            pix = fitz_doc[idx - 1].get_pixmap(dpi=200)
            png_bytes = pix.tobytes("png")
            ocr_text = ocr_image_with_gemma(png_bytes, model=model)
            if ocr_text:
                pages.append(f"## Page {idx} (OCR)\n{ocr_text}")
            elif extracted:
                pages.append(f"## Page {idx}\n{extracted}")
    finally:
        if fitz_doc is not None:
            fitz_doc.close()

    return "\n\n".join(pages)


def upsert_document(
    doc_id: str,
    title: str,
    category: str,
    source_file: str,
    raw_text: str,
) -> int:
    collection = get_collection()
    clean_category = category if category in VALID_CATEGORIES else infer_category(source_file, raw_text)

    # Remove old chunks for this doc_id before re-indexing
    existing = collection.get(where={"doc_id": doc_id})
    if existing and existing.get("ids"):
        collection.delete(ids=existing["ids"])

    chunks = chunk_markdown_text(raw_text)
    if not chunks:
        return 0

    now_iso = datetime.now(timezone.utc).isoformat()
    ids = [f"{doc_id}::chunk_{i}" for i in range(len(chunks))]
    documents = [c["content"] for c in chunks]
    metadatas = [
        {
            "doc_id": doc_id,
            "title": title,
            "category": clean_category,
            "source_file": source_file,
            "section": c["section"],
            "chunk_index": i,
            "updated_at": now_iso,
        }
        for i, c in enumerate(chunks)
    ]

    collection.upsert(ids=ids, documents=documents, metadatas=metadatas)
    return len(chunks)


def list_indexed_documents() -> List[Dict[str, Any]]:
    collection = get_collection()
    rows = collection.get(include=["metadatas", "documents"])
    grouped: Dict[str, Dict[str, Any]] = {}

    ids = rows.get("ids") or []
    metadatas = rows.get("metadatas") or []
    documents = rows.get("documents") or []

    for chunk_id, meta, doc_text in zip(ids, metadatas, documents):
        if not meta:
            continue
        doc_id = str(meta.get("doc_id", chunk_id))
        if doc_id not in grouped:
            grouped[doc_id] = {
                "doc_id": doc_id,
                "title": meta.get("title", doc_id),
                "category": meta.get("category", "Notices"),
                "source_file": meta.get("source_file", ""),
                "updated_at": meta.get("updated_at", ""),
                "chunk_count": 0,
                "preview": doc_text[:240],
                "chunks": [],
            }
        grouped[doc_id]["chunk_count"] += 1
        grouped[doc_id]["chunks"].append(
            {
                "id": chunk_id,
                "section": meta.get("section", "Overview"),
                "chunk_index": meta.get("chunk_index", 0),
                "content": doc_text,
            }
        )

    result = list(grouped.values())
    for item in result:
        item["chunks"].sort(key=lambda c: int(c.get("chunk_index", 0)))
    result.sort(key=lambda d: (str(d["category"]), str(d["title"])))
    return result


def delete_document_by_id(doc_id: str) -> int:
    collection = get_collection()
    existing = collection.get(where={"doc_id": doc_id})
    ids = existing.get("ids") or []
    if ids:
        collection.delete(ids=ids)
    return len(ids)


def retrieve_sources(
    query: str,
    category: Optional[str] = None,
    top_k: int = 4,
) -> List[Dict[str, Any]]:
    collection = get_collection()
    total_chunks = collection.count()
    if total_chunks == 0:
        return []import base64
import io
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncGenerator, Dict, List, Optional

import chromadb
from chromadb.utils import embedding_functions
import httpx
from pypdf import PdfReader

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
DEFAULT_CHAT_MODEL = os.getenv("OLLAMA_CHAT_MODEL", "gemma4")
DEFAULT_EMBED_MODEL = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")
CHROMA_DB_DIR = os.getenv("CHROMA_DB_DIR", str(Path(__file__).parent / "chroma_db"))
COLLECTION_NAME = "mca_knowledge_base"

VALID_CATEGORIES = {"Syllabus", "Timetable", "Notices", "Attendance", "Placements"}


class OllamaAwareEmbeddingFunction(chromadb.EmbeddingFunction):
    """Uses local Ollama embeddings when available, with deterministic local fallback."""

    def __init__(self, base_url: str = OLLAMA_BASE_URL, model: str = DEFAULT_EMBED_MODEL):
        self.base_url = base_url
        self.model = model
        self._fallback = embedding_functions.DefaultEmbeddingFunction()

    def __call__(self, input: chromadb.Documents) -> chromadb.Embeddings:
        try:
            embeddings: List[List[float]] = []
            with httpx.Client(timeout=20.0) as client:
                for text in input:
                    resp = client.post(
                        f"{self.base_url}/api/embeddings",
                        json={"model": self.model, "prompt": text},
                    )
                    if resp.status_code != 200:
                        raise RuntimeError(f"Ollama embeddings returned {resp.status_code}")
                    data = resp.json()
                    vec = data.get("embedding")
                    if not vec:
                        raise RuntimeError("Empty embedding vector from Ollama")
                    embeddings.append(vec)
            return embeddings
        except Exception:
            return self._fallback(input)


_client = chromadb.PersistentClient(path=CHROMA_DB_DIR)
_embed_fn = OllamaAwareEmbeddingFunction()


def get_collection() -> chromadb.Collection:
    return _client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=_embed_fn,
        metadata={"hnsw:space": "cosine"},
    )


def infer_category(filename: str, text: str) -> str:
    lower = f"{filename} {text[:300]}".lower()
    if "syllabus" in lower or "credit" in lower or "semester" in lower and "mca101" in lower:
        return "Syllabus"
    if "timetable" in lower or "schedule" in lower or "lecture hall" in lower:
        return "Timetable"
    if "notice" in lower or "circular" in lower or "hackathon" in lower:
        return "Notices"
    if "attendance" in lower or "condonation" in lower or "detention" in lower:
        return "Attendance"
    if "placement" in lower or "cgpa" in lower or "internship" in lower or "t&p" in lower:
        return "Placements"
    return "Notices"


def extract_title(filename: str, text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    stem = Path(filename).stem.replace("_", " ").replace("-", " ").strip()
    return stem.title() or "College Document"


def chunk_markdown_text(text: str, max_chars: int = 750, overlap_chars: int = 120) -> List[Dict[str, str]]:
    """Splits markdown/text by section headings while preserving context."""
    lines = text.splitlines()
    sections: List[Dict[str, str]] = []
    current_section = "Overview"
    buffer: List[str] = []

    for line in lines:
        heading_match = re.match(r"^(#{1,3})\s+(.+)$", line.strip())
        if heading_match:
            if buffer:
                content = "\n".join(buffer).strip()
                if content:
                    sections.append({"section": current_section, "content": content})
                buffer = []
            current_section = heading_match.group(2).strip()
            buffer.append(line)
        else:
            buffer.append(line)

    if buffer:
        content = "\n".join(buffer).strip()
        if content:
            sections.append({"section": current_section, "content": content})

    if not sections:
        sections = [{"section": "Overview", "content": text.strip()}]

    chunks: List[Dict[str, str]] = []
    for sec in sections:
        content = sec["content"]
        if len(content) <= max_chars:
            chunks.append({"section": sec["section"], "content": content})
        else:
            start = 0
            while start < len(content):
                end = min(start + max_chars, len(content))
                if end < len(content):
                    newline_pos = content.rfind("\n", start + max_chars // 2, end)
                    if newline_pos != -1:
                        end = newline_pos
                piece = content[start:end].strip()
                if piece:
                    chunks.append({"section": sec["section"], "content": piece})
                if end >= len(content):
                    break
                start = max(0, end - overlap_chars)

    return chunks


def ocr_image_with_gemma(image_bytes: bytes, model: str = DEFAULT_CHAT_MODEL) -> str:
    """Uses local Ollama Gemma multimodal vision to transcribe text from an image."""
    b64 = base64.b64encode(image_bytes).decode("utf-8")
    payload = {
        "model": model or DEFAULT_CHAT_MODEL,
        "stream": False,
        "options": {"temperature": 0.0, "num_ctx": 8192},
        "messages": [
            {
                "role": "user",
                "content": (
                    "Transcribe all visible text from this college document or notice image verbatim into clean Markdown. "
                    "Preserve headings, bullet points, dates, course codes, room numbers, and tables accurately. "
                    "Output only the transcribed document text with no extra commentary."
                ),
                "images": [b64],
            }
        ],
    }
    try:
        with httpx.Client(timeout=120.0) as client:
            resp = client.post(f"{OLLAMA_BASE_URL}/api/chat", json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Ollama OCR returned {resp.status_code}: {resp.text}")
            data = resp.json()
            return ((data.get("message") or {}).get("content") or "").strip()
    except httpx.ConnectError as exc:
        raise RuntimeError(
            f"Cannot connect to Ollama at {OLLAMA_BASE_URL} for OCR. Make sure Ollama is running."
        ) from exc


def extract_text_from_pdf(file_bytes: bytes, model: str = DEFAULT_CHAT_MODEL) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    fitz_doc = None
    pages: List[str] = []

    try:
        for idx, page in enumerate(reader.pages, start=1):
            raw_extracted = (page.extract_text() or "").strip()
            extracted = re.sub(r"(?m)^\s*[•●▪◦‣]\s*", "- ", raw_extracted)
            if len(extracted) >= 30:
                pages.append(f"## Page {idx}\n{extracted}")
                continue

            # Page appears to be scanned / image-only: render via PyMuPDF and OCR with Gemma Vision
            if fitz_doc is None:
                try:
                    import fitz  # PyMuPDF
                except ImportError as exc:
                    if extracted:
                        pages.append(f"## Page {idx}\n{extracted}")
                        continue
                    raise RuntimeError(
                        "Scanned PDF detected, but pymupdf is not installed. Run: pip install -r requirements.txt"
                    ) from exc
                fitz_doc = fitz.open(stream=file_bytes, filetype="pdf")

            pix = fitz_doc[idx - 1].get_pixmap(dpi=200)
            png_bytes = pix.tobytes("png")
            ocr_text = ocr_image_with_gemma(png_bytes, model=model)
            if ocr_text:
                pages.append(f"## Page {idx} (OCR)\n{ocr_text}")
            elif extracted:
                pages.append(f"## Page {idx}\n{extracted}")
    finally:
        if fitz_doc is not None:
            fitz_doc.close()

    return "\n\n".join(pages)


def upsert_document(
    doc_id: str,
    title: str,
    category: str,
    source_file: str,
    raw_text: str,
) -> int:
    collection = get_collection()
    clean_category = category if category in VALID_CATEGORIES else infer_category(source_file, raw_text)

    # Remove old chunks for this doc_id before re-indexing
    existing = collection.get(where={"doc_id": doc_id})
    if existing and existing.get("ids"):
        collection.delete(ids=existing["ids"])

    chunks = chunk_markdown_text(raw_text)
    if not chunks:
        return 0

    now_iso = datetime.now(timezone.utc).isoformat()
    ids = [f"{doc_id}::chunk_{i}" for i in range(len(chunks))]
    documents = [c["content"] for c in chunks]
    metadatas = [
        {
            "doc_id": doc_id,
            "title": title,
            "category": clean_category,
            "source_file": source_file,
            "section": c["section"],
            "chunk_index": i,
            "updated_at": now_iso,
        }
        for i, c in enumerate(chunks)
    ]

    collection.upsert(ids=ids, documents=documents, metadatas=metadatas)
    return len(chunks)


def list_indexed_documents() -> List[Dict[str, Any]]:
    collection = get_collection()
    rows = collection.get(include=["metadatas", "documents"])
    grouped: Dict[str, Dict[str, Any]] = {}

    ids = rows.get("ids") or []
    metadatas = rows.get("metadatas") or []
    documents = rows.get("documents") or []

    for chunk_id, meta, doc_text in zip(ids, metadatas, documents):
        if not meta:
            continue
        doc_id = str(meta.get("doc_id", chunk_id))
        if doc_id not in grouped:
            grouped[doc_id] = {
                "doc_id": doc_id,
                "title": meta.get("title", doc_id),
                "category": meta.get("category", "Notices"),
                "source_file": meta.get("source_file", ""),
                "updated_at": meta.get("updated_at", ""),
                "chunk_count": 0,
                "preview": doc_text[:240],
                "chunks": [],
            }
        grouped[doc_id]["chunk_count"] += 1
        grouped[doc_id]["chunks"].append(
            {
                "id": chunk_id,
                "section": meta.get("section", "Overview"),
                "chunk_index": meta.get("chunk_index", 0),
                "content": doc_text,
            }
        )

    result = list(grouped.values())
    for item in result:
        item["chunks"].sort(key=lambda c: int(c.get("chunk_index", 0)))
    result.sort(key=lambda d: (str(d["category"]), str(d["title"])))
    return result


def delete_document_by_id(doc_id: str) -> int:
    collection = get_collection()
    existing = collection.get(where={"doc_id": doc_id})
    ids = existing.get("ids") or []
    if ids:
        collection.delete(ids=ids)
    return len(ids)


def retrieve_sources(
    query: str,
    category: Optional[str] = None,
    top_k: int = 4,
) -> List[Dict[str, Any]]:
    collection = get_collection()
    total_chunks = collection.count()
    if total_chunks == 0:
        return []

    where_filter = {"category": category} if category and category in VALID_CATEGORIES else None
    n_results = min(max(1, top_k), total_chunks)

    res = collection.query(
        query_texts=[query],
        n_results=n_results,
        where=where_filter,
        include=["documents", "metadatas", "distances"],
    )

    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]

    sources: List[Dict[str, Any]] = []
    for idx, (content, meta, dist) in enumerate(zip(docs, metas, dists), start=1):
        similarity = max(0.0, min(1.0, 1.0 - float(dist)))
        sources.append(
            {
                "index": idx,
                "doc_id": meta.get("doc_id", ""),
                "title": meta.get("title", "College Document"),
                "category": meta.get("category", "Notices"),
                "section": meta.get("section", "Overview"),
                "source_file": meta.get("source_file", ""),
                "score": round(similarity, 4),
                "excerpt": content,
            }
        )
    return sources


async def check_ollama_status() -> Dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            tags_resp = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            ver_resp = await client.get(f"{OLLAMA_BASE_URL}/api/version")
            models = []
            if tags_resp.status_code == 200:
                models = [m.get("name", "") for m in tags_resp.json().get("models", [])]
            version = ver_resp.json().get("version", "") if ver_resp.status_code == 200 else ""
            return {"reachable": True, "version": version, "models": models, "base_url": OLLAMA_BASE_URL}
    except Exception as exc:
        return {"reachable": False, "error": str(exc), "models": [], "base_url": OLLAMA_BASE_URL}


async def stream_rag_chat(
    question: str,
    history: List[Dict[str, str]],
    category: Optional[str] = None,
    model: str = DEFAULT_CHAT_MODEL,
    top_k: int = 4,
    temperature: float = 0.2,
) -> AsyncGenerator[str, None]:
    sources = retrieve_sources(question, category=category, top_k=top_k)

    yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"

    if not sources:
        context_block = "No matching documents were found in the college knowledge base."
    else:
        formatted = []
        for s in sources:
            formatted.append(
                f"[Source {s['index']}] Title: {s['title']} | Category: {s['category']} | Section: {s['section']}\n"
                f"{s['excerpt']}"
            )
        context_block = "\n\n---\n\n".join(formatted)

    system_prompt = (
        "You are the offline MCA College Knowledge Assistant. Answer the student's question accurately, "
        "concisely, and strictly using ONLY the retrieved college documents below.\n"
        "Rules:\n"
        "1. Always cite supporting facts inline using [Source 1], [Source 2], etc.\n"
        "2. If the retrieved context does not contain the answer, clearly state what is missing rather than guessing.\n"
        "3. Format schedules, subject codes, credit counts, deadlines, and rules cleanly using Markdown.\n\n"
        f"RETRIEVED COLLEGE DOCUMENTS:\n{context_block}"
    )

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for msg in history[-6:]:
        role = msg.get("role")
        content = msg.get("content", "")
        if role in {"user", "assistant"} and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": question})

    payload = {
        "model": model or DEFAULT_CHAT_MODEL,
        "messages": messages,
        "stream": True,
        "options": {
            "temperature": temperature,
            "num_ctx": 8192,
        },
    }

    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            async with client.stream("POST", f"{OLLAMA_BASE_URL}/api/chat", json=payload) as resp:
                if resp.status_code != 200:
                    err_body = (await resp.aread()).decode("utf-8", errors="ignore")
                    yield f"data: {json.dumps({'type': 'error', 'message': f'Ollama error ({resp.status_code}): {err_body}'})}\n\n"
                    return

                async for line in resp.aiter_lines():
                    if not line.strip():
                        continue
                    chunk = json.loads(line)
                    msg = chunk.get("message") or {}
                    thinking = msg.get("thinking", "")
                    token = msg.get("content", "")
                    if thinking or token:
                        yield f"data: {json.dumps({'type': 'token', 'token': token, 'thinking': thinking})}\n\n"
                    if chunk.get("done"):
                        eval_count = chunk.get("eval_count", 0)
                        eval_duration_ns = chunk.get("eval_duration", 0)
                        tok_per_sec = (
                            round(eval_count / (eval_duration_ns / 1e9), 1)
                            if eval_count and eval_duration_ns
                            else None
                        )
                        elapsed_ms = round((time.perf_counter() - started) * 1000)
                        yield f"data: {json.dumps({'type': 'done', 'stats': {'eval_count': eval_count, 'tokens_per_sec': tok_per_sec, 'elapsed_ms': elapsed_ms, 'model': model}})}\n\n"
    except httpx.ConnectError:
        yield f"data: {json.dumps({'type': 'error', 'message': f'Cannot connect to Ollama at {OLLAMA_BASE_URL}. Start Ollama and pull {model}.'})}\n\n"
    except Exception as exc:
        yield f"data: {json.dumps({'type': 'error', 'message': str(exc)})}\n\n"


    where_filter = {"category": category} if category and category in VALID_CATEGORIES else None
    n_results = min(max(1, top_k), total_chunks)

    res = collection.query(
        query_texts=[query],
        n_results=n_results,
        where=where_filter,
        include=["documents", "metadatas", "distances"],
    )

    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]

    sources: List[Dict[str, Any]] = []
    for idx, (content, meta, dist) in enumerate(zip(docs, metas, dists), start=1):
        similarity = max(0.0, min(1.0, 1.0 - float(dist)))
        sources.append(
            {
                "index": idx,
                "doc_id": meta.get("doc_id", ""),
                "title": meta.get("title", "College Document"),
                "category": meta.get("category", "Notices"),
                "section": meta.get("section", "Overview"),
                "source_file": meta.get("source_file", ""),
                "score": round(similarity, 4),
                "excerpt": content,
            }
        )
    return sources


async def check_ollama_status() -> Dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            tags_resp = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            ver_resp = await client.get(f"{OLLAMA_BASE_URL}/api/version")
            models = []
            if tags_resp.status_code == 200:
                models = [m.get("name", "") for m in tags_resp.json().get("models", [])]
            version = ver_resp.json().get("version", "") if ver_resp.status_code == 200 else ""
            return {"reachable": True, "version": version, "models": models, "base_url": OLLAMA_BASE_URL}
    except Exception as exc:
        return {"reachable": False, "error": str(exc), "models": [], "base_url": OLLAMA_BASE_URL}


async def stream_rag_chat(
    question: str,
    history: List[Dict[str, str]],
    category: Optional[str] = None,
    model: str = DEFAULT_CHAT_MODEL,
    top_k: int = 4,
    temperature: float = 0.2,
) -> AsyncGenerator[str, None]:
    sources = retrieve_sources(question, category=category, top_k=top_k)

    yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"

    if not sources:
        context_block = "No matching documents were found in the college knowledge base."
    else:
        formatted = []
        for s in sources:
            formatted.append(
                f"[Source {s['index']}] Title: {s['title']} | Category: {s['category']} | Section: {s['section']}\n"
                f"{s['excerpt']}"
            )
        context_block = "\n\n---\n\n".join(formatted)

    system_prompt = (
        "You are the offline MCA College Knowledge Assistant. Answer the student's question accurately, "
        "concisely, and strictly using ONLY the retrieved college documents below.\n"
        "Rules:\n"
        "1. Always cite supporting facts inline using [Source 1], [Source 2], etc.\n"
        "2. If the retrieved context does not contain the answer, clearly state what is missing rather than guessing.\n"
        "3. Format schedules, subject codes, credit counts, deadlines, and rules cleanly using Markdown.\n\n"
        f"RETRIEVED COLLEGE DOCUMENTS:\n{context_block}"
    )

    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for msg in history[-6:]:
        role = msg.get("role")
        content = msg.get("content", "")
        if role in {"user", "assistant"} and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": question})

    payload = {
        "model": model or DEFAULT_CHAT_MODEL,
        "messages": messages,
        "stream": True,
        "options": {
            "temperature": temperature,
            "num_ctx": 8192,
        },
    }

    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            async with client.stream("POST", f"{OLLAMA_BASE_URL}/api/chat", json=payload) as resp:
                if resp.status_code != 200:
                    err_body = (await resp.aread()).decode("utf-8", errors="ignore")
                    yield f"data: {json.dumps({'type': 'error', 'message': f'Ollama error ({resp.status_code}): {err_body}'})}\n\n"
                    return

                async for line in resp.aiter_lines():
                    if not line.strip():
                        continue
                    chunk = json.loads(line)
                    msg = chunk.get("message") or {}
                    thinking = msg.get("thinking", "")
                    token = msg.get("content", "")
                    if thinking or token:
                        yield f"data: {json.dumps({'type': 'token', 'token': token, 'thinking': thinking})}\n\n"
                    if chunk.get("done"):
                        eval_count = chunk.get("eval_count", 0)
                        eval_duration_ns = chunk.get("eval_duration", 0)
                        tok_per_sec = (
                            round(eval_count / (eval_duration_ns / 1e9), 1)
                            if eval_count and eval_duration_ns
                            else None
                        )
                        elapsed_ms = round((time.perf_counter() - started) * 1000)
                        yield f"data: {json.dumps({'type': 'done', 'stats': {'eval_count': eval_count, 'tokens_per_sec': tok_per_sec, 'elapsed_ms': elapsed_ms, 'model': model}})}\n\n"
    except httpx.ConnectError:
        yield f"data: {json.dumps({'type': 'error', 'message': f'Cannot connect to Ollama at {OLLAMA_BASE_URL}. Start Ollama and pull {model}.'})}\n\n"
    except Exception as exc:
        yield f"data: {json.dumps({'type': 'error', 'message': str(exc)})}\n\n"
