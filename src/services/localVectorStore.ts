import {SEED_DOCUMENTS} from '../data/mcaKnowledgeBase';
import {
  CategoryFilter,
  DocCategory,
  DocumentChunk,
  KnowledgeDocument,
  RetrievedSource,
} from '../types/rag';

const CUSTOM_DOCS_STORAGE_KEY = 'mca_rag_custom_docs_v1';
const DELETED_SEED_DOCS_STORAGE_KEY = 'mca_rag_deleted_seeds_v1';

interface StoredCustomDoc {
  doc_id: string;
  title: string;
  category: DocCategory;
  source_file: string;
  updated_at: string;
  content: string;
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'for', 'from',
  'how', 'i', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'show', 'tell',
  'that', 'the', 'their', 'this', 'to', 'what', 'when', 'where', 'which', 'who',
  'will', 'with', 'you', 'your',
]);

export function chunkMarkdownText(
  text: string,
  maxChars = 750,
  overlapChars = 120,
): {section: string; content: string}[] {
  const lines = text.split(/\r?\n/);
  const sections: {section: string; content: string}[] = [];
  let currentSection = 'Overview';
  let buffer: string[] = [];

  for (const line of lines) {
    const match = line.trim().match(/^#{1,3}\s+(.+)$/);
    if (match) {
      if (buffer.length > 0) {
        const content = buffer.join('\n').trim();
        if (content) {
          sections.push({section: currentSection, content});
        }
        buffer = [];
      }
      currentSection = match[1].trim();
      buffer.push(line);
    } else {
      buffer.push(line);
    }
  }

  if (buffer.length > 0) {
    const content = buffer.join('\n').trim();
    if (content) {
      sections.push({section: currentSection, content});
    }
  }

  if (sections.length === 0 && text.trim()) {
    sections.push({section: 'Overview', content: text.trim()});
  }

  const chunks: {section: string; content: string}[] = [];
  for (const sec of sections) {
    const content = sec.content;
    if (content.length <= maxChars) {
      chunks.push({section: sec.section, content});
    } else {
      let start = 0;
      while (start < content.length) {
        let end = Math.min(start + maxChars, content.length);
        if (end < content.length) {
          const nl = content.lastIndexOf('\n', end);
          if (nl > start + maxChars / 2) {
            end = nl;
          }
        }
        const piece = content.slice(start, end).trim();
        if (piece) {
          chunks.push({section: sec.section, content: piece});
        }
        if (end >= content.length) break;
        start = Math.max(0, end - overlapChars);
      }
    }
  }

  return chunks;
}

function loadCustomDocs(): StoredCustomDoc[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DOCS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomDocs(docs: StoredCustomDoc[]): void {
  localStorage.setItem(CUSTOM_DOCS_STORAGE_KEY, JSON.stringify(docs));
}

function loadDeletedSeedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_SEED_DOCS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveDeletedSeedIds(ids: Set<string>): void {
  localStorage.setItem(DELETED_SEED_DOCS_STORAGE_KEY, JSON.stringify(Array.from(ids)));
}

export function getLocalKnowledgeDocuments(): KnowledgeDocument[] {
  const customDocs = loadCustomDocs();
  const deletedSeeds = loadDeletedSeedIds();
  const all = [
    ...SEED_DOCUMENTS.filter((d) => !deletedSeeds.has(d.doc_id)).map((d) => ({
      ...d,
      isCustom: false,
    })),
    ...customDocs.map((d) => ({...d, isCustom: true})),
  ];

  return all.map((doc) => {
    const rawChunks = chunkMarkdownText(doc.content);
    const chunks: DocumentChunk[] = rawChunks.map((c, idx) => ({
      id: `${doc.doc_id}::chunk_${idx}`,
      section: c.section,
      chunk_index: idx,
      content: c.content,
    }));

    return {
      doc_id: doc.doc_id,
      title: doc.title,
      category: doc.category,
      source_file: doc.source_file,
      updated_at: doc.updated_at,
      chunk_count: chunks.length,
      preview: doc.content.slice(0, 240),
      isCustom: doc.isCustom,
      chunks,
    };
  });
}

export function addLocalCustomDocument(
  title: string,
  category: DocCategory,
  content: string,
  sourceFile?: string,
): KnowledgeDocument {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48) || `doc_${Date.now()}`;
  const docId = `custom_${slug}`;
  const existing = loadCustomDocs().filter((d) => d.doc_id !== docId);
  const newDoc: StoredCustomDoc = {
    doc_id: docId,
    title: title.trim(),
    category,
    source_file: sourceFile || `${slug}.md`,
    updated_at: new Date().toISOString(),
    content: content.trim(),
  };
  saveCustomDocs([newDoc, ...existing]);
  const found = getLocalKnowledgeDocuments().find((d) => d.doc_id === docId);
  if (!found) {
    throw new Error('Failed to store custom document locally.');
  }
  return found;
}

export function deleteLocalCustomDocument(docId: string): boolean {
  const existing = loadCustomDocs();
  const next = existing.filter((d) => d.doc_id !== docId);
  if (next.length !== existing.length) {
    saveCustomDocs(next);
    return true;
  }

  const isSeed = SEED_DOCUMENTS.some((d) => d.doc_id === docId);
  if (isSeed) {
    const deleted = loadDeletedSeedIds();
    deleted.add(docId);
    saveDeletedSeedIds(deleted);
    return true;
  }

  return false;
}

export function restoreLocalSeedDocuments(): void {
  localStorage.removeItem(DELETED_SEED_DOCS_STORAGE_KEY);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

export function retrieveLocalSources(
  query: string,
  category: CategoryFilter = 'All',
  topK = 4,
): RetrievedSource[] {
  const docs = getLocalKnowledgeDocuments().filter((d) =>
    category === 'All' ? true : d.category === category,
  );

  const flatChunks: {
    doc: KnowledgeDocument;
    chunk: DocumentChunk;
    tokens: string[];
    sectionTokens: string[];
  }[] = [];

  for (const doc of docs) {
    for (const chunk of doc.chunks) {
      flatChunks.push({
        doc,
        chunk,
        tokens: tokenize(`${doc.title} ${doc.category} ${chunk.section} ${chunk.content}`),
        sectionTokens: tokenize(`${doc.title} ${doc.category} ${chunk.section}`),
      });
    }
  }

  if (flatChunks.length === 0) return [];

  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return flatChunks.slice(0, topK).map((entry, idx) => ({
      index: idx + 1,
      doc_id: entry.doc.doc_id,
      title: entry.doc.title,
      category: entry.doc.category,
      section: entry.chunk.section,
      source_file: entry.doc.source_file,
      score: 0.5,
      excerpt: entry.chunk.content,
    }));
  }

  const N = flatChunks.length;
  const avgDocLen =
    flatChunks.reduce((acc, item) => acc + item.tokens.length, 0) / Math.max(1, N);

  const docFreq = new Map<string, number>();
  for (const qTerm of new Set(queryTokens)) {
    let df = 0;
    for (const item of flatChunks) {
      if (item.tokens.includes(qTerm)) df += 1;
    }
    docFreq.set(qTerm, df);
  }

  const k1 = 1.4;
  const b = 0.7;

  const scored = flatChunks.map((item) => {
    const tfMap = new Map<string, number>();
    for (const tok of item.tokens) {
      tfMap.set(tok, (tfMap.get(tok) || 0) + 1);
    }

    let bm25 = 0;
    let exactMatches = 0;
    for (const qTerm of queryTokens) {
      const tf = tfMap.get(qTerm) || 0;
      if (tf > 0) exactMatches += 1;
      const df = docFreq.get(qTerm) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + b * (item.tokens.length / Math.max(1, avgDocLen)));
      bm25 += idf * ((tf * (k1 + 1)) / Math.max(0.001, denom));
      if (item.sectionTokens.includes(qTerm)) {
        bm25 += 0.85;
      }
    }

    const lowerQuery = query.toLowerCase();
    const lowerContent = item.chunk.content.toLowerCase();
    if (lowerQuery.length > 5 && lowerContent.includes(lowerQuery)) {
      bm25 += 2.5;
    }

    return {
      item,
      rawScore: bm25,
      coverage: exactMatches / queryTokens.length,
    };
  });

  scored.sort((a, bScore) => bScore.rawScore - a.rawScore);
  const maxRaw = Math.max(1, scored[0]?.rawScore || 1);

  return scored
    .filter((entry) => entry.rawScore > 0)
    .slice(0, topK)
    .map((entry, idx) => ({
      index: idx + 1,
      doc_id: entry.item.doc.doc_id,
      title: entry.item.doc.title,
      category: entry.item.doc.category,
      section: entry.item.chunk.section,
      source_file: entry.item.doc.source_file,
      score: Number(
        Math.min(0.99, Math.max(0.28, (entry.rawScore / maxRaw) * 0.65 + entry.coverage * 0.34)).toFixed(4),
      ),
      excerpt: entry.item.chunk.content,
    }));
}
