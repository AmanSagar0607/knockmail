import { z } from "zod";

export const PRIVACY_VERSION = "2026-12-24";
export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  consent: z.literal(true),
  referralSource: z.string().trim().max(120).optional().default(""),
  website: z.string().max(200).optional().default(""),
}).strict();
export type Signup = z.infer<typeof signupSchema>;
