import { checkBrain } from "@/lib/assistant-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/brain — which AI answers Aidra right now, and whether it works.
 * Reveals no secrets; the check is cached for 10 minutes.
 */
export async function GET() {
  return Response.json(await checkBrain());
}
