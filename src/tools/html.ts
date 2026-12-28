// Copyright Žygimantas Jasiulionis / Intellmedia.

export interface ParseDiagnostic {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  line: number;
  column: number;
}

export interface HtmlNode {
  tag: string;
  attrs: Record<string, string>;
  classes: string[];
  classBranches?: string[][];
  parent: number | null;
  index: number;
  line: number;
  column: number;
  dynamic: boolean;
  textContent?: string;
  content?: string;
}

export interface ParseResult {
  nodes: HtmlNode[];
  diagnostics: ParseDiagnostic[];
}

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));

/** Index of the "?>" that ends a PHP block, or -1; strings and block comments may hold a "?>" of their own. Heredocs are not scanned. */
function phpBlockEnd(code: string, from: number): number {
  let quote = '';
  for (let i = from; i < code.length; i++) {
    const char = code[i]!;
    if (quote) {
      if (char === '\\') i++;
      else if (char === quote) quote = '';
    } else if (char === '?' && code[i + 1] === '>') return i;
    else if (char === '<' && code.startsWith('<<<', i)) return -1;
    else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '/' && code[i + 1] === '*') {
      const close = code.indexOf('*/', i + 2);
      if (close < 0) return -1;
      i = close + 1;
    } else if ((char === '#' && code[i + 1] !== '[') || (char === '/' && code[i + 1] === '/')) {
      while (i + 1 < code.length && code[i + 1] !== '\n' && !(code[i + 1] === '?' && code[i + 2] === '>')) i++;
    }
  }
  return -1;
}

/** Precompute newline offsets so line/column lookup stays O(log lines) per position. */
function buildLineStarts(code: string): number[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    if (code.charCodeAt(i) === 10 /* \n */) starts.push(i + 1);
  }
  return starts;
}

function lineAt(lineStarts: readonly number[], index: number): number {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid]! <= index) low = mid + 1;
    else high = mid - 1;
  }
  return high + 1;
}

function columnAt(lineStarts: readonly number[], index: number, line: number): number {
  return index - lineStarts[line - 1]! + 1;
}

const MAX_CLASS_BRANCHES = 8;

/** Expand static segments and `${knownConst}` / `${ternary}` interpolations inside a template literal body. */
function expandTemplateLiteralBranches(inner: string, consts: ReadonlyMap<string, string[]>): string[] {
  let branches: string[] = [''];
  let i = 0;
  const appendToAll = (part: string) => {
    branches = branches.map(b => `${b}${part}`);
  };
  while (i < inner.length) {
    const ch = inner[i]!;
    if (ch === '\\' && i + 1 < inner.length) {
      appendToAll(inner[i + 1]!);
      i += 2;
      continue;
    }
    if (ch === '$' && inner[i + 1] === '{') {
      const exprStart = i + 2;
      i = exprStart;
      let depth = 1;
      let q = '';
      while (i < inner.length && depth > 0) {
        const c = inner[i++]!;
        if (q) {
          if (c === '\\') { i++; }
          else if (c === q) q = '';
        } else if (c === '"' || c === "'" || c === '`') {
          q = c;
        } else if (c === '{') {
          depth++;
        } else if (c === '}') {
          depth--;
        }
      }
      const exprEnd = depth === 0 ? i - 1 : i;
      const expr = inner.slice(exprStart, exprEnd).trim();
      const subBranches = extractStringBranchesFromExpr(expr, consts);
      if (subBranches.length === 0) {
        appendToAll(' ');
      } else if (subBranches.length === 1) {
        appendToAll(` ${subBranches[0]!} `);
      } else {
        const combined: string[] = [];
        for (const base of branches) {
          for (const sub of subBranches) {
            combined.push(`${base} ${sub} `);
            if (combined.length >= MAX_CLASS_BRANCHES) break;
          }
          if (combined.length >= MAX_CLASS_BRANCHES) break;
        }
        branches = combined;
      }
      continue;
    }
    appendToAll(ch);
    i++;
  }
  return branches;
}

/** Find top-level character/operator outside quotes and nested (), [], {}. */
function findTopLevelOp(expr: string, target: string, start = 0): number {
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let quote = '';
  for (let i = start; i < expr.length; i++) {
    const ch = expr[i]!;
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (quote === '`' && ch === '$' && expr[i + 1] === '{') {
        i += 2;
        let td = 1;
        while (i < expr.length && td > 0) {
          const c = expr[i++]!;
          if (c === '\\') i++;
          else if (c === '{') td++;
          else if (c === '}') td--;
        }
        i--;
        continue;
      }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '(') paren++;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    else if (ch === '{') brace++;
    else if (ch === '}') brace = Math.max(0, brace - 1);
    else if (paren === 0 && bracket === 0 && brace === 0 && expr.startsWith(target, i)) {
      return i;
    }
  }
  return -1;
}

/** Split by single-char separator at top level (e.g. `,` inside arrays/objects). */
function splitTopLevel(expr: string, sepChar: string): string[] {
  const parts: string[] = [];
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let quote = '';
  let last = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i]!;
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (quote === '`' && ch === '$' && expr[i + 1] === '{') {
        i += 2;
        let td = 1;
        while (i < expr.length && td > 0) {
          const c = expr[i++]!;
          if (c === '\\') i++;
          else if (c === '{') td++;
          else if (c === '}') td--;
        }
        i--;
        continue;
      }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '(') paren++;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    else if (ch === '{') brace++;
    else if (ch === '}') brace = Math.max(0, brace - 1);
    else if (paren === 0 && bracket === 0 && brace === 0 && ch === sepChar) {
      parts.push(expr.slice(last, i));
      last = i + 1;
    }
  }
  parts.push(expr.slice(last));
  return parts;
}

/** Split top-level ternary `cond ? thenExpr : elseExpr` respecting nested ternaries. */
function splitTopLevelTernary(expr: string): { thenExpr: string; elseExpr: string } | null {
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let quote = '';
  let qIdx = -1;
  let ternaryDepth = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i]!;
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (quote === '`' && ch === '$' && expr[i + 1] === '{') {
        i += 2;
        let td = 1;
        while (i < expr.length && td > 0) {
          const c = expr[i++]!;
          if (c === '\\') i++;
          else if (c === '{') td++;
          else if (c === '}') td--;
        }
        i--;
        continue;
      }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '(') paren++;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    else if (ch === '{') brace++;
    else if (ch === '}') brace = Math.max(0, brace - 1);
    else if (paren === 0 && bracket === 0 && brace === 0) {
      if (ch === '?' && expr[i + 1] !== '?' && expr[i + 1] !== '.') {
        if (qIdx === -1) qIdx = i;
        ternaryDepth++;
      } else if (ch === ':' && qIdx !== -1) {
        ternaryDepth--;
        if (ternaryDepth === 0) {
          return {
            thenExpr: expr.slice(qIdx + 1, i),
            elseExpr: expr.slice(i + 1),
          };
        }
      }
    }
  }
  return null;
}

function isQuotedLiteral(expr: string, quote: string): boolean {
  if (!expr.startsWith(quote) || !expr.endsWith(quote) || expr.length < 2) return false;
  let i = 1;
  while (i < expr.length - 1) {
    const c = expr[i++]!;
    if (c === '\\') { i++; continue; }
    if (quote === '`' && c === '$' && expr[i] === '{') {
      i++;
      let td = 1;
      while (i < expr.length - 1 && td > 0) {
        const tc = expr[i++]!;
        if (tc === '\\') i++;
        else if (tc === '{') td++;
        else if (tc === '}') td--;
      }
      continue;
    }
    if (c === quote) return false;
  }
  return expr[expr.length - 1] === quote;
}

function mergeArrayClassBranches(itemBranchesList: string[][]): string[] {
  let acc: string[] = [''];
  for (const itemBranches of itemBranchesList) {
    if (itemBranches.length === 0) continue;
    if (itemBranches.length === 1) {
      const part = itemBranches[0]!;
      if (part) acc = acc.map(a => `${a} ${part}`);
    } else {
      const next: string[] = [];
      for (const base of acc) {
        for (const item of itemBranches) {
          const joined = item ? `${base} ${item}` : base;
          next.push(joined);
          if (next.length >= MAX_CLASS_BRANCHES) break;
        }
        if (next.length >= MAX_CLASS_BRANCHES) break;
      }
      acc = next;
    }
  }
  return [...new Set(acc.map(s => s.trim()))];
}

/** Extract mutually-exclusive static class string branches from an Astro/TS class expression. */
export function extractStringBranchesFromExpr(
  exprRaw: string,
  consts: ReadonlyMap<string, string[]>,
  depth = 0,
): string[] {
  if (depth > 4) return [];
  const expr = exprRaw.trim().replace(/\s+as\s+const$/i, '').trim();
  if (!expr) return [];

  if (expr.startsWith('(') && expr.endsWith(')') && findTopLevelOp(expr.slice(1, -1), ')', 0) === -1) {
    // Only strip outer parens if the opening '(' matches the final ')'
    let p = 0;
    let q = '';
    let matchedEnd = -1;
    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i]!;
      if (q) {
        if (ch === '\\') { i++; continue; }
        if (ch === q) q = '';
        continue;
      }
      if ('"\'`'.includes(ch)) { q = ch; continue; }
      if (ch === '(') p++;
      else if (ch === ')') {
        p--;
        if (p === 0) { matchedEnd = i; break; }
      }
    }
    if (matchedEnd === expr.length - 1) {
      return extractStringBranchesFromExpr(expr.slice(1, -1), consts, depth + 1);
    }
  }

  if (/^[A-Za-z_$][\w$]*$/.test(expr)) {
    return consts.get(expr) ?? [];
  }
  if (isQuotedLiteral(expr, '"') || isQuotedLiteral(expr, "'")) {
    return [expr.slice(1, -1)];
  }
  if (isQuotedLiteral(expr, '`')) {
    return expandTemplateLiteralBranches(expr.slice(1, -1), consts).slice(0, MAX_CLASS_BRANCHES);
  }

  const ternary = splitTopLevelTernary(expr);
  if (ternary) {
    const out = [
      ...extractStringBranchesFromExpr(ternary.thenExpr, consts, depth + 1),
      ...extractStringBranchesFromExpr(ternary.elseExpr, consts, depth + 1),
    ];
    return [...new Set(out)].slice(0, MAX_CLASS_BRANCHES);
  }

  const andIdx = findTopLevelOp(expr, '&&');
  if (andIdx !== -1) {
    const rhs = expr.slice(andIdx + 2);
    const rhsBranches = extractStringBranchesFromExpr(rhs, consts, depth + 1).filter(Boolean);
    return rhsBranches.length > 0 ? ['', ...rhsBranches].slice(0, MAX_CLASS_BRANCHES) : [];
  }

  const orIdx = findTopLevelOp(expr, '||');
  if (orIdx !== -1) {
    const out = [
      ...extractStringBranchesFromExpr(expr.slice(0, orIdx), consts, depth + 1),
      ...extractStringBranchesFromExpr(expr.slice(orIdx + 2), consts, depth + 1),
    ];
    return [...new Set(out)].slice(0, MAX_CLASS_BRANCHES);
  }

  if (expr.startsWith('[') && expr.endsWith(']')) {
    const items = splitTopLevel(expr.slice(1, -1), ',').map(s => s.trim()).filter(Boolean);
    const list: string[][] = [];
    for (const item of items) {
      if (item.startsWith('{') && item.endsWith('}')) {
        const objParts = splitTopLevel(item.slice(1, -1), ',');
        const keys: string[] = [];
        for (const pair of objParts) {
          const colonIdx = findTopLevelOp(pair, ':');
          const keyRaw = (colonIdx === -1 ? pair : pair.slice(0, colonIdx)).trim();
          if (isQuotedLiteral(keyRaw, '"') || isQuotedLiteral(keyRaw, "'")) {
            keys.push(keyRaw.slice(1, -1));
          } else if (/^[a-zA-Z_-][\w-]*$/.test(keyRaw) && !consts.has(keyRaw)) {
            keys.push(keyRaw);
          }
        }
        if (keys.length > 0) list.push(['', keys.join(' ')]);
      } else {
        const branches = extractStringBranchesFromExpr(item, consts, depth + 1);
        if (branches.length > 0) list.push(branches);
      }
    }
    return mergeArrayClassBranches(list).slice(0, MAX_CLASS_BRANCHES);
  }

  if (expr.startsWith('{') && expr.endsWith('}')) {
    const objParts = splitTopLevel(expr.slice(1, -1), ',');
    const keys: string[] = [];
    for (const pair of objParts) {
      const colonIdx = findTopLevelOp(pair, ':');
      const keyRaw = (colonIdx === -1 ? pair : pair.slice(0, colonIdx)).trim();
      if (isQuotedLiteral(keyRaw, '"') || isQuotedLiteral(keyRaw, "'")) {
        keys.push(keyRaw.slice(1, -1));
      } else if (/^[a-zA-Z_-][\w-]*$/.test(keyRaw)) {
        keys.push(keyRaw);
      }
    }
    return keys.length > 0 ? [keys.join(' ')] : [];
  }

  return [];
}

/** Skip a JS string or template literal starting at index `i`, advancing past the closing quote. */
function skipJsQuotedLiteral(source: string, i: number): number {
  const q = source[i]!;
  i++;
  while (i < source.length) {
    const c = source[i++]!;
    if (c === '\\') { i++; continue; }
    if (q === '`' && c === '$' && source[i] === '{') {
      i++;
      let td = 1;
      while (i < source.length && td > 0) {
        const tc = source[i++]!;
        if (tc === '\\') i++;
        else if (tc === '"' || tc === "'" || tc === '`') i = skipJsQuotedLiteral(source, i - 1);
        else if (tc === '{') td++;
        else if (tc === '}') td--;
      }
      continue;
    }
    if (c === q) break;
  }
  return i;
}

/** Skip a JS regex literal `/.../flags` starting at `i` (caller ensured `/` starts a regex, not division). */
function skipJsRegexLiteral(source: string, i: number): number {
  i++;
  let inClass = false;
  while (i < source.length) {
    const c = source[i++]!;
    if (c === '\\') { i++; continue; }
    if (c === '\n' || c === '\r') break;
    if (c === '[' && !inClass) inClass = true;
    else if (c === ']' && inClass) inClass = false;
    else if (c === '/' && !inClass) break;
  }
  while (i < source.length && /[a-z]/i.test(source[i]!)) i++;
  return i;
}

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'case', 'throw', 'in', 'of', 'typeof', 'void',
  'delete', 'await', 'yield', 'else', 'do', 'export', 'default', 'new',
]);

/** Update whether `/` at the next token position can begin a regex literal. */
function regexAllowedAfterIdent(ident: string): boolean {
  return REGEX_PREV_KEYWORDS.has(ident);
}

/** Extract top-level (or function-scoped when `anyDepth`) `const` / `export const` class expression branches. */
export function extractTopLevelClassBranches(
  source: string,
  seed?: ReadonlyMap<string, string[]>,
  exportedOnly = false,
  anyDepth = false,
): Map<string, string[]> {
  const consts = new Map<string, string[]>(seed);
  const body = source;
  let i = 0;
  let braceDepth = 0;
  let canStartRegex = true;
  while (i < body.length) {
    const ch = body[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (body.startsWith('//', i)) {
      const nl = body.indexOf('\n', i + 2);
      i = nl < 0 ? body.length : nl + 1;
      continue;
    }
    if (body.startsWith('/*', i)) {
      const end = body.indexOf('*/', i + 2);
      i = end < 0 ? body.length : end + 2;
      continue;
    }
    if (ch === '/' && canStartRegex) {
      i = skipJsRegexLiteral(body, i);
      canStartRegex = false;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipJsQuotedLiteral(body, i);
      canStartRegex = false;
      continue;
    }
    if (ch === '{') { braceDepth++; i++; canStartRegex = true; continue; }
    if (ch === '}') { braceDepth = Math.max(0, braceDepth - 1); i++; canStartRegex = true; continue; }

    const atExport = body.startsWith('export', i) && !/[\w$.]/.test(body[i - 1] ?? '') && !/[\w$]/.test(body[i + 6] ?? '');
    const atConst = !exportedOnly && body.startsWith('const', i) && !/[\w$.]/.test(body[i - 1] ?? '') && !/[\w$]/.test(body[i + 5] ?? '');
    if ((anyDepth || braceDepth === 0) && (atExport || atConst)) {
      const declRegex = exportedOnly
        ? /^export\s+const\s+([A-Za-z_$][\w$]*)(?:\s*:[^=;]+)?\s*=\s*/
        : /^(?:export\s+)?const\s+([A-Za-z_$][\w$]*)(?:\s*:[^=;]+)?\s*=\s*/;
      const declMatch = declRegex.exec(body.slice(i));
      if (declMatch) {
        const ident = declMatch[1]!;
        let rhs = i + declMatch[0].length;
        const exprStart = rhs;
        let p = 0;
        let br = 0;
        let bk = 0;
        let q = '';
        while (rhs < body.length) {
          const c = body[rhs]!;
          if (q) {
            rhs++;
            if (c === '\\') { rhs++; continue; }
            if (q === '`' && c === '$' && body[rhs] === '{') {
              rhs++;
              let td = 1;
              while (rhs < body.length && td > 0) {
                const tc = body[rhs++]!;
                if (tc === '\\') rhs++;
                else if (tc === '{') td++;
                else if (tc === '}') td--;
              }
              continue;
            }
            if (c === q) q = '';
            continue;
          }
          if (body.startsWith('//', rhs)) {
            const nl = body.indexOf('\n', rhs + 2);
            rhs = nl < 0 ? body.length : nl;
            continue;
          }
          if (c === '"' || c === "'" || c === '`') { q = c; rhs++; continue; }
          if (c === '(') { p++; rhs++; continue; }
          if (c === ')') { p = Math.max(0, p - 1); rhs++; continue; }
          if (c === '{') { br++; rhs++; continue; }
          if (c === '}') { br = Math.max(0, br - 1); rhs++; continue; }
          if (c === '[') { bk++; rhs++; continue; }
          if (c === ']') { bk = Math.max(0, bk - 1); rhs++; continue; }
          if (p === 0 && br === 0 && bk === 0) {
            if (c === ';') break;
            if (c === '\n') {
              const prevNonSpace = body.slice(exprStart, rhs).trimEnd().slice(-1);
              const nextNonSpace = body.slice(rhs + 1).trimStart();
              const continues =
                prevNonSpace === '?' ||
                prevNonSpace === ':' ||
                prevNonSpace === '&' ||
                prevNonSpace === '|' ||
                prevNonSpace === '=' ||
                /^(?:[?:+]|&&|\|\|)/.test(nextNonSpace);
              if (!continues) break;
            }
          }
          rhs++;
        }
        const rhsExpr = body.slice(exprStart, rhs).trim();
        const resolvedBranches = extractStringBranchesFromExpr(rhsExpr, consts);
        if (resolvedBranches.length > 0) {
          consts.set(ident, resolvedBranches);
        }
        i = rhs + (body[rhs] === ';' ? 1 : 0);
        continue;
      }
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < body.length && /[\w$]/.test(body[end]!)) end++;
      canStartRegex = regexAllowedAfterIdent(body.slice(i, end));
      i = end;
      continue;
    }
    if (/\d/.test(ch) || ch === ')' || ch === ']') {
      canStartRegex = false;
    } else if ('([,;:=?!&|^~+-*%<>'.includes(ch)) {
      canStartRegex = true;
    }
    i++;
  }
  return consts;
}

/** Extract top-level `const` / `export const` primary string constants (legacy single-string view). */
export function extractTopLevelStringConsts(
  source: string,
  seed?: ReadonlyMap<string, string>,
  exportedOnly = false,
): Map<string, string> {
  const seedBranches = new Map<string, string[]>();
  if (seed) {
    for (const [k, v] of seed) seedBranches.set(k, [v]);
  }
  const branchesMap = extractTopLevelClassBranches(source, seedBranches, exportedOnly);
  const out = new Map<string, string>();
  for (const [k, branches] of branchesMap) {
    if (branches.length === 1) out.set(k, branches[0]!);
  }
  return out;
}

function toBranchMap(seed?: ReadonlyMap<string, string | readonly string[]>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!seed) return out;
  for (const [k, v] of seed) {
    out.set(k, typeof v === 'string' ? [v] : [...v]);
  }
  return out;
}

function extractFrontmatterClassBranches(
  frontmatter: string,
  seed?: ReadonlyMap<string, string | readonly string[]>,
): Map<string, string[]> {
  const body = frontmatter
    .replace(/^\uFEFF?---\s*\r?\n?/, '')
    .replace(/\r?\n---\s*(?:\r?\n|$)/, '');
  return extractTopLevelClassBranches(body, toBranchMap(seed), false);
}

export interface ParseHtmlOptions {
  /** Parse JS/TS client binders or SSR HTML-builder modules instead of raw HTML/Astro markup. */
  scriptModule?: boolean;
  /** Suppress EOF / unmatched tag diagnostics when parsing isolated HTML template fragments. */
  fragment?: boolean;
}

const HTML_FRAGMENT_TAG_RE = /<(?:[a-zA-Z][\w:.-]*|\$\{[^}]+\})(?=[\s/>]|$)|<\/(?:[a-zA-Z][\w:-]*|\$\{[^}]+\})\s*>/;
const CLASS_NAME_ASSIGN_RE = /\b([A-Za-z_$][\w$]*)\.className\s*=\s*(?:(['"`])([\s\S]*?)|([A-Za-z_$][\w$]*)\s*(?=[;\n\r},)]))/y;

function resolveDynamicTagName(expr: string, consts: ReadonlyMap<string, string[]>, fallback: string): string {
  const branches = extractStringBranchesFromExpr(expr, consts);
  for (const branch of branches) {
    const first = branch.trim().split(/\s+/)[0] ?? '';
    if (/^[a-zA-Z][\w:-]*$/.test(first)) return first.toLowerCase();
  }
  return fallback;
}

function findTemplateExprEnd(source: string, exprStart: number): number {
  let i = exprStart;
  let depth = 1;
  while (i < source.length && depth > 0) {
    const c = source[i++]!;
    if (c === '\\') { i++; continue; }
    if (source.startsWith('//', i - 1)) {
      const nl = source.indexOf('\n', i + 1);
      i = nl < 0 ? source.length : nl + 1;
      continue;
    }
    if (source.startsWith('/*', i - 1)) {
      const end = source.indexOf('*/', i + 1);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      i = skipJsQuotedLiteral(source, i - 1);
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}') depth--;
  }
  return depth === 0 ? i - 1 : i;
}

function preserveNewlinesAsSpaces(slice: string): string {
  return slice.replace(/[^\n]/g, ' ');
}

function collectElementVarTags(source: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const m of source.matchAll(/(?:\b(?:const|let|var)\s+)?([A-Za-z_$][\w$]*)\s*=\s*(?:document\.)?createElement\(\s*(['"])([a-zA-Z][\w:-]*)\2\s*\)/g)) {
    tags.set(m[1]!, m[3]!.toLowerCase());
  }
  return tags;
}

function isReplaceNeedleArg(source: string, litStart: number): boolean {
  let j = litStart - 1;
  while (j >= 0 && /\s/.test(source[j]!)) j--;
  if (source[j] !== '(') return false;
  const beforeParen = source.slice(Math.max(0, j - 24), j);
  return /\.\s*replace(?:All)?\s*$/.test(beforeParen);
}

interface JsHtmlChunk {
  offset: number;
  html: string;
}

function extractJsHtmlChunks(
  source: string,
  baseOffset: number,
  rangeStart: number,
  rangeEnd: number,
  moduleConsts: ReadonlyMap<string, string[]>,
  varTags: ReadonlyMap<string, string>,
  chunks: JsHtmlChunk[],
): void {
  let i = rangeStart;
  let canStartRegex = true;
  while (i < rangeEnd) {
    const ch = source[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (source.startsWith('//', i)) {
      const nl = source.indexOf('\n', i + 2);
      i = nl < 0 ? rangeEnd : Math.min(rangeEnd, nl + 1);
      continue;
    }
    if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? rangeEnd : Math.min(rangeEnd, end + 2);
      continue;
    }
    if (ch === '/' && canStartRegex) {
      i = Math.min(rangeEnd, skipJsRegexLiteral(source, i));
      canStartRegex = false;
      continue;
    }

    // Synthetic node for `<el>.className = '...'` / `` `...` `` / `CONST`
    CLASS_NAME_ASSIGN_RE.lastIndex = i;
    const clsAssign = CLASS_NAME_ASSIGN_RE.exec(source);
    if (clsAssign && i < rangeEnd) {
      const varName = clsAssign[1]!;
      const quote = clsAssign[2];
      const tag = varTags.get(varName) ?? (/^(?:btn|button|badge|label|span|a|link|input|select|textarea|table|tr|td|th|ul|li|p|nav|header|footer|main|section|article|aside|form|dialog)$/i.test(varName) ? varName.toLowerCase().replace(/^btn$/, 'button').replace(/^link$/, 'a') : 'div');
      if (quote) {
        const litStart = i + clsAssign[0].length - clsAssign[3]!.length - 1;
        const litEnd = Math.min(rangeEnd, skipJsQuotedLiteral(source, litStart));
        const rawInner = source.slice(litStart + 1, litEnd > litStart + 1 && source[litEnd - 1] === quote ? litEnd - 1 : litEnd);
        if (quote === '`' && rawInner.includes('${')) {
          chunks.push({ offset: baseOffset + i, html: `<${tag} class={\`${rawInner}\`} />` });
        } else {
          chunks.push({ offset: baseOffset + i, html: `<${tag} class="${rawInner.replace(/"/g, '&quot;')}" />` });
        }
        i = litEnd;
        canStartRegex = false;
        continue;
      } else if (clsAssign[4]) {
        chunks.push({ offset: baseOffset + i, html: `<${tag} class={${clsAssign[4]}} />` });
        i += clsAssign[0].length;
        canStartRegex = false;
        continue;
      }
    }

    if (ch === '"' || ch === "'") {
      const litEnd = Math.min(rangeEnd, skipJsQuotedLiteral(source, i));
      const inner = source.slice(i + 1, litEnd > i + 1 && source[litEnd - 1] === ch ? litEnd - 1 : litEnd);
      if (HTML_FRAGMENT_TAG_RE.test(inner) && !isReplaceNeedleArg(source, i)) {
        chunks.push({ offset: baseOffset + i + 1, html: unescapeJsHtml(inner) });
      }
      i = litEnd;
      canStartRegex = false;
      continue;
    }

    if (ch === '`') {
      const litEnd = Math.min(rangeEnd, skipJsQuotedLiteral(source, i));
      const closeIdx = litEnd > i + 1 && source[litEnd - 1] === '`' ? litEnd - 1 : litEnd;
      if (!isReplaceNeedleArg(source, i)) {
        let out = '';
        let k = i + 1;
        let inTag = false;
        let attrQuote = '';
        let hasHtml = false;
        while (k < closeIdx) {
          const tc = source[k]!;
          if (tc === '$' && source[k + 1] === '{') {
            const exprStart = k + 2;
            const exprEnd = Math.min(closeIdx, findTemplateExprEnd(source, exprStart));
            const expr = source.slice(exprStart, exprEnd);
            const rawExprSlice = source.slice(k, exprEnd < closeIdx ? exprEnd + 1 : exprEnd);
            const isDynTagName =
              inTag &&
              !attrQuote &&
              k > i + 1 &&
              (source[k - 1] === '<' || (source[k - 1] === '/' && source[k - 2] === '<'));
            if (isDynTagName || (inTag && attrQuote)) {
              out += rawExprSlice;
            } else if (HTML_FRAGMENT_TAG_RE.test(expr) || expr.includes('`')) {
              out += preserveNewlinesAsSpaces(rawExprSlice);
              extractJsHtmlChunks(source, baseOffset, exprStart, exprEnd, moduleConsts, varTags, chunks);
            } else if (expr.includes('<') || expr.includes('"') || expr.includes("'")) {
              out += '_' + preserveNewlinesAsSpaces(rawExprSlice).slice(1);
            } else {
              out += rawExprSlice;
            }
            k = exprEnd < closeIdx ? exprEnd + 1 : exprEnd;
            continue;
          }
          if (tc === '\\' && k + 1 < closeIdx) {
            out += tc + source[k + 1]!;
            k += 2;
            continue;
          }
          if (!inTag && tc === '<') {
            if (/[a-zA-Z/!]/.test(source[k + 1] ?? '')) {
              inTag = true;
              hasHtml = true;
            } else if (source[k + 1] === '$' && source[k + 2] === '{') {
              const exprEnd = Math.min(closeIdx, findTemplateExprEnd(source, k + 3));
              if (/[\s/>]/.test(source[exprEnd + 1] ?? '')) {
                inTag = true;
                hasHtml = true;
              }
            }
          } else if (inTag) {
            if (attrQuote) {
              if (tc === attrQuote) attrQuote = '';
            } else if (tc === '"' || tc === "'") {
              attrQuote = tc;
            } else if (tc === '>') {
              inTag = false;
            }
          }
          out += tc;
          k++;
        }
        if (hasHtml && HTML_FRAGMENT_TAG_RE.test(out)) {
          chunks.push({ offset: baseOffset + i + 1, html: unescapeJsHtml(out) });
        }
      }
      i = litEnd;
      canStartRegex = false;
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < rangeEnd && /[\w$]/.test(source[end]!)) end++;
      canStartRegex = regexAllowedAfterIdent(source.slice(i, end));
      i = end;
      continue;
    }
    if (/\d/.test(ch) || ch === ')' || ch === ']' || ch === '}') {
      canStartRegex = ch === '}';
    } else if ('([,{;:?!&|^~+-*%<>'.includes(ch)) {
      canStartRegex = true;
    }
    i++;
  }
}

/** Same-length unescape of HTML held in a JS string; nested quotes can add spaces inside a value. */
function unescapeJsHtml(html: string): string {
  return html.replace(/=\\(["'])/g, '= $1').replace(/\\(["'])/g, '$1 ').replaceAll('<\\/', '</ ');
}

function parseJsModuleHtml(
  code: string,
  externalConsts?: ReadonlyMap<string, string | readonly string[]>,
): ParseResult {
  const lineStarts = buildLineStarts(code);
  const seedBranches = toBranchMap(externalConsts);
  const moduleConsts = extractTopLevelClassBranches(code, seedBranches, false, true);
  const varTags = collectElementVarTags(code);
  const chunks: JsHtmlChunk[] = [];
  extractJsHtmlChunks(code, 0, 0, code.length, moduleConsts, varTags, chunks);
  chunks.sort((a, b) => a.offset - b.offset);

  const nodes: HtmlNode[] = [];
  const diagnostics: ParseDiagnostic[] = [];
  for (const chunk of chunks) {
    const line = lineAt(lineStarts, chunk.offset);
    const col = columnAt(lineStarts, chunk.offset, line);
    const padded = `${'\n'.repeat(line - 1)}${' '.repeat(col - 1)}${chunk.html}`;
    const frag = parseHtmlWithDiagnostics(padded, moduleConsts, { fragment: true });
    const indexOffset = nodes.length;
    for (const node of frag.nodes) {
      nodes.push({
        ...node,
        index: node.index + indexOffset,
        parent: node.parent === null ? null : node.parent + indexOffset,
      });
    }
    for (const d of frag.diagnostics) {
      diagnostics.push(d);
    }
  }
  return { nodes, diagnostics };
}

/** A bounded HTML lexer, not an Astro compiler or browser DOM implementation. */
export function parseHtml(
  code: string,
  externalConsts?: ReadonlyMap<string, string | readonly string[]>,
  options?: ParseHtmlOptions,
): HtmlNode[] {
  return parseHtmlWithDiagnostics(code, externalConsts, options).nodes;
}

/**
 * Parse HTML with detailed diagnostics for malformed input.
 * Returns both nodes and diagnostic information including line/column positions.
 * This is a bounded static tree parser, not a full AST or browser DOM implementation.
 */
export function parseHtmlWithDiagnostics(
  code: string,
  externalConsts?: ReadonlyMap<string, string | readonly string[]>,
  options?: ParseHtmlOptions,
): ParseResult {
  if (options?.scriptModule) {
    return parseJsModuleHtml(code, externalConsts);
  }
  const nodes: HtmlNode[] = [];
  const diagnostics: ParseDiagnostic[] = [];
  const stack: number[] = [];
  const nodeOffsets: number[] = [];
  const lineStarts = buildLineStarts(code);
  const lastPhpClose = code.lastIndexOf('?>');
  const lastCommentClose = code.lastIndexOf('*/');
  // One scan that finds no end is enough: later blocks then end at the first "?>", so hostile input stays linear.
  let phpUnbalanced = false;
  // A closing tag in an HTML comment closes nothing. The slice ends at the last "-->", so the regex stays linear.
  let uncommented: string | undefined;
  const closingTags = new Map<string, number>();
  const lastClosingTag = (name: string): number => {
    let at = closingTags.get(name);
    if (at === undefined) {
      const commentsEnd = code.lastIndexOf('-->') + 3;
      uncommented ??= code.slice(0, commentsEnd).replace(/<!--[\s\S]*?-->/g, comment => ' '.repeat(comment.length)) + code.slice(commentsEnd);
      closingTags.set(name, (at = uncommented.lastIndexOf(`</${name}>`)));
    }
    return at;
  };
  let cursor = 0;
  const fm = /^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/.exec(code);
  const frontmatterConsts = fm
    ? extractFrontmatterClassBranches(fm[0], externalConsts)
    : toBranchMap(externalConsts);
  if (fm) {
    cursor = fm[0].length;
  }

  const appendParentText = (slice: string) => {
    const parentIdx = stack.at(-1);
    if (parentIdx !== undefined && slice.length > 0) {
      const parentNode = nodes[parentIdx]!;
      parentNode.textContent = (parentNode.textContent ?? '') + slice;
    }
  };

  const addDiagnostic = (code: string, severity: 'error' | 'warning', message: string, position: number) => {
    const line = lineAt(lineStarts, position);
    diagnostics.push({
      code,
      severity,
      message,
      line,
      column: columnAt(lineStarts, position, line),
    });
  };
  while (cursor < code.length) {
    const start = code.indexOf('<', cursor);
    if (start < 0) {
      appendParentText(code.slice(cursor));
      break;
    }
    if (start > cursor) {
      appendParentText(code.slice(cursor, start));
    }
    if (code.startsWith('<>', start)) {
      cursor = start + 2;
      continue;
    }
    const closeFrag = /^<\s*\/\s*>/.exec(code.slice(start, start + 16));
    if (closeFrag) {
      cursor = start + closeFrag[0].length;
      continue;
    }
    if (!/^[a-zA-Z/!?]/.test(code[start + 1] ?? '') && !/^[^\s<>{};&|]+>/.test(code.slice(start + 1, start + 64))) {
      appendParentText('<');
      cursor = start + 1;
      continue;
    }
    if (code.startsWith('<!--', start)) {
      const end = code.indexOf('-->', start + 4);
      if (end < 0) {
        if (!options?.fragment) {
          addDiagnostic('unclosed-comment', 'error', 'Unclosed HTML comment <!-- found at end of input; the rest of the input was not audited', start);
        }
        cursor = code.length;
        continue;
      }
      cursor = end + 3;
      continue;
    }
    if (code.startsWith('<?', start)) {
      const end = code.indexOf('?>', start + 2);
      cursor = end < 0 ? code.length : end + 2;
      continue;
    }
    if (code.startsWith('<![CDATA[', start)) {
      const end = code.indexOf(']]>', start + 9);
      const innerEnd = end < 0 ? code.length : end;
      appendParentText(code.slice(start + 9, innerEnd));
      cursor = end < 0 ? code.length : end + 3;
      continue;
    }
    if (/^<!doctype\b/i.test(code.slice(start))) {
      const end = code.indexOf('>', start + 2);
      if (end < 0) {
        addDiagnostic('unclosed-declaration', 'warning', 'Unclosed doctype declaration', start);
        break;
      }
      cursor = end + 1;
      continue;
    }
    let end = start + 1;
    let quote = '';
    let braces = 0;
    // PHP blocks and comments in braces are cut out of the tag: their quotes and ">" are not markup.
    let cut = '';
    let copied = start + 1;
    for (; end < code.length; end++) {
      const char = code[end]!;
      const isPhp = char === '<' && !(quote && braces) && (code.startsWith('<?php', end) || code.startsWith('<?=', end)) && end + 2 <= lastPhpClose;
      // Regexes and paths (/[^/*]/, src/*) hold "/*" too: a comment follows a space or plain punctuation.
      const isComment = braces > 0 && !quote && char === '/' && code[end + 1] === '*' && /[\s{}(),;:=]/.test(code[end - 1]!) && end + 2 <= lastCommentClose;
      // shortcut: no JS parsing here, so rare regexes and JSX text can still pass for comments; use a real tokenizer if that bites.
      // "//" is also text in JSX and templates: only one that starts a line or follows ";", "{" or "," is a comment.
      const isLineComment = braces > 0 && !quote && char === '/' && code[end + 1] === '/' && end < lineStarts.at(-1)! && /[\n;{,][ \t]*$/.test(code.slice(Math.max(0, end - 200), end));
      if (isLineComment) {
        cut += code.slice(copied, end);
        copied = code.indexOf('\n', end);
        end = copied - 1;
        continue;
      }
      if (isPhp || isComment) {
        let close = isPhp && !phpUnbalanced ? phpBlockEnd(code, end + 2) : -1;
        if (close < 0) {
          phpUnbalanced ||= isPhp;
          close = code.indexOf(isPhp ? '?>' : '*/', end + 2);
        }
        cut += code.slice(copied, end) + (isPhp ? '{dynamic}' : ' ');
        copied = close + 2;
        end = close + 1;
        continue;
      }
      if (quote) {
        if (char === quote && (!braces || code[end - 1] !== '\\')) quote = '';
      } else if (char === '"' || char === "'" || (braces && char === '`')) quote = char;
      else if (char === '{') braces++;
      else if (char === '}') braces = Math.max(0, braces - 1);
      else if (char === '>' && !braces) break;
    }
    if (end >= code.length) {
      if (!options?.fragment) {
        addDiagnostic('unclosed-tag', 'error', 'Unclosed tag found at end of input; the rest of the input was not audited', start);
      }
      break;
    }
    const raw = cut + code.slice(copied, end);
    cursor = end + 1;
    const closing = /^\s*\/\s*(?:([\w:-]+)|\$\{([\s\S]+)\})/.exec(raw);
    if (closing) {
      let tag: string;
      if (closing[1]) {
        tag = closing[1].toLowerCase();
      } else {
        const rawExpr = closing[2]!;
        const exprEnd = findTemplateExprEnd(rawExpr, 0);
        const fallback = stack.length > 0 ? nodes[stack[stack.length - 1]!]!.tag : 'x-dynamic';
        tag = resolveDynamicTagName(rawExpr.slice(0, exprEnd), frontmatterConsts, fallback);
      }
      let found = false;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (nodes[stack[i]!]!.tag === tag) {
          if (!options?.fragment) {
            for (let unclosed = stack.length - 1; unclosed > i; unclosed--) {
              const nodeIndex = stack[unclosed]!;
              const node = nodes[nodeIndex]!;
              addDiagnostic(
                'unclosed-tag',
                'warning',
                `Unclosed tag <${node.tag}> before closing </${tag}>`,
                nodeOffsets[nodeIndex]!,
              );
            }
          }
          stack.length = i;
          found = true;
          break;
        }
      }
      if (!found && !options?.fragment) {
        addDiagnostic('unmatched-closing-tag', 'warning', `Closing tag </${tag}> has no matching opening tag`, start);
      }
      continue;
    }
    let tag: string;
    let at: number;
    let dynamic = false;
    const opening = /^\s*([a-zA-Z][\w:.-]*)/.exec(raw);
    if (opening) {
      tag = opening[1]!.toLowerCase();
      at = opening[0].length;
    } else {
      const dynOpen = /^\s*\$\{/.exec(raw);
      if (!dynOpen) {
        addDiagnostic('invalid-tag-name', 'warning', 'Invalid or malformed tag name', start);
        continue;
      }
      const exprStart = dynOpen[0].length;
      const exprEnd = findTemplateExprEnd(raw, exprStart);
      tag = resolveDynamicTagName(raw.slice(exprStart, exprEnd), frontmatterConsts, 'div');
      dynamic = true;
      at = exprEnd < raw.length ? exprEnd + 1 : exprEnd;
    }
    const attrs: Record<string, string> = Object.create(null) as Record<string, string>;
    let resolvedDynamicClassBranches: string[] = [];
    let resolvedClassListBranches: string[] = [];
    while (at < raw.length) {
      while (/\s|\//.test(raw[at] ?? '') && at < raw.length) at++;
      if (at >= raw.length) break;
      if (raw[at] === '{') {
        dynamic = true;
        let depth = 1; let q = ''; at++;
        while (at < raw.length && depth) {
          const c = raw[at++]!;
          if (q) { if (c === q && raw[at - 2] !== '\\') q = ''; }
          else if ('"\'`'.includes(c)) q = c;
          else if (c === '{') depth++;
          else if (c === '}') depth--;
        }
        continue;
      }
      const name = /^[^\s=/>]+/.exec(raw.slice(at));
      if (!name) { at++; continue; }
      const key = name[0].toLowerCase(); at += name[0].length;
      while (/\s/.test(raw[at] ?? '') && at < raw.length) at++;
      let value = '';
      if (raw[at] === '=') {
        at++;
        while (/\s/.test(raw[at] ?? '') && at < raw.length) at++;
        if (raw[at] === '"' || raw[at] === "'") {
          const q = raw[at++]!; const valueStart = at;
          while (at < raw.length && raw[at] !== q) at++;
          value = raw.slice(valueStart, at); at++;
        } else if (raw[at] === '{') {
          dynamic = true;
          const exprStart = at + 1;
          let depth = 1;
          let q = '';
          at++;
          while (at < raw.length && depth) {
            const c = raw[at++]!;
            if (q) {
              if (c === q && raw[at - 2] !== '\\') q = '';
            } else if ('"\'`'.includes(c)) q = c;
            else if (c === '{') depth++;
            else if (c === '}') depth--;
          }
          if (key === 'class' || key === 'class:list') {
            const exprEnd = depth === 0 ? at - 1 : at;
            const extracted = extractStringBranchesFromExpr(raw.slice(exprStart, exprEnd), frontmatterConsts);
            if (key === 'class') {
              resolvedDynamicClassBranches = extracted;
            } else {
              resolvedClassListBranches = extracted;
            }
          }
          value = '{dynamic}';
        } else {
          const match = /^[^\s>]+/.exec(raw.slice(at));
          value = match?.[0] ?? ''; at += value.length;
        }
      }
      attrs[key] = value;
    }
    const line = lineAt(lineStarts, start);
    const literalClass = (attrs.class ?? '').replaceAll('{dynamic}', ' ');
    const rawStaticClass = literalClass.startsWith('{') ? '' : literalClass;
    const templateAttrBranches = rawStaticClass.includes('${')
      ? expandTemplateLiteralBranches(rawStaticClass, frontmatterConsts)
      : null;
    if (templateAttrBranches) {
      dynamic = true;
      resolvedDynamicClassBranches =
        resolvedDynamicClassBranches.length > 0
          ? [...templateAttrBranches, ...resolvedDynamicClassBranches]
          : templateAttrBranches;
    }
    const staticClasses = templateAttrBranches
      ? []
      : rawStaticClass.split(/\s+/).filter(Boolean);
    const primaryClassParts = resolvedDynamicClassBranches[0]?.split(/\s+/).filter(Boolean) ?? [];
    const primaryListParts = resolvedClassListBranches[0]?.split(/\s+/).filter(Boolean) ?? [];
    const classes = [...staticClasses, ...primaryClassParts, ...primaryListParts];
    const allClassBranches: string[][] = [];
    if (resolvedDynamicClassBranches.length > 1 || resolvedClassListBranches.length > 1) {
      const classOptions = resolvedDynamicClassBranches.length > 0 ? resolvedDynamicClassBranches : [''];
      const listOptions = resolvedClassListBranches.length > 0 ? resolvedClassListBranches : [''];
      for (const cOpt of classOptions) {
        for (const lOpt of listOptions) {
          const branchClasses = [
            ...staticClasses,
            ...cOpt.split(/\s+/).filter(Boolean),
            ...lOpt.split(/\s+/).filter(Boolean),
          ];
          allClassBranches.push(branchClasses);
          if (allClassBranches.length >= MAX_CLASS_BRANCHES) break;
        }
        if (allClassBranches.length >= MAX_CLASS_BRANCHES) break;
      }
    }
    const node: HtmlNode = {
      tag,
      attrs,
      classes,
      ...(allClassBranches.length > 1 ? { classBranches: allClassBranches } : {}),
      parent: stack.at(-1) ?? null,
      index: nodes.length,
      line,
      column: columnAt(lineStarts, start, line),
      dynamic,
    };
    nodes.push(node);
    nodeOffsets.push(start);
    // A trailing slash of an unquoted value (href=/lt/) does not close the tag; components are never void.
    const isSelfClosing = /\/\s*$/.test(raw) && !/=[^\s"'{}=]*\/\s*$/.test(raw);
    // <Link>...</Link> is a component; <Br> or <Img> without a closing tag is the void element.
    const isComponent = VOID.has(tag) && /^[A-Z][a-z]/.test(opening?.[1] ?? '') && lastClosingTag(opening![1]!) > start;
    if (tag === 'script' || tag === 'style') {
      if (isSelfClosing) {
        node.content = '';
      } else {
        const close = new RegExp('</\\s*' + tag + '\\s*>', 'ig');
        close.lastIndex = cursor;
        const match = close.exec(code);
        if (!match && !options?.fragment) {
          addDiagnostic('unclosed-tag', 'error', `Unclosed <${tag}> tag found at end of input; the rest of the input was not audited`, start);
        }
        node.content = code.slice(cursor, match?.index ?? code.length);
        cursor = match ? close.lastIndex : code.length;
      }
    } else if ((isComponent || !VOID.has(tag)) && !isSelfClosing) {
      // Browsers cap tree depth too; unbounded nesting makes every ancestor walk quadratic.
      if (stack.length < 512) stack.push(node.index);
    }
  }

  // Report unclosed tags
  if (!options?.fragment) {
    for (const nodeIndex of stack) {
      const node = nodes[nodeIndex]!;
      addDiagnostic('unclosed-tag', 'warning', `Unclosed tag <${node.tag}>`, nodeOffsets[nodeIndex]!);
    }
  }

  return { nodes, diagnostics };
}

/** Extract actual literal import declarations/calls while ignoring strings and comments. */
export function scriptImports(source: string): string[] {
  const imports: string[] = [];
  let at = 0;
  while (at < source.length) {
    if (source.startsWith('//', at)) { const end = source.indexOf('\n', at + 2); at = end < 0 ? source.length : end + 1; continue; }
    if (source.startsWith('/*', at)) { const end = source.indexOf('*/', at + 2); at = end < 0 ? source.length : end + 2; continue; }
    if ('"\'`'.includes(source[at]!)) {
      const quote = source[at++]!;
      while (at < source.length) { if (source[at++] === '\\') at++; else if (source[at - 1] === quote) break; }
      continue;
    }
    if (source.startsWith('import', at) && !/[\w$.]/.test(source[at - 1] ?? '') && !/[\w$]/.test(source[at + 6] ?? '')) {
      const rest = source.slice(at);
      const match = /^import\s*(?:\(\s*)?(['"])([^'"\r\n]+)\1/.exec(rest)
        ?? /^import\s+(?!type\b)[\w$*{},\s]+\sfrom\s*(['"])([^'"\r\n]+)\1/.exec(rest);
      if (match) { imports.push(match[2]!); at += match[0].length; continue; }
    }
    at++;
  }
  return imports;
}
