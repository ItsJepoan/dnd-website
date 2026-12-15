import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [adminClient()],
  sessionOptions: { refetchInterval: 60, refetchOnWindowFocus: true },
});
