import type { Problem } from "./api";

const th = {
  search: "ค้นหาพอร์ต โปรแกรม หรือโฟลเดอร์",
  work: "งานของคุณ", app: "โปรแกรมอื่น", system: "ของระบบ",
  workHint: "เซิร์ฟเวอร์ที่เปิดจากเทอร์มินัลหรือโปรเจกต์", systemHint: "Windows กับบริการของเครื่อง ปิดจากที่นี่ไม่ได้",
  held: "งานของคุณเปิดค้าง {count} พอร์ต", heldOne: "งานของคุณเปิดค้าง 1 พอร์ต", free: "ไม่มีพอร์ตค้างจากงานของคุณ",
  freeHint: "เปิดเซิร์ฟเวอร์จากเทอร์มินัลเมื่อไร จะขึ้นที่นี่ให้ปิดได้",
  found: "พบ {count} โปรแกรม", foundOne: "พบ 1 โปรแกรม", all: "ดูพอร์ตทั้งหมด", unfold: "แสดง {count} รายการ", fold: "ซ่อน",
  noWork: "ไม่มีพอร์ตค้างจากงานของคุณ", noMatch: "ไม่พบ “{query}” ในพอร์ตที่เปิดอยู่",
  reachable: "เครื่องอื่นในวงแลนเข้าได้",
  close: "ปิด", closePort: "ปิดพอร์ต {ports} ของ {name}", closeAll: "ปิดทั้งหมด", dismiss: "ปิดคำเตือนนี้",
  browse: "เปิด localhost:{port} ในเบราว์เซอร์",
  ask: "ปิด {name} ไหม งานที่ยังไม่บันทึกในโปรแกรมนี้จะหายไป",
  askStarter: "{starter} เป็นตัวเปิด {name} ถ้าปิดแค่ {name} มันอาจเปิดขึ้นมาใหม่ งานที่ยังไม่บันทึกจะหายไป",
  askAll: "ปิดงานของคุณทั้ง {count} โปรแกรมไหม งานที่ยังไม่บันทึกจะหายไป",
  yes: "ปิดเลย", yesBoth: "ปิดทั้งคู่", yesOne: "ปิดแค่ {name}", closing: "กำลังปิด",
  closed: "ปิดพอร์ต {ports} แล้ว", closedMany: "ปิดพอร์ต {ports} แล้ว", dismissNote: "ปิดข้อความนี้",
  back: "พอร์ต {ports} เปิดขึ้นมาอีก มีโปรแกรมอื่นคอยเปิดให้ ปิดตัวนั้นด้วย",
  since: "เปิดมา {age}", now: "เพิ่งเปิด", minutes: "{n} นาที", hours: "{n} ชม.", days: "{n} วัน",
  open: "เปิดค้างอยู่ {count} พอร์ต", none: "ไม่มีพอร์ตค้าง", sure: "ปิดเลย?",
  keepRunning: "ปิดหน้าต่างแล้วยังนับพอร์ตอยู่", keepHint: "KillTerminal อยู่ในแถบไอคอนข้างนาฬิกา",
  settings: "ตั้งค่า",
  update: "อัปเดตเป็น {version}",
} as const;
export type Key = keyof typeof th;
const en: Record<Key, string> = {
  search: "Find a port, program or folder",
  work: "Your work", app: "Other programs", system: "System",
  workHint: "Servers started from a terminal or a project", systemHint: "Windows and its services. Cannot be closed from here.",
  held: "Your work holds {count} ports", heldOne: "Your work holds 1 port", free: "Nothing of yours holds a port",
  freeHint: "Start a server from a terminal and it shows up here, with a key to close it.",
  found: "{count} programs found", foundOne: "1 program found", all: "Show every port", unfold: "Show {count}", fold: "Hide",
  noWork: "Nothing of yours is holding a port", noMatch: "No open port matches “{query}”",
  reachable: "Other devices on your network can reach it",
  close: "Close", closePort: "Close port {ports} of {name}", closeAll: "Close all", dismiss: "Close this warning",
  browse: "Open localhost:{port} in the browser",
  ask: "Close {name}? Anything not saved in it is lost.",
  askStarter: "{starter} started {name}. If you close only {name}, it may start again. Anything not saved is lost.",
  askAll: "Close all {count} programs of your work? Anything not saved is lost.",
  yes: "Close it", yesBoth: "Close both", yesOne: "Only {name}", closing: "Closing",
  closed: "Port {ports} is closed", closedMany: "Ports {ports} are closed", dismissNote: "Close this message",
  back: "Open again: {ports}. Another program keeps starting it. Close that one too.",
  since: "Open for {age}", now: "just now", minutes: "{n} min", hours: "{n} h", days: "{n} d",
  open: "Open ports: {count}", none: "No port left open", sure: "Close it?",
  keepRunning: "Keep counting after the window is closed", keepHint: "KillTerminal stays next to the clock.",
  settings: "Settings",
  update: "Update to {version}",
};
const problems: Record<"th" | "en", Record<Problem, string>> = {
  th: {
    protected: "ปิดไม่ได้ เป็นส่วนของระบบ",
    rights: "ปิดไม่ได้ โปรแกรมนี้เปิดด้วยสิทธิ์ผู้ดูแล ปิดจาก Task Manager แทน",
    stays: "สั่งปิดแล้วแต่ยังไม่ปิด ลองอีกครั้ง",
    disk: "บันทึกไม่ได้ เช็กพื้นที่ว่างในเครื่อง",
  },
  en: {
    protected: "Not closed: it is part of the system.",
    rights: "Not closed: it runs as an administrator. Close it from Task Manager.",
    stays: "It was told to close and is still there. Try again.",
    disk: "Could not save. Check your free disk space.",
  },
};
export type T = (key: Key, values?: Record<string, string | number>) => string;
export function translator(language: "th" | "en"): T {
  const texts: Record<Key, string> = language === "th" ? th : en;
  return (key, values = {}) => texts[key].replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
}
export const problemText = (language: "th" | "en", problem: Problem) => problems[language][problem];
