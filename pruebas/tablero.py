"""El tablero de la PC, con un corredor inventado: uv run --with playwright python pruebas/tablero.py [carpeta de fotos]"""
import json
import sys
import tempfile
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path[:0] = [str(Path(__file__).parent.parent), str(Path(__file__).parent)]
from inventado import HOY, siembra  # noqa: E402
from servidor import Datos, crea_servidor  # noqa: E402

FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
mal = 0


def ok(q, si):
    global mal
    mal += not si
    print(("bien  " if si else "FALLA ") + q, flush=True)


with tempfile.TemporaryDirectory() as t, tempfile.TemporaryDirectory() as t2, sync_playwright() as p:
    nav = p.chromium.launch(); errores, afuera = [], []

    def abre(d, ancho=1440, alto=900, **k):
        w = crea_servidor(d, 0); n = w.server_port; w.server_close(); w = crea_servidor(d, n); threading.Thread(target=w.serve_forever, daemon=True).start()
        g = nav.new_context(viewport={"width": ancho, "height": alto}, service_workers="block", reduced_motion="reduce", **k).new_page()
        g.on("pageerror", lambda e: errores.append(str(e))); g.on("dialog", lambda x: x.accept()); g.on("request", lambda r: r.url.startswith((f"http://127.0.0.1:{n}/", "data:", "blob:")) or afuera.append(r.url))
        g.set_default_timeout(8000); g.clock.install(time=HOY); g.goto(f"http://127.0.0.1:{n}/"); return g

    def espera(q, que, s=10):
        fin = time.time() + s
        while time.time() < fin:
            if g.evaluate(que):
                return ok(q, True)
            time.sleep(.05)
        ok(q, False)

    foto = lambda k, todo=True: FOTOS and (g.wait_for_timeout(400), g.screenshot(path=FOTOS / f"tab-{k}.png", full_page=todo))
    cabe = lambda: g.evaluate("() => document.documentElement.scrollWidth <= innerWidth")
    # texto de un svg que se sale de su dibujo, o dos letreros del mismo gráfico encimados
    choca = lambda: g.evaluate("""() => { const X = []; document.querySelectorAll('.ct9 svg:not(.tra):not(.cal9)').forEach(s => { const m = s.getBoundingClientRect(), T = [...s.querySelectorAll('text')].filter(x => x.textContent).map(x => [x.textContent, x.getBoundingClientRect()]);
      T.forEach(([a, r], i) => { if (r.left < m.left - 3 || r.right > m.right + 3) X.push('fuera: ' + a); T.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 2 && q.top < r.bottom - 2) X.push(a + ' / ' + b); }); }); }); return X; }""")
    d = Datos(t, calles="x"); siembra(d); g = abre(d); g.wait_for_selector(".v-tablero .tb9")
    x = g.inner_text("main"); ok("en la PC abre el tablero", g.get_attribute("#nav [aria-current]", "data-id") == "tablero" and g.locator("#nav button").count() == 3)
    S = [s for s in d.todo()["sesiones"] if not s["borrada"]]; km = sum(e.get("km") or 0 for s in S for e in s["ejercicios"]); reps = sum(r["reps"] for s in S for e in s["ejercicios"] for r in e["series"])
    D = g.locator(".da9 b").all_inner_texts(); ok(f"kilómetros y repeticiones cuadran con la base {D}", D[2] == f"{km:.1f}".rstrip("0").rstrip(".").replace(".", ",") and D[3].replace(".", "").replace("\u00a0", "").replace(",", "").replace(" ", "") == str(reps))
    ok("las metas, con su mejor marca", all(q in x for q in ("de 30 seguidas", "de 40 seguidas", "de 15 km", "de 20 sesiones"))); ok("cada día entrenado, encendido", g.locator(".todo rect.d1,.todo rect.d2,.todo rect.d3,.todo rect.d4").count() == len({s["fecha"] for s in S}) and g.locator(".todo rect.pl").count() > 5)
    ok("una fila por sesión", g.locator(".tb9 tbody tr").count() == len(S)); espera("trae todo el cuerpo, no solo 15 días", "() => cuerpo9?.pasos?.length === 44 && document.querySelectorAll('.pasos .co9').length === 44"); espera("las calles se dibujan", "() => CUA.size > 0 && [...CUA.values()].every(q => q.T)")
    ok("las rutas, juntas en el mapa", g.locator(".ru9").count() == sum(bool(e.get("ruta")) for s in S for e in s["ejercicios"])); ok(f"nada se encima ni se sale {choca()}", not choca() and cabe()); foto("1440"); foto("arriba", False)
    g.locator(".co .co9").first.scroll_into_view_if_needed(); g.wait_for_timeout(200); g.hover(".co .co9 >> nth=0"); ok("al pasar el mouse sale el dato", g.is_visible("#glo9") and "semana del" in g.inner_text("#glo9")); g.evaluate("() => scrollTo(0, 0)"); g.wait_for_timeout(150); g.locator(".fi9 button").last.focus(); g.keyboard.press("Tab"); g.wait_for_timeout(300); ok("y también con el teclado", g.is_visible("#glo9") and g.evaluate("() => !!document.activeElement.dataset.t"))
    g.click("[data-a=rango][data-id='30']"); n30 = g.locator(".tb9 tbody tr").count(); ok("un mes muestra menos", 0 < n30 < len(S) and g.get_attribute("[data-a=rango][data-id='30']", "aria-pressed") == "true"); g.click("[data-a=rango][data-id='0']"); ok("todo, todo", g.locator(".tb9 tbody tr").count() == len(S) and not choca())
    for a in (1000, 1200, 1920):
        g.set_viewport_size({"width": a, "height": 900}); g.wait_for_timeout(150); ok(f"cabe en {a} {choca()}", cabe() and not choca()); foto(str(a)) if a != 1200 else None
    g.set_viewport_size({"width": 1440, "height": 900}); g.click("#nav [data-id=hoy]"); ok("Hoy sigue ahí", g.locator("main.v-hoy").count() == 1 and cabe()); foto("hoy", False); g.click("#nav [data-id=plan]"); g.wait_for_timeout(300); ok("y Plan", cabe()); foto("plan", False)
    g.click("#nav [data-id=tablero]"); g.set_viewport_size({"width": 390, "height": 844}); g.wait_for_timeout(200); ok("al angostar vuelve Progreso", g.get_attribute("#nav [aria-current]", "data-id") == "progreso" and not g.locator(".tb9").count() and cabe()); foto("390", False)
    g = abre(d, 390, 844, has_touch=True, is_mobile=True); g.wait_for_selector("#nav [data-id=progreso]"); g.wait_for_timeout(500); ok("en el celular nada cambia", g.get_attribute("#nav [aria-current]", "data-id") == "hoy" and not g.locator("[data-id=tablero]").count() and g.evaluate("() => cuerpo9 === null"))
    d2 = Datos(t2); g = abre(d2); g.wait_for_selector(".v-tablero .da9"); x = g.inner_text("main"); ok(f"sin una sola sesión también sirve {choca()}", "Tu primera sesión sale aquí" in x and "NaN" not in x and "undefined" not in x and "Infinity" not in x and cabe() and not choca()); foto("vacio")
    d2.guarda({"id": "mala-00001", "u": 1, "dia": "R", "empieza": int(HOY.timestamp() * 1000) - 7200000, "termina": int(HOY.timestamp() * 1000) - 3600000, "fecha": f"{HOY:%Y-%m-%d}", "hora": "15:30", "donde": {"n": "<b>x</b>"}, "ejercicios": [{"n": "<img src=x>", "series": [{"kg": 0, "reps": 5}]}]})
    g.reload(); g.wait_for_selector(".tb9"); ok("un nombre con etiquetas sale como texto", not g.locator("main img[src=x], .tb9 td b").count() and "<b>x</b>" in g.inner_text(".tb9"))
    ok(f"nada sale de la app {afuera}", not afuera); ok(f"sin errores {errores}", not errores); nav.close()
print("fallos:", mal); sys.exit(mal > 0)
