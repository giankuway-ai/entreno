// ---- contar dominadas y fondos con la cámara: el video se mira aquí mismo, no se guarda ni sale del celular ----
const angulo = (a, b, c, r) => { const v = [(a[0] - b[0]) * r, a[1] - b[1]], w = [(c[0] - b[0]) * r, c[1] - b[1]], d = Math.hypot(...v) * Math.hypot(...w) || 1; return Math.acos(Math.max(-1, Math.min(1, (v[0] * w[0] + v[1] * w[1]) / d))) / Math.PI * 180; };
function contador(tipo = 'dominadas') {
  // Recibe la postura de cada cuadro y dice qué pasó: 'cuelga' (brazos estirados y manos quietas), 'rep', 'media' o 'suelta'.
  // Sirve de frente, de espaldas o de costado: solo mira alturas, y cada brazo pesa según cuánto se ve (el tapado, el modelo lo inventa).
  // Las medidas van en largos de brazo (B), así da igual a qué distancia esté el celular.
  const F = tipo === 'fondos', BR = [[11, 13, 15], [12, 14, 16]];
  let en = 'libre', B = 0, barra = null, quieta = null, t0 = 0, fuera = 0, perdido = 0, bien = 0, antes = 0, lados = [], W = null, movio = 0;
  let fase, tope, fondo, estirado, falto = ''; const c = {reps: 0, medias: 0, ms: [], get en() { return en; }, get falto() { return falto; }, get activo() { return en === 'cuelga' && (!F || c.reps + c.medias > 0 || fase === 'baja'); }};
  const suelta = () => { en = 'libre'; quieta = null; return 'suelta'; }, no = x => { falto = x; c.medias++; return 'media'; }, si = t => { c.reps++; c.ms.push(Math.max(1, Math.round((t - t0) / 100))); return 'rep'; };
  c.mira = (p, r, t) => {  // p: 33 puntos [x, y, cuánto se ve] de 0 a 1, o nada; r: ancho / alto de la imagen; t: milisegundos
    const dt = Math.min(200, t - antes), k = Math.min(1, dt / 1000); antes = t;
    if (!p) { perdido ||= t; return en === 'cuelga' && t - perdido > 2500 ? suelta() : ''; } perdido = 0;
    const ve = BR.map(b => Math.max(.02, Math.min(...b.map(i => p[i][2] ?? 1))) ** 3); W = W ? W.map((w, i) => w + (ve[i] - w) * k) : ve;  // cambia de a pocos: si no, saltaría de un brazo al otro
    const pesa = f => (f(BR[0]) * W[0] + f(BR[1]) * W[1]) / (W[0] + W[1]), manos = [15, 16].map(i => [p[i][0] * r, p[i][1]]), mueve = A => (Math.hypot(manos[0][0] - A[0][0], manos[0][1] - A[0][1]) * W[0] + Math.hypot(manos[1][0] - A[1][0], manos[1][1] - A[1][1]) * W[1]) / (W[0] + W[1]);
    const largo = pesa(b => p[b[0]][1] - p[b[2]][1]) * (F ? -1 : 1), codo = pesa(b => angulo(p[b[0]], p[b[1]], p[b[2]], r)), torso = Math.max(.05, (p[23][1] + p[24][1] - p[11][1] - p[12][1]) / 2);
    lados = [...lados.slice(-2), largo]; const u = [...lados].sort((a, b) => a - b)[lados.length >> 1];  // la mediana de 3 quita saltos sueltos
    if (en === 'libre') {
      const listo = u > .55 * torso && codo > 135 && (F || BR.every(b => p[b[2]][1] < p[b[0]][1]) && pesa(b => p[b[2]][1] - p[0][1]) < 0);
      if (!listo) quieta = null; else if (!quieta || mueve(quieta) > .15 * u) { quieta = manos; t0 = t; }
      else if (t - t0 >= 400) { en = 'cuelga'; B = u; barra = manos; fase = 'quieto'; estirado = false; fuera = bien = 0; c.reps = c.medias = 0; c.ms = []; movio = t; return 'cuelga'; }
      return '';
    }
    B = Math.max(B, u); const lejos = mueve(barra) / B, h = u / B;  // h: 1 con los brazos estirados; baja al doblarlos
    if (lejos > (F ? .35 : .5) || h < (F ? .05 : -.5)) { fuera ||= t; return t - fuera >= 300 ? suelta() : ''; } fuera = 0;
    barra = barra.map((z, i) => [z[0] + (manos[i][0] - z[0]) * k, z[1] + (manos[i][1] - z[1]) * k]);
    if (F) {  // fondos: bajas hasta que el hombro llega a la altura del codo, y vale al volver a estirar
      if (fase === 'quieto') { if (h < .84) { fase = 'baja'; tope = fondo = h; bien = 0; movio = t0 = t; } else if (c.reps + c.medias && t - movio > 8000) return suelta(); return ''; }
      if (h < tope) { tope = fondo = h; t0 = t; } else fondo = Math.max(fondo, h);
      if (bien < 2) bien = h < .75 && (pesa(b => p[b[0]][1] - p[b[1]][1]) > -.15 * B || codo < 95) ? bien + 1 : 0;
      if (h > .93 || h > .85 && codo > 145) { const hondo = bien >= 2, corta = tope < .8; fase = 'quieto'; movio = t; return hondo ? si(t) : corta ? no('Baja más') : ''; }
      if (fondo > tope + .2 && h < fondo - .15) { const hondo = bien >= 2; tope = fondo = h; bien = 0; movio = t0 = t; if (hondo) return no('Estira los brazos'); }
      return t - movio > 8000 ? suelta() : '';  // ya en el suelo, con las manos todavía en las barras
    }
    const boca = (p[9][1] + p[10][1]) / 2 - pesa(b => p[b[2]][1]);
    if (fase === 'quieto') { if (h > .8) { if (codo > 148 || h > .93 && codo > 135) estirado = true; t0 = t; } else { fase = 'sube'; tope = h; bien = 0; } return ''; }
    if (fase === 'sube') {
      tope = Math.min(tope, h); bien = boca < -.05 * B && h < .5 && lejos < .35 ? bien + 1 : 0;
      if (bien === 2) { fase = 'baja'; fondo = h; if (estirado) { estirado = false; return si(t); } return no('Estira los brazos'); }
      if (h > tope + .2) { const corta = tope < .7; fase = h > .8 ? 'quieto' : 'baja'; fondo = h; if (corta) return no('Sube más'); }
      return '';
    }
    tope = Math.min(tope, h); if (h < tope + .1) fondo = h; else fondo = Math.max(fondo, h);  // bajando: si vuelve a subir sin estirar los brazos, esa no vale
    if (h > .8) { fase = 'quieto'; t0 = t; } else if (fondo > tope + .25 && h < fondo - .2) { fase = 'sube'; tope = h; bien = 0; estirado = false; t0 = t; }
    return '';
  };
  return c;
}
// ---- las señas, con los 21 puntos de cada mano. Probadas con fotos reales: amor y paz vale por la palma o por el dorso ----
const lejosDe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), entreDos = (u, v) => Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))) / Math.PI * 180, va9 = (a, b) => [b[0] - a[0], b[1] - a[1]];
function esPaz(L) {  // índice y medio estirados y separados; anular y meñique doblados
  const w = L[0], recto = (m, p, u) => lejosDe(L[u], w) > lejosDe(L[p], w) * 1.12 && entreDos(va9(L[m], L[p]), va9(L[p], L[u])) < 35, doblado = (p, u) => lejosDe(L[u], w) < lejosDe(L[p], w) * 1.05;
  return recto(5, 6, 8) && recto(9, 10, 12) && doblado(14, 16) && doblado(18, 20) && entreDos(va9(L[5], L[8]), va9(L[9], L[12])) > 12 && lejosDe(L[8], L[12]) > .28 * lejosDe(L[5], w);
}
function esTiempo(H) {  // la T: dos manos estiradas que se tocan, una de pie y la otra acostada
  if (H.length < 2) return false; const [a, b] = H, dir = L => va9(L[0], L[9]), abierta = L => [[6, 8], [10, 12], [14, 16], [18, 20]].filter(([p, u]) => lejosDe(L[u], L[0]) > lejosDe(L[p], L[0]) * 1.05).length >= 3;
  const pie = L => Math.min(entreDos(dir(L), [0, -1]), entreDos(dir(L), [0, 1])), cerca = Math.min(...a.flatMap(p => b.map(q => lejosDe(p, q))));
  return abierta(a) && abierta(b) && cerca < .35 * (lejosDe(a[0], a[9]) + lejosDe(b[0], b[9])) && (pie(a) < 40 && pie(b) > 55 || pie(b) < 40 && pie(a) > 55);
}
const HUE = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];
const CORTA = 'Aleja el celular: se cortan tus manos';
let cam = null, postura = null, gestos = null; const lupa = document.createElement('canvas'); lupa.width = lupa.height = 320; const mini = document.createElement('canvas');
const habla = t => { try { speechSynthesis.cancel(); const v = new SpeechSynthesisUtterance(t); v.lang = 'es'; v.rate = 1.15; speechSynthesis.speak(v); } catch {} };
async function modelo() {
  const {PoseLandmarker: L} = await import('./cam-vision.mjs'), abre = d => L.createFromOptions({wasmLoaderPath: 'cam-wasm.js', wasmBinaryPath: 'cam-wasm.wasm'}, {baseOptions: {modelAssetPath: 'cam-pose.task', delegate: d}, runningMode: 'VIDEO', numPoses: 1});
  if (!g.sinGpu) try { return await abre('GPU'); } catch { g.sinGpu = true; } return abre('CPU');
}
async function modeloGestos() {
  const {GestureRecognizer: G} = await import('./cam-vision.mjs');
  return G.createFromOptions({wasmLoaderPath: 'cam-wasm.js', wasmBinaryPath: 'cam-wasm.wasm'}, {baseOptions: {modelAssetPath: 'cam-gesto.task', delegate: 'CPU'}, runningMode: 'IMAGE', numHands: 2, minHandDetectionConfidence: .4});
}
function chico(v) {  // el cuerpo se ubica igual con una copia de 640: la resolución entera solo hace falta para los dedos
  const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k); if (mini.width !== w || mini.height !== h) { mini.width = w; mini.height = h; }
  mini.getContext('2d', {willReadFrequently: true}).drawImage(v, 0, 0, w, h); return mini;
}
function manosEn(v, x, y, s) {  // de lejos los dedos se ven chicos: se amplía solo esa zona
  const z = lupa.getContext('2d', {willReadFrequently: true}); z.fillStyle = '#777'; z.fillRect(0, 0, 320, 320); z.drawImage(v, x - s / 2, y - s / 2, s, s, 0, 0, 320, 320); return gestos.recognize(lupa).landmarks.map(L => L.map(q => [q.x, q.y]));
}
function senas(c, p, v, t) {  // solo entre series y desde la primera; hay que sostenerla cerca de un segundo
  if (!gestos || !c.ult || t - c.vi < 150) return ''; c.vi = t; let hay = '';
  if (p && !c.k.activo) {
    const W = v.videoWidth, H = v.videoHeight, q = i => [p[i][0] * W, p[i][1] * H], M = [q(15), q(16)], hom = (q(11)[1] + q(12)[1]) / 2, cad = (q(23)[1] + q(24)[1]) / 2, R = Math.max(cad - hom, 1.2 * lejosDe(q(11), q(12)), 20);
    if (lejosDe(...M) < .75 * R && (M[0][1] + M[1][1]) / 2 < cad - .1 * R) { const P = [15, 16, 19, 20].map(q); if (esTiempo(manosEn(v, P.reduce((a, z) => a + z[0] / 4, 0), P.reduce((a, z) => a + z[1] / 4, 0), 1.5 * R))) hay = 'tiempo'; }
    if (!hay) for (const [m, h, d] of [[15, 11, 19], [16, 12, 20]]) { if (p[m][2] < .3 || q(m)[1] > q(h)[1] + .35 * R) continue; const [a, b] = [q(m), q(d)]; if (manosEn(v, a[0] * .4 + b[0] * .6, a[1] * .4 + b[1] * .6, .9 * R).some(esPaz)) { hay = 'paz'; break; } }
  }
  for (const k of ['tiempo', 'paz']) c.se[k] = Math.max(0, Math.min(5, c.se[k] + (hay === k ? 1 : -.5)));
  if (c.ya9) { if (!c.se[c.ya9]) c.ya9 = ''; return ''; }  // hay que bajar las manos antes de repetirla
  const k = ['tiempo', 'paz'].find(k => c.se[k] >= 4); if (k) c.ya9 = k; return k || '';
}
function masTiempo(c) {
  const a = g.activa; if (c.cierra) return; a.pausa = Math.max(a.pausa, AHORA()) + 60000; c.pausa = true; guarda(); late(); habla('Un minuto más');
}
function terminamos(c) {  // cierra este ejercicio y, si no queda otro, toda la sesión
  const a = g.activa, e = a.ejercicios[c.i]; if (!e.series.length) { habla('Listo'); return cierraCam(); }
  if (!listo(e)) e.salta = true; a.pausa = 0; abierto = null; const s = pend(a); habla(s < 0 ? 'Terminamos. Buen trabajo.' : `Listo. Sigue ${a.ejercicios[s].n.toLowerCase()}.`); guarda(); cierraCam(); if (s < 0) A.termina();
}
function dice(t, x = '') { const b = $('camT'); if (b.textContent !== t) b.textContent = t; if ($('camX').textContent !== x) $('camX').textContent = x; }
function anota(c) {  // terminó la serie: queda guardada y empieza el descanso
  const e = g.activa?.ejercicios[c.i], n = c.k.reps; if (!e || !n) { c.n = null; return; }
  if (e.prueba) e.series = []; e.reps = n; A.serie(c.i); const s = e.series.at(-1); s.ms = c.k.ms.slice(0, 60); if (c.k.medias) s.med = c.k.medias; guarda();
  c.ult = s; c.n = null; c.pausa = !!g.activa.pausa; if (listo(e)) c.cierra = AHORA() + 9000;
  habla(`${n}. ${listo(e) ? `Terminaste ${c.F ? 'los fondos' : 'las dominadas'}.` : `Descansa. Te ${e.meta - e.series.length === 1 ? 'queda una serie' : `quedan ${e.meta - e.series.length} series`}.${c.dicho || !gestos ? '' : ' Tiempo fuera suma un minuto. Amor y paz, terminamos.'}`}`); c.dicho ||= !!gestos;
}
function panel(c) {
  const a = g.activa, e = a?.ejercicios[c.i]; if (!e) return cierraCam();
  if (c.pausa && !a.pausa) { c.pausa = false; if (!c.k.activo) habla('A la siguiente serie'); }
  const q = a.pausa - AHORA(); if (a.pausa && q < 10500 && q > 8000 && c.diez !== a.pausa) { c.diez = a.pausa; if (!c.k.activo) habla('Diez segundos'); }
  if (c.cierra && AHORA() > c.cierra) return cierraCam();
  const s = c.ult, m = s?.ms, enSerie = c.k.activo; $('camN').textContent = enSerie ? c.k.reps : s ? s.reps : 0; $('camC').hidden = enSerie || !s;
  $('camB').innerHTML = !enSerie && m?.length > 1 ? m.map(v => `<i style="height:${Math.round(8 + 40 * v / Math.max(...m))}px"></i>`).join('') : '';
  const meta = e.prueba ? 'Haz todas las que te salgan bien' : e.series.length < e.meta ? `Serie ${e.series.length + 1} de ${e.meta}${e.metas ? `: ${e.metas[e.series.length]}` : ''}` : 'Listo por hoy';
  if (!c.ya9 && !enSerie && Math.max(c.se.tiempo, c.se.paz) >= 2) return dice(c.se.paz >= 2 ? 'Amor y paz: mantenla' : 'Tiempo fuera: mantenla', meta); if (enSerie) return dice(c.falta && AHORA() < c.falta[1] ? c.falta[0] : 'Contando', meta + (c.k.medias ? ` · ${c.k.medias} ${c.k.medias === 1 ? 'incompleta' : 'incompletas'}` : ''));
  if (s) return dice(a.pausa ? `Descansa ${reloj(Math.max(0, Math.ceil((a.pausa - AHORA()) / 1000)))}` : listo(e) ? 'Terminaste' : c.ya, m?.length > 1 ? `Subir: ${num(m[0] / 10)} s la primera, ${num(m.at(-1) / 10)} s la última${s.med ? ` · ${s.med} sin contar` : ''}` : s.med ? `${s.med} sin contar` : meta);
  dice(c.lento ? 'Va lento en este celular: puede fallar' : !c.ve ? 'Ponte donde te vea la cámara' : c.corta ? CORTA : c.ya, meta);
}
function cuadroCam(c) {
  if (cam !== c || !postura) return; const v = $('camV'); if (v.readyState < 2 || v.currentTime === c.vt) return void requestAnimationFrame(() => cuadroCam(c));
  setTimeout(() => requestAnimationFrame(() => cuadroCam(c)), c.k.activo ? 8 : 60);  // deja sitio a los toques; entre series mira más despacio y gasta menos
  c.vt = v.currentTime;
  const t = performance.now(), R = postura.detectForVideo(chico(v), t), costo = performance.now() - t, q = R.landmarks[0], p = q?.map(z => [z.x, z.y, z.visibility ?? 1]), L = $('camL'), x = L.getContext('2d');
  c.cuadros.push(t); c.cuadros = c.cuadros.filter(z => z > t - 3000); c.costo = c.costo ? c.costo * .9 + costo * .1 : costo; c.lento = t - c.desde > 5000 && c.costo > 130;  // no llegaría a 7 cuadros por segundo
  if (c.lento && !g.sinGpu && c.k.en === 'libre') { g.sinGpu = true; guarda(); const m = postura; postura = null; dice('Preparando la cámara'); return modelo().then(x => { postura = x; m.close?.(); c.cuadros = []; c.costo = 0; c.desde = performance.now(); c.lento = false; cuadroCam(c); }).catch(() => { postura = m; }); }  // en algunos celulares el chip gráfico va más lento que el procesador: se cambia una vez y se recuerda
  if (L.width !== v.videoWidth) { L.width = v.videoWidth; L.height = v.videoHeight; } x.clearRect(0, 0, L.width, L.height); c.ve = !!p; c.corta = !!p && [15, 16].some(i => p[i][2] > .5 && (p[i][1] < .01 || p[i][1] > .99 || p[i][0] < .01 || p[i][0] > .99));
  if (!p) c.veo = 0; else if (!c.salude) { c.veo ||= t; if (t - c.veo > 1200) { c.salude = true; habla(`Te veo. ${c.ya}`); } }  // de espaldas o de costado no se ve la pantalla: todo se dice
  if (!c.corta) c.cor = 0; else { c.cor ||= t; if (t - c.cor > 1500 && !(t - c.dije < 12000)) { c.dije = t; habla(CORTA); } }
  if (p) { x.lineWidth = 6; x.lineCap = 'round'; x.strokeStyle = c.k.activo ? '#ffe25c' : '#fff'; x.beginPath(); for (const [a, b] of HUE) { if (Math.min(p[a][2], p[b][2]) < .3) continue; x.moveTo(p[a][0] * L.width, p[a][1] * L.height); x.lineTo(p[b][0] * L.width, p[b][1] * L.height); } x.stroke(); }
  const h = c.k.mira(p, v.videoWidth / v.videoHeight, t);
  if (h === 'cuelga') c.falta = null; if (h === 'rep' || h === 'media' || h === 'cuelga' && !c.F) c.cierra = 0;
  if (h === 'rep') { habla(String(c.k.reps)); c.falta = null; if (g.activa?.pausa) { g.activa.pausa = 0; guarda(); } }  // empezó antes: se acaba el descanso
  if (h === 'media') { const f = c.k.falto; c.falta = [f, AHORA() + 2500]; habla(f); }
  if (h === 'suelta') anota(c);
  const z = senas(c, p, v, t); if (z === 'tiempo') masTiempo(c); if (z === 'paz') return terminamos(c);
  if (h || t - c.pinto > 200) { c.pinto = t; panel(c); }
}
function cierraCam() {
  const c = cam; if (!c) return; if (c.k.en === 'cuelga') anota(c);  // si sales a mitad de una serie, lo contado no se pierde
  cam = null; setTimeout(() => { if (cam) return; postura?.close?.(); gestos?.close?.(); postura = gestos = null; }, 60000);  // los modelos ocupan unos 300 MB
  c.s?.getTracks().forEach(x => x.stop()); $('camV').srcObject = null; $('cam').hidden = true; if (g.activa) { pinta(1); late(); }
}
Object.assign(A, {
  async camara(i) {
    if (cam) return; try { son ||= new AudioContext(); son.resume(); } catch {} habla(' '); $('cam').hidden = false; $('camC').hidden = true; $('camB').innerHTML = ''; $('camN').textContent = ''; $('camL').width = 1; $('cam').focus();
    const e = g.activa.ejercicios[i], F = /fondo/i.test(e.n), c = cam = {i: +i, ult: e.series.at(-1), pausa: !!g.activa.pausa, F, ya: F ? 'Empieza cuando quieras' : 'Cuélgate cuando quieras', k: contador(F ? 'fondos' : 'dominadas'), se: {tiempo: 0, paz: 0}, vi: 0, cuadros: [], vt: -1, pinto: 0, desde: 0}; dice('Preparando la cámara', postura ? '' : 'La primera vez baja unos 30 MB');
    try { c.s = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: 'user', width: {ideal: 1280}, height: {ideal: 720}}}); } catch (x) { if (cam === c) dice(x.name === 'NotAllowedError' ? 'Falta el permiso de la cámara' : 'No pude abrir la cámara', x.name === 'NotAllowedError' ? 'Actívalo en los ajustes de esta página' : 'Cierra otras apps que la usen'); return; }
    if (cam !== c) return c.s.getTracks().forEach(x => x.stop());
    const v = $('camV'); v.srcObject = c.s; v.play().catch(() => {});
    try { postura ||= await modelo(); } catch { if (cam === c) dice('No pude preparar el contador', 'Revisa la conexión y prueba otra vez'); return; }
    if (cam !== c) return; c.desde = performance.now(); prende(); cuadroCam(c); if (!gestos) try { gestos = await modeloGestos(); } catch {}  // sin señas igual cuenta
  },
  nocam() { cierraCam(); },
  corrige(n) { const c = cam, s = c?.ult; if (!s) return; s.reps = Math.max(1, s.reps + +n); if (c.cierra) c.cierra = AHORA() + 9000; guarda(); panel(c); },
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cierraCam(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cierraCam(); });
