// Workers AI's object-returning API drops the HTTP status on some errors.
// Keep that status for the room's bounded diagnostics; never store an error body.
export async function readBindingReply(response: unknown) {
  if (!(response instanceof Response))
    throw new Error("Workers AI did not return a raw HTTP response.");
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error("Workers AI request failed."), {
      status: response.status,
    });
  }
  return (await response.json()) as {
    response?: unknown;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
}
