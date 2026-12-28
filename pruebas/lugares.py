"""Dónde entrenas, con ubicaciones inventadas: uv run --with playwright python pruebas/lugares.py [carpeta de fotos]"""
import json
import sys
import tempfile
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent.parent))
from servidor import Datos, crea_servidor  # noqa: E402

FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
mal = 0


def ok(q, si):
    global mal
    mal += not si
    print(("bien  " if si else "FALLA ") + q, flush=True)


with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
    P = json.loads((Path(__file__).parent.parent / "plan-ejemplo.json").read_text()); P["turno"] = ["R"]; P.pop("programas", None)
    (Path(t) / "plan.json").write_text(json.dumps(P)); d = Datos(t); w = crea_servidor(d, 0); n = w.server_port; w.server_close(); w = crea_servidor(d, n); threading.Thread(target=w.serve_forever, daemon=True).start()
    nav = p.chromium.launch(); errores, afuera, dice = [], [], ["Barras <b>Inventadas</b>"]

    def abre(permiso=True):
        g = nav.new_context(viewport={"width": 360, "height": 800}, has_touch=True, is_mobile=True).new_page()
        g.on("pageerror", lambda e: errores.append(str(e))); g.on("dialog", lambda x: x.accept(dice[0]) if x.type == "prompt" else x.accept()); g.on("request", lambda r: r.url.startswith((f"http://127.0.0.1:{n}/", "data:")) or afuera.append(r.url))
        g.set_default_timeout(5000); g.add_init_script("{ const G = navigator.geolocation, o = G.getCurrentPosition.bind(G); G.getCurrentPosition = (b, m, q) => o(b, m, {...q, maximumAge: 0}); }")  # aquí se salta de un lugar a otro al instante
        if permiso:
            g.context.grant_permissions(["geolocation"])
        g.goto(f"http://127.0.0.1:{n}/"); g.wait_for_selector("[data-a=empieza]"); return g

    def espera(q, que, s=5):
        fin = time.time() + s
        while time.time() < fin:
            if g.evaluate(que):
                return ok(q, True)
            time.sleep(.05)
        ok(q, False)

    va = lambda lat, lon=-30, m=20: g.context.set_geolocation({"latitude": lat, "longitude": lon, "accuracy": m})
    foto = lambda k: FOTOS and g.screenshot(path=FOTOS / f"lug-{k}.png", full_page=True)
    cabe = lambda: g.evaluate("() => document.documentElement.scrollWidth <= innerWidth")
    texto = lambda: g.inner_text("#donde") if g.locator("#donde").count() else ""
    empieza = lambda: (g.evaluate("() => { fin = null; vista = 'hoy'; A.empieza('R'); const e = g.activa.ejercicios.findIndex(e => e.n === 'Dominadas'); A.abre(e); }"))
    serie = lambda: g.evaluate("() => A.serie(g.activa.ejercicios.findIndex(e => e.n === 'Dominadas'))")
    termina = lambda: g.evaluate("() => { g.activa.ejercicios.forEach(e => { if (!listo(e)) e.salta = true; }); A.termina(); }")

    g = abre(); va(.01); empieza(); ok("antes de la primera serie no pregunta ni busca", not texto() and g.evaluate("() => !g.activa.donde && !buscaD"))
    serie(); espera("la primera serie guarda dónde", "() => g.activa.donde?.p?.[0] === .01"); ok("un lugar nuevo pide nombre", "¿Cómo se llama este lugar?" in texto() and cabe()); foto("nuevo")
    va(.02); serie(); time.sleep(.3); ok("se toma una sola vez", g.evaluate("() => g.activa.donde.p[0]") == .01)
    g.click("#donde [data-id=Parque]"); ok("un toque le pone nombre", "Parque" in texto() and "Cambiar" in texto()); foto("nombre"); termina()
    espera("queda en la PC", "() => !g.sucias.length && !yendo"); ok("con su lugar", d.todo()["sesiones"][0]["donde"] == {"p": [.01, -30], "n": "Parque"}); ok("al terminar lo muestra", "Parque" in texto())
    va(.0108); empieza(); serie(); espera("a 90 m lo reconoce solo", "() => g.activa.donde?.n === 'Parque' && g.activa.donde.p[0] === .0108"); termina()
    va(.03, -29.98); empieza(); serie(); espera("lejos es otro lugar", "() => g.activa.donde?.p && !g.activa.donde.n"); termina(); ok("si no viste el celular, pregunta al terminar", "¿Cómo se llama" in texto()); foto("fin")
    va(.0301, -29.98); empieza(); serie(); espera("vuelve sin nombre", "() => g.activa.donde?.p"); g.click("#donde [data-id='']"); ok("con nombre propio, sin colar etiquetas", "Barras <b>Inventadas</b>" in texto()); termina()
    ok("la de antes, en el mismo sitio, toma el nombre", g.evaluate("() => hechas().filter(s => s.donde.n.startsWith('Barras')).length") == 2)
    va(.0302, -29.98); empieza(); serie(); espera("reconoce el nombre propio", "() => g.activa.donde?.n?.startsWith('Barras')"); g.click("[data-a=cambiad]"); g.click("#donde [data-id=Gym]"); ok("se puede corregir", "Gym" in texto()); g.evaluate("() => A.cancela()")
    va(.05, -30, 900); empieza(); serie(); espera("una ubicación mala no se guarda", "() => !buscaD && $('donde')?.innerText.includes('¿Dónde entrenas?')"); ok("sin punto", g.evaluate("() => !g.activa.donde")); g.click("#donde [data-id=Casa]"); termina(); ok("y se elige a mano", g.evaluate("() => hechas().at(-1).donde") == {"n": "Casa"})
    g.evaluate("() => { fin = null; }"); g.click("[data-id=progreso]"); x = g.inner_text(".lgs"); ok("Progreso junta los lugares", g.locator(".lgs .fi").count() == 3 and "2 veces" in x and "Dominadas" in x and cabe()); ok("y los pone en el mapa", g.locator(".alf9").count() == 2); foto("progreso")
    dice[0] = "Losa"; k = g.evaluate("() => lugares().findIndex(x => x.n === 'Parque')"); g.click(f".lgs [data-id='{k}']"); ok("cambiar el nombre los cambia todos", g.evaluate("() => hechas().filter(s => s.donde?.n === 'Losa').length") == 2 and "Parque" not in g.inner_text(".lgs"))
    espera("todo llega a la PC", "() => !g.sucias.length && !yendo"); ok("igual allá", sorted((s.get("donde") or {}).get("n", "") for s in d.todo()["sesiones"]) == ["Barras <b>Inventadas</b>"] * 2 + ["Casa", "Losa", "Losa"])
    g.evaluate("() => { g.gps = false; }"); va(.01); empieza(); serie(); time.sleep(.3); ok("con el GPS apagado no busca", g.evaluate("() => !g.activa.donde && !buscaD") and "¿Dónde entrenas?" in texto())
    g.evaluate("() => { g.gps = true; A.cancela(); navigator.geolocation.getCurrentPosition = (b, m) => { window.no9 = m; }; }"); empieza(); serie(); ok("mientras busca lo dice", "Buscando" in texto()); termina(); g.evaluate("() => no9({code: 3})"); ok("sin señal, deja elegir", "¿Dónde entrenas?" in texto())
    g = abre(False); g.evaluate("() => { window.pide9 = 0; perm = 'prompt'; navigator.geolocation.getCurrentPosition = b => { pide9++; b({coords: {latitude: .01, longitude: -30, accuracy: 10}}); }; }"); empieza(); serie()
    ok("sin permiso no lo pide de sorpresa", g.evaluate("() => pide9") == 0 and "Guardar dónde entrenas" in texto()); foto("permiso"); g.click("[data-a=donde]"); ok("con un toque lo pide y reconoce el lugar", g.evaluate("() => pide9") == 1 and "Losa" in texto())
    ok(f"nada sale de la app {afuera}", not afuera); ok(f"sin errores {errores}", not errores); w.shutdown(); nav.close()
print("fallos:", mal); sys.exit(mal > 0)
