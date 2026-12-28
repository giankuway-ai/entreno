"""python3 -m unittest discover -s pruebas"""
import hmac
import json
import sys
import tempfile
import time
import threading
import unittest
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
from servidor import Datos, Mal, crea_servidor, revisa  # noqa: E402

T = 1_800_000_000_000
S = {"id": "sesion-01", "u": 5, "dia": "A", "empieza": T, "termina": T + 42 * 60000, "fecha": "2027-01-15", "hora": "09:05", "ejercicios": [{"n": "Remo", "series": [{"kg": 40, "reps": 10}]}]}


class Prueba(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)

    def test_no_duplica_y_gana_lo_ultimo(self):
        d = Datos(self.t.name)
        d.guarda(S); d.guarda(S); d.guarda(S | {"u": 9, "termina": T + 60000}); d.guarda(S)
        L = d.todo()["sesiones"]
        self.assertEqual((len(L), L[0]["termina"]), (1, T + 60000))

    def test_rechaza_lo_raro(self):
        for m in ({"id": "x"}, {"dia": "Z"}, {"termina": T - 1}, {"termina": T + 9 * 3600_000}, {"fecha": "ayer"}, {"hora": "25:00"}):
            with self.assertRaises((Mal, ValueError)):
                revisa(S | m)

    def test_avisa_a_gtd_y_reintenta(self):
        llego = []

        class G(BaseHTTPRequestHandler):
            def do_POST(self):
                llego.append(json.loads(self.rfile.read(int(self.headers["Content-Length"])))["ops"][0])
                self.send_response(200); self.send_header("Content-Length", "0"); self.end_headers()

            def log_message(self, *a):
                pass
        g = HTTPServer(("127.0.0.1", 0), G)
        d = Datos(self.t.name, "http://127.0.0.1:9")
        d.guarda(S)
        with self.assertRaises(OSError):
            d.avisa()  # gtd apagado: no se pierde
        threading.Thread(target=g.serve_forever, daemon=True).start()
        self.addCleanup(g.server_close); self.addCleanup(g.shutdown)
        d.gtd = f"http://127.0.0.1:{g.server_port}"
        self.assertEqual((d.avisa(), d.avisa()), (1, 0))
        self.assertEqual(llego[0], {"op": "repetido_sesion", "fuente": "entreno", "sesion": "sesion-01", "fecha": "2027-01-15", "hora": "09:05", "minutos": 42})
        d.guarda({"id": "sesion-01", "u": 10, "borrada": True}); d.avisa()
        self.assertTrue(llego[1]["quita"])

    def test_lo_del_reloj(self):
        d, iso = Datos(self.t.name), lambda m: datetime.fromtimestamp(T / 1000 + m * 60, timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.123456789Z")
        d.guarda(S)
        e = lambda i, a, z, **k: {"uuid": i, "start_time": iso(a), "end_time": iso(z), "type": "56", **k}
        d.salud({"exercise": [e("a", 20, 41, kcal=180.4, meters=2810.0), e("a", 20, 41, kcal=180.4, meters=2810.0), e("b", 0, 18, kcal=60.0), e("c", 300, 330, kcal=99.0), e("d", 41, 100, kcal=500.0)], "heart_rate": [{"bpm": 60}]})
        self.assertEqual(d.todo()["sesiones"][0]["reloj"], {"kcal": 240, "metros": 2810})  # suma lo que coincide, sin repetir
        d.salud({"deleted_records": [{"type": "exercise", "uuid": "b"}]})
        self.assertEqual(d.todo()["sesiones"][0]["reloj"]["kcal"], 180)
        v = d.todo()["reloj_visto"]; d.salud({"test": True})
        self.assertTrue(v > 0 and d.todo()["reloj_visto"] == v)  # una prueba posterior no cambia cuándo llegaron datos
        self.assertTrue(d.firmado(b"x", "sha256=" + hmac.new(d.secreto.encode(), b"x", "sha256").hexdigest()))
        self.assertFalse(d.firmado(b"x", "") or d.firmado(b"x", "ñ"))
        self.assertEqual(Datos(self.t.name).secreto, d.secreto)
        self.assertIn("url=https%3A%2F%2Fpc.ejemplo%3A8443%2Fapi%2Fsalud&secret=", d.enlace("pc.ejemplo:8443"))

    def test_una_prueba_no_es_un_dato(self):
        d = Datos(self.t.name); ve = lambda: (d.todo()["reloj_probado"], d.todo()["reloj_visto"] > 0)
        self.assertEqual(ve(), (False, False))
        for x in ({"test": True}, {"test": True, "steps": [{}]}, {"steps": []}):
            d.salud(x); self.assertEqual(ve(), (True, False))
        d.salud({"steps": [{}]}); self.assertEqual(ve(), (True, True))
        for a, z in (({"cuando": 7, "prueba": True, "tipos": {}}, 0), ({"cuando": 7, "prueba": False, "tipos": {"steps": 4}}, 7)):  # avisos guardados por la versión anterior
            (d.carpeta / "aviso.json").write_text(json.dumps(a)); self.assertEqual(d.visto(), z)

    def test_la_ruta_se_guarda_y_no_va_a_gtd(self):
        from servidor import revisa
        s = {"id": "ruta-0001", "u": 1, "dia": "R", "empieza": 0, "termina": 1_500_000, "fecha": "2026-12-29", "hora": "07:10", "ejercicios": [{"n": "Correr", "series": [], "seg": 1500, "km": 4, "tc": "spr", "r": 6, "m": 100, "ruta": "_p~iF~ps|U_ulLnnqC", "kms": [360, 9e9], "tt": [0, 155, 9e9], "par": [[1.123456, 2, 45.6]]}]}
        e = revisa(s)["ejercicios"][0]; self.assertEqual((e["tc"], e["r"], e["m"], e["ruta"], e["kms"]), ("spr", 6, 100, "_p~iF~ps|U_ulLnnqC", [360, 7200])); self.assertEqual((e["tt"], e["par"]), ([0, 155, 216000], [[1.12346, 2.0, 45]]))
        s["ejercicios"][0]["ruta"] = "<script>"; self.assertNotIn("ruta", revisa(s)["ejercicios"][0]); s["ejercicios"][0]["ruta"] = "_p~iF~ps|U_ulLnnqC"
        with tempfile.TemporaryDirectory() as t:
            d = Datos(t, "http://gtd"); L = []; d._opera = L.append; d.guarda(s); d.avisa(); self.assertNotIn("_p~iF", json.dumps(L)); self.assertEqual(len(L), 1)

    def test_el_lugar_se_guarda_y_no_va_a_gtd(self):
        from servidor import Mal, revisa
        s = {"id": "lugar-001", "u": 1, "dia": "R", "empieza": 0, "termina": 900_000, "fecha": "2026-12-29", "hora": "20:10", "donde": {"p": [1.1234567, -30], "n": "  Barras  Inventadas " + "x" * 40, "otro": 1}, "ejercicios": [{"n": "Dominadas", "series": [{"kg": 0, "reps": 5}]}]}
        d = revisa(s)["donde"]; self.assertEqual((d["p"], d["n"][:18], len(d["n"]), set(d)), ([1.12346, -30.0], "Barras Inventadas ", 30, {"p", "n"}))
        self.assertNotIn("donde", revisa(s | {"donde": {}})); self.assertEqual(revisa(s | {"donde": {"n": "Gym"}})["donde"], {"n": "Gym"})
        for p in ([99, 0], [float("nan"), 0]):
            with self.assertRaises(Mal):
                revisa(s | {"donde": {"p": p}})
        with tempfile.TemporaryDirectory() as t:
            x = Datos(t, "http://gtd"); L = []; x._opera = L.append; x.guarda(s); x.avisa(); self.assertEqual(len(L), 1); self.assertNotIn("Inventadas", json.dumps(L)); self.assertNotIn("1.123", json.dumps(L)); self.assertIn("donde", x.todo()["sesiones"][0])

    def test_obsidian_nota_y_copias(self):
        import sqlite3
        from datetime import date, timedelta
        with tempfile.TemporaryDirectory() as t, tempfile.TemporaryDirectory() as b:
            x = Datos(t, notas=b + "/Entreno"); s = {"id": "nota-0001", "u": 1, "dia": "R", "empieza": 0, "termina": 1_800_000, "fecha": "2026-12-29", "hora": "20:10", "donde": {"p": [1.12345, -30], "n": "Losa | [[x]]"}, "ejercicios": [{"n": "Dominadas", "series": [{"kg": 0, "reps": 9}, {"kg": 5, "reps": 7}]}, {"n": "Correr", "series": [], "seg": 1500, "km": 4.2, "ruta": "_p~iF~ps|U_ulLnnqC"}]}
            x.salud({"timestamp": "2026-12-29T20:00:00-05:00", "daily_totals": [{"date": "2026-12-29", "steps": 7654}]}); self.assertEqual(x.cuerpo()["pasos"], [("2026-12-29", 7654)]); self.assertIn("Todavía no hay", x.nota().read_text()); x.guarda(s); (Path(t) / "plan.json").write_text('{"metas": {"Dominadas": 30, "Correr": 15}}'); self.assertTrue(x.respalda()); n = (Path(b) / "Entreno/Entreno.md").read_text()
            for q in ("Dominadas 9-5×7<br>Correr 4,2 km", "| Dominadas | 9 | 30 |", "| Correr | 4,2 | 15 km |", "Losa \\| \\[\\[x\\]\\]", "### 2026-12"):
                self.assertIn(q, n)
            self.assertNotIn("1.123", n); self.assertNotIn("_p~iF", n); f = Path(b) / f"Entreno/copias/entreno-{date.today()}.db"
            with sqlite3.connect(f) as c:
                self.assertEqual(c.execute("SELECT count(*) FROM sesion").fetchone()[0], 1); self.assertEqual(c.execute("SELECT count(*) FROM medida").fetchone()[0], 0)
            self.assertEqual(len(x.cuerpo()["pasos"]), 1); self.assertFalse(x.respalda()); m = (Path(b) / "Entreno/Entreno.md").stat().st_mtime_ns; x.nota(); self.assertEqual(m, (Path(b) / "Entreno/Entreno.md").stat().st_mtime_ns)
            for i in range(60):
                x.copia(date(2027, 1, 1) + timedelta(days=i))
            L = [q.name for q in f.parent.glob("entreno-2027*.db")]; self.assertEqual(len(L), 15); self.assertIn("entreno-2027-01-31.db", L); self.assertFalse([q for q in f.parent.iterdir() if "secreto" in q.name or q.suffix == ".tmp"])
            y = Datos(t, notas=b + "/no-existe/Entreno"); self.assertFalse(y.respalda()); self.assertFalse((Path(b) / "no-existe").exists())

    def test_calles_se_piden_una_vez(self):
        png = b"\x1a" + b"0" * 9
        with tempfile.TemporaryDirectory() as t:
            self.assertIsNone(Datos(t).calle(14, 1, 1))  # apagado, no pide nada
            d = Datos(t, "", "https://mapa/{z}/{x}/{y}.mvt"); L = []; r = [(200, "e1", 60, png)]
            def pide(u, c):
                L.append((u, c))
                if isinstance(r[0], Exception):
                    raise r[0]
                return r[0]
            d._pide = pide
            self.assertEqual((d.calle(14, 1, 2), d.calle(14, 1, 2), L), (png, png, [("https://mapa/14/1/2.mvt", {})]))
            self.assertIsNone(d.calle(15, 1, 1)); self.assertIsNone(d.calle(3, 8, 0)); self.assertEqual(len(L), 1)
            v = Path(t) / "calles/14-1-2.json"; a = json.loads(v.read_text()); self.assertGreater(a["vence"], time.time() + 6 * 86400)
            v.write_text(json.dumps(a | {"vence": 0})); r[0] = OSError(); self.assertEqual(d.calle(14, 1, 2), png); self.assertIsNone(d.calle(14, 1, 3))
            r[0] = (304, "", 0, b""); self.assertEqual(d.calle(14, 1, 2), png); self.assertEqual(L[-1][1], {"If-None-Match": "e1"}); n = len(L); d.calle(14, 1, 2); self.assertEqual(len(L), n)
            r[0] = (200, "", 0, b"<html>"); self.assertIsNone(d.calle(14, 1, 4))

    def test_lo_que_toca_llega_a_gtd(self):
        with tempfile.TemporaryDirectory() as t:
            d = Datos(t, "http://gtd"); L, falla = [], [True]
            def opera(op):
                if falla[0]:
                    raise OSError("apagado")
                L.append(op)
            d._opera = opera; x = {"n": "Correr", "t": "suave, 25 min", "h": "07:10", "m": 25, "c": "Suave.", "otro": 1}
            d.agenda({"dias": {"2026-12-29": [x, x | {"h": "<b>"}]}})
            with self.assertRaises(OSError):
                d.avisa()
            falla[0] = False; d.avisa(); d.avisa(); d.agenda({"dias": {"2026-12-29": [x, x | {"h": "<b>"}]}}); d.avisa()
            self.assertEqual(len(L), 1)  # se reintenta, y lo mismo no se repite
            self.assertEqual([y["h"] for y in L[0]["plan"]["2026-12-29"]], ["07:10", ""]); self.assertNotIn("otro", L[0]["plan"]["2026-12-29"][0])
            for malo in ({"dias": {"ayer": []}}, {"dias": {"2026-12-29": [{"n": "x"}]}}, {}):
                with self.assertRaises((ValueError, KeyError)):
                    d.agenda(malo)

    def test_los_totales_se_corrigen(self):
        with tempfile.TemporaryDirectory() as t:
            d = Datos(t); envia = lambda kcal, hora=None: d.salud({"daily_totals": [{"date": "2026-10-04", "active_calories": kcal}]} | ({"timestamp": hora} if hora else {})) or d.todo()["cuerpo"]["kcal"][0][1]
            self.assertEqual(envia(205), 205)
            self.assertEqual(envia(159, "2026-10-04T20:00:00.123456789Z"), 159)  # el nuevo corrige, aunque sea menor
            self.assertEqual(envia(140, "2026-10-04T15:00:00Z"), 159)  # uno viejo que llega tarde no pisa
            self.assertEqual(envia(170, "2026-10-04T21:00:00Z"), 170)
            self.assertEqual(envia(100, "nada"), 170)

    def test_medidas_del_dia(self):
        d = Datos(self.t.name)
        d.salud({"sleep": [{"session_end_time": "2026-10-04T17:00:00Z", "duration_seconds": 26400, "stages": []}, {"session_end_time": "2026-10-04T18:00:00Z", "duration_seconds": 1200, "stages": []}],
                 "resting_heart_rate": [{"bpm": 58, "time": "2026-10-04T17:00:00Z"}, {"bpm": 61, "time": "2026-10-04T16:00:00Z"}],
                 "daily_totals": [{"date": "2026-10-04", "steps": 8421}, {"date": "2026-10-03", "active_calories": 5.0}], "weight": [{"kilograms": 70}]})
        d.salud({"daily_totals": [{"date": "2026-10-04", "steps": 100}]})  # un aviso viejo que llega tarde no pisa al nuevo
        d.salud({"test": True, "daily_totals": [{"date": "2026-10-05", "steps": 9}]})
        self.assertEqual({k: [tuple(x) for x in v] for k, v in d.todo()["cuerpo"].items() if k != "ritmo_ultimo"}, {"sueno": [("2026-10-04", 440)], "pulso": [("2026-10-04", 58)], "pasos": [("2026-10-04", 8421)], "kcal": [("2026-10-03", 5)], "metros": [], "oxigeno": [], "ritmo": []})

    def test_ritmo_calorias_distancia_y_oxigeno(self):
        d = Datos(self.t.name)
        x = {"heart_rate": [{"bpm": 61, "time": "2026-10-04T17:00:05Z"}, {"bpm": 75, "time": "2026-10-04T17:00:40Z"}, {"bpm": 0, "time": "2026-10-04T17:05:00Z"},
                            {"bucket_start": "2026-10-04T17:15:00Z", "bucket_end": "2026-10-04T17:30:00Z", "sample_count": 9, "avg": 120.4, "min": 88.0, "max": 151.0}],
             "oxygen_saturation": [{"percentage": 97.0, "time": "2026-10-04T17:00:00Z"}, {"percentage": 95.0, "time": "2026-10-04T16:00:00Z"}],
             "daily_totals": [{"date": "2026-10-04", "active_calories": 412.4, "distance_meters": 6210.4}]}
        d.salud(x | {"test": True}); self.assertFalse(any(d.todo()["cuerpo"].values()))
        for _ in range(2):  # el mismo aviso dos veces da lo mismo
            d.salud(x); c = d.todo()["cuerpo"]
            self.assertEqual((c["ritmo"], c["ritmo_ultimo"][1]), ([("2026-10-04", 61, 151)], 120))
            self.assertEqual([c[k] for k in ("kcal", "metros", "oxigeno")], [[("2026-10-04", 412)], [("2026-10-04", 6210)], [("2026-10-04", 97)]])

    def test_correr(self):
        s = revisa(S | {"dia": "R", "ejercicios": [{"n": "Correr", "series": [], "seg": 1210, "km": 2.8}]})
        self.assertEqual(s["ejercicios"][0], {"n": "Correr", "series": [], "seg": 1210, "km": 2.8})

    def test_guarda_la_prueba_y_la_larga(self):
        s = revisa(S | {"dia": "R", "ejercicios": [{"n": "Dominadas", "series": [{"kg": 0, "reps": 18}], "prueba": True}, {"n": "Correr", "series": [], "seg": 1500, "larga": 1, "tc": "lar"}, {"n": "Correr", "series": [], "seg": 60, "tc": "<b>"}, {"n": "Fondos", "series": [], "prueba": False}]})
        self.assertEqual([(e.get("prueba"), e.get("larga")) for e in s["ejercicios"]], [(True, None), (None, True), (None, None), (None, None)])
        self.assertEqual([e.get("tc") for e in s["ejercicios"]], [None, "lar", None, None])

    def test_solo_atiende_a_su_propia_pagina(self):
        w = crea_servidor(Datos(self.t.name), 0)
        n = w.server_port
        w.server_close()
        w = crea_servidor(Datos(self.t.name), n, "pc.ejemplo:8443")
        threading.Thread(target=w.serve_forever, daemon=True).start()
        self.addCleanup(w.server_close); self.addCleanup(w.shutdown)

        def pide(ruta="/api/datos", datos=None, **c):
            try:
                with urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{n}{ruta}", datos, {k.replace("_", "-"): v for k, v in c.items()})) as r:
                    return r.status
            except urllib.error.HTTPError as e:
                return e.code
        self.assertEqual(pide(), 200)
        self.assertEqual(pide(Host="pc.ejemplo:8443", Origin="https://pc.ejemplo:8443"), 200)
        self.assertEqual(pide(Host="malo.com"), 403)
        self.assertEqual(pide(Origin="https://malo.com"), 403)
        self.assertEqual(pide("/..%2fservidor.py"), 404)
        self.assertEqual(pide("/api/sesion", b"{}", Content_Type="text/plain"), 403)
        self.assertEqual(pide("/api/salud", b"{}", Content_Type="application/json"), 401)
        self.assertEqual(pide("/api/sesion", b"{}", Content_Type="application/json"), 400)
        self.assertEqual(pide("/api/sesion", json.dumps(S).encode(), Content_Type="application/json"), 200)


if __name__ == "__main__":
    unittest.main()
