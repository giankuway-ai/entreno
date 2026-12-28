"""Las imágenes del README, con el corredor inventado: uv run --with playwright --with pillow python docs/imagenes.py"""
import io
import sys
import tempfile
import threading
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

A = Path(__file__).parent
sys.path[:0] = [str(A.parent), str(A.parent / "pruebas")]
from inventado import HOY, siembra  # noqa: E402
from servidor import Datos, crea_servidor  # noqa: E402


def redonda(f, r):
    m = Image.new("L", (f.width * 2, f.height * 2)); ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * 2, fill=255)
    f = f.convert("RGBA"); f.putalpha(m.resize(f.size)); return f


def cielo(w, h):
    f = Image.new("RGB", (1, h)); C = [(25, 20, 43), (74, 48, 104), (145, 74, 104)]
    for y in range(h):
        t = y / h * 2; a, b = C[int(t)], C[int(t) + 1]; f.putpixel((0, y), tuple(round(p + (q - p) * (t % 1)) for p, q in zip(a, b)))
    return f.resize((w, h))


with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
    d = Datos(t, calles="x"); siembra(d); w = crea_servidor(d, 0); n = w.server_port; w.server_close(); w = crea_servidor(d, n); threading.Thread(target=w.serve_forever, daemon=True).start()
    nav = p.chromium.launch()

    def abre(ancho, alto, **k):
        g = nav.new_context(viewport={"width": ancho, "height": alto}, device_scale_factor=2, service_workers="block", reduced_motion="reduce", **k).new_page()
        g.clock.install(time=HOY); g.goto(f"http://127.0.0.1:{n}/"); g.wait_for_timeout(1500); return g

    toma = lambda g, **k: Image.open(io.BytesIO(g.screenshot(**k)))
    g = abre(1440, 900); pc = toma(g); g.evaluate("() => document.querySelector('.todo').scrollIntoView()"); g.evaluate("() => scrollBy(0, -20)"); g.wait_for_timeout(800); abajo = toma(g)
    c = abre(390, 844, has_touch=True, is_mobile=True); hoy = toma(c); c.click("#nav [data-id=plan]"); c.wait_for_timeout(600); plan = toma(c); c.click("#nav [data-id=progreso]"); c.wait_for_timeout(600); pro = toma(c); nav.close(); w.shutdown()

F = cielo(1720, 1000); x = redonda(pc.resize((1360, 850)), 22); F.paste(x, (80, 90), x); y = redonda(hoy.resize((338, 731)), 40); m = redonda(Image.new("RGB", (354, 747), (14, 10, 22)), 46); F.paste(m, (1292, 206), m); F.paste(y, (1300, 214), y); F.save(A / "portada.webp", quality=86)
F = cielo(1720, 1190)
for i, f in enumerate((hoy, plan, pro)):
    y = redonda(f.resize((490, 1060)), 50); F.paste(y, (65 + i * 550, 65), y)
F.save(A / "celular.webp", quality=84)
redonda(abajo.resize((1720, 1075)), 24).save(A / "tablero.webp", quality=84)
