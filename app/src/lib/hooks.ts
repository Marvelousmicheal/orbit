import { useCallback, useEffect, useState } from "react";
import { fetchBalance } from "./circle";
import { tokens } from "./config";

/** Seconds since epoch, ticking every `ms`. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Balances of every configured token for an address, refreshed every 15 s. */
export function useBalances(address?: string) {
  // A token is missing until its balance is known. A failed refresh keeps the
  // last known value rather than showing zero.
  const [balances, setBalances] = useState<Record<string, bigint>>({});
  const refresh = useCallback(async () => {
    if (!address) return setBalances({});
    const entries = await Promise.all(
      tokens.map(async (t) => [t.id, await fetchBalance(t.id, address).catch(() => undefined)] as const),
    );
    setBalances((prev) => {
      const next = { ...prev };
      for (const [id, value] of entries) if (value !== undefined) next[id] = value;
      return next;
    });
  }, [address]);
  useEffect(() => {
    setBalances({});
  }, [address]);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15_000);
    return () => clearInterval(t);
  }, [refresh]);
  return { balances, refresh };
}
