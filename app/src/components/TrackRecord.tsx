import type { Stats } from "../lib/circle";

/** Payments made so far: on time, late, or missed (covered by the deposit). */
export function paymentsOf(s: Stats): number {
  return s.on_time + s.late + s.missed;
}

/** Share of payments made on time, 0–100, or undefined with no history. */
export function onTimeRate(s: Stats): number | undefined {
  const total = paymentsOf(s);
  return total === 0 ? undefined : Math.round((s.on_time / total) * 100);
}

export function recordSummary(s: Stats): string {
  const total = paymentsOf(s);
  if (total === 0) return "No payments yet";
  const parts = [`${s.on_time} of ${total} on time`];
  if (s.late > 0) parts.push(`${s.late} late`);
  if (s.missed > 0) parts.push(`${s.missed} missed`);
  return parts.join(" · ");
}

export function recordDetail(s: Stats): string {
  return `${s.on_time} on time, ${s.late} late, ${s.missed} missed, ${s.circles_completed} circle${
    s.circles_completed === 1 ? "" : "s"
  } completed`;
}

/** The signed-in person's own record, for the dashboard. */
export function TrackRecordCard({ stats, failed }: { stats?: Stats; failed?: boolean }) {
  const rate = stats && onTimeRate(stats);
  return (
    <div className="record">
      <div className="record-head">
        <h2>Your track record</h2>
        <p className="muted small">Kept by the contract, across every circle</p>
      </div>
      {!stats ? (
        <p className="muted">{failed ? "Couldn't load your record. Refresh to try again." : "Loading…"}</p>
      ) : paymentsOf(stats) === 0 ? (
        <p className="muted">
          Nothing yet. Every payment you make in a circle is recorded here, on time or not.
        </p>
      ) : (
        <>
          <p className="record-rate">
            {rate}% <small>on time</small>
          </p>
          <dl className="record-stats">
            <div>
              <dt>On time</dt>
              <dd>{stats.on_time}</dd>
            </div>
            <div>
              <dt>Late</dt>
              <dd>{stats.late}</dd>
            </div>
            <div>
              <dt>Missed</dt>
              <dd className={stats.missed > 0 ? "warn" : ""}>{stats.missed}</dd>
            </div>
            <div>
              <dt>Circles done</dt>
              <dd>{stats.circles_completed}</dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );
}
