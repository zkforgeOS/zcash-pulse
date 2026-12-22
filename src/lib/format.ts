const ZAT = 100_000_000n;

/** 1210299356855131n becomes ["12,102,993", "56855131"]. */
export function splitZec(zat: bigint): [string, string] {
  return [(zat / ZAT).toLocaleString("en-US"), (zat % ZAT).toString().padStart(8, "0")];
}

/** Exact ZEC without trailing zeros. */
export function zec(zat: bigint): string {
  const [whole, fraction] = splitZec(zat);
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

/** Share with two decimals, rounded half up in integer arithmetic. */
export function share(part: bigint, total: bigint): string {
  if (total <= 0n) return "n/a";
  const hundredths = (part * 20_000n + total) / (total * 2n);
  if (hundredths === 0n && part > 0n) return "<0.01%";
  return `${hundredths / 100n}.${(hundredths % 100n).toString().padStart(2, "0")}%`;
}

/** Share as a number from 0 to 100. Only for drawing bars. */
export function barWidth(part: bigint, total: bigint): number {
  return total > 0n ? Number((part * 100_000n) / total) / 1000 : 0;
}

export function integer(n: number): string {
  return n.toLocaleString("en-US");
}

export function decimal(n: number, digits: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const PREFIXES = ["", "k", "M", "G", "T", "P", "E"];

export function scaled(n: number, unit: string, digits = 2): string {
  let power = 0;
  let value = n;
  while (value >= 1000 && power < PREFIXES.length - 1) {
    value /= 1000;
    power += 1;
  }
  return `${decimal(value, power === 0 ? 0 : digits)} ${PREFIXES[power]}${unit}`;
}

export function age(fromMs: number, nowMs: number): string {
  const s = Math.max(0, Math.floor((nowMs - fromMs) / 1000));
  if (s < 90) return `${s} s ago`;
  const min = Math.floor(s / 60);
  if (min < 90) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.floor(h / 24)} days ago`;
}

export function duration(seconds: number): string {
  if (seconds < 5400) return `${Math.max(1, Math.round(seconds / 60))} min`;
  if (seconds < 172_800) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86_400)} days`;
}

export function utcTime(ms: number): string {
  return `${new Date(ms).toISOString().slice(11, 19)} UTC`;
}

export function utcMinute(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
