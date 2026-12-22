import { metadata } from '../registry/index.js';
import { levenshtein } from './suggest.js';

const ID_ALIASES: Record<string, string> = Object.assign(Object.create(null), {
  'theme-toggle': 'theme-switcher',
  'dropdown': 'dropdown-menu',
  'menu': 'dropdown-menu',
  'modal': 'dialog',
  'nav': 'sidebar',
  'navigation': 'sidebar',
  'range': 'slider',
  'check': 'checkbox',
  'radio': 'radio-group',
  'chat-bubble': 'bubble',
  'chat-message': 'message',
  'agent-trace': 'trace',
  'activity-trace': 'trace',
  'code': 'code-block',
  'pre': 'code-block',
  'file-attachment': 'attachment',
  'survey': 'questionnaire',
  'quiz': 'questionnaire',
  'rtl': 'direction',
  'chat-scroller': 'message-scroller',
});

const INDEX_IDS = metadata.map(component => component.id);

export function resolveComponentId(id: string): string {
  if (typeof id !== 'string') return String(id);
  const key = id.trim().toLowerCase();
  return Object.hasOwn(ID_ALIASES, key) ? ID_ALIASES[key]! : id;
}

export function suggestComponentId(id: string): string | undefined {
  if (typeof id !== 'string' || id.length === 0) return undefined;
  const needle = id.toLowerCase();
  if (Object.hasOwn(ID_ALIASES, needle)) {
    const aliased = ID_ALIASES[needle]!;
    if (INDEX_IDS.includes(aliased)) return aliased;
  }
  const head = needle.split('-')[0] ?? needle;
  let best: { id: string; score: number } | undefined;
  for (const candidate of INDEX_IDS) {
    const hay = candidate.toLowerCase();
    let score = levenshtein(needle, hay);
    if (hay.includes(needle) || needle.includes(hay)) score = Math.min(score, 2);
    if (head.length >= 3 && hay.startsWith(`${head}-`)) score = Math.max(0, score - 2);
    const maxDistance = Math.max(6, Math.ceil(Math.max(needle.length, hay.length) / 2));
    if (score > maxDistance) continue;
    if (!best || score < best.score || (score === best.score && candidate < best.id)) {
      best = { id: candidate, score };
    }
  }
  return best?.id;
}
