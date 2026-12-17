# 歌單網頁 — 給 Codex 的交辦說明

Jen 上歌唱課用的個人歌單網頁。純靜態單一檔案，部署在 GitHub Pages。

- Repo：`mickey0808449-cloud/songbook`（branch `main`）
- 網址：https://mickey0808449-cloud.github.io/songbook/
- 整個 App 就是 `index.html`（HTML + CSS + JS 寫在同一檔），沒有 build、沒有 npm。

## 開發規則（重要）

1. **維持單一檔案**：不要拆檔、不要加打包工具、不要加框架。外部函式庫只用 CDN `<script>`。
2. **不要覆蓋使用者資料**：歌曲資料存在使用者瀏覽器的 localStorage。改 `SEED` 時一定要把 `DATA_VER` +1，由 `mergeSeed()` 只補「空白欄位」與改名，不可整批覆寫。
3. 介面文字一律繁體中文。
4. 改完先用瀏覽器本機開 `index.html` 測試，再 commit / push；Pages 約 1 分鐘生效。

## 資料結構

### localStorage keys
| key | 內容 |
|---|---|
| `songbook.v1` | 歌曲陣列（JSON） |
| `songbook.v1.ver` | 目前資料版本，對應 `DATA_VER` |
| `songbook.ui` | 顯示設定（主題 / 字體 / 寬度） |

網頁有「匯出 / 匯入 JSON」做備份還原。

### 每首歌的欄位
`title, artist, lang (ja|zh|en…), genre, bpm (數字或 null), key, status, note, lyrics`

`status`：`done` 已練、`practicing` 練習中、`base` 基礎、`todo` 待練。

首頁以頂部橫向按鈕切換上述四個分區，預設顯示「已練」，一次只顯示一個分區。「匯出目前清單 PDF」只匯出目前分區中符合搜尋與篩選的歌曲。

### SEED（預設歌單）
每列格式：`[title, artist, lang, genre, bpm, status, note, oldTitle]`
- `oldTitle`：舊名（錯字修正用），`mergeSeed()` 會把使用者資料中的舊名改成新名。
- `SEED` 內建 72 首歌。改 `SEED` 時將 `DATA_VER` 加 1，目前為 15。

### 載入流程
`load()` → 讀 localStorage → 舊格式用 `combineOld()` 轉換 → 若存的版本 < `DATA_VER` 就跑 `mergeSeed()` → `save()`。

## 歌詞格式（`parseLyrics()` / `lyricBlocks()`）

- 一個空行分隔一個「段落區塊」；兩個空行 = 段落分隔（主歌/副歌之間）。
- 區塊第一行是原文，後面每行由 `lineLang()` 自動判斷：含假名 → 日文、漢字 → 中文翻譯、拉丁字母 → 英文翻譯。
- 顯示是單欄複合式（原文 → 中文 → 英文），可用開關分別隱藏：原文 / 假名注音 / 羅馬拼音（預設開）/ 中文 / 英文。

## 日文處理（`getKuro()` / `furi()` / `roma()`）

- kuroshiro 1.2.0 + kuroshiro-analyzer-kuromoji 1.1.0（jsDelivr）。
- 字典：`DICT_URL = https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/`。
- **不要移除 `DictXHR` shim**：kuromoji 會把 `https://` 拼成 `https:/` 導致 404，shim 在初始化時暫時替換 `XMLHttpRequest` 修正網址，並在資料已被解壓時用 CompressionStream 重新 gzip。
- 假名：ruby 輸出經 `rubyToSpans()` 轉成 `.rb/.rt`；羅馬拼音用 Hepburn、有空格。

### 讀音核對（避免注音標錯）
- 字典只選一般文章最常見的讀法，歌詞的特殊唱法（身体→からだ、永久→とわ）和被拆開的複合詞（秋中、洗濯物）會標錯。
- 修正方式二選一：
  - 通用詞加進 `JA_READINGS`（格式 `[原文, 假名, [[漢字, 假名], [送假名, ""]...], 前面是漢字時不套用?]`）。
  - 只有單首歌這樣唱的，在歌詞裡寫成 `漢字(かな)`。
- 新歌加入後跑 `node research/check-readings.cjs`（需設 `SONGBOOK_TEST_DEPS`，套件裝法見檔頭）。它會列出尚未核過的日文歌的所有讀音，並標出可疑處。逐一核對、修正後，用 `--mark-reviewed "歌名|歌手"` 登記到 `research/readings-reviewed.json`。`--all` 會重列全部。
- 自動排程：雲端排程「歌單新歌讀音核對」（trig_01M14Wrghs2rf7xdyQJhsd1t，管理頁 https://claude.ai/code/routines/trig_01M14Wrghs2rf7xdyQJhsd1t）每天台北時間 9:00 執行上述流程。有疑問的讀音查 UtaTen 的注音為準，修好後直接推上 main，結果記在下面。
- 2026-12-17 已核完 36 首。另外依 UtaTen 標示的注音核對了 3 處：ワタリドリ「故郷」唱まち（已修正）、ホログラム「両眼」唱りょうめ、瞳をとじて與幾億光年「抱いて」唱だいて（這兩處原本就標對）。

## PDF（`exportPDF()` / `pdfLibs()`）

html2canvas 1.4.1 + jsPDF 2.5.1（cdnjs）。離螢幕產生 A4 頁面（794×1123 px），以歌詞區塊為單位分頁，字體跟隨使用者設定 `var(--font)`。

## 分組 / 篩選

- 分組（`groupKey()`）：語言 / 風格 / 節奏 / 歌手 / 不分組。
- 篩選狀態：`F = {lang:Set, tempo:Set, genre:Set, artist:""}`，可複選。
- 節奏分級（`tempo()`）：慢 <90、中 90–120、快 >120、未填。

## BPM 點拍工具

編輯畫面「跟著拍子點」：取最近最多 9 次點擊平均，間隔超過 2.5 秒重新計算；×½、×2 修正半速/倍速。

## 顯示設定（`applyUI()`）

`:root` 上的 data 屬性 + CSS 變數：
- `data-theme`：跟系統 / light / dark
- `data-font`：sans（黑體）/ serif（宋體）/ kai（楷體）/ system
- `data-width`：標準 / wide / full

字型：Noto Sans/Serif TC & JP、LXGW WenKai TC、Klee One。

## 內嵌歌單

- 72 首的 BPM（抒情／慢歌採半速拍點，指定搖滾／快歌維持原速）、Key、風格與完整歌詞已內嵌。
- 逐曲來源與判讀見 `research/核對說明.md`。

## 查核資料與安全補齊

- `research/bpm-key-audit.json`：72 首逐曲來源、候選值與核准補充值。
- `research/lyrics.json`：72 首歌詞（日文：中日對照、英文：中英對照、中文：中文）。
- `research/songs-reviewed.json`：完整 72 首補充檔（含歌詞）。
- 網站 `RESEARCH` 內嵌完整參考資料（含歌詞），維持 `index.html` 單檔可用。執行 `node research/update-metadata.cjs` 重建查核文件、補充 JSON 與內嵌資料。
- 頁面載入時若 `ver < DATA_VER`，`mergeSeed()` 會自動補齊空白的歌手、BPM、Key、風格與歌詞；或由使用者點「補齊歌曲資料」→「補齊空白資料」套用。以歌名＋歌手配對，同名同歌手有重複時跳過。
- 寫入前以 `songbook.v1.metadata-backup` 留存更新前完整歌單，可下載 JSON；儲存失敗不得改動記憶體歌單。不要自動套用參考值覆蓋既有資料。
- 每首歌可展開「資料核對」查看來源與分歧；參考 Key 不代表 Jen 個人適合的演唱調。
- 驗證：`node tests/metadata.cjs`；瀏覽器測試檔可用 `node tests/browser-fixture.cjs <輸出HTML路徑>` 產生，請使用隔離測試設定檔，勿操作真實瀏覽器資料。

## 自動抓資料與排程同步

- **網頁自動補齊（`autoEnrichSong` / `autoEnrichAllMissing`）**：
  - 在「待練」分區輸入歌名加入時，前端會自動在背景聯網補齊缺漏的歌手、風格（iTunes API）、BPM 與 Key（Yahoo JP / MusicBrainz / AcousticBrainz，慢歌自動轉半速），以及完整歌詞與繁體中文逐句翻譯（LRCLIB + Google Translate GTX）。
  - 網頁開啟後及每 2 分鐘檢查缺漏欄位。手動抓取可在「補齊歌曲資料」點「自動抓取缺漏資料（網路）」，或在顯示設定（⚙︎）點「抓取缺漏資料」。歌曲詳細頁也可單獨抓取該首歌。
- **GitHub Actions 自動排程（`.github/workflows/auto-update.yml` + `research/auto-fetch.cjs`）**：
  - 每 6 小時（`0 */6 * * *`）、推送歌單相關檔案時，或手動觸發 Action 時，執行 `node research/auto-fetch.cjs` 從 Apps Script 雲端歌單、`SEED` 與 `research/songs-reviewed.json` 補齊缺漏資料。有檔案更新時重建 `index.html`，並嘗試將歌手、BPM、Key、風格等精簡欄位回推 Apps Script 雲端。補齊的歌詞寫入資料檔與重建的網頁。GitHub Actions 通過測試後將檔案變更推回 `main`。
- **跨裝置同步（`syncFromCloud` / `pushToCloud`）**
  - 手機和電腦透過同一個 Google Apps Script 網頁應用程式讀寫歌單，使用者免填 GitHub Token。新增、編輯、移動分區、刪除與匯入會先更新本機歌單，再送出同步。
  - 網頁開啟後、每 2 分鐘及切回分頁時讀取雲端歌單，並合併 `research/songs-reviewed.json` 的補齊資料。也可在顯示設定手動同步。

## 被 Claude 派工時（2026-12-11）
本檔「改完直接 push／clasp push／部署」的規則，是 Jen 直接叫 AI 工作時用的。被 Claude 派工（`codex exec`、`agy -p`）時，以 `../jen-knowledge/09-多AI派工與交接.md` 為準：只改本機檔案、跑測試，不 push、不部署、不寫試算表，結果寫成回報。
