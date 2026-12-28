"""La app en un navegador, con y sin conexión: uv run --with playwright python pruebas/pagina.py [carpeta de fotos]"""
import json
import re
import subprocess
import sys
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent.parent))
from servidor import Datos, crea_servidor  # noqa: E402

PARTE = int(next((a[8:] for a in sys.argv if a.startswith("--parte=")), 0)); sys.argv = [a for a in sys.argv if not a.startswith("--parte=")]
if not PARTE:  # las cuatro partes no dependen entre sí: van a la vez, y --parte=2 corre solo una
    J = [subprocess.Popen([sys.executable, __file__, *sys.argv[1:], f"--parte={i}"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for i in (1, 2, 3, 4)]
    for i, j in enumerate(J, 1):
        print(f"--- parte {i}\n{j.communicate()[0]}", end="")
    sys.exit(any(j.returncode for j in J))
FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
mal = 0


def ok(q, si):
    global mal
    mal += not si
    print(("bien  " if si else "FALLA ") + q)


with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
    nav = p.chromium.launch(); errores = []
    def limpio():  # la página no deja evaluar texto: se pregunta de a pocos
        for _ in range(80):
            if g.evaluate("() => !g.sucias.length && !yendo"):
                return
            time.sleep(.1)
        raise SystemExit("no sincronizó")
    cabe = lambda: g.evaluate("document.documentElement.scrollWidth <= innerWidth")
    foto = lambda k: FOTOS and g.screenshot(path=FOTOS / f"ent-{k}.png")
    if PARTE == 1:  # el gym, sin conexión y al volver
        d = Datos(t)
        P = json.loads((Path(__file__).parent.parent / "plan-ejemplo.json").read_text())  # el gym, como quedó guardado
        P["dias"]["M"] = [{"n": "Cuerda", "segundos": 60, "series": 4, "descanso": 30}]
        (Path(t) / "plan.json").write_text(json.dumps(P | {"turno": ["A", "B"]}))
        w = crea_servidor(d, 0); n = w.server_port; w.server_close()
        w = crea_servidor(d, n); threading.Thread(target=w.serve_forever, daemon=True).start()
        cx = nav.new_context(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True)
        g = cx.new_page()
        g.on("pageerror", lambda e: errores.append(str(e))); g.on("dialog", lambda x: x.accept())
        g.clock.install()
        g.goto(f"http://127.0.0.1:{n}/"); g.wait_for_selector("h1:has-text('Hoy toca Día A')")
        g.evaluate("navigator.serviceWorker.ready.then(() => 1)")
        ok("la primera vez pide 2 series al 60 %", "2 × 10, 22,5 kg" in g.inner_text(".car") and cabe()); foto("hoy")
        cx.set_offline(True); g.reload(); g.wait_for_selector("h1:has-text('Hoy toca Día A')"); ok("abre sin conexión", True)
        g.click("[data-a=empieza][data-id=A]"); g.wait_for_selector(".act"); foto("activa")
        ok("el tiempo no corre hasta la primera serie", g.inner_text("#reloj") == "0:00")
        g.click("[data-a=mas][data-id=kg]"); g.click("[data-a=menos][data-id=kg]"); g.click("[data-a=mas][data-id=reps]"); g.click("[data-a=mas][data-id=reps]")
        ok("se corrige con un toque", g.locator(".pas b").all_inner_texts() == ["22,5", "12"])
        g.click("[data-a=serie]"); g.wait_for_selector("#pausa:not([hidden])"); foto("descanso"); ok("descansa 2:30", g.inner_text("#pausa b") in ("2:30", "2:29") and cabe())
        g.click("[data-a=mas30]"); g.clock.run_for(60_000); q = g.inner_text("#pausa b"); ok(f"cuenta con la hora ({q})", "1:50" <= q <= "2:01")
        g.reload(); g.wait_for_selector(".act"); ok("si se cierra, sigue donde estaba", "Serie 2 de 2" in g.inner_text(".pri") and g.inner_text("#pausa b")[:2] in ("2:", "1:"))
        g.clock.run_for(130_000); ok("avisa al terminar el descanso", g.locator("#pausa").is_hidden())
        g.click("[data-a=serie]"); g.click("[data-a=abre][data-id='0']"); g.click("[data-a=deshaz] >> nth=1"); ok("se puede deshacer una serie", g.locator("[data-a=deshaz]").count() == 1)
        g.click("[data-a=serie]")
        for i in (1, 2, 3):
            for _ in range(2):
                g.click(f"[data-a=serie][data-id='{i}']"); g.clock.run_for(240_000)
        g.wait_for_selector("h1:has-text('Eso es todo')"); foto("todo"); g.click(".act [data-a=termina]"); g.wait_for_selector(".gra")
        m = int(g.inner_text(".gra").split()[0]); ok(f"dura lo que duró ({m} min)", 26 <= m <= 29)
        ok("sube si llegó a 12 en todas", "Sentadilla Smith\n2 × 8, 25 kg" in g.inner_text(".car") or "2 × 8, 26" in g.inner_text(".car")); ok("lo demás suma una repetición", "2 × 11, 22,5 kg" in g.inner_text(".car")); foto("fin")
        ok("sin conexión queda en el celular", d.todo()["sesiones"] == [] and "llegará a gtd" in g.inner_text("main"))
        cx.set_offline(False); g.evaluate("sincroniza()"); limpio(); s = d.todo()["sesiones"]
        ok("al volver la conexión llega una sola vez", len(s) == 1 and s[0]["dia"] == "A" and sum(len(e["series"]) for e in s[0]["ejercicios"]) == 8)
        g.click("[data-a=cierra]"); g.wait_for_selector("h1:has-text('Hoy toca Día B')"); ok("después del A viene el B", "2 × 6, tu peso" in g.inner_text(".car"))
        g.click("[data-a=empieza][data-id=M]"); g.wait_for_selector(".act h1:has-text('Cuerda')"); g.click("[data-a=serie]"); g.clock.run_for(3 * 3600_000); g.click("[data-a=termina]"); g.wait_for_selector(".gra")
        ok("si olvidó cerrarla no cuenta 3 horas", g.inner_text(".gra") == "1 min"); g.click("[data-a=cierra]"); ok("los 10 minutos no cambian el turno", "Día B" in g.inner_text("h1"))
        g.click("[data-id=progreso]"); g.wait_for_selector(".bar"); foto("progreso"); ok("progreso", g.locator("[data-a=borra]").count() == 2 and cabe())
        g.click("[data-a=borra] >> nth=0"); limpio(); ok("quitar una sesión", g.locator("[data-a=borra]").count() == 1 and sum(bool(x.get("borrada")) for x in d.todo()["sesiones"]) == 1)
        r = g.evaluate("""() => { const e = {n: 'X', base: 80, inc: 2.5, series: 3, descanso: 9}, H = 864e5, s = (kg, r, d = 7) => ({dia: 'A', termina: Date.now() - d * H, ejercicios: [{n: 'X', series: r.map(x => ({kg, reps: x}))}]}), f = (...L) => { const x = sugiere(e, 'A', L); return [x.series, x.kg, x.reps]; };
            return [f(), f(s(47.5, [12, 12]), s(47.5, [12, 12])), f(s(70, [10, 9]), s(70, [10, 9, 9])), f(s(80, [12, 12]), s(80, [12, 12, 12])), f(s(80, [9, 9]), s(80, [8, 5, 4])), f(s(80, [9, 9]), s(80, [9, 9, 9], 30))]; }""")
        ok(f"progresión {r}", r == [[2, 47.5, 10], [3, 55, 8], [3, 70, 10], [3, 82.5, 8], [3, 77.5, 8], [3, 70, 8]])
        otro = nav.new_context(viewport={"width": 390, "height": 800}).new_page(); otro.goto(f"http://127.0.0.1:{n}/"); otro.wait_for_selector("h1:has-text('Día B')"); ok("otro equipo ve lo mismo", True)
        ok(f"errores {errores}", not errores); w.shutdown()
    if PARTE == 2:
        # dominadas y correr, con el reloj
        d2 = Datos(t + "/dos"); w2 = crea_servidor(d2, 0); m2 = w2.server_port; w2.server_close(); w2 = crea_servidor(d2, m2, "pc.ejemplo:8443"); threading.Thread(target=w2.serve_forever, daemon=True).start()
        g = nav.new_context(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True).new_page(); g.on("pageerror", lambda e: errores.append(str(e))); g.on("dialog", lambda x: x.accept()); g.clock.install()
        g.goto(f"http://127.0.0.1:{m2}/"); g.wait_for_selector("h1:has-text('Hoy toca dominadas y correr')"); foto("r-hoy"); ok("la rutina nueva", "4 × 6, tu peso" in g.inner_text(".car") and "20 min suaves" in g.inner_text(".car") and "opcional" in g.inner_text(".car") and not g.locator("[data-a=cambia]").count())
        g.click("[data-a=empieza][data-id=R]")
        for _ in range(4):
            g.click("[data-a=serie]"); g.clock.run_for(130_000)
        g.wait_for_selector("[data-a=corro]"); foto("r-correr"); g.click("[data-a=corro]"); g.clock.run_for(61_000); foto("r-corriendo"); q = g.inner_text("#cron"); ok(f"cronómetro ({q}, {g.locator('#pausa').is_hidden()}, {cabe()})", "1:00" <= q <= "1:05" and g.locator("#pausa").is_hidden() and cabe())
        ok("sin textos rotos", "undefined" not in g.inner_text("body") and "Dominadas y correr" in g.inner_text(".cab"))
        g.reload(); g.wait_for_selector("[data-a=abre]:has-text('Correr'), #cron"); ok("si se cierra mientras corre, sigue", g.locator("#cron").count() == 1); g.clock.run_for(1140_000); g.click("[data-a=paro]"); g.fill("#km", "2,8"); foto("r-km"); g.click("[data-a=otro]")
        ok("los fondos son opcionales", "Eso es todo" in g.inner_text(".act") and "Opcional" in g.inner_text(".car")); g.click(".act [data-a=termina]"); g.wait_for_selector(".gra"); foto("r-fin"); x = g.inner_text("main"); ok("resumen", "4 series y 20 min corriendo, 2,8 km" in x and "4 × 7, tu peso" in x and "hasta 3 km" in x)
        limpio(); g.click("[data-a=cierra]"); g.click("[data-id=progreso]"); ok("ofrece conectar el reloj", g.get_attribute(".enl", "href").startswith("lifedashboard://pair#v=1&url=https%3A%2F%2Fpc.ejemplo")); foto("r-conecta"); s = d2.todo()["sesiones"][0]; u = lambda q: datetime.fromtimestamp(q / 1000, timezone.utc).isoformat().replace("+00:00", "Z"); d2.salud({"exercise": [{"uuid": "r1", "start_time": u(s["empieza"]), "end_time": u(s["termina"]), "kcal": 231.4, "meters": 2790.0}], "sleep": [{"session_end_time": u(s["empieza"] - 864e5 * k), "duration_seconds": 26400 - 600 * k} for k in range(5)], "resting_heart_rate": [{"bpm": 58, "time": u(s["empieza"])}], "daily_totals": [{"date": datetime.fromtimestamp(s["empieza"] / 1000 - 86400 * k).strftime("%Y-%m-%d"), "steps": 8421 - 900 * k, "active_calories": 412.0 - 30 * k, "distance_meters": 6210.4 - 500 * k} for k in range(5)], "oxygen_saturation": [{"percentage": 97.0, "time": u(s["empieza"])}], "heart_rate": [{"bpm": b + 3 * k, "time": u(s["empieza"] - 864e5 * k + 6e4 * j)} for k in range(5) for j, b in enumerate((58, 141, 78))]})
        pon = lambda **k: g.evaluate("k => { Object.assign(g, k); pinta(); }", k)
        g.evaluate("sincroniza()"); g.wait_for_selector("text=unas 231 kcal, según tu reloj"); foto("r-progreso"); ok("las barras de la semana se ven", g.evaluate("() => { const B = [...document.querySelectorAll('.med .sem div')]; return B.length >= 7 && B.every(b => b.getBoundingClientRect().width > 8); }")); ok("lo demás espera en ver más", "412 kcal" not in g.inner_text("main") and "58 a 141" in g.inner_text("main")); g.click("[data-a=vermas]"); ok("metas y reloj", not g.locator("a.enl").count() and cabe()); x = g.inner_text("main"); ok("sueño, pulso y pasos", all(q in x for q in ("7 h 20 min", "tu promedio 6 h 55 min", "58 por min", "8.421", "412 kcal", "6,2 km", "58 a 141", "el último, 78 a las", "97 %"))); ok("se ve que está conectado", "Reloj conectado hace " in x and "Último ejercicio" in x)
        FOTOS and g.screenshot(path=FOTOS / "ent-r-todo.png", full_page=True)
        def pasos(*tramos):  # (hace cuántos días, cuántos días, pasos)
            pon(cuerpo={"pasos": [[datetime.fromtimestamp(time.time() - 86400 * k).strftime("%Y-%m-%d"), v] for a, n, v in tramos for k in range(a, a + n)]}); return g.inner_text("main")
        ok("compara semanas completas", "Caminas 900 pasos más al día que la semana anterior" in pasos((0, 1, 50), (1, 7, 7900), (8, 7, 7000)) and "1.500 pasos menos" in pasos((1, 4, 5500), (8, 4, 7000)) and "más o menos lo mismo" in pasos((1, 7, 7200), (8, 7, 7000)))
        foto("r-frase"); ok("con pocos días no compara", "Caminas" not in pasos((0, 4, 9000), (8, 7, 7000)))
        g.click("[data-id=plan]"); x = g.inner_text("main"); foto("r-plan"); ok("plan sin programas", all(q in x for q in ("2,8 de 21 km", "6 de 50", "5 km, en", "100 seguidos")) and "undefined" not in x and cabe()); g.click("[data-id=progreso]")
        pon(visto=0, probado=True); x = g.inner_text("main"); ok("una prueba no es estar conectado", "Enlace probado, faltan datos" in x and "conectado" not in x)
        pon(sesiones={}, visto=int(time.time() * 1000), cuerpo={k: v for k, v in d2.todo()["cuerpo"].items() if k in ("pasos", "sueno")}); foto("r-sin-sesiones"); ok("sin sesiones ni pulso", "8.421" in g.inner_text("main") and "undefined" not in g.inner_text("main") and cabe())
        ok(f"errores {errores}", not errores); w2.shutdown()
    if PARTE in (3, 4):
        # programas, descanso y carrera larga
        d3 = Datos(t + "/tres"); PP = json.loads((Path(__file__).parent.parent / "plan-ejemplo.json").read_text())
        PP["programas"] = {"Dominadas": [{"p": 1, "desde": 10, "dias": [[5, 6, 5], [6, 7, 6]]}, {"p": 2, "desde": 15, "dias": [[8, 9, 8]]}], "Fondos": [{"p": 1, "desde": 10, "dias": [[5, 5]]}]}; next(e for e in PP["dias"]["R"] if e["n"] == "Correr")["larga"] = True
        (Path(t) / "tres" / "plan.json").write_text(json.dumps(PP)); w3 = crea_servidor(d3, 0); m3 = w3.server_port; w3.server_close(); w3 = crea_servidor(d3, m3); threading.Thread(target=w3.serve_forever, daemon=True).start()
        g = nav.new_context(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True).new_page(); g.on("pageerror", lambda e: errores.append(str(e))); g.on("dialog", lambda x: x.accept()); g.clock.install(time=datetime(2027, 1, 4, 9, 0))
        dia = lambda n: (g.clock.run_for(1000), g.clock.set_system_time(datetime(2027, 1, 4 + n, 9, 0)), g.reload(), g.wait_for_selector("h1"))
        g.goto(f"http://127.0.0.1:{m3}/"); g.wait_for_selector("h1:has-text('Hoy toca')")
    if PARTE == 3:
        x = g.inner_text("main"); foto("p-hoy"); ok("dice cuánto dura", "unos 30 min" in x); ok("empieza por medir", "Hoy mides tu máximo" in x and x.count("prueba de máximo") == 2)
        g.click("[data-a=empieza][data-id=R]"); g.click("[data-a=maximo]"); ok("pide un número", "Escribe cuántas" in g.inner_text("#aviso") and g.locator("#max").count() == 1); g.fill("#max", "12"); foto("p-prueba"); g.click("[data-a=maximo]")
        g.click("[data-a=corro]"); g.clock.run_for(1200_000); g.click("[data-a=paro]"); g.fill("#km", "3"); g.click("[data-a=otro]"); g.click(".act [data-a=termina]"); g.wait_for_selector(".gra"); x = g.inner_text("main"); foto("p-fin"); ok("con 12 entra al programa 1", "Tu máximo en dominadas: 12" in x and "5-6-5" in x)
        limpio(); ok("la prueba llega a la PC", d3.todo()["sesiones"][0]["ejercicios"][0].get("prueba") is True); g.click("[data-a=cierra]"); x = g.inner_text("main"); foto("p-descansa"); ok("el mismo día, descansa", "Hoy descansa" in x and "descansa, toca el miércoles" in x and "descansa, toca mañana" in x and "Entrenar igual" in x)
        g.click("[data-id=plan]"); x = g.inner_text("main"); foto("p-plan"); ok("sin párrafos a la vista", max(map(len, x.split("\n"))) < 40 and g.locator(".cam details").count() == 0); ok("el plan dice dónde vas", all(q in x for q in ("12 de 50", "15, en", "1 a 2 semanas", "El miércoles: 5-6-5", "Mañana: 20 min suaves")) and cabe())
        ok("escalones", g.locator(".esc >> nth=0").locator("li").all_inner_texts() == ["10", "15", "50"] and g.locator(".esc >> nth=0").locator(".ya").count() == 1)
        r = g.evaluate("() => [llegadas('Dominadas'), tramo(23, 44), tramo(115, 219), tramo(28, 30), unos(18.4), Math.round(ritmo() * 10) / 10]"); print("     ", r)
        ok("tiempos estimados", r[0] == [[15, 6, 10.75]] and r[1:5] == ["de 3 a 6 semanas", "de 4 a 7 meses", "4 semanas", "unos 20 min"] and 6.5 < r[5] < 6.9); g.click("[data-id=hoy]")
        dia(1); ok("al día siguiente solo corre", "Hoy toca correr" in g.inner_text("h1") and "descansa, toca mañana" in g.inner_text(".car"))
        def serie3(menos=0):
            g.click("[data-a=empieza][data-id=R]")
            for k in range(3):
                if k == 1 and menos: g.click("[data-a=menos][data-id=reps]")
                g.click("[data-a=serie]"); g.clock.run_for(200_000)
            g.click(".cab [data-a=termina]"); g.wait_for_selector(".gra"); r = g.inner_text(".car"); limpio(); g.click("[data-a=cierra]"); return r
        dia(2); ok("a los dos días vuelven", "5-6-5" in g.inner_text(".car") and "Hoy toca dominadas y correr" in g.inner_text("h1")); g.click("[data-a=empieza][data-id=R]"); foto("p-serie"); ok("cada serie con su meta", g.inner_text("mark") == "5" and g.locator("[data-a=mas][data-id=kg]").count() == 0); g.click("[data-a=cancela]")
        ok("si falta una repetición, se repite", "5-6-5" in serie3(1)); dia(4); ok("si cumple, pasa de día", "6-7-6" in serie3())
        dia(6); ok("la larga, una por semana", "larga: 3,3 km" in g.inner_text(".car")); ok("al acabar, otra prueba", "prueba de máximo" in serie3())
        dia(8); ok("la larga espera si aún no la corre", "larga: 3,3 km" in g.inner_text(".car") and "prueba de máximo" in g.inner_text(".car"))
        PP["carreras"] = {"suaves": [{"t": "rec", "min": 15}, {"t": "sua", "min": 25}, {"t": "rec", "min": 16}, {"t": "sua", "min": 35}], "fuertes": [{"t": "int", "min": 28}, {"t": "cue", "min": 21}, {"t": "tem", "km": 12}], "ritmos": {"int": "fuerte 5:00"}}; (Path(t) / "tres" / "plan.json").write_text(json.dumps(PP))
        g.evaluate("() => { sincroniza(); sincroniza(); }"); g.wait_for_function("() => g.plan.carreras")
        r = g.evaluate("""() => { const G = g.sesiones, H = 864e5, q = (...L) => { g.sesiones = {}; L.forEach(([d, tc, km = 4], i) => { const t = Date.now() - d * H; g.sesiones[i] = {id: '' + i, dia: 'R', empieza: t, termina: t + 15e5, ejercicios: [{n: 'Correr', series: [], seg: 1500, km, tc}]}; if (tc === 'lar') g.sesiones[i].ejercicios[0].larga = true; }); const x = carrera(); return [x.tc, x.min || x.larga || x.meta5, descansa({tipo: 'corre'})]; };
            const R = [q(), q([1, 'rec']), q([4, 'rec'], [2, 'sua']), q([5, 'rec'], [3, 'sua'], [1, 'rec']), q([5, 'rec'], [4, 'sua'], [3, 'rec'], [1, 'int']), q([9, 'rec'], [8, 'sua'], [7, 'rec'], [1, 'int']), q([9, 'rec'], [8, 'sua'], [7, 'rec'], [2, 'int']), q([9, 'lar'], [5, 'rec'], [4, 'sua'], [3, 'rec'], [0, 'sua']), q([5, 'lar'], [4, 'rec'], [3, 'int'], [2, 'sua'], [1, 'cue']), q([5, 'lar', 8], [4, 'rec'], [3, 'int'], [2, 'cue'], [1, 'sua'])]; g.sesiones = G; return R; }"""); print("     ", r)
        ok("elige la carrera", r == [["rec", 15, 0], ["sua", 25, 0], ["rec", 16, 0], ["int", 28, 0], ["sua", 35, 0], ["sua", 35, 0], ["lar", 4.4, 0], ["lar", 4.4, 1], ["rec", 16, 0], ["tem", 8.8, 0]])
        g.click("[data-id=plan]"); x = g.inner_text("main"); foto("c-plan"); ok("sin mapa, solo las metas", "Tus metas" in x and "undefined" not in x and "NaN" not in x and cabe())
        r = g.evaluate("() => { const G = g.sesiones; g.sesiones = {}; const x = proximas().map(x => x.tc); g.sesiones = G; return x; }"); print("     ", r); ok("tras una fuerte, suave o larga", r[:4] == ["rec", "sua", "rec", "lar"] and not any(a in ("int", "cue", "tem", "lar") and b in ("int", "cue", "tem") for a, b in zip(r, r[1:]))); g.click("[data-id=hoy]")
        g.click("[data-id=hoy]"); n9 = g.evaluate("[0,1,2,3,4,5,6].filter(i => { const d = new Date(lunes(AHORA())); d.setDate(d.getDate() + i); return hechas().some(s => mismo(s.empieza, d)); }).length")
        ok(f"la semana es la ruta a la cima ({n9})", g.locator(".cum .si").count() == n9 and g.locator(".cum text").count() == 7 and g.locator("#nav [aria-current]").inner_text() == "Hoy")
        ok("cada ejercicio tiene su dibujo", g.locator(".ej").count() == g.locator(".ej .dib").count() > 0); g.evaluate("pinta()"); ok("al sincronizar no repite la entrada", "entra" not in g.get_attribute("#v", "class"))
        ok("el cielo sigue la hora", g.evaluate("() => { const a = Date.now, d = new Date(a()), R = [8, 15, 21, 2].map(k => { const t = new Date(d).setHours(k, 0, 0, 0); Date.now = () => t; return cieloDe()[0]; }); Date.now = a; return R[3] === R[2] && new Set(R).size === 3; }"))
        g.click("[data-a=empieza][data-id=R]"); g.click("[data-a=abre]:has-text('Correr')"); g.click("[data-a=tipo][data-id=int]"); x = g.inner_text(".act"); foto("c-correr"); ok("se puede cambiar de tipo", "Intervalos" in x and "8 veces: 1 min fuerte" in x and "Ritmo por km: fuerte 5:00" in x and cabe())
        g.click("[data-a=corro]"); foto("c-corriendo"); ok("con GPS, el mapa va en lugar del paisaje", g.evaluate("!!$('aqui') && !document.querySelector('.esce')") and cabe()); g.evaluate("() => { const e = cual(); window.puntos = e.gps; delete e.gps; pinta(); }"); ok("sin GPS, el paisaje avanza al correr", g.evaluate("getComputedStyle(document.querySelector('.capa2')).animationName") == "anda" and cabe()); g.evaluate("() => { cual().gps = puntos; pinta(); }"); ok("la guía sigue a la vista", "1 min fuerte" in g.inner_text(".act")); g.clock.run_for(1680_000); g.click("[data-a=paro]"); g.click("[data-a=otro]"); g.click(".cab [data-a=termina]"); g.wait_for_selector(".gra"); limpio(); g.click("[data-a=cierra]"); g.click("[data-id=plan]"); foto("c-hecho"); ok("queda guardado el tipo", d3.todo()["sesiones"][-1]["ejercicios"][-1].get("tc") == "int")
        ok(f"errores {errores}", not errores); w3.shutdown()
    if PARTE == 4:
        PP["carreras"] = {"suaves": [{"t": "rec", "min": 15}, {"t": "sua", "min": 25}], "fuertes": [{"t": "int", "min": 28}]}; (Path(t) / "tres" / "plan.json").write_text(json.dumps(PP))
        g.evaluate("""() => { for (let i = 1; i < 7; i++) { const t = Date.now() - 3 * i * 864e5, id = 'inventada-' + i; g.sesiones[id] = {id, dia: 'R', empieza: t, termina: t + 24e5, fecha: iso(t), hora: hm(t), u: t, ejercicios: [{n: 'Dominadas', series: [5, 6, 5].map(reps => ({kg: 0, reps}))}, {n: 'Correr', series: [], seg: 1500, km: 4, tc: 'sua'}]}; g.sucias.push(id); } sincroniza(); }"""); limpio()
        # dónde estás: el GPS se prende solo con el mapa a la vista y con tu permiso, y esa posición no se guarda
        g.click("[data-id=progreso]"); g.evaluate("""() => { window.prendidos = new Set(); const G = Geolocation.prototype, w = G.watchPosition, c = G.clearWatch; G.watchPosition = function (...a) { const i = w.apply(this, a); prendidos.add(i); return i; }; G.clearWatch = function (i) { prendidos.delete(i); return c.call(this, i); }; }""")
        def espera(q, js):
            for _ in range(60):
                if g.evaluate(js): return ok(q, True)
                time.sleep(.05); g.clock.run_for(100)
            print("     ", g.evaluate("[perm, malA, veo, mira, ojo, $('aqui')?.innerText]")); ok(q, False)
        mapa = lambda: g.evaluate("$('aqui').scrollIntoView({block: 'center'})"); on = "() => prendidos.size === 1 && !!document.querySelector('#aqui .yo')"; off = "() => prendidos.size === 0"
        ok("sin botón de traer rutas", "Traer una ruta" not in g.inner_text("main") and g.locator("input[type=file]").count() == 0); mapa(); espera("la primera vez se pide con un toque", "() => prendidos.size === 0 && !!document.querySelector('#aqui [data-a=ubica]')"); ok("el mapa cabe", cabe()); foto("aqui-permiso")
        g.context.grant_permissions(["geolocation"]); g.context.set_geolocation({"latitude": .0023456, "longitude": -30.0034567, "accuracy": 20}); espera("con permiso sale solo, sin tocar nada", on); foto("aqui")
        g.context.set_geolocation({"latitude": .0033456, "longitude": -30.0034567, "accuracy": 20}); espera("sigue tu posición", "() => aqui.p[0] === .00335"); g.evaluate("sincroniza()"); limpio()
        todo9 = g.evaluate("() => JSON.stringify(localStorage)"); ok("mirar no guarda dónde estás", not re.search(r"30\.0034|0\.0033|0\.0023", todo9) and "gps" not in json.dumps(d3.todo()) and "30.0034" not in "".join(f.read_text(errors="ignore") for f in Path(d3.carpeta).rglob("*") if f.is_file()))
        g.evaluate("scrollTo(0, 0)"); espera("fuera de la vista se apaga", off); mapa(); espera("al volver a verlo se prende", on); g.click("[data-id=plan]"); espera("en otra pestaña se apaga", off); g.click("[data-id=progreso]"); mapa(); espera("y vuelve", on)
        g.evaluate("() => { Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true}); document.dispatchEvent(new Event('visibilitychange')); }"); espera("con la app en segundo plano se apaga", off); g.evaluate("() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }"); espera("al volver a la app se prende", on)
        g.evaluate("() => { malA = 3; }"); espera("sin señal lo dice", "() => $('aqui').innerText.includes('última posición')"); foto("aqui-sin-senal"); g.evaluate("() => { malA = 3; aqui = null; }"); espera("sin señal ni posición también", "() => $('aqui').innerText.includes('Sin señal del GPS')"); foto("aqui-buscando")
        g.evaluate("() => { perm = 'denied'; mirando(); }"); espera("sin permiso lo dice y no insiste", "() => $('aqui').innerText.includes('no tiene permiso') && prendidos.size === 0"); foto("aqui-negado"); g.evaluate("permiso()"); g.context.set_geolocation({"latitude": .0023, "longitude": -30, "accuracy": 20}); espera("al darlo, vuelve", on); g.evaluate("() => { aqui = null; }")
        # rutas: archivo, compartir y GPS del celular (lugares inventados, en medio del mar)
        t0 = int(g.evaluate("Date.now()")) - 40 * 86400_000; gpx = lambda q: "<gpx xmlns='http://www.topografix.com/GPX/1/1'><trk><trkseg>" + "".join(f"<trkpt lat='{.001 * i / 1.11195 * .1:.7f}' lon='{-30 + (.0004 if i % 40 > 20 else 0):.7f}'><time>{datetime.fromtimestamp((q + i * 3400) / 1000, timezone.utc).isoformat()}</time></trkpt>" for i in range(301)) + "</trkseg></trk></gpx>"
        r = g.evaluate("t => { const P = leeArchivo(t), R = resume(P), Q = leePuntos(R.ruta); return [P.length, R.km, R.kms, Q.length, metros(Q[0], P[0]) < 2, metros(Q.at(-1), P.at(-1)) < 2]; }", gpx(t0)); print("     ", r); ok("lee un GPX", r[0] == 301 and 3 <= r[1] <= 4.5 and len(r[2]) == int(r[1]) and all(200 < x < 400 for x in r[2]) and r[3] < 180 and r[4] and r[5])
        n0 = g.evaluate("hechas().length"); g.click("[data-id=progreso]"); g.evaluate("t => traeRuta(t)", gpx(t0)); g.wait_for_selector(".rta .tra"); limpio(); foto("ruta"); ok("la ruta crea su carrera", g.evaluate("hechas().length") == n0 + 1 and "por km" in g.inner_text(".rta") and cabe() and any(e.get("ruta") for x in d3.todo()["sesiones"] for e in x.get("ejercicios", [])))
        g.evaluate("t => traeRuta(t)", gpx(t0)); g.wait_for_timeout(100); ok("traerla dos veces no la repite", g.evaluate("hechas().length") == n0 + 1); g.evaluate("traeRuta('hola')"); g.wait_for_selector("#aviso:has-text('No encontr')"); ok("un archivo sin ruta avisa", True)
        r = g.evaluate("""async t => { await navigator.serviceWorker.ready; const f = new FormData(); f.append('ruta', new File([t], 'b.gpx')); if (!navigator.serviceWorker.controller) return 'sin sw'; await fetch('/compartir', {method: 'POST', body: f}); return (await (await caches.open('entreno-llega')).match('/llega')).text().then(x => x.length === t.length); }""", gpx(t0 + 3 * 86400_000)); print("     ", r); g.reload(); g.wait_for_selector(".rta"); ok("compartir desde otra app", r is True and g.evaluate("hechas().length") == n0 + 2); limpio()
        g.click("[data-id=progreso]"); g.click("[data-a=salgo]"); ok("del mapa sales a correr", g.locator("[data-a=corro]").count() == 1 and g.evaluate("g.activa.ejercicios.every(e => e.salta !== corre(e))") and g.get_attribute("[data-id=hoy]", "aria-current") == "page"); ok("el GPS viene activado", g.get_attribute("[data-a=gps]", "aria-pressed") == "true"); g.context.set_geolocation({"latitude": 0, "longitude": -30, "accuracy": 5}); mapa(); espera("antes de correr ya se ve dónde estás", "() => !!document.querySelector('#aqui .yo') && mira !== null && ojo === null"); ok("antes de correr no graba", g.evaluate("!cual().gps") and cabe()); g.evaluate("scrollTo(0, 0)"); foto("aqui-antes"); g.click("[data-a=corro]"); mapa(); espera("al correr el mapa no se va", "() => ojo !== null && !!document.querySelector('#aqui .yo')"); g.context.set_geolocation({"latitude": .0001, "longitude": -30, "accuracy": 5}); espera("al correr se ve desde el primer punto", "() => cual().gps.length === 1 && !!document.querySelector('#aqui .yo')"); ok("un solo GPS a la vez", g.evaluate("mira === null && ojo !== null"))
        for i in range(1, 8):
            time.sleep(.15); g.clock.run_for(20_000); g.context.set_geolocation({"latitude": .0005 * i, "longitude": -30, "accuracy": 5})
        time.sleep(.3); g.clock.run_for(1000); x = g.inner_text("#vivo"); print("     ", x, g.evaluate("cual().gps.length")); ok("graba mientras corres", "km" in x and g.evaluate("cual().gps.length") >= 4); ok("el trazo se ve en vivo", g.locator("#aqui .t1").count() == 1 and cabe()); foto("gps"); ok("terminar queda a mano", g.evaluate("() => { scrollTo(0, 0); const b = document.querySelector('[data-a=paro]').getBoundingClientRect(); return b.bottom <= $('nav').getBoundingClientRect().top; }"))
        g.click("[data-a=bolsillo]"); foto("bolsillo"); B = "() => $('bolsillo').hidden"; ok("modo bolsillo", "km" in g.inner_text("#bolsillo") and g.evaluate("document.elementFromPoint(195, 760).closest('#bolsillo') !== null")); g.mouse.move(195, 500); g.mouse.down(); g.clock.run_for(500); g.mouse.up(); g.clock.run_for(3000); ok("un toque no lo quita", not g.evaluate(B)); g.mouse.down(); g.clock.run_for(1600); g.mouse.up(); ok("mantener el dedo, sí", g.evaluate(B))
        g.reload(); g.wait_for_selector("#cron"); n9 = g.evaluate("cual().gps.length"); g.context.set_geolocation({"latitude": .0045, "longitude": -30, "accuracy": 5}); time.sleep(.3); g.clock.run_for(20_000); g.context.set_geolocation({"latitude": .005, "longitude": -30, "accuracy": 5}); time.sleep(.3); ok("si se cierra, sigue grabando", n9 >= 4 and g.evaluate("cual().gps.length") > n9)
        mapa(); espera("el mapa sigue al que corre", "() => { const P = document.querySelector('#aqui .ini'); return P && +P.getAttribute('cy') > 150 && aqui.p[0] === .005; }"); ok("apunta hacia donde vas", g.evaluate("Math.abs(rumbo) < 1 && document.querySelector('#aqui .cono').style.display === ''"))
        g.evaluate("() => { document.querySelector('#aqui .onda').id = 'misma'; const e = cual(), t = Date.now(); e.gps = []; for (let i = 0; i <= 60; i++) e.gps.push([i < 20 ? 0 : i < 40 ? (i - 20) * .00025 : .005, i < 20 ? -30 + i * .00025 : i < 40 ? -29.995 : -29.995 - (i - 40) * .00025, t - (60 - i) * 10000]); }"); espera("marca cada km", "() => document.querySelectorAll('#aqui .hito').length === 1"); foto("km"); g.click("[data-a=encuadra]")
        espera("ver todo el recorrido", "() => { const B = $('aqui').getBoundingClientRect(), R = document.querySelector('#aqui .t1').getBoundingClientRect(); return R.left > B.left && R.right < B.right && R.top > B.top && R.bottom < B.bottom && R.width > 60 && document.querySelector('#aqui .ini').getBoundingClientRect().bottom <= document.querySelector('.ver9').getBoundingClientRect().top + 2; }"); g.clock.run_for(1500); time.sleep(1); foto("todo"); ok("el movimiento no se reinicia", g.locator("#misma").count() == 1); g.click("[data-a=encuadra]"); espera("y volver a seguirte", "() => +document.querySelector('#aqui .ini').getAttribute('cy') > 264"); g.evaluate("() => { const e = cual(), V = [2.5, 4, 2.5], L = []; let t = 0; V.forEach((v, q) => { for (let k = 0; k < 60; k++) { L.push([(q * 60 + k) * .00009, -30, t]); t += 10.0075 / v; } if (q === 0) t += 60; }); const z = Date.now(); e.gps = L.map(p => [p[0], p[1], Math.round(z - (t - p[2]) * 1000)]); }"); espera("el color sigue tu ritmo en vivo", "() => document.querySelectorAll('#aqui .cal8 path').length > 2 && document.querySelectorAll('#aqui .par9').length === 1 && $('aqui').innerText.includes('por km')"); foto("calor")
        r = g.evaluate("() => { const R = resume(cual().gps), P = leePuntos(R.ruta), K = calor(P, R.tt.map(x => x / 10)), en = f => K.T.find(x => x.j >= f * P.length).u; return [R.tt.length === P.length, R.par, en(.15), en(.5), en(.85), 1000 / K.mejor.v, K.mejor.km, R.tt.at(-1) / 10]; }"); print("     ", r); ok("lento, rápido y parada", r[0] and len(r[1]) == 1 and 50 <= r[1][0][2] <= 65 and r[2] < .2 and r[3] > .8 and r[4] < .2 and 240 <= r[5] <= 262 and abs(r[7] - 630) < 15)
        r = g.evaluate("() => { const P = Array.from({length: 101}, (_, i) => [i * .00018, -30]), K = calor(P, tiempos({kms: [300, 400], km: 2.0}, P)); return [K.T[0].u, K.T.at(-1).u, calor(P, tiempos({kms: [], km: 2}, P))]; }"); ok("las rutas de antes usan sus km", r[0] > .9 and r[1] < .1 and r[2] is None)
        r = g.evaluate("() => { const T = (v, n, para = -1, s = 0) => { let t = 0; return Array.from({length: n}, (_, i) => { const x = i < n / 2 ? i : n - i, p = [x * .0000809, -30, Math.round(t * 1000)]; t += 9 / v + (i === para ? s : 0); return p; }); }; return [pausas(T(1.3, 60)).par.length, pausas(T(2.2, 60)).par.length, pausas(T(3, 60, 30, 45)).par, pausas(T(3, 60, 12, 10)).par.length]; }"); print("     ", r); ok("media vuelta o caminar no es parar", r[0] == 0 and r[1] == 0 and r[3] == 0 and len(r[2]) == 1 and 40 <= r[2][0][2] <= 50 and abs(r[2][0][0] - 30 * .0000809) < 1e-6)
        g.click("[data-a=paro]"); ok("el km queda en la ruta", g.evaluate("cual().kms.length") == 1); ok("al parar queda el trazo", g.evaluate("!!cual().ruta && !cual().gps && ojo === null && cual().km > .1")); g.click("[data-a=otro]"); g.click(".cab [data-a=termina]"); g.wait_for_selector(".rta .tra"); ok("el resumen muestra la ruta", cabe() and g.locator(".rta .hito").count() == 1 and g.locator(".rta .cal8 path").count() > 2 and "Paraste una vez" in g.inner_text(".rta .dic")); limpio(); ok("el ritmo y las paradas quedan en tu PC", any(e.get("par") and len(e.get("tt") or []) > 20 for x in d3.todo()["sesiones"] for e in x.get("ejercicios", []))); g.evaluate("document.querySelector('.rta').scrollIntoView({block: 'center'})"); g.clock.run_for(3000); time.sleep(.5); foto("resumen"); limpio()
        # calles inventadas: una avenida por cada LON y un lago al oeste de la primera
        import math; LON, pedidos = [-29.947, -30.001], []
        def vint(n): return bytes([n]) if n < 128 else bytes([n & 127 | 128]) + vint(n >> 7)
        campo = lambda k, b: vint(k << 3 | 2) + vint(len(b)) + b; zz = lambda n: vint(n * 2 if n >= 0 else -n * 2 - 1); num9 = lambda k, n: vint(k << 3) + vint(n)
        def capa(nombre, clase, tipo, figuras):  # figuras: listas de puntos de 0 a 4096
            F = b""
            for P in figuras:
                G = vint(9) + zz(P[0][0]) + zz(P[0][1]) + vint((len(P) - 1) << 3 | 2) + b"".join(zz(q[0] - o[0]) + zz(q[1] - o[1]) for o, q in zip(P, P[1:])) + (vint(15) if tipo == 3 else b"")
                F += campo(2, campo(2, bytes([0, 0, 1, 1])) + num9(3, tipo) + campo(4, G))
            return campo(3, num9(15, 2) + campo(1, nombre.encode()) + F + campo(3, b"kind") + campo(3, b"name") + campo(4, campo(1, clase.encode())) + campo(4, campo(1, "Avenida Inventada".encode())) + num9(5, 4096))
        def cuadro(z, x, y):
            pedidos.append((z, x, y)); X = [round(((lo / 360 + .5) * 2 ** z - x) * 4096) for lo in LON]; V = [[(q, 0), (q, 4096)] for q in X if -50 < q < 4146]; return capa("streets", "primary", 2, V) + capa("street_labels", "primary", 2, V) + capa("water_polygons", "water", 3, [[(q - 900, 0), (q - 300, 0), (q - 300, 4096), (q - 900, 4096)] for q in X[:1]]) + capa("addresses", "x", 1, [])
        color = lambda s, dx: g.evaluate("([s, dx]) => { const c = document.querySelector(s), e = c.width / 360 / 1.24; return [...c.getContext('2d').getImageData(Math.round(c.width / 2 + dx * e), Math.round(c.height / 2 + 60 * e), 1, 1).data].slice(0, 3).join(); }", [s, dx]); AVE = "140,111,168"
        ok("sin permiso no hay calles", g.locator("canvas.cal9").count() == 0); d3.calles = "x"; d3.calle = cuadro; g.evaluate("sincroniza()"); g.wait_for_selector(".rta canvas.cal9"); limpio(); time.sleep(.6); foto("calles"); print("     ", set(pedidos))
        ok("pide pocos cuadros", 0 < len(set(pedidos)) <= 6 and all(z <= 14 for z, x, y in pedidos) and "OpenStreetMap" in g.inner_text(".rta .osm") and cabe()); ok("el mapa llena su caja", g.evaluate("() => { const L = document.querySelector('.rta .lug').getBoundingClientRect(), C = document.querySelector('.rta canvas').getBoundingClientRect(); return C.left <= L.left && C.right >= L.right && C.top <= L.top && C.bottom >= L.bottom; }"))
        pedidos.clear(); g.locator("[data-a=cierra]").count() and g.click("[data-a=cierra]"); g.click("[data-id=progreso]"); g.context.set_geolocation({"latitude": .0204, "longitude": -29.947, "accuracy": 10}); mapa(); espera("calles donde estás", "() => aqui.p[0] === .0204 && document.querySelector('#aqui canvas')?.dataset.mal === '0' && [...CUA.values()].every(q => q.T)"); g.clock.run_for(2000); time.sleep(.5); foto("aqui-calles")
        c0 = color("#aqui canvas", 0); ok(f"tu punto cae en su calle ({c0})", c0 == AVE and color("#aqui canvas", 14) != AVE and color("#aqui canvas", -14) != AVE); print("     ", pedidos); ok("pide solo lo que se ve", 0 < len({q for q in pedidos if q[0] == 14}) <= 4 and len(set(pedidos)) == len(pedidos) and cabe())
        r = g.evaluate("() => { const V = document.createElement('div'); V.innerHTML = trazo({ruta: escribe([[0.001, -30.001], [0.004, -29.997]])}); const [k, ox] = V.querySelector('canvas').dataset.v.split(',').map(Number); return Math.abs((-30.001 / 360 + .5) * k + ox - V.querySelector('.ini').getAttribute('cx')); }"); ok(f"el trazo cae en su calle ({r:.2f} px)", r < .2)
        d3.calle = lambda z, x, y: None; g.context.set_geolocation({"latitude": .2, "longitude": -29.6, "accuracy": 10}); espera("sin conexión lo dice y sigue el punto", "() => $('aqui').innerText.includes('faltan calles') && !!document.querySelector('#aqui .yo')"); foto("aqui-sin-calles"); d3.calle = cuadro; g.clock.run_for(25_000); espera("las calles vuelven solas", "() => aqui.p[0] === .2 && !$('aqui').innerText.includes('faltan calles')")
        d3.calle = lambda z, x, y: b"\x1a\xff"; g.context.set_geolocation({"latitude": .4, "longitude": -29.3, "accuracy": 10}); espera("un cuadro roto no rompe nada", "() => aqui.p[0] === .4 && $('aqui').innerText.includes('faltan calles')")
        ok(f"errores {errores}", not errores); w3.shutdown()
    nav.close()
print(f"{mal} mal"); sys.exit(mal > 0)
