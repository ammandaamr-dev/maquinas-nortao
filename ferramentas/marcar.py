"""Aplica a mesma marca d'água do site em fotos do computador.
Uso: python3 ferramentas/marcar.py foto1.jpg foto2.jpg  (salva em docs/fotos/)"""
import sys, uuid, pathlib, functools, threading, base64, http.server
from playwright.sync_api import sync_playwright
docs = pathlib.Path(__file__).resolve().parent.parent / 'docs'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(docs)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(); pg.goto(f'http://127.0.0.1:{srv.server_port}/admin.html', wait_until='domcontentloaded')
    pg.set_content('<base href="/"><input type=file id=f>'); pg.add_script_tag(url='/assets/marca.js')
    for f in sys.argv[1:]:
        pg.set_input_files('#f', f)
        d = pg.evaluate("""async()=>{const r=await marcarFoto(document.querySelector('#f').files[0]);
          return await new Promise(ok=>{const x=new FileReader();x.onload=()=>ok(x.result.split(',')[1]);x.readAsDataURL(r.foto)})}""")
        alvo = docs / 'fotos' / (f'maquina-{pathlib.Path(f).stem}.jpg' if pathlib.Path(f).stem[:4].isdigit() else f'{uuid.uuid4().hex}.jpg'); alvo.write_bytes(base64.b64decode(d)); print(f, '->', alvo.relative_to(docs))
