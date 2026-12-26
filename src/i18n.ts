import type { Group, Problem } from "./api";

const th = {
  search: "ค้นหาพอร์ต โปรแกรม หรือโฟลเดอร์",
  work: "งานของคุณ", app: "โปรแกรมอื่น", system: "ของระบบ",
  workHint: "เซิร์ฟเวอร์ที่เปิดจากเทอร์มินัลหรือโปรเจกต์", systemHint: "Windows กับบริการของเครื่อง ปิดจากที่นี่ไม่ได้",
  noWork: "ไม่มีพอร์ตค้างจากงานของคุณ", noMatch: "ไม่พบ “{query}” ในพอร์ตที่เปิดอยู่",
  reachable: "เครื่องอื่นในวงแลนเข้าได้",
  close: "ปิด", closePort: "ปิดพอร์ต {ports} ของ {name}", closeAll: "ปิดทั้งหมด", dismiss: "ปิดคำเตือนนี้",
  browse: "เปิด localhost:{port} ในเบราว์เซอร์",
  ask: "ปิด {name} ไหม งานที่ยังไม่บันทึกในโปรแกรมนี้จะหายไป",
  askStarter: "{starter} เป็นตัวเปิด {name} ถ้าปิดแค่ {name} มันอาจเปิดขึ้นมาใหม่ งานที่ยังไม่บันทึกจะหายไป",
  askAll: "ปิดงานของคุณทั้ง {count} โปรแกรมไหม งานที่ยังไม่บันทึกจะหายไป",
  yes: "ปิดเลย", yesBoth: "ปิดทั้งคู่", yesOne: "ปิดแค่ {name}", closing: "กำลังปิด",
  closed: "ปิดพอร์ต {ports} แล้ว",
  back: "พอร์ต {ports} เปิดขึ้นมาอีก มีโปรแกรมอื่นคอยเปิดให้ ปิดตัวนั้นด้วย",
  now: "เพิ่งเปิด", minutes: "{n} นาที", hours: "{n} ชม.", days: "{n} วัน",
  open: "เปิดค้างอยู่ {count} พอร์ต", none: "ไม่มีพอร์ตค้าง", sure: "ปิดเลย?",
  keepRunning: "ปิดหน้าต่างแล้วยังนับพอร์ตอยู่ข้างนาฬิกา", startWithWindows: "เปิดพร้อม Windows",
  settings: "ตั้งค่า", closeSettings: "ปิดตั้งค่า", autoUpdate: "อัปเดตอัตโนมัติ", language: "ภาษา",
  version: "เวอร์ชัน {version}", check: "ตรวจอัปเดต", update: "อัปเดตเป็น {version}",
  "self.idle": "", "self.checking": "กำลังตรวจ", "self.upToDate": "ล่าสุดแล้ว",
  "self.downloading": "กำลังโหลด {percent}%",
  "self.offline": "ตรวจไม่ได้ เช็กอินเทอร์เน็ต", "self.signature": "ไม่ได้ติดตั้ง ลายเซ็นของไฟล์ไม่ถูกต้อง", "self.install": "เปิดตัวติดตั้งไม่ได้ ลองใหม่",
} as const;
export type Key = keyof typeof th;
const en: Record<Key, string> = {
  search: "Find a port, program or folder",
  work: "Your work", app: "Other programs", system: "System",
  workHint: "Servers started from a terminal or a project", systemHint: "Windows and its services. Cannot be closed from here.",
  noWork: "Nothing of yours is holding a port", noMatch: "No open port matches “{query}”",
  reachable: "Other devices on your network can reach it",
  close: "Close", closePort: "Close port {ports} of {name}", closeAll: "Close all", dismiss: "Close this warning",
  browse: "Open localhost:{port} in the browser",
  ask: "Close {name}? Anything not saved in it is lost.",
  askStarter: "{starter} started {name}. If you close only {name}, it may start again. Anything not saved is lost.",
  askAll: "Close all {count} programs of your work? Anything not saved is lost.",
  yes: "Close it", yesBoth: "Close both", yesOne: "Only {name}", closing: "Closing",
  closed: "Port {ports} is closed",
  back: "Port {ports} is open again: another program keeps starting it. Close that one too.",
  now: "just now", minutes: "{n} min", hours: "{n} h", days: "{n} d",
  open: "Open ports: {count}", none: "No port left open", sure: "Close it?",
  keepRunning: "Keep counting beside the clock after the window is closed", startWithWindows: "Start with Windows",
  settings: "Settings", closeSettings: "Close settings", autoUpdate: "Update automatically", language: "Language",
  version: "Version {version}", check: "Check for updates", update: "Update to {version}",
  "self.idle": "", "self.checking": "Checking", "self.upToDate": "Up to date",
  "self.downloading": "Downloading {percent}%",
  "self.offline": "Could not check. Check your internet.", "self.signature": "Not installed: the file is not signed by NOAH.", "self.install": "The installer did not start. Try again.",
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
export const GROUPS: readonly Group[] = ["work", "app", "system"];
