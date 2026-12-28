/**
 * Unknown-id and Poka-Yoke suggestion helpers: Levenshtein ranking and "Did you mean" errors.
 */

export function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0) as number[]);
  for (let i = 0; i < rows; i++) matrix[i]![0] = i;
  for (let j = 0; j < cols; j++) matrix[0]![j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );
    }
  }
  return matrix[a.length]![b.length]!;
}

/** Nearest ids by Levenshtein distance with prefix/substring bonus. */
export function suggestIds(target: string, ids: readonly string[], max = 3): string[] {
  const needle = target.toLowerCase();
  return ids
    .map((id) => {
      const lower = id.toLowerCase();
      let rank = levenshtein(needle, lower);
      if (lower.startsWith(needle) || needle.startsWith(lower)) rank -= 3;
      else if (lower.includes(needle) || needle.includes(lower)) rank -= 2;
      return { id, rank };
    })
    .sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
    .slice(0, max)
    .map((x) => x.id);
}

export function unknownParamError(
  toolName: string,
  param: string,
  validParams: readonly string[],
): string {
  const suggestions = suggestIds(param, validParams, 1);
  const candidate = suggestions[0];
  let alt = '';
  if (candidate && candidate !== param) {
    const a = param.toLowerCase();
    const b = candidate.toLowerCase();
    const dist = levenshtein(a, b);
    const maxDist = Math.max(2, Math.floor(Math.min(a.length, b.length) / 2));
    const isAffix =
      Math.min(a.length, b.length) >= 2 &&
      (a.startsWith(b) || b.startsWith(a) || a.includes(b) || b.includes(a));
    if (dist <= maxDist || isAffix) {
      alt = ` Did you mean "${candidate}"?`;
    }
  }
  const valid =
    validParams.length > 0 ? ` Valid parameters: ${validParams.join(', ')}.` : '';
  return `Unknown parameter "${param}" for ${toolName}.${alt}${valid}`;
}
