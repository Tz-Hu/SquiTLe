export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

export class DocumentTooLarge extends Error {
  constructor() {
    super("document_too_large");
  }
}

// Count bytes before decoding, including for chunked and decompressed bodies.
// Grow a single buffer so many tiny chunks cannot exhaust memory via metadata.
export async function readBoundedText(message: Request | Response, limit = MAX_DOCUMENT_BYTES) {
  const reader = message.body?.getReader();
  let bytes = new Uint8Array(0);
  let size = 0;
  try {
    if (Number(message.headers.get("content-length")) > limit) throw new DocumentTooLarge();
    if (!reader) return "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const next = size + value.byteLength;
      if (next > limit) throw new DocumentTooLarge();
      if (next > bytes.length) {
        const grown = new Uint8Array(Math.min(limit, Math.max(4096, bytes.length * 2, next)));
        grown.set(bytes);
        bytes = grown;
      }
      bytes.set(value, size);
      size = next;
    }
    return new TextDecoder().decode(bytes.subarray(0, size));
  } catch (error) {
    // A peer that never acknowledges cancellation must not delay the 413.
    void reader?.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader?.releaseLock();
  }
}
