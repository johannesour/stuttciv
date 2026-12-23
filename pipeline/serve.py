"""Dev-Server ohne Browser-Cache: python3 pipeline/serve.py [port] [ordner, Standard site]

Sendet dieselben Sicherheits-Header wie vercel.json, damit CSP-Fehler schon lokal auffallen."""
import functools, http.server, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
try:
    HEADERS = [(h["key"], h["value"]) for r in json.loads((ROOT / "vercel.json").read_text())["headers"]
               if r["source"] == "/(.*)" for h in r["headers"] if h["key"] != "Strict-Transport-Security"]
except Exception:
    HEADERS = []

class H(http.server.SimpleHTTPRequestHandler):
    # /dev/… kommt aus dem Ordner dev/ neben site/ (Smoke-Test), der nie ausgeliefert wird
    def translate_path(self, path):
        if path.split("?")[0].startswith("/dev/"):
            home, self.directory = self.directory, str(ROOT / "dev")
            try:
                return super().translate_path(path[4:])
            finally:
                self.directory = home
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        for k, v in HEADERS:
            self.send_header(k, v.replace("; upgrade-insecure-requests", ""))
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8417
site = ROOT / (sys.argv[2] if len(sys.argv) > 2 else "site")
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=str(site))).serve_forever()
