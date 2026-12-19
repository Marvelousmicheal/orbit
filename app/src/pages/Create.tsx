import { useState } from "react";
import { send, type Circle } from "../lib/circle";
import { tokens } from "../lib/config";
import type { Session } from "../lib/wallet";
import { formatAmount, parseAmount } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { go } from "../lib/useHashRoute";
import { OrbitRing } from "../components/OrbitRing";

const PERIODS = [
  { label: "Weekly", long: "every week", seconds: 7 * 86_400 },
  { label: "Every 2 weeks", long: "every 2 weeks", seconds: 14 * 86_400 },
  { label: "Every 4 weeks", long: "every 4 weeks", seconds: 28 * 86_400 },
  { label: "5 min (demo)", long: "every 5 minutes", seconds: 300 },
];

type Props = { session?: Session; onSignIn: () => void };

function cycleLength(rounds: number, seconds: number): string {
  const total = rounds * seconds;
  if (total < 3600) return `${Math.round(total / 60)} minutes`;
  const weeks = total / (7 * 86_400);
  if (weeks < 13) return `${Math.round(weeks)} weeks`;
  return `about ${Math.round(weeks / 4.345)} months`;
}

export function Create({ session, onSignIn }: Props) {
  const address = session?.address;
  // Test XLM first on testnet: new passkey accounts are topped up with it.
  const [tokenId, setTokenId] = useState(tokens[0].id);
  const symbol = tokens.find((t) => t.id === tokenId)!.symbol;
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("50");
  const [deposit, setDeposit] = useState("50");
  const [depositTouched, setDepositTouched] = useState(false);
  const [members, setMembers] = useState(5);
  const [period, setPeriod] = useState(PERIODS[0].seconds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  let preview: { pot: bigint; contribution: bigint; collateral: bigint } | null = null;
  try {
    const contribution = parseAmount(amount);
    const collateral = parseAmount(deposit);
    preview = { contribution, collateral, pot: contribution * BigInt(members) };
  } catch {
    preview = null;
  }
  const periodInfo = PERIODS.find((p) => p.seconds === period)!;
  // The contract limits names to 64 bytes, not 64 letters.
  const nameBytes = new TextEncoder().encode(name.trim()).length;
  const nameTooLong = nameBytes > 64;
  const noDeposit = preview?.collateral === 0n;

  // A stand-in circle so the preview ring shows the real number of seats.
  const me = address ?? "GPREVIEW";
  const previewCircle = {
    members: [me],
    max_members: members,
    status: { tag: "Forming" },
    round: 0,
    paid_count: 0,
  } as unknown as Circle;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return onSignIn();
    setError(undefined);
    if (nameTooLong) return setError("That name is too long. Try a shorter one.");
    let contribution: bigint, collateral: bigint;
    try {
      contribution = parseAmount(amount);
      collateral = parseAmount(deposit);
    } catch (err) {
      return setError(friendlyError(err));
    }
    setBusy(true);
    try {
      const id = await send((c) =>
        c.create_circle({
          creator: address,
          name: name.trim(),
          token: tokenId,
          contribution,
          collateral,
          period: BigInt(period),
          max_members: members,
        }),
      );
      go(`/c/${id}`);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="create">
      <a href="#/app" className="back">
        ← Circles
      </a>
      <header className="page-head">
        <h1>Start a circle</h1>
        <p className="muted">You'll be first in line for the pot. Friends join with a link.</p>
      </header>

      <div className="create-grid">
        <form className="card form" onSubmit={submit}>
          <label>
            <span>Circle name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Family savings, Office circle…"
              maxLength={64}
              required
              aria-invalid={nameTooLong || undefined}
            />
            {nameTooLong && <small className="warn">That name is too long. Try a shorter one.</small>}
          </label>

          {tokens.length > 1 && (
            <fieldset className="segmented">
              <legend>Pay in</legend>
              {tokens.map((t) => (
                <label key={t.id} className={t.id === tokenId ? "on" : ""}>
                  <input
                    type="radio"
                    name="token"
                    value={t.id}
                    checked={t.id === tokenId}
                    onChange={() => setTokenId(t.id)}
                  />
                  {t.label}
                </label>
              ))}
              <small className="muted">
                Test XLM is free and works exactly like a stablecoin here. On mainnet, circles use USDC.
              </small>
            </fieldset>
          )}

          <label>
            <span>Each person pays</span>
            <div className="input-suffix">
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (!depositTouched) setDeposit(e.target.value);
                }}
                required
              />
              <em>{symbol}</em>
            </div>
          </label>

          <fieldset className="segmented">
            <legend>How often</legend>
            {PERIODS.map((p) => (
              <label key={p.seconds} className={p.seconds === period ? "on" : ""}>
                <input
                  type="radio"
                  name="period"
                  value={p.seconds}
                  checked={p.seconds === period}
                  onChange={() => setPeriod(p.seconds)}
                />
                {p.label}
              </label>
            ))}
          </fieldset>

          <label>
            <span>
              Number of people <strong className="count">{members}</strong>
            </span>
            <input
              type="range"
              min={2}
              max={20}
              value={members}
              onChange={(e) => setMembers(Number(e.target.value))}
              style={{ "--fill": `${((members - 2) / 18) * 100}%` } as React.CSSProperties}
            />
          </label>

          <label>
            <span>Safety deposit</span>
            <div className="input-suffix">
              <input
                inputMode="decimal"
                value={deposit}
                onChange={(e) => {
                  setDeposit(e.target.value);
                  setDepositTouched(true);
                }}
                required
              />
              <em>{symbol}</em>
            </div>
            {noDeposit && (
              <small className="warn">
                With no deposit, a missed payment can't be covered and that round's pot will be smaller.
              </small>
            )}
            <small className="muted">
              Everyone puts this down when they join. If someone misses a payment, it covers them. It's returned
              when the circle ends.
            </small>
          </label>

          {error && <p className="error">{error}</p>}

          <button className="btn btn-dark btn-lg btn-block" disabled={busy}>
            {!address ? "Sign in to continue" : busy ? "Creating your circle…" : "Create circle"}
          </button>
        </form>

        <aside className="preview" aria-label="Preview">
          <p className="preview-label">Preview</p>
          <h2>{name.trim() || "Your circle"}</h2>
          <div className="preview-ring">
            <OrbitRing circle={previewCircle} unpaid={[]} me={me} variant="dark" size={260} />
          </div>
          {preview ? (
            <dl className="preview-facts">
              <div>
                <dt>Each round, one person gets</dt>
                <dd>
                  {formatAmount(preview.pot)} <small>{symbol}</small>
                </dd>
              </div>
              <div>
                <dt>Everyone pays</dt>
                <dd>
                  {formatAmount(preview.contribution)} <small>{periodInfo.long}</small>
                </dd>
              </div>
              <div>
                <dt>Everyone has had a turn after</dt>
                <dd>{cycleLength(members, period)}</dd>
              </div>
              <div>
                <dt>Your turn</dt>
                <dd>Round 1</dd>
              </div>
            </dl>
          ) : (
            <p className="preview-hint">Enter amounts like 50 or 12.50 to see the preview.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
