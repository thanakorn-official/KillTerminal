import type { Holder } from "./api";
import type { T } from "./i18n";

/** What a row is searched by: a number means the start of a port, anything else a part of a name. */
export function matches(holder: Holder, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const text = [holder.name, holder.tool, holder.folder].filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => {
    const port = word.replace(/^(localhost)?:/, "");
    return (/^\d+$/.test(port) && holder.ports.some((open) => String(open).startsWith(port))) || text.includes(word);
  });
}

export function age(seconds: number, t: T): string {
  if (seconds < 60) return t("now");
  if (seconds < 3600) return t("minutes", { n: Math.floor(seconds / 60) });
  if (seconds < 86_400) return t("hours", { n: Math.floor(seconds / 3600) });
  return t("days", { n: Math.floor(seconds / 86_400) });
}

/** How long it has been open, where nothing beside it says what the time is. */
export const since = (seconds: number, t: T) => seconds < 60 ? t("now") : t("since", { age: age(seconds, t) });

/** The end of a folder, which says more than its start. */
export function shortFolder(folder: string): string {
  const parts = folder.split("\\");
  return parts.length <= 3 ? folder : `…\\${parts.slice(-2).join("\\")}`;
}

export const keyOf = ({ pid, started }: { pid: number; started: number }) => `${pid}-${started}`;

/** Keeps the rows that look the same as before, so that only the changed ones are drawn again. */
export function merge(before: readonly Holder[], now: readonly Holder[], t: T): readonly Holder[] {
  const old = new Map(before.map((holder) => [keyOf(holder), holder]));
  const looks = (holder: Holder) => JSON.stringify({ ...holder, seconds: age(holder.seconds, t) });
  const merged = now.map((holder) => {
    const known = old.get(keyOf(holder));
    return known && looks(known) === looks(holder) ? known : holder;
  });
  return merged.length === before.length && merged.every((holder, i) => holder === before[i]) ? before : merged;
}
