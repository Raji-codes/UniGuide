# UniGuide — Offline-First RAG College Knowledge Assistant

**UniGuide** is a privacy-first Retrieval-Augmented Generation (RAG) workspace built for academic departments. It lets students and faculty upload circulars, handbooks, timetables, and notices directly to a local **ChromaDB** vector store, ask questions with streaming grounded answers and inline citations powered by **Ollama (`gemma4`)**, and receive **automatic daily 2-day deadline email reminders** via **Supabase Postgres**, **`pg_cron`**, and a **pure-Deno Gmail SMTPS Edge Function**.

![React](https://img.shields.io/badge/React-19-1E3A8A?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11+-009688?logo=fastapi&logoColor=white)
![ChromaDB](https://img.shields.io/badge/Vector%20DB-ChromaDB-FF6F00)
![Ollama](https://img.shields.io/badge/Local%20LLM-Ollama%20Gemma%204-0F172A)
![Supabase](https://img.shields.io/badge/Auth%20%26%20Alerts-Supabase-3ECF8E?logo=supabase&logoColor=white)

---

## Demo & Screenshots

> 🎥 **[Watch 90-Second Demo Video](YOUR_DEMO_VIDEO_LINK_HERE)** *(Replace with Loom / YouTube / Drive link)*

| Grounded RAG Chat & Citations | Knowledge Base & PDF Ingestion | Automatic 2-Day Email Alerts |
| :---: | :---: | :---: |
| ![Chat Demo](docs/screenshots/chat-citations.png) | ![Upload Demo](docs/screenshots/knowledge-base.png) | ![Email Alert Demo](docs/screenshots/email-alert.png) |

---

## System Architecture

UniGuide intentionally separates **local document privacy** from **lightweight cloud scheduling**: institutional PDFs and embeddings never leave your machine, while Supabase securely manages authentication and automated daily deadline emails.

```mermaid
flowchart LR
    subgraph Local["Local Machine (Offline-First AI & Documents)"]
        UI["React 19 + Vite + Tailwind CSS\n(:3000)"]
        API["FastAPI + Uvicorn\n(:8000)"]
        PDF["Hybrid Extractor\nPyMuPDF + pypdf + Gemma 4 OCR"]
        OL["Ollama Local Runtime\n(:11434 · gemma4 + nomic-embed-text)"]
        DB[("ChromaDB on Disk\nbackend/chroma_db")]

        UI -->|"SSE /chat & /ingest/file"| API
        UI -.->|"Fallback: Direct Ollama / LocalStorage"| OL
        API --> PDF
        PDF -->|"Scanned pages (140 DPI)"| OL
        API -->|"Embeddings + Streaming"| OL
        API <-->|"Vector Upsert & Retrieval"| DB
    end

    subgraph Cloud["Supabase Cloud (Auth & Daily Alerts)"]
        AUTH["Supabase Auth\n(Email/Password + Google OAuth)"]
        PG[("Postgres: deadline_reminders\n(RLS: auth.uid() = user_id)")]
        CRON["pg_cron Daily Job\n(08:00 AM IST)"]
        EF["Edge Function\n(Pure-Deno TLS SMTP)"]
        MAIL["Student / Faculty Gmail Inbox"]

        UI -->|"JWT Session"| AUTH
        UI -->|"Sync 2-Day Deadlines"| PG
        CRON -->|"Bearer CRON_SECRET"| EF
        PG -->|"Query due <= 2 days\n& last_emailed_on != today"| EF
        EF -->|"smtp.gmail.com:465"| MAIL
    end
```

---

## Key Engineering Highlights

- **Hybrid Digital + Scanned PDF Pipeline:** Extracts selectable text rapidly via `pypdf` and `PyMuPDF` (`get_text`), automatically detects genuinely scanned/image-only PDF pages (`get_images`), renders them at `140 DPI`, and runs local **Gemma 4 Vision OCR** on a non-blocking FastAPI threadpool.
- **3-Tier Graceful Fallback Engine:**
  1. **Full-Stack Mode:** React → FastAPI → ChromaDB (`nomic-embed-text`) → Ollama (`gemma4`).
  2. **Direct Ollama Mode:** Browser `pdfjs-dist` + local BM25/chunk retrieval → direct local Ollama streaming via Vite proxy.
  3. **Retrieval-Only Mode:** Returns ranked source excerpts locally even when both FastAPI and Ollama are stopped.
- **Automatic Daily Email Alerts with Deduplication:** Extracts upcoming academic deadlines from uploaded documents and custom reminders, syncs them to Supabase Postgres protected by Row-Level Security (RLS), and dispatches one grouped HTML digest per user via a pure-Deno `Deno.connectTls` Gmail SMTPS Edge Function—deduplicated per deadline per day via `last_emailed_on`.
- **Self-Healing Vector Store Initialization:** Handles `.seeded` state tracking so deleted default handbooks aren't resurrected on restart, and detects embedding dimension mismatches (`384` fallback vs. `768` `nomic-embed-text`) cleanly.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, `pdfjs-dist`
- **Backend API:** FastAPI, Uvicorn, Pydantic, `httpx`, `run_in_threadpool`
- **AI & Vector Store:** Ollama (`gemma4`, `nomic-embed-text`), ChromaDB (`PersistentClient`), `pymupdf`, `pypdf`
- **Auth, Database & Scheduling:** Supabase Auth (Email/Password + Google OAuth), Supabase Postgres with RLS, `pg_cron` + `pg_net`, Supabase Edge Functions (Deno)

---

## Project Structure

```text
.
├── backend/
│   ├── data/                     # Built-in sample department corpus (.md)
│   ├── ingest.py                 # Standalone corpus ingestion CLI
│   ├── main.py                   # FastAPI endpoints & SSE streaming
│   ├── rag_engine.py             # ChromaDB retrieval, hybrid PDF/OCR, Ollama streaming
│   └── requirements.txt          # Python dependencies
├── supabase/
│   ├── schema.sql                # deadline_reminders table, RLS policies, grants & pg_cron
│   └── functions/
│       └── send-deadline-reminders/
│           └── index.ts          # Pure-Deno Gmail SMTPS Edge Function
├── src/
│   ├── components/
│   │   ├── AuthScreen.tsx        # Email/Password + Google OAuth sign-in screen
│   │   ├── DeadlinesPopover.tsx  # 2-day urgent alerts, custom deadlines & email toggle
│   │   ├── KnowledgeBaseView.tsx # Upload PDFs/images, post notices & manage documents
│   │   ├── MarkdownRenderer.tsx  # Formatted responses & source rendering
│   │   ├── MessageItem.tsx       # Streaming message bubbles & inline citations
│   │   └── Sidebar.tsx           # Per-user chat history & role badge
│   ├── data/                     # Client-side default knowledge corpus mirror
│   ├── lib/supabase.ts           # Supabase client & user profile helpers
│   ├── services/
│   │   ├── deadlineEmailSync.ts  # Supabase deadline sync & auto-alert trigger
│   │   ├── deadlineService.ts    # Date extraction & urgency classification
│   │   ├── localVectorStore.ts   # Browser fallback chunking & retrieval
│   │   └── ragClient.ts          # Engine probing, browser PDF parsing & SSE client
│   ├── App.tsx                   # Main workspace, auth gate & theme state
│   └── main.tsx                  # Entry point
├── .env.example                  # Frontend environment variable template
├── package.json
└── vite.config.ts                # Vite configuration & /local-ollama dev proxy
```

---

## Getting Started

### Prerequisites

- **Node.js** 20+ and **npm**
- **Python** 3.10+
- **Ollama** installed locally
- A **Supabase** project (for Auth, `deadline_reminders`, and Edge Functions)

### 1. Clone & Configure Environment

```bash
git clone https://github.com/<your-username>/UniGuide.git
cd UniGuide
```

Copy `.env.example` to `.env` and add your Supabase project details:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-key
```

### 2. Pull Local Models in Ollama

```bash
ollama pull gemma4
ollama pull nomic-embed-text
OLLAMA_ORIGINS="*" ollama serve
```

### 3. Start the FastAPI + ChromaDB Backend

```bash
cd backend
python -m venv .venv

# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 4. Start the React Frontend

In a new terminal at the project root:

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`**.

### 5. Enable Daily Email Alerts (Supabase)

1. Run `supabase/schema.sql` in **Supabase Dashboard → SQL Editor** (creates `deadline_reminders`, RLS policies, and grants).
2. Deploy the Edge Function (`send-deadline-reminders`) with **Enforce JWT Verification** turned **OFF** (the function verifies either `CRON_SECRET` or the user's Supabase JWT).
3. Add Edge Function Secrets in Supabase:
   - `GMAIL_USER` — sender Gmail address
   - `GMAIL_APP_PASSWORD` — 16-character Google App Password (with 2-Step Verification enabled)
   - `CRON_SECRET` — shared secret used by `pg_cron`
4. Uncomment and run the `pg_cron` block at the bottom of `supabase/schema.sql` with your `CRON_SECRET`.

---

## Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Checks ChromaDB chunk count and Ollama reachability |
| `GET` | `/api/documents` | Lists all indexed documents and chunks in ChromaDB |
| `POST` | `/api/chat` | Streams grounded RAG answers via Server-Sent Events (SSE) |
| `GET` | `/api/search` | Vector similarity search without LLM generation |
| `POST` | `/api/ingest/text` | Indexes pasted Markdown/text notices into ChromaDB |
| `POST` | `/api/ingest/file` | Extracts & indexes `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.md`, `.txt`, `.csv` |
| `POST` | `/api/ingest/reindex` | Restores and re-indexes default handbooks from `backend/data/` |
| `DELETE` | `/api/documents/{doc_id}` | Removes a document and its chunks from ChromaDB |

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Runs the Vite dev server on port `3000` |
| `npm run build` | Builds the production bundle to `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
