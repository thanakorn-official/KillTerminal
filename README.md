# KillTerminal

ดูว่าโปรแกรมไหนเปิดพอร์ตค้างไว้บน Windows แล้วปิดได้ในสองคลิก เป็น Toolkit ของ [NOAH](https://github.com/thanakorn-official/NOAH) และใช้เดี่ยว ๆ ได้

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/window-dark.png">
  <img src="docs/window-light.png" alt="หน้าต่าง KillTerminal: หัวข้อบอกว่างานของคุณเปิดค้าง 4 พอร์ต ข้างใต้เป็นแต่ละโปรแกรมพร้อมปุ่มปิด" width="780">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/card-dark.png">
  <img src="docs/card-light.png" alt="การ์ดข้างนาฬิกา: พอร์ตที่เปิดค้างอยู่ พร้อมปุ่มปิด" width="340">
</picture>

- บอกชื่อเครื่องมือและโฟลเดอร์ของโปรเจกต์ เช่น Vite, Next.js หรือ Django ไม่ใช่แค่ "node"
- แยกเซิร์ฟเวอร์จากงานของคุณออกจากโปรแกรมอื่น และปิดงานที่ค้างทั้งหมดพร้อมกันได้
- ถ้ามีตัวคอยเปิดซ้ำ เช่น nodemon หรือ npm จะถามว่าให้ปิดตัวนั้นด้วยไหม
- ค้นหาด้วยเลขพอร์ต ชื่อโปรแกรม หรือโฟลเดอร์ (Ctrl+F) กดที่เลขพอร์ตเพื่อเปิดในเบราว์เซอร์
- ไอคอนข้างนาฬิกานับพอร์ตของงานที่เปิดค้างอยู่ คลิกเพื่อดูและปิดจากการ์ด คลิกขวาเพื่อเปิดหน้าต่างหรือออก
- บอกว่าพอร์ตไหนที่เครื่องอื่นในวงแลนเข้าได้
- ภาษาไทยและอังกฤษ ธีมสว่างและมืดตาม Windows อัปเดตตัวเองได้

การปิดคือการจบโปรแกรมทันที รวมถึงทุกตัวที่โปรแกรมนั้นเปิดไว้ งานที่ยังไม่บันทึกจะหายไป KillTerminal จึงถามก่อนทุกครั้ง ส่วนของ Windows และบริการของเครื่องแสดงให้ดูอย่างเดียว ปิดไม่ได้

## ติดตั้ง

ติดตั้งผ่าน NOAH หรือโหลด `KillTerminal_<เวอร์ชัน>_x64-setup.exe` จาก[หน้า Releases](https://github.com/thanakorn-official/KillTerminal/releases/latest) ไม่ต้องใช้สิทธิ์ผู้ดูแล

## พัฒนา

ต้องมี Node.js 24, Rust 1.92 ขึ้นไป (MSVC) และ WebView2

```powershell
corepack enable
pnpm install
pnpm tauri dev
```

ตรวจงาน: `pnpm typecheck`, `pnpm test` และ `cargo test` ใน `src-tauri` เทสต์จะเปิดพอร์ตจริงด้วย PowerShell แล้วปิดเอง

```text
src/                    หน้าต่าง (React)
src-tauri/src/table.rs  อ่านรายการพอร์ตจาก Windows
src-tauri/src/ports.rs  ใครถือพอร์ตไหน เป็นงานของใคร และการปิด
```

ปล่อยเวอร์ชันใหม่ตาม[วิธีของ NOAH](https://github.com/thanakorn-official/NOAH/blob/main/docs/RELEASING.md)

## ผู้สร้าง

© 2026 Thanakorn Ruenayu ([@thanakorn-official](https://github.com/thanakorn-official)) โค้ดใช้สัญญาอนุญาต [MIT](LICENSE) ซึ่งให้นำไปใช้ต่อได้ แต่ต้องคงชื่อผู้สร้างไว้
