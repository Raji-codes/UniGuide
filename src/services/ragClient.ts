import {
  BackendStatus,
  CategoryFilter,
  ChatMessage,
  DocCategory,
  GenerationStats,
  KnowledgeDocument,
  RagEngineMode,
  RagSettings,
  RetrievedSource,
} from '../types/rag';
import {
  addLocalCustomDocument,
  deleteLocalCustomDocument,
  getLocalKnowledgeDocuments,
  restoreLocalSeedDocuments,
  retrieveLocalSources,
} from './localVectorStore';

export function getDefaultOllamaUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return '/local-ollama';
    }
  }
  return 'http://localhost:11434';
}

export function getDefaultFastApiUrl(): string {
  return 'http://localhost:8000';
}

export function pickPreferredGemmaModel(models: string[], currentModel?: string): string {
  if (currentModel && models.includes(currentModel)) {
    return currentModel;
  }
  const priorities = [
    (m: string) => m === 'gemma4' || m === 'gemma4:latest',
    (m: string) => m.startsWith('gemma4'),
    (m: string) => m.startsWith('gemma3'),
    (m: string) => m.startsWith('gemma2'),
    (m: string) => m.startsWith('gemma'),
  ];
  for (const matcher of priorities) {
    const found = models.find((m) => matcher(m.toLowerCase()));
    if (found) return found;
  }
  return currentModel || 'gemma4';
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 2800): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {...options, signal: controller.signal});
  } finally {
    clearTimeout(id);
  }
}

export async function probeConnections(settings: RagSettings): Promise<BackendStatus> {
  const fastapiBase = settings.fastapiUrl.replace(/\/$/, '');
  const ollamaBase = settings.ollamaUrl.replace(/\/$/, '');

  let fastapiReachable = false;
  let chromaChunkCount = 0;
  let fastapiError: string | undefined;
  let ollamaFromBackend = false;
  let backendModels: string[] = [];
  let backendOllamaVersion: string | undefined;

  try {
    const res = await fetchWithTimeout(`${fastapiBase}/api/health`);
    if (res.ok) {
      const data = await res.json();
      fastapiReachable = true;
      chromaChunkCount = Number(data.chunk_count || 0);
      if (data.ollama?.reachable) {
        ollamaFromBackend = true;
        backendModels = Array.isArray(data.ollama.models) ? data.ollama.models : [];
        backendOllamaVersion = data.ollama.version || undefined;
      }
    } else {
      fastapiError = `HTTP ${res.status}`;
    }
  } catch (err) {
    fastapiError = err instanceof Error ? err.message : 'FastAPI unreachable';
  }

  let ollamaReachable = ollamaFromBackend;
  let availableModels = [...backendModels];
  let ollamaVersion = backendOllamaVersion;
  let ollamaError: string | undefined;

  if (!ollamaFromBackend) {
    const candidateUrls = [ollamaBase];
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      ollamaBase !== '/local-ollama'
    ) {
      candidateUrls.push('/local-ollama');
    }

    for (const candidate of candidateUrls) {
      try {
        const tagsRes = await fetchWithTimeout(`${candidate}/api/tags`);
        if (tagsRes.ok) {
          const tagsData = await tagsRes.json();
          ollamaReachable = true;
          ollamaError = undefined;
          availableModels = Array.isArray(tagsData.models)
            ? tagsData.models.map((m: {name?: string}) => m.name || '').filter(Boolean)
            : [];
          try {
            const verRes = await fetchWithTimeout(`${candidate}/api/version`, {}, 1500);
            if (verRes.ok) {
              const verData = await verRes.json();
              ollamaVersion = verData.version;
            }
          } catch {
            // Version endpoint optional
          }
          break;
        } else {
          ollamaError = `Ollama returned HTTP ${tagsRes.status}`;
        }
      } catch (err) {
        ollamaError = err instanceof Error ? err.message : 'Ollama unreachable';
      }
    }
  }

  let activeEngine: RagEngineMode = 'retrieval-only';
  if (fastapiReachable && ollamaReachable) {
    activeEngine = 'fastapi-chromadb';
  } else if (ollamaReachable) {
    activeEngine = 'direct-ollama';
  }

  return {
    fastapiReachable,
    chromaChunkCount,
    ollamaReachable,
    ollamaVersion,
    availableModels,
    activeEngine,
    fastapiError,
    ollamaError,
  };
}

export async function fetchKnowledgeDocuments(
  settings: RagSettings,
  fastapiReachable: boolean,
): Promise<KnowledgeDocument[]> {
  if (fastapiReachable) {
    try {
      const res = await fetchWithTimeout(`${settings.fastapiUrl.replace(/\/$/, '')}/api/documents`, {}, 4000);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.documents)) {
          return data.documents;
        }
      }
    } catch {
      // Fall back to local documents
    }
  }
  return getLocalKnowledgeDocuments();
}

export async function ingestTextDocument(
  settings: RagSettings,
  fastapiReachable: boolean,
  title: string,
  category: DocCategory,
  content: string,
): Promise<{ok: boolean; message: string}> {
  if (fastapiReachable) {
    const res = await fetch(`${settings.fastapiUrl.replace(/\/$/, '')}/api/ingest/text`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({title, category, content}),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `FastAPI ingest failed (${res.status})`);
    }
    const data = await res.json();
    return {
      ok: true,
      message: `Indexed ${data.chunks_indexed} chunks into ChromaDB.`,
    };
  }

  const created = addLocalCustomDocument(title, category, content);
  return {
    ok: true,
    message: `Indexed ${created.chunk_count} chunks into local knowledge store.`,
  };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

async function ocrBase64WithOllama(
  ollamaUrl: string,
  model: string,
  b64: string,
): Promise<string> {
  const res = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/chat`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      model: model || 'gemma4',
      stream: false,
      options: {temperature: 0.0, num_ctx: 8192},
      messages: [
        {
          role: 'user',
          content:
            'Transcribe all visible text from this college document or notice image verbatim into clean Markdown. Preserve headings, bullet points, dates, course codes, room numbers, and tables accurately. Output only the transcribed document text.',
          images: [b64],
        },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Ollama OCR failed (${res.status}).`);
  }
  const data = await res.json();
  return String(data.message?.content || '').trim();
}

async function ocrImageDirectWithOllama(
  ollamaUrl: string,
  model: string,
  file: File,
): Promise<string> {
  const b64 = await fileToBase64(file);
  return ocrBase64WithOllama(ollamaUrl, model, b64);
}

interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
  width?: number;
}

function formatPdfItemsPreservingLines(items: PdfTextItemLike[]): string {
  const positioned = items.filter(
    (item) =>
      typeof item.str === 'string' &&
      Array.isArray(item.transform) &&
      item.transform.length >= 6,
  );

  if (positioned.length > 0 && positioned.length >= items.length * 0.5) {
    const rows: {y: number; items: {str: string; x: number; width: number}[]}[] = [];

    for (const item of positioned) {
      const str = item.str || '';
      if (!str.trim()) continue;
      const x = item.transform![4];
      const y = item.transform![5];
      const width = typeof item.width === 'number' ? item.width : 0;

      let targetRow = rows.find((r) => Math.abs(r.y - y) <= 4);
      if (!targetRow) {
        targetRow = {y, items: []};
        rows.push(targetRow);
      }
      targetRow.items.push({str, x, width});
    }

    rows.sort((a, b) => b.y - a.y);

    const lines = rows
      .map((row) => {
        row.items.sort((a, b) => a.x - b.x);
        let line = '';
        let lastEndX: number | null = null;

        for (const token of row.items) {
          if (
            line &&
            !line.endsWith(' ') &&
            !token.str.startsWith(' ') &&
            lastEndX !== null &&
            token.x - lastEndX > 1.5
          ) {
            line += ' ';
          }
          line += token.str;
          lastEndX = token.x + token.width;
        }

        return line.trim().replace(/^[•●▪◦‣]\s*/, '- ');
      })
      .filter(Boolean);

    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;
  let lastEndX: number | null = null;

  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    const y = Array.isArray(item.transform) ? item.transform[5] : null;
    const x = Array.isArray(item.transform) ? item.transform[4] : null;
    const width = typeof item.width === 'number' ? item.width : 0;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      currentLine = '';
      lastEndX = null;
    }

    if (str) {
      if (
        currentLine &&
        !currentLine.endsWith(' ') &&
        !str.startsWith(' ') &&
        lastEndX !== null &&
        x !== null &&
        x - lastEndX > 1.5
      ) {
        currentLine += ' ';
      }
      currentLine += str;
    }

    if (x !== null) {
      lastEndX = x + width;
    }
    if (y !== null) {
      lastY = y;
    }

    if (item.hasEOL) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      currentLine = '';
      lastEndX = null;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  return lines
    .map((line) => line.replace(/^[•●▪◦‣]\s*/, '- '))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractPdfInBrowser(
  file: File,
  ollamaUrl: string,
  model: string,
): Promise<string> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
  const buffer = await file.arrayBuffer();
  const pdfDoc = await pdfjsLib.getDocument({data: buffer}).promise;
  const pages: string[] = [];

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const extracted = formatPdfItemsPreservingLines(
      textContent.items as PdfTextItemLike[],
    );

    if (extracted.length >= 30) {
      pages.push(`## Page ${pageNum}\n${extracted}`);
      continue;
    }

    // Scanned or image-only PDF page: render to canvas and transcribe via Gemma 4 Vision
    const viewport = page.getViewport({scale: 1.8});
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({canvas, canvasContext: ctx, viewport}).promise;
      const dataUrl = canvas.toDataURL('image/png');
      const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      try {
        const ocrText = await ocrBase64WithOllama(ollamaUrl, model, b64);
        if (ocrText) {
          pages.push(`## Page ${pageNum} (OCR)\n${ocrText}`);
          continue;
        }
      } catch {
        if (!extracted) {
          throw new Error(
            'This PDF appears to be scanned. Make sure Ollama is running with Gemma 4 so UniGuide can read scanned pages.',
          );
        }
      }
    }

    if (extracted) {
      pages.push(`## Page ${pageNum}\n${extracted}`);
    }
  }

  return pages.join('\n\n');
}

export async function ingestFileDocument(
  settings: RagSettings,
  fastapiReachable: boolean,
  file: File,
  category?: DocCategory,
  title?: string,
): Promise<{ok: boolean; message: string}> {
  let useFastApi = fastapiReachable;
  if (!useFastApi) {
    try {
      const probe = await fetchWithTimeout(
        `${settings.fastapiUrl.replace(/\/$/, '')}/api/health`,
        {},
        1200,
      );
      useFastApi = probe.ok;
    } catch {
      useFastApi = false;
    }
  }

  if (useFastApi) {
    const formData = new FormData();
    formData.append('file', file);
    if (category) formData.append('category', category);
    if (title) formData.append('title', title);
    if (settings.model) formData.append('model', settings.model);

    const res = await fetch(`${settings.fastapiUrl.replace(/\/$/, '')}/api/ingest/file`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson.detail || '';
      } catch {
        detail = await res.text().catch(() => '');
      }
      throw new Error(detail || `File upload failed (${res.status})`);
    }
    const data = await res.json();
    return {
      ok: true,
      message: `Indexed "${data.title}" (${data.chunks_indexed} chunks) into ChromaDB.`,
    };
  }

  const lower = file.name.toLowerCase();
  let text = '';
  if (lower.endsWith('.pdf')) {
    text = await extractPdfInBrowser(file, settings.ollamaUrl, settings.model);
  } else if (/\.(png|jpe?g|webp)$/.test(lower)) {
    text = await ocrImageDirectWithOllama(settings.ollamaUrl, settings.model, file);
  } else {
    text = await file.text();
  }

  if (text.trim().length < 10) {
    throw new Error('Could not extract readable text from the selected file.');
  }
  const resolvedTitle = title?.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  const created = addLocalCustomDocument(resolvedTitle, category || 'Notices', text, file.name);
  return {
    ok: true,
    message: `Indexed "${created.title}" (${created.chunk_count} chunks) into local knowledge store.`,
  };
}

export async function removeDocument(
  settings: RagSettings,
  fastapiReachable: boolean,
  docId: string,
): Promise<void> {
  let useFastApi = fastapiReachable;
  if (!useFastApi) {
    try {
      const probe = await fetchWithTimeout(
        `${settings.fastapiUrl.replace(/\/$/, '')}/api/health`,
        {},
        1200,
      );
      useFastApi = probe.ok;
    } catch {
      useFastApi = false;
    }
  }

  if (useFastApi) {
    const res = await fetch(
      `${settings.fastapiUrl.replace(/\/$/, '')}/api/documents/${encodeURIComponent(docId)}`,
      {method: 'DELETE'},
    );
    const removedLocally = deleteLocalCustomDocument(docId);
    if (!res.ok && !(res.status === 404 && removedLocally)) {
      throw new Error(`Failed to delete document (${res.status})`);
    }
    return;
  }
  deleteLocalCustomDocument(docId);
}

export async function restoreDefaultDocuments(
  settings: RagSettings,
  fastapiReachable: boolean,
): Promise<void> {
  restoreLocalSeedDocuments();
  let useFastApi = fastapiReachable;
  if (!useFastApi) {
    try {
      const probe = await fetchWithTimeout(
        `${settings.fastapiUrl.replace(/\/$/, '')}/api/health`,
        {},
        1200,
      );
      useFastApi = probe.ok;
    } catch {
      useFastApi = false;
    }
  }

  if (useFastApi) {
    const res = await fetch(
      `${settings.fastapiUrl.replace(/\/$/, '')}/api/ingest/reindex`,
      {method: 'POST'},
    );
    if (!res.ok) {
      throw new Error(`Failed to restore default documents (${res.status})`);
    }
  }
}

export interface StreamCallbacks {
  onSources: (sources: RetrievedSource[]) => void;
  onToken: (token: string, thinking?: string) => void;
  onDone: (stats: GenerationStats) => void;
  onRetrievalOnly: (sources: RetrievedSource[]) => void;
  onError: (message: string) => void;
}

export async function runRagQuery(
  question: string,
  history: ChatMessage[],
  category: CategoryFilter,
  settings: RagSettings,
  status: BackendStatus,
  signal: AbortSignal,
  callbacks: StreamCallbacks,
): Promise<void> {
  const cleanHistory = history
    .filter((m) => !m.error && !m.retrievalOnly && m.content.trim().length > 0)
    .slice(-6)
    .map((m) => ({role: m.role, content: m.content}));

  let liveStatus = status;
  if (liveStatus.activeEngine === 'retrieval-only') {
    liveStatus = await probeConnections(settings);
  }

  // Mode 1: Full FastAPI + ChromaDB + Ollama Gemma pipeline
  if (liveStatus.activeEngine === 'fastapi-chromadb') {
    const res = await fetch(`${settings.fastapiUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal,
      body: JSON.stringify({
        question,
        history: cleanHistory,
        category: category === 'All' ? null : category,
        model: pickPreferredGemmaModel(liveStatus.availableModels, settings.model),
        top_k: settings.topK,
        temperature: settings.temperature,
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      callbacks.onError(errText || `FastAPI returned HTTP ${res.status}`);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const rawEvent of events) {
        const line = rawEvent
          .split('\n')
          .find((l) => l.startsWith('data: '));
        if (!line) continue;
        try {
          const payload = JSON.parse(line.slice(6));
          if (payload.type === 'sources') {
            callbacks.onSources(payload.sources || []);
          } else if (payload.type === 'token') {
            callbacks.onToken(payload.token || '', payload.thinking || '');
          } else if (payload.type === 'done') {
            callbacks.onDone({
              model: payload.stats?.model || settings.model,
              eval_count: payload.stats?.eval_count,
              tokens_per_sec: payload.stats?.tokens_per_sec,
              elapsed_ms: payload.stats?.elapsed_ms,
              engine: 'fastapi-chromadb',
            });
          } else if (payload.type === 'error') {
            callbacks.onError(payload.message || 'FastAPI streaming error');
          }
        } catch {
          // Ignore malformed partial SSE line
        }
      }
    }
    return;
  }

  // Retrieve from local vector/BM25 index for Direct Ollama or Retrieval-Only mode
  const sources = retrieveLocalSources(question, category, settings.topK);

  // Mode 2: Direct Browser -> Local Ollama (Gemma) with local RAG grounding
  if (liveStatus.activeEngine === 'direct-ollama') {
    callbacks.onSources(sources);

    const contextBlock =
      sources.length === 0
        ? 'No matching college documents were found.'
        : sources
            .map(
              (s) =>
                `[Source ${s.index}] Title: ${s.title} | Category: ${s.category} | Section: ${s.section}\n${s.excerpt}`,
            )
            .join('\n\n---\n\n');

    const systemPrompt =
      `You are UniGuide, the offline MCA College Knowledge Assistant. Answer the student's question accurately and concisely using ONLY the retrieved college documents below.\n` +
      `Rules:\n` +
      `1. Format key dates, rules, subjects, and action items cleanly using Markdown bullet points (- ) or numbered lists.\n` +
      `2. Cite supporting facts inline using [Source 1], [Source 2], etc.\n` +
      `3. If the retrieved context does not contain the answer, state clearly what is missing rather than guessing.\n\n` +
      `RETRIEVED COLLEGE DOCUMENTS:\n${contextBlock}`;

    const activeModel = pickPreferredGemmaModel(liveStatus.availableModels, settings.model);
    const ollamaEndpoint =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? '/local-ollama'
        : settings.ollamaUrl.replace(/\/$/, '');

    const started = performance.now();
    const res = await fetch(`${ollamaEndpoint}/api/chat`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal,
      body: JSON.stringify({
        model: activeModel,
        stream: true,
        options: {
          temperature: settings.temperature,
          num_ctx: 8192,
        },
        messages: [
          {role: 'system', content: systemPrompt},
          ...cleanHistory,
          {role: 'user', content: question},
        ],
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      callbacks.onError(errText || `Ollama returned HTTP ${res.status}`);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const chunk = JSON.parse(line);
          const token = chunk.message?.content || '';
          const thinking = chunk.message?.thinking || '';
          if (token || thinking) {
            callbacks.onToken(token, thinking);
          }
          if (chunk.done) {
            const evalCount = chunk.eval_count || 0;
            const evalNs = chunk.eval_duration || 0;
            const tokPerSec =
              evalCount && evalNs ? Number((evalCount / (evalNs / 1e9)).toFixed(1)) : null;
            callbacks.onDone({
              model: settings.model,
              eval_count: evalCount,
              tokens_per_sec: tokPerSec,
              elapsed_ms: Math.round(performance.now() - started),
              engine: 'direct-ollama',
            });
          }
        } catch {
          // Ignore partial NDJSON line
        }
      }
    }
    return;
  }

  // Mode 3: Neither FastAPI nor Ollama is running yet — return honest retrieved sources
  callbacks.onRetrievalOnly(sources);
}
