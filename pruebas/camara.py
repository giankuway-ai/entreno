"""Contar dominadas con la cámara: uv run --with playwright python pruebas/camara.py [carpeta de fotos] [--video=archivo.mjpeg | --senas=archivo.mjpeg]
Sin video usa las posturas de posturas.json; con video, el modelo de verdad (3 completas y 1 a medias, o una T y después amor y paz)."""
import json
import sys
import tempfile
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent.parent))
from servidor import Datos, crea_servidor  # noqa: E402

VIDEO = next((a[8:] for a in sys.argv if a.startswith("--video=")), "")
SENAS = next((a[8:] for a in sys.argv if a.startswith("--senas=")), "")
FOTOS = next((Path(a) for a in sys.argv[1:] if not a.startswith("--")), None)
AQUI = Path(__file__).parent
mal = 0
FALSO = """J => { const L = J.cerca.map(f => Array.from({length: 33}, (_, i) => { const q = f.p[J.puntos.indexOf(i)] || [0, 0]; return {x: q[0], y: q[1]}; }));
  const r = (a, z) => [...L.slice(a, z), ...L.slice(a, z).reverse()], una = r(49, 74), mano = L[49].map((q, j) => j === 16 || j === 14 ? {x: q.x, y: L[49][12].y + (j === 16 ? .3 : .15)} : q);
  const f = J.fotos.Parallel_Bar_Dip.map(z => Array.from({length: 33}, (_, i) => { const q = z.p[J.puntos.indexOf(i)] || [0, 0, 0]; return {x: q[0], y: q[1], visibility: q[2]}; })), D = ['x', 'y'].map(k => f[1][16][k] - f[0][16][k]);
  const fondo = u => f[1].map((q, j) => ({x: q.x + (f[0][j].x + D[0] - q.x) * u, y: q.y + (f[0][j].y + D[1] - q.y) * u, visibility: q.visibility + (f[0][j].visibility - q.visibility) * u})), baja = [...Array.from({length: 13}, (_, i) => fondo(i / 12)), ...Array.from({length: 15}, (_, i) => fondo(1 - i / 14)), fondo(0), fondo(0)];
  window.guion = n => { window.MANO = []; window.G = n === 'fondos' ? [...Array(12).fill(fondo(0)), ...baja, ...baja] : n === 'de pie' ? Array(900).fill(fondo(0)) : n === 'mano' ? Array(45).fill(mano) : n === 'nadie' ? [] : [...Array(12).fill(L[49]), ...Array(n).fill(una).flat(), ...r(49, 63), ...Array(8).fill(L[49])]; window.G0 = performance.now(); }; guion('nadie');
  postura = {detectForVideo: (v, t) => { const p = G[Math.floor((t - G0) / 1000 * 15)]; return {landmarks: p ? [p] : []}; }}; gestos = {recognize: () => ({landmarks: (G === null ? [] : window.MANO || []).map(L => L.map(q => ({x: q[0], y: q[1]})))})};
  const junta = L[49].map((q, j) => { const h = L[49][11], k = L[49][12], cad = L[49][23]; return j === 15 || j === 16 ? {x: (h.x + k.x) / 2, y: h.y + (cad.y - h.y) * .4} : j === 19 || j === 20 ? {x: (h.x + k.x) / 2, y: h.y + (cad.y - h.y) * .3} : q; });
  window.sena = k => { MANO = k === 'paz' ? J.manos.paz.peace_inverted.slice(1, 2) : J.manos.dos.timeout[1]; window.G = Array(120).fill(k === 'paz' ? mano : junta); window.G0 = performance.now(); };
  window.voz = []; speechSynthesis.speak = v => voz.push(v.text); }"""


def ok(q, si):
    global mal
    mal += not si
    print(("bien  " if si else "FALLA ") + q, flush=True)


with tempfile.TemporaryDirectory() as t, sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] + ([f"--use-file-for-fake-video-capture={VIDEO or SENAS}"] if VIDEO or SENAS else []))
    d, errores, afuera = Datos(t), [], []
    P = json.loads((AQUI.parent / "plan-ejemplo.json").read_text())
    P["turno"] = ["R"]; P.pop("programas", None); P["dias"]["R"][0] |= {"series": 2, "descanso": 6}
    (Path(t) / "plan.json").write_text(json.dumps(P))
    w = crea_servidor(d, 0); n = w.server_port; w.server_close()
    w = crea_servidor(d, n); threading.Thread(target=w.serve_forever, daemon=True).start()

    def abre(permiso=True):
        cx = nav.new_context(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True)
        g = cx.new_page()
        g.on("pageerror", lambda e: errores.append(str(e))); g.on("dialog", lambda x: x.accept())
        g.on("request", lambda r: r.url.startswith((f"http://127.0.0.1:{n}/", "data:", "blob:")) or afuera.append(r.url))
        g.goto(f"http://127.0.0.1:{n}/"); g.click("[data-a=empieza][data-id^=R] >> nth=0"); g.wait_for_selector(".act")
        return g

    def espera(g, que, s=30):
        fin = time.time() + s
        while time.time() < fin:
            if g.evaluate(que):
                return True
            time.sleep(.1)
        print("   quedó en:", g.inner_text("#cam")[:200].replace("\n", " / ") if g.locator("#cam").is_visible() else "cámara cerrada")
        return False

    foto = lambda g, k: FOTOS and g.screenshot(path=FOTOS / f"cam-{k}.png")
    g = abre(); foto(g, "boton")
    ok("las dominadas llevan el botón", g.locator("[data-a=camara]").count() == 1)
    SERIES = "() => g.activa.ejercicios.find(e => e.n === 'Dominadas').series"
    if SENAS:
        g.evaluate("() => { g.sinGpu = true; window.voz = []; speechSynthesis.speak = v => voz.push(v.text); }"); g.click("[data-a=camara]"); espera(g, "() => cam && cam.desde > 0", 40)
        g.evaluate("() => { const e = g.activa.ejercicios[cam.i]; e.descanso = 600; A.serie(cam.i); cam.ult = e.series.at(-1); cam.pausa = true; window.p0 = g.activa.pausa; }"); ok("carga los dos modelos", espera(g, "() => !!gestos", 40))
        ok("la T suma un minuto", espera(g, "() => g.activa && g.activa.pausa === p0 + 60000", 40)); foto(g, "sena-t"); ok("una sola vez", g.evaluate("() => voz.filter(x => x === 'Un minuto más').length") == 1)
        ok("amor y paz termina", espera(g, "() => !cam", 40)); print("   ", g.evaluate("() => voz"), end=" "); print(); foto(g, "sena-paz")
    elif VIDEO:
        g.evaluate("() => { g.sinGpu = true; }"); t0 = time.time(); g.click("[data-a=camara]"); ok("carga el modelo de verdad", espera(g, "() => cam && cam.desde > 0", 40)); print(f"   en {time.time() - t0:.1f} s")
        ok("empieza a contar", espera(g, "() => cam && cam.k.reps >= 1", 45)); foto(g, "video"); print("   procesador normal:", g.evaluate("() => !!g.sinGpu"))
        ok("anota la serie al soltarse", espera(g, "() => g.activa.ejercicios.find(e => e.n === 'Dominadas').series.length > 0", 30))
        print("   serie:", g.evaluate(SERIES), "cuadros por segundo:", g.evaluate("() => Math.round(cam.cuadros.length / 3)"))
        foto(g, "video-descanso"); S = g.evaluate(SERIES); ok("cuenta 3 completas y 1 a medias", bool(S) and S[0]["reps"] == 3 and S[0].get("med") == 1)
        print("   segunda serie:", espera(g, "() => g.activa.ejercicios.find(e => e.n === 'Dominadas').series.length > 1", 35), g.evaluate(SERIES))
    else:
        J = json.loads((AQUI / "posturas.json").read_text()) | {"manos": json.loads((AQUI / "manos.json").read_text())}; g.evaluate(FALSO, J)
        g.click("[data-a=camara]"); ok("espera a la persona", espera(g, "() => $('camT').textContent === 'Ponte donde te vea la cámara'")); foto(g, "nadie")
        ok("la pantalla cabe", g.evaluate("() => $('cam').scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth"))
        g.evaluate("() => guion(3)"); ok("cuenta mientras subes", espera(g, "() => cam.k.reps === 2")); foto(g, "contando")
        ok("al soltarte anota la serie y descansas", espera(g, "() => $('camT').textContent.startsWith('Descansa')", 20)); foto(g, "descanso")
        S = g.evaluate(SERIES); ok(f"3 bien y 1 aparte, con sus tiempos ({S})", len(S) == 1 and S[0]["reps"] == 3 and S[0]["med"] == 1 and len(S[0]["ms"]) == 3 and all(3 <= x <= 12 for x in S[0]["ms"]))
        V = "|".join(g.evaluate("() => voz")); ok(f"dice cada número y qué faltó ({V})", "1|2|3|Sube más|3. Descansa. Te queda una serie. Tiempo fuera suma un minuto. Amor y paz, terminamos." in V)
        g.click("[data-a=corrige][data-id='1']"); ok("se corrige con un toque", g.evaluate(SERIES)[0]["reps"] == 4 and g.inner_text("#camN") == "4"); g.click("[data-a=corrige][data-id='-1']")
        g.evaluate("() => guion(2)"); ok("si te cuelgas antes, se acaba el descanso", espera(g, "() => cam.k.reps === 1 && g.activa.pausa === 0"))
        ok("la segunda serie cierra las dominadas", espera(g, "() => $('camT').textContent === 'Terminaste'", 20)); foto(g, "fin")
        ok("se cierra sola y apaga la cámara", espera(g, "() => !cam && $('cam').hidden && !$('camV').srcObject", 14))
        ok("quedan las dos series", [x["reps"] for x in g.evaluate(SERIES)] == [3, 2]); foto(g, "despues")
        g.evaluate("() => { g.activa.ejercicios.filter(corre).forEach(e => e.salta = true); A.termina(); }"); g.wait_for_selector(".gra")
        for _ in range(60):
            if d.todo()["sesiones"]:
                break
            time.sleep(.1)
        E = d.todo()["sesiones"][0]["ejercicios"][0]["series"]; ok("la PC guarda los tiempos", E[0]["med"] == 1 and len(E[0]["ms"]) == 3)
        g = abre(); g.evaluate(FALSO, J); g.evaluate("() => { const e = g.activa.ejercicios.find(e => e.n === 'Dominadas'); e.salta = false; e.prueba = true; e.meta = 1; abierto = g.activa.ejercicios.indexOf(e); pinta(1); }")
        g.click("[data-a=camara]"); espera(g, "() => cam && cam.desde > 0"); g.evaluate("() => guion(2)"); espera(g, "() => cam.k.reps === 2"); g.click("[data-a=nocam]")
        ok("en la prueba de máximo, salir a mitad guarda lo contado", [x["reps"] for x in g.evaluate(SERIES)] == [2])
        g = abre(); g.evaluate(FALSO, J); g.evaluate("() => { const e = g.activa.ejercicios.find(e => e.n === 'Dominadas'); e.salta = false; e.meta = 3; abierto = g.activa.ejercicios.indexOf(e); pinta(1); }")
        g.click("[data-a=camara]"); espera(g, "() => cam && cam.desde > 0"); g.evaluate("() => guion(1)"); espera(g, "() => $('camT').textContent.startsWith('Descansa')", 20)
        g.evaluate("() => { window.p0 = g.activa.pausa; sena('tiempo'); }"); ok("tiempo fuera suma un minuto", espera(g, "() => g.activa.pausa === p0 + 60000", 6)); foto(g, "tiempo"); time.sleep(2.5); ok("y sostenerla no suma más", g.evaluate("() => g.activa.pausa === p0 + 60000"))
        g.evaluate("() => guion('nadie')"); time.sleep(.3); g.evaluate("() => guion('mano')"); time.sleep(2.5); ok("una mano arriba sin la seña no hace nada", g.evaluate("() => !!cam"))
        g.evaluate("() => sena('paz')"); ok("amor y paz termina las dominadas", espera(g, "() => !cam", 6)); foto(g, "paz")
        V = g.evaluate("() => voz.at(-1)"); ok(f"y dice qué sigue ({V})", V == "Listo. Sigue correr." and g.evaluate("() => g.activa.ejercicios.find(e => e.n === 'Dominadas').series.length") == 1 and "Correr" in g.inner_text("#v") or V.startswith("Listo. Sigue"))
        g.evaluate("() => { g.activa.ejercicios.forEach(e => { if (corre(e)) e.salta = true; }); const e = g.activa.ejercicios.find(e => e.n === 'Dominadas'); e.salta = false; abierto = g.activa.ejercicios.indexOf(e); guion('nadie'); pinta(1); }"); g.click("[data-a=camara]"); espera(g, "() => cam && cam.desde > 0"); g.evaluate("() => sena('paz')"); ok("si no queda nada más, termina la sesión", espera(g, "() => !g.activa && !!document.querySelector('.gra')", 6)); foto(g, "terminamos")
        g = abre(); g.evaluate(FALSO, J)
        g.evaluate("() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }"); g.click("[data-a=camara]"); ok("sin permiso, lo dice", espera(g, "() => $('camT').textContent === 'Falta el permiso de la cámara'")); foto(g, "permiso"); g.click("[data-a=nocam]")
        g = abre(); g.evaluate(FALSO, J); g.evaluate("() => { const e = g.activa.ejercicios.find(e => e.n === 'Fondos'); e.salta = false; e.meta = 2; e.descanso = 14; abierto = g.activa.ejercicios.indexOf(e); pinta(1); guion('de pie'); }")
        ok("los fondos también llevan el botón", g.locator("[data-a=camara]").count() == 1); g.click("[data-a=camara]"); espera(g, "() => cam && cam.k.en === 'cuelga'"); ok("de pie no empieza una serie", g.inner_text("#camT") == "Empieza cuando quieras")
        ok("como no ves la pantalla, avisa con la voz que te ve", espera(g, "() => voz.includes('Te veo. Empieza cuando quieras')", 5))
        g.evaluate("() => guion('fondos')"); ok("cuenta fondos de costado", espera(g, "() => cam.k.reps === 1")); foto(g, "fondos"); ok("y anota la serie", espera(g, "() => g.activa.ejercicios.find(e => e.n === 'Fondos').series[0]?.reps === 2", 10))
        g.evaluate("() => guion('de pie')"); time.sleep(1.5); ok("descansar de pie no corta el descanso", g.inner_text("#camT").startswith("Descansa")); ok("avisa cuando quedan diez segundos", espera(g, "() => voz.includes('Diez segundos')", 8)); foto(g, "fondos-descanso")
        g = abre(); g.evaluate(FALSO, J); g.evaluate("""() => { const veloz = postura; window.pedido = ''; modelo = async () => { pedido = g.sinGpu ? 'normal' : 'grafico'; return veloz; };
          postura = {detectForVideo: () => { const z = performance.now() + 400; while (performance.now() < z); return {landmarks: []}; }, close() { window.cerrado = true; }}; }""")
        g.click("[data-a=camara]"); ok("si va lento, cambia de procesador y sigue", espera(g, "() => window.cerrado && pedido === 'normal'", 15)); g.evaluate("() => guion(1)"); ok("y cuenta", espera(g, "() => cam.k.reps === 1"))
    ok(f"nada sale de la app {afuera[:2]}", not afuera); ok(f"sin errores {errores[:3]}", not errores)
    w.shutdown(); nav.close()
print("fallos:", mal); sys.exit(bool(mal))
