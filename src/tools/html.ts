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

/** Extract top-level `const` / `export const` class expression branches from frontmatter or TS/JS modules. */
export function extractTopLevelClassBranches(
  source: string,
  seed?: ReadonlyMap<string, string[]>,
  exportedOnly = false,
): Map<string, string[]> {
  const consts = new Map<string, string[]>(seed);
  const body = source;
  let i = 0;
  let braceDepth = 0;
  while (i < body.length) {
    const ch = body[i]!;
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
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch;
      i++;
      while (i < body.length) {
        const c = body[i++]!;
        if (c === '\\') { i++; continue; }
        if (q === '`' && c === '$' && body[i] === '{') {
          i++;
          let td = 1;
          while (i < body.length && td > 0) {
            const tc = body[i++]!;
            if (tc === '\\') i++;
            else if (tc === '{') td++;
            else if (tc === '}') td--;
          }
          continue;
        }
        if (c === q) break;
      }
      continue;
    }
    if (ch === '{') { braceDepth++; i++; continue; }
    if (ch === '}') { braceDepth = Math.max(0, braceDepth - 1); i++; continue; }

    const atExport = body.startsWith('export', i) && !/[\w$.]/.test(body[i - 1] ?? '') && !/[\w$]/.test(body[i + 6] ?? '');
    const atConst = !exportedOnly && body.startsWith('const', i) && !/[\w$.]/.test(body[i - 1] ?? '') && !/[\w$]/.test(body[i + 5] ?? '');
    if (braceDepth === 0 && (atExport || atConst)) {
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

/** A bounded HTML lexer, not an Astro compiler or browser DOM implementation. */
export function parseHtml(
  code: string,
  externalConsts?: ReadonlyMap<string, string | readonly string[]>,
): HtmlNode[] {
  return parseHtmlWithDiagnostics(code, externalConsts).nodes;
}

/**
 * Parse HTML with detailed diagnostics for malformed input.
 * Returns both nodes and diagnostic information including line/column positions.
 * This is a bounded static tree parser, not a full AST or browser DOM implementation.
 */
export function parseHtmlWithDiagnostics(
  code: string,
  externalConsts?: ReadonlyMap<string, string | readonly string[]>,
): ParseResult {
  const nodes: HtmlNode[] = [];
  const diagnostics: ParseDiagnostic[] = [];
  const stack: number[] = [];
  const nodeOffsets: number[] = [];
  const lineStarts = buildLineStarts(code);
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
    for (; end < code.length; end++) {
      const char = code[end]!;
      if (quote) {
        if (char === quote && (!braces || code[end - 1] !== '\\')) quote = '';
      } else if (char === '"' || char === "'" || (braces && char === '`')) quote = char;
      else if (char === '{') braces++;
      else if (char === '}') braces = Math.max(0, braces - 1);
      else if (char === '>' && !braces) break;
    }
    if (end >= code.length) {
      addDiagnostic('unclosed-tag', 'warning', 'Unclosed tag found at end of input', start);
      break;
    }
    const raw = code.slice(start + 1, end);
    cursor = end + 1;
    const closing = /^\s*\/\s*([\w:-]+)/.exec(raw);
    if (closing) {
      const tag = closing[1]!.toLowerCase();
      let found = false;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (nodes[stack[i]!]!.tag === tag) {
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
          stack.length = i;
          found = true;
          break;
        }
      }
      if (!found) {
        addDiagnostic('unmatched-closing-tag', 'warning', `Closing tag </${tag}> has no matching opening tag`, start);
      }
      continue;
    }
    const opening = /^\s*([a-zA-Z][\w:.-]*)/.exec(raw);
    if (!opening) {
      addDiagnostic('invalid-tag-name', 'warning', 'Invalid or malformed tag name', start);
      continue;
    }
    const tag = opening[1]!.toLowerCase();
    const attrs: Record<string, string> = Object.create(null) as Record<string, string>;
    let dynamic = false;
    let resolvedDynamicClassBranches: string[] = [];
    let resolvedClassListBranches: string[] = [];
    let at = opening[0].length;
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
    const staticClasses = (attrs.class && !attrs.class.startsWith('{') ? attrs.class : '').split(/\s+/).filter(Boolean);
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
    const isSelfClosing = /\/\s*$/.test(raw);
    if (tag === 'script' || tag === 'style') {
      if (isSelfClosing) {
        node.content = '';
      } else {
        const close = new RegExp('</\\s*' + tag + '\\s*>', 'ig');
        close.lastIndex = cursor;
        const match = close.exec(code);
        node.content = code.slice(cursor, match?.index ?? code.length);
        cursor = match ? close.lastIndex : code.length;
      }
    } else if (!VOID.has(tag) && !isSelfClosing) stack.push(node.index);
  }

  // Report unclosed tags
  for (const nodeIndex of stack) {
    const node = nodes[nodeIndex]!;
    addDiagnostic('unclosed-tag', 'warning', `Unclosed tag <${node.tag}>`, nodeOffsets[nodeIndex]!);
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
