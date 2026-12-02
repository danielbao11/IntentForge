import { caps } from "../packages/semantic-engine/validation.ts";
import { demand } from "../server/store.ts";

export type OutputMode = "json_schema" | "json_object";

export const estimatedNeurons = { json_schema: 300, json_object: 200 } as const;
const bytes = (s: string) => new TextEncoder().encode(s).length;
const text = (maxLength: number) => ({
  type: "string",
  minLength: 1,
  maxLength,
});
const integer = (minimum: number, maximum: number) => ({
  type: "integer",
  minimum,
  maximum,
});
const tags = (...values: string[]) => ({ type: "string", enum: values });
const array = (items: object, minItems: number, maxItems: number) => ({
  type: "array",
  items,
  minItems,
  maxItems,
});
function object(properties: Record<string, object>) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}
const setting = (target: string, value: object) =>
  object({ op: tags("set"), target: tags(target), value });
const money = (max: number) => ({ anyOf: [integer(0, max), text(64)] });
const edits = {
  anyOf: [
    setting("capacity", integer(1, caps.capacity)),
    setting("freePlaces", integer(0, caps.freePlaces)),
    setting("priceCents", money(caps.priceCents)),
    setting("expenseCents", money(caps.expenseCents)),
    setting("title", text(120)),
    object({
      op: tags("addField"),
      field: object({
        id: { ...text(48), pattern: "^[a-zA-Z][a-zA-Z0-9_-]*$" },
        label: text(80),
        kind: tags("select"),
        required: { type: "boolean", enum: [false] },
        options: array(text(80), 2, 12),
      }),
    }),
  ],
};

export function structuredResponse(sourceIds: string[]) {
  return {
    type: "json_schema" as const,
    json_schema: {
      type: "object",
      anyOf: [
        object({
          kind: tags("proposal"),
          interpretation: text(600),
          ops: array(edits, 1, 4),
          refs: array(
            object({ sourceId: tags(...sourceIds), quote: text(320) }),
            1,
            4,
          ),
        }),
        object({
          kind: tags("clarification"),
          question: text(400),
          choices: array(text(120), 0, 4),
        }),
        object({ kind: tags("unsupported"), reason: text(400) }),
      ],
    },
  };
}

export function bindingInput(
  system: string,
  context: string,
  sourceIds: string[],
  mode: OutputMode,
) {
  demand(
    bytes(system + context) <= 2700,
    422,
    "context_too_large",
    "The prompt exceeds its byte budget.",
  );
  const response_format =
    mode === "json_schema"
      ? structuredResponse(sourceIds)
      : { type: "json_object" as const };
  const payload = {
    messages: [
      { role: "system" as const, content: system },
      { role: "user" as const, content: context },
    ],
    max_tokens: 512,
    temperature: 0,
    response_format,
  };
  // For production allow at most 6,500 UTF-8 bytes for the entire serialized
  // request, including schema, dynamic source IDs, escaped text, and framing.
  if (mode === "json_schema")
    demand(
      bytes(JSON.stringify(payload)) <= 6500,
      422,
      "context_too_large",
      "The schema and prompt exceed the inference byte budget.",
    );
  return payload;
}
