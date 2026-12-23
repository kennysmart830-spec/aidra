/**
 * Smart routing: which model answers a request. The fast, cheap model is an
 * allow-list: only requests that set, move on or list the user's own reminders
 * and tasks, or plain simple asks ("what's next?", "good morning") with no word
 * that needs judgement. Everything else goes to the advanced model: writing,
 * planning, anything about other people, the calendar or money, anything that
 * removes or changes things, confirmations ("yes, do it") that carry on a plan,
 * long or multi-part requests, and anything not recognised. A wrong "fast" costs
 * quality or worse; a wrong "advanced" only money.
 *
 * The server adds a second guard: on the fast route only the reminder and task
 * tools are offered, and if the fast model reaches for anything else the reply
 * starts again on the advanced model before anything has acted.
 */

export type Route = "fast" | "advanced";

/** Writing, planning, people, the calendar, money, removing or changing things: always the advanced model. */
const ADVANCED_WORDS =
  /\b(write|draft|reply|respond|rewrite|rephrase|word|email|e-mail|letter|message|text|tell|ask|invite|invitation|send|summar\w*|plan\w*|prepare|prep|explain|why|how should|compare|analy\w*|think|decide|advice|advise|recommend|suggest|strategy|proposal|report|translate|brainstorm|ideas?|review|negotiat\w*|apolog\w*|thank|follow[- ]up|chase|meeting\w*|call\w*|move|reschedule|cancel|book|pay|money|budget|invoice|contract|what if|delete|remove|clear|free|busy|available|availability|decline|accept|push|shift|bring forward|schedule|event\w*|calendar\w*|diary|appointment\w*|everything|all|every)\b/i;

/** Simple, self-contained asks the fast model handles well. */
const SIMPLE_WORDS =
  /\b(remind|reminder|snooze|task|to-?do|add|list|show|what'?s next|what is next|next|when is|when's|done|finished|complete|mark|today|tomorrow|tonight|time|date|weather|hello|hi|hey|good (morning|afternoon|evening)|thanks?|thank you)\b/i;

/** Short replies that carry on the previous turn's plan ("yes", "do it"). */
const CONFIRM_WORD = String.raw`(yes|yeah|yep|ok(ay)?|sure|please( do)?|do it|go ahead|confirm(ed)?|that'?s fine|sounds good|no|nope|not now|cancel that|thanks?)`;
const CONFIRMATION = new RegExp(String.raw`^\s*${CONFIRM_WORD}([\s,.!]+${CONFIRM_WORD})*[\s.!]*$`, "i");

/** Requests that only set, move on or list the user's own reminders and tasks: what the reminder says doesn't matter. */
const OWN_ORGANISER =
  /^\s*(please\s+)?(remind me|set (a|an) (reminder|alarm)|add (a |an )?(task|reminder|to-?do)|snooze|mark .{0,60} (done|finished)|list my (reminders|tasks|to-?dos)|show my (reminders|tasks|to-?dos)|what are my (reminders|tasks|to-?dos))\b/i;

/** Bulk requests ("mark all tasks done", "everything"): the advanced model, even for the user's own tasks. */
const BULK = /\b(all|everything|every)\b/i;

/** Verbs that start a second request after "and" ("remind me at 9 and cancel the board meeting"). */
const SECOND_REQUEST =
  /\b(and|then|also|plus)\s+(please\s+)?(then\s+)?(cancel|move|delete|remove|clear|decline|accept|push|shift|book|pay|send|email|text|tell|ask|invite|reply|write|draft|schedule|reschedule|call|add|remind|set|snooze|mark|book|plan|find|check|share|forward)\b/i;

export function routeRequest(text: string): Route {
  const t = text.trim();
  if (t.length === 0) return "advanced";
  if (CONFIRMATION.test(t)) return "advanced";
  if (t.length > 160) return "advanced";
  // Several requests in one, or several questions.
  if ((t.match(/\?/g) ?? []).length > 1 || SECOND_REQUEST.test(t) || /\b(and then|after that)\b/i.test(t)) return "advanced";
  if (BULK.test(t)) return "advanced";
  if (OWN_ORGANISER.test(t)) return "fast";
  if (ADVANCED_WORDS.test(t)) return "advanced";
  if (SIMPLE_WORDS.test(t)) return "fast";
  // Not recognised: the advanced model.
  return "advanced";
}
