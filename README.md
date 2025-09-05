# FreelancerCRM - 自由工作者客戶管理系統

一個專為自由工作者打造的現代化客戶管理工具，提供專案管理、客戶入口、提案審核等完整功能。

## 項目結構

```
freelancer_CRM/
├── frontend/                    # React 前端應用
│   ├── src/
│   │   ├── components/         # React 組件
│   │   ├── pages/              # 頁面組件
│   │   ├── hooks/              # 自定義 Hooks
│   │   ├── services/           # API 服務
│   │   ├── theme/              # 主題配置
│   │   └── utils/              # 工具函數
│   ├── public/                 # 靜態文件
│   ├── package.json
│   └── vite.config.js
├── backend/                     # FastAPI 後端服務
│   ├── app/
│   │   ├── api/v1/             # API 路由
│   │   ├── core/               # 核心配置
│   │   ├── models/             # 資料庫模型
│   │   ├── schemas/            # Pydantic 模型
│   │   ├── services/           # 業務邏輯
│   │   └── utils/              # 工具函數
│   ├── alembic/                # 資料庫遷移
│   ├── requirements.txt
│   └── .env.example
├── intro.md                     # 項目介紹
├── frontend_blueprint.md        # 前端架構設計
└── backend_blueprint.md         # 後端架構設計
```

## 技術棧

### 前端
- **React 18+** - 現代化 React 框架
- **Mantine UI** - 美觀的 UI 組件庫
- **Vite** - 快速的構建工具
- **React Router** - 客戶端路由
- **Axios** - HTTP 客戶端
- **@tabler/icons-react** - 圖標庫

### 後端
- **FastAPI** - 現代化 Python Web 框架
- **PostgreSQL** - 關聯式資料庫
- **SQLAlchemy 2.0** - ORM 框架
- **Redis** - 緩存和任務隊列
- **JWT** - 身份認證
- **Celery** - 異步任務處理

## 快速開始

### 1. 克隆項目
```bash
git clone <repository-url>
cd freelancer_CRM
```

### 2. 啟動前端
```bash
cd frontend
npm install
npm run dev
```
前端將運行在 http://localhost:5173

### 3. 啟動後端
```bash
cd backend
python -m venv venv
source venv/bin/activate  # Linux/Mac 或 venv\\Scripts\\activate (Windows)
pip install -r requirements.txt
cp .env.example .env  # 配置環境變量
uvicorn app.main:app --reload --port 8000
```
後端 API 將運行在 http://localhost:8000

## 核心功能

### 自由工作者功能
- 📊 **儀表板** - 專案概覽和統計
- 📁 **專案管理** - 創建、編輯和追蹤專案
- 👥 **客戶管理** - 管理客戶資訊和聯繫記錄
- 📝 **提案系統** - 創建和管理提案
- 📎 **文件管理** - 上傳和分享項目文件
- 🔔 **通知中心** - 即時通知和提醒

### 客戶功能
- 🌐 **客戶入口** - 專屬的項目訪問頁面
- 📋 **專案追蹤** - 查看專案進度和里程碑
- ✅ **提案審核** - 在線審核和批准提案
- 💬 **回饋系統** - 提供項目回饋和意見

## 設計理念

- **美觀易用** - 採用現代化 UI 設計，直觀的用戶體驗
- **響應式** - 完美支持桌面和移動設備
- **品牌化** - 支持自定義 Logo 和品牌色彩
- **高性能** - 優化的代碼分割和緩存策略
- **安全可靠** - 企業級安全標準和數據保護

## 開發指南

詳細的開發指南請參考：
- [前端架構設計](./frontend_blueprint.md)
- [後端架構設計](./backend_blueprint.md)
- [項目介紹](./intro.md)

## API 文檔

啟動後端服務後，可以訪問：
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## 貢獻指南

1. Fork 本項目
2. 創建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打開 Pull Request

## 許可證

本項目採用 MIT 許可證 - 詳見 [LICENSE](LICENSE) 文件

## 支持

如果您遇到問題或有建議，請創建 Issue 或聯繫開發團隊。

---

⭐ 如果這個項目對您有幫助，請給我們一個 Star！