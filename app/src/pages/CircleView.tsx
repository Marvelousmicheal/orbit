import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCircle, fetchStats, fetchUnpaid, send, type Circle, type Stats } from "../lib/circle";
import { config } from "../lib/config";
import { formatAmount, formatCountdown, formatPeriod, shortAddress, tokenSymbol } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useNow } from "../lib/hooks";
import { OrbitRing } from "../components/OrbitRing";
import { Avatar } from "../components/Avatar";
import { statusLabel } from "../components/CircleCard";
import { paymentsOf, recordDetail, recordSummary } from "../components/TrackRecord";

type Props = { id: number; address?: string; onSignIn: () => void };

export function CircleView({ id, address, onSignIn }: Props) {
  const [circle, setCircle] = useState<Circle>();
  const [unpaid, setUnpaid] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [records, setRecords] = useState<Record<string, Stats>>({});
  const now = useNow(1000);

  // Moving to another circle: drop the old one at once, so its details and
  // buttons are never shown under the new circle's address.
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) {
    setShownId(id);
    setCircle(undefined);
    setUnpaid([]);
    setRecords({});
    setLoadError(undefined);
    setError(undefined);
    setConfirmingCancel(false);
  }
  const latestId = useRef(id);
  useEffect(() => {
    latestId.current = id;
  }, [id]);

  const load = useCallback(async () => {
    try {
      const [c, u] = await Promise.all([fetchCircle(id), fetchUnpaid(id)]);
      // A slow answer for a circle we've since navigated away from.
      if (c.id !== latestId.current) return;
      setCircle(c);
      setUnpaid(u);
      setLoadError(undefined);
      // Track records are a nice-to-have: a failed read shouldn't break the page.
      Promise.all(c.members.map(async (m) => [m, await fetchStats(m)] as const))
        .then((pairs) => setRecords(Object.fromEntries(pairs)))
        .catch(() => {});
    } catch (e) {
      setLoadError(friendlyError(e));
    }
  }, [id]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 10_000);
    return () => clearInterval(poll);
  }, [load]);

  if (loadError && !circle)
    return (
      <div className="circle-page">
        <a href="#/app" className="back">
          ← Circles
        </a>
        <p className="error">{loadError}</p>
      </div>
    );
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
  const cancel = () => {
    setConfirmingCancel(false);
    return act("cancel", () => send((c) => c.cancel({ circle_id: id, creator: address! })));
  };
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
                      : overdue
                        ? `${circle.paid_count} of ${circle.members.length} paid and the deadline has passed. Anyone can now cover the missed ${unpaid.length === 1 ? "payment" : "payments"} from ${unpaid.length === 1 ? "that person's" : "their"} deposit and pay out. Paying now still counts, but as late.`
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
              <p className="muted">
                All {circle.members.length} pots were paid out. Safety deposits were returned, minus anything used to
                cover a missed payment.
              </p>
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
            {status === "Forming" && isCreator && !confirmingCancel && (
              <button className="btn btn-quiet btn-danger" onClick={() => setConfirmingCancel(true)} disabled={!!busy}>
                {busy === "cancel" ? "Cancelling…" : "Cancel circle"}
              </button>
            )}
          </div>

          {status === "Forming" && isCreator && confirmingCancel && (
            <div className="confirm-row" role="group" aria-label="Confirm cancelling the circle">
              <p>Cancel this circle for everyone? Each person gets their deposit back. This can't be undone.</p>
              <div className="confirm-actions">
                <button className="btn btn-warn" onClick={cancel} disabled={!!busy} autoFocus>
                  Yes, cancel it
                </button>
                <button className="btn btn-quiet" onClick={() => setConfirmingCancel(false)} disabled={!!busy}>
                  Keep it
                </button>
              </div>
            </div>
          )}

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
          <p className="muted small members-note">
            Each person's track record covers every Orbit circle they've been in.
          </p>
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
                    <span className="member-record" title={records[m] ? recordDetail(records[m]) : undefined}>
                      {m === circle.creator && "Started it · "}
                      {records[m] ? (
                        <span className={records[m].missed > 0 ? "record-has-miss" : paymentsOf(records[m]) > 0 ? "record-good" : ""}>
                          {recordSummary(records[m])}
                        </span>
                      ) : (
                        "…"
                      )}
                    </span>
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
            {Array.from({ length: status === "Forming" ? openSeats : 0 }, (_, i) => (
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
