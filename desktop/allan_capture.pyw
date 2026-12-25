# -*- coding: utf-8 -*-
"""Allan's影像處理工具 — 電腦版熱鍵截圖小工具
  ・全域熱鍵截圖（區域／全螢幕／目前視窗），自動複製到剪貼簿，可直接貼到 Word / PPT
  ・在本機 127.0.0.1 提供編輯器網頁，截圖會自動送進編輯器
  需求：Python 3.9+、Pillow、pywin32        Designed by Allan Lo
"""
import ctypes, io, json, os, queue, subprocess, sys, threading, time, webbrowser
from ctypes import wintypes
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
import tkinter as tk
from PIL import Image, ImageEnhance, ImageGrab, ImageTk

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PORTS = range(47821, 47826)   # 依序找第一個沒被佔用的
URL = ""
TITLE = "Allan's影像處理工具"
CONFIG_PATH = os.path.join(HERE, "config.json")
DEFAULT = {
    "hotkeys": {"region": ["PrintScreen", "Ctrl+Shift+A"], "full": ["Ctrl+PrintScreen"], "window": ["Alt+PrintScreen"]},
    "open_editor": True,       # 截圖後自動開啟／切到編輯器
    "save_copy": False,        # 同時存一份 PNG
    "save_dir": "",            # 空白 = 圖片\Allan截圖
}
LABEL = {"region": "框選區域", "full": "整個螢幕", "window": "目前視窗"}
user32, dwmapi = ctypes.windll.user32, ctypes.windll.dwmapi
try: ctypes.windll.shcore.SetProcessDpiAwareness(2)
except Exception: pass


def load_config():
    cfg = json.loads(json.dumps(DEFAULT))
    try:
        with open(CONFIG_PATH, encoding="utf-8") as f: cfg.update(json.load(f))
    except FileNotFoundError:
        with open(CONFIG_PATH, "w", encoding="utf-8") as f: json.dump(DEFAULT, f, ensure_ascii=False, indent=2)
    except Exception: pass
    return cfg


def parse_hotkey(s):
    mods, vk = 0x4000, None  # MOD_NOREPEAT
    for part in s.replace(" ", "").split("+"):
        p = part.lower()
        if p in ("ctrl", "control"): mods |= 2
        elif p == "alt": mods |= 1
        elif p == "shift": mods |= 4
        elif p == "win": mods |= 8
        elif p in ("printscreen", "prtsc", "prtscn"): vk = 0x2C
        elif p.startswith("f") and p[1:].isdigit(): vk = 0x6F + int(p[1:])
        elif len(p) == 1: vk = ord(p.upper())
    return mods, vk


def virtual_screen():
    g = user32.GetSystemMetrics
    return g(76), g(77), g(78), g(79)


def copy_image(img):
    import win32clipboard as cb
    bmp = io.BytesIO(); img.convert("RGB").save(bmp, "BMP")
    png = io.BytesIO(); img.save(png, "PNG")
    fmt_png = cb.RegisterClipboardFormat("PNG")
    for _ in range(5):
        try: cb.OpenClipboard(); break
        except Exception: time.sleep(0.05)
    try:
        cb.EmptyClipboard(); cb.SetClipboardData(cb.CF_DIB, bmp.getvalue()[14:]); cb.SetClipboardData(fmt_png, png.getvalue())
    finally: cb.CloseClipboard()


BROWSERS = ("msedge.exe", "chrome.exe", "brave.exe", "firefox.exe", "vivaldi.exe", "opera.exe")


def window_exe(hwnd):
    """視窗所屬程式的檔名（小寫）。只認瀏覽器，免得把標題剛好含同樣文字的其他程式當成編輯器"""
    pid = wintypes.DWORD(); user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    k = ctypes.windll.kernel32; h = k.OpenProcess(0x1000, False, pid.value)
    if not h: return ""
    try:
        buf = ctypes.create_unicode_buffer(520); n = wintypes.DWORD(520)
        return os.path.basename(buf.value).lower() if k.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(n)) else ""
    finally: k.CloseHandle(h)


def find_editor_window():
    found = []
    @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
    def cb(hwnd, _):
        if user32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(300); user32.GetWindowTextW(hwnd, buf, 300)
            if TITLE in buf.value and window_exe(hwnd) in BROWSERS: found.append(hwnd)
        return True
    user32.EnumWindows(cb, 0)
    return found[0] if found else None


def focus_window(hwnd):
    if user32.IsIconic(hwnd): user32.ShowWindow(hwnd, 9)
    user32.keybd_event(0x12, 0, 0, 0); user32.keybd_event(0x12, 0, 2, 0)  # 輕點 Alt，讓系統允許切到前景
    user32.SetForegroundWindow(hwnd)


def open_editor(shot=False):
    hwnd = find_editor_window()
    if hwnd: focus_window(hwnd); return
    url = URL + ("?shot=1" if shot else "")
    for exe in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"):
        if os.path.exists(exe):
            subprocess.Popen([exe, f"--app={url}", "--window-size=1500,950"]); return
    webbrowser.open(url)


class State:
    png = b""; seq = 0; last_poll = 0.0
    tasks = queue.Queue()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def _local(self):  # 只接受本機頁面呼叫（擋掉其他網站的跨站請求與 DNS rebinding）
        host = (self.headers.get("Host") or "").split(":")[0]
        origin = self.headers.get("Origin")
        ok = host in ("127.0.0.1", "localhost") and (not origin or urlparse(origin).hostname in ("127.0.0.1", "localhost"))
        if not ok: self.send_error(403)
        return ok
    def _send(self, body, ctype):
        self.send_response(200); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache"); super().end_headers()
    def do_GET(self):
        p = urlparse(self.path).path
        if not self._local(): return
        if p == "/api/ping": return self._send(b'{"app": "allan-capture"}', "application/json")
        if p == "/api/shot": State.last_poll = time.time(); return self._send(json.dumps({"seq": State.seq}).encode(), "application/json")
        if p == "/api/shot.png": return self._send(State.png, "image/png") if State.png else self.send_error(404)
        if p.startswith("/desktop/") or p.startswith("/.git"): return self.send_error(404)
        super().do_GET()
    def do_POST(self):
        u = urlparse(self.path)
        if not self._local(): return
        if u.path == "/api/capture":
            mode = parse_qs(u.query).get("mode", ["region"])[0]
            if mode in LABEL: State.tasks.put((mode, True))
            return self._send(b"{}", "application/json")
        self.send_error(404)


class App:
    def __init__(self):
        self.cfg = load_config(); self.busy = False; self.status = {}
        self.root = r = tk.Tk(); r.title("Allan截圖小幫手"); r.configure(bg="#fdf6e3"); r.resizable(False, False)
        try: r.iconbitmap(os.path.join(ROOT, "assets", "icon.ico"))
        except Exception: pass
        f = ("Microsoft JhengHei UI", 10)
        head = tk.Frame(r, bg="#1f2f55"); head.pack(fill="x")
        try:
            self._icon = ImageTk.PhotoImage(Image.open(os.path.join(ROOT, "assets", "icon-192.png")).resize((64, 64), Image.LANCZOS))
            tk.Label(head, image=self._icon, bg="#1f2f55").pack(side="left", padx=10, pady=8)
        except Exception: pass
        tk.Label(head, text="Allan 截圖小幫手", font=("Microsoft JhengHei UI", 14, "bold"), fg="white", bg="#1f2f55").pack(anchor="w", pady=(14, 0))
        tk.Label(head, text="熱鍵常駐中，截圖自動進剪貼簿", font=("Microsoft JhengHei UI", 9), fg="#ffc93c", bg="#1f2f55").pack(anchor="w")
        body = tk.Frame(r, bg="#fdf6e3", padx=14, pady=10); body.pack()
        self.rows = {}
        for i, mode in enumerate(("region", "full", "window")):
            b = tk.Button(body, text={"region": "⛶ 框選區域", "full": "🖥 整個螢幕", "window": "🗔 目前視窗"}[mode], font=("Microsoft JhengHei UI", 11, "bold"), width=12, bg="#ffc93c", activebackground="#ffe08a", relief="ridge", bd=3,
                          command=lambda m=mode: self.request(m, True))
            b.grid(row=i, column=0, pady=4, sticky="w")
            self.rows[mode] = tk.Label(body, text="", font=f, bg="#fdf6e3", fg="#1f2f55", justify="left"); self.rows[mode].grid(row=i, column=1, padx=10, sticky="w")
        self.v_open = tk.BooleanVar(value=self.cfg["open_editor"]); self.v_save = tk.BooleanVar(value=self.cfg["save_copy"])
        tk.Checkbutton(body, text="截圖後開啟編輯器", variable=self.v_open, font=f, bg="#fdf6e3", command=self.save_cfg).grid(row=3, column=0, columnspan=2, sticky="w", pady=(8, 0))
        tk.Checkbutton(body, text="同時存檔到「圖片\\Allan截圖」", variable=self.v_save, font=f, bg="#fdf6e3", command=self.save_cfg).grid(row=4, column=0, columnspan=2, sticky="w")
        tk.Button(body, text="✏ 開啟編輯器", font=("Microsoft JhengHei UI", 11, "bold"), bg="#22a3a8", fg="white", activebackground="#55c2c6", relief="ridge", bd=3, command=open_editor).grid(row=5, column=0, columnspan=2, sticky="we", pady=(10, 4))
        self.msg = tk.Label(body, text="關閉這個視窗就會停止熱鍵。可以把它縮到工作列。", font=("Microsoft JhengHei UI", 9), bg="#fdf6e3", fg="#44527a", wraplength=300, justify="left"); self.msg.grid(row=6, column=0, columnspan=2, sticky="w")
        tk.Label(body, text="Designed by Allan Lo", font=("Segoe UI", 8), bg="#fdf6e3", fg="#a59a7c").grid(row=7, column=0, columnspan=2, sticky="e")
        threading.Thread(target=self.hotkey_thread, daemon=True).start()
        r.after(60, self.pump)

    def save_cfg(self):
        self.cfg["open_editor"] = self.v_open.get(); self.cfg["save_copy"] = self.v_save.get()
        try:
            with open(CONFIG_PATH, "w", encoding="utf-8") as f: json.dump(self.cfg, f, ensure_ascii=False, indent=2)
        except Exception: pass

    # ── 熱鍵 ──
    def hotkey_thread(self):
        ids = {}; n = 1
        for mode, keys in self.cfg["hotkeys"].items():
            if mode not in LABEL: continue
            for k in ([keys] if isinstance(keys, str) else keys):
                mods, vk = parse_hotkey(k); ok = bool(vk) and bool(user32.RegisterHotKey(None, n, mods, vk))
                self.status.setdefault(mode, []).append((k, ok)); ids[n] = mode; n += 1
        State.tasks.put(("_status", False))
        msg = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) != 0:
            if msg.message == 0x0312 and msg.wParam in ids: State.tasks.put((ids[msg.wParam], False))

    def pump(self):
        try:
            while True:
                mode, from_ui = State.tasks.get_nowait()
                if mode == "_status":
                    for m, lst in self.status.items(): self.rows[m].config(text="  ".join(("✔ " if ok else "✘ ") + k for k, ok in lst))
                    if any(not ok for lst in self.status.values() for _, ok in lst): self.msg.config(text="✘ 的熱鍵被其他程式佔用（常見：PicPick、OneDrive 的「儲存螢幕擷取畫面」）。關掉後重新啟動即可；Ctrl+Shift+A 仍可用。", fg="#b3382d")
                else: self.request(mode, from_ui)
        except queue.Empty: pass
        self.root.after(60, self.pump)

    # ── 截圖 ──
    def request(self, mode, from_ui):
        if self.busy: return
        self.busy = True
        if from_ui:  # 從按鈕／網頁觸發：先把自己和編輯器縮小，避免拍到
            self.root.iconify(); h = find_editor_window()
            if h: user32.ShowWindow(h, 6)
            self.root.after(450, lambda: self.capture(mode))
        else: self.capture(mode)

    def capture(self, mode):
        try:
            vx, vy, vw, vh = virtual_screen()
            if mode == "window":
                hwnd = user32.GetForegroundWindow(); rc = wintypes.RECT()
                if dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(rc), ctypes.sizeof(rc)) != 0: user32.GetWindowRect(hwnd, ctypes.byref(rc))
                img = ImageGrab.grab(all_screens=True).crop((rc.left - vx, rc.top - vy, rc.right - vx, rc.bottom - vy)); self.finish(img)
            elif mode == "full":
                pt = wintypes.POINT(); user32.GetCursorPos(ctypes.byref(pt)); mon = user32.MonitorFromPoint(pt, 2)
                class MI(ctypes.Structure): _fields_ = [("cbSize", wintypes.DWORD), ("rcMonitor", wintypes.RECT), ("rcWork", wintypes.RECT), ("dwFlags", wintypes.DWORD)]
                mi = MI(); mi.cbSize = ctypes.sizeof(MI); user32.GetMonitorInfoW(mon, ctypes.byref(mi)); r = mi.rcMonitor
                self.finish(ImageGrab.grab(all_screens=True).crop((r.left - vx, r.top - vy, r.right - vx, r.bottom - vy)))
            else: self.region(ImageGrab.grab(all_screens=True), vx, vy)
        except Exception as e:
            self.busy = False; self.msg.config(text=f"截圖失敗：{e}", fg="#b3382d")

    def region(self, img, vx, vy):
        top = tk.Toplevel(self.root); top.overrideredirect(True); top.geometry(f"{img.width}x{img.height}+{vx}+{vy}"); top.attributes("-topmost", True)
        cv = tk.Canvas(top, width=img.width, height=img.height, highlightthickness=0, cursor="crosshair", bg="black"); cv.pack()
        keep = {"dim": ImageTk.PhotoImage(ImageEnhance.Brightness(img).enhance(0.5))}
        cv.create_image(0, 0, anchor="nw", image=keep["dim"])
        bright = cv.create_image(0, 0, anchor="nw"); rect = cv.create_rectangle(0, 0, 0, 0, outline="#ffc93c", width=2)
        tag_bg = cv.create_rectangle(0, 0, 0, 0, fill="#1f2f55", outline=""); tag = cv.create_text(0, 0, anchor="nw", fill="white", font=("Segoe UI", 11, "bold"))
        hint = cv.create_text(-vx + user32.GetSystemMetrics(0) // 2, -vy + 40, text="拖曳框選要截的範圍　｜　Esc 或右鍵取消", fill="white", font=("Microsoft JhengHei UI", 16, "bold"))
        st = {"p": None}
        def close(): top.grab_release(); top.destroy()
        def cancel(_=None): close(); self.busy = False
        def box(e): x0, y0 = st["p"]; return min(x0, e.x), min(y0, e.y), max(x0, e.x), max(y0, e.y)
        def press(e): st["p"] = (e.x, e.y); cv.itemconfigure(hint, state="hidden")
        def drag(e):
            if not st["p"]: return
            x0, y0, x1, y1 = box(e)
            if x1 - x0 > 1 and y1 - y0 > 1:
                keep["b"] = ImageTk.PhotoImage(img.crop((x0, y0, x1, y1))); cv.itemconfigure(bright, image=keep["b"]); cv.coords(bright, x0, y0)
            cv.coords(rect, x0, y0, x1, y1); ty = y0 - 26 if y0 > 30 else y1 + 4; t = f" {x1 - x0} × {y1 - y0} "
            cv.itemconfigure(tag, text=t); cv.coords(tag, x0 + 2, ty + 2); cv.coords(tag_bg, x0, ty, x0 + 9 * len(t) + 4, ty + 24)
        def release(e):
            if not st["p"]: return
            x0, y0, x1, y1 = box(e); close()
            if x1 - x0 < 4 or y1 - y0 < 4: self.busy = False; return
            self.finish(img.crop((x0, y0, x1, y1)))
        cv.bind("<ButtonPress-1>", press); cv.bind("<B1-Motion>", drag); cv.bind("<ButtonRelease-1>", release); cv.bind("<Button-3>", cancel); top.bind("<Escape>", cancel)
        top.update_idletasks(); top.focus_force(); top.grab_set()
        try: user32.SetForegroundWindow(int(top.wm_frame(), 16))
        except Exception: pass

    def finish(self, img):
        try:
            buf = io.BytesIO(); img.save(buf, "PNG"); State.png = buf.getvalue(); State.seq += 1
            copy_image(img); note = "已複製到剪貼簿"
            if self.cfg.get("save_copy"):
                d = self.cfg.get("save_dir") or os.path.join(os.path.expanduser("~"), "Pictures", "Allan截圖"); os.makedirs(d, exist_ok=True)
                with open(os.path.join(d, time.strftime("截圖_%Y%m%d_%H%M%S.png")), "wb") as f: f.write(State.png)
                note += "＋已存檔"
            self.toast(img, f"✅ {img.width}×{img.height}　{note}"); self.msg.config(text=time.strftime("%H:%M:%S ") + note, fg="#1b7a3d")
            if self.cfg.get("open_editor"): open_editor(shot=True)
        except Exception as e: self.msg.config(text=f"處理失敗：{e}", fg="#b3382d")
        finally: self.busy = False

    def toast(self, img, text):
        t = tk.Toplevel(self.root); t.overrideredirect(True); t.attributes("-topmost", True); t.configure(bg="#1f2f55", padx=8, pady=8)
        th = img.copy(); th.thumbnail((220, 130)); t._im = ImageTk.PhotoImage(th)
        tk.Label(t, image=t._im, bg="#1f2f55").pack(); tk.Label(t, text=text, fg="white", bg="#1f2f55", font=("Microsoft JhengHei UI", 10, "bold")).pack(pady=(6, 0))
        t.update_idletasks(); sw, sh = user32.GetSystemMetrics(0), user32.GetSystemMetrics(1)
        t.geometry(f"+{sw - t.winfo_width() - 24}+{sh - t.winfo_height() - 70}"); t.after(1800, t.destroy)


def main():
    global URL
    import urllib.request
    server = None
    for port in PORTS:
        URL = f"http://127.0.0.1:{port}/index.html"
        try: server = ThreadingHTTPServer(("127.0.0.1", port), Handler); break
        except OSError:
            try:  # 這個埠被佔用：是不是自己已經在跑？是的話只開編輯器
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/ping", timeout=1) as r:
                    if b"allan-capture" in r.read(): open_editor(); return
            except Exception: pass
    if server is None:
        ctypes.windll.user32.MessageBoxW(None, "找不到可用的連接埠（47821–47825 都被佔用）。", TITLE, 0x10); return
    threading.Thread(target=server.serve_forever, daemon=True).start()
    app = App()
    if "--no-editor" not in sys.argv: app.root.after(400, open_editor)
    app.root.mainloop()


if __name__ == "__main__":
    main()
