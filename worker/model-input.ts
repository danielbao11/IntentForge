import { demand } from "../server/store.ts";

// A 2,700-byte message ceiling plus 300 tokens of chat framing, and 512
// generated tokens, is approximately 185 neurons at the verified model rates.
export const attemptReservation = 200;
export function checkBindingInput(system: string, context: string) {
  demand(
    new TextEncoder().encode(system + context).length <= 2700,
    422,
    "context_too_large",
    "The prompt exceeds its byte budget.",
  );
}
export function bindingInput(system: string, context: string) {
  return {
    messages: [
      { role: "system" as const, content: system },
      { role: "user" as const, content: context },
    ],
    max_tokens: 512,
    temperature: 0,
    response_format: { type: "json_object" as const },
  };
}
