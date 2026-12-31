/** Tells the other open tabs of this browser that something was saved. */
const CHANNEL = "uscorly-data";

let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  channel ??= new BroadcastChannel(CHANNEL);
  return channel;
}

/** Call after a successful save. The tab that saved is not told; its page updates itself. */
export function announceDataChange(): void {
  try {
    getChannel()?.postMessage("changed");
  } catch {
    /* the other tabs still update on their own schedule */
  }
}

export function onDataChange(listener: () => void): () => void {
  const source = getChannel();
  source?.addEventListener("message", listener);
  return () => source?.removeEventListener("message", listener);
}
