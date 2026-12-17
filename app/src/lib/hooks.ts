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
  const [balances, setBalances] = useState<Record<string, bigint>>({});
  const refresh = useCallback(async () => {
    if (!address) return setBalances({});
    const entries = await Promise.all(
      tokens.map(async (t) => [t.id, await fetchBalance(t.id, address).catch(() => 0n)] as const),
    );
    setBalances(Object.fromEntries(entries));
  }, [address]);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15_000);
    return () => clearInterval(t);
  }, [refresh]);
  return { balances, refresh };
}
