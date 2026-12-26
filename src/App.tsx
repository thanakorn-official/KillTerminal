/** One window: every open port as a key that is up while the port is open and goes down when it is closed. */
import { About, Actions, Ask, Button, Choice, Hint, IconButton, Mark, Moai, Panel, Problem as Wrong, Switch } from "@noah/ui";
import { ChevronDown, ChevronUp, ExternalLink, Search, Settings2, Wifi } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, onSelfUpdate, type Group, type Holder, type Overview, type Problem, type SelfUpdate, type Settings, type Who } from "./api";
import { age, keyOf, matches, merge, shortFolder } from "./holders";
import { GROUPS, problemText, translator, type T } from "./i18n";
import licence from "../LICENSE?raw";

const parts = () => import("../THIRD_PARTY_NOTICES.txt?raw").then((file) => file.default);

/** How often the list is read again while the window is in view. */
const EVERY = 1500;
/** The same while another window has the focus. */
const ASIDE = 4000;
/** How long what started a program gets to start it again. */
const AGAIN = 900;

interface RowProps {
  holder: Holder;
  t: T;
  asking: boolean;
  closing: boolean;
  onAsk: (key: string | null) => void;
  onClose: (targets: Who[]) => void;
}

const Row = memo(function Row({ holder, t, asking, closing, onAsk, onClose }: RowProps) {
  const { name, ports, tool, folder, starter, group } = holder;
  const shown = tool ?? name;
  // Two of the same name are told apart by their number.
  const starterName = starter && (starter.name === shown ? `${starter.name} ${starter.pid}` : starter.name);
  const mine = group !== "system";
  return (
    <li className="holder" data-group={group} data-closing={closing ? "" : undefined}>
      <span className="ports">
        {ports.map((port) => mine ? (
          <button key={port} type="button" className="port" title={t("browse", { port })} aria-label={t("browse", { port })} onClick={() => void api.browse(port)}>
            {port}<ExternalLink size={12} aria-hidden="true" />
          </button>
        ) : <span key={port} className="port">{port}</span>)}
      </span>
      <div className="about">
        <h3>{shown}{tool && <small>{name}</small>}{holder.reachable && mine && <span className="lan" title={t("reachable")}><Wifi size={14} aria-label={t("reachable")} /></span>}</h3>
        {folder && <p title={folder}>{shortFolder(folder)}</p>}
      </div>
      {holder.started > 0 && <p className="facts"><span>{age(holder.seconds, t)}</span><span>{holder.megabytes} MB</span></p>}
      {mine && (
        <button type="button" className="kill" aria-label={t("closePort", { ports: ports.join(", "), name: shown })} aria-expanded={asking} disabled={closing} onClick={() => onAsk(asking ? null : keyOf(holder))}>
          <span>{t(closing ? "closing" : "close")}</span>
        </button>
      )}
      {asking && !closing && (
        <Ask danger text={starterName ? t("askStarter", { starter: starterName, name: shown }) : t("ask", { name: shown })} close={{ name: t("dismiss"), run: () => onAsk(null) }}>
          {/* The one that started it goes first; what it started goes with it. */}
          <Button kind="danger" onClick={() => onClose(starter ? [starter, holder] : [holder])}>{t(starter ? "yesBoth" : "yes")}</Button>
          {starter && <Button onClick={() => onClose([holder])}>{t("yesOne", { name: shown })}</Button>}
        </Ask>
      )}
    </li>
  );
});

function selfText(self: SelfUpdate, t: T): string {
  if (self.step === "failed") return t(`self.${self.reason}`);
  if (self.step === "downloading") return t("self.downloading", { percent: self.percent });
  if (self.step === "available" || self.step === "ready") return "";
  return t(`self.${self.step}`);
}

function Options({ overview, self, t, change, start, close }: { overview: Overview; self: SelfUpdate; t: T; change: (part: Partial<Settings>) => void; start: (on: boolean) => void; close: () => void }) {
  return (
    <Panel title={t("settings")} close={{ name: t("closeSettings"), run: close }}>
      <Switch label={t("keepRunning")} on={overview.settings.keepRunning} onChange={(keepRunning) => change({ keepRunning })} />
      <Switch label={t("startWithWindows")} on={overview.startWithWindows} onChange={start} />
      <Switch label={t("autoUpdate")} on={overview.settings.autoUpdate} onChange={(autoUpdate) => change({ autoUpdate })} />
      <Choice label={t("language")} value={overview.settings.language} options={[["th", "ไทย"], ["en", "English"]]} onPick={(language) => change({ language })} />
      <div className="version">
        <Hint role="status">{t("version", { version: overview.version })} {selfText(self, t)}</Hint>
        <Button disabled={self.step === "checking" || self.step === "downloading"} onClick={() => void api.checkUpdate()}>{t("check")}</Button>
      </div>
      <About of="killterminal" name="KillTerminal" language={overview.settings.language} licence={licence} parts={parts} />
    </Panel>
  );
}

export function App() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [self, setSelf] = useState<SelfUpdate>({ step: "idle" });
  const [holders, setHolders] = useState<readonly Holder[] | null>(null);
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [closing, setClosing] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState<{ problem: Problem } | { closed: string } | { back: string } | null>(null);
  const [options, setOptions] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const language = overview?.settings.language ?? "th";
  const t = useMemo(() => translator(language), [language]);
  const look = useCallback(async () => {
    const now = await api.look();
    setHolders((before) => merge(before ?? [], now, t));
    return now;
  }, [t]);

  useEffect(() => {
    void api.overview().then(setOverview);
    void api.selfUpdate().then(setSelf);
    const stop = onSelfUpdate(setSelf);
    return () => { void stop.then((off) => off()); };
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  // Reads the list again and again, one at a time, and not while nobody can see it.
  useEffect(() => {
    let timer = 0;
    let over = false;
    const next = async () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      await look().catch(() => {});
      if (!over) { window.clearTimeout(timer); timer = window.setTimeout(next, document.hasFocus() ? EVERY : ASIDE); }
    };
    void next();
    document.addEventListener("visibilitychange", next);
    window.addEventListener("focus", next);
    return () => { over = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", next); window.removeEventListener("focus", next); };
  }, [look]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === "f" && event.ctrlKey) { event.preventDefault(); search.current?.select(); }
      if (event.key === "Escape") { setAsking(null); setOptions(false); }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  useEffect(() => {
    if (!said || !("closed" in said)) return;
    const timer = window.setTimeout(() => setSaid(null), 4000);
    return () => window.clearTimeout(timer);
  }, [said]);

  const close = useCallback(async (targets: Who[], ports: number[], mayReturn = false) => {
    const keys = targets.map(keyOf);
    setAsking(null);
    setSaid(null);
    setClosing((now) => new Set([...now, ...keys]));
    let problem: Problem | null = null;
    for (const target of targets) await api.close(target).catch((error: Problem) => { problem ??= error; });
    if (mayReturn && !problem) await new Promise((done) => setTimeout(done, AGAIN));
    const now = await look().catch(() => []);
    const back = ports.filter((port) => now.some((holder) => holder.ports.includes(port)));
    setClosing((now) => new Set([...now].filter((key) => !keys.includes(key))));
    setSaid(problem ? { problem } : back.length > 0 ? { back: back.join(", ") } : { closed: ports.join(", ") });
  }, [look]);
  const portsOf = useRef<readonly Holder[]>([]);
  portsOf.current = holders ?? [];
  const closeOne = useCallback((targets: Who[]) => {
    const last = targets.at(-1);
    const row = portsOf.current.find((holder) => last && keyOf(holder) === keyOf(last));
    void close(targets, row?.ports ?? [], targets.length === 1 && row?.starter != null);
  }, [close]);

  if (!overview || !holders) return null;
  const found = holders.filter((holder) => matches(holder, query));
  const change = (part: Partial<Settings>) => {
    const settings = { ...overview.settings, ...part };
    void api.saveSettings(settings).then(() => setOverview({ ...overview, settings }), (problem: Problem) => setSaid({ problem }));
  };
  const start = (on: boolean) => {
    void api.setStartWithWindows(on).then(() => setOverview({ ...overview, startWithWindows: on }), (problem: Problem) => setSaid({ problem }));
  };

  const hush = { name: t("dismiss"), run: () => setSaid(null) };
  const section = (group: Group) => {
    const rows = found.filter((holder) => holder.group === group);
    const folded = group === "system" && !systemOpen && !query;
    if (rows.length === 0 && (group !== "work" || query)) return null;
    return (
      <section key={group} aria-labelledby={group}>
        <header>
          <h2 id={group}>{t(group)}</h2>
          <Hint>{group === "work" ? t("workHint") : group === "system" ? t("systemHint") : ""}</Hint>
          {group === "system" && !query && <Button icon={folded ? ChevronDown : ChevronUp} aria-label={t("system")} aria-expanded={!folded} onClick={() => setSystemOpen(folded)}>{rows.length}</Button>}
          {group === "work" && rows.length > 1 && <Button aria-expanded={asking === "all"} onClick={() => setAsking(asking === "all" ? null : "all")}>{t("closeAll")}</Button>}
        </header>
        {group === "work" && asking === "all" && rows.length > 1 && (
          <Ask danger text={t("askAll", { count: rows.length })} close={{ name: t("dismiss"), run: () => setAsking(null) }}>
            <Button kind="danger" onClick={() => void close(rows, rows.flatMap((row) => row.ports))}>{t("closeAll")}</Button>
          </Ask>
        )}
        {rows.length === 0 && <div className="none"><Moai of="killterminal" size={104} state="ghost" /><p>{t("noWork")}</p></div>}
        {!folded && <ul>{rows.map((holder) => (
          <Row key={keyOf(holder)} holder={holder} t={t} asking={asking === keyOf(holder)} closing={closing.has(keyOf(holder))} onAsk={setAsking} onClose={closeOne} />
        ))}</ul>}
      </section>
    );
  };

  return (
    <>
      <div className="top">
        <Mark of="killterminal" size={46} />
        <h1>KillTerminal</h1>
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <input ref={search} type="search" autoFocus spellCheck={false} aria-label={t("search")} placeholder={t("search")} value={query} onChange={(event) => { setQuery(event.target.value); setOptions(false); }} />
        </label>
        {(self.step === "available" || self.step === "ready") && <Actions><Button kind="primary" onClick={() => void api.installUpdate()}>{t("update", { version: self.version })}</Button></Actions>}
        <IconButton icon={Settings2} name={t("settings")} aria-pressed={options} onClick={() => setOptions(!options)} />
      </div>
      <main>
        {options && <Options overview={overview} self={self} t={t} change={change} start={start} close={() => setOptions(false)} />}
        {said && "problem" in said && <Wrong close={hush}>{problemText(language, said.problem)}</Wrong>}
        {said && "back" in said && <Wrong close={hush}>{t("back", { ports: said.back })}</Wrong>}
        {!options && GROUPS.map(section)}
        {!options && found.length === 0 && query && <p className="none">{t("noMatch", { query })}</p>}
      </main>
      <p className="closed" role="status" data-shown={said && "closed" in said ? "" : undefined}>{said && "closed" in said ? t("closed", { ports: said.closed }) : ""}</p>
    </>
  );
}
