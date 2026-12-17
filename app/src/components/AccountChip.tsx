import { useEffect, useRef, useState } from "react";
import { wallet, type Session } from "../lib/wallet";
import { config, tokens } from "../lib/config";
import { useBalances } from "../lib/hooks";
import { Avatar } from "./Avatar";
import { formatAmount, shortAddress } from "../lib/format";
import { friendlyError } from "../lib/errors";

/** Signed-in account: balances, test top-up (passkey, testnet) and sign out. */
export function AccountChip({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const { balances, refresh } = useBalances(session.address);
  const [funding, setFunding] = useState(false);
  const [error, setError] = useState<string>();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const addFunds = async () => {
    setFunding(true);
    setError(undefined);
    try {
      await wallet.addTestFunds();
      await refresh();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setFunding(false);
    }
  };

  const main = tokens[0];

  return (
    <div className="account" ref={root}>
      <button className="account-chip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="account-balance">
          {formatAmount(balances[main.id] ?? 0n)} {main.symbol}
        </span>
        <Avatar id={session.address} size={30} />
        <span className="visually-hidden">{shortAddress(session.address)}</span>
      </button>

      {open && (
        <div className="account-menu" role="menu">
          <p className="account-kind">
            {session.kind === "passkey" ? "Signed in with fingerprint / face ID" : "Connected Stellar wallet"}
          </p>
          <a
            className="mono account-address"
            href={`${config.explorer}/${session.address.startsWith("C") ? "contract" : "account"}/${session.address}`}
            target="_blank"
            rel="noreferrer"
          >
            {shortAddress(session.address)} ↗
          </a>
          <ul className="account-balances">
            {tokens.map((t) => (
              <li key={t.id}>
                <span>{t.label}</span>
                <strong>{formatAmount(balances[t.id] ?? 0n)}</strong>
              </li>
            ))}
          </ul>
          {config.isTestnet && session.kind === "passkey" && (
            <button className="btn btn-quiet" onClick={addFunds} disabled={funding}>
              {funding ? "Adding…" : "Add 10,000 test XLM"}
            </button>
          )}
          {config.isTestnet && session.kind === "wallet" && (
            <a className="btn btn-quiet" href={`https://lab.stellar.org/account/fund`} target="_blank" rel="noreferrer">
              Get test XLM ↗
            </a>
          )}
          {error && <p className="error small">{error}</p>}
          <button className="btn btn-quiet btn-danger" onClick={() => wallet.disconnect()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
