/** Shared transport for the second reader and Claude calls through Venice. */
export function openAiChat(fetcher: typeof fetch, endpoint: string, key: string, body: object, venice: boolean | "private-reading",
  signal: AbortSignal): Promise<Response> {
  return fetcher(endpoint, {
    method: "POST",
    redirect: "error",
    signal,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...body,
      ...(venice ? { venice_parameters: { include_venice_system_prompt: false,
        ...(venice === "private-reading" ? { enable_web_search: "off", enable_web_scraping: false,
          enable_x_search: false, strip_thinking_response: true } : {}) } } : {}),
    }),
  });
}
