/**
 * Aidra's brains work in shifts.
 *
 * Several AI services are lined up strongest first. Each request goes to the
 * strongest one that is up. If it fails, the next one takes over, and if a
 * reply was cut off halfway, the next one carries on from where it stopped.
 * A brain that failed rests for a short while (so people are not kept waiting
 * on it), then gets the next request again: when the strongest is back, it
 * takes over again by itself.
 */

/** How a brain is reached. */
export type BrainKind =
  | "anthropic" // Claude, directly with an Anthropic API key
  | "gateway-claude" // Claude through the Vercel AI Gateway (Anthropic Messages API)
  | "gateway-backup" // other companies' models through the Vercel AI Gateway
  | "gemini" // Google Gemini, with a Gemini API key (free tier available)
  | "openrouter"; // models through OpenRouter, with an OpenRouter key (free models available)

export interface Brain {
  id: string;
  kind: BrainKind;
  /** Plain name, shown on the brain status check. */
  label: string;
  /** The first model asked. */
  model: string;
  /**
   * Further models, in order, if the first is down. The AI Gateway tries them
   * itself; for Gemini and OpenRouter, Aidra rotates through them (the next
   * model answers at once when one fails or isn't available on the account).
   */
  backups: string[];
  /**
   * True when the service may use what it is sent to train or improve its
   * models (Gemini's free tier, OpenRouter's free models). Google's user-data
   * policy forbids sending Gmail or Calendar content to such a brain, so these
   * only ever see the conversation and the user's own reminders and tasks.
   */
  trainsOnData: boolean;
}

/** True for brains whose models Aidra rotates through itself, one request per model. */
export const rotatesModels = (b: Brain) => b.kind === "gemini" || b.kind === "openrouter";

/**
 * Gemini models, strongest first. Any the account can't use (not on the free
 * tier, or retired) fail at once and the next answers. Change the list with
 * AIDRA_GEMINI_MODELS (comma-separated) without a code change.
 */
export const GEMINI_MODELS = [
  "gemini-3.5-flash",
  "gemini-3-flash",
  "gemini-2.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
] as const;

/**
 * Backup models through the AI Gateway, after Claude Sonnet 5.5. All cost the
 * same as Sonnet 5.5 or less, so a heavy user never costs more on a backup
 * shift. Each comes from a different company, so one company's outage cannot
 * take them all down.
 */
export const GATEWAY_BACKUP_MODELS = [
  "openai/gpt-5.6-terra",
  "google/gemini-3.5-flash",
  "deepseek/deepseek-v4-pro",
  "anthropic/claude-haiku-5.5",
] as const;

/**
 * OpenRouter's free models (no cost to the account), strongest first; Aidra
 * rotates through them. Change the list with AIDRA_OPENROUTER_MODELS
 * (comma-separated), e.g. to put paid models first once there is credit.
 */
export const OPENROUTER_MODELS = [
  "deepseek/deepseek-chat-v3.1:free",
  "qwen/qwen3-235b-a22b:free",
  "meta-llama/llama-3.3-70b-instruct:free",
  "google/gemma-3-27b-it:free",
  "mistralai/mistral-small-3.2-24b-instruct:free",
  "openai/gpt-oss-20b:free",
] as const;

const listFrom = (value: string | undefined, fallback: readonly string[]) => {
  const list = (value ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return list.length > 0 ? list : [...fallback];
};

/** US dollars per million tokens for the backup models (Gateway list prices). */
export const BACKUP_PRICE_PER_MTOK: Readonly<Record<string, { input: number; output: number; cacheRead: number }>> = {
  "openai/gpt-5.6-terra": { input: 2, output: 12, cacheRead: 0.2 },
  "google/gemini-3.5-flash": { input: 1.5, output: 9, cacheRead: 0.15 },
  "deepseek/deepseek-v4-pro": { input: 1.32, output: 3.96, cacheRead: 0.13 },
  "anthropic/claude-haiku-5.5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "anthropic/claude-sonnet-5.5": { input: 2, output: 10, cacheRead: 0.1 },
};

/** Gateway and OpenRouter model names are "anthropic/claude-sonnet-5.5" for "claude-sonnet-5-5". */
export function gatewayModelId(model: string): string {
  if (model.includes("/")) return model;
  return `anthropic/${model.replace(/-(\d)-(\d)$/, "-$1.$2")}`;
}

/**
 * The shifts, strongest first, for the keys that are set. An empty list means
 * no AI is connected and Aidra gives demo replies.
 */
export function brainShifts(env: Record<string, string | undefined>, mainModel: string): Brain[] {
  const shifts: Brain[] = [];
  if (env.ANTHROPIC_API_KEY) {
    shifts.push({
      id: "anthropic",
      kind: "anthropic",
      label: "Claude (Anthropic)",
      model: mainModel,
      backups: [],
      trainsOnData: false,
    });
  }
  // On Vercel (VERCEL=1) the deployment's own sign-in token also opens the Gateway.
  if (env.AI_GATEWAY_API_KEY || env.VERCEL) {
    shifts.push({
      id: "gateway-claude",
      kind: "gateway-claude",
      label: "Claude (AI Gateway)",
      model: gatewayModelId(mainModel),
      backups: [],
      trainsOnData: false,
    });
  }
  if (env.GEMINI_API_KEY) {
    const [first, ...rest] = listFrom(env.AIDRA_GEMINI_MODELS, GEMINI_MODELS);
    // Gemini's free tier may train on what it's sent; a key with billing on (AIDRA_GEMINI_PAID=1) doesn't.
    shifts.push({
      id: "gemini",
      kind: "gemini",
      label: "Google Gemini",
      model: first!,
      backups: rest,
      trainsOnData: env.AIDRA_GEMINI_PAID !== "1",
    });
  }
  if (env.AI_GATEWAY_API_KEY || env.VERCEL) {
    const [first, ...rest] = GATEWAY_BACKUP_MODELS;
    shifts.push({
      id: "gateway-backup",
      kind: "gateway-backup",
      label: "Backup models (AI Gateway)",
      model: first,
      backups: rest,
      trainsOnData: false,
    });
  }
  if (env.OPENROUTER_API_KEY) {
    const [first, ...rest] = listFrom(env.AIDRA_OPENROUTER_MODELS, OPENROUTER_MODELS);
    // Free models may train on what they're sent. AIDRA_OPENROUTER_PRIVATE=1 says the owner uses paid models with
    // training turned off in OpenRouter's privacy settings.
    const isPrivate = env.AIDRA_OPENROUTER_PRIVATE === "1";
    shifts.push({
      id: "openrouter",
      kind: "openrouter",
      label: isPrivate ? "OpenRouter" : "OpenRouter (free models)",
      model: first!,
      backups: rest,
      trainsOnData: !isPrivate,
    });
  }
  return shifts;
}

/** How long a brain (or model) that failed rests before it is tried again. */
export const REST_MS = 60_000;
/** A model that doesn't exist or isn't on the account rests a day: asking again won't help. */
export const MISSING_MODEL_REST_MS = 24 * 60 * 60_000;

/** When each brain (or "brain:model") may be tried again (milliseconds since 1970). */
export type BrainHealth = Record<string, number | undefined>;

/**
 * How long to rest after a failure, from the service's answer: a model that
 * is missing or not on the account (404, or 400/403 saying so) rests a day; OpenRouter's 429 means the account's free daily allowance is used
 * up, so the whole shift rests until it resets (`resetAt`, else midnight UTC);
 * anything else, a minute.
 */
/** The service's words for "this model doesn't exist, or this account can't use it". */
const MODEL_MISSING =
  /model[^.]{0,60}(not found|not exist|does not exist|isn't available|not available|not supported|unsupported|not allowed|no access|not enabled|permission)|(not found|unknown|invalid|no such)[^.]{0,20}model|does not have access/i;

export function restUntil(
  failure: { status?: number; kind: BrainKind; resetAt?: number; scope: "model" | "shift"; detail?: string },
  now: number,
): { until: number; wholeShift: boolean } {
  const { status, kind, scope } = failure;
  if (kind === "openrouter" && status === 429) {
    const midnight = Date.UTC(
      new Date(now).getUTCFullYear(),
      new Date(now).getUTCMonth(),
      new Date(now).getUTCDate() + 1,
    );
    const reset =
      failure.resetAt && failure.resetAt > now && failure.resetAt - now <= 25 * 60 * 60_000
        ? failure.resetAt
        : midnight;
    return { until: reset, wholeShift: true };
  }
  // 404, or a 400/403 that says the model is missing or not allowed. Any other 400 is about the request
  // (a long chat, a detail of the tools), so the model only rests a minute.
  const missing = status === 404 || ((status === 400 || status === 403) && MODEL_MISSING.test(failure.detail ?? ""));
  if (scope === "model" && missing) return { until: now + MISSING_MODEL_REST_MS, wholeShift: false };
  return { until: now + REST_MS, wholeShift: false };
}

/** True while a brain (or "brain:model") is resting. */
export const isResting = (health: BrainHealth, id: string, now: number) => (health[id] ?? 0) > now;

/** A rest longer than this (a missing model, a used-up daily allowance) means: don't try it at all. */
export const LONG_REST_MS = 10 * 60_000;

/**
 * The order to try the shifts in for this request: rested brains first,
 * strongest first; brains on a short rest after them as a last resort, so a
 * request is never refused while any brain might answer. Brains on a long rest
 * (asking again can't help until then) are left out.
 */
export function shiftOrder(shifts: Brain[], health: BrainHealth, now: number): Brain[] {
  const resting = (b: Brain) => isResting(health, b.id, now);
  const longRest = (b: Brain) => (health[b.id] ?? 0) - now > LONG_REST_MS;
  return [...shifts.filter((b) => !resting(b)), ...shifts.filter((b) => resting(b) && !longRest(b))];
}

/**
 * The note a brain gets when it takes over a reply that was cut off, so it
 * continues the same reply instead of starting again.
 */
export function continuationNote(partial: string): string {
  return [
    "Your reply below was cut off partway through. Continue it from exactly where it stops.",
    "Do not repeat any of it and do not mention the interruption. Write only the rest.",
    "",
    "<reply_so_far>",
    partial,
    "</reply_so_far>",
  ].join("\n");
}

/**
 * Joins a continuation onto what was already said: adds a space if neither
 * side has one, and drops a repeated opening if the new brain echoed it.
 */
export function joinContinuation(partial: string, next: string): string {
  let rest = next;
  const tail = partial.slice(-40).trim();
  if (tail.length > 8) {
    const at = rest.indexOf(tail);
    if (at !== -1 && at < 80) rest = rest.slice(at + tail.length);
  }
  if (partial.length > 0 && rest.length > 0 && !/\s$/.test(partial) && !/^[\s.,;:!?)\]]/.test(rest)) {
    rest = ` ${rest}`;
  }
  return rest;
}
