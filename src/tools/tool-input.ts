import { z, type ZodType } from 'zod';
import { unknownParamError } from './suggest.js';

/** Top-level keys accepted by a Zod object schema (unwrap optional/default). */
export function objectParamKeys(schema: ZodType): string[] {
  if (schema instanceof z.ZodObject) {
    return Object.keys(schema.shape);
  }
  if (schema instanceof z.ZodOptional) {
    return objectParamKeys(schema.unwrap() as ZodType);
  }
  if (schema instanceof z.ZodDefault) {
    return objectParamKeys(schema.removeDefault() as ZodType);
  }
  return [];
}

export function formatToolInputError(toolName: string, schema: ZodType, err: z.ZodError): string {
  const valid = objectParamKeys(schema).sort();
  const parts: string[] = [];
  for (const issue of err.issues) {
    if (issue.code === 'unrecognized_keys') {
      const keys = (issue as z.ZodIssue & { keys?: string[] }).keys ?? [];
      for (const key of keys) {
        // A nested key has nothing to do with the top-level list.
        parts.push(issue.path.length > 0 ? `${issue.path.join('.')}: unknown key "${key}"` : unknownParamError(toolName, key, valid));
      }
      continue;
    }
    parts.push(`${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  return parts.join('; ');
}

export type ParseToolInputResult =
  | { ok: true; data: unknown }
  | { ok: false; text: string };

export function parseToolInput(toolName: string, schema: ZodType, raw: unknown): ParseToolInputResult {
  const result = schema.safeParse(raw ?? {});
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, text: formatToolInputError(toolName, schema, result.error) };
}
