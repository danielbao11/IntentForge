// Read only the bounded provider envelope. Its description can include private
// text. Only a recognized numeric code may leave this function.
async function limitCode(response: Response): Promise<number | undefined> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const buffer = new Uint8Array(8192);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > buffer.length - size) {
        await reader.cancel();
        return;
      }
      buffer.set(value, size);
      size += value.length;
    }
    const json = JSON.parse(new TextDecoder().decode(buffer.subarray(0, size)));
    const code = json?.internalCode ?? json?.errors?.[0]?.code;
    if (code === 3036 || code === 4006 || code === 3040) return code;
  } catch {
    // Even an unreadable error envelope still has an authoritative HTTP status.
  } finally {
    reader.releaseLock();
  }
}

export async function readBindingReply(response: unknown) {
  if (!(response instanceof Response))
    throw new Error("Workers AI did not return a raw HTTP response.");
  if (!response.ok) {
    const providerCode =
      response.status === 429 ? await limitCode(response) : undefined;
    if (response.status !== 429) await response.body?.cancel();
    throw Object.assign(new Error("Workers AI request failed."), {
      status: response.status,
      ...(providerCode !== undefined && { providerCode }),
    });
  }
  return (await response.json()) as {
    response?: unknown;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
}
