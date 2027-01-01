/** One window: every open port, with a key that is up while the port is open and goes down when it is closed. */
import { Ask, Box, Button, Empty, Frame, IconButton, Moai, Page, Problem as Wrong, SearchField, Section, Settings, Switch, Toasts, useToasts, type SelfUpdate } from "@noah/ui";
import { ChevronDown, ChevronUp, ExternalLink, Settings2, Wifi } from "@noah/ui/signs";
import { killterminal } from "@noah/ui/statues/killterminal";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, onSelfUpdate, type Group, type Holder, type Overview, type Problem, type Settings as Set, type Who } from "./api";
import { keyOf, matches, merge, shortFolder, since } from "./holders";
import { problemText, translator, type T } from "./i18n";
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
            {port}<ExternalLink size={13} aria-hidden="true" />
          </button>
        ) : <span key={port} className="port">{port}</span>)}
      </span>
      <div className="about">
        <p className="name">{shown}{tool && <small>{name}</small>}</p>
        {folder && <p title={folder}>{shortFolder(folder)}</p>}
        {holder.reachable && mine && <p className="lan"><Wifi size={14} aria-hidden="true" />{t("reachable")}</p>}
      </div>
      {holder.started > 0 && <p className="facts"><span>{since(holder.seconds, t)}</span><span>{holder.megabytes} MB</span></p>}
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

export function App() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [self, setSelf] = useState<SelfUpdate>({ step: "idle" });
  const [holders, setHolders] = useState<readonly Holder[] | null>(null);
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [closing, setClosing] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState<{ problem: Problem } | { back: string } | null>(null);
  const { toasts, say, drop } = useToasts();
  const [setting, setSetting] = useState(false);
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
      if (event.key === "Escape") setAsking(null);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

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
    if (problem) setSaid({ problem });
    else if (back.length > 0) setSaid({ back: back.join(", ") });
    else say({ text: t(ports.length === 1 ? "closed" : "closedMany", { ports: ports.join(", ") }) });
  }, [look, say, t]);
  const portsOf = useRef<readonly Holder[]>([]);
  portsOf.current = holders ?? [];
  const closeOne = useCallback((targets: Who[]) => {
    const last = targets.at(-1);
    const row = portsOf.current.find((holder) => last && keyOf(holder) === keyOf(last));
    void close(targets, row?.ports ?? [], targets.length === 1 && row?.starter != null);
  }, [close]);

  if (!overview || !holders) return null;
  const { settings } = overview;
  const change = (part: Partial<Set>) => {
    const next = { ...settings, ...part };
    void api.saveSettings(next).then(() => setOverview({ ...overview, settings: next }), (problem: Problem) => setSaid({ problem }));
  };
  const start = (on: boolean) => {
    void api.setStartWithWindows(on).then(() => setOverview({ ...overview, startWithWindows: on }), (problem: Problem) => setSaid({ problem }));
  };

  const found = holders.filter((holder) => matches(holder, query));
  const of = (group: Group) => found.filter((holder) => holder.group === group);
  const rows = (group: Group) => (
    <Box label={t(group)}>{of(group).map((holder) => (
      <Row key={keyOf(holder)} holder={holder} t={t} asking={asking === keyOf(holder)} closing={closing.has(keyOf(holder))} onAsk={setAsking} onClose={closeOne} />
    ))}</Box>
  );
  const others = (
    <>
      {of("app").length > 0 && <Section title={t("app")}>{rows("app")}</Section>}
      {of("system").length > 0 && (
        <Section title={t("system")} hint={t("systemHint")} actions={!query && (
          <Button icon={systemOpen ? ChevronUp : ChevronDown} aria-expanded={systemOpen} onClick={() => setSystemOpen(!systemOpen)}>{systemOpen ? t("fold") : t("unfold", { count: of("system").length })}</Button>
        )}>{(systemOpen || query) && rows("system")}</Section>
      )}
    </>
  );
  const work = of("work");
  const ports = work.flatMap((holder) => holder.ports);

  return (
    <Frame of={killterminal} name="KillTerminal" at={setting ? "settings" : query ? "found" : "ports"} top={<>
      <SearchField ref={search} autoFocus label={t("search")} value={query} onChange={(text) => { setQuery(text); setAsking(null); setSetting(false); }} />
      {(self.step === "available" || self.step === "ready") && <Button kind="primary" onClick={() => void api.installUpdate()}>{t("update", { version: self.version })}</Button>}
      <IconButton icon={Settings2} name={t("settings")} aria-pressed={setting} onClick={() => setSetting(!setting)} />
    </>}>
      {said && <Wrong close={{ name: t("dismiss"), run: () => setSaid(null) }}>{"problem" in said ? problemText(language, said.problem) : t("back", { ports: said.back })}</Wrong>}
      {setting ? (
        <Settings of={killterminal} name="KillTerminal" version={overview.version} language={language} onLanguage={(language) => change({ language })}
          start={{ on: overview.startWithWindows, onChange: start }}
          work={<Switch label={t("keepRunning")} hint={t("keepHint")} on={settings.keepRunning} onChange={(keepRunning) => change({ keepRunning })} />}
          update={self} auto={settings.autoUpdate} onAuto={(autoUpdate) => change({ autoUpdate })} onCheck={() => void api.checkUpdate()} onInstall={() => void api.installUpdate()}
          licence={licence} parts={parts} onClose={() => setSetting(false)} />
      ) : query ? (
        <Page title={found.length === 0 ? t("noMatch", { query }) : t(found.length === 1 ? "foundOne" : "found", { count: found.length })}>
          {found.length === 0 && <Empty picture={<Moai of={killterminal} size={132} state="ghost" />}><Button onClick={() => { setQuery(""); search.current?.focus(); }}>{t("all")}</Button></Empty>}
          {work.length > 0 && <Section title={t("work")}>{rows("work")}</Section>}
          {others}
        </Page>
      ) : (
        <Page title={t(ports.length === 0 ? "free" : ports.length === 1 ? "heldOne" : "held", { count: ports.length })} lead={ports.length > 0 && t("workHint")} picture={ports.length > 0 && asking !== "all" && <Moai of={killterminal} unit={44} />}
          actions={work.length > 1 && <Button aria-expanded={asking === "all"} onClick={() => setAsking(asking === "all" ? null : "all")}>{t("closeAll")}</Button>}>
          {asking === "all" && work.length > 1 && (
            <Ask danger text={t("askAll", { count: work.length })} close={{ name: t("dismiss"), run: () => setAsking(null) }}>
              <Button kind="danger" onClick={() => void close(work, ports)}>{t("closeAll")}</Button>
            </Ask>
          )}
          {work.length > 0 ? rows("work") : <Empty picture={<Moai of={killterminal} size={148} />} text={t("freeHint")} />}
          {others}
        </Page>
      )}
      <Toasts toasts={toasts} closeName={t("dismissNote")} onDrop={drop} />
    </Frame>
  );
}
