# UniGuide — College Knowledge Assistant

**UniGuide** is an offline-first Retrieval-Augmented Generation (RAG) assistant designed for colleges and academic departments. It helps students and faculty query institutional documents (syllabi, timetables, notices, attendance policies, and placement guidelines), receive automatic 2-day deadline reminders, and manage knowledge base documents with role-based access control.

---

## Features

- **Offline-First RAG Pipeline:** Streams grounded answers with inline source citations (`[Source 1]`, `[Source 2]`) powered by **Ollama (Gemma 4)** and **ChromaDB**.
- **Automatic Graceful Fallbacks:**
  1. **Full Stack Mode:** React frontend → FastAPI → ChromaDB → Ollama (`gemma4` + `nomic-embed-text`).
  2. **Direct Ollama Mode:** Browser local vector/BM25 retrieval (`src/services/localVectorStore.ts`) → direct local Ollama streaming via Vite proxy (`/local-ollama`).
  3. **Retrieval-Only Mode:** Returns matched source excerpts locally even if Ollama and FastAPI are stopped.
- **PDF, Image OCR & Text Ingestion:** Parses digital PDFs (`PyMuPDF`/`pypdf` on backend, `pdfjs-dist` in browser) while preserving reading order and bullet lists, and uses Gemma Vision OCR for scanned PDFs and images (`.png`, `.jpg`, `.jpeg`, `.webp`).
- **2-Day Deadline Reminders:** Automatically extracts upcoming dates from notices and uploaded documents, combines them with personal custom deadlines, and surfaces urgent reminders (due within 2 days) in a header badge, popover desk, and dismissible alert banner.
- **Role-Based Authentication (Supabase):**
  - Email & Password sign-in / sign-up (with optional Google OAuth when enabled in Supabase).
  - **Student** role (with semester selector) and **Faculty** role (unlocks uploading, pasting, re-indexing, and deleting knowledge base documents).
  - Per-user chat history isolation in `localStorage`.
- **Category Filtering & Theme Support:** Filter queries across `Syllabus`, `Timetable`, `Notices`, `Attendance`, and `Placements`, with light and dark modes.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, `pdfjs-dist`
- **Authentication:** Supabase Auth (`@supabase/supabase-js`)
- **Backend API:** FastAPI, Uvicorn, Pydantic
- **Vector Store & Embeddings:** ChromaDB, Ollama (`nomic-embed-text`)
- **LLM & Vision OCR:** Ollama (`gemma4`)
- **Document Parsing:** PyMuPDF (`pymupdf`), `pypdf`, `pdfjs-dist`

---

## Project Structure

```text
.
├── backend/
│   ├── data/                     # Built-in sample department markdown corpus
│   │   ├── 01_mca_syllabus.md
│   │   ├── 02_mca_timetable.md
│   │   ├── 03_department_notices.md
│   │   ├── 04_attendance_policy.md
│   │   └── 05_placement_guidelines.md
│   ├── ingest.py                 # Standalone corpus ingestion script
│   ├── main.py                   # FastAPI app & SSE streaming endpoints
│   ├── rag_engine.py             # ChromaDB retrieval, PDF/OCR extraction, Ollama streaming
│   └── requirements.txt          # Python dependencies
├── src/
│   ├── components/
│   │   ├── AuthScreen.tsx        # Supabase Sign In / Sign Up screen
│   │   ├── DeadlinesPopover.tsx  # Upcoming & 2-day urgent deadlines desk
│   │   ├── KnowledgeBaseView.tsx # Document browser, upload, OCR & re-index manager
│   │   ├── MarkdownRenderer.tsx  # Formatted assistant & source markdown renderer
│   │   ├── MessageItem.tsx       # Chat message bubble & expandable citations
│   │   └── Sidebar.tsx           # Chat history, theme toggle, account footer
│   ├── data/                     # Client-side default knowledge corpus mirror
│   ├── lib/
│   │   └── supabase.ts           # Supabase client & user profile extraction
│   ├── services/
│   │   ├── deadlineService.ts    # Deadline extraction, filtering & 2-day alerts
│   │   ├── localVectorStore.ts   # Browser-side fallback chunking & retrieval
│   │   └── ragClient.ts          # Engine probing, PDF parsing, RAG streaming client
│   ├── types/                    # Shared TypeScript interfaces
│   ├── App.tsx                   # Main workspace, auth gate, chat & banner state
│   └── main.tsx                  # React entry point
├── .env.example                  # Environment variable template
├── package.json
└── vite.config.ts                # Vite configuration & /local-ollama dev proxy
```

---

## Getting Started

### Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.10+ (for the FastAPI + ChromaDB backend)
- **Ollama** installed locally (for Gemma 4 generation & embeddings)
- A **Supabase** project (for user authentication)

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd UniGuide
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the project root and add your Supabase project URL and publishable (`anon`) key:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-key
```

> **Note:** Email & Password authentication works out of the box once these two variables are set. If you also want **Continue with Google**, enable the Google provider in **Supabase → Authentication → Sign In / Providers** and configure your Google Cloud OAuth Client ID and redirect URI (`https://<your-project-id>.supabase.co/auth/v1/callback`).

### 3. Pull & Start Local Ollama Models

```bash
ollama pull gemma4
ollama pull nomic-embed-text
OLLAMA_ORIGINS="*" ollama serve
```

### 4. Start the Python RAG Backend (Recommended)

```bash
cd backend
python -m venv .venv

# macOS / Linux:
source .venv/bin/activate
# Windows (PowerShell):
# .venv\Scripts\Activate.ps1

pip install -r requirements.txt
python ingest.py   # Optional: pre-index backend/data/*.md into ./chroma_db
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

The FastAPI backend runs at `http://localhost:8000` and automatically indexes `backend/data/*.md` into ChromaDB on startup if empty. You can replace the sample files in `backend/data/` or upload new PDFs, images, and Markdown files directly from the **Knowledge Base** view as a Faculty user.

### 5. Install Frontend Dependencies & Run Vite

In a new terminal at the project root:

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`** in your browser.

---

## Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Checks ChromaDB chunk count and Ollama reachability |
| `GET` | `/api/documents` | Lists all indexed knowledge base documents |
| `POST` | `/api/chat` | Streams grounded RAG answers via Server-Sent Events (SSE) |
| `GET` | `/api/search` | Vector similarity search without LLM generation |
| `POST` | `/api/ingest/text` | Indexes pasted Markdown/text notices into ChromaDB |
| `POST` | `/api/ingest/file` | Uploads and indexes `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.md`, `.txt`, `.csv` |
| `POST` | `/api/ingest/reindex` | Re-indexes all default files in `backend/data/` |
| `DELETE` | `/api/documents/{doc_id}` | Removes a document and its chunks from ChromaDB |

---

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite development server on port `3000` |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
