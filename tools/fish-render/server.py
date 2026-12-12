import http.server, os, sys, urllib.parse, base64
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'out')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_POST(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        name = os.path.basename(q.get('name', ['x.png'])[0])
        data = self.rfile.read(int(self.headers['Content-Length']))
        if data.startswith(b'data:'): data = base64.b64decode(data.split(b',',1)[1])
        open(os.path.join(OUT, name), 'wb').write(data)
        self.send_response(200); self.send_header('Access-Control-Allow-Origin','*'); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8770), H).serve_forever()
