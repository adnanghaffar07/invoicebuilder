// Text read from PDFs (or sent by users) can contain characters Postgres refuses:
// NUL (\u0000), other control characters and unpaired surrogates. They make
// Postgres fail with "unsupported Unicode escape sequence". Clean everything
// before it is stored.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F￾￿]/g;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function cleanText(s: string): string {
  return s.normalize("NFKC").replace(LONE_SURROGATE, "").replace(CONTROL, "");
}

/** Recursively clean every string in a JSON-like value. */
export function deepClean<T>(value: T): T {
  if (typeof value === "string") return cleanText(value) as T;
  if (Array.isArray(value)) return value.map((v) => deepClean(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[cleanText(k)] = deepClean(v);
    return out as T;
  }
  return value;
}
