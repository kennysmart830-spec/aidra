import { createAuthClient } from "better-auth/react";

/** Browser-side sign-in client; talks to /api/auth on the same site. */
export const authClient = createAuthClient();
