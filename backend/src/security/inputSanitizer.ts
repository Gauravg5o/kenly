function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnsafeMongoKey(key: string): boolean {
  return key.startsWith('$') || key.includes('.');
}

// Strips MongoDB operator keys recursively so untrusted query/body objects cannot inject operators.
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
