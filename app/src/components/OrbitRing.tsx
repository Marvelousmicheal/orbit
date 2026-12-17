import type { Circle } from "../lib/circle";
import { shortAddress } from "../lib/format";

type Props = {
  circle: Circle;
  unpaid: string[];
  me?: string;
  size?: number;
  /** "dark" for use on the forest-green summary card. */
  variant?: "light" | "dark";
};

/**
 * The circle drawn as an orbit: one dot per member, in payout order, starting
 * at the top and going clockwise. The member whose turn it is sits on the
 * highlighted arc; members who already received their pot are filled in.
 */
export function OrbitRing({ circle, unpaid, me, size = 320, variant = "light" }: Props) {
  const seats = circle.max_members;
  const r = size / 2 - 34;
  const c = size / 2;
  const status = circle.status.tag;
  const active = status === "Active";
  const turn = active ? circle.round : -1;

  const pos = (i: number) => {
    const angle = (i / seats) * Math.PI * 2 - Math.PI / 2;
    return { x: c + r * Math.cos(angle), y: c + r * Math.sin(angle) };
  };

  // Progress arc: how much of the orbit is complete.
  const done = status === "Completed" ? seats : active ? circle.round : 0;
  const circumference = 2 * Math.PI * r;

  return (
    <svg
      className={`orbit orbit-${variant}`}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${circle.members.length} of ${seats} members. ${active ? `Round ${circle.round + 1} of ${seats}.` : status}`}
    >
      <circle cx={c} cy={c} r={r} className="orbit-track" />
      <circle
        cx={c}
        cy={c}
        r={r}
        className="orbit-progress"
        strokeDasharray={`${(done / seats) * circumference} ${circumference}`}
        transform={`rotate(-90 ${c} ${c})`}
      />

      {Array.from({ length: seats }, (_, i) => {
        const member = circle.members[i];
        const { x, y } = pos(i);
        const received = status === "Completed" || (active && i < circle.round);
        const isTurn = i === turn;
        const owesNow = active && member && unpaid.includes(member);
        const cls = [
          "seat",
          !member && "seat-empty",
          received && "seat-received",
          isTurn && "seat-turn",
          owesNow && "seat-owes",
          member && member === me && "seat-me",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <g key={i} className={cls} transform={`translate(${x} ${y})`}>
            <title>
              {member
                ? `${member === me ? "You" : shortAddress(member)}: turn ${i + 1}${received ? " (received)" : ""}${owesNow ? " (hasn't paid this round)" : ""}`
                : "Open seat"}
            </title>
            {isTurn && <circle r={22} className="seat-halo" />}
            <circle r={15} className="seat-dot" />
            <text className="seat-label" dy="0.35em">
              {i + 1}
            </text>
          </g>
        );
      })}

      <g className="orbit-center">
        {active ? (
          <>
            <text x={c} y={c - 10} className="orbit-big">
              {circle.paid_count}/{circle.members.length}
            </text>
            <text x={c} y={c + 16} className="orbit-small">
              paid this round
            </text>
          </>
        ) : (
          <>
            <text x={c} y={c - 10} className="orbit-big">
              {status === "Forming" ? `${circle.members.length}/${seats}` : status === "Completed" ? "Done" : "—"}
            </text>
            <text x={c} y={c + 16} className="orbit-small">
              {status === "Forming" ? "seats filled" : status === "Completed" ? "everyone was paid" : "cancelled"}
            </text>
          </>
        )}
      </g>
    </svg>
  );
}
