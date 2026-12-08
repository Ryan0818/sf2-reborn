# SF2 REBORN — 模組架構與快速擴充指南 (`ARCHITECTURE.md`)

本專案採用「**資料驅動（Data-Driven）＋ 職責分離（SoC）**」的模組化 TypeScript + Three.js 架構，所有武器、塗裝、人物、地圖、模式、BGM 與音效皆各自拆檔，方便未來快速新增內容與維護迭代。

---

## 一、完整目錄結構與模組職責

```text
sf2-reborn/
├── index.html                      # 單頁應用掛載點與字體設定
├── vite.config.ts                  # Vite 建置設定（base: './' 相容 GitHub Pages / Cloudflare Pages）
├── .github/workflows/deploy.yml    # GitHub Pages 自動建置部署管線
└── src/
    ├── main.ts                     # 應用程式入口：初始化 Engine、連結六大 UI、處理快捷鍵與 ?room= 網址參數
    ├── types.ts                    # 核心型別定義（PlayerState、GameRules、NetSnapshot、KillEvent 等）
    ├── style.css                   # SF2 戰術軍武介面設計系統（大廳、HUD、狙擊鏡、轉蛋機、結算頁）
    │
    ├── data/                       # 【資料層：純設定與靜態資源定義】
    │   ├── weapons.ts              # 全部 15 把武器數值（步槍、瞬狙、重狙、手槍、近戰、問號箱武器）
    │   ├── skins.ts                # 全部 11 款點數槍／樂透槍塗裝（消音管、紅點鏡、曳光色、動態紋路、轉蛋權重）
    │   ├── characters.ts           # 全部 6 款戰術角色造型（頭盔/面罩/裝甲＋對應第一人稱雙手袖口與手套色）
    │   ├── ranks.ts                # 12 階軍階（二等兵～五星上將）經驗門檻與向量 SVG 徽章產生器
    │   ├── radio.ts                # Z1~Z4 / X1~X4 快捷無線電語音指令清單
    │   ├── storage.ts              # localStorage 持久化（設定、配裝、轉蛋收集進度、經驗值、房主規則）
    │   └── maps/                   # 地圖幾何資料（方塊、斜坡、出生點、AI 巡邏點、玻璃設定、爆破點）
    │       ├── index.ts            # 地圖註冊表與幾何型別定義
    │       ├── glassWorld.ts       # 《鏡面世界》三層 10×10 玻璃擂台＋移動彈跳墊＋問號箱點位
    │       ├── desertCamp.ts       # 《沙漠基地》對稱貨櫃木箱、側翼通道、二樓斜坡、A/B 爆破點
    │       └── sniperTowers.ts     # 《雙塔狙擊長廊》對稱雙層狙擊窗與中路對決區
    │
    ├── modes/                      # 【模式規則層】
    │   ├── types.ts                # ModeDef 介面
    │   ├── index.ts                # 模式註冊表
    │   ├── glassMode.ts            # 經典玻璃模式（開局手槍／全武器覆寫、回合制、Sudden Death 20 秒崩塌）
    │   ├── tdmMode.ts              # 團隊死鬥（2.5s 復活＋3s 無敵護盾）
    │   ├── sniperMode.ts           # 純狙擊瞬狙戰（CZ700/M200＋Q 鍵快切刀＋高機動）
    │   ├── blastMode.ts            # 爆破模式（A/B 點安裝與拆除 C4）
    │   └── knifeMode.ts            # 純小刀近戰戰
    │
    ├── audio/                      # 【零外部依賴 Web Audio 音訊層】
    │   ├── audioEngine.ts          # 共用 AudioContext、防破音 Compressor Limiter、白／粉紅雜訊緩衝與雙音軌 Bus
    │   ├── bgm.ts                  # 程序化 SF2 風格多軌動態 BGM（大廳 128 BPM、出擊倒數、決勝高潮、勝負短章）
    │   └── sfx.ts                  # 全武器聲學合成（含消音管版）、爆頭金屬叮、玻璃裂碎、彈跳墊、踩頭、對講機語音
    │
    ├── graphics/                   # 【Three.js 3D 繪圖與程序化 PBR 層】
    │   ├── renderer.ts             # WebGLRenderer（抗鋸齒、PCFSoftShadowMap、ACESFilmic、PMREM 環境反射）
    │   ├── textures.ts             # 11 款塗裝 CanvasTexture（含藍電雷霆／月神星雲動態流動）、三階段玻璃裂紋、貨櫃木箱
    │   ├── weaponModels.ts         # 15 把多組件 3D 武器建模（含消音管／紅點鏡掛載）＋角色同步第一人稱雙手
    │   ├── characterModels.ts      # 6 款可動關節 3D 人物模型、隊伍光條、走動／蹲下／倒地動畫與第三人稱持槍
    │   ├── mapBuilder.ts           # 場景建構器、300 塊獨立玻璃方塊更新（紅光警示／裂紋／震動）、彈跳墊、問號箱、C4
    │   └── effects.ts              # 3D 碎玻璃粒子、曳光彈、槍口火光、拋殼、櫻花瓣／電流火花、彈孔、爆炸與投擲物
    │
    ├── game/                       # 【遊戲核心邏輯與 AI 層】
    │   ├── physics.ts              # 玩家 AABB 碰撞、斜坡順滑爬升、玻璃方塊判定、彈跳墊彈射、空中踩頭、頭/胸/四肢射線判定
    │   ├── playerController.ts     # FPS 手感控制器（WASD、衝刺斜壓、瞬鏡收斂、Q 快切消拉栓、F 360° 檢視、換彈與後座力）
    │   ├── botAI.ts                # 聰明 AI Bot（玻璃破洞閃避與跳躍、搶問號箱、瞄準紅光玻璃、墜落救生彈跳墊、裝拆 C4）
    │   └── gameEngine.ts           # 房主權威核心引擎（回合與比分、玻璃墜落歸屬、投擲物、連殺、擊殺鏡頭與多人快照同步）
    │
    ├── net/                        # 【跨網路多人連線層】
    │   └── network.ts              # PeerJS WebRTC（多組 STUN、SF2-XXXX 房號、邀請連結、Ping 測速、40Hz 同步＋本機分頁備援）
    │
    └── ui/                         # 【戰術介面層】
        ├── lobby.ts                # 主大廳、模式與地圖切換、隊伍列表、建房／加房與大廳聊天
        ├── hud.ts                  # 戰局 HUD（雷達小地圖、彩字擊殺播報、Mil-Dot 狙擊鏡、兇手卡片、隊友頭頂軍階、Tab 戰績）
        ├── armory.ts               # 3D 即時旋轉軍火庫預覽、塗裝／人物／軍階切換、免費全解鎖與懷舊彩球轉蛋機
        ├── adminPanel.ts           # 房主全權限管理員控制台（P 鍵或大廳開啟，即時調參同步全場）
        ├── settingsModal.ts        # Esc 設定選單（靈敏度、開鏡靈敏度、FOV、準心樣式顏色、BGM/SFX 獨立音量）
        └── mvpScreen.ts            # 戰後 3D MVP 人物與造型槍特寫結算畫面
```

---

## 二、未來迭代擴充標準改檔指南

### 1. 新增一把武器
1. **`src/types.ts`**：將新武器 ID 加入 `WeaponId` 聯合型別。
2. **`src/data/weapons.ts`**：在 `WEAPONS` 物件新增數值設定（傷害、RPM、彈匣、後座力、音效曲線），並將 ID 加入 `PRIMARY_WEAPONS` / `SECONDARY_WEAPONS` / `MELEE_WEAPONS` 或 `MYSTERY_REWARDS`。
3. **`src/graphics/weaponModels.ts`**：在 `buildWeaponModel()` 新增對應的 3D 幾何組裝分支（若需新槍聲，於 `src/audio/sfx.ts` 的 `playWeaponFire()` 新增分支）。

### 2. 新增一款點數槍／樂透槍塗裝
1. **`src/types.ts`**：將新塗裝 ID 加入 `SkinId` 聯合型別。
2. **`src/data/skins.ts`**：在 `SKINS` 物件新增塗裝設定（金屬度、粗糙度、自發光、是否附消音管／紅點鏡、曳光色、Killfeed 顏色、轉蛋權重）。
3. **`src/graphics/textures.ts`**：在 `getSkinTextureSet()` 中以 Canvas 繪製該塗裝的專屬貼圖與自發光圖（若需流動動畫，加入 `animatedTextures` 陣列即可）。

### 3. 新增一位人物角色造型
1. **`src/types.ts`**：將新角色 ID 加入 `CharacterId` 聯合型別。
2. **`src/data/characters.ts`**：在 `CHARACTERS` 新增配色、頭飾風格（`headStyle`）與對應的第一人稱雙手袖口／手套配色。
3. **`src/graphics/characterModels.ts`**：在 `buildCharacterRig()` 中新增對應頭飾／服裝零件幾何。

### 4. 新增一張戰場地圖
1. **`src/types.ts`**：將新地圖 ID 加入 `MapId` 聯合型別。
2. **`src/data/maps/<yourMap>.ts`**：建立新地圖檔，定義天空／霧效、`boxes`、`ramps`、`alphaSpawns`、`bravoSpawns`、`waypoints`（以及可選的 `glassConfig` 或 `bombSites`）。
3. **`src/data/maps/index.ts`**：匯入並註冊到 `MAPS` 物件即可，大廳、房主控台與雷達會自動載入！

### 5. 新增一種遊戲模式
1. **`src/types.ts`**：將新模式 ID 加入 `GameModeId`。
2. **`src/modes/<yourMode>.ts`**：建立實作 `ModeDef` 的模式規則檔。
3. **`src/modes/index.ts`**：匯入並註冊至 `MODES` 物件；若有特殊計分邏輯，於 `src/game/gameEngine.ts` 的 `stepHostSimulation()` 與 `checkWinConditions()` 補上對應規則。
