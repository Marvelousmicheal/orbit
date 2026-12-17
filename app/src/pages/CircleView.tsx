import { useCallback, useEffect, useState } from "react";
import { fetchCircle, fetchUnpaid, send, type Circle } from "../lib/circle";
import { config } from "../lib/config";
import { formatAmount, formatCountdown, formatPeriod, shortAddress, tokenSymbol } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useNow } from "../lib/hooks";
import { OrbitRing } from "../components/OrbitRing";
import { Avatar } from "../components/Avatar";
import { statusLabel } from "../components/CircleCard";

type Props = { id: number; address?: string; onSignIn: () => void };

export function CircleView({ id, address, onSignIn }: Props) {
  const [circle, setCircle] = useState<Circle>();
  const [unpaid, setUnpaid] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const now = useNow(1000);

  const load = useCallback(async () => {
    try {
      const [c, u] = await Promise.all([fetchCircle(id), fetchUnpaid(id)]);
      setCircle(c);
      setUnpaid(u);
      setLoadError(undefined);
    } catch (e) {
      setLoadError(friendlyError(e));
    }
  }, [id]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 10_000);
    return () => clearInterval(poll);
  }, [load]);

  if (loadError && !circle) return <p className="error">{loadError}</p>;
  if (!circle) return <div className="chero skeleton" style={{ minHeight: 380 }} aria-label="Loading circle" />;

  const status = circle.status.tag;
  const isMember = !!address && circle.members.includes(address);
  const isCreator = address === circle.creator;
  const iOwe = isMember && unpaid.includes(address!);
  const deadline = Number(circle.deadline);
  const overdue = status === "Active" && now > deadline;
  // A full round's pot: every seat pays, even while the circle is still filling up.
  const pot = circle.contribution * BigInt(circle.max_members);
  const recipient = status === "Active" ? circle.members[circle.round] : undefined;
  const myTurn = address ? circle.members.indexOf(address) : -1;
  const symbol = tokenSymbol(circle.token);
  const who = (m: string) => (m === address ? "You" : shortAddress(m));
  const openSeats = circle.max_members - circle.members.length;

  const act = async (label: string, run: () => Promise<unknown>) => {
    if (!address) return onSignIn();
    setBusy(label);
    setError(undefined);
    try {
      await run();
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(undefined);
    }
  };

  const join = () => act("join", () => send((c) => c.join({ circle_id: id, member: address! })));
  const leave = () => act("leave", () => send((c) => c.leave({ circle_id: id, member: address! })));
  const cancel = () => act("cancel", () => send((c) => c.cancel({ circle_id: id, creator: address! })));
  const pay = () => act("pay", () => send((c) => c.contribute({ circle_id: id, member: address! })));
  const settle = () => act("settle", () => send((c) => c.settle({ circle_id: id })));

  const copyInvite = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="circle-page">
      <a href="#/app" className="back">
        ← Circles
      </a>

      <section className="chero">
        <div className="chero-copy">
          <span className={`pill pill-${status.toLowerCase()} pill-on-dark`}>{statusLabel(circle)}</span>
          <h1>{circle.name}</h1>
          <p className="chero-meta">
            {formatAmount(circle.contribution)} {symbol} each, {formatPeriod(Number(circle.period))} · started by{" "}
            {who(circle.creator)}
          </p>
          <dl className="chero-stats">
            <div>
              <dt>Pot each round</dt>
              <dd>
                {formatAmount(pot)} <small>{symbol}</small>
              </dd>
            </div>
            <div>
              <dt>Safety deposit</dt>
              <dd>
                {formatAmount(circle.collateral)} <small>{symbol}</small>
              </dd>
            </div>
            <div>
              <dt>{status === "Active" ? "Round" : "Joined"}</dt>
              <dd>
                {status === "Active"
                  ? `${circle.round + 1}/${circle.members.length}`
                  : `${circle.members.length}/${circle.max_members}`}
              </dd>
            </div>
          </dl>
        </div>
        <div className="chero-ring">
          <OrbitRing circle={circle} unpaid={unpaid} me={address} variant="dark" />
          <ul className="legend" aria-hidden="true">
            <li><i className="lg lg-turn" /> Their turn</li>
            <li><i className="lg lg-received" /> Paid out</li>
            <li><i className="lg lg-owes" /> Hasn't paid</li>
          </ul>
        </div>
      </section>

      <div className="circle-cols">
        <section className={`card nowcard ${overdue ? "nowcard-overdue" : ""}`}>
          {status === "Forming" && (
            <>
              <p className="nowcard-label">Filling up</p>
              <h2>
                Waiting for {openSeats} more {openSeats === 1 ? "person" : "people"}
              </h2>
              <p className="muted">The circle starts by itself as soon as every seat is taken. Share the link to invite people.</p>
              <div className="bar bar-lg" aria-hidden="true">
                <span style={{ width: `${(circle.members.length / circle.max_members) * 100}%` }} />
              </div>
            </>
          )}
          {status === "Active" && recipient && (
            <>
              <p className="nowcard-label">
                This round · <span className={overdue ? "warn" : ""}>{formatCountdown(deadline, now)}</span>
              </p>
              <div className="nowcard-recipient">
                <Avatar id={recipient} size={52} />
                <div>
                  <h2>
                    {formatAmount(pot)} {symbol} goes to {recipient === address ? "you" : shortAddress(recipient)}
                  </h2>
                  <p className="muted">
                    {unpaid.length === 0
                      ? "Everyone has paid."
                      : `${circle.paid_count} of ${circle.members.length} paid. Pays out the moment the last person pays.`}
                  </p>
                </div>
              </div>
              <div className="bar bar-lg" aria-hidden="true">
                <span style={{ width: `${(circle.paid_count / circle.members.length) * 100}%` }} />
              </div>
            </>
          )}
          {status === "Completed" && (
            <>
              <p className="nowcard-label">Completed</p>
              <h2>Everyone got their turn</h2>
              <p className="muted">All {circle.members.length} pots were paid out and safety deposits were returned.</p>
            </>
          )}
          {status === "Cancelled" && (
            <>
              <p className="nowcard-label">Cancelled</p>
              <h2>This circle was cancelled</h2>
              <p className="muted">It was cancelled before it started. Everyone's deposit was returned.</p>
            </>
          )}

          {error && <p className="error">{error}</p>}

          <div className="actions">
            {status === "Forming" && !isMember && (
              <button className="btn btn-dark btn-lg" onClick={join} disabled={!!busy}>
                {!address
                  ? "Sign in to join"
                  : busy === "join"
                    ? "Confirming…"
                    : `Join · ${formatAmount(circle.collateral)} ${symbol} deposit`}
              </button>
            )}
            {status === "Active" && iOwe && (
              <button className="btn btn-dark btn-lg" onClick={pay} disabled={!!busy}>
                {busy === "pay" ? "Confirming…" : `Pay ${formatAmount(circle.contribution)} ${symbol}`}
              </button>
            )}
            {status === "Active" && isMember && !iOwe && <p className="paid-note">✓ You've paid this round</p>}
            {overdue && (
              <button className="btn btn-warn" onClick={settle} disabled={!!busy}>
                {busy === "settle" ? "Confirming…" : "Cover missed payments & pay out"}
              </button>
            )}
            {status === "Forming" && (
              <button className="btn btn-quiet" onClick={copyInvite}>
                {copied ? "✓ Link copied" : "Copy invite link"}
              </button>
            )}
            {status === "Forming" && isMember && !isCreator && (
              <button className="btn btn-quiet" onClick={leave} disabled={!!busy}>
                {busy === "leave" ? "Confirming…" : "Leave & get deposit back"}
              </button>
            )}
            {status === "Forming" && isCreator && (
              <button className="btn btn-quiet btn-danger" onClick={cancel} disabled={!!busy}>
                {busy === "cancel" ? "Confirming…" : "Cancel circle"}
              </button>
            )}
          </div>

          {myTurn >= 0 && status !== "Cancelled" && status !== "Completed" && (
            <p className="nowcard-turn">
              You're <strong>number {myTurn + 1}</strong> in line
              {status === "Active" && myTurn < circle.round ? " and have already received your pot." : "."}
            </p>
          )}
        </section>

        <section className="card members-card">
          <h2>
            Members <span className="muted">{circle.members.length}/{circle.max_members}</span>
          </h2>
          <ol className="members">
            {circle.members.map((m, i) => {
              const received = status === "Completed" || (status === "Active" && i < circle.round);
              const isTurn = status === "Active" && i === circle.round;
              return (
                <li key={m} className={isTurn ? "member-turn-row" : ""}>
                  <span className="member-n">{i + 1}</span>
                  <Avatar id={m} size={34} />
                  <div className="member-who">
                    <a
                      href={`${config.explorer}/${m.startsWith("C") ? "contract" : "account"}/${m}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {who(m)}
                    </a>
                    {m === circle.creator && <span className="muted small">Started it</span>}
                  </div>
                  <div className="member-tags">
                    {isTurn && <span className="tag tag-turn">Their turn</span>}
                    {received && <span className="tag tag-ok">Paid out</span>}
                    {status === "Active" &&
                      (unpaid.includes(m) ? (
                        <span className="tag tag-warn">Not paid</span>
                      ) : (
                        <span className="tag tag-ok">✓ Paid</span>
                      ))}
                  </div>
                </li>
              );
            })}
            {Array.from({ length: openSeats }, (_, i) => (
              <li key={`open-${i}`} className="member-open">
                <span className="member-n">{circle.members.length + i + 1}</span>
                <span className="avatar avatar-empty" style={{ width: 34, height: 34 }} />
                <span>Open seat</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
