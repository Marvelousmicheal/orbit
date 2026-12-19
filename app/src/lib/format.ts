import { config, tokens } from "./config";

const UNIT = 10n ** BigInt(config.decimals);

/** 1234500000n -> "123.45" */
export function formatAmount(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / UNIT;
  const frac = (abs % UNIT).toString().padStart(config.decimals, "0").replace(/0+$/, "");
  const cents = frac.length < 2 ? frac.padEnd(2, "0") : frac;
  return `${negative ? "-" : ""}${whole.toLocaleString("en-US")}.${cents}`;
}

/** "123.45" -> 1234500000n. Throws on bad input. */
export function parseAmount(text: string): bigint {
  const t = text.trim();
  if (!/^\d+(\.\d{1,7})?$/.test(t)) throw new Error("Enter an amount like 50 or 12.50");
  const [whole, frac = ""] = t.split(".");
  return BigInt(whole) * UNIT + BigInt(frac.padEnd(config.decimals, "0"));
}

export function shortAddress(a: string): string {
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

export function formatPeriod(seconds: number): string {
  const day = 86_400;
  if (seconds % (7 * day) === 0) {
    const w = seconds / (7 * day);
    return w === 1 ? "every week" : `every ${w} weeks`;
  }
  if (seconds % day === 0) {
    const d = seconds / day;
    return d === 1 ? "every day" : `every ${d} days`;
  }
  if (seconds % 3600 === 0) return `every ${seconds / 3600} h`;
  return `every ${Math.round(seconds / 60)} min`;
}

/** Human countdown: "3 days left", "5 min left", "2 h overdue". */
export function formatCountdown(deadline: number, now: number): string {
  const diff = deadline - now;
  const abs = Math.abs(diff);
  const unit =
    abs >= 86_400 ? `${Math.floor(abs / 86_400)} day${abs >= 172_800 ? "s" : ""}` :
    abs >= 3600 ? `${Math.floor(abs / 3600)} h` :
    abs >= 60 ? `${Math.floor(abs / 60)} min` : `${abs} s`;
  return diff >= 0 ? `${unit} left` : `${unit} overdue`;
}

/** Display name for the token a circle uses. */
export function tokenSymbol(tokenId: string): string {
  return tokens.find((t) => t.id === tokenId)?.symbol ?? shortAddress(tokenId);
}

/** A balance to the cent (rounded down, never overstated), or a dash while it's loading. */
export function showBalance(value: bigint | undefined): string {
  if (value === undefined) return "—";
  const cent = UNIT / 100n;
  return formatAmount((value / cent) * cent);
}
