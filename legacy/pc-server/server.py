#!/usr/bin/env python3
"""Trading Journal local server.

Serves trading_journal.html and stores ALL data in trading_journal_data.json
next to this file, so every browser sees the same data and settings.
Run:  python server.py   (or double-click start_journal.bat on Windows)
"""
import datetime, glob, http.server, json, os, re, shutil, sys, threading, urllib.parse, webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "trading_journal_data.json")
HTML = os.path.join(HERE, "trading_journal.html")
CHARTS = os.path.join(HERE, "trade charts")  # chart screenshots attached to trades are saved here
MAX_IMG = 30 * 1024 * 1024
MIME = {"png": "image/png", "jpg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "bmp": "image/bmp"}
PORT = int(os.environ.get("TJ_PORT", "8765"))
KEEP_BACKUPS = 14
MAX_BYTES = 50 * 1024 * 1024
LOCK = threading.Lock()
HTTPD = None
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
ORIGINS = {f"http://{h}" for h in HOSTS}


def sniff_ext(b):
    """Work out the image type from the file's first bytes (never trust the file name)."""
    if b.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if b.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if b.startswith(b"GIF87a") or b.startswith(b"GIF89a"):
        return "gif"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "webp"
    if b.startswith(b"BM"):
        return "bmp"
    return None


def daily_backup():
    """Keep one copy of the previous data per day (last 14 days)."""
    if not os.path.exists(DATA):
        return
    bak = DATA[:-5] + "." + datetime.date.today().isoformat() + ".bak.json"
    if not os.path.exists(bak):
        shutil.copy2(DATA, bak)
        for old in sorted(glob.glob(DATA[:-5] + ".*.bak.json"))[:-KEEP_BACKUPS]:
            try:
                os.remove(old)
            except OSError:
                pass


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "TradingJournal/1.0"

    def log_message(self, *a):
        pass

    def _send(self, code, body=b"", ctype="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-TJ", "1")
        self.send_header("X-TJ-Path", DATA.encode("ascii", "replace").decode())
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _trusted(self):
        # blocks other websites from reading/writing your data via your browser
        if self.headers.get("Host", "") not in HOSTS:
            return False
        o = self.headers.get("Origin")
        return o is None or o in ORIGINS

    def do_GET(self):
        if not self._trusted():
            return self._send(403, b"forbidden", "text/plain")
        path = self.path.split("?")[0].split("#")[0]
        if path in ("/", "/index.html", "/trading_journal.html"):
            try:
                with open(HTML, "rb") as f:
                    return self._send(200, f.read(), "text/html; charset=utf-8")
            except OSError:
                return self._send(404, b"trading_journal.html not found next to server.py", "text/plain")
        if path.startswith("/api/chart/"):
            name = os.path.basename(urllib.parse.unquote(path[len("/api/chart/"):]))
            ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
            fp = os.path.join(CHARTS, name)
            if ext not in MIME or not os.path.isfile(fp):
                return self._send(404, b"not found", "text/plain")
            with open(fp, "rb") as f:
                return self._send(200, f.read(), MIME[ext])
        if path == "/api/data":
            with LOCK:
                if not os.path.exists(DATA):
                    return self._send(204)
                with open(DATA, "rb") as f:
                    return self._send(200, f.read())
        self._send(404, b"not found", "text/plain")

    do_HEAD = do_GET

    def do_POST(self):
        if not self._trusted():
            return self._send(403, b"forbidden", "text/plain")
        route = self.path.split("?")[0]
        if route == "/api/shutdown":  # used by stop_journal.vbs
            self._send(200, b'{"ok":true}')
            threading.Thread(target=HTTPD.shutdown, daemon=True).start()
            return
        if route == "/api/chart":  # save one chart image into the "trade charts" folder
            try:
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                base = re.sub(r"[^A-Za-z0-9._-]+", "_", (q.get("name") or ["trade"])[0]).strip("._")[:120] or "trade"
                n = int(self.headers.get("Content-Length", "0"))
                if n <= 0 or n > MAX_IMG:
                    return self._send(413, b"bad size", "text/plain")
                raw = self.rfile.read(n)
                ext = sniff_ext(raw)
                if not ext:
                    return self._send(415, b"not an image", "text/plain")
                with LOCK:
                    os.makedirs(CHARTS, exist_ok=True)
                    name, k = f"{base}.{ext}", 1
                    while os.path.exists(os.path.join(CHARTS, name)):  # never overwrite an earlier image
                        k += 1
                        name = f"{base}_{k}.{ext}"
                    tmp = os.path.join(CHARTS, name + ".tmp")
                    with open(tmp, "wb") as f:
                        f.write(raw)
                        f.flush()
                        os.fsync(f.fileno())
                    os.replace(tmp, os.path.join(CHARTS, name))
                return self._send(200, json.dumps({"ok": True, "name": name}).encode())
            except Exception:
                return self._send(500, b"could not save image", "text/plain")
        if route != "/api/data":
            return self._send(404, b"not found", "text/plain")
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n <= 0 or n > MAX_BYTES:
                return self._send(413, b"bad size", "text/plain")
            raw = self.rfile.read(n)
            obj = json.loads(raw.decode("utf-8"))
            if not isinstance(obj, dict) or "journal" not in obj:
                return self._send(400, b"not journal data", "text/plain")
        except Exception:
            return self._send(400, b"bad json", "text/plain")
        with LOCK:
            daily_backup()
            tmp = DATA + ".tmp"
            with open(tmp, "wb") as f:
                f.write(json.dumps(obj, indent=1, ensure_ascii=False).encode("utf-8"))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, DATA)  # atomic: never leaves a half-written file
        self._send(200, b'{"ok":true}')


def main():
    global HTTPD
    url = f"http://localhost:{PORT}/"
    quiet = "--no-browser" in sys.argv  # used by the auto-start entry: run silently, don't open a tab
    try:
        srv = HTTPD = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"Already running (port {PORT} is busy). Opening {url}")
        if not quiet:
            webbrowser.open(url)
        return
    print("=" * 60)
    print(" Trading Journal is running")
    print(f"  Open in ANY browser : {url}")
    print(f"  Your data file      : {DATA}")
    print(" Keep this window open while you use the journal.")
    print(" Close it (or press Ctrl+C) to stop.")
    print("=" * 60)
    if not quiet:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    try:
        main()
    except Exception:  # running hidden (pythonw) has no console, so log problems to a file
        import traceback
        with open(os.path.join(HERE, "server.log"), "a", encoding="utf-8") as f:
            f.write(datetime.datetime.now().isoformat() + "\n" + traceback.format_exc() + "\n")
