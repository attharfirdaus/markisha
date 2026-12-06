export interface MultipartPart {
  name: string;
  filename: string | null;
  contentType: string | null;
  data: Buffer;
}

export class MultipartError extends Error {}

/**
 * Minimal multipart/form-data parser for the two-part violation payload
 * (`metadata` JSON + `photo` JPEG). Fastify hands the raw body to us as a Buffer.
 */
export function parseMultipart(body: Buffer, contentType: string): Map<string, MultipartPart> {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!boundaryMatch) throw new MultipartError("Missing multipart boundary");
  const boundary = `--${boundaryMatch[1] ?? boundaryMatch[2]}`;
  const delimiter = Buffer.from(boundary);

  const parts = new Map<string, MultipartPart>();
  let index = body.indexOf(delimiter);
  while (index !== -1) {
    let start = index + delimiter.length;
    if (body.subarray(start, start + 2).toString() === "--") break;
    if (body.subarray(start, start + 2).toString() === "\r\n") start += 2;

    const next = body.indexOf(delimiter, start);
    if (next === -1) break;

    let end = next;
    if (body.subarray(end - 2, end).toString() === "\r\n") end -= 2;

    const part = body.subarray(start, end);
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd !== -1) {
      const headerText = part.subarray(0, headerEnd).toString("utf8");
      const data = part.subarray(headerEnd + 4);
      const name = /name="([^"]+)"/i.exec(headerText)?.[1];
      if (name) {
        parts.set(name, {
          name,
          filename: /filename="([^"]*)"/i.exec(headerText)?.[1] ?? null,
          contentType: /content-type:\s*([^\r\n]+)/i.exec(headerText)?.[1]?.trim() ?? null,
          data,
        });
      }
    }
    index = next;
  }
  return parts;
}
