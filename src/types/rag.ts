export type DocCategory =
  | 'Syllabus'
  | 'Timetable'
  | 'Notices'
  | 'Attendance'
  | 'Placements';

export type CategoryFilter = 'All' | DocCategory;

export type RagEngineMode = 'fastapi-chromadb' | 'direct-ollama' | 'retrieval-only';

export interface RetrievedSource {
  index: number;
  doc_id: string;
  title: string;
  category: DocCategory | string;
  section: string;
  source_file: string;
  score: number;
  excerpt: string;
}

export interface DocumentChunk {
  id: string;
  section: string;
  chunk_index: number;
  content: string;
}

export interface KnowledgeDocument {
  doc_id: string;
  title: string;
  category: DocCategory | string;
  source_file: string;
  updated_at: string;
  chunk_count: number;
  preview: string;
  isCustom?: boolean;
  chunks: DocumentChunk[];
}

export interface GenerationStats {
  model: string;
  tokens_per_sec?: number | null;
  eval_count?: number;
  elapsed_ms?: number;
  engine: RagEngineMode;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  sources?: RetrievedSource[];
  retrievalOnly?: boolean;
  error?: string;
  stats?: GenerationStats;
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  category: CategoryFilter;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface BackendStatus {
  fastapiReachable: boolean;
  chromaChunkCount: number;
  ollamaReachable: boolean;
  ollamaVersion?: string;
  availableModels: string[];
  activeEngine: RagEngineMode;
  fastapiError?: string;
  ollamaError?: string;
}

export interface RagSettings {
  fastapiUrl: string;
  ollamaUrl: string;
  model: string;
  topK: number;
  temperature: number;
}
