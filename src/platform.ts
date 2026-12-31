// localStorage only. No external transmission.
export async function loadState<T>(key: string, fallback: T): Promise<T> {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
export async function saveState(key: string, value: unknown): Promise<void> {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}
export async function deleteState(key: string): Promise<void> {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
export function registerAutoSave(save: () => Record<string, unknown>, opts: { intervalMs?: number; key?: string } = {}): () => void {
  const run = () => { try { for (const [k, v] of Object.entries(save())) localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
  const timer = window.setInterval(run, opts.intervalMs ?? 12000);
  document.addEventListener('visibilitychange', run);
  window.addEventListener('pagehide', run);
  return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', run); window.removeEventListener('pagehide', run); };
}
