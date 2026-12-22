/* Música de fundo do Leitor. Sons prontos são criados aqui no aparelho (sem baixar nada e sem direitos autorais);
   "Minhas músicas" ficam no IndexedDB leitor-musica. Toca num <audio> à parte, junto com o do livro. */
(function (G) {
  "use strict";
  const SR = 24000, SEG = 40, N = SR * SEG, PI2 = Math.PI * 2;
  const acaso = s => () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; };
  // ruído que emenda no fim com o começo (mistura de 2 s)
  function ruido(semente, filtro) { const r = acaso(semente), M = SR * 2, a = new Float32Array(N + M), f = filtro(); for (let i = 0; i < a.length; i++) a[i] = f(r() * 2 - 1); const o = a.slice(0, N); for (let i = 0; i < M; i++) { const k = i / M; o[i] = a[i] * Math.sqrt(k) + a[N + i] * Math.sqrt(1 - k); } return o; }
  const baixa = c => () => { let y = 0; return x => y += c * (x - y); }, volta = (i, n) => Math.sin(PI2 * n * i / N);
  const SONS = {
    acordes: ["Acordes calmos", () => {
      const o = new Float32Array(N), nota = (hz, ini, dur, vol, parc) => { const n = dur * SR | 0, a = ini * SR | 0; parc.forEach(([m, v], q) => { const w = Math.round(hz * m * SEG) / SEG * PI2 / SR, w2 = w * 1.0018; for (let i = 0; i < n; i++) { const e = Math.sin(Math.PI * i / n); o[(a + i) % N] += vol * v * e * e * (Math.sin(w * i + q) + .6 * Math.sin(w2 * i)); } }); };
      const f = m => 440 * 2 ** ((m - 69) / 12);
      [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 59, 62, 67]].forEach((ac, k) => ac.forEach((m, j) => nota(f(m), k * 10 - 3 + (k ? 0 : SEG), 16, j ? .1 : .16, [[1, 1], [2, .22], [3, .06]])));
      const r = acaso(7), esc = [72, 74, 76, 79, 81, 84]; for (let t = 1; t < SEG; t += 2.5 + r() * 2.5) { const w = f(esc[r() * 6 | 0]) * PI2 / SR, a = t * SR | 0; for (let i = 0; i < SR * 4; i++) o[(a + i) % N] += .05 * Math.exp(-i / SR * 1.3) * Math.min(1, i / 400) * (Math.sin(w * i) + .25 * Math.sin(2 * w * i)); }
      return o; }],
    chuva: ["Chuva", () => { const a = ruido(1, baixa(.45)), b = ruido(2, baixa(.03)), r = acaso(3); for (let i = 0; i < N; i++) a[i] = (a[i] - b[i] * .5) * (.8 + .2 * volta(i, 3)); for (let k = 0; k < 900; k++) { const p = r() * N | 0, w = (900 + r() * 2200) * PI2 / SR, v = r() * .35; for (let i = 0; i < 500; i++) a[(p + i) % N] += v * Math.exp(-i / 90) * Math.sin(w * i); } return a; }],
    mar: ["Mar", () => { const a = ruido(4, baixa(.09)), b = ruido(5, baixa(.4)); for (let i = 0; i < N; i++) { const e = (.5 + .5 * Math.sin(PI2 * 4 * i / N - 1 + .8 * volta(i, 4))) ** 2; a[i] = a[i] * (.35 + 1.3 * e) + b[i] * .22 * e * e; } return a; }],
    lareira: ["Lareira", () => { const a = ruido(6, baixa(.02)), r = acaso(8); for (let i = 0; i < N; i++) a[i] *= 1.6 + .5 * volta(i, 7); for (let k = 0; k < 420; k++) { const p = r() * N | 0, v = r() ** 3 * .9, d = 20 + r() * 120; for (let i = 0; i < 700; i++) a[(p + i) % N] += v * Math.exp(-i / d) * (r() * 2 - 1); } return a; }],
    vento: ["Vento", () => { const a = ruido(9, baixa(.035)), b = ruido(10, baixa(.12)); for (let i = 0; i < N; i++) a[i] = a[i] * (1 + .7 * volta(i, 2)) + b[i] * .3 * (1 + volta(i, 5)) * (.5 + .5 * volta(i, 3)); return a; }]
  };
  function onda(o) { let p = 1e-6; for (const v of o) p = Math.max(p, Math.abs(v)); const d = new DataView(new ArrayBuffer(44 + N * 2)), s = (i, t) => { for (let k = 0; k < t.length; k++) d.setUint8(i + k, t.charCodeAt(k)); };
    s(0, "RIFF"); d.setUint32(4, 36 + N * 2, true); s(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, SR, true); d.setUint32(28, SR * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, "data"); d.setUint32(40, N * 2, true);
    for (let i = 0; i < N; i++) d.setInt16(44 + i * 2, o[i] / p * 26000, true); return new Blob([d], {type: "audio/wav"}); }

  const banco = () => new Promise((ok, no) => { const r = indexedDB.open("leitor-musica", 1); r.onupgradeneeded = () => r.result.createObjectStore("musicas", {keyPath: "id", autoIncrement: true}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function bd(modo, fn) { const db = await banco(); try { return await new Promise((ok, no) => { const t = db.transaction("musicas", modo), q = fn(t.objectStore("musicas")); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } }

  const el = new Audio(); let atual = "", url = null, quer = false, lista = [], pos = 0, vez = 0;
  const solta = () => { el.pause(); el.removeAttribute("src"); if (url) URL.revokeObjectURL(url); url = null; };
  const toca = () => { if (quer && url) el.play().catch(() => {}); else el.pause(); };
  async function carrega() {
    const eu = ++vez; solta(); let b = null;
    if (SONS[atual]) { await new Promise(r => setTimeout(r, 30)); if (eu !== vez) return; b = onda(SONS[atual][1]()); el.loop = true; }
    else if (atual === "minhas") { lista = await bd("readonly", s => s.getAllKeys()); if (eu !== vez || !lista.length) return; pos %= lista.length; const m = await bd("readonly", s => s.get(lista[pos])); if (eu !== vez || !m) return; b = m.blob; el.loop = lista.length === 1; }
    if (b) { el.src = url = URL.createObjectURL(b); toca(); }
  }
  const proxima = () => { if (atual === "minhas" && lista.length) { pos = (pos + 1) % lista.length; carrega(); } };
  el.onended = proxima; let falhas = 0; el.onplaying = () => falhas = 0; el.onerror = () => { if (url && ++falhas < 4) proxima(); };
  G.Musica = {SONS, el, escolher(id) { if (id !== atual || id === "minhas") { atual = id; return carrega(); } }, volume(v) { el.volume = v; }, tocar(v) { if (v !== quer) { quer = v; if (v && atual && !url) carrega(); else toca(); } }, proxima,
    todas: () => bd("readonly", s => s.getAll()), por: f => bd("readwrite", s => s.add({nome: f.name.replace(/\.[^.]+$/, ""), blob: f})), tirar: id => bd("readwrite", s => s.delete(id)), _onda: k => SONS[k][1]()};
})(window);
