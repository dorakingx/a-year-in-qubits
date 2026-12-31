// Canonical JSON for the time capsule: sorted keys, no spaces, UTF-8, no final
// newline. This matches RFC 8785 for the value types used here. Other number
// types are refused instead of guessed.
export function canonicalize(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('only whole numbers are allowed');
    return String(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
  }
  throw new Error(`cannot store ${typeof value}`);
}

export const capsuleBytes = (archive) => new TextEncoder().encode(canonicalize({ format: 'quantum-field-notes/capsule/v1', archive }));

export async function sha256(bytes) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
