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

/** Expand static segments and `${knownConst}` interpolations inside a template literal body. */
function expandTemplateLiteral(inner: string, consts: ReadonlyMap<string, string>): string {
  let out = '';
  let i = 0;
  while (i < inner.length) {
    const ch = inner[i]!;
    if (ch === '\\' && i + 1 < inner.length) {
      out += inner[i + 1]!;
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
      if (/^[A-Za-z_$][\w$]*$/.test(expr) && consts.has(expr)) {
        out += ` ${consts.get(expr)!} `;
      } else {
        out += ' ';
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Extract top-level `const` / `export const` string constants from Astro frontmatter or JS/TS modules. */
export function extractTopLevelStringConsts(
  source: string,
  seed?: ReadonlyMap<string, string>,
  exportedOnly = false,
): Map<string, string> {
  const consts = new Map<string, string>(seed);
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
        const quote = body[rhs];
        if (quote === '"' || quote === "'" || quote === '`') {
          rhs++;
          const litStart = rhs;
          while (rhs < body.length) {
            const c = body[rhs++]!;
            if (c === '\\') { rhs++; continue; }
            if (quote === '`' && c === '$' && body[rhs] === '{') {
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
            if (c === quote) break;
          }
          const inner = body[rhs - 1] === quote ? body.slice(litStart, rhs - 1) : body.slice(litStart);
          const resolved = quote === '`' ? expandTemplateLiteral(inner, consts) : inner;
          if (/^(?:\s+as\s+const)?\s*(?:;|\r?\n|$|\/\/)/.test(body.slice(rhs))) {
            consts.set(ident, resolved);
          }
          i = rhs;
          continue;
        }
        const aliasMatch = /^([A-Za-z_$][\w$]*)(?:\s+as\s+const)?\s*(?:;|\r?\n|$|\/\/)/.exec(body.slice(rhs));
        if (aliasMatch && consts.has(aliasMatch[1]!)) {
          consts.set(ident, consts.get(aliasMatch[1]!)!);
          i = rhs + aliasMatch[0].length;
          continue;
        }
      }
    }
    i++;
  }
  return consts;
}

function extractFrontmatterStringConsts(frontmatter: string, seed?: ReadonlyMap<string, string>): Map<string, string> {
  const body = frontmatter
    .replace(/^\uFEFF?---\s*\r?\n?/, '')
    .replace(/\r?\n---\s*(?:\r?\n|$)/, '');
  return extractTopLevelStringConsts(body, seed, false);
}

/** Resolve an Astro `class={...}` expression using extracted frontmatter string constants. */
function resolveBraceClassExpr(exprRaw: string, consts: ReadonlyMap<string, string>): string {
  const expr = exprRaw.trim().replace(/\s+as\s+const$/i, '').trim();
  if (!expr) return '';
  if (/^[A-Za-z_$][\w$]*$/.test(expr)) {
    return consts.get(expr) ?? '';
  }
  if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
    return expr.slice(1, -1);
  }
  if (expr.startsWith('`') && expr.endsWith('`')) {
    return expandTemplateLiteral(expr.slice(1, -1), consts);
  }
  return '';
}

/** A bounded HTML lexer, not an Astro compiler or browser DOM implementation. */
export function parseHtml(code: string, externalConsts?: ReadonlyMap<string, string>): HtmlNode[] {
  return parseHtmlWithDiagnostics(code, externalConsts).nodes;
}

/**
 * Parse HTML with detailed diagnostics for malformed input.
 * Returns both nodes and diagnostic information including line/column positions.
 * This is a bounded static tree parser, not a full AST or browser DOM implementation.
 */
export function parseHtmlWithDiagnostics(code: string, externalConsts?: ReadonlyMap<string, string>): ParseResult {
  const nodes: HtmlNode[] = [];
  const diagnostics: ParseDiagnostic[] = [];
  const stack: number[] = [];
  const nodeOffsets: number[] = [];
  const lineStarts = buildLineStarts(code);
  let cursor = 0;
  const fm = /^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/.exec(code);
  const frontmatterConsts = fm
    ? extractFrontmatterStringConsts(fm[0], externalConsts)
    : new Map<string, string>(externalConsts);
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
    let resolvedDynamicClass = '';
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
          if (key === 'class') {
            const exprEnd = depth === 0 ? at - 1 : at;
            resolvedDynamicClass = resolveBraceClassExpr(raw.slice(exprStart, exprEnd), frontmatterConsts);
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
    const classSource = attrs.class && !attrs.class.startsWith('{') ? attrs.class : resolvedDynamicClass;
    const node: HtmlNode = {
      tag,
      attrs,
      classes: classSource.split(/\s+/).filter(Boolean),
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
