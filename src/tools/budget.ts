// Byte bound is deliberately stricter than a chars/4 token estimate.
// For byte-level BPE tokenizers, each token consumes at least one UTF-8 byte.
// The complete MCP CallToolResult JSON, not only its text, must fit this budget.
export const MAX_DETAIL_BYTES = 1999;
export const DEFAULT_STAGE_MAX_BYTES = 24_000;

const encoder = new TextEncoder();

export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

/** Truncate text at a word boundary with "..." so the result stays within maxLen characters. */
export function truncateAtWord(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  if (maxLen <= 3) return text.slice(0, maxLen);
  const bodyMax = maxLen - 3;
  const sliced = text.slice(0, bodyMax);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(bodyMax * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[\s,;:.(\-]+$/, '')}...`;
}

export function jsonResult(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

export function stageJsonResult(value: unknown, maxBytes: number = DEFAULT_STAGE_MAX_BYTES) {
  return { content: [{ type: 'text' as const, text: toMCPJsonText(value, maxBytes) }] };
}

export function responseBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(jsonResult(value)), 'utf8');
}

export function assertDetailBudget(value: unknown): void {
  if (responseBytes(value) > MAX_DETAIL_BYTES) {
    throw new Error('Component response exceeds 1999 UTF-8 bytes; shorten the registry template before serving it.');
  }
}

function largestArrayRef(
  obj: unknown,
): { parent: Record<string, unknown>; key: string; len: number } | null {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return null;
  let best: { parent: Record<string, unknown>; key: string; len: number } | null = null;
  const record = obj as Record<string, unknown>;
  for (const [key, val] of Object.entries(record)) {
    if (Array.isArray(val) && val.length > 0) {
      const candidate = { parent: record, key, len: val.length };
      if (!best || candidate.len > best.len) best = candidate;
    }
    const nested = largestArrayRef(val);
    if (nested && (!best || nested.len > best.len)) best = nested;
  }
  return best;
}

function largestStringRef(
  obj: unknown,
): { parent: Record<string, unknown>; key: string; len: number } | null {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return null;
  let best: { parent: Record<string, unknown>; key: string; len: number } | null = null;
  const record = obj as Record<string, unknown>;
  for (const [key, val] of Object.entries(record)) {
    if (typeof val === 'string' && val.length > 256) {
      const candidate = { parent: record, key, len: val.length };
      if (!best || candidate.len > best.len) best = candidate;
    } else if (val !== null && typeof val === 'object') {
      const nested = largestStringRef(val);
      if (nested && (!best || nested.len > best.len)) best = nested;
    }
  }
  return best;
}

/**
 * Structure-preserving JSON serializer for Stage 1-4 synthesis tools.
 * Shrinks arrays then oversized string fields so output always fits `maxBytes`
 * and remains valid JSON.
 */
export function toMCPJsonText(
  structured: unknown,
  maxBytes: number = DEFAULT_STAGE_MAX_BYTES,
): string {
  const initial = JSON.stringify(structured);
  if (byteLength(initial) <= maxBytes) {
    return initial;
  }

  let clone: unknown = structuredClone(structured);
  if (Array.isArray(clone)) {
    clone = { items: clone, truncated: true };
  } else if (clone === null || typeof clone !== 'object') {
    clone = { value: clone, truncated: true };
  }

  const markTruncated = (target: unknown) => {
    if (target !== null && typeof target === 'object' && !Array.isArray(target)) {
      const rec = target as Record<string, unknown>;
      rec.truncated = true;
      rec.hint = 'Trimmed to fit the byte limit: ask for less per call (one category or id, fewer files).';
    }
  };

  markTruncated(clone);

  while (byteLength(JSON.stringify(clone)) > maxBytes) {
    const arrTarget = largestArrayRef(clone);
    if (arrTarget && arrTarget.len > 1) {
      const arr = arrTarget.parent[arrTarget.key] as unknown[];
      arrTarget.parent[arrTarget.key] = arr.slice(0, Math.max(1, Math.floor(arr.length / 2)));
      continue;
    }
    if (arrTarget && arrTarget.len === 1) {
      arrTarget.parent[arrTarget.key] = [];
      continue;
    }
    const strTarget = largestStringRef(clone);
    if (strTarget) {
      const s = strTarget.parent[strTarget.key] as string;
      const nextLen = Math.max(128, Math.floor(s.length / 2));
      strTarget.parent[strTarget.key] = s.slice(0, nextLen) + '... [truncated]';
      continue;
    }
    clone = { truncated: true, note: 'Response exceeded byte budget.' };
    break;
  }

  const serialized = JSON.stringify(clone);
  if (byteLength(serialized) <= maxBytes) {
    return serialized;
  }
  return JSON.stringify({ truncated: true });
}
