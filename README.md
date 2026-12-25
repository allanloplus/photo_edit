# Allan's影像處理工具

截圖・修圖・去背・拼貼・特效・相框・印章，一個網頁全包。電腦、手機都能用，圖片全程只在自己的裝置上處理，不會上傳。

## 怎麼開

| 情境 | 作法 |
|---|---|
| 電腦（含熱鍵截圖） | 雙擊 **`啟動Allan影像工具.bat`** → 出現「Allan 截圖小幫手」＋編輯器視窗 |
| 電腦（只要編輯器） | 直接雙擊 `index.html` |
| 手機 | 發布到 GitHub Pages 後用瀏覽器開，選「加入主畫面」就像 App，離線也能用 |

## 熱鍵（電腦版，小幫手開著時有效）

| 熱鍵 | 動作 |
|---|---|
| `PrtSc` 或 `Ctrl+Shift+A` | 框選區域 |
| `Ctrl+PrtSc` | 游標所在的整個螢幕 |
| `Alt+PrtSc` | 目前視窗 |

截圖會**自動進剪貼簿**（直接貼到 Word／PPT），同時送進編輯器可再標註。
熱鍵寫在 `desktop/config.json`（第一次啟動後產生），改完重開小幫手即可。
若熱鍵旁顯示 ✘，代表被別的程式佔用（例如 PicPick 還開著）。

## 發布到 GitHub Pages

1. 在 GitHub 建一個 repository，把這個資料夾的內容推上去
2. Settings → Pages → Source 選 `main` 分支、`/ (root)`
3. 手機開 `https://<帳號>.github.io/<repo>/`

`desktop/`、`tools/`、`人物/` 不影響網頁運作，不想公開可以不要推。

## 檔案

- `index.html`、`css/`、`js/` — 網頁本體（純前端、無需建置）
- `js/mascots.js` — Q 版人物（由 `python tools/make_assets.py` 從 `人物/` 重新產生）
- `desktop/allan_capture.pyw` — 熱鍵截圖小幫手（Python + Pillow + pywin32）
- `sw.js`、`manifest.webmanifest` — 離線與加入主畫面

## 版權

- 製作：Allan Lo
- 日期：2026/12/25
- 網站：https://www.123hi.org

© 2026 Allan Lo. All rights reserved.
