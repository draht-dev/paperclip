import { z } from "zod";

export function normalizeEscapedLineBreaks(value: string): string {
  // Recover legacy single-line payloads that encoded their own line breaks.
  // A real multiline body already has decoded transport newlines; decoding
  // it again corrupts literal escapes in JSON, code, paths and agent prompts.
  if (/[\r\n]/.test(value)) return value;
  return value
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n");
}

export const multilineTextSchema = z.string().transform(normalizeEscapedLineBreaks);

// Zod counts code points. Keep maxLength in generated schemas and enforce
// the existing JavaScript string.length limit after any normalization.
export function withUtf16Limit(schema: z.ZodString, limit: number) {
  return schema
    .max(limit, { abort: true })
    .refine((value) => value.length <= limit, `Text exceeds ${limit} UTF-16 code units`);
}

export const DOCUMENT_BODY_MAX_LENGTH = 524_288;
export const documentBodySchema = withUtf16Limit(z.string(), DOCUMENT_BODY_MAX_LENGTH);
