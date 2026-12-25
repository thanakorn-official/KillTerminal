import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface Who { pid: number; started: number; name: string }
export type Group = "work" | "app" | "system";
export interface Holder extends Who {
  ports: number[];
  reachable: boolean;
  group: Group;
  tool: string | null;
  folder: string | null;
  starter: Who | null;
  seconds: number;
  megabytes: number;
}
export interface Settings { language: "th" | "en"; autoUpdate: boolean; keepRunning: boolean }
export interface Overview { settings: Settings; startWithWindows: boolean; version: string }
export type Problem = "protected" | "rights" | "stays" | "disk";
export type SelfUpdate =
  | { step: "idle" | "checking" | "upToDate" }
  | { step: "available" | "ready"; version: string; notes: string }
  | { step: "downloading"; version: string; percent: number }
  | { step: "failed"; reason: "offline" | "signature" | "install" };

export const api = {
  overview: () => invoke<Overview>("overview"),
  saveSettings: (settings: Settings) => invoke<void>("save_settings", { settings }),
  setStartWithWindows: (on: boolean) => invoke<void>("set_start_with_windows", { on }),
  look: () => invoke<Holder[]>("look"),
  close: ({ pid, started }: Who) => invoke<void>("close", { pid, started }),
  browse: (port: number) => invoke<void>("browse", { port }),
  selfUpdate: () => invoke<SelfUpdate>("self_update_state"),
  checkUpdate: () => invoke<void>("self_update_check"),
  installUpdate: () => invoke<void>("self_update_install"),
  fitCard: (height: number, first: boolean) => invoke<void>("card_fit", { height, first }),
  closeCard: () => invoke<void>("card_close"),
};
export const onSelfUpdate = (run: (state: SelfUpdate) => void) =>
  listen<SelfUpdate>("noah://self-update", (event) => run(event.payload));
