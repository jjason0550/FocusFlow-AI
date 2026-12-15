# FocusFlow AI



**個人化線上課程與學習進度管理系統**



FocusFlow AI 是一個以 React、Node.js 與 MongoDB 開發的學習管理平台，提供會員管理、課程管理、YouTube 影片播放及學習進度追蹤功能，協助使用者集中管理課程與學習紀錄。



## 一、專題功能



### 1. 會員管理

- 會員註冊與登入

- 使用 bcryptjs 加密密碼

- 使用 JWT Token 驗證會員身分

- 自動恢復登入狀態

- 會員登出



### 2. 課程管理

- 新增課程

- 查詢課程清單

- 修改課程資料

- 刪除課程

- 設定課程名稱、描述、教師及影片網址



### 3. 學習進度管理

- 記錄課程觀看時間

- 編輯學習進度（0%～100%）

- 自動判斷課程完成狀態

- 記錄最後觀看時間

- 統計已完成課程數量

- 累計學習觀看時間



### 4. 影片播放

- 支援 YouTube 影片網址

- 將 YouTube 網址轉換為嵌入式播放器網址

- 使用 YouTube 隱私增強型嵌入網址



### 5. 系統狀態檢查

- 檢查前端與後端 API 連線

- 提供 API 測試路由

- 提供後端健康狀態檢查



## 二、使用技術



| 類別 | 技術 |

|---|---|

| 前端 | React 19 |

| 前端建置工具 | Vite 8 |

| 網頁樣式 | CSS |

| 後端 | Node.js |

| 後端框架 | Express 5 |

| 資料庫 | MongoDB |

| 資料庫操作 | Mongoose |

| 密碼加密 | bcryptjs |

| 身分驗證 | JSON Web Token (JWT) |

| API 通訊 | Fetch API |



## 三、專案資料夾結構



```text

FocusFlow-AI/

│

├── backend/

│   ├── middleware/

│   │   └── authMiddleware.js

│   │

│   ├── models/

│   │   ├── User.js

│   │   ├── Course.js

│   │   └── LearningRecord.js

│   │

│   ├── routes/

│   │   ├── userRoutes.js

│   │   ├── courseRoutes.js

│   │   └── learningRoutes.js

│   │

│   ├── src/

│   │   ├── config.js

│   │   └── server.js

│   │

│   ├── .env

│   └── package.json

│

├── frontend/

│   └── focus-flow/

│       ├── src/

│       │   ├── App.jsx

│       │   ├── App.css

│       │   ├── index.css

│       │   └── main.jsx

│       │

│       ├── package.json

│       └── vite.config.js

│

├── .gitignore

└── README.md

```



## 四、資料庫設計



本專題使用 MongoDB 儲存資料，透過 Mongoose 建立三個主要資料模型。



### 1. User（會員資料）



| 欄位 | 型態 | 說明 |

|---|---|---|

| name | String | 會員姓名 |

| email | String | 電子郵件，不可重複 |

| password | String | 加密後的密碼 |

| createdAt | Date | 會員建立時間 |



### 2. Course（課程資料）



| 欄位 | 型態 | 說明 |

|---|---|---|

| title | String | 課程名稱 |

| description | String | 課程描述 |

| teacher | String | 授課教師 |

| videoUrl | String | 課程影片網址 |

| createdAt | Date | 課程建立時間 |



### 3. LearningRecord（學習紀錄）



| 欄位 | 型態 | 說明 |

|---|---|---|

| userId | ObjectId | 對應會員資料 |

| courseId | ObjectId | 對應課程資料 |

| watchedDuration | Number | 累計觀看秒數 |

| progress | Number | 學習進度（0～100） |

| completed | Boolean | 是否完成課程 |

| lastWatchedAt | Date | 最後觀看時間 |



### 4. 資料表關聯



- 一位會員可以擁有多筆學習紀錄。

- 一門課程可以對應多筆學習紀錄。

- 每筆學習紀錄都會連結一位會員及一門課程。



```text

User 1 ───── N LearningRecord N ───── 1 Course

```



## 五、API 路由



| 方法 | API 路徑 | 功能 |

|---|---|---|

| POST | /api/users/register | 會員註冊 |

| POST | /api/users/login | 會員登入 |

| GET | /api/users/me | 取得會員資料 |

| GET | /api/courses | 查詢課程 |

| POST | /api/courses | 新增課程 |

| PUT | /api/courses/:id | 修改課程 |

| DELETE | /api/courses/:id | 刪除課程 |

| GET | /api/learning | 查詢學習紀錄 |

| POST | /api/learning/:courseId | 儲存學習進度 |



會員、課程及學習紀錄的相關操作依後端程式設定進行身分驗證。



## 六、安裝與執行



### 1. 安裝環境



請先準備：



- Node.js

- npm

- MongoDB 資料庫

- Git



### 2. 下載專案



```bash

git clone https://github.com/jjason0550/FocusFlow-AI.git

cd FocusFlow-AI

```



### 3. 安裝後端套件



```bash

cd backend

npm install

```



### 4. 設定環境變數



在 `backend` 資料夾建立 `.env`：



```env

MONGODB_URI=你的MongoDB連線字串

JWT\_SECRET=自行設定的安全密鑰

PORT=4000

```



請勿將 `.env` 上傳至 GitHub。



### 5. 啟動後端



在 `backend` 資料夾執行：



```bash

node src/server.js

```



預設後端網址：



```text

http://localhost:4000

```



### 6. 安裝前端套件



另外開啟一個終端機：



```bash

cd frontend/focus-flow

npm install

```



### 7. 啟動前端



```bash

npm run dev

```



Vite 啟動後，依照終端機顯示的網址開啟網站，通常為：



```text

http://localhost:5173

```



## 七、系統測試



後端啟動後，可以使用瀏覽器測試：



| 測試網址 | 功能 |

|---|---|

| http://localhost:4000/api/test | API 連線測試 |

| http://localhost:4000/api/health | 後端健康狀態 |



## 八、GitHub 專案



專案原始碼：



https://github.com/jjason0550/FocusFlow-AI



## 九、開發目標



FocusFlow AI 希望透過數位化方式整合課程管理與個人學習紀錄，讓使用者能夠更有效率地安排學習內容、掌握課程進度，並建立完整的個人學習歷程。



本版本已實作會員、課程及學習進度管理等核心功能，後續可持續擴充 AI 學習輔助功能。



---

## 系統架構圖

FocusFlow AI 採用前後端分離架構，前端負責使用者操作介面，後端負責 API 請求與資料處理，MongoDB 負責儲存系統資料。

```mermaid
flowchart TB
    U["使用者"]
    FE["前端 React 19 + Vite 8"]
    UI["會員登入 / 註冊"]
    COURSE["課程管理"]
    LEARN["學習進度追蹤"]
    VIDEO["YouTube 影片播放"]
    API["後端 Node.js + Express 5"]
    AUTH["JWT 身分驗證"]
    UR["會員 API"]
    CR["課程 API"]
    LR["學習紀錄 API"]
    M["Mongoose"]
    DB[("MongoDB 資料庫")]

    U --> FE
    FE --> UI
    FE --> COURSE
    FE --> LEARN
    FE --> VIDEO
    UI --> API
    COURSE --> API
    LEARN --> API
    API --> AUTH
    AUTH --> UR
    AUTH --> CR
    AUTH --> LR
    UR --> M
    CR --> M
    LR --> M
    M --> DB

```

### 系統資料流程

1. 使用者透過前端網頁登入系統。
2. 前端將登入資料傳送至後端 API。
3. 後端驗證帳號密碼，成功後發放 JWT Token。
4. 使用者操作課程或學習進度時，前端攜帶 JWT Token 呼叫 API。
5. 後端驗證使用者身分後，透過 Mongoose 操作 MongoDB。
6. 後端回傳資料，前端更新畫面。

### 系統架構技術

| 系統層級 | 使用技術 |
|---|---|
| 前端 | React 19、Vite 8、CSS |
| 後端 | Node.js、Express 5 |
| 身分驗證 | JWT、bcryptjs |
| 資料庫操作 | Mongoose |
| 資料儲存 | MongoDB |
