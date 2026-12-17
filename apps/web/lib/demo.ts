/**
 * Demo data shown until the user connects Google Calendar and Gmail
 * (Phase 1). Everything here is sample content, clearly marked in the UI.
 */
import type { ActionKind } from "@aidra/core";

export interface NeedsYouItem {
  id: string;
  actionKind: ActionKind;
  title: string;
  detail: string;
  approveLabel: string;
  secondaryLabel: string;
}

export interface TimelineItem {
  id: string;
  time: string;
  title: string;
  detail: string;
  highlight?: boolean;
}

export interface ChatMessage {
  id: string;
  from: "user" | "aidra";
  text: string;
}

export const demoUser = { name: "Alex", timeZone: "Europe/London" };

export const demoNeedsYou: NeedsYouItem[] = [
  {
    id: "n-dentist",
    actionKind: "change_calendar_shared",
    title: "Move the dentist to 14:00?",
    detail: "It clashes with your 11:00 product review.",
    approveLabel: "Move it",
    secondaryLabel: "Not now",
  },
  {
    id: "n-sarah",
    actionKind: "send_email",
    title: "Reply to Sarah Okafor",
    detail: "\u201cThursday at 10:00 works. I\u2019ll bring the Q1 numbers.\u201d",
    approveLabel: "Send",
    secondaryLabel: "Edit",
  },
];

export const demoTimeline: TimelineItem[] = [
  { id: "t1", time: "09:30", title: "Call with Sarah Okafor", detail: "Q1 numbers \u00b7 20 min", highlight: true },
  { id: "t2", time: "11:00", title: "Product review with Tunde", detail: "Prep notes ready" },
  { id: "t3", time: "14:00", title: "Dentist", detail: "Waiting for your OK to move" },
  { id: "t4", time: "16:00", title: "Focus time", detail: "Protected by Aidra" },
];

export const demoChat: ChatMessage[] = [
  { id: "c1", from: "user", text: "Book me a morning flight to London on the 20th, aisle seat." },
  {
    id: "c2",
    from: "aidra",
    text: "I found 3 options before 11:00. The 07:40 fits your calendar best. Nothing is booked until you choose.",
  },
];
