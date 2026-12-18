import { BACKUP_PRICE_PER_MTOK } from "./brains";

/**
 * Which Claude model does which job, and what it costs.
 *
 * Decision (see the plan, "Added requirements" 4): Sonnet 5.5 is the main
 * brain; Haiku 5.5 handles high-volume background work. Each job can be
 * overridden with an environment variable, e.g. AIDRA_MODEL_CONVERSATION.
 */
export type AiJob =
  | "conversation" // talking with the user, planning
  | "draft" // writing emails and messages in the user's style
  | "brief" // morning brief and evening wrap-up
  | "triage" // sorting email
  | "summary" // summarising threads
  | "extract"; // finding promises, dates and tasks in text

export const MODELS = {
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
  opus: "claude-opus-5-5",
} as const;

export type ModelId = (typeof MODELS)[keyof typeof MODELS];

export const DEFAULT_MODEL_FOR_JOB: Readonly<Record<AiJob, ModelId>> = {
  conversation: MODELS.sonnet,
  draft: MODELS.sonnet,
  brief: MODELS.sonnet,
  triage: MODELS.haiku,
  summary: MODELS.haiku,
  extract: MODELS.haiku,
};

/** US dollars per million tokens (first-party API list prices). */
export const PRICE_PER_MTOK: Readonly<
  Record<ModelId, { input: number; output: number; cacheRead: number }>
> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
};

export function modelForJob(
  job: AiJob,
  env: Record<string, string | undefined> = {},
): string {
  const override = env[`AIDRA_MODEL_${job.toUpperCase()}`];
  return override && override.length > 0 ? override : DEFAULT_MODEL_FOR_JOB[job];
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
}

/** Cost of one call in US dollars. Unknown models cost NaN, so they get noticed. */
export function costOf(model: string, usage: TokenUsage): number {
  const price = PRICE_PER_MTOK[model as ModelId] ?? BACKUP_PRICE_PER_MTOK[model];
  if (!price) return Number.NaN;
  const cacheRead = usage.cacheReadTokens ?? 0;
  return (
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      cacheRead * price.cacheRead) /
    1_000_000
  );
}
