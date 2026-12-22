"""Local demo server. Serve the allowlisted UI assets and the ledger API."""

from http.server import BaseHTTPRequestHandler, HTTPServer
import errno
import json
from urllib.parse import parse_qs, urlsplit

from ledger import ROOT, add, connect, report

ASSETS = {
    "/": ("index.html", "text/html"),
    "/charts.js": ("charts.js", "text/javascript"),
    "/app.js": ("app.js", "text/javascript"),
    "/ozon.svg": ("ozon.svg", "image/svg+xml"),
    "/wildberries.png": ("wildberries.png", "image/png"),
    "/style.css": ("style.css", "text/css"),
}


class Handler(BaseHTTPRequestHandler):
    timeout = 5

    def send(self, data, status=200, mime="application/json"):
        if mime == "application/json":
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path in ASSETS:
            name, mime = ASSETS[url.path]
            return self.send((ROOT / "static" / name).read_bytes(), mime=mime)
        if url.path != "/report":
            return self.send_error(404)
        query = parse_qs(url.query)
        try:
            self.send(
                report(
                    self.server.db,
                    query.get("start", [""])[0],
                    query.get("end", [""])[0],
                )
            )
        except ValueError as exc:
            self.send({"error": str(exc)}, 400)

    def do_POST(self):
        if self.path != "/operations":
            return self.send_error(404)
        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                return self.send_error(413)
            data = json.loads(self.rfile.read(length))
            add(self.server.db, data)
            self.send(report(self.server.db), 201)
        except ValueError as exc:
            self.send({"error": str(exc)}, 400)


def local_server():
    try:
        return HTTPServer(("127.0.0.1", 8765), Handler)
    except OSError as exc:
        if exc.errno != errno.EADDRINUSE:
            raise
        return HTTPServer(("127.0.0.1", 0), Handler)


if __name__ == "__main__":
    with local_server() as server:
        server.db = connect(ROOT / "ledger.db")
        print(f"Откройте http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.db.close()
