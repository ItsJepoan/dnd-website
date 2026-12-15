import { z } from "zod";

const role = z.enum(["admin", "user"]);
const profile = {
  name: z.string().max(100).regex(/\S/),
  email: z.email().max(254),
};
const password = z.string().min(12).max(128);
const target = z.strictObject({ userId: z.string().min(1) });

// Keep generic Better Auth update payloads from writing arbitrary account fields.
export const adminActions = new Map<string, z.ZodType<Record<string, unknown>>>([
  ["create-user", z.strictObject({ ...profile, role, password })],
  ["update-user", target.extend({ data: z.strictObject({ ...profile, role }) })],
  ["ban-user", target],
  ["unban-user", target],
  ["revoke-user-sessions", target],
  ["set-user-password", target.extend({ newPassword: password })],
]);
