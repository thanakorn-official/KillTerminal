/** The card beside the tray: the ports the user's own work has left open, and a switch for each. */
import { Button, Card, Problem as Wrong } from "@noah/ui";
import { killterminal } from "@noah/ui/statues/killterminal";
import { useCallback, useEffect, useState } from "react";
import { api, type Holder, type Overview, type Problem } from "./api";
import { age, keyOf } from "./holders";
import { problemText, translator } from "./i18n";

const EVERY = 2000;

export function TrayCard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [holders, setHolders] = useState<Holder[] | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const look = useCallback(() => api.look().then((all) => setHolders(all.filter((holder) => holder.group === "work"))), []);
  useEffect(() => {
    const load = () => { setAsking(null); setProblem(null); void api.overview().then(setOverview); void look(); };
    load();
    const timer = window.setInterval(() => { if (document.hasFocus()) void look(); }, EVERY);
    window.addEventListener("focus", load);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", load); };
  }, [look]);
  if (!overview || !holders) return null;
  const { language } = overview.settings;
  document.documentElement.lang = language;
  const t = translator(language);
  const ports = holders.reduce((sum, holder) => sum + holder.ports.length, 0);

  const press = async (holder: Holder) => {
    const key = keyOf(holder);
    if (asking !== key) return setAsking(key);
    setAsking(null);
    setClosing(key);
    // The one that started it goes first, or it would start it again.
    let wrong: Problem | null = null;
    for (const target of holder.starter ? [holder.starter, holder] : [holder]) await api.close(target).catch((error: Problem) => { wrong ??= error; });
    setProblem(wrong);
    await look();
    setClosing(null);
  };

  return (
    <Card of={killterminal} title={ports ? t("open", { count: ports }) : t("none")} text={ports ? t("workHint") : t("noWork")} onFit={api.fitCard} onClose={api.closeCard}>
      {problem && <Wrong>{problemText(language, problem)}</Wrong>}
      {ports > 0 && (
        <ul className="ui-rows">
          {holders.map((holder) => {
            const key = keyOf(holder);
            const sure = asking === key;
            const name = holder.tool ?? holder.name;
            return (
              <li key={key}>
                <span>{holder.ports.join(" ")}<small>{name} {age(holder.seconds, t)}</small></span>
                <Button kind={sure ? "danger" : "plain"} disabled={closing === key} aria-label={sure ? undefined : t("closePort", { ports: holder.ports.join(", "), name })} onClick={() => void press(holder)}>
                  {t(closing === key ? "closing" : sure ? "sure" : "close")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
