/**
 * Smart routing: which model answers a request. Simple requests ("remind me
 * at 9", "what's next?", "add a task") go to the fast, cheap model; anything
 * that needs judgement goes to the advanced one: writing, planning, explaining,
 * anything about other people or the calendar, long or multi-part requests,
 * and short confirmations that carry on a plan the advanced model made. When
 * unsure, advanced: a wrong "fast" costs quality, a wrong "advanced" only money.
 */

export type Route = "fast" | "advanced";

/** Writing, planning, judgement: always the advanced model. */
const ADVANCED_WORDS =
  /\b(write|draft|reply|respond|rewrite|rephrase|word|email|e-mail|letter|message|text|tell|ask|invite|send|summar\w*|plan\w*|prepare|prep|explain|why|how should|compare|analy\w*|think|decide|advice|advise|recommend|suggest|strategy|proposal|report|translate|brainstorm|ideas?|review|negotiat\w*|apolog\w*|thank|follow[- ]up|chase|meeting|call|move|reschedule|cancel|book|pay|money|budget|invoice|contract|why|what if)\b/i;

/** Simple, self-contained asks the fast model handles well. */
const SIMPLE_WORDS =
  /\b(remind|reminder|snooze|task|to-?do|add|list|show|what'?s next|what is next|next|when is|when's|done|finished|complete|mark|today|tomorrow|tonight|time|date|weather|hello|hi|hey|good (morning|afternoon|evening)|thanks?|thank you)\b/i;

/** Short replies that carry on the previous turn's plan ("yes", "do it"). */
const CONFIRM_WORD = String.raw`(yes|yeah|yep|ok(ay)?|sure|please( do)?|do it|go ahead|confirm(ed)?|that'?s fine|sounds good|no|nope|not now|cancel that|thanks?)`;
const CONFIRMATION = new RegExp(String.raw`^\s*${CONFIRM_WORD}([\s,.!]+${CONFIRM_WORD})*[\s.!]*$`, "i");

/** Requests that only set, move on or list the user's own reminders and tasks: what the reminder says doesn't matter. */
const OWN_ORGANISER = /^\s*(please\s+)?(remind me|set (a|an) (reminder|alarm)|add (a |an )?(task|reminder|to-?do)|snooze|mark .{0,60} (done|finished)|list my|show my|what are my)\b/i;

export function routeRequest(text: string): Route {
  const t = text.trim();
  if (t.length === 0) return "advanced";
  if (CONFIRMATION.test(t)) return "advanced";
  if (t.length > 160) return "advanced";
  // Several requests in one ("remind me … and then email …") or several questions.
  if ((t.match(/\?/g) ?? []).length > 1 || /\b(and then|after that|also)\b/i.test(t)) return "advanced";
  if (OWN_ORGANISER.test(t)) return "fast";
  if (ADVANCED_WORDS.test(t)) return "advanced";
  if (SIMPLE_WORDS.test(t)) return "fast";
  return t.length <= 60 ? "fast" : "advanced";
}
