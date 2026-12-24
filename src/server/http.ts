export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function jsonResponse(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
}

export async function readJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new HttpError(415, "Use application/json.");
  }
  if (!request.body) throw new HttpError(400, "Request body is required.");
  if (Number(request.headers.get("content-length")) > 8192) throw new HttpError(413, "Request is too large.");
  const reader = request.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = async () => {
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let bytes = 0, text = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 8192) throw new HttpError(413, "Request is too large.");
        text += decoder.decode(value, { stream: true });
      }
      return JSON.parse(text + decoder.decode()) as unknown;
    };
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new HttpError(408, "Request timed out.")), 5000);
      }),
    ]);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Request must contain valid JSON.");
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}
