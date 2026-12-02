function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnsafeMongoKey(key: string): boolean {
  return key.startsWith('$') || key.includes('.');
}

// Prevents NoSQL operator injection via $ operators or dotted paths in untrusted payloads.
export function sanitizeInputValue(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeInputValue(item));
  }
  if (!isPlainRecord(input)) {
    return input;
  }

  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (isUnsafeMongoKey(key)) {
      continue;
    }
    cleaned[key] = sanitizeInputValue(value);
  }
  return cleaned;
}
