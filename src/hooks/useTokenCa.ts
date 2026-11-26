import { useEffect, useState } from "react";
import { CA_STREAM_URL, TOKEN_CA } from "../data/site";

export type LiveToken = {
  address: string;
  name: string;
  chain: string;
};

const fallback: LiveToken = {
  address: TOKEN_CA.address,
  name: TOKEN_CA.symbol,
  chain: TOKEN_CA.chain,
};

const RECONNECT_MS = 5_000;

let current = fallback;
const listeners = new Set<(token: LiveToken) => void>();
let source: EventSource | null = null;
let retryTimer = 0;

function apply(token: LiveToken) {
  if (token.address === current.address && token.name === current.name && token.chain === current.chain) return;
  current = token;
  for (const listener of listeners) listener(current);
}

function onMessage(event: MessageEvent<string>) {
  try {
    const data = JSON.parse(event.data) as { address?: unknown; name?: unknown; chain?: unknown };
    apply({
      address: text(data.address) || fallback.address,
      name: text(data.name) || fallback.name,
      chain: text(data.chain) || fallback.chain,
    });
  } catch {
    // Keep the last address if a message cannot be read.
  }
}

/**
 * One shared connection for the whole page. The backend sends the CA as soon as it connects
 * and again the moment data/ca.json changes, so there is no polling.
 */
function connect() {
  if (source) return;
  window.clearTimeout(retryTimer);
  source = new EventSource(CA_STREAM_URL);
  source.onmessage = onMessage;
  source.onerror = () => {
    // The browser retries a dropped stream by itself. It gives up only when the server
    // answers with an error (for example while it restarts), so try again shortly.
    if (source?.readyState !== EventSource.CLOSED) return;
    disconnect();
    retryTimer = window.setTimeout(connect, RECONNECT_MS);
  };
}

function disconnect() {
  window.clearTimeout(retryTimer);
  source?.close();
  source = null;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function useTokenCa(): LiveToken {
  const [token, setToken] = useState(current);
  useEffect(() => {
    listeners.add(setToken);
    connect();
    setToken(current);
    return () => {
      listeners.delete(setToken);
      if (listeners.size === 0) disconnect();
    };
  }, []);
  return token;
}
