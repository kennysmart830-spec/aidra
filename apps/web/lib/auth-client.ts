import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Browser-side sign-in client; talks to /api/auth on the same site. */
export const authClient = createAuthClient({
  plugins: [inferAdditionalFields({ user: { phone: { type: "string", required: false } } })],
});
