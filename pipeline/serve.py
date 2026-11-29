"""Dev-Server ohne Browser-Cache: python3 pipeline/serve.py [port] [ordner, Standard site]"""
import functools, http.server, sys
from pathlib import Path

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8417
site = Path(__file__).resolve().parent.parent / (sys.argv[2] if len(sys.argv) > 2 else "site")
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=str(site))).serve_forever()
