"""Entreno: guarda tus sesiones y le avisa a gtd cuánto duraron. Solo escucha en este equipo; el celular entra por Tailscale."""
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

AQUI = Path(__file__).parent
WEB = AQUI / "web"
CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"


class Mal(ValueError):
    pass


def revisa(s):
    """Deja solo lo que se espera de una sesión."""
    if not isinstance(s, dict) or not re.fullmatch(r"[\w-]{8,60}", str(s.get("id") or "")):
        raise Mal("sesión sin id")
    r = {"id": s["id"], "u": int(s["u"]), "borrada": bool(s.get("borrada"))}
    if r["borrada"]:
        return r
    ini, fin = int(s["empieza"]), int(s["termina"])
    if s.get("dia") not in ("A", "B", "M", "R") or not 0 <= fin - ini <= 6 * 3600_000:
        raise Mal("sesión con datos raros")
    r |= {"dia": s["dia"], "empieza": ini, "termina": fin, "fecha": date.fromisoformat(s["fecha"]).isoformat(), "hora": datetime.strptime(s["hora"], "%H:%M").strftime("%H:%M"), "ejercicios": []}
    if isinstance(q := s.get("donde"), dict):  # el lugar: queda en esta PC, no va a gtd
        p, n = q.get("p"), " ".join(str(q.get("n") or "").split())[:30]
        p = [round(float(x), 5) for x in p] if isinstance(p, list) and len(p) == 2 else None
        if p and not (abs(p[0]) <= 90 and abs(p[1]) <= 180):
            raise Mal("lugar fuera del mapa")
        if p or n:
            r["donde"] = ({"p": p} if p else {}) | ({"n": n} if n else {})
    for e in s["ejercicios"][:20]:
        r["ejercicios"].append({"n": str(e["n"])[:60], "series": [{"kg": max(0, min(999, float(x["kg"]))), "reps": max(0, min(999, int(x["reps"])))} | ({"ms": [max(0, min(600, int(q))) for q in x["ms"]][:60]} if x.get("ms") else {}) | ({"med": max(1, min(99, int(x["med"])))} if x.get("med") else {}) for x in e["series"][:12]]} | ({"seg": max(1, min(21600, int(e["seg"]))), "km": max(0, min(99, float(e.get("km") or 0)))} if e.get("seg") else {}) | {k: True for k in ("prueba", "larga") if e.get(k)} | ({"tc": e["tc"]} if e.get("tc") in ("rec", "sua", "int", "spr", "cue", "tem", "lar", "tes") else {}) | ({k: max(1, min(5000, int(e[k]))) for k in ("r", "m")} if e.get("r") and e.get("m") else {}) | ({"ruta": e["ruta"], "kms": [max(1, min(7200, int(x))) for x in e.get("kms") or []][:99]} | ({"tt": [max(0, min(216000, int(x))) for x in e["tt"]][:9000], "par": [[round(float(a), 5), round(float(b), 5), max(1, min(21600, int(q)))] for a, b, q in e.get("par") or []][:40]} if e.get("tt") else {}) if re.fullmatch(r"[?-~]{4,40000}", str(e.get("ruta") or "")) else {}) | ({"hora": e["hora"]} if re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", str(e.get("hora") or "")) else {}))
    return r


class Datos:
    def __init__(self, carpeta, gtd="", calles="", notas=""):
        self.notas = Path(notas).expanduser() if notas else None
        self.carpeta, self.gtd, self.candado, self.calles, self.fila = Path(carpeta), gtd, threading.Lock(), calles, threading.Semaphore(2)
        self.carpeta.mkdir(parents=True, exist_ok=True)
        with self.abre() as c:
            c.execute("CREATE TABLE IF NOT EXISTS sesion(id TEXT PRIMARY KEY, u INTEGER, datos TEXT, avisada INTEGER DEFAULT 0)")
            c.execute("CREATE TABLE IF NOT EXISTS reloj(id TEXT PRIMARY KEY, empieza INTEGER, termina INTEGER, kcal REAL, metros REAL)")
            c.execute("CREATE TABLE IF NOT EXISTS medida(tipo TEXT, fecha TEXT, valor INTEGER, orden INTEGER, PRIMARY KEY(tipo,fecha))")
            c.execute("CREATE TABLE IF NOT EXISTS ritmo(minuto INTEGER PRIMARY KEY, bajo INTEGER, alto INTEGER, medio INTEGER)")
        f = self.carpeta / "secreto"
        if not f.is_file():
            f.touch(0o600)
            f.write_text(secrets.token_urlsafe(32))
        self.secreto = f.read_text().strip()

    def abre(self):
        return sqlite3.connect(self.carpeta / "entreno.db", timeout=10)

    def plan(self):
        p = self.carpeta / "plan.json"
        return json.loads((p if p.is_file() else AQUI / "plan-ejemplo.json").read_text(encoding="utf8"))

    def todo(self):
        with self.abre() as c:
            L, R = [json.loads(f[0]) for f in c.execute("SELECT datos FROM sesion ORDER BY u")], c.execute("SELECT empieza,termina,kcal,metros FROM reloj").fetchall()
            cuerpo = {t: c.execute("SELECT fecha,valor FROM medida WHERE tipo=? ORDER BY fecha DESC LIMIT 15", (t,)).fetchall() for t in ("sueno", "pulso", "pasos", "kcal", "metros", "oxigeno")}
            cuerpo["ritmo"] = c.execute("SELECT date(minuto*60,'unixepoch','localtime') f,min(bajo),max(alto) FROM ritmo GROUP BY f ORDER BY f DESC LIMIT 15").fetchall()
            cuerpo["ritmo_ultimo"] = c.execute("SELECT minuto*60000,medio FROM ritmo ORDER BY minuto DESC LIMIT 1").fetchone()
        for s in L:
            if not s["borrada"]:  # lo del reloj es de esta sesión si coincide en al menos la mitad del más corto de los dos
                M = [r for r in R if min(r[1], s["termina"]) - max(r[0], s["empieza"]) >= max(1, min(r[1] - r[0], s["termina"] - s["empieza"]) / 2)]
                if M:
                    s["reloj"] = {"kcal": round(sum(r[2] or 0 for r in M)), "metros": round(sum(r[3] or 0 for r in M))}
        return {"plan": self.plan(), "sesiones": L, "con_reloj": bool(R), "cuerpo": cuerpo, "calles": bool(self.calles), "reloj_visto": self.visto(), "reloj_probado": (self.carpeta / "aviso.json").is_file(), "reloj_ultimo": max((r[1] for r in R), default=0)}

    def cuerpo(self):
        """Todos los días guardados, para el tablero de la PC."""
        with self.abre() as c:
            r = {t: c.execute("SELECT fecha,valor FROM medida WHERE tipo=? ORDER BY fecha DESC LIMIT 1100", (t,)).fetchall() for t in ("sueno", "pulso", "pasos", "kcal", "metros", "oxigeno")}
            r["ritmo"] = c.execute("SELECT date(minuto*60,'unixepoch','localtime') f,min(bajo),max(alto) FROM ritmo GROUP BY f ORDER BY f DESC LIMIT 1100").fetchall()
        return r

    def copia(self, hoy=None):
        """Sesiones y plan, sin la salud del reloj. Comprobada antes de reemplazar la anterior. Quedan 14 diarias y la última de cada mes."""
        if not self.notas or not self.notas.parent.is_dir():  # sin la bóveda no se inventa una carpeta suelta
            return None
        d = self.notas / "copias"
        d.mkdir(parents=True, exist_ok=True)
        hoy, tmp = hoy or date.today(), d / ".nueva.tmp"
        tmp.unlink(missing_ok=True)
        de, a = self.abre(), sqlite3.connect(tmp)
        try:
            de.backup(a)
            for t in ("medida", "ritmo", "reloj"):  # la bóveda se sincroniza con otros equipos: lo que midió el reloj no sale de aquí
                a.execute(f"DELETE FROM {t}")
            a.commit()
            a.execute("VACUUM")  # sin esto, lo borrado sigue dentro del archivo
            if a.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise OSError("la base está dañada: no se tocan las copias anteriores")
        finally:
            a.close()
            de.close()
        tmp.chmod(0o600)
        os.replace(tmp, d / f"entreno-{hoy}.db")
        p = self.carpeta / "plan.json"
        if p.is_file():
            tmp.write_bytes(p.read_bytes())
            tmp.chmod(0o600)
            os.replace(tmp, d / f"plan-{hoy}.json")
        for patron in ("entreno-????-??-??.db", "plan-????-??-??.json"):
            L = sorted(d.glob(patron))
            meses = {x.stem[-10:-3]: x for x in L}
            for x in L[:-14]:
                if x not in meses.values():
                    x.unlink()
        return d / f"entreno-{hoy}.db"

    def nota(self, hoy=None):
        """Una nota para leer en Obsidian: lo que viene, tus marcas y cada sesión. Sin posiciones ni datos del reloj."""
        if not self.notas or not self.notas.parent.is_dir():
            return None
        hoy, num = hoy or date.today(), lambda x: f"{x:g}".replace(".", ",")
        limpio = lambda x: re.sub(r"([\\\[\]|*_`<>#])", r"\\\1", " ".join(str(x).split()))
        dia = lambda x: f"{x.day} {'ene feb mar abr may jun jul ago sep oct nov dic'.split()[x.month - 1]}"
        P, S = self.plan(), sorted((s for s in self.todo()["sesiones"] if not s["borrada"]), key=lambda s: s["empieza"], reverse=True)
        def hizo(e):
            if e.get("seg"):
                return f"{limpio(e['n'])} {num(e['km']) + ' km' if e.get('km') else str(max(1, round(e['seg'] / 60))) + ' min'}"
            return f"{limpio(e['n'])} " + "-".join((f"{num(x['kg'])}×" if x["kg"] else "") + str(x["reps"]) for x in e["series"])
        L = ["---", "tags: [entreno]", "---", "*Solo para leer: la escribe Entreno. Lo que edites aquí se pierde.*", ""]
        f = self.carpeta / "agenda.json"
        D = [(date.fromisoformat(k), v) for k, v in sorted(json.loads(f.read_text())["dias"].items())] if f.is_file() else []
        D = [x for x in D if x[0] >= hoy][:4]
        if D:
            L += ["## Lo que viene", ""] + [f"- **{dia(k)}:** " + "; ".join(f"{limpio(x['n'])}, {limpio(x['t'])}" for x in v) for k, v in D] + [""]
        if P.get("metas"):
            L += ["## Tus metas", "", "| | Tu mejor | Meta |", "|---|---|---|"]
            for n, meta in P["metas"].items():
                if n == "Correr":
                    m = max((sum(e.get("km") or 0 for e in s["ejercicios"]) for s in S), default=0)
                else:
                    m = max((x["reps"] for s in S for e in s["ejercicios"] if e["n"] == n for x in e["series"] if not x["kg"]), default=0)
                L.append(f"| {limpio(n)} | {num(round(m, 2)) if m else '—'} | {num(meta)}{' km' if n == 'Correr' else ''} |")
            L.append("")
        L += ["## Sesiones", ""]
        if not S:
            L.append("Todavía no hay ninguna.")
        mes = ""
        for s in S:
            k = date.fromisoformat(s["fecha"])
            if f"{k:%Y-%m}" != mes:
                mes = f"{k:%Y-%m}"
                L += ["", f"### {mes}", "", "| Día | Qué | Dónde | Min |", "|---|---|---|---|"]
            L.append(f"| {dia(k)} | {'<br>'.join(hizo(e) for e in s['ejercicios'])} | {limpio((s.get('donde') or {}).get('n', ''))} | {max(1, round((s['termina'] - s['empieza']) / 60000))} |")
        self.notas.mkdir(exist_ok=True)
        r, t = self.notas / "Entreno.md", "\n".join(L) + "\n"
        if not r.is_file() or r.read_text(encoding="utf8") != t:  # si nada cambió no se toca: así Syncthing no lo manda otra vez
            tmp = self.notas / ".Entreno.tmp"
            tmp.write_text(t, encoding="utf8")
            os.replace(tmp, r)
        return r

    def respalda(self):
        """La nota, al momento. La copia, una vez al día y otra vez si algo cambió hace más de una hora."""
        if not self.notas or not self.nota():
            return False
        f = self.notas / "copias" / f"entreno-{date.today()}.db"
        toca = max(x.stat().st_mtime for x in (self.carpeta / "entreno.db", self.carpeta / "plan.json") if x.is_file())
        if f.is_file() and (toca <= f.stat().st_mtime or time.time() - f.stat().st_mtime < 3600):
            return False
        return bool(self.copia())

    def _pide(self, url, cabeceras):
        """(código, etiqueta, segundos que vale, cuadro)"""
        q = urllib.request.Request(url, headers={"User-Agent": "Entreno-personal/1.0 (mapa de carreras de una sola persona)"} | cabeceras)
        try:
            with urllib.request.urlopen(q, timeout=10) as r:
                c, h, b = r.status, r.headers, r.read(2_000_000)
        except urllib.error.HTTPError as e:
            if e.code != 304:
                raise
            c, h, b = 304, e.headers, b""
        m = re.search(r"max-age=(\d+)", h.get("Cache-Control") or "")
        return c, h.get("ETag") or "", int(m[1]) if m else 0, b

    def calle(self, z, x, y):
        """Un cuadro de calles, en líneas (MVT). Se pide solo al mirarlo y queda guardado; vencido, se pregunta si cambió. Sin conexión sirve el guardado."""
        if not self.calles or not 3 <= z <= 14 or not (0 <= x < 2 ** z and 0 <= y < 2 ** z):
            return None
        f = self.carpeta / "calles" / f"{z}-{x}-{y}.mvt"
        v = f.with_suffix(".json")
        with self.fila:
            a = json.loads(v.read_text()) if f.is_file() and v.is_file() else None
            if a and a["vence"] > time.time():
                return f.read_bytes()
            try:
                c, etiqueta, vale, b = self._pide(self.calles.format(z=z, x=x, y=y), {"If-None-Match": a["etiqueta"]} if a and a["etiqueta"] else {})
            except OSError:
                return f.read_bytes() if a else None
            if c != 304:
                if not b.startswith(b"\x1a"):
                    return f.read_bytes() if a else None
                f.parent.mkdir(exist_ok=True)
                f.write_bytes(b)
            v.write_text(json.dumps({"etiqueta": etiqueta or (a or {}).get("etiqueta", ""), "vence": time.time() + max(vale, 7 * 86400)}))
            return f.read_bytes()

    def visto(self):
        """Cuándo llegaron datos de verdad por última vez: una prueba o un aviso vacío no cuentan."""
        f = self.carpeta / "aviso.json"
        a = json.loads(f.read_text()) if f.is_file() else {}
        return a.get("datos", a["cuando"] if a and not a["prueba"] and any(a["tipos"].values()) else 0)

    def enlace(self, direccion):
        """Abre Life Dashboard con la dirección y la clave ya puestas. La clave no sale del celular."""
        return "lifedashboard://pair#v=1&url=" + quote(f"https://{direccion}/api/salud", safe="") + "&secret=" + quote(self.secreto, safe="") + "&name=Entreno&sources=health_connect"

    def firmado(self, cuerpo, firma):
        return hmac.compare_digest(("sha256=" + hmac.new(self.secreto.encode(), cuerpo, hashlib.sha256).hexdigest()).encode(), firma.encode())

    def salud(self, d):
        """De todo lo que mande el celular solo se guardan los entrenamientos, el ritmo cardíaco por minuto y, por día, sueño, pulso en reposo, oxígeno, pasos, calorías activas y distancia."""
        ms = lambda t: int(datetime.fromisoformat(re.sub(r"\.(\d{1,6})\d*", r".\1", str(t))).timestamp() * 1000)
        if not isinstance(d, dict):
            raise Mal("no es un aviso")
        tipos = {k: len(v) for k, v in d.items() if isinstance(v, list) and not k.startswith("_")}  # solo qué clase de datos y cuántos, nunca su contenido
        ahora, prueba = int(datetime.now().timestamp() * 1000), bool(d.get("test"))
        (self.carpeta / "aviso.json").write_text(json.dumps({"cuando": ahora, "datos": ahora if not prueba and any(tipos.values()) else self.visto(), "prueba": prueba, "tipos": tipos}))
        with self.abre() as c:
            for e in d.get("exercise") or []:
                a, z = ms(e["start_time"]), ms(e["end_time"])
                if 0 < z - a <= 12 * 3600_000:
                    c.execute("INSERT OR REPLACE INTO reloj VALUES(?,?,?,?,?)", (str(e["uuid"])[:80], a, z, max(0, min(9999, float(e.get("kcal") or 0))), max(0, min(200_000, float(e.get("meters") or 0)))))
            def mide(tipo, fecha, valor, orden, tope):  # un valor por día: el sueño más largo, el último pulso, el total más nuevo de pasos
                if 0 < valor <= tope:
                    c.execute("INSERT INTO medida VALUES(?,?,?,?) ON CONFLICT(tipo,fecha) DO UPDATE SET valor=excluded.valor, orden=excluded.orden WHERE excluded.orden>=medida.orden", (tipo, fecha, valor, orden))
            dia = lambda t: datetime.fromtimestamp(t / 1000).strftime("%Y-%m-%d")
            for e in [] if d.get("test") else d.get("sleep") or []:
                m = round(float(e["duration_seconds"]) / 60)
                mide("sueno", dia(ms(e["session_end_time"])), m, m, 1440)
            for e in [] if d.get("test") else d.get("resting_heart_rate") or []:
                mide("pulso", dia(ms(e["time"])), round(float(e["bpm"])), ms(e["time"]), 250)
            # de los totales manda el aviso más nuevo, aunque sea menor: así se corrigen si en el celular se quita una fuente
            try:
                enviado = min(ahora, ms(d["timestamp"]))
            except (KeyError, ValueError):
                enviado = 0  # sin hora de envío, solo pueden subir
            for e in [] if d.get("test") else d.get("daily_totals") or []:
                for tipo, campo, tope in (("pasos", "steps", 200_000), ("kcal", "active_calories", 20_000), ("metros", "distance_meters", 500_000)):
                    v = round(float(e.get(campo) or 0))
                    mide(tipo, datetime.strptime(e["date"], "%Y-%m-%d").strftime("%Y-%m-%d"), v, enviado or v, tope)
            # estas dos llegan sueltas o resumidas por tramos (bucket_start, avg, min, max), según lo que elija en Life Dashboard; una lectura rota no tumba el resto
            sirve = lambda e, campo: isinstance(e, dict) and (e.get("time") or e.get("bucket_start")) and (campo in e or "avg" in e)
            for e in [] if d.get("test") else filter(lambda e: sirve(e, "percentage"), d.get("oxygen_saturation") or []):
                t = ms(e.get("time") or e["bucket_start"])
                mide("oxigeno", dia(t), round(float(e["percentage"] if "percentage" in e else e["avg"])), t, 100)
            for e in [] if d.get("test") else filter(lambda e: sirve(e, "bpm"), d.get("heart_rate") or []):
                t, m = ms(e.get("time") or e["bucket_start"]), round(float(e["bpm"] if "bpm" in e else e["avg"]))
                bajo, alto = round(float(e.get("min", m))), round(float(e.get("max", m)))
                if 20 <= bajo <= m <= alto <= 250:  # repetir el envío no cambia nada
                    c.execute("INSERT INTO ritmo VALUES(?,?,?,?) ON CONFLICT(minuto) DO UPDATE SET bajo=min(bajo,excluded.bajo), alto=max(alto,excluded.alto), medio=excluded.medio", (t // 60_000, bajo, alto, m))
            for e in d.get("deleted_records") or []:
                if e.get("type") == "exercise":
                    c.execute("DELETE FROM reloj WHERE id=?", (str(e.get("uuid"))[:80],))

    def guarda(self, s):
        s = revisa(s)
        with self.abre() as c:  # gana lo último que se cambió; repetir el envío no duplica
            c.execute("INSERT INTO sesion VALUES(?,?,?,0) ON CONFLICT(id) DO UPDATE SET u=excluded.u, datos=excluded.datos, avisada=0 WHERE excluded.u>sesion.u", (s["id"], s["u"], json.dumps(s, ensure_ascii=False)))

    def agenda(self, d):
        """Lo que toca cada día, calculado por la página: queda aquí hasta que gtd lo reciba."""
        dias, hora = {}, re.compile(r"([01]\d|2[0-3]):[0-5]\d")
        for f, L in list(d["dias"].items())[:40]:
            dias[date.fromisoformat(f).isoformat()] = [{"n": str(x["n"])[:40], "t": str(x["t"])[:80], "c": str(x.get("c") or "")[:240], "h": x["h"] if hora.fullmatch(str(x.get("h") or "")) else "", "m": max(1, min(300, int(x["m"])))} for x in L[:12]]
        with self.candado:
            f = self.carpeta / "agenda.json"
            if not f.is_file() or json.loads(f.read_text())["dias"] != dias:
                f.write_text(json.dumps({"dias": dias, "avisada": False}, ensure_ascii=False))

    def _opera(self, op):
        q = urllib.request.Request(self.gtd + "/api/opera", json.dumps({"ops": [op]}).encode(), {"Content-Type": "application/json"})
        with urllib.request.urlopen(q, timeout=10) as r:
            r.read()

    def avisa(self):
        """Le cuenta a gtd lo que aún no sabe: día, hora y minutos. Si gtd no responde, queda para después."""
        if not self.gtd:
            return 0
        n = 0
        with self.candado, self.abre() as c:
            for i, u, t in c.execute("SELECT id,u,datos FROM sesion WHERE avisada=0 ORDER BY u").fetchall():
                s = json.loads(t)
                op = {"op": "repetido_sesion", "fuente": "entreno", "sesion": i}
                op |= {"quita": True} if s["borrada"] else {"fecha": s["fecha"], "hora": s["hora"], "minutos": max(1, round((s["termina"] - s["empieza"]) / 60000))}
                corre = [e for e in s.get("ejercicios", []) if e.get("seg")]
                if corre:
                    km = sum(e["km"] for e in corre)
                    op["detalle"] = f"corriste {max(1, round(sum(e['seg'] for e in corre) / 60))} min" + (f", {km:g} km".replace(".", ",") if km else "")
                self._opera(op)
                c.execute("UPDATE sesion SET avisada=1 WHERE id=? AND u=?", (i, u))
                c.commit()
                n += 1
            f = self.carpeta / "agenda.json"
            a = json.loads(f.read_text()) if f.is_file() else {"avisada": True}
            if not a["avisada"]:
                self._opera({"op": "repetido_plan", "fuente": "entreno", "plan": a["dias"]})
                f.write_text(json.dumps(a | {"avisada": True}, ensure_ascii=False))
        return n


class Avisador(threading.Thread):
    def __init__(self, datos, cada=60):
        super().__init__(daemon=True)
        self.datos, self.cada, self.ya = datos, cada, threading.Event()

    def run(self):
        while True:
            try:
                self.datos.avisa()
            except Exception as e:
                print(f"gtd no recibió la sesión ({type(e).__name__}); reintento", file=sys.stderr, flush=True)
            try:
                self.datos.respalda()
            except Exception as e:
                print(f"no pude escribir en Obsidian ({type(e).__name__}); reintento", file=sys.stderr, flush=True)
            self.ya.wait(self.cada)
            self.ya.clear()


def crea_servidor(datos, puerto, direccion="", avisador=None):
    yo = {f"127.0.0.1:{puerto}", f"localhost:{puerto}"}
    origenes = {f"http://{y}" for y in yo}
    if direccion:
        yo.add(direccion)
        origenes.add(f"https://{direccion}")

    class Web(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def responde(self, codigo, cuerpo=b"", tipo="application/json; charset=utf-8", dura="no-store"):
            if not isinstance(cuerpo, bytes):
                cuerpo = json.dumps(cuerpo, ensure_ascii=False).encode()
            self.send_response(codigo)
            for k, v in (("Content-Type", tipo), ("Content-Length", str(len(cuerpo))), ("Cache-Control", dura), ("X-Content-Type-Options", "nosniff"), ("Content-Security-Policy", CSP), ("Referrer-Policy", "no-referrer")):
                self.send_header(k, v)
            self.end_headers()
            try:
                self.wfile.write(cuerpo)
            except (BrokenPipeError, ConnectionResetError):  # el celular cerró antes de terminar
                self.close_connection = True

        def propio(self):  # otra página web no puede leer ni cambiar nada aquí
            o = self.headers.get("Origin")
            return self.headers.get("Host") in yo and (o is None or o in origenes)

        def do_GET(self):
            if not self.propio():
                return self.responde(403, {})
            ruta = self.path.split("?")[0]
            if ruta == "/api/datos":
                return self.responde(200, datos.todo() | ({"conecta": datos.enlace(direccion)} if direccion else {}))
            if ruta == "/api/cuerpo":
                return self.responde(200, datos.cuerpo())
            if m := re.fullmatch(r"/api/calle/(\d{1,2})/(\d{1,6})/(\d{1,6})\.mvt", ruta):
                b = datos.calle(*map(int, m.groups()))
                return self.responde(200, b, "application/vnd.mapbox-vector-tile", "private, max-age=604800") if b else self.responde(404, {})
            p = WEB / {"/": "index.html"}.get(ruta, ruta[1:] if re.fullmatch(r"/[\w-]+\.\w+", ruta) else "no")
            if not p.is_file():
                return self.responde(404, {})
            tipo = {".woff2": "font/woff2", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json"}.get(p.suffix) or mimetypes.guess_type(p.name)[0]
            self.responde(200, p.read_bytes(), tipo or "application/octet-stream")

        def do_POST(self):
            n = int(self.headers.get("Content-Length") or 0)
            if self.path == "/api/salud" and self.propio() and 0 < n <= 12_000_000:  # lo llama una app del celular: vale por su firma
                cuerpo = self.rfile.read(n)
                if not datos.firmado(cuerpo, self.headers.get("X-Signature") or ""):
                    print("aviso del reloj con firma equivocada", file=sys.stderr, flush=True)
                    return self.responde(401, {})
                try:
                    datos.salud(json.loads(cuerpo))
                except (ValueError, KeyError, TypeError, AttributeError):
                    print("aviso del reloj que no entendí", file=sys.stderr, flush=True)
                    return self.responde(422, {})
                return self.responde(200, {"bien": True})
            if not self.propio() or (self.headers.get("Content-Type") or "").split(";")[0] != "application/json" or not 0 < n <= 100_000 or self.path not in ("/api/sesion", "/api/agenda"):
                self.close_connection = True
                return self.responde(403, {})
            try:
                (datos.guarda if self.path == "/api/sesion" else datos.agenda)(json.loads(self.rfile.read(n)))
            except (ValueError, KeyError, TypeError, AttributeError):
                return self.responde(400, {})
            if avisador:
                avisador.ya.set()
            self.responde(200, {"bien": True})

        def log_message(self, *a):
            pass

    ThreadingHTTPServer.daemon_threads = True
    return ThreadingHTTPServer(("127.0.0.1", puerto), Web)


if __name__ == "__main__":
    f = Path.home() / ".config/entreno/config.json"
    aj = json.loads(f.read_text()) if f.is_file() else {}
    D = Datos(Path.home() / ".local/share/entreno", aj.get("gtd", ""), aj.get("calles", ""), aj.get("notas", ""))
    A = Avisador(D)
    A.start()
    crea_servidor(D, aj.get("puerto", 8772), aj.get("direccion", ""), A).serve_forever()
