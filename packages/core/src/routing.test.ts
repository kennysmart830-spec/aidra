import { describe, expect, it } from "vitest";
import { routeRequest } from "./routing";

describe("smart routing", () => {
  it("sends simple requests to the fast model", () => {
    for (const t of [
      "Remind me to call Mum tomorrow at 9",
      "Add a task: buy printer ink",
      "What's next today?",
      "Snooze that for an hour",
      "Mark the deck task done",
      "Good morning",
      "List my reminders",
    ])
      expect(routeRequest(t), t).toBe("fast");
  });

  it("keeps writing, planning, people and the calendar on the advanced model", () => {
    for (const t of [
      "Draft a reply to Ada about the launch",
      "Write a thank-you note to the team",
      "Move my 3pm with Ada to Thursday",
      "Cancel the board meeting",
      "Plan my week around the Lagos trip",
      "Why is my Thursday so full?",
      "Summarise the contract thread",
      "Tell Tunde I'm running late",
      "Book a table for two on Friday",
      "Pay the invoice from Femi",
    ])
      expect(routeRequest(t), t).toBe("advanced");
  });

  it("treats confirmations, long and multi-part requests as advanced", () => {
    expect(routeRequest("Yes, do it")).toBe("advanced");
    expect(routeRequest("ok")).toBe("advanced");
    expect(routeRequest("go ahead.")).toBe("advanced");
    expect(routeRequest("Remind me at 9 and then add a task to buy ink")).toBe("advanced");
    expect(routeRequest("What's next? And when is lunch?")).toBe("advanced");
    expect(routeRequest("Remind me " + "about the quarterly numbers for the regional offices ".repeat(4))).toBe("advanced");
    expect(routeRequest("")).toBe("advanced");
  });

  it("sends anything that removes or changes things, or touches the calendar or other people, to the advanced model", () => {
    for (const t of [
      "Clear my afternoon",
      "Delete everything",
      "Remove all my reminders",
      "Decline the 4pm",
      "Push my 2pm back an hour",
      "Is Tunde free on Friday?",
      "Remind me at 9 and cancel the board meeting",
      "Accept the invite from Femi",
      "Shift lunch to 1",
      "Bring forward the review",
      "Schedule a call with Ada",
      "Add an event on Friday",
      "Am I busy at 3?",
      "Get rid of tomorrow's meetings",
      "Any calls today?",
      "My events this week",
      "Appointments on Friday",
    ])
      expect(routeRequest(t), t).toBe("advanced");
  });

  it("treats anything it doesn't recognise as advanced (fast is an allow-list)", () => {
    expect(routeRequest("Lagos weather")).toBe("fast"); // a simple word, nothing that needs judgement
    expect(routeRequest("Fix it")).toBe("advanced");
    expect(routeRequest("Tunde")).toBe("advanced");
    expect(routeRequest("Something about the thing we discussed with the people from the other office last week")).toBe("advanced");
  });

  it("sends bulk requests to the advanced model, even for the user's own tasks", () => {
    for (const t of ["Mark all tasks done", "Mark everything done", "Snooze every reminder", "List all my tasks"]) expect(routeRequest(t), t).toBe("advanced");
    expect(routeRequest("Mark the report done")).toBe("fast");
  });

  it("keeps a reminder fast even when its words sound big, unless a second request follows", () => {
    expect(routeRequest("Remind me to cancel the gym membership")).toBe("fast");
    expect(routeRequest("Remind me to call Ada and send her the deck")).toBe("advanced");
  });
});
