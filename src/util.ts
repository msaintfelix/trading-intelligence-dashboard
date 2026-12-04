export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
  url: string,
  attempts = 3,
  backoffMs = 1500
): Promise<Response> {
  let res: Response | null = null;
  for (let i = 0; i < attempts; i++) {
    res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500) {
      await sleep(backoffMs * (i + 1));
      continue;
    }
    return res;
  }
  return res as Response;
}
