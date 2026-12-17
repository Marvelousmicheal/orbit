import { useEffect, useRef, useState } from "react";
import { wallet } from "../lib/wallet";
import { config } from "../lib/config";
import { friendlyError } from "../lib/errors";

type Props = { open: boolean; onClose: () => void };
type Busy = "create" | "signin" | "extension" | undefined;

/**
 * Sign-in sheet. Fingerprint / face ID (passkey) comes first because most
 * savings-circle members have never used a crypto wallet. Regular Stellar
 * wallets are offered underneath.
 */
export function SignIn({ open, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<Busy>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open) setError(undefined);
  }, [open]);

  const run = async (kind: Busy, fn: () => Promise<unknown>) => {
    setBusy(kind);
    setError(undefined);
    try {
      await fn();
      setName("");
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(undefined);
    }
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    run("create", () => wallet.createPasskey(name.trim() || "Orbit member"));
  };

  return (
    <dialog
      ref={dialog}
      className="sheet"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && !busy && onClose()}
      aria-labelledby="signin-title"
    >
      <div className="sheet-body">
        <button className="sheet-close" onClick={onClose} aria-label="Close" disabled={!!busy}>
          ×
        </button>
        <span className="sheet-icon" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <path d="M14 10.5A17 17 0 0 1 41 24" />
            <path d="M8 19a17 17 0 0 1 3-5.5" />
            <path d="M16 39c-2-3-3.5-7-3.5-12a11.5 11.5 0 0 1 23 0v1" />
            <path d="M24 27v3c0 5 1.5 9 4 12" />
            <path d="M18 27a6 6 0 0 1 12 0c0 6 1 10 3.5 13" />
          </svg>
        </span>
        <h2 id="signin-title">Join Orbit</h2>
        <p className="muted">
          Use your fingerprint or face ID. No password, no recovery phrase, no fees.
        </p>

        <form onSubmit={create} className="sheet-form">
          <label>
            <span>Your name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="So your circle knows who you are"
              maxLength={40}
              autoComplete="name"
            />
          </label>
          <button className="btn btn-accent btn-lg" disabled={!!busy}>
            {busy === "create" ? "Setting up your account…" : "Create my account"}
          </button>
          {busy === "create" && (
            <p className="muted small">
              This takes about 10 seconds.{config.isTestnet && " We're adding 10,000 test XLM so you can try a circle."}
            </p>
          )}
        </form>

        <button className="btn btn-quiet" onClick={() => run("signin", wallet.signInWithPasskey)} disabled={!!busy}>
          {busy === "signin" ? "Waiting for your passkey…" : "I already have an account"}
        </button>

        <div className="divider">
          <span>or</span>
        </div>

        <button className="btn btn-quiet" onClick={() => run("extension", wallet.connectExtension)} disabled={!!busy}>
          {busy === "extension" ? "Opening wallets…" : "Use a Stellar wallet instead"}
        </button>

        {error && <p className="error">{error}</p>}
      </div>
    </dialog>
  );
}
