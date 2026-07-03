/**
 * Embedding-based semantic scoring module.
 *
 * Lazy-loads onnx-community/all-MiniLM-L6-v2-ONNX (q8 dtype) via
 * @huggingface/transformers on first use. If the model cannot be loaded
 * (missing optional dep, no network, ONNX runtime error), every function
 * degrades gracefully — embed() returns null and callers fall back to
 * the Jaccard-based contrast engine.
 *
 * DSI-inspired: the sentence-level mean cosine distance here is a derivative
 * of the word-level DSI measure validated by Johnson et al. 2022 on the Short
 * Story Task. It is NOT the validated DSI measure itself.
 */

type EmbeddingVector = Float32Array;

let pipelineFactory: typeof import('@huggingface/transformers').pipeline | null = null;
let extractor: Awaited<ReturnType<typeof import('@huggingface/transformers').pipeline>> | null = null;
let loadPromise: Promise<boolean> | null = null;
let loadFailed = false;
let loadError: string | null = null;

const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
const DTYPE = 'q8' as const;
const cache = new Map<string, EmbeddingVector>();
const CACHE_MAX = 5000;

function evictCache(): void {
  if (cache.size < CACHE_MAX) return;
  const oldest = cache.keys().next().value;
  if (oldest !== undefined) cache.delete(oldest);
}

async function ensureLoaded(): Promise<boolean> {
  if (extractor) return true;
  if (loadFailed) return false;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const transformers = await import('@huggingface/transformers');
      pipelineFactory = transformers.pipeline;
      extractor = await pipelineFactory('feature-extraction', MODEL_ID, { dtype: DTYPE });
      return true;
    } catch (err) {
      loadFailed = true;
      loadError = err instanceof Error ? err.message : String(err);
      console.warn(`[out-the-box-thinking] embeddings unavailable, falling back to Jaccard: ${loadError}`);
      return false;
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

export async function embed(text: string): Promise<EmbeddingVector | null> {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;

  const cached = cache.get(trimmed);
  if (cached) return cached;

  const ok = await ensureLoaded();
  if (!ok || !extractor) return null;

  try {
    const output = await (extractor as (t: string, o: { pooling: 'mean'; normalize: true }) => Promise<{ data: EmbeddingVector }>)(trimmed, { pooling: 'mean', normalize: true });
    const vec = output.data as EmbeddingVector;
    evictCache();
    cache.set(trimmed, vec);
    return vec;
  } catch (err) {
    loadFailed = true;
    loadError = err instanceof Error ? err.message : String(err);
    console.warn(`[out-the-box-thinking] embed() failed: ${loadError}`);
    return null;
  }
}

export function embedSyncCached(text: string): EmbeddingVector | null {
  return cache.get(text.trim()) ?? null;
}

export function cosine(a: EmbeddingVector, b: EmbeddingVector): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  // Vectors are pre-normalized (normalize: true in the pipeline), so dot == cosine.
  // Clamp to [-1, 1] for floating-point safety.
  return Math.max(-1, Math.min(1, dot));
}

export function cosineDistance(a: EmbeddingVector, b: EmbeddingVector): number {
  return 1 - cosine(a, b);
}

/**
 * DAT-style score: mean pairwise cosine distance among N texts.
 * Higher = more semantically diverse set. Returns null if embeddings unavailable.
 */
export async function datScore(texts: string[]): Promise<number | null> {
  if (texts.length < 2) return 0;
  const vecs = await Promise.all(texts.map(embed));
  if (vecs.some(v => v === null)) return null;
  const valid = vecs.filter((v): v is EmbeddingVector => v !== null);
  if (valid.length < 2) return 0;

  let total = 0;
  let pairs = 0;
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      total += cosineDistance(valid[i], valid[j]);
      pairs++;
    }
  }
  return pairs > 0 ? total / pairs : 0;
}

/**
 * Mean cosine distance of each response from a reference text (e.g. the problem
 * statement). Higher = responses diverge further from the problem framing.
 * This is the DAT-style "distance to problem" scorer.
 */
export async function meanDistanceFromReference(responses: string[], reference: string): Promise<number | null> {
  const refVec = await embed(reference);
  if (!refVec) return null;
  const vecs = await Promise.all(responses.map(embed));
  if (vecs.some(v => v === null)) return null;
  const valid = vecs.filter((v): v is EmbeddingVector => v !== null);
  if (valid.length === 0) return 0;

  let total = 0;
  for (const v of valid) total += cosineDistance(v, refVec);
  return total / valid.length;
}

/**
 * Across-hat sentence-level diversity: mean pairwise cosine distance between
 * each hat's response embedding. DSI-inspired (not the validated word-level DSI).
 */
export async function meanCosineDistance(texts: string[]): Promise<number | null> {
  return datScore(texts);
}

export function isReady(): boolean {
  return extractor !== null && !loadFailed;
}

export function isFailed(): boolean {
  return loadFailed;
}

export function getLoadError(): string | null {
  return loadError;
}

export function clearCache(): void {
  cache.clear();
}

/** Force a reload attempt after a prior failure (used by tests / manual recovery). */
export function resetFailure(): void {
  loadFailed = false;
  loadError = null;
  extractor = null;
  pipelineFactory = null;
  loadPromise = null;
}
