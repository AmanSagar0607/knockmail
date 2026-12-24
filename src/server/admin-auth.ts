import { createHash, timingSafeEqual } from "node:crypto";

export function authorized(request: Request, secret?: string) {
  const header = request.headers.get("authorization");
  if (!secret || !header?.startsWith("Bearer ") || header.length > 300) return false;
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(header.slice(7)), digest(secret));
}
