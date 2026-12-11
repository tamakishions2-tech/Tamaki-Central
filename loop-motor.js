/* Cenas em loop · motor compartilhado (loop.html, novel.html)
   Tudo é função do tempo dentro do loop (u = 0…1), então o último quadro emenda no primeiro.
   IndexedDB "tamaki-loop": store "cenas" (chave = nome normalizado) e "imgs" (chave → Blob).
   Cena: {nome, dur, formato:"16:9"|"9:16", fundo:"#cor", camadas:[…]}
   Camada (mesma geometria do Palco): {id, tipo:"img"|"ator"|"efeito", nome, vis, x, y (% da tela, ponto fixo),
     w (% da largura), h (efeito: % da altura), r (graus), flip, op, pivo:"centro"|"base"|"topo",
     anim, forca (0–10), vezes (voltas por loop), fase (0–1),
     img (chave), quadros:[chaves], trocas (trocas de quadro por loop),
     ator (id do palco-animador),
     efeito:{tipo, qtd, tam, vel, cor}} */
(function(){
  const DB = "tamaki-loop", TAU = Math.PI * 2;
  const norm = s => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[_\-]+/g, " ").replace(/\s+/g, " ");
  function abrir(){ return new Promise((ok, no) => { const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("cenas")) d.createObjectStore("cenas"); if (!d.objectStoreNames.contains("imgs")) d.createObjectStore("imgs"); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
  async function op(store, modo, fn){ const d = await abrir(); return new Promise((ok, no) => { const t = d.transaction(store, modo), q = fn(t.objectStore(store)); let res;
    if (q) q.onsuccess = () => res = q.result; t.oncomplete = () => { d.close(); ok(res); }; t.onerror = () => { d.close(); no(t.error); }; }); }
  const avisar = nome => { try { const c = new BroadcastChannel("tamaki-loop"); c.postMessage({loop: norm(nome)}); c.close(); } catch (e) {} };

  /* ---------- imagens ---------- */
  const IM = {}, PEND = {};
  function img(k){ if (!k) return null; if (IM[k]) return IM[k]; if (!PEND[k]) { PEND[k] = 1;
    op("imgs", "readonly", s => s.get(k)).then(b => { if (!b) return; const i = new Image(); i.onload = () => { IM[k] = i; delete PEND[k]; api.onPronto && api.onPronto(); }; i.src = URL.createObjectURL(b); }).catch(() => {}); }
    return null; }
  const ok = i => i && i.complete && i.naturalWidth > 0;

  /* ---------- atores da aba Atriz (palco-animador) ---------- */
  const AT = {}, APEND = {};
  const chaveImg = (id, k) => id === "principal" ? "img-" + k : id + "/img-" + k;
  function ator(id){ id = id || "principal"; if (AT[id]) return AT[id]; if (APEND[id]) return null; APEND[id] = 1;
    new Promise((ok2, no) => { const r = indexedDB.open("palco-animador", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok2(r.result); r.onerror = () => no(r.error); })
      .then(async db => { const d = {};
        for (const k of ["idle", "idleBlink", "talk"]) { const b = await new Promise(r => { try { const q = db.transaction("files").objectStore("files").get(chaveImg(id, k)); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); } catch (e) { r(null); } });
          if (b) d[k] = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = URL.createObjectURL(b); }); }
        db.close(); AT[id] = d; delete APEND[id]; api.onPronto && api.onPronto(); }).catch(() => { AT[id] = {}; });
    return null; }
  function atores(){ try { const o = JSON.parse(localStorage.getItem("palco-atores")); if (o && o.lista && o.lista.length) return o.lista; } catch (e) {} return [{id: "principal", nome: "Tamaki"}]; }

  /* ---------- números que se repetem certinho ---------- */
  const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const fr = x => x - Math.floor(x);
  const inteiro = (v, d) => Math.max(1, Math.round(+v || d || 1));

  /* ---------- brilho pronto (sem shadowBlur, que pesa no tablet) ---------- */
  const GL = {};
  function brilho(cor){ if (GL[cor]) return GL[cor]; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, cor); gr.addColorStop(.25, cor); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return GL[cor] = c; }

  /* ---------- movimento de uma camada ---------- */
  const ANIMS = [
    ["nada", "Parado"], ["respirar", "Respirar"], ["flutuar", "Flutuar"], ["balancar", "Balançar"], ["pulsar", "Pulsar"],
    ["piscar", "Piscar luz"], ["deslizar", "Deslizar →"], ["deslizarE", "Deslizar ←"], ["girar", "Girar"], ["tremer", "Tremer"],
    ["batida", "🥁 Batida"], ["pulo", "🥁 Pulo"], ["acender", "🥁 Acender"]];
  function mov(L, u, W, H){
    const a = L.anim || "nada", f = (L.forca == null ? 3 : +L.forca), n = inteiro(L.vezes, 1), s = Math.sin(TAU * (n * u + (+L.fase || 0)));
    const m = {dx: 0, dy: 0, dr: 0, sx: 1, sy: 1, op: 1, tile: 0};
    if (a === "respirar") { m.sy = 1 + s * f * .0035; m.sx = 1 - s * f * .0012; }
    else if (a === "flutuar") m.dy = s * f * H * .003;
    else if (a === "balancar") m.dr = s * f * 1.1;
    else if (a === "pulsar") m.sx = m.sy = 1 + s * f * .006;
    else if (a === "piscar") m.op = 1 - (f / 10) * (.5 + .5 * s);
    else if (a === "deslizar" || a === "deslizarE") { m.dx = fr(n * u + (+L.fase || 0)) * W * (a === "deslizar" ? 1 : -1); m.tile = 1; }
    else if (a === "girar") m.dr = 360 * fr(n * u + (+L.fase || 0)) * (L.flip ? -1 : 1);
    else if (a === "batida") { const e = Math.exp(-fr(n * u + (+L.fase || 0)) * 7); m.sx = m.sy = 1 + f * .012 * e; } // pancada no começo de cada batida e volta devagar
    else if (a === "pulo") m.dy = -Math.sin(Math.PI * fr(n * u + (+L.fase || 0))) * f * H * .006;
    else if (a === "acender") { const e = Math.exp(-fr(n * u + (+L.fase || 0)) * 5); m.op = 1 - f / 10 + (f / 10) * e; }
    else if (a === "tremer") { const k = Math.floor(u * 24 * n); m.dx = (rnd(k, 3) - .5) * f * W * .0012; m.dy = (rnd(k, 4) - .5) * f * H * .0012; }
    return m;
  }

  /* ---------- efeitos (partículas que voltam ao começo no fim do loop) ---------- */
  const EFEITOS = [
    ["vapor", "♨️ Vapor"], ["chuva", "🌧 Chuva"], ["neve", "❄️ Neve"], ["poeira", "✨ Poeira na luz"], ["vagalumes", "🪲 Vaga-lumes"],
    ["folhas", "🍂 Folhas"], ["estrelas", "⭐ Estrelas"], ["raios", "🌤 Raios de luz"], ["fumaca", "🌫 Fumaça"], ["coracoes", "💗 Corações"]];
  const COR = {vapor: "#ffffff", chuva: "#b9d4ff", neve: "#ffffff", poeira: "#fff2c4", vagalumes: "#e9ff7a", folhas: "#d9822b", estrelas: "#fff6d8", raios: "#fff1c2", fumaca: "#c9c9d4", coracoes: "#ff7aa8"};
  const QTD = {vapor: 10, chuva: 90, neve: 60, poeira: 40, vagalumes: 14, folhas: 10, estrelas: 50, raios: 4, fumaca: 8, coracoes: 6};
  function efeito(g, L, u, W, H){
    const e = L.efeito || {}, tipo = e.tipo || "poeira", cor = e.cor || COR[tipo] || "#fff", N = Math.round(e.qtd == null ? QTD[tipo] : +e.qtd), tam = +e.tam || 1, vel = inteiro(e.vel, 1);
    const bw = (+L.w || 100) / 100 * W, bh = (+L.h || 100) / 100 * H, bx = L.x / 100 * W - bw / 2, by = L.y / 100 * H - bh / 2, k = H / 720;
    g.save(); g.globalAlpha = L.op == null ? 1 : +L.op;
    if (tipo === "chuva") { g.strokeStyle = cor; g.lineWidth = 1.6 * tam * k; g.globalAlpha *= .6; g.beginPath();
      for (let i = 0; i < N; i++) { const p = fr(rnd(i, 2) + (vel + i % 2) * 2 * u), len = H * .045 * tam * (.7 + rnd(i, 5) * .6), x = bx + rnd(i, 1) * bw + p * bw * .06, y = by - len + p * (bh + len);
        g.moveTo(x, y); g.lineTo(x + len * .22, y + len); } g.stroke(); }
    else if (tipo === "neve" || tipo === "folhas") { g.fillStyle = cor;
      for (let i = 0; i < N; i++) { const p = fr(rnd(i, 2) + vel * u), m = 1 + (i % 2), r = (tipo === "neve" ? (1.6 + rnd(i, 4) * 2.6) : (7 + rnd(i, 4) * 6)) * tam * k;
        const x = bx + rnd(i, 1) * bw + Math.sin(TAU * (m * u + rnd(i, 3))) * bw * .04, y = by - r * 2 + p * (bh + r * 4);
        if (tipo === "neve") { g.globalAlpha = (L.op == null ? 1 : +L.op) * (.55 + .45 * rnd(i, 6)); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
        else { g.save(); g.translate(x, y); g.rotate(TAU * (m * u + rnd(i, 7))); g.scale(1, .45 + .4 * Math.sin(TAU * (m * u + rnd(i, 8)))); g.beginPath(); g.ellipse(0, 0, r, r * .5, 0, 0, TAU); g.fill();
          g.strokeStyle = "rgba(60,30,10,.35)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); g.restore(); } } }
    else if (tipo === "vapor" || tipo === "fumaca") { const gl = brilho(cor), cxm = bx + bw / 2;
      for (let i = 0; i < N; i++) { const p = fr(rnd(i, 2) + vel * u), r = bw * (tipo === "vapor" ? .2 : .32) * (.35 + p * .95) * tam;
        const x = cxm + (rnd(i, 5) - .5) * bw * .25 + Math.sin(TAU * (p * 1.3 + rnd(i, 3))) * bw * .16 * p, y = by + bh - p * bh;
        g.globalAlpha = (L.op == null ? 1 : +L.op) * (tipo === "vapor" ? .3 : .22) * Math.sin(Math.PI * p); g.drawImage(gl, x - r, y - r, r * 2, r * 2); } }
    else if (tipo === "poeira" || tipo === "vagalumes") { const gl = brilho(cor);
      for (let i = 0; i < N; i++) { const m1 = 1 + i % 3, m2 = 1 + (i + 1) % 2, m3 = vel + i % 3;
        const x = bx + bw * (rnd(i, 1) + .035 * Math.sin(TAU * (u * m1 + rnd(i, 3)))), y = by + bh * (rnd(i, 2) + .05 * Math.sin(TAU * (u * m2 + rnd(i, 4))));
        let a = .5 + .5 * Math.sin(TAU * (u * m3 + rnd(i, 6))); if (tipo === "vagalumes") a = Math.pow(a, 3);
        const r = (tipo === "vagalumes" ? 14 : 5) * tam * k * (.6 + rnd(i, 7) * .8);
        g.globalAlpha = (L.op == null ? 1 : +L.op) * (tipo === "vagalumes" ? a : .2 + .6 * a); g.drawImage(gl, x - r, y - r, r * 2, r * 2); } }
    else if (tipo === "estrelas") { g.fillStyle = cor;
      for (let i = 0; i < N; i++) { const x = bx + rnd(i, 1) * bw, y = by + rnd(i, 2) * bh, a = .25 + .75 * Math.pow(.5 + .5 * Math.sin(TAU * ((vel + i % 3) * u + rnd(i, 3))), 3), r = (1 + rnd(i, 4) * 2.2) * tam * k;
        g.globalAlpha = (L.op == null ? 1 : +L.op) * a; g.beginPath(); g.moveTo(x, y - r * 2); g.lineTo(x + r * .5, y); g.lineTo(x, y + r * 2); g.lineTo(x - r * .5, y); g.closePath();
        g.moveTo(x - r * 2, y); g.lineTo(x, y + r * .5); g.lineTo(x + r * 2, y); g.lineTo(x, y - r * .5); g.closePath(); g.fill(); } }
    else if (tipo === "raios") { g.globalCompositeOperation = "lighter";
      for (let i = 0; i < Math.max(1, N); i++) { const a = .1 + .07 * Math.sin(TAU * (u * (vel + i % 2) + rnd(i, 3))), x0 = bx + bw * (.1 + .8 * (i + .5) / Math.max(1, N)), lw = bw * .08 * tam * (.6 + rnd(i, 4));
        const gr = g.createLinearGradient(x0, by, x0 + bw * .2, by + bh); gr.addColorStop(0, cor); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = (L.op == null ? 1 : +L.op) * Math.max(0, a); g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - lw / 2, by); g.lineTo(x0 + lw / 2, by);
        g.lineTo(x0 + bw * .2 + lw * 1.6, by + bh); g.lineTo(x0 + bw * .2 - lw * 1.6, by + bh); g.closePath(); g.fill(); } }
    else if (tipo === "coracoes") { g.fillStyle = cor;
      for (let i = 0; i < N; i++) { const p = fr(rnd(i, 2) + vel * u), r = 9 * tam * k * (.7 + rnd(i, 4) * .6), x = bx + bw * (.2 + .6 * rnd(i, 1)) + Math.sin(TAU * (p * 1.5 + rnd(i, 3))) * bw * .08, y = by + bh - p * bh;
        g.globalAlpha = (L.op == null ? 1 : +L.op) * Math.sin(Math.PI * p); g.beginPath(); g.moveTo(x, y + r * .9);
        g.bezierCurveTo(x - r * 1.4, y - r * .2, x - r * .6, y - r * 1.2, x, y - r * .4); g.bezierCurveTo(x + r * .6, y - r * 1.2, x + r * 1.4, y - r * .2, x, y + r * .9); g.fill(); } }
    g.restore();
  }

  /* ---------- desenhar a cena inteira no tempo t (segundos) ---------- */
  function caixa(L, W, H){ // retângulo da camada (para tocar e marcar)
    if (L.tipo === "efeito") { const w = (+L.w || 100) / 100 * W, h = (+L.h || 100) / 100 * H; return {x: L.x / 100 * W - w / 2, y: L.y / 100 * H - h / 2, w, h}; }
    const im = imgDe(L, 0); const w = (+L.w || 30) / 100 * W, h = ok(im) ? w * im.naturalHeight / im.naturalWidth : w;
    const px = L.tipo === "ator" ? .5 : (L.px == null ? .5 : +L.px), py = L.tipo === "ator" ? 1 : (L.py == null ? .5 : +L.py);
    return {x: L.x / 100 * W - px * w, y: L.y / 100 * H - py * h, w, h};
  }
  function imgDe(L, u){
    if (L.tipo === "ator") { const d = ator(L.ator); return d ? (d.idle || d.talk || null) : null; }
    const q = (L.quadros || []).filter(Boolean);
    if (q.length > 1) { const tr = inteiro(L.trocas, q.length * 4); return img(q[Math.floor(fr(u) * tr) % q.length]); }
    return img(L.img || q[0]);
  }
  function piscaAtor(u, D){ const nb = Math.max(1, Math.round(D / 3.6));
    for (let j = 0; j < nb; j++) { const tb = (j + .25 + .5 * rnd(j, 9)) / nb; let d = Math.abs(u - tb) * D; d = Math.min(d, D - d); if (d < .07) return true; } return false; }
  function camada(g, L, u, W, H, D){
    if (L.tipo === "efeito") { const m = mov(L, u, W, H), cx = L.x / 100 * W, cy = L.y / 100 * H; g.save(); g.translate(cx + m.dx, cy + m.dy); g.rotate(m.dr * Math.PI / 180); g.scale(m.sx, m.sy); g.translate(-cx, -cy);
      efeito(g, m.op === 1 ? L : Object.assign({}, L, {op: (L.op == null ? 1 : +L.op) * m.op}), u, W, H); g.restore(); return; }
    let im = imgDe(L, u);
    if (L.tipo === "ator") { const d = ator(L.ator); if (d && d.idleBlink && piscaAtor(u, D)) im = d.idleBlink; }
    if (!ok(im)) return;
    const m = mov(L, u, W, H), w = (+L.w || 30) / 100 * W, h = w * im.naturalHeight / im.naturalWidth;
    const px = L.tipo === "ator" ? .5 : (L.px == null ? .5 : +L.px), py = L.tipo === "ator" ? 1 : (L.py == null ? .5 : +L.py);
    // ponto fixo do movimento (centro, base ou topo da imagem)
    const pv = L.tipo === "ator" && !L.pivo ? "base" : (L.pivo || "centro"), fy = pv === "base" ? 1 : pv === "topo" ? 0 : .5;
    let sy = m.sy, sx = m.sx;
    if (L.tipo === "ator") { const nr = Math.max(1, Math.round(D / 3.2)); sy *= 1 + .007 * Math.sin(TAU * nr * u); }
    const desenha = ox => { g.save(); g.globalAlpha = Math.max(0, Math.min(1, (L.op == null ? 1 : +L.op) * m.op));
      g.translate(L.x / 100 * W + m.dx + ox, L.y / 100 * H + m.dy); g.rotate(((+L.r || 0)) * Math.PI / 180);
      const ax = (.5 - px) * w, ay = (fy - py) * h; g.translate(ax, ay); g.rotate(m.dr * Math.PI / 180); g.scale((L.flip ? -1 : 1) * sx, sy); g.translate(-ax, -ay);
      g.drawImage(im, -px * w, -py * h, w, h); g.restore(); };
    if (m.tile) { const passo = W * (L.anim === "deslizar" ? 1 : -1); desenha(0); desenha(-passo); } else desenha(0);
  }
  function desenhar(g, cena, t, W, H){
    const D = durDe(cena), u = fr(t / D);
    g.save(); g.fillStyle = cena.fundo || "#151827"; g.fillRect(0, 0, W, H);
    for (const L of cena.camadas || []) if (L.vis !== 0 && L.vis !== false) { try { camada(g, L, u, W, H, D); } catch (e) {} }
    g.restore();
  }
  // BPM: a duração é batidas × 60 / bpm (exata), para o loop andar junto com a música
  const durDe = cena => cena && cena.bpm > 0 ? (cena.batidas || 8) * 60 / cena.bpm : Math.max(.5, +(cena && cena.dur) || 6);
  const tamanho = cena => (cena && cena.formato === "9:16") ? [720, 1280] : [1280, 720];

  /* ---------- para a Novel e outras abas: um quadro pronto da cena pelo nome ---------- */
  const CENA = {}, CV = {}, CPEND = {};
  function pegar(nome){ const k = norm(nome); if (CENA[k] !== undefined) return CENA[k]; if (!CPEND[k]) { CPEND[k] = 1;
    op("cenas", "readonly", s => s.get(k)).then(c => { CENA[k] = c || null; delete CPEND[k]; api.onPronto && api.onPronto(); }).catch(() => { CENA[k] = null; }); } return undefined; }
  function quadro(nome, t){ const c = pegar(nome); if (!c) return c; const k = norm(nome), [W, H] = tamanho(c);
    let cv = CV[k]; if (!cv || cv.width !== W || cv.height !== H) { cv = CV[k] = document.createElement("canvas"); cv.width = W; cv.height = H; }
    desenhar(cv.getContext("2d"), c, t, W, H); return cv; }
  try { const bc = new BroadcastChannel("tamaki-loop"); bc.onmessage = e => { const k = e.data && e.data.loop; if (k != null) { delete CENA[k]; api.onPronto && api.onPronto(); } }; } catch (e) {}

  const api = {norm, durDe, ANIMS, EFEITOS, COR, QTD, abrir, desenhar, caixa, tamanho, imgDe, img, ator, atores, quadro, pegar, avisar, onPronto: null,
    listar: () => op("cenas", "readonly", s => s.getAll()),
    ler: n => op("cenas", "readonly", s => s.get(norm(n))),
    salvar: async c => { await op("cenas", "readwrite", s => s.put(c, norm(c.nome))); avisar(c.nome); },
    apagar: async n => { await op("cenas", "readwrite", s => s.delete(norm(n))); avisar(n); },
    salvarImg: (k, b) => op("imgs", "readwrite", s => s.put(b, k)),
    lerImg: k => op("imgs", "readonly", s => s.get(k)),
    apagarImg: k => op("imgs", "readwrite", s => s.delete(k)),
    soltar: k => { if (IM[k]) { URL.revokeObjectURL(IM[k].src); delete IM[k]; } }};
  window.TamakiLoop = api;
})();
