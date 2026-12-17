const PALETTE: [string, string][] = [
  ["#c6f36b", "#123d2f"],
  ["#ffc09f", "#6b2a0e"],
  ["#b7dcff", "#0d3a5f"],
  ["#f8d66d", "#4d3800"],
  ["#dcc4ff", "#3d1d6b"],
  ["#a6ead0", "#0c4a35"],
  ["#ffb0c0", "#62162a"],
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

type Props = { id: string; name?: string; size?: number; ring?: boolean };

/** A coloured disc with initials, stable for a given address or name. */
export function Avatar({ id, name, size = 32, ring }: Props) {
  const [bg, fg] = PALETTE[hash(id) % PALETTE.length];
  const text = name ? name.slice(0, 1) : id.slice(1, 3);
  return (
    <span
      className={`avatar${ring ? " avatar-ring" : ""}`}
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}

export function AvatarStack({ ids, max = 4, size = 28 }: { ids: string[]; max?: number; size?: number }) {
  const shown = ids.slice(0, max);
  const extra = ids.length - shown.length;
  return (
    <span className="avatar-stack">
      {shown.map((id) => (
        <Avatar key={id} id={id} size={size} ring />
      ))}
      {extra > 0 && (
        <span className="avatar avatar-ring avatar-more" style={{ width: size, height: size, fontSize: size * 0.36 }}>
          +{extra}
        </span>
      )}
    </span>
  );
}
