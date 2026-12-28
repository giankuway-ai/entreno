// El contador de dominadas con posturas sacadas de videos públicos: node pruebas/contador.js
// Fuentes (Wikimedia Commons): «Pull-ups - exercise demonstration video» (CC BY 3.0), «Get Fit- Proper Pull-Up Technique» y «Navy-seal-buds-training-pull-ups» (dominio público).
const fs = require('fs'), vm = require('vm'), path = require('path'), aqui = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const contador = vm.runInNewContext(aqui('../web/camara.js').split('const HUE')[0] + ';contador'), J = JSON.parse(aqui('posturas.json')); let mal = 0;
const lee = L => L.map(f => ({a: f.a, p: f.p && Array.from({length: 33}, (_, i) => f.p[J.puntos.indexOf(i)] || [0, 0])})), va = (F, dt = 1000 / 15, tipo) => { const k = contador(tipo), o = []; F.forEach((f, i) => { const h = k.mira(f.p, f.a, 1000 + i * dt); if (h) o.push(h === 'media' ? k.falto : h); }); return o.join(', '); };
const ok = (q, da, es) => { if (da !== es) mal++; console.log(`${da === es ? 'bien ' : 'FALLA'} ${q}${da === es ? '' : `: dio «${da}»`}`); };
const C = lee(J.cerca), r = (a, z) => [...C.slice(a, z), ...C.slice(a, z).reverse()], cuelga = Array(12).fill(C[49]), nadie = Array(45).fill({p: null, a: 1.78}), una = r(49, 74), media = r(49, 63), sin = r(60, 74);
ok('de espaldas y de cerca', va(C), 'cuelga, rep'); ok('de lejos, con las manos casi fuera de cuadro', va(lee(J.lejos)), 'cuelga, rep, rep, suelta'); ok('de frente', va(lee(J.frente)), 'cuelga, rep');
ok('una a medias no cuenta', va([...cuelga, ...una, ...una, ...media, ...una, ...cuelga, ...nadie]), 'cuelga, rep, rep, Sube más, rep, suelta');
ok('sin estirar los brazos no cuenta', va([...cuelga, ...una.slice(0, -11), ...sin, ...sin, ...una.slice(-11), ...cuelga, ...nadie]), 'cuelga, rep, Estira los brazos, Estira los brazos, suelta');
ok('a 8 cuadros por segundo', va([...cuelga, ...una, ...una, ...una, ...cuelga, ...nadie].filter((_, i) => i % 2), 2000 / 15), 'cuelga, rep, rep, rep, suelta');
const b = C[49], mueve = f => ({a: b.a, p: b.p.map(f)}), baja = Array.from({length: 30}, (_, i) => mueve((q, j) => j > 12 && j < 17 ? [q[0], q[1] + (j < 15 ? .2 : .45) * i / 29] : q));
ok('estirarse en el suelo no cuenta', va([...cuelga, ...baja, ...baja.slice().reverse(), ...cuelga, ...baja]), 'cuelga, suelta, cuelga, suelta');
ok('una mano arriba no es colgarse', va(Array(40).fill(mueve((q, j) => j === 16 || j === 14 ? [q[0], b.p[12][1] + (j === 16 ? .3 : .15)] : q))), '');
// Fotos de los dos extremos (free-exercise-db, dominio público), con los puntos que dio el modelo: entre una y otra se interpola con las manos fijas.
const foto = d => lee(J.fotos[d]), sigue = (d, [a, b], van) => { const [A, Z] = [foto(d)[a], foto(d)[b]], m = A.p[15][2] > A.p[16][2] ? 15 : 16, D = [0, 1].map(i => A.p[m][i] - Z.p[m][i]); return van.flatMap(([de, al, n]) => Array.from({length: n}, (_, i) => { const u = de + (al - de) * (i + 1) / n; return {a: A.a, p: A.p.map((q, j) => q.map((v, x) => v + (Z.p[j][x] + (x < 2 ? D[x] : 0) - v) * u))}; })); };
const dos = [[0, 0, 12], [0, 1, 12], [1, 1, 3], [1, 0, 14], [0, 0, 5], [0, 1, 12], [1, 1, 3], [1, 0, 14], [0, 0, 8]], F = 'fondos', q = 1000 / 15;
ok('fondos de costado', va([...sigue('Parallel_Bar_Dip', [1, 0], dos), ...nadie], q, F), 'cuelga, rep, rep, suelta'); ok('fondos en diagonal', va([...sigue('Ring_Dips', [1, 0], dos), ...nadie], q, F), 'cuelga, rep, rep, suelta');
ok('fondos en banco, de un costado', va([...sigue('Bench_Dips', [0, 1], dos), ...nadie], q, F), 'cuelga, rep, rep, suelta'); ok('y del otro', va([...sigue('Weighted_Bench_Dip', [0, 1], dos), ...nadie], q, F), 'cuelga, rep, rep, suelta');
ok('un fondo a medias no cuenta', va([...sigue('Parallel_Bar_Dip', [1, 0], [[0, 0, 12], [0, .5, 8], [.5, 0, 8], [0, 0, 5], [0, 1, 12], [1, 0, 14], [0, 0, 8]]), ...nadie], q, F), 'cuelga, Baja más, rep, suelta');
ok('ni volver a bajar sin estirar', va([...sigue('Parallel_Bar_Dip', [1, 0], [[0, 0, 12], [0, 1, 12], [1, .4, 9], [.4, 1, 9], [1, 0, 14], [0, 0, 8]]), ...nadie], q, F), 'cuelga, Estira los brazos, rep, suelta');
ok('uno muy corto también se avisa', va([...sigue('Parallel_Bar_Dip', [1, 0], [[0, 0, 12], [0, .33, 8], [.33, 0, 8], [0, 0, 8]]), ...nadie], q, F), 'cuelga, Baja más, suelta');
for (const [x, m] of [['la que se ve', 16], ['la tapada', 15]]) { const Q = foto('Parallel_Bar_Dip')[1], o = m - 4, alza = {a: Q.a, p: Q.p.map((v, j) => j === m ? [v[0], Q.p[0][1] - .12, v[2]] : j === m - 2 ? [v[0], (Q.p[o][1] + Q.p[0][1] - .12) / 2, v[2]] : v)}; for (const t9 of ['dominadas', F]) ok(`de costado, la mano arriba (${x}) no cuenta ${t9}`, va([...Array(20).fill(Q), ...Array(34).fill(alza)], q, t9).includes('rep'), false); }
ok('quedarse de pie no cuenta fondos', va([...sigue('Parallel_Bar_Dip', [1, 0], [[0, 0, 300]])], q, F), 'cuelga');
{ const P = sigue('Parallel_Bar_Dip', [1, 0], [[0, 0, 20]]), pega = P[0].p, B = pega[16][1] - pega[12][1], anda = Array.from({length: 60}, (_, i) => ({a: P[0].a, p: pega.map(v => [v[0] + .5 * i / 60, v[1] + .03 * Math.sin(i), v[2]])})), flexiona = Array.from({length: 40}, (_, i) => ({a: P[0].a, p: pega.map((v, j) => j === 16 || j === 14 || j === 15 || j === 13 ? [v[0], v[1] - B * (j > 14 ? .9 : .1) * Math.sin(i / 39 * Math.PI), v[2]] : v)}));
  ok('caminar o doblar los brazos de pie tampoco', va([...P, ...flexiona, ...P, ...anda], q, F).includes('rep'), false); }
for (const d of ['Pullups', 'Chin-Up', 'Mixed_Grip_Chin', 'Side_To_Side_Chins']) ok(`dominadas de espaldas (${d})`, va([...sigue(d, [0, 1], dos), ...nadie]), 'cuelga, rep, rep, suelta');
ok('dominadas de costado, sin llegar arriba', va([...sigue('V-Bar_Pullup', [1, 0], dos), ...nadie]), 'cuelga, Sube más, Sube más, suelta');
{ const [A, Z] = [foto('V-Bar_Pullup')[1], foto('V-Bar_Pullup')[0]], sube = Z.p.map((v, i) => i === 15 || i === 16 ? v : [v[0], v[1] - .1, v[2]]), G = foto('V-Bar_Pullup'); J.fotos.alta = [1, 0].map(i => ({a: A.a, p: J.puntos.map(j => (i ? A.p : sube)[j])})); ok('y llegando', va([...sigue('alta', [0, 1], dos), ...nadie]), 'cuelga, rep, rep, suelta'); }
// Señas: puntos de manos sacados de fotos de HaGRIDv2 (Kapitanov y otros). Se piden aciertos por foto; la app junta varias por segundo.
const {esPaz, esTiempo} = vm.runInNewContext(aqui('../web/camara.js').split('const HUE')[0] + ';({esPaz, esTiempo})'), Q = JSON.parse(aqui('manos.json')), van9 = (L, f) => L.filter(f).length / L.length;
for (const k of ['peace', 'peace_inverted']) { const x = van9(Q.paz[k], esPaz); ok(`amor y paz, ${k === 'peace' ? 'de palma' : 'de dorso'} (${Math.round(x * 100)} %)`, x > .8, true); }
{ const x = van9(Q.dos.timeout, esTiempo); ok(`tiempo fuera con las dos manos a la vista (${Math.round(x * 100)} %)`, x > .8, true); }
const otras = (G, f, no) => Object.entries(G).filter(([k]) => !no.includes(k)).flatMap(([k, L]) => L.filter(f).map(() => k)), P9 = otras(Q.paz, esPaz, ['peace', 'peace_inverted', 'three2']), T9 = otras(Q.dos, esTiempo, ['timeout']);
ok(`otras señas casi nunca parecen amor y paz (${P9})`, P9.length <= 2, true); ok(`ni tiempo fuera (${T9})`, T9.length <= 2, true);
process.exit(mal ? 1 : 0);
