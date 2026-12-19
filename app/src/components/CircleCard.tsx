import type { Circle } from "../lib/circle";
import { formatAmount, formatPeriod, tokenSymbol } from "../lib/format";
import { AvatarStack } from "./Avatar";

export function statusLabel(c: Circle): string {
  switch (c.status.tag) {
    case "Forming":
      return "Filling up";
    case "Active":
      return `Round ${c.round + 1} of ${c.members.length}`;
    case "Completed":
      return "Completed";
    case "Cancelled":
      return "Cancelled";
  }
}

/** Share of the circle that's done: seats filled while forming, rounds paid once running. */
export function progressOf(c: Circle): number {
  switch (c.status.tag) {
    case "Forming":
      return c.members.length / c.max_members;
    case "Active":
      return c.round / c.members.length;
    case "Completed":
      return 1;
    case "Cancelled":
      return 0;
  }
}

export function CircleCard({ circle: c, address }: { circle: Circle; address?: string }) {
  const pot = c.contribution * BigInt(c.max_members);
  const myTurn = address ? c.members.indexOf(address) : -1;
  const symbol = tokenSymbol(c.token);
  const tag = c.status.tag.toLowerCase();
  return (
    <a href={`#/c/${c.id}`} className="ccard">
      <div className="ccard-top">
        <h3>{c.name}</h3>
        <span className={`pill pill-${tag}`}>{statusLabel(c)}</span>
      </div>
      <p className="ccard-pot">
        {formatAmount(pot)} <small>{symbol} pot</small>
      </p>
      <p className="ccard-meta">
        {formatAmount(c.contribution)} each, {formatPeriod(Number(c.period))}
      </p>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.round(progressOf(c) * 100)}%` }} />
      </div>
      <div className="ccard-foot">
        <AvatarStack ids={c.members} />
        <span className="ccard-seats">
          {c.status.tag === "Forming" ? `${c.members.length} of ${c.max_members} joined` : `${c.members.length} ${c.members.length === 1 ? "person" : "people"}`}
        </span>
        {myTurn >= 0 && c.status.tag !== "Completed" && c.status.tag !== "Cancelled" && (
          <span className="ccard-you">
            {c.status.tag === "Active" && myTurn < c.round ? "You've been paid" : `Your turn: ${myTurn + 1}`}
          </span>
        )}
      </div>
    </a>
  );
}
