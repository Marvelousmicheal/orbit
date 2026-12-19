/** Plain-language messages for the contract's error codes (see contracts/circle/src/lib.rs). */
const MESSAGES: Record<number, string> = {
  1: "That circle doesn't exist.",
  2: "The amount each person pays must be more than zero.",
  3: "The safety deposit can't be negative.",
  4: "Rounds must be at least one minute long.",
  5: "A circle needs between 2 and 20 members.",
  6: "Give the circle a shorter name (up to 64 letters, fewer if it uses emoji or non-Latin letters).",
  7: "This circle has already started, so members can't join or leave.",
  8: "This circle isn't running right now.",
  9: "You're already in this circle.",
  10: "You're not a member of this circle.",
  11: "This circle is full.",
  12: "You've already paid this round.",
  13: "The round isn't over yet. Missed payments can only be covered after the deadline.",
  14: "Only the person who started the circle can cancel it.",
  15: "The person who started the circle can't leave it. Cancel it instead.",
};

export function friendlyError(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const code = text.match(/Error\(Contract, #(\d+)\)/);
  if (code && MESSAGES[Number(code[1])]) return MESSAGES[Number(code[1])];
  if (/balance|underfunded|insufficient/i.test(text)) {
    return "Not enough money in your account for this. Add test funds from the account menu and try again.";
  }
  if (/trustline/i.test(text)) return "Your account needs to add this stablecoin first (a trustline).";
  if (/NotAllowedError|not allowed|timed out or was not allowed/i.test(text)) {
    return "The fingerprint or face check was cancelled or timed out. Try again.";
  }
  if (/reject|declin|cancel/i.test(text)) return "You cancelled the request.";
  return text.length > 200 ? `${text.slice(0, 200)}…` : text;
}
