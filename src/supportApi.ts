export type SupportTicket = {
  id: string;
  message: string;
  reply: string | null;
  created_at: string;
};
export async function supportRequest(
  action: string,
  body: Record<string, string>,
  token?: string,
  signal?: AbortSignal,
): Promise<{ ticket?: SupportTicket | null; tickets?: SupportTicket[] }> {
  const response = await fetch("/api/max-support?action=" + action, {
    method: "POST",
    credentials: "same-origin",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await response
    .json()
    .catch(() => ({ error: "Support is unavailable." }));
  if (!response.ok) throw Error(data.error || "Support request failed.");
  return data;
}
