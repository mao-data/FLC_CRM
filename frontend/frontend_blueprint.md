🎨 前端 Blueprint（React + Mantine）
1. 技術選型

框架：React 18（使用 Vite 作為打包工具，快又簡單）

UI 元件庫：Mantine v7

Layout：AppShell, Navbar, Header, Footer, Tabs

表單：TextInput, PasswordInput, Select, DatePickerInput

資訊展示：Table, Badge, Card, Progress, Timeline

通知：Notifications provider

狀態管理：Zustand 或 Redux Toolkit（依需求）

路由管理：React Router v6

表單驗證：React Hook Form + Zod

API 通訊：React Query (TanStack Query)，方便快取與同步化

身份驗證：JWT / OAuth（例如 Firebase Auth 或 Auth0）

多語系（選配）：i18next

2. 用戶身分系統

每個帳號同時具備：

任務發起者（Poster）

任務接收者（Worker）

身分認證流程：

註冊時 → 基本帳號（Poster）

要成為 Worker → 需要額外 KYC 驗證（上傳身份證、銀行帳號資訊）

Mantine UI 的 Stepper 可以設計多步驟認證流程。

3. UI 架構（AppShell）
<AppShell
  header={{ height: 60 }}
  navbar={{ width: 260, breakpoint: 'sm', collapsed: { mobile: true } }}
  footer={{ height: 40 }}
>
  <Header>Logo + User Menu</Header>
  <Navbar>側邊導航</Navbar>
  <Main>主要頁面內容</Main>
  <Footer>版權或系統訊息</Footer>
</AppShell>

4. Dashboard 設計

功能模組：

專案進度追蹤

進度條 (Progress) + Timeline (Timeline)

狀態：待接受 → 進行中 → 審核中 → 完成

在手專案 (Active Projects)

表格 (Table) 顯示：專案名稱 / 客戶 / 狀態 / 截止日 / 報酬

點擊可進入詳細專案頁（顯示任務、檔案、討論）

Invoice 模組

發票列表：Table

狀態：已送出 / 客戶確認中 / 已支付

下載 PDF 功能（可與後端串接 pdfmake）

通知中心

Mantine Notifications + React Query subscription（WebSocket 或 SSE）

即時提醒：新任務、發票支付、客戶回饋

5. 功能頁面設計
(A) 任務管理

發佈任務 (Poster):

TextInput（標題）、Textarea（描述）、Select（類別）、NumberInput（預算）

DatePickerInput（截止日期）

接收任務 (Worker):

任務清單：Card + Badge 顯示分類與報酬

任務詳情：接受任務 → 進入進度頁

(B) 專案詳情頁

Layout: Tabs

進度 (Timeline)

檔案 (File Upload + Download)

討論區 (簡易 Chat / Comment)

Invoice（關聯此專案的所有帳單）

(C) Invoice 系統

建立發票表單：

TextInput：客戶名稱

NumberInput：金額

DatePickerInput：到期日

PDF 預覽（前端產生，或後端 API 提供）

6. 使用者體驗（UX）建議

角色切換：在 Navbar 加入 Toggle (Poster/Worker)，但允許同時瀏覽兩種身份的專案。

即時更新：React Query 搭配 WebSocket → 自動刷新任務與發票狀態。

響應式設計：Mantine useMediaQuery → 行動版顯示簡化版 Dashboard。

品牌化：允許用戶上傳 Logo → Mantine Theme 動態注入自定義色彩。

7. 專案結構建議
src/
  components/     // 共用 UI 元件
  features/
    auth/         // 登入註冊、身分驗證
    tasks/        // 任務管理
    projects/     // 專案詳情 + 進度
    invoices/     // 發票管理
    dashboard/    // 儀表板主頁
  hooks/          // React Query & Zustand hooks
  utils/          // 工具（格式化日期、金額等）
  services/       // API 呼叫 (REST/GraphQL)
  app.tsx         // AppShell + Routing

8. Mantine Theme 設計
const theme = createTheme({
  colors: {
    brand: ['#f0f9ff', '#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0ea5e9'],
  },
  primaryColor: 'brand',
  fontFamily: 'Inter, sans-serif',
  headings: { fontFamily: 'Poppins, sans-serif' },
});