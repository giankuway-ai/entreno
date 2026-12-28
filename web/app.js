'use strict';
const $ = i => document.getElementById(i), h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), num = x => String(Math.round(x * 100) / 100).replace('.', ',');
let salto = 0; const AHORA = () => Date.now() + salto * 864e5;  // salto: días de más, solo para «¿y si paro?»
const LS = 'entreno', NOM = {A: 'Día A', B: 'Día B', M: '10 minutos'}, MIN = 6;
// g = lo guardado en el celular. Manda sobre la PC: en el gym puede no haber conexión.
let g = {plan: null, sesiones: {}, sucias: [], activa: null}; try { g = {...g, ...JSON.parse(localStorage.getItem(LS))}; } catch {}
const ANCHO = matchMedia('(min-width:1000px)');  // en la PC, el tablero (tablero.js) va en lugar de Progreso
let mas = false, vista = 'hoy', elige = null, abierto = null, fin = null, son = null, luz = null;
const guarda = () => localStorage.setItem(LS, JSON.stringify(g));
const dos = n => String(n).padStart(2, '0'), iso = t => { const d = new Date(t); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; }, hm = t => { const d = new Date(t); return `${dos(d.getHours())}:${dos(d.getMinutes())}`; };
const mins = s => Math.max(1, Math.round((s.termina - s.empieza) / 60000)), reloj = s => `${Math.floor(s / 60)}:${dos(Math.floor(s % 60))}`;
const hechas = () => Object.values(g.sesiones).filter(s => !s.borrada).sort((a, b) => a.empieza - b.empieza);
const nom = d => g.plan?.nombres?.[d] || NOM[d], turno = () => g.plan.turno || ['A', 'B'], corrioHoy = () => { const u = corridas().at(-1); return u && mismo(u.cuando, AHORA()) ? u.t : ''; }, toca = () => { if (MAPA()) return conGym([{tc: corrioHoy() || carrera().tc, d: 0}])[0].gym || 'R'; const T = turno(), u = hechas().filter(s => T.includes(s.dia)).at(-1); return u ? T[(T.indexOf(u.dia) + 1) % T.length] : T[0]; };
const corre = e => e.tipo === 'corre', hizo = e => e.series.length > 0 || e.seg > 0, kmDe = s => { const k = s.ejercicios.reduce((a, e) => a + (e.km || 0), 0); return k || (s.ejercicios.some(e => e.seg) ? Math.round((s.reloj?.metros || 0) / 10) / 100 : 0); };
const PAUSA = 14, entre = (a, b) => (b - a) / 864e5, afloja = d => d < 28 ? .7 : d < 56 ? .5 : 0;  // tras 2 semanas sin correr se vuelve al 70 %; tras 4, al 50 %; tras 8, de cero
function tope() {  // la próxima larga: 10 % sobre la mayor del último mes, o menos si vuelves de una pausa
  const R = hechas().map(s => ({t: s.empieza, km: kmDe(s)})).filter(x => x.km), u = R.at(-1); if (!u) return 0;
  const may = L => { const z = L.at(-1)?.t; return Math.max(0, ...L.filter(x => entre(x.t, z) < 30).map(x => x.km)); }, baja = k => Math.floor(k * 10 + 1e-6) / 10, ya = entre(u.t, AHORA()); let j = 0; R.forEach((x, i) => { if (i && entre(R[i - 1].t, x.t) >= PAUSA) j = i; });
  const racha = Math.floor(may(R.slice(j)) * 11) / 10, antes = j ? baja(may(R.slice(0, j)) * afloja(entre(R[j - 1].t, R[j].t))) : 0;
  return Math.min(mejorKm() >= metaKm() ? Math.round(metaKm() * .8) : metaKm(), ya >= PAUSA ? baja(may(R.slice(j)) * afloja(ya)) : Math.max(racha, antes));
}
const metaKm = () => g.plan?.metas?.Correr || 1e9, mejorKm = () => Math.max(0, ...hechas().map(kmDe)), DES = n => g.plan?.despues?.[n] || [];
const minDe = s => s.ejercicios.reduce((a, e) => a + (e.seg || 0), 0) / 60, logra = (s, x) => kmDe(s) >= x.km && minDe(s) / kmDe(s) * x.km <= x.min, sigue = () => DES('Correr').find(x => !hechas().some(s => logra(s, x))), enMin = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
const mantiene = (d, luego) => { const x = MAPA() && sem(enD(d)) % 5 === 4 && (luego || !vuelta()) && sigue(); return x ? {larga: x.km, busca: x.min} : {larga: corta(luego ? Math.round(metaKm() * .8) : Math.min(tope() || 1e9, Math.round(metaKm() * .8)), d)}; };
const sinEntrenar = () => { const u = hechas().at(-1); return u ? Math.floor(entre(new Date(u.empieza).setHours(12, 0, 0, 0), new Date(AHORA()).setHours(12, 0, 0, 0)) + .01) : 0; };
const vuelta = () => { const R = hechas().filter(s => s.ejercicios.some(e => e.seg)).map(s => s.empieza); if (!R.length) return 0; if (entre(R.at(-1), AHORA()) >= PAUSA) return 2; let j = 0; R.forEach((t, i) => { if (i && entre(R[i - 1], t) >= PAUSA) j = i; }); return j ? Math.max(0, 2 - (R.length - j)) : 0; };  // carreras suaves que faltan al volver
const baja = (kg, inc) => Math.max(0, Math.floor(kg / inc + 1e-9) * inc);
// ---- el mapa: bloques de 5 semanas, la quinta de descarga (mitad de series, sin fuertes, larga corta) ----
const MAPA = () => g.plan?.mapa, enD = d => AHORA() + d * 864e5, lunes = t => { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
const cal = t => Math.max(1, Math.round((lunes(t) - new Date(MAPA().inicio + 'T12:00')) / 6048e5) + 1); let hueco = null;
function vacias() {  // semanas ya pasadas sin ninguna sesión: el plan las salta y todo se corre
  const c = cal(AHORA()), k = `${c}|${Object.keys(g.sesiones).length}`; if (hueco && hueco.k === k && hueco.s === g.sesiones) return hueco.V;
  const S = new Set(hechas().map(s => cal(s.empieza))), V = []; for (let i = 1; i < c; i++) if (!S.has(i)) V.push(i); hueco = {k, s: g.sesiones, V}; Promise.resolve().then(() => { hueco = null; }); return V;
}
const sem = t => { const c = cal(t); return Math.max(1, c - vacias().filter(v => v < c).length); }, bloq = t => MAPA().bloques[Math.min(MAPA().bloques.length - 1, Math.floor((sem(t) - 1) / 5))];
const descarga = t => !!MAPA() && sem(t) % 5 === 0, gymSem = t => bloq(t).gym[(sem(t) - 1) % 5], esGym = s => s.dia === 'A' || s.dia === 'B';
function conGym(X) {  // reparte el gym de cada semana en días que no son de larga, con un día libre en medio
  if (!MAPA()) return X; const H = hechas().filter(esGym), u = H.at(-1), n = {}; let ult = u ? -Math.round((new Date().setHours(12, 0, 0, 0) - new Date(u.empieza).setHours(12, 0, 0, 0)) / 864e5) : -99, sig = u?.dia === 'A' ? 'B' : 'A'; H.forEach(s => { const w = sem(s.empieza); n[w] = (n[w] || 0) + 1; });
  return X.map(x => { const w = sem(enD(x.d)); if (x.tc === 'lar' || (n[w] || 0) >= gymSem(enD(x.d)) || x.d - ult < 2) return x; const y = {...x, gym: sig}; sig = sig === 'A' ? 'B' : 'A'; n[w] = (n[w] || 0) + 1; ult = x.d; return y; });
}
// Un ejercicio con programa: la prueba de máximo dice en cuál entras; cada día cumplido pasa al siguiente y, al acabar, otra prueba.
const PROG = n => g.plan?.programas?.[n], corto = m => Array.from({length: 6}, (_, q) => [.45, .6, .45, .45, .55].map(f => Math.max(1, Math.round(m * (f + .03 * q)))));  // corto: si tu máximo no llega al primer programa
const faltan = (t, dias) => { const d = x => new Date(x).setHours(12, 0, 0, 0); return t ? Math.max(0, dias - Math.round((d(AHORA()) - d(t)) / 864e5)) : 0; };
function programa(n, L = hechas()) {
  const P = PROG(n); let r = {marca: 0, ultima: 0, dias: null, i: 0, p: 0, dura: false, falla: 0, desde: 0, van: 0, logros: []};
  for (const s of L) {
    const e = s.ejercicios.find(x => x.n === n && x.series.length); if (!e) continue; const hubo = r.ultima ? entre(r.ultima, s.empieza) : 0; if (!e.prueba && hubo >= PAUSA) r.i = Math.max(0, r.i - 1); r.ultima = s.empieza; r.dura = false; if (!e.prueba && descarga(s.empieza)) continue;  // la descarga no avanza ni cuenta como falla
    if (e.prueba) { const m = e.series[0].reps, k = P.filter(x => m >= x.desde).at(-1); r = {...r, marca: m, dias: k?.dias || corto(m), p: k?.p || 0, i: 0, falla: 0}; continue; }
    const D = s.dia === 'M' ? null : r.dias?.[r.i]; if (!D) continue; r.dura = (r.i + 1) % 3 === 0; r.desde ||= s.empieza;
    if (D.every((x, j) => e.series[j]?.reps >= x)) { r.i++; r.van++; r.falla = 0; if (r.i % 3 === 0) r.logros.push({p: r.p, i: r.i, d: D, s}); } else r.falla++;
  }
  if (r.ultima && entre(r.ultima, AHORA()) >= PAUSA) r.i = Math.max(0, r.i - 1);  // vuelves un día atrás; con 21, otra prueba
  return {...r, prueba: !r.dias?.[r.i] || r.falla > 2 || AHORA() - r.ultima >= 21 * 864e5};
}
// Días que faltan para repetirlo: 2 entre sesiones, 3 tras las más duras; correr, no dos veces el mismo día.
const descansa = e => { if (corre(e)) return faltan(hechas().filter(s => s.ejercicios.some(x => x.seg)).at(-1)?.empieza, 1); if (!PROG(e.n)) return 0; const r = programa(e.n); return faltan(r.ultima, r.dura && !SEM() ? 3 : 2); };
// Días fijos (`semana` en el plan): lunes es 0. Sin ellos, un día sí y uno no.
const SEM = () => g.plan?.semana, diaDe = t => (new Date(t).getDay() + 6) % 7, esDia = d => !SEM() || iso(enD(d)) >= (SEM().desde || '') && SEM().dias.includes(diaDe(enD(d))), sigDia = d => { for (let k = d; k < d + 400; k++) if (esDia(k)) return k; return d; };
const cuandoToca = x => { const d = sigDia(x); return d < 7 ? cuandoEs(d) : `el ${dm(new Date(enD(d)))}`; }, cuandoEs = d => d === 1 ? 'mañana' : 'el ' + new Date(AHORA() + d * 864e5).toLocaleDateString('es', {weekday: 'long'});
// La carrera larga: una por semana, un 10 % más que la mayor del último mes.
const proxLarga = () => { const L = hechas().filter(s => s.ejercicios.some(x => x.seg)), u = L.filter(s => s.ejercicios.some(x => x.larga)).at(-1) || L.find(s => AHORA() - s.empieza < 30 * 864e5) || L.at(-1); return u && tope() ? {km: tope(), dias: faltan(u.empieza, 6)} : null; };
const larga = () => { const p = proxLarga(); return p && !p.dias ? p.km : 0; };
// Tipos de carrera. El plan trae dos filas (suaves y fuertes) y la app elige: larga si ya pasó una semana, y nunca dos fuertes en días seguidos.
const mts = m => m < 1000 ? `${m} m` : `${num(m / 1000)} km`, TROTE = {200: '1 min', 400: '90 s', 800: '2 min', 1000: '2 min y medio'}, porVez = x => x.r ? {r: x.r, m: x.m} : {};  // r veces m metros
const TC = {
  rec: ['Recuperación', () => 'Muy suave, para soltar las piernas.'], sua: ['Suave', () => 'A un ritmo en el que puedas conversar.'],
  spr: ['Sprints', (m, x) => `10 min suave y unos trotes cada vez más rápidos. Después ${x?.r || 6} veces: ${x?.m || 100} m rápido, sin llegar a tu tope, y vuelve caminando. Cierra con 5 min suave.`],
  int: ['Intervalos', (m, x) => x?.r ? `10 min suave. Después ${x.r} veces: ${mts(x.m)} fuerte y ${TROTE[x.m] || '2 min'} trotando. Cierra con 5 min suave.` : `8 min suave. Después ${Math.max(3, Math.round((m - 13) / 2))} veces: 1 min fuerte y 1 min suave. Cierra con 5 min suave.`],
  cue: ['Cuestas', m => `8 min suave. Después ${Math.max(3, Math.round((m - 13) / 3))} veces: 1 min fuerte en subida y baja trotando. Cierra con 5 min suave.`],
  tem: ['Tempo', () => '10 min suave. Después sostén un ritmo exigente en el que solo te salgan frases cortas. Cierra con 5 min suave.'],
  lar: ['Larga', () => 'Despacio, de principio a fin. Lo que cuenta es la distancia.'], tes: ['Prueba de 5 km', () => '10 min suave y después 5 km al mejor ritmo que puedas sostener.'],
}, FUE = ['spr', 'int', 'cue', 'tem', 'tes', 'lar'], CAR = () => g.plan?.carreras;
const corridas = () => hechas().flatMap(s => s.ejercicios.filter(x => x.seg).map(x => ({t: x.tc || (x.larga ? 'lar' : 'sua'), cuando: s.empieza})));
const tipoQue = (van, ultima, cansa, larga) => larga && !cansa ? 'lar' : van < 3 || FUE.includes(ultima) ? 'facil' : 'dura';
const turnoDe = (F, k) => k < F.length ? k : F.length - Math.min(10, F.length) + (k - F.length) % 10 % F.length;  // al acabar la lista se repiten las últimas 10
const tocaLarga = (d, falta) => SEM()?.larga === undefined ? d >= falta : diaDe(enD(d)) === SEM().larga && d >= falta - 2;  // con días fijos, la larga tiene el suyo
const corta = (km, d) => descarga(enD(d)) ? Math.max(1, Math.round(km * 6.4) / 10) : km;  // 70 % de la última larga
function carrera(t) {  // sin tipo, elige la que toca
  const C = CAR(), R = corridas(), u = R.at(-1), F = sigDia(faltan(u?.cuando, 1)), cansa = u && FUE.includes(u.t) && faltan(u.cuando, 2) > F, p = proxLarga();
  if (!t) t = vuelta() ? 'facil' : tipoQue(R.length, u?.t, cansa, p && tocaLarga(F, p.dias)); if (t === 'dura' && descarga(enD(F))) t = 'facil';
  if (t === 'lar') return {tc: t, ...(mejorKm() >= metaKm() ? mantiene(F) : {larga: corta(p?.km || tope() || 3, F)})};
  const fila = t === 'facil' || t === 'rec' || t === 'sua' ? C.suaves : C.fuertes, k = R.filter(x => x.t !== 'lar' && FUE.includes(x.t) === (fila === C.fuertes)).length, resto = fila.slice(turnoDe(fila, k));
  const x = t === 'facil' || t === 'dura' ? resto[0] : resto.find(x => x.t === t) || fila.filter(x => x.t === t).at(-1) || {t, min: 25, ...(t === 'spr' ? {r: 6, m: 100} : {})};
  return {tc: x.t, ...(x.km ? {meta5: Math.min(x.km, tope() || x.km)} : {min: x.min}), ...porVez(x)};
}
const cuanto = x => x.r ? `${x.r} × ${mts(x.m)}` : x.larga || x.meta5 ? `${num(x.larga || x.meta5)} km${x.busca ? ` en ${enMin(x.busca)}` : ''}` : `${x.min} min`, queCorre = x => `${TC[x.tc][0].toLowerCase()}, ${cuanto(x)}`, guia = e => e.busca ? `Hoy buscas ${num(e.larga)} km en ${enMin(e.busca)}. Calienta caminando y sal más lento de lo que quisieras.` : TC[e.tc][1](e.min || 30, e);
const CTC = {spr: 'Sprint', rec: 'Recup', sua: 'Suave', int: 'Interv', cue: 'Cuestas', tem: 'Tempo', lar: 'Larga', tes: 'Prueba'};
// Lo que toca hoy en un ejercicio, según la última vez: subir, repetir o bajar.
function sugiere(e, dia, L = hechas()) {
  const x = normal(e, dia, L); if (!descarga(AHORA()) || dia === 'M' || corre(e) || e.segundos) return x;
  if (PROG(e.n)) { const r = programa(e.n, L); if (!r.marca) return x; const m = x.metas ? x.metas.slice(0, Math.ceil(x.metas.length / 2)) : Array(3).fill(Math.max(1, Math.floor(r.marca / 2))); return {series: m.length, kg: 0, reps: m[0], metas: m, por: 'Descarga: menos series'}; }
  return {...x, series: Math.ceil(x.series / 2), kg: baja(x.kg * .9, e.inc), por: 'Descarga: menos series y menos peso'};
}
function normal(e, dia, L) {
  if (corre(e) && CAR() && dia !== 'M') return {series: 1, kg: 0, reps: 0, por: '', larga: 0, ...carrera()};
  if (corre(e)) return {series: 1, kg: 0, reps: 0, por: '', larga: e.larga && dia !== 'M' ? larga() : 0};
  if (PROG(e.n)) {
    const r = programa(e.n, L), D = r.dias?.[r.i]; if (dia === 'M') return {series: e.series, kg: 0, reps: Math.max(3, Math.floor(r.marca / 2)), por: r.marca ? 'La mitad de tu máximo' : 'Suaves'};
    return r.prueba ? {series: 1, kg: 0, reps: 0, por: '', prueba: true} : {series: D.length, kg: 0, reps: D[0], metas: D, por: `${r.p ? `Programa ${r.p}, día` : 'Día'} ${r.i + 1} de ${r.dias.length}`};
  }
  if (e.segundos) return {series: e.series, kg: 0, reps: e.segundos, por: ''};
  const mias = L.filter(s => s.dia === dia).length, suave = 'AB'.includes(dia) && mias < 2, MAX = e.max || 12, series = suave ? Math.min(2, e.series) : e.series;
  const u = L.filter(s => !descarga(s.empieza) && s.ejercicios.some(x => x.n === e.n && x.series.length)).at(-1), S = u?.ejercicios.find(x => x.n === e.n).series;
  if (!u) return {series, kg: baja(e.base * .6, e.inc), reps: e.corporal ? 6 : 10, por: e.corporal ? 'Para empezar. Si tu máximo de hoy es menos de 8, haz la mitad' : 'Para retomar: cerca del 60 % de tu peso anterior'};
  const kg = Math.max(...S.map(x => x.kg)), peor = Math.min(...S.map(x => x.reps)), pausa = (AHORA() - u.termina) / 864e5;
  if (pausa >= 21 && !e.corporal) return {series, kg: baja(kg * .9, e.inc), reps: 8, por: `Pasaron ${Math.round(pausa / 7)} semanas: bajo un poco`};
  if (peor >= MAX) { const salto = kg < e.base * .8 ? Math.max(e.inc, baja(e.base * .1, e.inc)) : e.inc; return {series, kg: kg + salto, reps: 8, por: `Sube ${num(salto)} kg: hiciste ${MAX} en todas`}; }
  if (peor < MIN && kg > 0) return {series, kg: Math.max(0, kg - Math.max(e.inc, baja(kg * .05, e.inc))), reps: 8, por: `Baja un poco: alguna serie quedó en ${peor}`};
  return {series, kg, reps: Math.min(MAX, peor + 1), por: e.corporal ? 'Una más que la última vez, si salió cómoda' : 'Mismo peso, una repetición más'};
}
const peso = (e, kg) => e.segundos ? '' : kg ? `${num(kg)} kg` : e.corporal ? 'tu peso' : 'sin peso';
const linea = (e, x) => x?.prueba ? 'prueba de máximo' : x?.metas ? x.metas.join('-') : x?.tc ? queCorre(x) : corre(e) && x?.larga ? `larga: ${num(x.larga)} km suaves` : corre(e) ? `${e.min} min suaves${tope() ? `, hasta ${num(tope())} km` : ''}` : e.segundos ? `${x.series} × ${x.reps} s` : `${x.series} × ${x.reps}, ${peso(e, x.kg)}`;
// En qué momento del día va cada disciplina: lo dice el plan y se cambia con un toque. Mañana y tarde son dos sesiones.
const MOM = {m: 'En la mañana', t: 'En la tarde', n: 'En la noche'}, momDe = x => +x.slice(0, 2) < 12 ? 'm' : +x.slice(0, 2) < 19 ? 't' : 'n';
const horasDe = t => SEM()?.horas?.[diaDe(t)] || {}, HOR = (t = AHORA()) => g.plan?.horario && {Running: 'm', Calistenia: 't', Pesas: 't', ...g.plan.horario, ...Object.fromEntries(Object.entries(horasDe(t)).map(([c, x]) => [c, momDe(x)])), ...g.horario};
const cuandoVa = (c, t = AHORA()) => { const x = horasDe(t)[c]; return x && momDe(x) === HOR(t)[c] ? x.replace(/^0/, '') : ''; };
const clase = (e, d) => corre(e) ? 'Running' : d === 'R' ? 'Calistenia' : 'Pesas', momento = (e, d) => HOR()[clase(e, d)], ahorita = () => { const x = new Date(AHORA()).getHours(); return x < 12 ? 'm' : x < 19 ? 't' : 'n'; };
function bloques(E, F, d) {  // lo de hoy por disciplina, en orden: por momento y, si coinciden, primero la fuerza
  const T = [...new Set(E.map(e => clase(e, d)))].map(c => ({c, m: HOR()[c], L: E.map((e, i) => [e, F[i]]).filter(([e]) => clase(e, d) === c)})), falta = b => b.L.some(([e, f]) => !e.opcional && !f);
  T.sort((a, b) => 'mtn'.indexOf(a.m) - 'mtn'.indexOf(b.m) || (a.c === 'Running') - (b.c === 'Running')); const V = T.filter(falta), ya = V.filter(b => 'mtn'.indexOf(b.m) <= 'mtn'.indexOf(ahorita())).at(-1) || V[0] || T[0];
  return {T, ya: ya.m, momentos: [...new Set(V.map(b => b.m))], van: V};
}
// ---- el dibujo de la app: el cielo sigue la hora y la semana es la subida a la cima ----
const CIE = {m: ['#1b3a63', '#336089', '#ffcf9e', '#4a6f92', '#2c4768'], t: ['#2a1f52', '#8a4a8c', '#f58a6c', '#8d4877', '#4b2c62'], n: ['#0c0f2b', '#262c62', '#6a5c9c', '#3b3a72', '#252450']};
const curva = P => P.slice(1).map((b, i) => { const a = P[i], z = P[i - 1] || a, w = P[i + 2] || b, f = x => x.toFixed(1); return `C${f(a[0] + (b[0] - z[0]) / 6)} ${f(a[1] + (b[1] - z[1]) / 6)} ${f(b[0] - (w[0] - a[0]) / 6)} ${f(b[1] - (w[1] - a[1]) / 6)} ${b[0]} ${b[1]}`; });
const cerro = (y, a, k, f, c) => { let d = 'M0 250'; for (let x = 0; x <= 780; x += 10) { const q = x / 390 * 2 * Math.PI; d += `L${x} ${(y - a * (Math.sin(q * k + f) * .6 + Math.sin(q * (2 * k + 1) + f * 2) * .3)).toFixed(1)}`; } return `<path d="${d}L780 250Z" fill="${c}"/>`; };  // se repite cada 390: puede correr sin fin
const astro = () => { const H = new Date(AHORA()), t = H.getHours() + H.getMinutes() / 60, n = ahorita() === 'n' || t < 5, f = n ? .72 : Math.min(1, Math.max(0, (t - 6) / 13)), x = 60 + 270 * f, y = 96 - 26 * Math.sin(Math.PI * f); return `<defs><radialGradient id="luz"><stop offset="0" stop-color="#fff1d2" stop-opacity=".75"/><stop offset=".35" stop-color="#ffd9a8" stop-opacity=".35"/><stop offset="1" stop-color="#ffd9a8" stop-opacity="0"/></radialGradient></defs>` + (n ? `<circle cx="${x + 2}" cy="70" r="70" fill="url(#luz)" opacity=".5"/>${[[36, 62], [88, 84], [146, 54], [188, 78], [326, 48], [364, 82]].map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="${i % 2 ? 1 : 1.6}" fill="#fff" opacity=".7"/>`).join('')}<path d="M${x} 48a22 22 0 1 0 22 30a18 18 0 0 1-22-30Z" fill="#f4ecd2"/>` : `<circle cx="${x}" cy="${y}" r="96" fill="url(#luz)"/><circle class="sol" cx="${x}" cy="${y}" r="24" fill="#fff6e0"/>`); };
const cieloDe = () => CIE[new Date(AHORA()).getHours() < 5 ? 'n' : ahorita()], pinCielo = C => `background:linear-gradient(${C[0]},${C[1]} 48%,${C[2]} 88%)`;
function cumbre(tit, sub) {
  const C = cieloDe(), l = lunes(AHORA()), hoy = diaDe(AHORA()), D = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(l); d.setDate(d.getDate() + i); return {i, si: hechas().some(s => mismo(s.empieza, d)), toca: SEM() && iso(d) >= (SEM().desde || '') && SEM().dias.includes(i)}; }), P = [182, 170, 174, 150, 142, 118, 92].map((y, i) => [36 + i * 53, y]), T = curva([[-60, 206], ...P, [450, 140]]), n = D.filter(d => d.si).length;
  return `<header class="cum" style="${pinCielo(C)}"><svg viewBox="0 0 390 250" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Esta semana: ${n} ${n === 1 ? 'día entrenado' : 'días entrenados'}">${astro()}${cerro(120, 34, 1, 2.2, C[3])}${cerro(160, 26, 2, .6, C[4])}<path d="M-60 206${T.join('')}V260H-60Z" class="mon"/><path d="M${P[0]}${T.slice(1, 7).join('')}" class="ru0"/>${hoy ? `<path d="M${P[0]}${T.slice(1, hoy + 1).join('')}" class="ru1" pathLength="1"/>` : ''}${D.map(d => { const [x, y] = P[d.i], es = d.i === hoy; return `<g transform="translate(${x} ${y})">${es ? '<circle r="17" class="pul"/>' : ''}<circle r="${d.si || es ? 11 : d.toca ? 8 : 4}" class="${d.si ? 'si' : es ? 'es' : d.toca ? 'to' : 'na'}"/>${d.si ? '<path d="M-4.5 0L-1 3.5L5-3.5" class="chk"/>' : ''}<text y="31" class="${es ? 'es' : ''}">${'LMMJVSD'[d.i]}</text></g>`; }).join('')}</svg><h1 tabindex="-1">${tit}</h1><p>${sub}</p></header>`;
}
const cla = (e, d) => corre(e) ? 'co' : e.n === 'Fondos' && d === 'R' ? 'op' : d === 'R' ? 'do' : d === 'M' ? 'pr' : 'gy';
const DIB = {spr: [.25, 1, .15, 1, .15, 1, .15, 1, .15, 1, .25], rec: [.25, .3, .25], sua: [.4, .45, .45, .45, .4], int: [.3, 1, .35, 1, .35, 1, .35, 1, .3], cue: [.3, .6, .35, .75, .35, .9, .35, 1, .3], tem: [.3, .75, .8, .8, .75, .3], lar: [.4, .5, .5, .55, .55, .55, .5, .5, .4], tes: [.3, .9, .95, 1, 1]};
const barras = (V, c = '') => `<i class="dib ${c}" aria-hidden="true">${V.map((v, i) => `<u style="height:${Math.round(v * 100)}%;--i:${i}"></u>`).join('')}</i>`, porRep = (R, top = Math.max(...R)) => barras(R.map(x => Math.max(.12, x / top)));
const dibujo = (e, x) => x.prueba ? barras([.3, .45, .65, 1]) : x.metas ? porRep(x.metas) : corre(e) ? barras(DIB[x.tc || (x.larga ? 'lar' : 'sua')] || DIB.sua, 'jun') : barras(Array(Math.min(8, x.series || 3)).fill(.75));
const ICO = {Running: '<circle cx="15" cy="4.5" r="2"/><path d="M8 9.500l4-2 3 3.500 3.500.5M12 7.500L10 13l3.500 3-1 5.500M10 13l-1.500 4H4.500"/>', Calistenia: '<path d="M3 3.500h18M8 3.500l2.500 7M16 3.500l-2.500 7M12 11v5.500l-2 4.500M12 16.500l2 4.500"/><circle cx="12" cy="7" r="1.800"/>', Pesas: '<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/>', hoy: '<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.500 9.500l2 2M19.500 9.500l-2 2"/>', plan: '<path d="M2.500 19L9 7l4 7 2.500-4 6 9z"/>', progreso: '<path d="M5 20v-6M12 20V4M19 20v-10"/>'}, icono = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
const M = {
  hoy() {
    if (fin) return pFin(); if (g.activa) return pActiva();
    if (!g.plan) return '<h1 tabindex="-1">Entreno</h1><p class="m">Conéctate una vez a tu PC para traer tu rutina.</p>';
    const d = elige || toca(), E = g.plan.dias[d], otro = MAPA() ? (d !== 'R' ? 'R' : gymSem(AHORA()) ? conGym([{d: 0}])[0].gym || (hechas().filter(esGym).at(-1)?.dia === 'A' ? 'B' : 'A') : null) : turno().find(x => x !== d), F = E.map(descansa), van = E.filter((e, i) => !e.opcional && !F[i]), todo = E.every((e, i) => e.opcional || !F[i]) || (MAPA() && d !== 'R' && van.length > 0);
    const libre = !elige && !esDia(0), tit = libre ? 'Hoy descansa' : todo ? `Hoy toca ${h(nom(d))}` : van.length ? `Hoy toca ${h(van.map(e => e.n.toLowerCase()).join(' y '))}` : 'Hoy descansa', prueba = van.some(e => sugiere(e, d).prueba), Z = !libre && d !== 'M' && HOR() ? bloques(E, F, d) : null, NB = {Running: 'running', Calistenia: 'calistenia', Pesas: 'las pesas'};
    const fila = (e, f) => `<div class="fi ej ${cla(e, d)} ${f ? 'off' : ''}">${dibujo(e, sugiere(e, d))}<b>${h(e.n)}</b><span>${f ? `${Z && hechas().some(s => mismo(s.empieza, AHORA()) && s.ejercicios.some(x => x.n === e.n && hizo(x))) ? 'hecho hoy, sigue' : 'descansa, toca'} ${cuandoToca(f)}` : linea(e, sugiere(e, d))}${e.opcional ? '<br>opcional' : ''}</span></div>`, otroMom = Z && Z.momentos.find(m => m !== Z.ya), de = m => Z.van.filter(b => b.m === m).map(b => NB[b.c]).join(' y ');
    return `${cumbre(tit, libre ? `Te toca ${cuandoToca(0)}.` : van.length && sinEntrenar() >= PAUSA ? 'Volviste, y eso es lo que cuenta. Hoy empiezas más suave.' : descarga(AHORA()) && van.length ? 'Semana de descarga: menos y más suave, para recuperarte.' : prueba ? 'Hoy mides tu máximo: con ese número se arma tu programa.' : !todo ? van.length ? 'Lo demás todavía se recupera.' : 'Ya hiciste lo que tocaba. El descanso también cuenta.' : Z && Z.momentos.length > 1 ? `${Z.momentos.map(m => `${MOM[m]}, ${de(m)}`).join('. ').replace(/\. En/, '; en')}.` : MAPA() && d !== 'R' && d !== 'M' ? 'Primero las pesas, después corres.' : {A: 'Sentadilla, jalón, press y femoral.', B: 'Peso muerto, remo, fondos y prensa.', M: 'Un poco también cuenta.', R: 'Primero las dominadas, después corres.'}[d])}
<button class="pri" data-a="empieza" data-id="${d}${Z && van.length ? `:${Z.ya}` : ''}">${van.length && !libre ? `Empezar${otroMom ? ` con ${de(Z.ya)}` : ''}` : 'Entrenar igual'}</button>${otroMom ? `<button class="seg" data-a="empieza" data-id="${d}:${otroMom}">Empezar con ${de(otroMom)}</button>` : ''}${d === 'M' ? '' : '<button class="seg" data-a="empieza" data-id="M">Hoy solo tengo 10 minutos</button>'}
<h2>${libre ? 'Lo que sigue' : 'Lo que harás'}${van.length ? `, ${unos(E.reduce((a, e, i) => a + (e.opcional || F[i] ? 0 : dura(e, sugiere(e, d))), 0))}` : ''}</h2>${Z ? Z.T.map(b => `<div class="mom ${{Running: 'co', Calistenia: 'do', Pesas: 'gy'}[b.c]}">${icono(b.c)}<h3>${b.c}</h3><button data-a="hora" data-id="${b.c}" aria-label="${b.c}: ${MOM[b.m].toLowerCase()}. Cambiar">${MOM[b.m]}${cuandoVa(b.c) ? `, ${cuandoVa(b.c)}` : ''}</button></div><div class="car">${b.L.map(x => fila(...x)).join('')}</div>`).join('') : `<div class="car">${E.map((e, i) => fila(e, F[i])).join('')}</div>`}${otro ? `<p style="margin-top:8px"><button class="lk" data-a="cambia" data-id="${otro}">Hacer ${h(nom(otro))}</button></p>` : ''}`;
  },
  plan() { if (MAPA()) return `<h1 tabindex="-1">Tu plan</h1>${mapa()}`; const C = Object.entries(g.plan?.metas || {}).map(([n, m]) => camino(n, m)).sort((a, b) => a.includes(', opcional</h2>') - b.includes(', opcional</h2>')).join(''); return `<h1 tabindex="-1">Tu plan</h1>${C ? '<h2>Tus metas</h2>' + C : '<p class="m">Aún no hay metas en tu rutina.</p>'}`; },
  progreso() {
    const L = hechas(); if (!L.length) return `<h1 tabindex="-1">Progreso</h1>${pReloj()}${pRutas(L)}<h2>Sesiones</h2><p class="m">Aquí saldrán cuando termines la primera.</p>`;
    const lun = t => { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; }, l0 = lun(AHORA());
    const W = Array.from({length: 8}, (_, i) => { const d = new Date(l0); d.setDate(d.getDate() - 7 * (7 - i)); const k = iso(d), S = L.filter(s => iso(lun(s.empieza)) === k); return {k, n: S.length, m: S.reduce((a, s) => a + mins(s), 0)}; }), top = Math.max(60, ...W.map(w => w.m));
    const N = {}; L.forEach(s => s.ejercicios.forEach(e => { if (e.series.length && e.n !== 'Cuerda' && !PROG(e.n)) (N[e.n] ||= []).push(e.series.reduce((a, x) => x.kg > a.kg || x.kg === a.kg && x.reps > a.reps ? x : a)); }));
    const cu = x => x.kg ? `${num(x.kg)} kg × ${x.reps}` : `${x.reps} seguidas`;
    return `<h1 tabindex="-1">Progreso</h1>${pReloj()}<h2>Minutos por semana</h2><div class="bar">${W.map(w => `<div class="${w.m ? '' : 'c'}">${w.m || ''}<i style="height:${w.m / top * 70}%"></i>${+w.k.slice(8)}/${+w.k.slice(5, 7)}</div>`).join('')}</div>
${Object.keys(N).length ? `<h2>Tu mejor serie, de la primera vez a la última</h2><div class="car">${Object.entries(N).map(([n, S]) => `<div class="fi"><b>${h(n)}</b><span>${S.length > 1 ? cu(S[0]) + ' → ' : ''}${cu(S.at(-1))}</span></div>`).join('')}</div>` : ''}
${Object.keys(g.plan?.programas || {}).map(n => [n, L.filter(s => s.ejercicios.some(e => e.n === n && e.series.length)).slice(-5).reverse()]).filter(x => x[1].length).map(([n, S], i) => `${i ? '' : '<h2>Calistenia, tus últimas series</h2>'}<div class="car cal ${n === 'Fondos' ? 'op' : 'do'}"><p><b>${h(n)}</b></p>${S.map(s => { const e = s.ejercicios.find(e => e.n === n); return `<div class="fi"><b>${dm(new Date(s.empieza))}</b>${e.prueba ? '' : porRep(e.series.map(x => x.reps))}<span>${e.prueba ? `máximo: ${e.series[0].reps}` : e.series.map(x => x.reps).join('-')}</span></div>`; }).join('')}</div>`).join('')}
${(R => R.length ? `<h2>Running, tus últimas carreras</h2><div class="car cal co">${R.map(s => { const e = s.ejercicios.find(e => e.seg), k = kmDe(s), r = k ? Math.round(e.seg / k) : 0; return `<div class="fi">${barras(DIB[e.tc || (e.larga ? 'lar' : 'sua')], 'jun')}<b>${CAR() ? TC[e.tc || (e.larga ? 'lar' : 'sua')][0] + (e.r ? ` ${cuanto(e)}` : '') : 'Correr'}<small>${dm(new Date(s.empieza))}, ${e.hora || hm(s.empieza)}</small></b><span>${Math.max(1, Math.round(e.seg / 60))} min${k ? `, ${num(k)} km<br>${reloj(r)} por km` : ''}</span></div>`; }).join('')}</div>` : '')(L.filter(s => s.ejercicios.some(e => e.seg)).slice(-5).reverse())}
${pLugares()}${pRutas(L)}<h2>Sesiones</h2><div class="car">${L.slice().reverse().map(s => `<div class="fi"><b>${new Date(s.empieza).toLocaleDateString('es', {weekday: 'short', day: 'numeric', month: 'short'})}</b><span>${s.dia === 'R' ? '' : h(nom(s.dia)) + ', '}${mins(s)} min${kmDe(s) ? `, ${num(kmDe(s))} km` : ''}${s.reloj?.kcal ? `<br>unas ${s.reloj.kcal} kcal, según tu reloj` : ''}${s.donde?.n && conSeries(s) ? `<br>${h(s.donde.n)}` : ''}${g.sucias.includes(s.id) ? '<br>por sincronizar' : ''}</span><button class="lk s" data-a="borra" data-id="${h(s.id)}">Quitar</button></div>`).join('')}</div>`;
  },
};
const cuando = t => { const m = Math.round((AHORA() - t) / 60000); return m < 2 ? 'hace un momento' : m < 60 ? `hace ${m} min` : iso(t) === iso(AHORA()) ? `hoy a las ${hm(t)}` : new Date(t).toLocaleString('es', {weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}); };
// lo último de cada cosa, los últimos 7 días y, si hay al menos 3 días previos, tu promedio para comparar
const uni = (v, u) => `${v}<small> ${u}</small>`, horas = m => `${uni(Math.floor(m / 60), 'h')} ${uni(m % 60, 'min')}`, miles = v => v.toLocaleString('es', {useGrouping: 'always'});
const MED = [['pasos', 'Pasos', miles], ['kcal', 'Calorías activas', v => uni(miles(v), 'kcal')], ['metros', 'Distancia', v => uni(num(Math.round(v / 100) / 10), 'km')], ['sueno', 'Sueño', horas], ['ritmo', 'Ritmo cardíaco'], ['pulso', 'Pulso en reposo', v => uni(v, 'por min')], ['oxigeno', 'Oxígeno', v => uni(v, '%')]];
// cada barra va de [desde] a [hasta]; en el ritmo, del más bajo al más alto del día
const semana = (V, piso) => { const D = Array.from({length: 7}, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 6 + i); const x = V.find(x => x[0] === iso(d)); return {l: 'DLMMJVS'[d.getDay()], a: x && piso ? x[1] : 0, z: x ? x.at(-1) : 0}; }), S = D.filter(x => x.z); if (!S.length) return '';
  const min = piso ? Math.min(...S.map(x => x.a)) - 5 : 0, px = v => Math.round(Math.max(0, v - min) / (Math.max(...S.map(x => x.z)) - min) * 58);
  return `<div class="sem" aria-hidden="true">${D.map(x => `<div class="${x.z ? '' : 'c'}"><i style="height:${x.z ? px(x.z) - px(x.a) : 0}px;margin-bottom:${4 + (x.z ? px(x.a) : 0)}px"></i>${x.l}</div>`).join('')}</div>`; };
const PRI = ['pasos', 'sueno', 'ritmo'];
const tarjetas = si => MED.filter(m => PRI.includes(m[0]) === si).map(([k, n, f]) => { const V = g.cuerpo?.[k] || []; if (!V.length) return ''; const [d, v, alto] = V[0], P = V.slice(1, 8).map(x => x[1]), q = d === iso(AHORA()) ? 'hoy' : new Date(d + 'T12:00').toLocaleDateString('es', {weekday: 'long', day: 'numeric'}), u = g.cuerpo.ritmo_ultimo, r = k === 'ritmo';
  const abajo = r ? `por minuto${u ? `; el último, ${u[1]} a las ${hm(u[0])}` : ''}` : P.length > 2 ? `tu promedio ${f(Math.round(P.reduce((a, x) => a + x, 0) / P.length))}` : '';
  return `<div class="med ${k}"><h2>${n}, ${q}</h2><b>${r ? (v === alto ? v : `${v} a ${alto}`) : f(v)}</b>${abajo ? `<p>${abajo}</p>` : ''}${k === 'pulso' || k === 'oxigeno' ? '' : semana(V, r)}</div>`; }).join('');
// los últimos 7 días completos contra los 7 anteriores; hoy no cuenta porque va a medias
const frase = () => {
  const hace = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return iso(d); }, V = g.cuerpo?.pasos || [], tramo = (a, z) => V.filter(x => x[0] >= hace(a) && x[0] <= hace(z)).map(x => x[1]), A = tramo(7, 1), B = tramo(14, 8);
  if (A.length < 4 || B.length < 4) return '';
  const pro = L => L.reduce((a, x) => a + x, 0) / L.length, dif = Math.round((pro(A) - pro(B)) / 100) * 100;
  return `<p class="fra">${Math.abs(dif) < Math.max(100, pro(B) * .05) ? 'Caminas más o menos lo mismo que la semana anterior.' : `Caminas ${miles(Math.abs(dif))} pasos ${dif > 0 ? 'más' : 'menos'} al día que la semana anterior.`}</p>`;
};
const estado = (bien, t, x) => `<p class="m s est"><i class="pun ${bien ? '' : 'no'}"></i><span><b>${t}</b> ${x}</span></p>`;
const pReloj = () => {
  const viejo = AHORA() - g.visto > 2 * 864e5, T = tarjetas(true), R = tarjetas(false);
  if (g.visto) return `${frase()}${T ? `<div class="meds p">${T}</div>` : ''}${R ? `<button class="lk" data-a="vermas" aria-expanded="${!!mas}">${mas ? 'Ver menos' : 'Ver más del reloj'}</button>${mas ? `<div class="meds">${R}</div>` : ''}` : ''}${viejo ? estado(0, 'Reloj sin noticias', `desde ${cuando(g.visto)}. Abre Tailscale y toca Sincronizar ahora en Life Dashboard.`) : estado(1, 'Reloj conectado', `${cuando(g.visto)}${g.ultimoReloj ? `. Último ejercicio: ${cuando(g.ultimoReloj)}` : ''}`)}`;
  if (g.probado) return estado(0, 'Enlace probado, faltan datos.', 'Toca Sincronizar ahora en Life Dashboard.');
  return g.conecta ? `${estado(0, 'Reloj sin conectar.', 'Si ya lo vinculaste, toca Sincronizar ahora en Life Dashboard.')}<a class="seg enl" href="${h(g.conecta)}">Conectar mi reloj</a>` : '';
};
// ---- tiempos: siempre un rango, del mejor caso (sin fallar) a uno normal (2 sesiones por semana y 1 de cada 4 repetida) ----
const NORMAL = 3.5 * 1.25, paso = i => (i + 1) % 3 ? 2 : 3;
const bloque = (r, dias, i = 0) => { const n = dias.length - i, a = Array.from({length: n}, (_, j) => paso(i + j)).reduce((x, y) => x + y, 0), mio = r.van > 5 ? (r.ultima - r.desde) / 864e5 / (r.van - 1) : 0; const k = MAPA() ? 1.25 : 1; return mio ? [n * mio, n * mio] : [a * k, n * NORMAL * k]; };  // con más de 5 días cumplidos manda tu ritmo
function llegadas(n) {  // [escalón, días en el mejor caso, días en el normal]
  const P = PROG(n), r = programa(n), k = P.findIndex(p => p.p === r.p), R = []; if (!r.marca || k < 0) return R;
  let [a, b] = r.prueba ? [0, 0] : bloque(r, r.dias, r.i); a += descansa({n}); b += descansa({n});
  for (let j = k + 1; j < P.length; j++) { R.push([P[j].desde, a, b]); const [x, y] = bloque(r, P[j].dias); a += x + 2; b += y + NORMAL; }
  return R;
}
const tramo = (a, b) => { const u = b < 63 ? [7, 'semana', 'semanas'] : [30.4, 'mes', 'meses'], x = Math.max(1, Math.round(a / u[0])), y = Math.max(1, Math.round(b / u[0])); return x === y ? `${x === 1 ? (u[1] === 'mes' ? 'un' : 'una') : x} ${u[x === 1 ? 1 : 2]}` : `de ${x} a ${y} ${u[2]}`; };
const ritmo = () => { const R = hechas().filter(s => kmDe(s) && s.ejercicios.some(e => e.seg)).slice(-3).map(s => s.ejercicios.find(e => e.seg).seg / 60 / kmDe(s)).filter(x => x > 3 && x < 15); return R.length ? R.reduce((a, x) => a + x, 0) / R.length : 7; };
const dura = (e, x) => corre(e) ? (x.larga || x.meta5 ? (x.larga || x.meta5) * ritmo() : x.min || e.min) : x.prueba ? 8 : e.segundos ? x.series * (x.reps + e.descanso) / 60 : ((x.metas || Array(x.series).fill(x.reps)).reduce((a, r) => a + r * 3, 0) + (x.series - 1) * e.descanso) / 60;  // 3 s por repetición más los descansos
const unos = m => `unos ${m < 10 ? Math.max(1, Math.round(m)) : Math.round(m / 5) * 5} min`;
// El camino de cada ejercicio: la meta, cuánto falta, la línea con lo que viene y lo que toca.
const escalera = (E, v, u) => { const k = E.findIndex(x => x > v); return `<ol class="esc" aria-label="Escalones">${E.map((x, i) => `<li class="${x <= v ? 'ya' : i === k ? 'aq' : ''}"><i></i>${x}${i === E.length - 1 ? u : ''}</li>`).join('')}</ol>`; };
function proximas(N = 10) {  // las que vienen, si corres un día sí y uno no
  const C = CAR(), R = corridas(), p = proxLarga(), una = carrera(), d0 = sigDia(faltan(R.at(-1)?.cuando, 1)), L = [{...una, d: d0}];
  const vt = vuelta(); let d = d0, larga = p ? p.dias : d + 6, km = p?.km || 0, llego = mejorKm() >= metaKm(), u = una.tc, s = R.filter(x => !FUE.includes(x.t)).length, f = R.filter(x => FUE.includes(x.t) && x.t !== 'lar').length;
  const pasa = t => { if (t === 'lar') { larga = d + 6; if (!descarga(enD(d))) { if (km >= metaKm()) llego = true; km = Math.min(metaKm(), Math.floor((km || 3) * 11) / 10); } } else if (FUE.includes(t)) f++; else s++; };
  pasa(u);
  while (L.length < N) {
    d = SEM() ? sigDia(d + 1) : d + 2; const t0 = L.length < vt ? 'facil' : tipoQue(R.length + L.length, u, false, tocaLarga(d, larga)), t = t0 === 'dura' && descarga(enD(d)) ? 'facil' : t0, x = t === 'lar' ? {tc: t, ...(llego ? mantiene(d, true) : {larga: corta(km || 3, d)})} : (z => ({tc: z.t, min: z.min, ...porVez(z), ...(z.km ? {meta5: Math.min(z.km, km || z.km)} : {})}))((t === 'facil' ? C.suaves : C.fuertes)[turnoDe(t === 'facil' ? C.suaves : C.fuertes, t === 'facil' ? s : f)]);
    L.push({...x, d}); u = x.tc; pasa(u);
  }
  return L;
}
// Lo que viene, si entrenas un día sí y uno no: carreras (con el gym de cada semana) y los días de cada programa.
const agenda = (dias = 14) => CAR() && turno().some(d => g.plan.dias[d].some(corre)) ? conGym([...(corrioHoy() ? [{d: 0, tc: corrioHoy(), ya: true}] : []), ...proximas(dias).filter(x => x.d < dias)]).filter(x => !x.ya || x.gym) : [];
function vienen(n, X) {
  const r = programa(n), P = PROG(n), R = [], F = descansa({n}), tiene = x => g.plan.dias[x.gym || 'R'].some(e => e.n === n); let listo = F, i = r.i, k = P.findIndex(p => p.p === r.p), D = r.prueba ? null : r.dias, largo = D ? D.length : 0;
  for (const x of X.length && F < X[0].d && !SEM() ? [{d: F}, ...X] : X) {
    if (x.d < listo || !tiene(x)) continue; const des = descarga(enD(x.d)) && (r.marca > 0 || R.length > 0), prueba = !des && i >= largo, z = !prueba && D?.[i]; R.push({d: x.d, prueba, des, s: z ? des ? z.slice(0, Math.ceil(z.length / 2)) : z : null}); listo = x.d + (!SEM() && !des && !prueba && (i + 1) % 3 === 0 ? 3 : 2);
    if (prueba) { D = D && k >= 0 ? P[++k]?.dias : null; i = 0; largo = (D || r.dias || P[0].dias).length; } else if (!des) i++;
  }
  return R;
}
function porSeries(n) {  // micrometas de calistenia: las series de cada tercer día, en este programa y los que siguen
  const P = PROG(n), r = programa(n), R = []; if (!r.marca) return R; const f = MAPA() ? 1.25 : 1; let k = P.findIndex(p => p.p === r.p), a = descansa({n}), b = a;
  const pasa = (D, p, i0) => { for (let i = i0; i < D.length; i++) { if ((i + 1) % 3 === 0) R.push({d: D[i], p, i: i + 1, a, b}); a += paso(i) * f; b += NORMAL * f; } a += 2; b += NORMAL; };
  if (!r.prueba) pasa(r.dias, r.p, r.i); else if (r.dias) { a += 2; b += NORMAL; } if (k >= 0) for (k++; k < P.length; k++) pasa(P[k].dias, P[k].p, 0); return R;
}
// ---- el mapa: un nivel por semana, de abajo hacia arriba, con las metas donde calculamos que llegas ----
const escalones = (n, meta) => [...(n === 'Correr' ? [5, 10, 15] : (PROG(n) || []).map(p => p.desde)).filter(x => x < meta), meta], logro = (n, s) => n === 'Correr' ? kmDe(s) : Math.max(0, ...s.ejercicios.filter(e => e.n === n).flatMap(e => e.series.filter(x => !x.kg).map(x => x.reps)));
const chicas = (n, meta) => n === 'Correr' ? [3, 4, 6, 7, 8, 9, 12, 14, 16, 18, 20].filter(x => x < meta) : [];
function kms(meta, E = escalones('Correr', meta)) {  // [km, días en el mejor caso, días en el normal], con 10 % más cada semana
  const p = proxLarga(), R = []; let k = p?.km || 3, t = p?.dias || 0;
  for (const e of E) { while (k < e && t < 700) { k = Math.max(k + .1, Math.floor(k * 11) / 10); t += 7; } R.push([e, t * (MAPA() ? 1.25 : 1), t * (MAPA() ? 1.5 : 4 / 3)]); }
  return R;
}
const TOTAL = () => MAPA().bloques.length * 5, iniSem = w => { const V = vacias(), d = new Date(MAPA().inicio + 'T12:00'); let c = 0; for (let k = 0; k < w;) if (!V.includes(++c)) k++; d.setDate(d.getDate() + 7 * (c - 1)); return d; }, dm = d => d.toLocaleDateString('es', {day: 'numeric', month: 'short'}), may = t => t[0].toUpperCase() + t.slice(1);
function alFinal(n, meta) {  // días hasta la meta; pasado el último programa, supone que sigues subiendo igual
  const P = PROG(n), r = programa(n), u = P.at(-1), sube = P.length > 1 ? (u.desde - P[0].desde) / (P.length - 1) : 5, L = r.marca ? llegadas(n) : [];
  if (!r.marca) { const [a, b] = bloque(r, P[0].dias), k = P.length - 1 + Math.max(0, meta - u.desde) / sube; return [(a + 2) * k, (b + NORMAL) * k]; }
  const [x, y] = bloque(r, u.dias), k = Math.max(0, meta - Math.max(u.desde, r.marca)) / sube, [, a, b] = L.at(-1) || [0, descansa({n}), descansa({n})]; return [a + (x + 2) * k, b + (y + NORMAL) * k];
}
const abreGym = () => { for (let w = 1; w <= TOTAL(); w++) if (MAPA().bloques[Math.floor((w - 1) / 5)].gym[(w - 1) % 5]) return w; return 0; };
function hitosGym(l) {  // su meta son sesiones: se ubican sumando los días de gym de cada semana
  const meta = MAPA().metaGym, ini = abreGym(); if (!meta || !ini) return []; const G = hechas().filter(esGym), hoy = sem(AHORA()), E = [1, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75].filter(x => x < meta).concat(meta), ya = G.filter(s => sem(s.empieza) === hoy).length;
  return E.map(e => { const x = {l, k: 'gy', n: 'Gym', s: e, t: e === 1 ? 'primera sesión de gym' : `${e} sesiones de gym`, meta: e === meta, mi: e !== meta && ![1, 10, 25, 50].includes(e)}, s = G[e - 1]; if (s) return {...x, w: sem(s.empieza), ya: s.empieza, id: s.id};
    let c = G.length, w = hoy; for (; w <= TOTAL(); w++) { c += Math.max(0, MAPA().bloques[Math.floor((w - 1) / 5)].gym[(w - 1) % 5] - (w === hoy ? ya : 0)); if (c >= e) break; } return {...x, w: w > TOTAL() ? Infinity : w, cerrado: e === 1 && hoy < ini}; });
}
function hitos() {  // lo logrado, en su semana real; lo que falta, a medio camino entre el mejor caso y el normal
  const H = [], medio = (a, b) => sem(enD((a + b) / 2)), hoy = sem(AHORA());
  Object.entries(g.plan.metas || {}).sort(([a], [b]) => (b === 'Correr') - (a === 'Correr')).slice(0, 3).forEach(([n, meta], l) => {
    const c = n === 'Correr', k = c ? 'co' : turno().some(d => g.plan.dias[d].some(e => e.n === n && e.opcional)) ? 'op' : 'do', G0 = escalones(n, meta), E = G0.concat(chicas(n, meta)).sort((a, b) => a - b), pon = (e, x) => H.push({l, k, n, s: e, t: c ? `${e} km` : `${e} ${n.toLowerCase()}`, meta: e === meta, mi: !G0.includes(e) && typeof e === 'number', ...x}); let v = 0;
    for (const s of hechas()) { const x = logro(n, s), e = E.filter(e => e > v && e <= x).at(-1); if (e) pon(e, {w: sem(s.empieza), ya: s.empieza, id: s.id}); v = Math.max(v, x); }
    const luego = () => { if (!c) return; let w = H.find(x => x.l === l && x.meta).w; DES(n).forEach(x => { const s = hechas().find(s => logra(s, x)); const z = s ? sem(s.empieza) : Math.max(hoy + 1, w + x.sem); w = Math.max(w, z); H.push({l, k, n, s: x.km, min: x.min, t: `${x.km} km en ${enMin(x.min)}`, meta: false, luego: true, w: z, ...(s ? {ya: s.empieza, id: s.id} : {})}); }); };
    if (v >= meta) return luego(); const sin = !c && PROG(n) && !programa(n).marca; let fin = Infinity;
    if (sin) { pon('?', {w: hoy, t: `Prueba de máximo en ${n.toLowerCase()}`}); const [a, b] = bloque(programa(n), PROG(n)[0].dias); PROG(n).slice(1).forEach((_, i) => pon(`+${i + 1}`, {w: medio((a + 2) * (i + 1), (b + NORMAL) * (i + 1)), t: `${n}, escalón ${i + 1}`, sin})); }
    else if (c || PROG(n)) for (const [e, a, b] of c ? kms(meta, E) : llegadas(n)) { if (e <= v || e > meta) continue; if (e === meta) fin = medio(a, b); else pon(e, {w: medio(a, b)}); }
    if (PROG(n)) { const una = (x, o) => pon(x.d.join('-'), {t: `${x.p ? `Programa ${x.p}, día` : 'Día'} ${x.i}: ${x.d.join('-')}`, ser: x.d, mi: true, meta: false, ...o}); programa(n).logros.forEach(x => una(x, {w: sem(x.s.empieza), ya: x.s.empieza, id: x.s.id})); porSeries(n).forEach(x => una(x, {w: medio(x.a, x.b)})); }
    const aprox = PROG(n) && fin === Infinity; if (aprox) fin = medio(...alFinal(n, meta)); pon(meta, {w: fin, aprox}); luego();
  });
  return H.concat(hitosGym(Math.max(-1, ...H.map(x => x.l)) + 1)).filter(x => !x.mi || x.w <= TOTAL());
}
// Una semana cumplida son 3 días de entrenamiento (2 en la de descarga). Con semanas cumplidas se ganan insignias.
const INSIGNIAS = [['Constancia', 3], ['Ritmo', 7], ['Resistencia', 11], ['Potencia', 15], ['Élite', 20]];
const cumplidas = (L = hechas()) => { const n = {}; L.forEach(s => { (n[sem(s.empieza)] ||= new Set()).add(iso(s.empieza)); }); return Object.keys(n).map(Number).filter(w => n[w].size >= (w % 5 ? 3 : 2)); }, ganado = L => { const e = cumplidas(L).length; return INSIGNIAS.filter(c => e >= c[1]).length; };
const aro = (e, x) => `<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18.5" class="a0"/><circle cx="22" cy="22" r="18.5" class="a1" pathLength="100" stroke-dasharray="${Math.min(100, e / x * 100)} 100" transform="rotate(-90 22 22)"/><text x="22" y="27" text-anchor="middle">${e >= x ? '✓' : x}</text></svg>`;
// ---- el paisaje: cada etapa es un cielo [arriba, horizonte] y su suelo es el cielo de la anterior ----
const CIELO = [['#101a33', '#1f5f78', '#8fd0c0'], ['#141640', '#4a4fa8', '#b9a7ee'], ['#22123f', '#8a3f94', '#f7a0a8'], ['#2b1238', '#b34d72', '#ffb58a'], ['#31141f', '#c2613f', '#ffd08a'], ['#2a1a12', '#b07a34', '#ffe39a'], ['#172014', '#5f8a3e', '#e3e89a'], ['#0e2321', '#2f8a72', '#b8efc8'], ['#0d1f30', '#2b83a6', '#bdeaf2'], ['#101736', '#3a62b5', '#c4d6ff']];
const mezcla = (a, b, q) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - q) + parseInt(b.slice(i, i + 2), 16) * q).toString(16).padStart(2, '0')).join('');
const az = (k, i) => { const v = Math.sin(k * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v); };  // azar que siempre da lo mismo
const lomaY = (x, base, alto, amp, f) => base - alto - amp * (Math.sin(x / 58 + f) * .6 + Math.sin(x / 27 + f * 2.3) * .3);
const loma = (base, alto, amp, f, c) => { let r = `M0 ${base + 1}`; for (let x = 0; x <= 360; x += 8) r += `L${x} ${lomaY(x, base, alto, amp, f).toFixed(1)}`; return `<path d="${r}L360 ${base + 1}Z" fill="${c}"/>`; };
const pico = (x, y, w, a, luz, som, nieve) => `<path d="M${x - w} ${y}L${x} ${y - a}L${x + w} ${y}Z" fill="${luz}"/><path d="M${x} ${y - a}L${x + w} ${y}H${x + w * .1}L${x - w * .08} ${y - a * .5}L${x + w * .1} ${y - a * .72}Z" fill="${som}"/>${nieve ? `<path d="M${x} ${y - a}l${w * .27} ${a * .27}l${-w * .12} ${-a * .05}l${-w * .1} ${a * .09}l${-w * .1} ${-a * .08}l${-w * .1} ${a * .07}l${-w * .12} ${-a * .03}Z" fill="${nieve}"/>` : ''}`;
const pinos = (L, c) => `<path d="${L.map(([x, y, s]) => `M${x.toFixed(1)} ${(y - s).toFixed(1)}l${s * .28} ${s * .5}h${-s * .1}l${s * .22} ${s * .52}h${-s * .8}l${s * .22} ${-s * .52}h${-s * .1}Z`).join('')}" fill="${c}"/>`;
function escena(k, y, a, q, suelo) {  // cada etapa es un lugar: bosque, nevados, lago, desierto o la ciudad de la carrera
  const [t, c, g] = CIELO[k % 10], z = y + a, f = k * 1.7, m = v => mezcla(c, suelo, v), sx = k % 2 ? 92 : 252, b = z - 118, pone = (n, alto, amp, ff, s) => Array.from({length: n}, (_, i) => { const x = 6 + (i + az(k, i)) * 348 / n; return [x, lomaY(x, z, alto, amp, ff) + 5, s * (.7 + .6 * az(k, i + 40))]; });
  const lejos = q === 1 ? [[40, 90, 150], [292, 104, 172], [160, 96, 128]].map(([x, w, h]) => pico(x, b, w, h, mezcla(c, g, .22), m(.35), '#f4f7ff')).join('')
    : q === 3 ? [[-20, 120, 104], [150, 84, 132], [262, 130, 92]].map(([x, w, h]) => `<path d="M${x} ${b}l${w * .12} ${-h}h${w * .76}l${w * .12} ${h}Z" fill="${m(.12)}"/><path d="M${x + w * .6} ${b}l${w * .04} ${-h}h${w * .24}l${w * .12} ${h}Z" fill="${m(.34)}"/>`).join('')
    : q === 4 ? `<g fill="${m(.3)}">${Array.from({length: 15}, (_, i) => { const h = 70 + 104 * az(k, i); return `<rect x="${i * 25 - 6}" y="${b - h}" width="${17 + 9 * az(k, i + 9)}" height="${h}" rx="2"/>`; }).join('')}</g><g fill="${g}" opacity=".75">${Array.from({length: 34}, (_, i) => `<rect x="${(2 + Math.floor(az(k, i + 60) * 14) * 25 + 5 * (i % 2)).toFixed(0)}" y="${(b - 14 - 58 * az(k, i + 120)).toFixed(0)}" width="2.600" height="4"/>`).join('')}</g>`
    : [[70, 120, 118], [276, 134, 146]].map(([x, w, h]) => pico(x, b, w, h, mezcla(c, g, .1), m(.3), '')).join('');
  const agua = q === 2 ? `<rect y="${z - 176}" width="360" height="80" fill="${mezcla(c, g, .55)}"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${sx - 34 + 7 * i + 10 * az(k, i)}" y="${z - 171 + i * 7}" width="${68 - 14 * i + 16 * az(k, i + 5)}" height="2.400" rx="1.200" fill="#fff" opacity=".6"/>`).join('')}` : '';
  return `<linearGradient id="c${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t}"/><stop offset=".3" stop-color="${mezcla(t, c, .35)}"/><stop offset="${1 - 330 / a}" stop-color="${c}"/><stop offset="${1 - 170 / a}" stop-color="${g}"/></linearGradient><rect y="${y}" width="360" height="${a + 1}" fill="url(#c${k})"/>
${Array.from({length: 9}, (_, i) => `<circle cx="${(az(k, i + 200) * 360).toFixed(0)}" cy="${(y + 20 + az(k, i + 230) * (a - 380)).toFixed(0)}" r="${i % 3 ? .9 : 1.5}" fill="#fff" opacity=".55"/>`).join('')}<circle cx="${sx}" cy="${z - 262}" r="92" fill="url(#halo)"/><circle cx="${sx}" cy="${z - 262}" r="27" fill="#fff8e6"/>
${[0, 1, 2].map(i => { const x = az(k, i + 300) * 300, w = 60 + 50 * az(k, i + 310), v = y + a * (.18 + .2 * i); return `<path d="M${x} ${v}h${w}a9 9 0 0 0 0-18a15 15 0 0 0-${w * .3} -7a20 20 0 0 0-${w * .42} 4a11 11 0 0 0-${w * .28} 21Z" fill="#fff" opacity=".1"/>`; }).join('')}
${lejos}${agua}${loma(z, q === 2 ? 92 : 128, 24, f + 2.6, m(.5))}${q === 3 || q === 4 ? '' : pinos(pone(q ? 9 : 16, q === 2 ? 92 : 128, 24, f + 2.6, 27), m(.6))}${loma(z, 78, 20, f + 4.4, m(.74))}${q === 4 ? '' : pinos(pone(q === 3 ? 4 : 11, 78, 20, f + 4.4, q === 3 ? 16 : 36), m(.84))}${loma(z, 26, 12, f + 5.5, suelo)}`;
}
let sel = null, puntos = [];
let abierta = 0; const mismo = (a, b) => iso(+a) === iso(+b), lejos = d => Math.round((new Date(d).setHours(12, 0, 0, 0) - new Date(AHORA()).setHours(12, 0, 0, 0)) / 864e5);
function dias(w) {  // los días de una semana; la primera incluye lo que entrenaste antes de empezar
  const z = iniSem(w), d = new Date(z), p = w === 1 ? Math.min(+z, ...[AHORA(), hechas()[0]?.empieza || AHORA()].map(t => new Date(t).setHours(12, 0, 0, 0))) : +z; d.setDate(d.getDate() - Math.min(7, Math.max(0, Math.round((z - p) / 864e5)))); const L = []; z.setDate(z.getDate() + 6);
  for (; d <= z; d.setDate(d.getDate() + 1)) L.push(new Date(d)); return L;
}
const PIE = 172;  // lo que ocupa el nombre de cada etapa, abajo
function geo(H) {  // de abajo hacia arriba: una etapa por bloque y las metas; una semana mide 50 y, abierta, 50 por día
  const T = TOTAL(), B = T / 5, hoy = Math.min(T, sem(AHORA())), abre = new Set([hoy, abierta].filter(Boolean)), filas = {}; abre.forEach(w => { filas[w] = dias(w); }); const V = vacias(), pausas = {}; V.forEach(v => { const w = v - V.filter(x => x < v).length; pausas[w] = (pausas[w] || 0) + 1; }); const hw = w => (filas[w] ? filas[w].length * 50 + 64 : 50) + (pausas[w] ? 48 : 0);
  const n = Math.max(1, ...H.map(x => x.l + 1)), kg = H.some(x => x.k === 'gy') ? Math.floor((abreGym() - 1) / 5) : 99, cima = 260 + Math.max(0, ...[0, 1, 2, 3].map(l => H.filter(x => x.l === l && x.w > T).length)) * 78, mide = k => k < B ? 40 + PIE + [1, 2, 3, 4, 5].reduce((a, j) => a + hw(5 * k + j), 0) : cima;
  const techos = []; techos[B] = 0; for (let k = B - 1; k >= 0; k--) techos[k] = techos[k + 1] + mide(k + 1); const techo = k => techos[k], pisoS = w => { const k = Math.floor((w - 1) / 5); let y = techo(k) + mide(k) - PIE; for (let j = 5 * k + 1; j < w; j++) y -= hw(j); return y - (pausas[w] ? 48 : 0); };
  const lugar = (k, l) => { const m = kg < 99 && k < kg ? n - 1 : n; return l >= m ? lugar(kg, l) : m > 3 ? 52 + 69 * l : m > 2 ? 64 + 94 * l : m > 1 ? 100 + 130 * l : 165; };
  const X = (l, y) => { let k = B; while (k > 0 && y >= techo(k) + mide(k)) k--; const b = techo(k) + mide(k) - y, u = k && k < B ? Math.min(1, Math.max(0, (b - 20) / (PIE - 40))) : 1, q = u * u * (3 - 2 * u); return lugar(Math.max(0, k - 1), l) * (1 - q) + lugar(k, l) * q + 14 * Math.sin(y / 74 + l * .18) + 4 * Math.sin(y / 31 + l * .18); };
  const fila = (w, i) => pisoS(w) - (i + .5) * 50, kp = l => l === n - 1 && kg < 99 ? kg : 0;
  return {T, B, hoy, pausas, techo, mide, n, X, filas, fila, pisoS, pie: l => techo(kp(l)) + mide(kp(l)) - PIE / 2, alto: techo(0) + mide(0) + 150,
    Y: (w, t) => { const F = filas[w]; if (F) { const i = t ? F.findIndex(d => mismo(d, t)) : -1; return i >= 0 ? fila(w, i) : pisoS(w) - F.length * 50 - 32; } return pisoS(w) - (t ? ((new Date(t).getDay() + 6) % 7 + .5) / 7 : .5) * 50; }};
}
const enDos = D => { const t = D.join('-'); return t.length < 10 ? [t] : [D.slice(0, Math.ceil(D.length / 2)).join('-'), D.slice(Math.ceil(D.length / 2)).join('-')]; };
const GRUPOS = [['Running', ['co']], ['Calistenia', ['do', 'op']], ['Pesas', ['gy']]], grupo = k => GRUPOS.find(x => x[1].includes(k))[0];
function mapa() {
  const H = hitos(), G = geo(H), hoy = sem(AHORA()), b = Math.floor((hoy - 1) / 5), yY = G.Y(G.hoy, AHORA()), E = cumplidas(), D = [], Q = [], vistos = new Set(), pc = y => (y / G.alto * 100).toFixed(3), px = x => (x / 3.6).toFixed(2);
  const boton = (c, id, x, y, dentro, et) => Q.push(`<button class="${c}" data-a="ve" data-id="${id}" style="left:${px(x)}%;top:${pc(y)}%" aria-label="${h(et)}">${dentro}</button>`);
  for (let k = G.B; k >= 0; k--) {
    const y = G.techo(k), a = G.mide(k), z = y + a, suelo = k ? CIELO[(k - 1) % 10][0] : '#0b0d13', q9 = k < G.B ? MAPA().bloques[k].tema ?? k % 5 : 1;
    D.push(k < G.B ? escena(k, y, a, q9, suelo) : `<linearGradient id="c${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2a5e"/><stop offset=".5" stop-color="#b0608a"/><stop offset="1" stop-color="#ffd29a"/></linearGradient><rect y="${y}" width="360" height="${a + 1}" fill="url(#c${k})"/><circle cx="264" cy="${z - 178}" r="120" fill="url(#halo)"/><circle cx="264" cy="${z - 178}" r="38" fill="#fff8e6"/>${pico(70, z, 150, 170, '#8a5585', '#5f3a6c', '#fff')}${pico(318, z, 130, 120, '#7b4a7c', '#553463', '#fff')}${pico(186, z, 190, 236, '#a5648c', '#6b3f70', '#fff')}${loma(z, 26, 14, 2, suelo)}`);
    if (k === G.B) { Q.push(`<div class="etapa cima2" style="top:${pc(y + 104)}%"><button class="abr" data-a="ve" data-id="z0"><b>Tus metas</b><span>Fechas y qué pasa si paras</span></button></div>`); continue; }
    const o = MAPA().bloques[k], q0 = q9, nuevas = !vistos.has(q0); if (nuevas) vistos.add(q0);
    Q.push(`<div class="etapa ${k > b ? 'lej' : ''}" style="top:${pc(z - PIE / 2)}%;--e:${CIELO[k % 10][1]};--g:${CIELO[k % 10][2]}"><button class="sig ${k > b ? 'lej' : ''}" data-a="ve" data-id="i${k}" aria-label="Etapa ${h(o.n)}"><span>${may(iniSem(5 * k + 3).toLocaleDateString('es', {month: 'long'}))}</span><b>${h(o.n)}</b><em>${[1, 2, 3, 4, 5].map(j => `<i class="${E.includes(5 * k + j) ? 'ya' : 5 * k + j === hoy ? 'hoy' : ''}"></i>`).join('')}</em></button>${INSIGNIAS[k] ? `<button class="eqp ${E.length >= INSIGNIAS[k][1] ? 'ya' : ''}" data-a="ve" data-id="c${k}" aria-label="Insignia ${INSIGNIAS[k][0]}">${aro(E.length, INSIGNIAS[k][1])}</button>` : ''}${nuevas ? `<div class="chs">${[0, 1].map(q => `<button class="abr" data-a="ve" data-id="p${q0 * 2 + q}">${CHIPS[q0 * 2 + q]}</button>`).join('')}</div>` : ''}</div>`);
  }
  const N = [], fin = []; puntos = H;
  for (let l = 0; l < G.n; l++) { let ant = Infinity, arriba = 0, previa = 0; H.map((x, i) => ({...x, i})).filter(x => x.l === l).sort((a, b) => a.w - b.w || (a.ya || Infinity) - (b.ya || Infinity) || (b.s === '?') - (a.s === '?') || !!a.meta - !!b.meta || !!b.mi - !!a.mi || (+a.s || 0) - (+b.s || 0)).forEach(x => { let y = Math.min(ant - previa - (x.meta ? 64 : x.luego ? 50 : x.mi ? 18 : 25), x.w > G.T ? G.techo(G.B) + G.mide(G.B) - 60 - 78 * arriba++ : Math.min(G.Y(x.w, x.ya || (x.s === '?' ? AHORA() : 0)), G.techo(Math.floor((x.w - 1) / 5)) + G.mide(Math.floor((x.w - 1) / 5)) - PIE - (x.meta ? 64 : x.luego ? 50 : 24))); const pie = x.meta ? 62 : x.luego ? 50 : x.mi ? 16 : 24; Object.keys(G.pausas).map(Number).sort((a, b) => a - b).forEach(w => { const z = w <= G.T ? G.pisoS(w) : -1e6; if (y + pie > z && y - 36 < z + 48) y = z - pie; }); ant = y; previa = x.meta ? 48 : x.mi ? 18 : 25; N.push([x, G.X(l, y), y]); fin[l] = y; }); }
  const via = (l, a, z) => { let r = ''; for (let y = a; y > z; y -= 8) r += `${r ? 'L' : 'M'}${G.X(l, y).toFixed(1)} ${y.toFixed(1)}`; return `${r}L${G.X(l, z).toFixed(1)} ${z.toFixed(1)}`; }, L = [...Array(G.n).keys()], cl = L.map(l => H.find(x => x.l === l)?.k);
  let fondo = ''; const nCielo = D.length;
  D.push(`<rect x="312" y="70" width="40" height="${G.alto - 90}" rx="20" class="riel"/>`, ...L.map(l => `<path class="v0 ${cl[l]}" data-l="${l}" d="${via(l, G.pie(l), fin[l])}"/>`), ...L.map(l => `<path class="v1 ${cl[l]} ${cl[l] === 'gy' && hoy < abreGym() ? 'cerr' : ''}" d="${via(l, G.pie(l), fin[l])}"/>`), ...['v3', 'v2', 'v4'].flatMap(v => L.filter(l => yY < G.pie(l)).map(l => `<path class="${v} ${cl[l]}" d="${via(l, G.pie(l), Math.max(yY, fin[l]))}"/>`)));
  N.forEach(([x, X, y]) => boton(`nod ${x.k} ${x.ya ? 'ya' : ''} ${x.meta ? 'meta' : ''} ${x.s === '?' ? 'mide' : ''} ${x.luego ? 'lue' : ''} ${x.mi ? 'mi' : ''} ${x.ser ? 'ser' : ''} ${x.mi && !x.ya && x.w > 5 * (b + 2) ? 'pto' : ''} ${x.cerrado ? 'cerr' : ''}`, x.meta ? `g${x.l}` : `m${x.i}`, X, y, `${x.cerrado ? CANDADO : `<b>${x.s === '?' ? 'Test' : x.ser ? enDos(x.ser).join('<br>') : x.luego ? `${x.s}k` : x.s >= 1000 ? `${num(x.s / 1000)}k` : x.s}</b>`}${x.mi ? '' : x.luego ? `<small>${x.min < 60 ? `${x.min} min` : `${Math.floor(x.min / 60)}:${dos(x.min % 60)} h`}</small>` : x.k === 'co' ? '<small>km</small>' : x.k === 'gy' && !x.cerrado ? '<small>gym</small>' : x.meta ? '<small>meta</small>' : ''}`, x.t));
  N.filter(([x]) => (x.meta || x.cerrado || x.luego) && x.w < Infinity).forEach(([x, X, y]) => Q.push(`<span class="fec" style="left:${px(X)}%;top:${pc(y + (x.meta ? 47 : x.luego ? 36 : -34))}%">${x.ya ? 'Lograda' : x.cerrado ? dm(iniSem(x.w)) : iniSem(x.w).toLocaleDateString('es', {month: 'short'}) + (x.w > G.T ? ` ’${String(iniSem(x.w).getFullYear()).slice(2)}` : '')}</span>`));
  // los días: puntos en cada camino, grandes en las semanas abiertas; a la derecha, el día o la semana
  const X = agenda(7 * (G.T + 4)), met = cl.map((k, l) => k === 'co' ? X.filter(x => !x.ya).map(x => ({d: x.d, q: x})) : k === 'gy' ? X.filter(x => x.gym).map(x => ({d: x.d})) : vienen(H.find(x => x.l === l).n, X).map(q => ({d: q.d, ser: q.s, prueba: q.prueba})) ), van = hechas(), hizoL = (l, s) => cl[l] === 'gy' ? esGym(s) : s.ejercicios.some(e => e.n === H.find(x => x.l === l).n && hizo(e)), DIA = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const punto = (l, t, ya, q) => { const w = sem(t); if (w > G.T || !ya && (w < hoy || w > hoy + 4 && !G.filas[w])) return; const y = G.Y(w, t), x = G.X(l, y), F = G.filas[w]; if (y < fin[l] || y > G.pie(l)) return; const co = F && cl[l] === 'co' && (q?.q || q?.hizo), Z = co || F && (q?.ser || ya && cl[l] !== 'gy' && q?.reps); if (Z) { const T = co ? [CTC[co.tc], co.que || (co.r ? `${co.r}×${mts(co.m)}` : `${co.larga || co.meta5 ? `${num(co.larga || co.meta5)} km` : `${co.min} min`}`)] : enDos(Z), an = Math.max(...T.map(t => t.length)) * 6 + 10; D.push(`<g class="pd ps ${co && FUE.includes(co.tc) ? 'fue' : ''} ${cl[l]} ${ya ? 'ya' : ''}" transform="translate(${x.toFixed(1)} ${y})"><rect x="${-an / 2}" y="${T.length > 1 ? -17 : -12}" width="${an}" height="${T.length > 1 ? 34 : 24}" rx="10"/>${T.map((t, i) => `<text y="${T.length > 1 ? -3 + i * 13 : 4}" text-anchor="middle">${t}</text>`).join('')}</g>`); return; } D.push(F ? `<g class="pd ${cl[l]} ${ya ? 'ya' : ''}" transform="translate(${x.toFixed(1)} ${y})"><circle r="12"/>${ya ? '<path d="M-5 0L-1 4L6-4"/>' : q?.prueba ? '<text y="4" text-anchor="middle" class="chi">máx</text>' : q?.q ? `<text y="4.5" text-anchor="middle">${TC[q.q.tc][0][0]}</text>` : ''}</g>` : `<circle class="pc ${cl[l]} ${ya ? 'ya' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ya ? 3.4 : 2.4}"/>`); };
  L.forEach(l => { van.filter(s => hizoL(l, s)).forEach(s => punto(l, s.empieza, true, cl[l] === 'co' ? {hizo: (e => ({tc: e.tc || (e.larga ? 'lar' : 'sua'), que: kmDe(s) ? `${num(Math.round(kmDe(s) * 10) / 10)} km` : `${Math.max(1, Math.round(e.seg / 60))} min`}))(s.ejercicios.find(e => e.seg) || {seg: 60})} : {reps: s.ejercicios.find(e => e.n === H.find(x => x.l === l).n)?.series.map(x => x.reps)})); met[l].forEach(q => punto(l, enD(q.d), false, q)); });
  for (let w = 1; w <= G.T; w++) { const F = G.filas[w]; if (F) F.forEach((d, i) => { const y = G.fila(w, i), o = lejos(d); if (!o) fondo = `<rect x="12" y="${y - 23}" width="336" height="46" rx="15" class="hoyr"/>`; Q.push(`<button class="dia ${o ? '' : 'hoy yo'} ${o < 0 ? 'fue' : ''}" data-a="ve" data-id="d${o}" style="left:${px(332)}%;top:${pc(y)}%" aria-label="${d.toLocaleDateString('es', {weekday: 'long', day: 'numeric', month: 'long'})}"><small>${DIA[d.getDay()]}</small>${d.getDate()}</button>`); }); else boton(`sem ${w % 5 ? '' : 'des'} ${w < hoy ? 'fue' : ''}`, `s${w}`, 332, G.pisoS(w) - 25, `S${w}`, `Semana ${w}`); }
  Object.entries(G.pausas).forEach(([w, n]) => w <= G.T && boton('pau', `h${n}`, 160, G.pisoS(+w) + 24, `Pausa de ${n} ${n === 1 ? 'semana' : 'semanas'}`, `Pausa de ${n} semanas`));
  const nom = L.map(l => H.find(x => x.l === l)).filter(Boolean);
  return `<div class="mar"><div class="ley">${GRUPOS.map(([t, K]) => [t, nom.filter(x => K.includes(x.k))]).filter(x => x[1].length).map(([t, N]) => `<div style="flex-grow:${N.length}"><small>${t}</small><p>${N.map(x => `<button class="${x.k}" data-a="ve" data-id="g${x.l}">${x.cerrado ? CANDADO : ''}${h(x.n)}</button>`).join('')}</p></div>`).join('')}</div><div class="mundo" id="mundo" data-y="${yY / G.alto}" tabindex="0" role="group" aria-label="Mapa de tu plan"><div style="aspect-ratio:360/${G.alto}"><svg viewBox="0 0 360 ${G.alto}" aria-hidden="true"><rect width="360" height="${G.alto}" fill="#0b0d13"/><radialGradient id="halo"><stop offset="0" stop-color="#fff3d6" stop-opacity=".8"/><stop offset=".4" stop-color="#ffe3b0" stop-opacity=".3"/><stop offset="1" stop-color="#ffe3b0" stop-opacity="0"/></radialGradient>${D.slice(0, nCielo).join('')}${fondo}${D.slice(nCielo).join('')}</svg>${Q.join('')}</div></div><div id="nivel" class="${grande() ? 'gr' : ''}" aria-live="polite">${detalle()}</div></div>`;
}
// Lo que se abre en cada lugar: dos por etapa. Dice las mismas reglas que usa la app.
const seg = n => { const e = Object.values(g.plan.dias).flat().find(e => e.n === n); return e?.descanso ? `${num(e.descanso / 60)} min` : '3 min'; }, porKm = t => CAR()?.ritmos?.[t] ? ` Ritmo por km: ${CAR().ritmos[t]}.` : '';
const CANDADO = '<svg class="can" viewBox="0 0 20 22" aria-hidden="true"><path d="M5 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="2.500" y="9.500" width="15" height="11" rx="3" fill="currentColor"/></svg>'.replace(/\.500/g, '.5');
const IDEAS = [
  ['Tipos de carrera', () => ['rec', 'sua', 'int', 'cue', 'tem', 'lar'].map(t => [TC[t][0], TC[t][1](28) + porKm(t)])],
  ['Más dominadas y fondos', () => [['Recorrido completo', 'Brazos estirados abajo y barbilla sobre la barra. Media repetición no cuenta.'], ['Baja lento', 'Unos 2 o 3 segundos por bajada.'], ['Descansa de verdad', `${seg('Dominadas')} entre series de dominadas y ${seg('Fondos')} entre las de fondos.`], ['Si una serie no sale', 'No pasa nada: la app repite ese día.']]],
  ['Tus días de gym', () => ['A', 'B'].filter(d => g.plan.dias[d]).map(d => [`Día ${d}`, `${g.plan.dias[d].map(e => e.n).join(', ')}.`])],
  ['Volver a las pesas', () => [['Empieza ligero', 'Cerca del 60 % de tu peso anterior, con 2 series las dos primeras veces.'], ['Calienta', 'Una o dos series suaves antes de cada ejercicio grande.'], ['Escucha al cuerpo', 'Las agujetas son normales al volver. Con un dolor agudo, para.']]],
  ['Cómo subes de escalón', () => [['Cumples el día', 'Pasas al siguiente.'], ['Terminas el programa', 'Haces otra prueba de máximo y con ese número entras a uno más alto.'], ['Fallas 3 veces seguidas', 'La app te pide otra prueba para ajustar el nivel.']]],
  ['Cuándo cambiar el peso', () => [['Subes', 'Cuando haces 12 en todas las series.'], ['Mantienes', 'Mientras tanto, buscas una repetición más que la última vez.'], ['Bajas', `Si alguna serie queda por debajo de ${MIN}.`]]],
  ['La larga', () => [['Una por semana', 'Cada una, hasta 10 % más que la anterior.'], ['Despacio', `Tienes que poder conversar.${porKm('lar')}`], ['Agua', 'Si vas a pasar de una hora, lleva agua y algo de comer.']]],
  ['Recuperarte', () => [['Dominadas y fondos', SEM() ? 'Vuelven a los 2 días o más.' : 'Vuelven a los 2 días, o a los 3 después de cada tercer día.'], ['Carreras fuertes', 'Nunca dos seguidas: en medio va una suave o la larga.'], ['Dos en un día', 'Si puedes, deja unas 6 horas entre correr y la fuerza. Si va todo junto, primero la fuerza.'], ['Descarga', 'Cada quinta semana, con la mitad de las series.'], ['Dormir', 'De 7 a 9 horas. Es lo que más ayuda.']]],
  ['Preparar los 21 km', () => [['La semana antes', 'Corre menos y duerme más.'], ['Nada nuevo ese día', 'Zapatillas y desayuno que ya probaste.'], ['Sal lento', 'Los primeros 3 km, más suaves que el resto.']]],
  ['Después de la meta', () => [['Primero descansa', 'Una semana suave, sin carreras fuertes.'], ['Sigues corriendo', `La larga baja a ${Math.round(metaKm() * .8)} km y, una vez por etapa, buscas tu meta siguiente.`], ...(DES('Correr').length ? [['Tus metas siguientes', `${DES('Correr').map(x => `${x.km} km en ${enMin(x.min)}`).join(', ')}.`]] : [])]]];
const CHIPS = ['Tipos de carrera', 'Dominadas y fondos', 'Días A y B', 'Volver a las pesas', 'Subir de escalón', 'Subir de peso', 'La larga', 'Recuperarte', 'Los 21 km', 'Después de la meta'];
const hoja = (t, d) => `<div class="tit"><h2>${t}</h2><button class="cie" data-a="ve" data-id="" aria-label="Cerrar">✕</button></div>${d}`, filas = L => `<div class="ide">${L.map(([a, b]) => `<p><b>${h(a)}</b>${h(b)}</p>`).join('')}</div>`, grande = () => /^[pgzx]/.test(sel || '');
const cuales = X => { const n = {}; X.forEach(x => { n[x.tc] = (n[x.tc] || 0) + 1; }); const T = Object.entries(n).map(([t, k]) => `${TC[t][0].toLowerCase()}${k > 1 ? ` ×${k}` : ''}`); return T.length ? `<p class="cua">Por correr: ${T.join(', ')}</p>` : ''; };
const fichas = (X, ea, de) => { const N = [['co', 'Correr', de(s => s.ejercicios.some(e => e.seg)) + X.filter(x => ea(x) && !x.ya).length], ...Object.keys(g.plan.metas || {}).filter(PROG).map(n => [n === 'Fondos' ? 'op' : 'do', n, de(s => s.ejercicios.some(e => e.n === n && e.series.length)) + vienen(n, X).filter(ea).length]), ['gy', 'Gym', de(esGym) + X.filter(x => ea(x) && x.gym).length]].filter(x => x[2]); return `<p class="veces">${N.map(([k, n, x]) => `<span class="${k}">${h(n)} ×${x}</span>`).join('')}</p>${cuales(X.filter(x => ea(x) && !x.ya))}`; };
function tipos() {  // cada forma de correr: cuántas llevas, cuándo sigue y a qué ritmo
  const X = agenda(28).filter(x => !x.ya), R = corridas();
  return `<h2>Tus tipos de carrera</h2><div class="rut">${['rec', 'sua', 'lar', 'int', 'spr', 'cue', 'tem', 'tes'].map(t => { const x = X.find(x => x.tc === t), n = R.filter(x => x.t === t).length, q = CAR().ritmos?.[t]; return `<div><b>${TC[t][0]}<small>${[n ? `${n} ${n === 1 ? 'hecha' : 'hechas'}` : '', q ? `${h(q)} por km` : ''].filter(Boolean).join(', ')}</small></b><span>${x ? `${x.d ? x.d === 1 ? 'mañana' : dm(new Date(enD(x.d))) : 'hoy'}<br>${cuanto(x)}` : 'más adelante'}</span></div>`; }).join('')}</div>`;
}
function series(n) {  // el programa en series y repeticiones
  const P = PROG(n), r = programa(n); if (!r.marca) return `<h2>Tus series, según tu prueba</h2><div class="rut">${P.map(p => `<div><b>Con ${p.desde} o más</b><span class="sr">${p.dias[0].join('-')}</span></div>`).join('')}</div>`;
  if (!r.dias) return ''; return `<h2>${r.p ? `Programa ${r.p}` : 'Tu programa'}: series por día</h2><div class="rut">${r.dias.map((D, i) => `<div class="${i < r.i ? 'ya' : ''}"><b>Día ${i + 1}${!r.prueba && i === r.i ? ', sigue' : ''}</b><span class="sr">${D.join('-')}</span></div>`).join('')}<div><b>Al terminar</b><span>prueba de máximo</span></div></div>`;
}
// Lo que toca el día i, en orden: nombre, cuánto, hora, minutos y cómo se hace
function loDe(i, X, V = {}) {
  const D = new Date(enD(i)), x = X.find(x => x.d === i), e = n => g.plan.dias[x?.gym || 'R'].find(e => e.n === n) || {series: 3, descanso: 180}, H = HOR(D);
  const P = [...(x?.gym ? [{n: 'Gym', t: `día ${x.gym}`, m: 40, gym: x.gym}] : []), ...Object.keys(g.plan.metas || {}).filter(PROG).flatMap(n => (V[n] ||= vienen(n, X)).filter(q => q.d === i).map(q => ({n, t: q.prueba ? 'prueba de máximo' : q.s ? q.s.join('-') + (q.des ? ', descarga' : '') : q.des ? 'descarga' : i ? 'según tu prueba' : linea({n}, sugiere({n}, 'R')), m: Math.max(1, Math.round(q.prueba ? 8 : dura(e(n), q.s ? {metas: q.s, series: q.s.length} : {series: e(n).series, reps: 8}))), c: q.prueba ? 'Calienta y haz todas las que te salgan bien, sin parar.' : `Descansa ${num((e(n).descanso || 180) / 60)} min entre series.`}))), ...(x && !x.ya ? [{n: 'Correr', t: queCorre(x), m: Math.max(1, Math.round(dura({tipo: 'corre', min: x.min}, x))), c: guia(x)}] : [])];
  return P.map(p => { const c = p.n === 'Correr' ? 'Running' : x?.gym ? 'Pesas' : 'Calistenia'; return {...p, mo: H?.[c] || 'm', h: H ? cuandoVa(c, D) : ''}; }).sort((a, b) => 'mtn'.indexOf(a.mo) - 'mtn'.indexOf(b.mo));
}
function paraGtd() {  // los próximos 28 días, para que gtd diga qué toca en cada espacio
  const X = agenda(28), V = {}, R = {}; for (let i = 0; i < 28; i++) { const L = loDe(i, X, V).flatMap(p => { const y = {n: p.n, t: p.t, h: p.h && p.h.padStart(5, '0'), m: p.m, c: p.c || ''}; return p.gym ? [{...y, c: g.plan.dias[p.gym].filter(e => !corre(e) && !PROG(e.n)).map(e => `${e.n}, ${e.series} series`).join('. ') + '.'}] : [y]; }); if (L.length) R[iso(enD(i))] = L; }
  return R;
}
function detalle() {  // lo que tocaste; si no, la etapa en la que estás
  const hoy = sem(AHORA()), B = MAPA().bloques, b = Math.min(B.length - 1, Math.floor((hoy - 1) / 5)), [t, i] = sel ? [sel[0], +sel.slice(1)] : ['i', b], caja = (a, b, c, d = '') => `<div class="tit"><h2>${a}</h2><span>${b}</span></div>${c ? `<p>${c}</p>` : ''}${d}`, meta = l => puntos.find(x => x.l === l);
  if (t === 'd') { const D = new Date(enD(i)), H = hechas().filter(s => mismo(s.empieza, D)), X = agenda(7 * (TOTAL() + 4)), x = X.find(x => x.d === i), L = H.flatMap(s => s.ejercicios.filter(hizo).map(e => [e.n, `${e.hora || s.hora || hm(s.empieza)}<br>${e.seg ? `${e.tc ? TC[e.tc][0].toLowerCase() + ', ' : ''}${Math.max(1, Math.round(e.seg / 60))} min${e.km ? `, ${num(e.km)} km` : ''}` : e.series.map(x => x.reps).join('-')}`]));
    const P = i < 0 ? [] : loDe(i, X).map(x => [x.n, x.t, x.mo, x.h]);
    return caja(may(D.toLocaleDateString('es', {weekday: 'long', day: 'numeric', month: 'short'})), i ? '' : 'Hoy', L.length || P.length ? '' : i < 0 ? 'Sin entrenar. No pasa nada: lo que tocaba pasó al día siguiente.' : 'Descanso. También cuenta.', `<div class="hoyd">${L.map(([a, b]) => `<p class="ya"><b>✓ ${h(a)}</b><span>${b}</span></p>`).join('')}${P.map(([a, b, m, z]) => `<p><b>${h(a)}</b><span>${HOR() ? `${z || MOM[m].toLowerCase()}<br>` : ''}${h(b)}</span></p>`).join('')}</div>`); }
  if (t === 's') { const X = agenda(7 * (TOTAL() + 4)), ea = x => sem(enD(x.d)) === i, z = iniSem(i), a = dm(z), o = B[Math.floor((i - 1) / 5)]; z.setDate(z.getDate() + 6); const S = hechas().filter(s => sem(s.empieza) === i); return caja(`Semana ${i}`, `${a} – ${dm(z)}`, i < hoy ? `${S.length} ${S.length === 1 ? 'sesión' : 'sesiones'}.` : `${i % 5 ? h(may(o.que)) : 'Descarga: menos y más suave'}.`, i < hoy ? '' : fichas(X, ea, () => 0)); }
  if (t === 'h') return caja(`Pausa de ${i} ${i === 1 ? 'semana' : 'semanas'}`, '', 'El plan te esperó: las etapas y las metas se corrieron, y no perdiste ninguna marca.');
  if (t === 'x') { const una = () => Object.fromEntries(hitos().filter(x => x.meta).map(x => [x.n, x.w < Infinity ? +iniSem(x.w) : 0])), A = una(); salto = 7 * i; hueco = null; const Z = una(); salto = 0; hueco = null; const f = t => t ? new Date(t).toLocaleDateString('es', {day: 'numeric', month: 'short', year: '2-digit'}) : 'sin fecha';
    return hoja(`Si paras ${i} ${i === 1 ? 'semana' : 'semanas'}`, `<div class="rut">${Object.keys(A).map(n => `<div><b>${h(n)}</b><span>${f(A[n])} → ${f(Z[n])}</span></div>`).join('')}</div><p>${i === 1 ? 'Todo se corre y sigues donde ibas.' : 'Al volver: dos carreras suaves, la larga más corta, otra prueba de máximo y 10 % menos de peso en el gym.'} Tus marcas no se borran.</p><button class="seg" data-a="ve" data-id="z0">Volver a tus metas</button>`); }
  if (t === 'p' && IDEAS[i]) return hoja(IDEAS[i][0], filas(IDEAS[i][1]()));
  if (t === 'g' && meta(i)) { const n = meta(i).n, V = puntos.filter(x => x.l === i && x.s !== '?'), z = V.find(x => x.meta), gy = n === 'Gym', c = V.find(x => x.cerrado), e = gy ? hechas().filter(esGym).length : 0; return hoja(grupo(meta(i).k), `${gy ? `<section class="cam gy"><h2>Gym</h2><p class="gr2">${e}<small> de ${z.s} sesiones</small></p><p class="toca"><span>${c ? `<b>Se abre la semana del ${dm(iniSem(c.w))}.</b> Hasta entonces, dominadas y correr.` : e ? `<b>Sigue:</b> día ${hechas().filter(esGym).at(-1).dia === 'A' ? 'B' : 'A'}` : '<b>Ya está abierto.</b> Empiezas con el día A.'}</span></p></section>` : camino(n, g.plan.metas[n])}${vacias().length ? `<p>Estas fechas ya cuentan ${vacias().length === 1 ? 'tu semana' : `tus ${vacias().length} semanas`} de pausa.</p>` : ''}${z.aprox ? '<p>La fecha de la meta es muy aproximada: supone que sigues subiendo al mismo ritmo.</p>' : ''}<div class="rut ${meta(i).k}">${V.filter(x => !x.mi).map(x => `<div class="${x.ya ? 'ya' : ''}"><b>${h(x.sin ? `Escalón ${x.s.slice(1)}` : x.t)}</b><span>${x.ya ? `lograda, ${dm(new Date(x.ya))}` : x.w < Infinity ? `semana del ${dm(iniSem(x.w))}` : 'aún sin fecha'}</span></div>`).join('')}</div>${n === 'Correr' && CAR() ? tipos() : ''}${PROG(n) ? series(n) + (DES(n).length ? `<h2>Después de la meta</h2><div class="rut">${DES(n).map(t => `<div><b>${h(t)}</b></div>`).join('')}</div>` : '') : ''}<button class="seg" data-a="ve" data-id="${n === 'Correr' ? 'p0' : gy ? 'p3' : 'p1'}">Ideas para mejorar</button>`); }
  if (t === 'z') return hoja('Tus metas', `<div class="tus">${puntos.filter(x => x.meta).sort((a, b) => GRUPOS.findIndex(x => x[1].includes(a.k)) - GRUPOS.findIndex(x => x[1].includes(b.k)) || a.w - b.w).map((f, i, T) => { const x = f, gy = x.k === 'gy', m = x.s, v = gy ? hechas().filter(esGym).length : Math.max(0, ...hechas().map(s => logro(x.n, s))); return `${i && grupo(T[i - 1].k) === grupo(x.k) ? '' : `<h3>${grupo(x.k)}</h3>`}<button class="${x.k}" data-a="ve" data-id="g${x.l}"><b>${h(x.n)}</b><span>${num(v)} de ${m}${x.k === 'co' ? ' km' : gy ? ' sesiones' : ''}</span><i><u style="width:${Math.min(100, v / m * 100)}%"></u></i><small>${f.ya ? `Cumplida${x.k === 'co' && sigue() ? `. Sigue: ${sigue().km} km en ${enMin(sigue().min)}` : ''}` : f.w < Infinity ? `Hacia ${iniSem(f.w).toLocaleDateString('es', {month: 'long', year: 'numeric'})}${f.aprox ? ', muy aproximado' : ''}${DES(x.n).length ? `. Después: ${x.k === 'co' ? `${sigue()?.km} km en ${enMin(sigue()?.min)}` : DES(x.n)[0]}` : ''}` : 'Aún sin fecha'}</small></button>`; }).join('')}</div><h2>¿Y si paras un tiempo?</h2><div class="ysi">${[1, 3, 6].map(n => `<button data-a="ve" data-id="x${n}">${n} ${n === 1 ? 'semana' : 'semanas'}</button>`).join('')}</div>`);
  if (t === 'm' && puntos[i]) { const x = puntos[i], f = x.w < Infinity ? dm(iniSem(x.w)) : ''; return caja(h(may(x.t)), x.ya ? `Lograda, ${dm(new Date(x.ya))}` : x.s === '?' ? 'Pendiente' : x.meta ? 'Tu meta' : x.luego ? 'Después de los ' + metaKm() + ' km' : 'Próxima', x.ya ? '¡Esta medalla ya es tuya!' : x.s === '?' ? 'Cuando la hagas, este camino mostrará tus números.' : x.cerrado ? `Este camino se abre la semana del ${f}.` : x.luego ? `Un objetivo, no un cálculo: hacia la semana del ${f}. Se busca en la larga de la cuarta semana de cada etapa.` : x.sin ? `Hacia la semana del ${f}. Con tu prueba verás el número.` : f ? `A tu ritmo, hacia la semana del ${f}.` : 'Aún sin fecha: queda más allá de tus programas.'); }
  if (t === 'c') { const [n, x] = INSIGNIAS[i], e = cumplidas().length; return caja(`Insignia ${n}`, e >= x ? 'Ganada' : `${e} de ${x} semanas`, e >= x ? `Cumpliste ${x} semanas de entrenamiento.` : 'Cumple una semana entrenando 3 días, o 2 si es de descarga.'); }
  const o = B[i], z = iniSem(5 * i + 6), G = [...new Set(o.gym.slice(0, 4))], gym = G.some(Boolean) ? `Gym: ${Math.min(...G) === Math.max(...G) ? G[0] : `${Math.min(...G)} a ${Math.max(...G)}`} ${Math.max(...G) === 1 ? 'día' : 'días'} por semana. ` : ''; z.setDate(z.getDate() - 1); let veces = '';
  if (i === b && hoy <= TOTAL()) {
    const X = agenda(), ea = x => sem(enD(x.d)) === hoy, S = hechas().filter(s => sem(s.empieza) === hoy), de = f => S.filter(f).length;
    veces = fichas(X, ea, de);
  }
  return caja(!sel && i === b ? 'Esta semana' : h(o.n), i === b && hoy <= TOTAL() ? `Semana ${hoy} de ${TOTAL()}` : `${dm(iniSem(5 * i + 1))} – ${dm(z)}`, !sel && sinEntrenar() >= (descarga(AHORA()) ? PAUSA : 4) ? (sinEntrenar() >= PAUSA ? `Llevas ${Math.round(sinEntrenar() / 7)} semanas sin entrenar. El plan te esperó: vuelves más suave.` : `Llevas ${sinEntrenar()} días sin entrenar. Lo pendiente te espera.`) : !sel && !descarga(AHORA()) ? '' : `${sel ? `${h(may(o.que))}. ${gym}` : ''}${i === b && descarga(AHORA()) ? 'Esta semana, descarga: menos y más suave.' : `Descarga: semana del ${dm(iniSem(5 * i + 5))}.`}`, veces);
}
function celebra(id) {  // al terminar: marcas nuevas e insignias
  if (!MAPA()) return ''; const L = hechas(), M = hitos().filter(x => x.id === id && !x.ser), a = ganado(L.filter(s => s.id !== id)), z = ganado(L); if (!M.length && a === z) return '';
  return `<div class="fiesta"><div class="conf" aria-hidden="true">${Array.from({length: 22}, (_, i) => `<i style="left:${(i * 37 + 5) % 100}%;--d:${i * 53 % 700}ms;--g:${i * 97 % 360}deg;--k:${['#6cc7ff', '#b6e36a', '#ffb866', '#ff9e80', '#fff1d2'][i % 5]}"></i>`).join('')}</div>${M.map(x => `<div class="med2 ${x.k}"><b>${x.s}</b><small>${x.luego ? `km en ${enMin(x.min)}` : x.k === 'co' ? 'km' : h(x.n)}</small></div><p><b>${x.meta ? 'Meta cumplida' : 'Nueva marca'}</b>${h(x.t)}</p>`).join('')}${INSIGNIAS.slice(a, z).map(c => `<div class="ins">${aro(c[1], c[1])}</div><p><b>Insignia ${c[0]}</b>${c[1]} semanas cumplidas</p>`).join('')}</div>`;
}
function camino(n, meta) {
  const c = n === 'Correr', d = turno().concat(Object.keys(g.plan.dias)).find(d => g.plan.dias[d]?.some(e => e.n === n)), e = g.plan.dias[d]?.find(e => e.n === n); if (!e) return '';
  const v = Math.max(0, ...hechas().map(s => logro(n, s))), u = c ? ' km' : '', E = escalones(n, meta), sig = E.find(x => x > v), F = descansa(e), x = sugiere(e, d);
  let dato = null;
  if (c && sig) { const p = proxLarga(), y = kms(meta).find(x => x[0] === (p ? sig : meta)); dato = [p ? `${sig} km, en` : 'la meta, en', y[1], y[2]]; }
  else if (PROG(n) && !programa(n).marca) { const [a, b] = bloque(programa(n), PROG(n)[0].dias); dato = ['cada escalón', a + 2, b + NORMAL]; }
  else if (PROG(n)) { const y = llegadas(n).find(x => x[0] === sig); if (y) dato = [`${sig}, en`, y[1], y[2]]; }
  return `<section class="cam ${c ? 'metros' : ''}"><h2>${h(n)}${e.opcional ? ', opcional' : ''}</h2>
<div class="cima"><p class="gr2">${v ? `${num(v)}<small> de ${meta}${u}</small>` : `${meta}<small>${u || (n === 'Fondos' ? ' seguidos' : ' seguidas')}</small>`}</p>${v >= meta ? '<p class="dato"><b>¡Meta cumplida!</b></p>' : dato ? `<p class="dato">${dato[0]}<b>${tramo(dato[1], dato[2]).replace('de ', '')}</b></p>` : ''}</div>${E.length > 1 ? escalera(E, v, u) : ''}
<p class="toca"><span><b>${sigDia(F) ? cuandoToca(F).replace(/^./, x => x.toUpperCase()) : 'Hoy'}:</b> ${x.larga || x.tc || !c ? linea(e, x) : `${e.min} min suaves`}</span>${c && !x.larga && !x.meta5 ? '' : `<small>${Math.max(1, Math.round(dura(e, x)))} min</small>`}</p></section>`;
}
const listo = e => corre(e) ? e.seg > 0 : e.series.length >= e.meta, pend = a => a.ejercicios.findIndex(e => !listo(e) && !e.salta && !e.opcional);
const largo = e => e.ini ? (AHORA() - e.ini) / 1000 : 0;
const chips = t => { const T = ['rec', 'sua', 'int', 'spr', 'cue', 'tem', 'lar'].concat(t === 'tes' ? 'tes' : []); return `<div class="tip">${T.map(k => `<button data-a="tipo" data-id="${k}" aria-pressed="${k === t}">${TC[k][0]}</button>`).join('')}</div>`; };
// ---- rutas: el trazo de una carrera, de un archivo compartido (GPX o TCX) o del GPS del celular. Solo va a tu PC ----
const RAD = Math.PI / 180, metros = (a, b) => Math.hypot((b[1] - a[1]) * Math.cos((a[0] + b[0]) / 2 * RAD), b[0] - a[0]) * RAD * 6371e3;
const escribe = P => { let r = '', a = 0, b = 0; const n = v => { let x = v < 0 ? ~(v << 1) : v << 1, t = ''; while (x >= 32) { t += String.fromCharCode((32 | x & 31) + 63); x >>>= 5; } return t + String.fromCharCode(x + 63); }; P.forEach(([y, x]) => { const c = Math.round(y * 1e5), d = Math.round(x * 1e5); r += n(c - a) + n(d - b); a = c; b = d; }); return r; };
const leePuntos = t => { const P = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, k = 0, c; do { c = t.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32 && i < t.length); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < t.length) { a += n(); b += n(); P.push([a / 1e5, b / 1e5]); } return P; };
function menosPuntos(P, tol) {  // quita los puntos que no cambian la forma (Douglas-Peucker)
  const ky = RAD * 6371e3, kx = ky * Math.cos(P[0][0] * RAD), Q = P.map(p => [p[1] * kx, p[0] * ky]), si = new Set([0, P.length - 1]), pila = [[0, P.length - 1]];
  while (pila.length) { const [a, z] = pila.pop(), [x, y] = Q[a], dx = Q[z][0] - x, dy = Q[z][1] - y, l = dx * dx + dy * dy; let m = tol, k = 0; for (let i = a + 1; i < z; i++) { const t = l ? Math.min(1, Math.max(0, ((Q[i][0] - x) * dx + (Q[i][1] - y) * dy) / l)) : 0, d = Math.hypot(Q[i][0] - x - t * dx, Q[i][1] - y - t * dy); if (d > m) { m = d; k = i; } } if (k) { si.add(k); pila.push([a, k], [k, z]); } }
  return P.filter((_, i) => si.has(i));
}
function pausas(P) {  // dónde paraste (20 s o más sin salir de 20 m) y el tiempo en movimiento hasta cada punto
  const l = P.map((p, i) => i ? metros(P[i - 1], p) : 0), S = P.map((p, i) => i ? (p[2] - P[i - 1][2]) / 1000 : 0), par = [];
  for (let i = 0; i < P.length - 1; i++) {
    let j = i, m = 0; while (j + 1 < P.length && metros(P[i], P[j + 1]) <= 20) m += l[++j]; const t = (P[j][2] - P[i][2]) / 1000, q = Math.round(t - m / 2.5); if (t < 20 || q < 15 || m / t > .9) continue;  // más de 0,9 m/s es dar media vuelta o girar, no parar
    let k = i + 1; for (let x = k; x <= j; x++) { if (S[x] > S[k]) k = x; } par.push([P[k - 1][0], P[k - 1][1], q]); for (let x = i + 1; x <= j; x++) S[x] = Math.min(S[x], l[x] / 2.5); i = j - 1;
  }
  let m = 0; return {par, mov: S.map(x => m += x)};
}
function escoge(P) {  // los puntos que se guardan: los que dan la forma y uno cada 30 m, para saber el ritmo de cada tramo
  const si = new Set(menosPuntos(P, 4)); let d = 0; return P.map((p, i) => { d += i ? metros(P[i - 1], p) : 0; if (si.has(p)) { d = 0; return i; } if (d >= 30) { d = 0; return i; } return -1; }).filter(i => i >= 0);
}
function calor(V, t) {  // V: puntos; t: segundos en movimiento hasta cada uno. Tramos con su calor (0 lo más lento de esta carrera, 1 lo más rápido)
  if (!t || V.length < 3) return null; let m = 0; const D = V.map((p, i) => m += i ? metros(V[i - 1], p) : 0); if (m < 150) return null;
  const en = (x, i) => { while (i > 0 && D[i] > x) i--; while (i < D.length - 2 && D[i + 1] < x) i++; const l = D[i + 1] - D[i]; return t[i] + (l ? (x - D[i]) / l : 0) * (t[i + 1] - t[i]); };
  const vel = (c, l, i) => { const a = Math.max(0, Math.min(c - l / 2, m - l)), z = Math.min(m, a + l); return (z - a) / Math.max(.5, en(z, i) - en(a, i)); }, U = V.slice(1).map((_, i) => vel((D[i] + D[i + 1]) / 2, 80, i)), O = U.map((v, i) => [v, D[i + 1] - D[i]]).sort((a, b) => a[0] - b[0]), corte = f => { let q = 0; for (const [v, l] of O) if ((q += l) >= f * m) return v; return O.at(-1)[0]; };
  const med = m / Math.max(1, t.at(-1)), lo = Math.min(corte(.06), med * .94), hi = Math.max(corte(.94), med * 1.06), T = []; U.forEach((v, i) => { const u = Math.round(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 12) / 12, z = T.at(-1); if (z && z.u === u) z.j = i + 1; else T.push({i, j: i + 1, u}); });
  let mejor = null; if (m >= 400) D.forEach((d, i) => { if (d < 100 || d > m - 100) return; const v = vel(d, 200, i); if (!mejor || v > mejor.v) mejor = {v, km: Math.floor(d / 1000) + 1}; }); return {T, lo, hi, mejor};
}
const tinte = u => { const C = [[84, 160, 255], [255, 111, 165], [255, 226, 92]], i = u < .5 ? 0 : 1, f = u * 2 - i; return `rgb(${C[i].map((c, k) => Math.round(c + (C[i + 1][k] - c) * f)).join()})`; }, aKm = v => reloj(Math.round(1000 / v));
const leyenda = K => K ? `<span class="ley9"><b>${aKm(K.lo)}</b><i></i><b>${aKm(K.hi)}</b><small>por km</small></span>` : '', tramos = (K, en) => K ? K.T.map((x, n) => `<path d="M${Array.from({length: x.j - x.i + 1}, (_, k) => en(x.i + k).join(' ')).join('L')}" stroke="${tinte(x.u)}" style="animation-delay:${(.3 + n / K.T.length * 1.5).toFixed(2)}s"/>`).join('') : '';
const paro9 = ([x, y], q) => `<g class="par9" transform="translate(${x} ${y})"><rect x="-23" y="-31" width="46" height="21" rx="10.5"/><path d="M-5 -11L0 -4L5 -11Z"/><path class="ll" d="M-13.5 -24.5V-16.5M-9.5 -24.5V-16.5"/><text x="7" y="-16.3">${reloj(q)}</text></g>`;
function tiempos(e, P) {  // las carreras de antes no guardaban cada tramo: ahí el ritmo sale de sus km
  if (e.tt?.length === P.length) return e.tt.map(x => x / 10); if (!e.kms?.length || !e.km) return null; let m = 0; const D = P.map((p, i) => m += i ? metros(P[i - 1], p) : 0), f = m / e.km, A = [0]; e.kms.forEach(x => A.push(A.at(-1) + x)); const u = e.km - e.kms.length; if (u > .01) A.push(A.at(-1) + A.at(-1) / e.kms.length * u);
  return D.map(d => { const x = d / f, i = Math.min(Math.floor(x), A.length - 2), l = i < e.kms.length ? 1 : u; return A[i] + Math.min(1, (x - i) / l) * (A[i + 1] - A[i]); });
}
function resume(T) {  // [lat, lon, hora] → trazo, km y segundos de cada km; los saltos imposibles del GPS no cuentan
  const P = []; let m = 0, meta = 1000, t0 = 0; const kms = [];
  T.forEach(p => { const u = P.at(-1); if (!u) { P.push(p); t0 = p[2]; return; } const d = metros(u, p), s = (p[2] - u[2]) / 1000; if (s <= 0 || d / s > 9) return; while (m + d >= meta) { const t = u[2] + (meta - m) / d * s * 1000; kms.push(Math.round((t - t0) / 1000)); t0 = t; meta += 1000; } m += d; P.push(p); });
  if (P.length < 2 || m < 50) return null; const {par, mov} = pausas(P), I = escoge(P);
  return {ruta: escribe(I.map(i => P[i])), tt: I.map(i => Math.round(mov[i] * 10)), par: par.slice(0, 40), km: Math.round(m / 10) / 100, kms, a: P[0][2], z: P.at(-1)[2]};
}
function leeArchivo(x) {
  const D = new DOMParser().parseFromString(x, 'application/xml'), q = (n, t) => n.getElementsByTagNameNS('*', t)[0]?.textContent;
  return [...D.getElementsByTagNameNS('*', 'trkpt')].map(n => [+n.getAttribute('lat'), +n.getAttribute('lon'), Date.parse(q(n, 'time'))]).concat([...D.getElementsByTagNameNS('*', 'Trackpoint')].map(n => [parseFloat(q(n, 'LatitudeDegrees')), parseFloat(q(n, 'LongitudeDegrees')), Date.parse(q(n, 'Time'))])).filter(p => p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
}
function traeRuta(texto) {
  const R = resume(leeArchivo(texto)); if (!R || R.z - R.a > 6 * 36e5 || R.km > 99) { aviso('No encontré una ruta. Tiene que ser GPX o TCX, con horas'); return false; }
  let s = hechas().find(s => s.ejercicios.some(e => e.seg) && Math.min(s.termina, R.z) - Math.max(s.empieza, R.a) >= Math.min(s.termina - s.empieza, R.z - R.a) / 2); const seg = Math.max(1, Math.round((R.z - R.a) / 1000)), nueva = !s;
  if (nueva) { s = {id: `ruta-${R.a}`, dia: 'R', empieza: R.a, termina: R.z, fecha: iso(R.a), hora: hm(R.a), ejercicios: [{n: Object.values(g.plan?.dias || {}).flat().find(corre)?.n || 'Correr', series: [], seg, hora: hm(R.a)}]}; g.sesiones[s.id] = s; }
  const e = s.ejercicios.find(e => e.seg); Object.assign(e, {ruta: R.ruta, tt: R.tt, par: R.par, kms: R.kms, km: R.km}); s.u = AHORA(); if (!g.sucias.includes(s.id)) g.sucias.push(s.id); guarda(); vista = 'progreso'; pinta(1); aviso(nueva ? 'Carrera agregada con su ruta' : 'Ruta guardada en esa carrera'); sincroniza(); return true;
}
const LIBRE = '<a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';
// ---- las calles: OpenStreetMap manda las líneas y aquí se dibujan con los colores de la app ----
// lee un cuadro de calles (formato MVT): capas con sus figuras, en unidades del cuadro
function leeCuadro(B) {
  const D = new TextDecoder(), V = new DataView(B.buffer, B.byteOffset, B.byteLength), n = p => { let r = 0, m = 1, c; do { if (p.i >= B.length) throw 0; c = B[p.i++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
  const campos = (a, z, f) => { const p = {i: a}; while (p.i < z) { const k = n(p), t = k & 7; if (t === 0) f(k >> 3, n(p)); else if (t === 2) { const l = n(p), i = p.i; p.i += l; f(k >> 3, i, i + l); } else if (t === 5) { f(k >> 3, V.getFloat32(p.i, true)); p.i += 4; } else if (t === 1) { f(k >> 3, V.getFloat64(p.i, true)); p.i += 8; } else throw 0; } };
  const lista = (a, z) => { const p = {i: a}, L = []; while (p.i < z) L.push(n(p)); return L; }, C = {};
  campos(0, B.length, (k, a, z) => { if (k !== 3) return; let nom = '', ext = 4096; const F = [], K = [], X = [];
    campos(a, z, (k, a, z) => { if (k === 1) nom = D.decode(B.subarray(a, z)); else if (k === 2) F.push([a, z]); else if (k === 3) K.push(D.decode(B.subarray(a, z))); else if (k === 4) campos(a, z, (t, a, z) => X.push(t === 1 ? D.decode(B.subarray(a, z)) : a)); else if (k === 5) ext = a; });
    C[nom] = F.map(([a, z]) => { let T = [], G = [], tipo = 0; campos(a, z, (k, a, z) => { if (k === 2) T = lista(a, z); else if (k === 3) tipo = a; else if (k === 4) G = lista(a, z); }); const r = {tipo, L: [], p: {}}; for (let i = 0; i < T.length; i += 2) r.p[K[T[i]]] = X[T[i + 1]];
      let x = 0, y = 0, i = 0; const s = v => v % 2 ? -(v + 1) / 2 : v / 2; while (i < G.length) { const c = G[i] & 7, q = G[i++] >> 3; if (c === 7) { const l = r.L.at(-1); l.push(l[0], l[1]); continue; } for (let j = 0; j < q; j++) { x += s(G[i++]); y += s(G[i++]); if (c === 1) r.L.push([]); r.L.at(-1).push(x / ext, y / ext); } } return r; }); });
  return C;
}
const VIAS = [  // [clase, color, ancho], de la más chica a la más grande; se dibujan en ese orden
  ['senda', '#4a3f6b', 1.1], ['chica', '#51457a', 3], ['media', '#675796', 5], ['grande', '#8c6fa8', 7.5]], CLASE = k => /^(motorway|trunk|primary)/.test(k) ? 'grande' : /^(secondary|tertiary)/.test(k) ? 'media' : /^(residential|living_street|unclassified|pedestrian|service|busway)/.test(k) ? 'chica' : /^(footway|path|cycleway|steps|track|bridleway)/.test(k) ? 'senda' : '';
const VERDE = /^(park|garden|grass|forest|meadow|recreation_ground|golf_course|village_green|playground|cemetery|grave_yard|scrub|heath|orchard|allotments|greenfield)$/, ARENA = /^(beach|sand)$/, CUA = new Map();
function prepara(C) {  // un trazo por clase: así se dibuja un cuadro entero en pocos pasos
  const T = {verde: new Path2D(), arena: new Path2D(), agua: new Path2D(), rio: new Path2D(), casas: new Path2D(), plaza: new Path2D(), tren: new Path2D(), nombres: []}; VIAS.forEach(v => T[v[0]] = new Path2D());
  const mete = (P, f) => f.L.forEach(l => { for (let i = 0; i < l.length; i += 2) i ? P.lineTo(l[i], l[i + 1]) : P.moveTo(l[0], l[1]); if (f.tipo === 3) P.closePath(); }), de = k => C[k] || [];
  de('land').forEach(f => VERDE.test(f.p.kind) ? mete(T.verde, f) : ARENA.test(f.p.kind) && mete(T.arena, f)); [...de('ocean'), ...de('water_polygons')].forEach(f => mete(T.agua, f)); de('water_lines').forEach(f => mete(T.rio, f)); de('buildings').forEach(f => mete(T.casas, f)); de('street_polygons').forEach(f => mete(T.plaza, f));
  de('streets').forEach(f => { if (f.p.tunnel) return; if (f.p.kind === 'rail') return mete(T.tren, f); const c = CLASE(f.p.kind || ''); if (c) mete(T[c], f); });
  de('street_labels').forEach(f => { const c = CLASE(f.p.kind || ''); if (f.p.name && c && c !== 'senda' && f.p.kind !== 'service') f.L.forEach(l => T.nombres.push([c === 'grande' ? 1 : c === 'media' ? 2 : 4, f.p.name, l])); });
  de('water_polygons_labels').forEach(f => f.p.name && T.nombres.push([3, f.p.name, f.L[0], 'agua'])); de('place_labels').forEach(f => f.p.name && T.nombres.push([0, f.p.name, f.L[0], 'lugar'])); return T;
}
let tCua = 0; const repinta = () => { document.querySelectorAll('canvas.cal9').forEach(calles); mirando(); };  // lo que falló se pide otra vez a los 20 s, solo si sigue a la vista
function cuadro(n, x, y) {
  const k = `${n}/${x}/${y}`, c = CUA.get(k); if (c && (c.pide || !c.mal || Date.now() - c.mal < 2e4)) return c; const q = {mal: c?.mal || 0, pide: true}; CUA.set(k, q); if (CUA.size > 24) CUA.delete(CUA.keys().next().value);
  fetch(`api/calle/${k}.mvt`, {signal: AbortSignal.timeout(15000)}).then(async r => { if (!r.ok) throw 0; q.T = prepara(leeCuadro(new Uint8Array(await r.arrayBuffer()))); q.mal = 0; }).catch(() => { q.mal = Date.now(); }).finally(() => { q.pide = false; repinta(); if (q.mal) { clearTimeout(tCua); tCua = setTimeout(repinta, 20500); } }); return q;
}
const lienzo = (k, ox, oy, H, W = 360) => g.calles ? `<canvas class="cal9" aria-hidden="true" data-v="${[k, ox, oy, H, W].join()}"></canvas>` : '', MAR = .12;  // MAR: lo que sobra a cada lado, para que al deslizarse no se vea el borde
function calles(c) {
  const [k, ox, oy, H, W9 = 360] = c.dataset.v.split(',').map(Number), an = c.parentNode.clientWidth || W9, e = an / W9 * Math.min(3, devicePixelRatio || 1), A = W9 * (1 + 2 * MAR), B = H * (1 + 2 * MAR), w = Math.round(A * e), a = Math.round(B * e); if (c.width !== w || c.height !== a) { c.width = w; c.height = a; }
  const X = c.getContext('2d'), z = Math.log2(k / 256), n = Math.max(3, Math.min(14, Math.floor(z + 1e-9))), l = k / 2 ** n, x0 = ox + W9 * MAR, y0 = oy + H * MAR, f = Math.max(.3, Math.min(1.7, 2 ** ((z - 16) * .7))), L = []; let mal = 0;
  X.setTransform(e, 0, 0, e, 0, 0); X.fillStyle = '#1e1836'; X.fillRect(0, 0, A, B);
  const [bx, by] = c.closest('#aqui') ? [0, 0] : [W9 * MAR, H * MAR];  // el margen solo hace falta si el mapa se desliza
  for (let y = Math.floor((by - y0) / l); y * l + y0 < B - by; y++) for (let x = Math.floor((bx - x0) / l); x * l + x0 < A - bx; x++) { if (x < 0 || y < 0 || x >= 2 ** n || y >= 2 ** n) continue; const q = cuadro(n, x, y); if (q.mal) mal++; if (q.T) L.push([q.T, x * l + x0, y * l + y0]); }
  const cada = p => L.forEach(([T, x, y]) => { X.save(); X.beginPath(); X.rect(x, y, l, l); X.clip(); X.translate(x, y); X.scale(l, l); p(T); X.restore(); }), raya = (P, col, an) => { X.strokeStyle = col; X.lineWidth = an / l; X.stroke(P); }, llena = (P, col) => { X.fillStyle = col; X.fill(P); }; X.lineCap = X.lineJoin = 'round';
  cada(T => { llena(T.arena, '#4a3d4e'); llena(T.verde, '#1c3f45'); llena(T.agua, '#235c8c'); raya(T.rio, '#235c8c', 2.5 * f); llena(T.plaza, '#332a55'); });
  if (z > 14.6) cada(T => { X.save(); X.translate(0, 2.2 * f / l); llena(T.casas, '#120e22'); X.restore(); llena(T.casas, '#2c2449'); });
  cada(T => { if (z > 14.6) raya(T.senda, z > 15.4 ? VIAS[0][1] : '#352c55', VIAS[0][2] * f); raya(T.tren, '#4b4260', 1.6 * f); }); VIAS.slice(1).forEach(([v, , an]) => { if (z > 13.6 || v !== 'chica') cada(T => raya(T[v], '#171229', an * f + 2)); }); VIAS.slice(1).forEach(([v, col, an]) => { if (z > 13.6 || v !== 'chica') cada(T => raya(T[v], col, an * f)); });
  // nombres: pocos, sin repetir y sin encimarse
  const N = [], dichos = new Set(), cajas = [[A / 2 - 34, B / 2 - 34, A / 2 + 34, B / 2 + 34], [0, B - H * MAR - 58, W9 * MAR + 112, B], [A - W9 * MAR - 120, B - H * MAR - 22, A, B]]; let aguas = 0; L.forEach(([T, x, y]) => T.nombres.forEach(q => N.push([...q.slice(0, 2), q[2].map((v, i) => v * l + (i % 2 ? y : x)), q[3]]))); N.sort((a, b) => a[0] - b[0] || b[2].length - a[2].length); X.textAlign = 'center'; X.textBaseline = 'middle';
  for (const [pr, t, P, cl] of N) { if (dichos.size > (H > 210 ? 8 : 6)) break; if (dichos.has(t) || pr === 0 && z > 15.2 || cl === 'agua' && (z < 15.7 || ++aguas > 2) || pr > 3 && z < 15.7) continue; X.font = `${cl === 'lugar' ? 700 : 600} ${pr < 2 ? 12.5 : 11.5}px Onest, sans-serif`; const lar = X.measureText(t).width; let m = 0, x = P[0], y = P[1], g9 = 0;
    if (!cl) { const vis = (i) => P[i] > 0 && P[i] < A && P[i + 1] > 0 && P[i + 1] < B; for (let i = 0; i + 3 < P.length; i += 2) for (let j = i + 2; j < Math.min(P.length, i + 14); j += 2) { const dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], d = Math.hypot(dx, dy); if (d <= m) continue; const mx = (P[i] + P[j]) / 2, my = (P[i + 1] + P[j + 1]) / 2; let rec = true; for (let q = i + 2; q < j; q += 2) if (Math.abs((P[q] - P[i]) * dy - (P[q + 1] - P[i + 1]) * dx) / d > 4) rec = false; if (rec && mx > 0 && mx < A && my > 0 && my < B) { m = d; x = mx; y = my; g9 = Math.atan2(dy, dx); } } if (m < lar * .8) continue; if (Math.abs(g9) > Math.PI / 2) g9 += Math.PI; }
    const hx = (Math.abs(Math.cos(g9)) * lar + Math.abs(Math.sin(g9)) * 14) / 2 + 5, hy = (Math.abs(Math.sin(g9)) * lar + Math.abs(Math.cos(g9)) * 14) / 2 + 5, K = [x - hx, y - hy, x + hx, y + hy], b = [W9 * MAR, H * MAR]; if (K[0] < b[0] || K[1] < b[1] || K[2] > A - b[0] || K[3] > B - b[1] || cajas.some(q => K[0] < q[2] && q[0] < K[2] && K[1] < q[3] && q[1] < K[3])) continue;
    cajas.push(K); dichos.add(t); X.save(); X.translate(x, y); X.rotate(g9); X.lineWidth = 3.5; X.strokeStyle = cl === 'agua' ? '#1c4a72' : '#1a1430'; X.strokeText(t, 0, 0); X.fillStyle = cl === 'agua' ? '#a9d8ff' : pr < 2 ? '#f1e6ff' : '#c9bbe4'; X.fillText(t, 0, 0); X.restore(); }
  c.dataset.mal = mal; return mal;
}
function cadaKm(P, total) {  // dónde cae cada km. total: los km guardados, porque el trazo simplificado mide un poco menos
  const D = P.map((p, i) => i ? metros(P[i - 1], p) : 0), paso = total ? D.reduce((a, d) => a + d, 0) / total : 1000, R = []; let m = 0, meta = paso; if (!(paso > 100)) return R;
  D.forEach((d, i) => { while (d && m + d >= meta) { const f = (meta - m) / d; R.push([0, 1].map(j => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * f)); meta += paso; } m += d; }); return R;
}
const dicho = (K, e) => { const n = e.par?.length, q = n ? e.par.reduce((a, p) => a + p[2], 0) : 0, L = [K?.mejor && e.tt ? `Tu mejor tramo: a ${aKm(K.mejor.v)} por km, en el km ${K.mejor.km}.` : '', n ? `Paraste ${n === 1 ? 'una vez' : `${n} veces`}, ${reloj(q)} en total.` : e.tt ? 'No paraste.' : '']; return L.some(Boolean) ? `<p class="dic">${L.join(' ')}</p>` : ''; };
function trazo(e) {
  // el mundo mide 1 × 1 (Mercator), igual que los cuadros del mapa; k: cuánto mide en la pantalla
  const P = leePuntos(e.ruta), X = P.map(p => p[1] / 360 + .5), Y = P.map(p => .5 - Math.log(Math.tan(Math.PI / 4 + p[0] * RAD / 2)) / 2 / Math.PI), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, a = Math.max(...Y) - y0, k = Math.min(300 / (w || 1e-12), 190 / (a || 1e-12), 256 * 2 ** 17), ox = 180 - (x0 + w / 2) * k, oy = 141 - (y0 + a / 2) * k, Q = X.map((x, i) => [(ox + x * k).toFixed(1), (oy + Y[i] * k).toFixed(1)]), d = `M${Q.map(q => q.join(' ')).join('L')}`, z = Q.at(-1);
  const mapa9 = lienzo(k, ox, oy, 260);
  const K = calor(P, tiempos(e, P)), R = e.kms || [], len = R.length ? Math.max(...R) : 0, HK = R.length ? cadaKm(P, e.km).slice(0, R.length).map(([a, b], i) => `<g class="hito" transform="translate(${(ox + (b / 360 + .5) * k).toFixed(1)} ${(oy + (.5 - Math.log(Math.tan(Math.PI / 4 + a * RAD / 2)) / 2 / Math.PI) * k).toFixed(1)})"><g><circle r="9"/><text y="4">${i + 1}</text></g></g>`).join('') : '';
  return `<div class="lug ${mapa9 ? 'con' : ''}">${mapa9}<svg class="tra" viewBox="0 0 360 260" role="img" aria-label="Trazo de tu ruta">${[0, 1, 2, 3, 4, 5, 6].map(i => `<path class="niv" d="M-10 ${20 + i * 36}C80 ${i * 36 - 12} 130 ${66 + i * 36} 210 ${24 + i * 36}S320 ${i * 36} 370 ${38 + i * 36}"/>`).join('')}<path class="t0" d="${d}"/><path class="bri" d="${d}"/>${K ? `<g class="cal8">${tramos(K, i => Q[i])}</g>` : `<path class="t1" d="${d}" pathLength="1"/>`}${HK}${(e.par || []).map(([a, b, q]) => paro9([(ox + (b / 360 + .5) * k).toFixed(1), (oy + (.5 - Math.log(Math.tan(Math.PI / 4 + a * RAD / 2)) / 2 / Math.PI) * k).toFixed(1)], q)).join('')}<circle class="ini" cx="${Q[0][0]}" cy="${Q[0][1]}" r="7"/><circle class="fin" cx="${z[0]}" cy="${z[1]}" r="7"/></svg>${mapa9 ? LIBRE : ''}</div>${K ? `<div class="bley">${leyenda(K)}</div>` : ''}${dicho(K, e)}${R.length ? `<div class="kms">${R.map((x, i) => `<p><small>km ${i + 1}</small><i style="width:${Math.round(Math.min(...R) / x * 100)}%${K ? `;opacity:1;background:${tinte(Math.max(0, Math.min(1, (1000 / x - K.lo) / (K.hi - K.lo))))}` : ''}" class="${x === Math.min(...R) ? 'mej' : ''}"></i><b>${reloj(x)}</b></p>`).join('')}</div>` : ''}`;
}
const rutaDe = s => { const e = s.ejercicios.find(e => e.ruta); return e ? `<section class="rta"><div class="tit"><h3>${dm(new Date(s.empieza))}</h3><span>${num(e.km)} km, ${reloj(Math.round(e.seg / Math.max(.05, e.km)))} por km</span></div>${trazo(e)}</section>` : ''; };
const pRutas = L => { const R = L.filter(s => s.ejercicios.some(e => e.ruta)).slice(-(masR ? 40 : 3)).reverse(); return `<h2>Tus rutas</h2>${AQUI}${!g.activa && Object.values(g.plan?.dias || {}).flat().some(corre) ? '<button class="pri sal9" data-a="salgo">Salir a correr</button>' : ''}${R.length ? R.map(rutaDe).join('') : '<p class="m">El recorrido de cada carrera queda aquí.</p>'}${L.filter(s => s.ejercicios.some(e => e.ruta)).length > 3 ? `<button class="lk" data-a="masrutas">${masR ? 'Ver menos' : 'Ver todas'}</button>` : ''}`; };
// ---- dónde entrenas: la ubicación se toma una sola vez, al anotar la primera serie. Cada sesión guarda donde: {p: [lat, lon], n: nombre} ----
const CERCA = 150, junto = (a, b) => !!a && !!b && metros(a, b) < CERCA, conSeries = s => s.ejercicios.some(e => e.series.length); let buscaD = false, cambiaD = false;
const ALFILER = '<svg class="alf" viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1a8.500 8.500 0 0 0-8.500 8.500C1.500 15.500 10 23 10 23s8.500-7.500 8.500-13.500A8.500 8.500 0 0 0 10 1z" fill="var(--ac)"/><circle cx="10" cy="9.500" r="3.200" fill="#14101d"/></svg>';
const conocido = p => hechas().filter(s => s.donde?.n && junto(s.donde.p, p)).at(-1)?.donde.n;  // el más reciente: así manda tu última corrección
function lugares() {  // junta las sesiones por nombre y cercanía; el más visitado, primero
  const L = []; hechas().filter(s => s.donde && conSeries(s)).forEach(s => { const {p, n = ''} = s.donde, x = L.find(x => x.n === n && (n && (!p || !x.p) || junto(x.p, p))); if (x) { x.S.push(s); if (p) x.p = p; } else L.push({n, p, S: [s]}); });
  return L.sort((a, b) => b.S.length - a.S.length || b.S.at(-1).empieza - a.S.at(-1).empieza);
}
function anotaDonde(id, d) {
  const s = g.activa?.id === id ? g.activa : g.sesiones[id]; if (!s || s.borrada) return; s.donde = {...s.donde, ...d};
  if (s !== g.activa) { s.u = AHORA(); if (!g.sucias.includes(id)) g.sucias.push(id); } guarda();
}
function pDonde(s) {
  if (!s || !conSeries(s)) return ''; const n = s.donde?.n; let x;
  if (n && !cambiaD) x = `<button class="fi" data-a="cambiad"><b>${ALFILER}${h(n)}</b><span>Cambiar</span></button>`;
  else if (buscaD) x = `<p class="m s" role="status">${ALFILER}Buscando dónde estás…</p>`;
  else if (!s.donde && perm === 'prompt' && conGps()) x = `<button class="fi" data-a="donde"><b>${ALFILER}Guardar dónde entrenas</b><span>Activar</span></button>`;
  else x = `<p>${ALFILER}${s.donde?.p && !n ? '¿Cómo se llama este lugar?' : '¿Dónde entrenas?'}</p><div class="tip">${[...new Set([...lugares().map(x => x.n).filter(Boolean).slice(0, 4), 'Parque', 'Gym', 'Casa'])].slice(0, 5).map(x => `<button data-a="llama" data-id="${h(x)}" aria-pressed="${x === n}">${h(x)}</button>`).join('')}<button data-a="llama" data-id="">Otro</button></div>`;
  return `<div id="donde">${x}</div>`;
}
const sesionD = () => g.activa || g.sesiones[fin], pintaD = () => { const D = $('donde'); if (D) D.outerHTML = pDonde(sesionD()); };  // solo ese cuadro: no borra lo que estés escribiendo
function ubicaD() {
  const s = sesionD(); if (!s || s.donde?.p || buscaD || !conGps()) return; buscaD = true;
  const fin9 = () => { buscaD = false; pintaD(); };
  navigator.geolocation.getCurrentPosition(({coords: c}) => {
    perm = 'granted'; negado = false; if (c.accuracy <= CERCA) { const p = [c.latitude, c.longitude].map(v => Math.round(v * 1e5) / 1e5), n = (g.activa?.id === s.id ? g.activa : g.sesiones[s.id])?.donde?.n || conocido(p); anotaDonde(s.id, {p, ...(n ? {n} : {})}); if (g.activa?.id !== s.id) sincroniza(); } fin9();
  }, x => { if (x.code === 1) { negado = true; perm = 'denied'; } fin9(); }, {enableHighAccuracy: true, maximumAge: 60000, timeout: 20000}); pintaD();
}
function pLugares() {
  const L = lugares(); if (!L.length) return ''; const C = L.filter(x => x.p); let m = '';
  if (C.length) {
    const Q = C.map(({p}) => [p[1] / 360 + .5, .5 - Math.log(Math.tan(Math.PI / 4 + p[0] * RAD / 2)) / 2 / Math.PI]), [X, Y] = [0, 1].map(i => Q.map(q => q[i])), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, a = Math.max(...Y) - y0, k = Math.min(270 / (w || 1e-12), 130 / (a || 1e-12), 256 * 2 ** 16), ox = 180 - (x0 + w / 2) * k, oy = 122 - (y0 + a / 2) * k, f = lienzo(k, ox, oy, 230);
    m = `<div class="lug ${f ? 'con' : ''}">${f}<svg class="tra" viewBox="0 0 360 230" role="img" aria-label="Mapa de los lugares donde entrenas">${C.map((x, i) => `<g class="alf9" transform="translate(${(ox + Q[i][0] * k).toFixed(1)} ${(oy + Q[i][1] * k).toFixed(1)})"><path d="M0 0C-5-9-15-15-15-26a15 15 0 0 1 30 0C15-15 5-9 0 0z"/><text y="-21">${L.indexOf(x) + 1}</text></g>`).reverse().join('')}</svg>${f ? LIBRE : ''}</div>`;
  }
  return `<h2>Dónde entrenas</h2><section class="rta lgs">${m}${L.map((x, i) => { const E = [...new Set(x.S.flatMap(s => s.dia === 'R' ? s.ejercicios.filter(e => e.series.length).map(e => e.n) : [s.dia === 'M' ? NOM.M : 'Gym']))].slice(0, 3).join(', '); return `<button class="fi" data-a="renombra" data-id="${i}" aria-label="Cambiar el nombre de ${h(x.n || 'lugar sin nombre')}"><i>${i + 1}</i><b>${h(x.n || 'Ponle nombre')}<small>${h(E)}</small></b><span>${x.S.length} ${x.S.length === 1 ? 'vez' : 'veces'}<br>${dm(new Date(x.S.at(-1).empieza))}</span></button>`; }).join('')}</section>`;
}
let masR = false, ojo = null, sinGps = ''; const conGps = () => g.gps !== false && !!navigator.geolocation;
const kmGps = L => L.reduce((a, p, i) => a + (i ? metros(L[i - 1], p) : 0), 0) / 1000;
function graba() {  // el GPS del celular, solo mientras corres y con la pantalla encendida
  const e = g.activa?.ejercicios.find(e => e.ini); if (!e || !e.gps && !conGps() || ojo !== null || !navigator.geolocation) return; e.gps ||= []; sinGps = '';
  ojo = navigator.geolocation.watchPosition(({coords: c}) => { const t = AHORA(); llego(c); if (c.accuracy > 35) return; const p = [Math.round(c.latitude * 1e5) / 1e5, Math.round(c.longitude * 1e5) / 1e5, Math.round(t)], u = e.gps.at(-1); if (u && metros(u, p) < 8) return; const k = Math.floor(kmGps(e.gps)); e.gps.push(p); sinGps = ''; if (Math.floor(kmGps(e.gps)) > k) navigator.vibrate?.([300, 120, 300]); if (e.gps.length % 5 < 2) guarda(); late(); }, x => { malA = x.code; sinGps = x.code === 1 ? 'Sin permiso de ubicación: la ruta no se graba, el tiempo sí.' : 'Buscando señal del GPS…'; late(); }, {enableHighAccuracy: true, maximumAge: 0, timeout: 20000});
}
function enVivo(e) {  // km y ritmo mientras corres; el mapa lo lleva mirando()
  const k = kmGps(e.gps), t = sinGps || (k < .02 ? 'Buscando señal del GPS…' : `${k.toFixed(2).replace('.', ',')} km${k > .2 ? `, ${reloj(Math.round(largo(e) / k))} por km` : ''}`); if ($('vivo')) $('vivo').textContent = t;
  if (!$('bolsillo').hidden) { $('bolsillo').querySelector('b').textContent = reloj(largo(e)); $('bolsillo').querySelector('p').textContent = t; }
}
// ---- dónde estás: el GPS se prende solo con el mapa a la vista. Esa posición vive en la memoria: no se guarda ni se manda ----
const AQUI = '<div id="aqui"></div>'; let aqui = null, mira = null, malA = 0, perm = '', negado = false, visto9 = null, veo = false;
const ojeo = new IntersectionObserver(E => { veo = E.at(-1).isIntersecting; mirando(); });
let rumbo = null, ancla = null, todo9 = false, antes9 = null;  // rumbo: hacia dónde vas, en grados; ancla: el último punto con que se calculó
const llego = c => { const q = [c.latitude, c.longitude]; if (c.accuracy <= 35) { const d = ancla ? metros(ancla, q) : 0; if (d >= 8) { const v = c.heading >= 0 && c.speed > .5 ? c.heading : Math.atan2((q[1] - ancla[1]) * Math.cos(q[0] * RAD), q[0] - ancla[0]) / RAD; rumbo = rumbo === null ? v : rumbo + ((v - rumbo) % 360 + 540) % 360 - 180; } if (!ancla || d >= 8) ancla = q; }
  aqui = {p: [Math.round(c.latitude * 1e5) / 1e5, Math.round(c.longitude * 1e5) / 1e5], m: Math.round(c.accuracy), t: Date.now()}; malA = 0; };
async function permiso() {  // si aún no lo diste, se pide con un toque: un aviso sin motivo se suele rechazar, y el navegador ya no vuelve a preguntar
  let x = 'prompt'; try { const q = await navigator.permissions.query({name: 'geolocation'}); x = q.state; q.onchange = () => { negado = false; permiso(); }; } catch { if (perm === 'granted') x = perm; }
  perm = x === 'granted' && negado ? 'denied' : x; mirando();
}
function mirando() {
  const T = $('aqui'); if (T !== visto9) { ojeo.disconnect(); visto9 = T; veo = false; if (T) ojeo.observe(T); }
  const si = !!T && veo && document.visibilityState === 'visible' && $('bolsillo').hidden && ojo === null && perm === 'granted' && !!navigator.geolocation;
  if (!si && mira !== null) { navigator.geolocation.clearWatch(mira); mira = null; }
  if (si && mira === null) { malA = 0; if (aqui && Date.now() - aqui.t > 12e4) aqui = null; mira = navigator.geolocation.watchPosition(x => { llego(x.coords); mirando(); }, x => { malA = x.code; if (x.code === 1) { navigator.geolocation.clearWatch(mira); mira = null; negado = true; perm = 'denied'; permiso(); } mirando(); }, {enableHighAccuracy: true, maximumAge: 5000, timeout: 20000}); }
  if (T && veo && $('bolsillo').hidden) dibujaAqui(T);
}
function dibujaAqui(T) {
  const e = g.activa?.ejercicios.find(e => e.ini && e.gps), no = !navigator.geolocation || (ojo === null ? perm === 'denied' : malA === 1), pide = !no && ojo === null && perm === 'prompt', falta = +T.querySelector('canvas')?.dataset.mal > 0;
  const dice = no ? 'Entreno no tiene permiso para ver tu ubicación. Actívalo en los ajustes del navegador.' : pide ? '' : aqui ? '' : malA ? 'Sin señal del GPS. Acércate a una ventana o revisa que la ubicación del celular esté encendida.' : 'Buscando dónde estás…';
  const nota = malA ? 'Sin señal: tu última posición' : falta ? 'Sin conexión: faltan calles' : aqui?.m > 100 ? 'Ubicación aproximada' : '';
  const H = e ? 264 : 230, G = e?.gps || [], todo = todo9 && G.length > 1; T.classList.toggle('gr', !!e);
  const k9 = [no, pide, dice, nota, aqui?.p, aqui && Math.round(aqui.m / 5), rumbo && Math.round(rumbo), G.length, H, todo, g.calles].join('|'); if (T.dataset.k === k9) return; T.dataset.k = k9;
  if (no || pide || !aqui) { antes9 = null; T.innerHTML = `<div class="est">${pide ? '<button class="seg" data-a="ubica">Ver dónde estoy</button><small>Mirar el mapa no guarda nada</small>' : `<p role="status">${dice}</p>`}</div>`; return; }
  if (!T.querySelector('.lug')) { antes9 = null; T.innerHTML = `<div class="lug"><div class="mv"><svg class="tra rut" aria-hidden="true"><path class="t0"/><path class="bri"/><path class="t1"/><g class="cal8"></g><g class="paros"></g><path class="luz"/><circle class="ini" r="7"/></svg></div><svg class="tra pun9" role="img" aria-label="Mapa de dónde estás"><radialGradient id="haz" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="50"><stop offset=".15" stop-color="#8fd6ff" stop-opacity=".95"/><stop offset="1" stop-color="#8fd6ff" stop-opacity="0"/></radialGradient><g class="aca"><circle class="halo"/><circle class="onda" r="12"/><path class="cono" d="M0 0L-24 -44A50 50 0 0 1 24 -44Z" fill="url(#haz)"/><circle class="yo" r="8"/></g></svg><small class="nota" role="status"></small><div class="lley"></div><button class="ver9" data-a="encuadra"></button>${LIBRE}</div>`; }
  const q = x => T.querySelector(x), mundo9 = p => [p[1] / 360 + .5, .5 - Math.log(Math.tan(Math.PI / 4 + p[0] * RAD / 2)) / 2 / Math.PI], yo = mundo9(aqui.p), L = menosPuntos(G.length ? [...G, aqui.p] : [aqui.p, aqui.p], 4).map(mundo9);
  let W = 256 * 2 ** 16, [cx, cy] = yo; if (todo) { const X = L.map(p => p[0]), Y = L.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y); W = Math.min(W, 290 / (x1 - x0 || 1e-12), (H - 134) / (y1 - y0 || 1e-12)); cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; }
  const ox = 180 - cx * W, oy = (todo ? H / 2 + 6 : H / 2) - cy * W, en = p => [+(ox + p[0] * W).toFixed(1), +(oy + p[1] * W).toFixed(1)];
  // todo se cambia en su sitio, sin rehacerlo: así nada parpadea ni reinicia su movimiento
  if (g.calles) { if (!q('canvas')) q('.mv').insertAdjacentHTML('afterbegin', lienzo(W, ox, oy, H)); const c = q('canvas'); c.dataset.v = [W, ox, oy, H].join(); calles(c); }
  T.querySelectorAll('svg').forEach(x => x.setAttribute('viewBox', `0 0 360 ${H}`)); q('.lug').classList.toggle('con', !!g.calles); q('.osm').hidden = !g.calles; q('.nota').textContent = nota; q('.nota').hidden = !nota;
  const d = G.length ? `M${L.map(p => en(p).join(' ')).join('L')}` : ''; T.querySelectorAll('.rut>path').forEach(x => x.setAttribute('d', d)); const ini = q('.rut .ini'); ini.style.display = G.length ? '' : 'none'; if (G.length) ['cx', 'cy'].forEach((k, i) => ini.setAttribute(k, en(L[0])[i]));
  const O9 = G.length > 2 ? escoge(G) : [], F = O9.length ? pausas(G) : null, KL = F && calor(O9.map(i => G[i]), O9.map(i => F.mov[i])); q('.cal8').innerHTML = tramos(KL, i => en(mundo9(G[O9[i]]))); q('.paros').innerHTML = F ? F.par.map(p => paro9(en(mundo9(p)), p[2])).join('') : ''; q('.lley').innerHTML = leyenda(KL);
  const K = cadaKm(G), N = T.querySelectorAll('.hito'); N.forEach((x, i) => i >= K.length && x.remove()); K.forEach((p, i) => { let x = N[i]; if (!x) { x = document.createElementNS('http://www.w3.org/2000/svg', 'g'); x.setAttribute('class', 'hito'); x.innerHTML = `<g><circle r="11"/><text y="4.5">${i + 1}</text></g>`; q('.rut').append(x); } x.setAttribute('transform', `translate(${en(mundo9(p)).join(' ')})`); });
  const [px, py] = en(yo); q('.aca').style.transform = `translate(${px}px,${py}px)`; q('.halo').setAttribute('r', Math.min(400, Math.max(16, aqui.m * W / (2 * Math.PI * 6371e3 * Math.cos(aqui.p[0] * RAD)))).toFixed(1)); q('.aca').classList.toggle('no', !!malA); q('.cono').style.transform = `rotate(${rumbo || 0}deg)`; q('.cono').style.display = rumbo === null || malA ? 'none' : '';
  const b = q('.ver9'); b.hidden = G.length < 2; b.textContent = todo ? 'Seguirme' : 'Ver todo';
  const dx = antes9 ? (cx - antes9.cx) * W : 0, dy = antes9 ? (cy - antes9.cy) * W : 0; if (antes9 && !todo && !antes9.todo && antes9.H === H && (dx || dy) && Math.hypot(dx, dy) < 120 && !matchMedia('(prefers-reduced-motion:reduce)').matches) q('.mv').animate([{transform: `translate(${dx / 3.6}%,${dy / H * 100}%)`}, {transform: 'none'}], {duration: 900, easing: 'ease-out'});
  antes9 = {cx, cy, todo, H};
}
let suelta = 0; const sal = () => { $('bolsillo').hidden = true; clearTimeout(suelta); $('v').querySelector('[data-a=bolsillo]')?.focus({preventScroll: true}); };
$('bolsillo').addEventListener('pointerdown', () => { clearTimeout(suelta); suelta = setTimeout(sal, 1500); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(x => $('bolsillo').addEventListener(x, () => clearTimeout(suelta))); $('bolsillo').addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('bolsillo').hidden) sal(); });
const deja = () => { if (ojo !== null) navigator.geolocation.clearWatch(ojo); ojo = null; };
function pCorre(e, i) {
  if (e.ini) { const C = cieloDe(); return `<div class="act co ${e.gps ? 'conm' : 'va'}">${e.gps ? AQUI : `<div class="esce" style="${pinCielo(C)}" aria-hidden="true"><svg viewBox="0 0 390 250" preserveAspectRatio="xMidYMax slice">${astro()}<g class="capa1">${cerro(140, 34, 1, 2.2, C[3])}</g><g class="capa2">${cerro(190, 24, 2, .6, C[4])}</g></svg></div>`}<h1 tabindex="-1">Corriendo</h1><p class="gra" id="cron">${reloj(largo(e))}</p>${e.gps ? `<p id="vivo"></p><button class="seg bol" data-a="bolsillo"><b>Modo bolsillo</b><small>Pantalla negra, sin toques</small></button>` : ''}<p class="m s">${e.gps ? '' : 'Puedes bloquear el celular: el tiempo sigue. '}Meta de hoy: ${e.tc ? cuanto(e) : e.larga ? `${num(e.larga)} km` : `${e.min} min`}.</p>${FUE.includes(e.tc) && e.tc !== 'lar' ? `<p>${TC[e.tc][1](e.min || 30)}</p>` : ''}<button class="pri" data-a="paro" data-id="${i}">Ya terminé de correr</button></div>`; }
  if (e.seg) return `<div class="act co"><h1 tabindex="-1">Corriste ${reloj(e.seg)}</h1><label class="m" for="km">¿Cuántos km?</label><input id="km" type="text" inputmode="decimal" value="${e.km ? num(e.km) : ''}" placeholder="opcional"><p class="m s">${g.conReloj ? 'Si lo dejas vacío, lo pone tu reloj.' : 'Míralo en tu reloj, o déjalo vacío.'}</p><button class="pri" data-a="otro">Seguir</button><button class="lk s" data-a="nocorrio" data-id="${i}">No era, quitar esta carrera</button></div>`;
  if (e.tc) return `<div class="act co">${barras(DIB[e.tc], 'jun gr')}<h1 tabindex="-1">${TC[e.tc][0]}</h1><p class="gr2">${e.r ? `${e.r} × ${mts(e.m).replace(/ (k?m)$/, '<small> $1</small>')}` : e.larga || e.meta5 ? `${num(e.larga || e.meta5)}<small> km</small>` : `${e.min}<small> min</small>`}</p><p class="m">${guia(e)}</p>${CAR().ritmos?.[e.tc] && !e.busca ? `<p class="m s">Ritmo por km: ${h(CAR().ritmos[e.tc])}</p>` : ''}<button class="pri" data-a="corro" data-id="${i}">Empezar a correr</button>${AQUI}<button class="seg gps" data-a="gps" aria-pressed="${conGps()}"><b>Grabar la ruta con GPS</b><small>${conGps() ? 'Sí' : 'No'}</small></button><p class="m s">¿Prefieres otra?</p>${chips(e.tc)}${e.opcional ? '' : `<button class="lk s" data-a="salta" data-id="${i}">Hoy no corro</button>`}</div>`;
  return `<div class="act co"><h1 tabindex="-1">Correr</h1><p class="m s">A un ritmo en el que puedas conversar. Si te cuesta, alterna 3 minutos corriendo y 1 caminando.</p><p><b>${linea(e, e)}</b></p><button class="pri" data-a="corro" data-id="${i}">Empezar a correr</button>${AQUI}${e.opcional ? '' : `<button class="lk s" data-a="salta" data-id="${i}">Saltar este</button>`}</div>`;
}
const conCam = e => /dominada|fondo/i.test(e.n) && !!navigator.mediaDevices?.getUserMedia, bCam = (e, i) => conCam(e) ? `<button class="seg gps" data-a="camara" data-id="${i}"><b>Contar con la cámara</b><small>Sin tocar el celular</small></button>` : '';  // aquí y no en camara.js: la primera pintada ocurre antes de que ese archivo cargue
function pActiva() {
  const a = g.activa, i = abierto ?? pend(a), t = a.empieza ? reloj((AHORA() - a.empieza) / 1000) : '0:00', nada = !a.ejercicios.some(e => hizo(e) || e.ini);
  const cab = `<div class="cab"><span class="m">${h(nom(a.dia)[0].toUpperCase() + nom(a.dia).slice(1))}</span><b id="reloj">${t}</b><button class="lk" data-a="${nada ? 'cancela' : 'termina'}">${nada ? 'Salir' : 'Terminé'}</button></div>`;
  const lista = `<div class="car">${a.ejercicios.map((e, j) => j === i ? '' : `<button class="fi ${listo(e) ? 'ya' : ''}" data-a="abre" data-id="${j}"><b>${h(e.n)}</b><span>${listo(e) ? 'Listo' : e.salta && !hizo(e) ? 'Saltado' : e.opcional && !hizo(e) ? 'Opcional' : e.tc ? queCorre(e) : corre(e) ? `${e.min} min` : `${e.series.length} de ${e.meta}`}</span></button>`).join('')}</div>`;
  if (i < 0) return `${cab}<div class="act"><h1 tabindex="-1">Eso es todo</h1><p class="m">Hiciste lo de hoy.</p><button class="pri" data-a="termina">Terminé</button></div>${pDonde(a)}${lista}`;
  if (corre(a.ejercicios[i])) return `${cab}${pCorre(a.ejercicios[i], i)}${lista}`;
  if (a.ejercicios[i].prueba) { const e = a.ejercicios[i], v = e.series[0]?.reps; return `${cab}<div class="act ${cla(e, a.dia)}"><h1 tabindex="-1">${h(e.n)}: tu máximo</h1><p class="m s">Calienta con unas pocas fáciles y descansa 2 minutos. Después haz todas las que te salgan bien; para cuando la siguiente ya saldría mal.</p><label class="m" for="max">¿Cuántas seguidas?</label><input id="max" type="text" inputmode="numeric" value="${v || ''}"><button class="pri" data-a="maximo" data-id="${i}">Guardar mi máximo</button>${bCam(e, i)}<button class="lk s" data-a="salta" data-id="${i}">Hoy no, saltar</button></div>${pDonde(a)}${lista}`; }
  const e = a.ejercicios[i], k = e.series.length, paso = (c, v, u) => `<div class="pas"><button data-a="menos" data-id="${c}" aria-label="Menos ${u}">−</button><div><b>${v}</b><small>${u}</small></div><button data-a="mas" data-id="${c}" aria-label="Más ${u}">+</button></div>`;
  return `${cab}<div class="act ${cla(e, a.dia)}"><h1 tabindex="-1">${h(e.n)}</h1><p class="m s">${e.segundos ? 'A ritmo cómodo.' : `${h(e.por)}. Para cuando sientas que te quedan 2.`}</p>${!e.segundos && !e.corporal && !k && i === 0 ? `<p class="s">Antes, 10 suaves con ${num(baja(e.kg / 2, e.inc))} kg para calentar.</p>` : ''}
${e.metas ? `<div class="srs">${e.metas.map((r, j) => `<div class="${j < k ? 'si' : j === k ? 'es' : ''}"><i style="height:${Math.round(r / Math.max(...e.metas) * 44)}px"></i>${j === k ? `<mark>${r}</mark>` : `<span>${r}</span>`}</div>`).join('')}</div>` : `<div class="ava" aria-hidden="true">${Array.from({length: e.meta}, (_, j) => `<i class="${j < k ? 'si' : j === k ? 'es' : ''}"></i>`).join('')}</div>`}${e.segundos || e.metas ? '' : paso('kg', e.kg ? num(e.kg) : '0', e.corporal ? 'kg extra' : 'kg')}${paso('reps', e.reps, e.segundos ? 'segundos' : 'repeticiones')}
<button class="pri" data-a="serie" data-id="${i}">${k >= e.meta ? 'Una serie más' : `Serie ${k + 1} de ${e.meta} hecha`}</button>${bCam(e, i)}${k ? `<div class="hec">${e.series.map((s, j) => `<button data-a="deshaz" data-id="${j}" aria-label="Quitar la serie ${j + 1}">${e.segundos ? s.reps + ' s' : `${s.kg ? num(s.kg) + ' × ' : ''}${s.reps}`} ✕</button>`).join('')}</div>` : ''}${listo(e) ? '' : `<button class="lk s" data-a="salta" data-id="${i}">Saltar este</button>`}</div>${pDonde(a)}${lista}`;
}
function pFin() {
  const s = g.sesiones[fin], n = s.ejercicios.reduce((a, e) => a + e.series.length, 0), d = s.dia === 'M' ? null : s.dia;
  return `${cumbre('Bien hecho', 'Un día más en la ruta.')}${celebra(fin)}<p class="gra">${mins(s)} min</p><p class="m">${s.ejercicios.filter(e => e.prueba).map(e => `Tu máximo en ${h(e.n.toLowerCase())}: ${e.series[0].reps}. `).join('')}${[n ? `${n} ${n === 1 ? 'serie' : 'series'}` : '', ...s.ejercicios.filter(e => e.seg).map(e => `${Math.max(1, Math.round(e.seg / 60))} min corriendo${e.km ? `, ${num(e.km)} km` : ''}`)].filter(Boolean).join(' y ')}. ${g.sucias.includes(fin) ? 'Guardado en tu celular; llegará a gtd cuando haya conexión.' : 'Sincronizado con tu PC.'}</p>${pDonde(s)}${rutaDe(s)}
${d ? `<h2>La próxima vez</h2><div class="car">${s.ejercicios.map(e => { const p = g.plan.dias[d].find(x => x.n === e.n); return p ? `<div class="fi"><b>${h(e.n)}</b><span>${linea(p, sugiere(p, d))}</span></div>` : ''; }).join('')}</div>` : ''}<button class="pri" data-a="cierra">Listo</button>`;
}
function pinta(foco) {
  if (M.tablero && ANCHO.matches && vista === 'progreso') vista = 'tablero'; if (!ANCHO.matches && vista === 'tablero') vista = 'progreso';
  const y = foco ? null : $('mundo')?.scrollTop; if (foco) { sel = null; abierta = 0; }
  const V = $('v'), N = $('nav'), K = M.tablero && ANCHO.matches ? ['tablero', 'hoy', 'plan'] : ['hoy', 'plan', 'progreso']; V.className = `${foco || !V.firstChild ? 'entra ' : ''}v-${vista}`; const mapa9 = $('aqui'); V.innerHTML = M[vista](); if (mapa9) $('aqui')?.replaceWith(mapa9);
  if (N.dataset.k !== K.join()) { N.dataset.k = K.join(); N.innerHTML = K.map(k => `<button data-a="ir" data-id="${k}">${icono(k === 'tablero' ? 'progreso' : k)}${may(k)}</button>`).join(''); }
  N.style.setProperty('--n', K.indexOf(vista)); [...N.children].forEach((b, i) => K[i] === vista ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); document.querySelector('meta[name=theme-color]').content = V.querySelector('.cum') ? cieloDe()[0] : '#14101d';
  const m = $('mundo'); if (m) m.scrollTop = y ?? m.dataset.y * m.scrollHeight - m.clientHeight * .45;
  if (foco) { scrollTo(0, 0); $('v').querySelector('h1')?.focus({preventScroll: true}); }
  V.querySelectorAll('canvas.cal9').forEach(calles); mirando();
}
let tA, totP = 0; function aviso(t) { $('aviso').textContent = t; $('aviso').hidden = false; clearTimeout(tA); tA = setTimeout(() => $('aviso').hidden = true, 4000); }
// ---- descanso: se cuenta con la hora, así no se atrasa si la pantalla se apaga ----
function suena() { try { [0, .25, .5].forEach(t => { const o = son.createOscillator(), v = son.createGain(); o.frequency.value = 880; v.gain.value = .25; o.connect(v).connect(son.destination); o.start(son.currentTime + t); o.stop(son.currentTime + t + .14); }); } catch {} navigator.vibrate?.([200, 100, 200]); }
function late() {
  const a = g.activa, p = a?.pausa, r = $('reloj'); if (r && a?.empieza) r.textContent = reloj((AHORA() - a.empieza) / 1000); const cr = $('cron'), ce = a?.ejercicios.find(e => e.ini); if (cr && ce) cr.textContent = reloj(largo(ce)); if (ce?.gps) enVivo(ce); else $('bolsillo').hidden = true; mirando();
  if (!p) { $('pausa').hidden = true; return; }
  const q = Math.ceil((p - AHORA()) / 1000); if (q <= 0) { a.pausa = 0; guarda(); $('pausa').hidden = true; if (q > -5) suena(); aviso('A la siguiente serie'); return; }
  if ($('pausa').hidden) { totP = q; $('pausa').innerHTML = '<span>Descansa</span><b></b><button data-a="mas30">+30 s</button><button data-a="sinpausa">Ya</button>'; $('pausa').hidden = false; } totP = Math.max(totP, q); $('pausa').style.setProperty('--q', q / totP); $('pausa').querySelector('b').textContent = reloj(q);
}
async function prende() { try { if (g.activa && !g.activa.ejercicios.some(e => e.ini && !e.gps) && document.visibilityState === 'visible' && !luz) { luz = await navigator.wakeLock.request('screen'); luz.addEventListener('release', () => luz = null); } } catch {} }
const cual = () => { const a = g.activa; return a.ejercicios[abierto ?? pend(a)]; };
const mueve = (c, s) => { const e = cual(); if (c === 'kg') e.kg = Math.max(0, Math.round((e.kg + s * e.inc) * 100) / 100); else e.reps = Math.max(1, e.reps + s * (e.segundos ? 10 : 1)); guarda(); pinta(); $('v').querySelector(`[data-a=${s > 0 ? 'mas' : 'menos'}][data-id=${c}]`)?.focus({preventScroll: true}); };
const A = {
  ve(id) { sel = !id || sel === id ? null : id; if (id[0] === 's') { abierta = +id.slice(1); pinta(); const m = $('mundo'), b = m.querySelector(`[data-id=d${lejos(dias(abierta)[3])}]`); if (b) m.scrollTop = b.offsetTop - m.clientHeight * .45; return; } const n = $('nivel'); n.innerHTML = detalle(); n.className = grande() ? 'gr' : ''; n.scrollTop = 0; document.querySelectorAll('.mundo [data-a=ve]').forEach(b => b.classList.toggle('sel', b.dataset.id === sel)); },
  ir(v) { vista = v; pinta(1); },
  vermas() { mas = !mas; pinta(); $('v').querySelector('[data-a=vermas]')?.focus({preventScroll: true}); },
  cambia(d) { elige = d; pinta(1); },
  hora(c) { const H = HOR(); g.horario = {...g.horario, [c]: 'mtn'[('mtn'.indexOf(H[c]) + 1) % 3]}; guarda(); pinta(); $('v').querySelector(`[data-a=hora][data-id=${c}]`)?.focus({preventScroll: true}); },
  empieza(id) { const [d, m] = id.split(':'), P = g.plan.dias[d].filter(e => !m || momento(e, d) === m); g.activa = {id: (crypto.randomUUID?.() || AHORA() + '-' + Math.random().toString(36).slice(2)), dia: 'AB'.includes(d) && P.every(corre) ? 'R' : d, empieza: 0, ultima: 0, pausa: 0, ejercicios: P.map(e => { const x = sugiere(e, d); return {...e, meta: x.series, kg: x.kg, reps: x.reps, por: x.por, series: [], larga: x.larga || 0, ...(x.tc ? {tc: x.tc, busca: x.busca || 0, min: x.min || 0, meta5: x.meta5 || 0, r: x.r || 0, m: x.m || 0} : {}), ...(x.metas ? {metas: x.metas} : {}), ...(x.prueba ? {prueba: true} : {}), salta: descansa(e) > 0}; })}; abierto = null;
    const E = g.activa.ejercicios; if (!E.some(e => !e.salta && !e.opcional)) { if (E.some(e => !e.salta)) E.forEach(e => { if (!e.salta) e.opcional = false; }); else E.forEach(e => { e.salta = false; }); }  // si lo principal descansa, toca lo opcional; si todo descansa y quiere entrenar, manda la persona
    guarda(); prende(); pinta(1); },
  cancela() { deja(); g.activa = null; guarda(); pinta(1); late(); },
  tipo(t) { const e = cual(), x = carrera(t); Object.assign(e, {larga: 0, meta5: 0, min: 0, busca: 0, r: 0, m: 0}, x); guarda(); pinta(); $('v').querySelector(`[data-a=tipo][data-id=${t}]`)?.focus({preventScroll: true}); },
  corro(i) { const a = g.activa, t = AHORA(); a.empieza ||= t; a.ultima = t; a.pausa = 0; a.ejercicios[i].ini = t; a.ejercicios[i].t0 = t; abierto = +i; todo9 = false; const con = conGps(); if (con) { a.ejercicios[i].gps = []; graba(); } guarda(); if (!con) luz?.release().catch(() => {}); prende(); pinta(1); late(); },
  gps() { g.gps = !conGps(); guarda(); pinta(); $('v').querySelector('[data-a=gps]')?.focus({preventScroll: true}); },
  bolsillo() { $('bolsillo').hidden = false; $('bolsillo').focus(); prende(); late(); },
  encuadra() { todo9 = !todo9; mirando(); },
  salgo() {  // del mapa a la carrera: deja lista solo la de correr; lo demás queda a un toque
    const D = g.plan.dias, d = D.R?.some(corre) ? 'R' : Object.keys(D).find(k => D[k].some(corre)); if (g.activa || !d) return; g.gps = true; fin = null; vista = 'hoy'; A.empieza(d); const E = g.activa.ejercicios; abierto = E.findIndex(corre); E.forEach((e, i) => e.salta = i !== abierto); guarda(); pinta(1); },
  ubica() { perm = 'granted'; negado = false; mirando(); },
  masrutas() { masR = !masR; pinta(); },
  paro(i) { const a = g.activa, e = a.ejercicios[i]; e.seg = Math.max(1, Math.round(largo(e))); e.ini = 0; deja(); if (e.gps) { const R = resume(e.gps); if (R) Object.assign(e, {ruta: R.ruta, tt: R.tt, par: R.par, kms: R.kms, km: R.km}); delete e.gps; } a.ultima = AHORA(); abierto = +i; guarda(); prende(); pinta(1); },
  nocorrio(i) { const a = g.activa, e = a.ejercicios[i]; e.seg = e.km = 0; for (const k of ['ruta', 'kms', 'tt', 'par']) delete e[k]; if (!a.ejercicios.some(hizo)) a.empieza = 0; guarda(); pinta(1); },
  otro() { abierto = null; pinta(1); },
  abre(i) { abierto = +i; g.activa.ejercicios[i].salta = false; guarda(); pinta(1); },
  salta(i) { g.activa.ejercicios[i].salta = true; abierto = null; guarda(); pinta(1); },
  menos(c) { mueve(c, -1); }, mas(c) { mueve(c, 1); },
  serie(i) {
    try { son ||= new AudioContext(); son.resume(); } catch {}
    const a = g.activa, e = a.ejercicios[i], t = AHORA(); a.empieza ||= t; a.ultima = t; if (!e.series.length) e.t0 = t; e.series.push({kg: e.segundos ? 0 : e.kg, reps: e.reps}); if (e.metas) e.reps = e.metas[e.series.length] ?? e.reps;
    if (e.series.length === e.meta) abierto = null; else abierto = +i;
    a.pausa = pend(a) >= 0 || !listo(e) ? t + e.descanso * 1000 : 0; guarda(); prende(); if (perm === 'granted') ubicaD(); pinta(e.series.length === e.meta); late();
  },
  donde() { ubicaD(); }, cambiad() { cambiaD = true; pintaD(); },
  llama(n) {
    const s = sesionD(); n ||= (prompt('¿Cómo se llama este lugar?') || '').trim().slice(0, 30); if (!s || !n) return; cambiaD = false; anotaDonde(s.id, {n});
    hechas().forEach(x => { if (x.id !== s.id && x.donde && !x.donde.n && junto(x.donde.p, s.donde.p)) anotaDonde(x.id, {n}); }); pintaD(); sincroniza();
  },
  renombra(i) { const x = lugares()[i], n = (prompt('¿Cómo se llama este lugar?', x.n) || '').trim().slice(0, 30); if (!n || n === x.n) return; x.S.forEach(s => anotaDonde(s.id, {n})); pinta(); sincroniza(); },
  maximo(i) { const v = parseInt($('max').value, 10), e = g.activa.ejercicios[i]; if (!(v > 0 && v < 400)) return aviso('Escribe cuántas hiciste'); e.series = []; e.reps = v; A.serie(i); },
  deshaz(j) { const e = cual(); e.series.splice(+j, 1); if (e.metas) e.reps = e.metas[e.series.length] ?? e.reps; if (!g.activa.ejercicios.some(hizo)) g.activa.empieza = 0; g.activa.pausa = 0; abierto = g.activa.ejercicios.indexOf(e); guarda(); pinta(); late(); },
  mas30() { g.activa.pausa += 30000; guarda(); late(); }, sinpausa() { g.activa.pausa = 0; guarda(); late(); },
  termina() {
    const a = g.activa, r = a.ejercicios.findIndex(e => e.ini); if (r >= 0) return A.paro(r);
    const faltan = a.ejercicios.filter(e => !listo(e) && !e.salta && !e.opcional).length; if (faltan && !confirm(`Te ${faltan === 1 ? 'falta 1 ejercicio' : `faltan ${faltan} ejercicios`}. ¿Terminas igual?`)) return;
    const t = AHORA(), z = t - a.ultima > 15 * 60000 ? a.ultima + 60000 : t;  // si olvidó cerrarla, cuenta hasta la última serie
    g.sesiones[a.id] = {id: a.id, u: t, dia: a.dia, empieza: a.empieza, termina: Math.min(z, a.empieza + 6 * 36e5), fecha: iso(a.empieza), hora: hm(a.empieza), ...(a.donde && conSeries(a) ? {donde: a.donde} : {}), ejercicios: a.ejercicios.filter(hizo).map(e => ({n: e.n, series: e.series, ...(e.t0 ? {hora: hm(e.t0)} : {}), ...(e.prueba ? {prueba: true} : {}), ...(e.larga && e.seg ? {larga: true} : {}), ...(e.tc && e.seg ? {tc: e.tc, ...porVez(e)} : {}), ...(e.ruta ? {ruta: e.ruta, kms: e.kms || [], ...(e.tt ? {tt: e.tt, par: e.par || []} : {})} : {}), ...(e.seg ? {seg: e.seg, km: e.km || 0} : {})}))};
    g.sucias.push(a.id); g.activa = null; fin = a.id; cambiaD = false; elige = abierto = null; guarda(); luz?.release().catch(() => {}); pinta(1); late(); sincroniza();
  },
  cierra() { fin = null; pinta(1); },
  borra(id) { if (!confirm('¿Quitar esta sesión? También se quita de gtd.')) return; g.sesiones[id] = {id, u: AHORA(), borrada: true}; if (!g.sucias.includes(id)) g.sucias.push(id); guarda(); pinta(); sincroniza(); },
};
document.addEventListener('input', e => { if (e.target.id === 'km' && g.activa) { const v = parseFloat(e.target.value.replace(',', '.')); g.activa.ejercicios[abierto].km = v > 0 && v < 100 ? v : 0; guarda(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset.id); });
// ---- sincronizar: primero se guarda en el celular; a la PC llega cuando se puede ----
let yendo = false, otra = false;
async function sincroniza() {
  if (yendo) { otra = true; return; } yendo = true; otra = false; const foto = () => JSON.stringify([g.plan, g.sesiones, g.sucias, g.conReloj, g.conecta, g.visto, g.probado, g.ultimoReloj, g.cuerpo, g.calles]), antes = foto();
  try {
    for (const id of [...g.sucias]) {
      const s = g.sesiones[id], r = await fetch('api/sesion', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(s), signal: AbortSignal.timeout(8000)});
      if (!r.ok) throw 0; if (g.sesiones[id].u === s.u) { g.sucias = g.sucias.filter(x => x !== id); guarda(); }
    }
    const r = await fetch('api/datos', {signal: AbortSignal.timeout(8000)}); if (!r.ok) throw 0; const d = await r.json(); g.plan = d.plan; g.conReloj = d.con_reloj; g.visto = d.reloj_visto; g.probado = d.reloj_probado; g.cuerpo = d.cuerpo; g.ultimoReloj = d.reloj_ultimo; g.conecta = d.conecta || ''; g.calles = !!d.calles;
    for (const s of d.sesiones) if (!g.sesiones[s.id] || g.sesiones[s.id].u < s.u) g.sesiones[s.id] = s; else if (s.reloj) g.sesiones[s.id].reloj = s.reloj; guarda();
    if (SEM() && HOR() && !g.activa && !ANCHO.matches) { const dias = paraGtd(), t = JSON.stringify(dias); if (t !== g.enviada) { const r = await fetch('api/agenda', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({dias}), signal: AbortSignal.timeout(8000)}); if (r.ok) { g.enviada = t; guarda(); } } }
  } catch {} yendo = false; if (foto() !== antes && !g.activa) pinta();
  if (otra) return sincroniza();  // algo cambió mientras se enviaba
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (ojo !== null) { deja(); graba(); } prende(); late(); sincroniza(); negado = false; permiso(); } else mirando(); });
permiso(); addEventListener('online', sincroniza); setInterval(late, 500); setInterval(sincroniza, 60000);
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!g.activa && !fin) location.reload(); });  // versión nueva
navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.();
{ const i = g.activa?.ejercicios.findIndex(e => e.ini) ?? -1; if (i >= 0) abierto = i; }  // si se cerró corriendo, vuelve a la carrera
pinta(); graba(); late(); prende(); sincroniza();
(async () => { try { const c = await caches.open('entreno-llega'), x = await c.match('/llega'); if (x) { const t = await x.text(); if (g.activa) return aviso('Tu ruta entra al terminar esta sesión'); await c.delete('/llega'); traeRuta(t); } } catch {} })();  // lo que compartiste desde otra app
