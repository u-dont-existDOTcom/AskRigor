/** Shared transport for the second reader and Claude calls through Venice. */
export function openAiChat(fetcher: typeof fetch, endpoint: string, key: string, body: object, venice: boolean,
  signal: AbortSignal): Promise<Response> {
  return fetcher(endpoint, {
    method: "POST",
    redirect: "error",
    signal,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      ...(venice ? { venice_parameters: { include_venice_system_prompt: false } } : {}),
    }),
  });
}
