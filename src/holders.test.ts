import { expect, test } from "vitest";
import type { Holder } from "./api";
import { age, matches, merge, shortFolder } from "./holders";
import { translator } from "./i18n";

const t = translator("en");
const vite: Holder = {
  pid: 10, started: 5, name: "node", ports: [5173, 24678], reachable: false, group: "work",
  tool: "Vite", folder: "C:\\Users\\me\\code\\shop", starter: null, seconds: 70, megabytes: 90,
};

test("finds by port, program, tool and folder", () => {
  for (const query of ["", "5173", "51", ":5173", "localhost:5173", "vite", "NODE", "shop", "node 5173"]) expect(matches(vite, query), query).toBe(true);
  for (const query of ["173", "8080", "deno", "node 8080"]) expect(matches(vite, query), query).toBe(false);
});

test("an age is told in one unit", () => {
  expect([5, 60, 7199, 7200, 200_000].map((seconds) => age(seconds, t))).toEqual(["just now", "1 min", "1 h", "2 h", "2 d"]);
});

test("a long folder keeps its end", () => {
  expect(shortFolder("C:\\Users\\me\\code\\shop")).toBe("…\\code\\shop");
  expect(shortFolder("C:\\code\\shop")).toBe("C:\\code\\shop");
});

test("rows that look the same stay the same objects", () => {
  const before = [vite];
  expect(merge(before, [{ ...vite, seconds: 80 }], t)).toBe(before);
  const later = merge(before, [{ ...vite, seconds: 80 }, { ...vite, pid: 11 }], t);
  expect(later[0]).toBe(vite);
  expect(later).toHaveLength(2);
  expect(merge(before, [{ ...vite, ports: [5173] }], t)[0]).not.toBe(vite);
});
