/* Linha de produção · Tamaki Central
   Roteiro (aba Escrita › Roteiros da Tamaki) → falas no Estúdio de voz (Kaggle) → Biblioteca (pasta do vídeo) → Editor montado.
   O roteiro: uma fala por linha, com a emoção na frente: "(brava) Chamei ele na chincha!".
   Linhas que começam com # são ignoradas (servem de anotação). */
(function () {
  "use strict";
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const lerJ = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const gravaJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // o texto da nota, uma fala por linha
  function linhasDe(html) {
    const d = document.createElement("div"); d.innerHTML = html || "";
    d.querySelectorAll("br").forEach(b => b.replaceWith("\n"));
    d.querySelectorAll("p,div,li,h1,h2,h3,h4").forEach(e => e.append("\n"));
    return d.textContent.split("\n").map(s => s.replace(/\s+/g, " ").trim()).filter(s => s && !s.startsWith("#"))
      .map(s => { // [6:24] no começo: a partir de que momento do gameplay esta fala aparece
        let cena = null, close = false; const c = s.match(/^\[\s*(?:(\d+):)?(\d{1,2}):(\d{2})\s*\]\s*/);
        if (c) { cena = (+c[1] || 0) * 3600 + +c[2] * 60 + +c[3]; s = s.slice(c[0].length); }
        const cl = s.match(/^\[\s*(close|intro|fim|perto)\s*\]\s*/i); if (cl) { close = true; s = s.slice(cl[0].length); } // close na Tamaki (abertura e final)
        // "[Kaoro_feliz]: — Bom dia, tia Yuzu!" → a voz é sempre a da narradora; o ator Kaoro aparece falando com a pose feliz
        let quem = "", pose = "", dentro = ""; const at = s.match(/^\[\s*([^\]]{1,60}?)\s*\]\s*:\s*/);
        if (at) { const [cab, ...resto] = at[1].split(","), [nome, ...emo] = cab.trim().split(/[_\s]+/); quem = nome || ""; pose = emo.join("_"); dentro = [pose.replace(/_/g, " "), ...resto].filter(Boolean).join(","); s = s.slice(at[0].length); }
        const m = s.match(/^\(([^)]{2,80})\)\s*(.*)$/); if (m) dentro = [dentro, m[1]].filter(Boolean).join(",");
        let texto = (m ? m[2] : s).trim(); if (quem) texto = texto.replace(/^[-–—]\s*/, "");
        const narra = !quem || NARRADOR.test(norm(quem)), legenda = narra ? texto : `${quem.charAt(0).toUpperCase() + quem.slice(1)}: ${texto}`;
        return Object.assign(dentro ? tomDe(dentro) : {emo: "", tom: {}}, {texto, legenda, quem, pose, linha: s, cena, close}); })
      .filter(l => l.texto);
  }
  // quem conta a história: estas linhas não ganham nome na caixa de diálogo
  const NARRADOR = /^(tamaki|narrador|narradora|mestre|mestra)$/;
  /* Tom de cada fala, dentro dos parênteses, separado por vírgula: (brava, forte, rápida, pausa)
     intensidade: suave · normal · forte · exagerada        → exaggeration
     ritmo:       lenta · rápida                             → cfg_weight
     jeito:       firme (sempre igual) · solta (mais variada) → temperature
     pausa / pausa longa: silêncio depois da fala
     Ou números exatos: (brava, exag=1.1, cfg=.4, temp=.9, pausa=1.2) */
  const TONS = {
    suave: {exaggeration: .35}, leve: {exaggeration: .35}, normal: {exaggeration: .6}, forte: {exaggeration: .85}, intensa: {exaggeration: .85}, exagerada: {exaggeration: 1.2}, "muito forte": {exaggeration: 1.2},
    lenta: {cfg_weight: .3}, devagar: {cfg_weight: .3}, calma: {cfg_weight: .35}, "rapida": {cfg_weight: .7}, acelerada: {cfg_weight: .7},
    firme: {temperature: .6}, estavel: {temperature: .6}, solta: {temperature: 1}, variada: {temperature: 1},
    pausa: {pausa: .9}, "pausa longa": {pausa: 1.6}, "sem pausa": {pausa: .1}
  };
  const CHAVES = {exag: "exaggeration", emocao: "exaggeration", intensidade: "exaggeration", cfg: "cfg_weight", ritmo: "cfg_weight", temp: "temperature", variacao: "temperature", pausa: "pausa"};
  const LIM = {exaggeration: [.25, 1.5], cfg_weight: [0, 1], temperature: [.4, 1.2], pausa: [0, 4]};
  function tomDe(dentro) {
    const tom = {}; let emo = "";
    for (const p0 of dentro.split(/[,;|]/)) { const p = norm(p0); if (!p) continue;
      const kv = p.match(/^([a-z]+)\s*[=:]\s*([\d.,]+)$/);
      if (kv && CHAVES[kv[1]]) { tom[CHAVES[kv[1]]] = parseFloat(kv[2].replace(",", ".")); continue; }
      if (TONS[p]) { Object.assign(tom, TONS[p]); continue; }
      if (!emo) emo = p0.trim(); }
    for (const k in tom) { const [a, b] = LIM[k]; if (!isFinite(tom[k])) delete tom[k]; else tom[k] = Math.min(b, Math.max(a, tom[k])); }
    return {emo, tom};
  }

  /* ---------- Estúdio de voz (mesmo código de ligação e mesmo Kaggle das outras abas) ---------- */
  const EST = {url: null};
  const codigo = () => { try { return localStorage.getItem("tvz_codigo") || ""; } catch (e) { return ""; } };
  async function responde(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 7000); try { return (await fetch(u + "/", {signal: c.signal})).ok; } catch (e) { return false; } finally { clearTimeout(t); } }
  async function ligar() {
    if (EST.url && await responde(EST.url)) return true;
    let c = codigo();
    if (!c) { c = (prompt("Para gerar as falas, cole o código de ligação do Estúdio de voz (começa com tamaki-). Ele fica guardado neste aparelho.") || "").trim(); if (!c) return false; try { localStorage.setItem("tvz_codigo", c); } catch (e) {} }
    const r = await fetch(`https://ntfy.sh/${encodeURIComponent(c)}/json?poll=1&since=12h`);
    const ms = (await r.text()).trim().split("\n").filter(Boolean).map(l => { try { const m = JSON.parse(l); return m.event === "message" ? JSON.parse(m.message) : null; } catch (e) { return null; } }).filter(Boolean);
    const fechados = new Set(ms.filter(m => m.estado === "encerrado").map(m => m.url));
    for (const u of [...new Set(ms.filter(m => m.estado === "ligado" && m.url && !fechados.has(m.url)).map(m => m.url).reverse())]) if (await responde(u)) { EST.url = u; return true; }
    return false;
  }
  async function est(rota, o = {}) {
    const cab = {"x-codigo": codigo()}; let corpo = o.body; if (corpo) { corpo = JSON.stringify(corpo); cab["Content-Type"] = "application/json"; }
    const r = await fetch(EST.url + rota, {method: corpo ? "POST" : "GET", headers: cab, body: corpo});
    if (!r.ok) { let m = r.statusText; try { m = (await r.json()).erro || m; } catch (e) {} if (r.status == 401) m = "código de ligação errado (confira na aba Kaggle do Estúdio)"; throw new Error(m); }
    return o.resp ? r : r.json();
  }

  /* ---------- Biblioteca ---------- */
  const abrirBib = () => new Promise((ok, no) => { const r = indexedDB.open("tamaki-biblioteca", 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("itens")) r.result.createObjectStore("itens", {keyPath: "id"}); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function bib(modo, fn) { const db = await abrirBib(); try { return await new Promise((ok, no) => { const t = db.transaction("itens", modo); const q = fn(t.objectStore("itens")); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); } finally { db.close(); } }
  async function guardar(blob, o) {
    const it = Object.assign({id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), tipo: "audio", mime: (blob.type || "audio/wav").split(";")[0], tamanho: blob.size, criado: Date.now(), blob}, o);
    await bib("readwrite", s => s.put(it));
    try { const c = new BroadcastChannel("tamaki-biblioteca"); c.postMessage({novo: it.id}); c.close(); } catch (e) {}
    return it.id;
  }
  // a pasta do vídeo em andamento; sem ela, cria uma com o nome do roteiro
  function pastaDoVideo(titulo, notaId) {
    const A = lerJ("tamaki-bib-auto", {}), P = lerJ("tamaki-bib-pastas", []);
    let p = A.ligado !== false && A.pasta ? P.find(x => x.id === A.pasta) : null;
    if (!p) { p = {id: "p" + Date.now().toString(36), nome: titulo || "Vídeo novo", rot: []}; P.push(p);
      if (window.TamakiOrganizador) TamakiOrganizador.usarPasta(p.id); else gravaJ("tamaki-bib-auto", Object.assign({ligado: true, renomear: true, emocoes: true, repetidos: true}, A, {pasta: p.id, desde: Date.now()})); }
    if (notaId && !(p.rot || []).includes(notaId)) p.rot = (p.rot || []).concat(notaId);
    gravaJ("tamaki-bib-pastas", P);
    return p;
  }

  /* ---------- Editor (aba da Central) ---------- */
  const abrirAba = (aba, fica) => { try { (window.parent !== window ? window.parent : window).postMessage({central: "abrir", aba, fica}, location.origin); } catch (e) {} };
  async function editor(dados, aviso) {
    abrirAba("editor", true);
    const eu = "pr" + Date.now().toString(36), bc = new BroadcastChannel("tamaki-editor");
    try {
      // pode haver mais de um Editor aberto (o da Central e o da Sala de edição): monta em todos
      const eds = new Map(); bc.onmessage = e => { const d = e.data || {}; if (d.tipo === "pong" && d.de === eu) eds.set(d.id, d); };
      for (let i = 0; i < 40 && !eds.size; i++) { bc.postMessage({tipo: "ping", de: eu}); await espera(500); }
      await espera(1200); // dá tempo do segundo Editor responder
      const livres = [...eds.values()].filter(x => !x.exportando);
      if (!eds.size) return {erro: "o Editor não abriu. Abra a aba 🎞️ Editor e toque em 🎬 Produzir de novo"};
      if (!livres.length) return {erro: "o Editor está exportando um vídeo agora"};
      if (aviso) aviso(`🎞️ Montando no Editor${livres.length > 1 ? ` (${livres.length} editores abertos)` : ""}…`);
      return await new Promise(ok => { const t = setTimeout(() => ok({erro: "o Editor não respondeu"}), 120000); let falta = livres.length, bom = null;
        bc.onmessage = e => { const d = e.data || {}; if (d.tipo === "montado" && d.para === eu) { if (!d.erro) bom = d; if (--falta <= 0) { clearTimeout(t); ok(bom || d); } } };
        for (const x of livres) bc.postMessage(Object.assign({tipo: "montar", para: x.id, de: eu}, dados)); });
    } finally { bc.close(); }
  }

  // sinais para a Central mostrar o andamento (barra 🎬 no topo)
  function sinal(etapa, texto, extra) { try { const c = new BroadcastChannel("tamaki-producao"); c.postMessage(Object.assign({etapa, texto, quando: Date.now()}, extra || {})); c.close(); } catch (e) {} }
  /* ---------- Palco (aba da Central): toca as falas e grava a cena de cima ---------- */
  async function palco(dados, aviso) {
    if (window.TamakiPalcoGravar) { aviso("🎭 Palco gravando a cena da Tamaki…"); return await window.TamakiPalcoGravar(dados); }
    abrirAba("palco", false); // o Palco precisa estar na tela para desenhar
    const eu = "pr" + Date.now().toString(36), bc = new BroadcastChannel("tamaki-palco");
    try {
      let pa = null; bc.onmessage = e => { const d = e.data || {}; if (d.tipo === "pong" && d.de === eu) pa = d; };
      for (let i = 0; i < 40 && !pa; i++) { bc.postMessage({tipo: "ping", de: eu}); await espera(500); }
      if (!pa) return {erro: "o Palco não abriu"};
      if (pa.ocupado) return {erro: "o Palco já está gravando"};
      await espera(1200); // a cena termina de carregar os PNGs
      aviso("🎭 Palco gravando a cena da Tamaki…");
      const total = (dados.duracao || 60) * 1000 + 90000;
      return await new Promise(ok => { const t = setTimeout(() => ok({erro: "o Palco não terminou a gravação"}), total);
        bc.onmessage = e => { const d = e.data || {}; if (d.tipo === "gravado" && d.para === eu) { clearTimeout(t); ok(d); } };
        bc.postMessage(Object.assign({tipo: "gravar", para: pa.id, de: eu}, dados)); });
    } finally { bc.close(); }
  }
  /* ---------- Efeitos (sons) e Motions de cada fala ----------
     No roteiro do Claude (link #roteiro=, Roteiros prontos ou resposta do Estúdio):
       "sons":    [{"som": "whoosh", "fala": 3, "atraso": 0, "vol": .8, "tom": 0}]       → aba 🎧 Efeitos (nomes de efeitos.html)
       "motions": [{"papel": "impacto", "texto": "POÇÃO!", "sub": "", "dur": 2, "fala": 5, "atraso": .5, "lugar": "jogo"}] → aba ✨ Motion
     fala = número da fala (1 = primeira). lugar: "jogo" (por cima da tela do jogo, embaixo) ou "tela" (a tela toda); fala em [close] = tela. */
  const iframeDe = (src, visivel) => new Promise((ok, no) => { const f = document.createElement("iframe"); f.title = "Linha de produção";
    f.style.cssText = visivel ? "position:fixed;right:8px;bottom:8px;width:192px;height:108px;border:2px solid #f2b51d;border-radius:8px;z-index:99999;background:#111" : "position:fixed;left:-9999px;top:0;width:320px;height:240px;border:0";
    const t = setTimeout(() => no(new Error("a página não abriu")), 30000); f.onload = () => { clearTimeout(t); ok(f); }; f.src = src; document.body.appendChild(f); });
  async function gerarSons(sons, linhas, pasta, titulo, aviso) {
    const out = []; if (!sons.length) return out; let f = null;
    try {
      aviso(`🎧 Criando ${sons.length} sons na aba Efeitos…`);
      f = await iframeDe("efeitos.html?v=" + Date.now().toString(36), false);
      for (let i = 0; i < 50 && !f.contentWindow.TamakiSom; i++) await espera(100);
      if (!f.contentWindow.TamakiSom) throw new Error("a aba Efeitos não respondeu");
      for (const x of sons) { const k = Math.round(+x.fala || 0) - 1; if (!linhas[k]) continue;
        try { const r = await f.contentWindow.TamakiSom(x.som, {dur: +x.duracao || 1, tom: +x.tom || 0, vol: .9, sem: +x.variacao || 1});
          const id = await guardar(r.blob, {origem: "efeitos", tipo: "audio", mime: "audio/wav", nome: `${titulo} · som ${r.nome} (fala ${k + 1})`, nomeManual: 1, pasta: pasta.id, texto: "", ordem: k});
          out.push({bib: id, k, atraso: +x.atraso || 0, vol: Math.min(1.5, Math.max(0, x.vol != null ? +x.vol : .7))});
        } catch (e) { aviso(`⚠ Som “${x.som}”: ${e.message}`); } }
    } catch (e) { aviso(`⚠ Sem os sons (${e.message}).`); }
    finally { if (f) f.remove(); }
    return out;
  }
  // receitas da estética padrão e das estéticas instaladas (copiado do estudio.html › resolverMotion: ao mudar lá, mude aqui)
  const PADRAO = {titulo: [{tipo: "intro", texto: "{texto}", sub: "{sub}", tam: 10, y: 17, anim: "pop"}],
    impacto: [{tipo: "texto", texto: "{texto}", fonte: "bebas", tam: 14, y: 17, anim: "pop", cor: "#ffffff", cor2: "#151515"}],
    personagem: [{tipo: "faixa", texto: "{texto}", sub: "{sub}", tam: 6, x: 6, y: 74, cor: "#151515", cor2: "#d6a400"}],
    nome: [{tipo: "faixa", texto: "{texto}", sub: "{sub}", tam: 6, x: 6, y: 74, cor: "#151515", cor2: "#d6a400"}],
    aviso: [{tipo: "texto", texto: "{texto}", fonte: "bebas", tam: 11, y: 17, anim: "pop", cor: "#ffffff", cor2: "#c2412d"}],
    batalha: [{tipo: "texto", texto: "{texto|BATALHA!}", fonte: "bebas", tam: 14, y: 17, anim: "pop", cor: "#ffffff", cor2: "#c2412d"}],
    vida: [{tipo: "texto", texto: "{texto}", fonte: "bebas", tam: 10, y: 17, anim: "pop", cor: "#ffffff", cor2: "#151515"}],
    captura: [{tipo: "texto", texto: "{texto|Conseguiu!}", fonte: "bebas", tam: 12, y: 17, anim: "pop", cor: "#ffffff", cor2: "#2e8c83"}],
    fala: [{tipo: "faixa", texto: "{texto}", sub: "{sub}", tam: 5, x: 6, y: 78, cor: "#151515", cor2: "#ffffff"}],
    transicao: [{tipo: "texto", texto: "{texto}", fonte: "bebas", tam: 12, y: 50, anim: "pop", cor: "#ffffff", cor2: "#151515"}],
    final: [{tipo: "intro", texto: "{texto}", sub: "{sub}", tam: 9, y: 17, anim: "pop"}, {tipo: "inscreva", tam: 7, x: 50, y: 84, ini: .5}]};
  const preencher = (v, m) => { if (typeof v !== "string") return v; const so = v.match(/^\{(\w+)(?:\|([^}]*))?\}$/);
    if (so) { const x = m[so[1]]; return x === undefined || x === "" ? (so[2] !== undefined ? so[2] : "") : x; }
    return v.replace(/\{(\w+)(?:\|([^}]*))?\}/g, (_, k, d) => { const x = m[k]; return x === undefined || x === "" ? (d || "") : String(x); }); };
  function itensMotion(m, est) {
    if (Array.isArray(m.itens) && m.itens.length && !m.papel) return m.itens;
    const papel = m.papel || "impacto", rec = ((est && est.receitas) || {})[papel] || PADRAO[papel] || PADRAO.impacto, dur = +m.dur || 3;
    return rec.map(t => { const it = {}; for (const [k, v] of Object.entries(t)) it[k] = preencher(v, m);
      if (it.ini == null) it.ini = 0; if (it.dur == null) it.dur = Math.max(.3, dur - (+it.ini || 0));
      for (const k of ["x", "y", "tam", "cor", "cor2", "img", "lado"]) if (m[k] !== undefined && t[k] === undefined) it[k] = m[k];
      return it; });
  }
  // a aba Motion num modo que só grava (mesmos remendos do estudio.html › abrirMotionRender)
  const RENDER_JS = `if (RENDER) {
  const st = document.createElement("style");
  st.textContent = "body.render>*{display:none!important}body.render>#cv{display:block!important;position:fixed;inset:0;width:100%!important;height:100%!important;object-fit:contain;background:#111}";
  document.head.appendChild(st); document.body.appendChild(cv); document.body.classList.add("render");
  addEventListener("message", async e => {
    const d = e.data || {};
    if (d.tipo === "motion-plugin") { try { new Function("Motion", d.codigo)(Motion); } catch (err) {} return; }
    if (d.tipo !== "motion-render") return;
    try {
      if (gravando) throw new Error("já estou gravando outro");
      const pr = d.proj || {}; parar(); audioBuf = null; editTraj = null;
      P = {fmt: pr.fmt == "9:16" ? "9:16" : "16:9", dur: Math.max(.5, Math.min(60, +pr.dur || 3)), bg: "transp", itens: [], sel: null, zoom: 1, ima: 0, loop: 0};
      for (const x of (pr.itens || [])) {
        const def = TIPOS[x && x.tipo]; if (!def) continue;
        const it = Object.assign({x: 50, y: 50, anim: "fade", saida: "fade", cont: "nenhum", te: .5, ts: .35, tam: 6}, copia(def.padrao || {}), copia(x), {id: uid()});
        it.ini = Math.max(0, Math.min(P.dur - .2, +it.ini || 0)); it.dur = Math.max(.2, Math.min(P.dur - it.ini, +it.dur || P.dur)); P.itens.push(it);
      }
      if (!P.itens.length) throw new Error("nenhum tipo de motion conhecido");
      tamanho();
      if (document.fonts) { await Promise.all(P.itens.map(it => document.fonts.load(fnt(it.fonte || "redonda", 40)).catch(() => {}))); await document.fonts.ready; }
      T = 0; sujo = true; await new Promise(r => setTimeout(r, 400));
      jobId = d.id; gravar();
      if (!gravando) throw new Error("este navegador não grava vídeo");
    } catch (err) { parent.postMessage({tipo: "motion-erro", id: d.id, msg: err.message}, "*"); }
  });
  parent.postMessage({tipo: "motion-pronta"}, "*");
}`;
  async function abrirMotion() {
    let src = await (await fetch("motion.html?v=" + Date.now().toString(36), {cache: "no-store"})).text();
    if (src.includes("const RENDER = new URLSearchParams")) src = src.replace('const RENDER = new URLSearchParams(location.search).has("render");', "const RENDER = true;");
    else for (const [a, b] of [['const KEY = "motion-proj", PLUG = "motion-plugins", FPS = 30;', 'const KEY = "motion-proj", PLUG = "motion-plugins", FPS = 30;\nconst RENDER = true; let jobId = null;'],
      ["function salvar(){ clearTimeout(tm);", "function salvar(){ if (RENDER) return; clearTimeout(tm);"],
      ['rec.onstop = () => { baixar(new Blob(partes, {type: "video/webm"}), "motion-tamaki.webm"); gravando = false; rec = null; toast("Vídeo pronto"); };', 'rec.onstop = () => { const b = new Blob(partes, {type: "video/webm"}); gravando = false; rec = null; parent.postMessage({tipo: "motion-feito", id: jobId, blob: b}, "*"); };'],
      ["try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.itens)) P = Object.assign(P, s); } catch (e) {}", ""],
      ['const a = await dbGet("audio"); if (a) usarAudio(a, false);', ""],
      ["window.Motion = Motion;\n})();", RENDER_JS + "\nwindow.Motion = Motion;\n})();"]]) { if (!src.includes(a)) throw new Error("o motion.html mudou e eu não reconheci um trecho"); src = src.replace(a, b); }
    src = src.replace("<head>", `<head><base href="${new URL(".", location.href).href}">`);
    // escuta antes de abrir: o "motion-pronta" chega durante o carregamento
    let h = null; const f = await new Promise((ok, no) => { const t = setTimeout(() => { removeEventListener("message", h); no(new Error("a aba Motion não respondeu")); }, 30000);
      h = e => { if (e.source === fr.contentWindow && (e.data || {}).tipo === "motion-pronta") { clearTimeout(t); removeEventListener("message", h); ok(fr); } }; addEventListener("message", h);
      const fr = document.createElement("iframe"); fr.title = "Gerando motion"; fr.style.cssText = "position:fixed;right:8px;bottom:8px;width:192px;height:108px;border:2px solid #f2b51d;border-radius:8px;z-index:99999;background:#111";
      fr.src = URL.createObjectURL(new Blob([src], {type: "text/html"})); document.body.appendChild(fr); });
    return f;
  }
  function gravarMotion(f, proj) { const id = "j" + Math.random().toString(36).slice(2);
    return new Promise((ok, no) => { const fim = () => { clearTimeout(t); removeEventListener("message", h); }, t = setTimeout(() => { fim(); no(new Error("demorou demais")); }, (proj.dur + 30) * 1000);
      const h = e => { const d = e.data || {}; if (e.source !== f.contentWindow || d.id !== id) return; fim(); d.tipo === "motion-feito" ? ok(d.blob) : no(new Error(d.msg || "erro")); };
      addEventListener("message", h); f.contentWindow.postMessage({tipo: "motion-render", id, proj}, "*"); }); }
  async function gerarMotions(motions, linhas, pasta, titulo, estId, aviso) {
    const out = []; if (!motions.length) return out; let f = null;
    const est = (lerJ("tamaki-dlc", []) || []).find(d => d.ativo && d.id === (estId || lerJ("tamaki-estetica-ultima", "padrao"))) || null;
    try {
      f = await abrirMotion();
      if (est && est.codigo) { f.contentWindow.postMessage({tipo: "motion-plugin", codigo: est.codigo}, "*"); await espera(150); }
      for (const [i, m] of motions.entries()) {
        let k = Math.round(+m.fala || 0) - 1; if (!(k >= 0)) k = m.papel === "final" ? linhas.length - 1 : 0; if (!linhas[k]) continue;
        const tela = m.lugar === "tela" || linhas[k].close, dur = Math.max(.5, Math.min(12, +m.dur || 2.5));
        aviso(`✨ Motion ${i + 1} de ${motions.length}: ${m.texto || m.nome || m.papel || ""}${est ? " (" + est.nome + ")" : ""}`);
        try { const blob = await gravarMotion(f, {fmt: tela ? "9:16" : "16:9", dur, itens: itensMotion(m, est)});
          const id = await guardar(blob, {origem: "claude", tipo: "video", mime: "video/webm", fundo: "verde", dur, nome: `${titulo} · motion ${m.nome || m.texto || m.papel} (fala ${k + 1})`.slice(0, 90), nomeManual: 1, pasta: pasta.id, texto: String(m.onde || ""), ordem: k});
          out.push({bib: id, k, atraso: +m.atraso || 0, tela, papel: m.papel || ""});
        } catch (e) { aviso(`⚠ Motion “${m.texto || m.nome || i + 1}”: ${e.message}`); } }
    } catch (e) { aviso(`⚠ Sem os motions (${e.message}).`); }
    finally { if (f) { try { URL.revokeObjectURL(f.src); } catch (e) {} f.remove(); } }
    return out;
  }
  /* ---------- pronúncia: a voz fala do jeito brasileiro, a legenda continua com o nome certo ----------
     Padrão abaixo + localStorage "tamaki-pronuncia" ({"Weedle": "Wídou"}) + "pronuncia" do roteiro. */
  /* Como a voz (que lê com as regras do português) fala os nomes em inglês — revisado em 2026-12-02:
     1) acento agudo/circunflexo na sílaba forte do inglês (CA-ter-pie → Cáterpi; sem acento, palavra terminada em i/u vira oxítona);
     2) W fica W (como em "Wilson"): "Uídou" com acento no U virava hiato, u-í-dou;
     3) L no fim = U (Weedle → Wídou; Beedrill → Bídriu), como o brasileiro fala;
     4) consoante no fim ganha o "i"/"e" que a gente fala (Metapod → Métapódi, Brock → Bróqui);
     5) S + consoante no começo ganha "Is" (Spearow → Ispírou). */
  const PRONUNCIA = {"Pokémon": "Pokêmon", "Pokemon": "Pokêmon", "Pokédex": "Pokedéquis", "Bulbasaur": "Bulbassauro", "Ivysaur": "Ivissauro", "Venusaur": "Venussauro",
    "Charmander": "Charmânder", "Charmeleon": "Charmílion", "Charizard": "Charizárdi", "Squirtle": "Isquêrtou", "Wartortle": "Wórtortou", "Blastoise": "Blástoisi", "Pikachu": "Pikatchú",
    "Caterpie": "Cáterpi", "Metapod": "Métapódi", "Butterfree": "Bâterfri", "Weedle": "Wídou", "Kakuna": "Kakúna", "Beedrill": "Bídriu",
    "Pidgey": "Pídji", "Pidgeotto": "Pidjióto", "Pidgeot": "Pídjiót", "Rattata": "Ratáta", "Spearow": "Ispírou", "Mankey": "Mênqui", "Primeape": "Práimeipi",
    "Geodude": "Djiodúdi", "Onix": "Ônix", "Zubat": "Zúbat", "Nidoran": "Nidorã", "Jigglypuff": "Djíglipâfi", "Psyduck": "Sáidâqui", "Magikarp": "Magicárpi", "Gyarados": "Garadós", "Snorlax": "Isnórlaxi",
    "Viridian": "Viridian", "Pewter": "Piúter", "Pallet": "Pálete", "Cerulean": "Cerúlean", "Brock": "Bróqui", "Misty": "Místi", "Gary": "Guéri", "Ash": "Éxi",
    "FireRed": "Fáier Rédi", "Fire Red": "Fáier Rédi", "Bug Catcher": "Bâg Quétcher"};
  function falado(t, extra) {
    const D = Object.assign({}, PRONUNCIA, lerJ("tamaki-pronuncia", {}), extra || {}); let s = String(t || "");
    for (const k of Object.keys(D).sort((a, b) => b.length - a.length)) s = s.replace(new RegExp("(^|[^\\p{L}])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}])", "giu"), (m, a) => a + D[k]);
    return s;
  }
  /* ---------- onde está a tela do jogo no vídeo (tira as bordas pretas, sem cortar o jogo) ---------- */
  async function cortarJogo(id) {
    try {
      const it = await bib("readonly", s => s.get(id)); if (!it || !it.blob) return null;
      const u = URL.createObjectURL(it.blob), v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = u;
      await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; setTimeout(no, 10000); });
      const W = 192, H = Math.max(2, Math.round(W * v.videoHeight / v.videoWidth)), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", {willReadFrequently: true});
      const col = new Float32Array(W), lin = new Float32Array(H); let n = 0, dur = v.duration;
      if (!isFinite(dur)) { await new Promise(ok => { v.onseeked = ok; v.currentTime = 1e9; setTimeout(ok, 3000); }); dur = isFinite(v.duration) ? v.duration : v.currentTime || 10; }
      for (const f of [.12, .3, .45, .6, .75, .9]) {
        await new Promise(ok => { v.onseeked = ok; v.currentTime = dur * f; setTimeout(ok, 3000); });
        g.drawImage(v, 0, 0, W, H); const px = g.getImageData(0, 0, W, H).data; n++;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i] + px[i + 1] + px[i + 2] > 75) { col[x]++; lin[y]++; } } }
      URL.revokeObjectURL(u);
      const borda = (arr, tot) => { const lim = tot * n * .04; let a = 0, b = arr.length - 1; while (a < b && arr[a] < lim) a++; while (b > a && arr[b] < lim) b--; return [a, b]; };
      const [x0, x1] = borda(col, H), [y0, y1] = borda(lin, W);
      if (x1 - x0 < W * .3 || y1 - y0 < H * .3) return null;
      const cr = {l: x0 / W, r: (W - 1 - x1) / W, t: y0 / H, b: (H - 1 - y1) / H};
      for (const k in cr) cr[k] = Math.max(0, Math.round((cr[k] - .002) * 1000) / 1000);
      return cr;
    } catch (e) { return null; }
  }
  /* ---------- onde cada fala começa dentro da gravação do Palco (a voz foi gravada junto) ----------
     Compara o "desenho do volume" de cada fala com o som da gravação: a fala limpa entra exatamente onde a boca mexe. */
  async function temposNoPalco(palcoId, falaIds, pausas) {
    try {
      const it = await bib("readonly", s => s.get(palcoId)); if (!it || !it.blob) return null;
      const oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
      const dec = async b => await oc.decodeAudioData(await b.arrayBuffer());
      const R = 100, env = ab => { const d = ab.getChannelData(0), passo = Math.round(ab.sampleRate / R), n = Math.floor(d.length / passo), e = new Float32Array(n);
        for (let i = 0; i < n; i++) { let s = 0; for (let j = i * passo; j < (i + 1) * passo; j++) s += d[j] * d[j]; e[i] = Math.sqrt(Math.sqrt(s / passo)); } return e; };
      const P = env(await dec(it.blob)); let soma = 0; for (const x of P) soma += x; if (soma < 1e-3) return null; // gravação sem som
      const tempos = []; let esperado = .2;
      for (const [k, id] of falaIds.entries()) {
        const f = await bib("readonly", s => s.get(id)); const ab = await dec(f.blob), F = env(ab), n = Math.min(F.length, 400);
                // a gravação pode terminar antes do fim da última fala: compara só o pedaço que existe (pelo menos 0,6 s)
        let melhor = -2, onde = esperado; const a = Math.max(0, Math.round((esperado - .4) * R)), b = Math.min(P.length - Math.min(n, 60), Math.round((esperado + 2) * R));
        for (let o = a; o <= b; o++) { const m = Math.min(n, P.length - o); let mf2 = 0, mp = 0; for (let i = 0; i < m; i++) { mp += P[o + i]; mf2 += F[i]; } mp /= m; mf2 /= m;
          let c = 0, np = 0, nf2 = 0; for (let i = 0; i < m; i++) { const q = P[o + i] - mp, r = F[i] - mf2; c += r * q; np += q * q; nf2 += r * r; }
          const sc = c / ((Math.sqrt(nf2) || 1) * (Math.sqrt(np) || 1)); if (sc > melhor) { melhor = sc; onde = o / R; } }
        if (melhor < .45) onde = esperado; // não reconheceu: fica no tempo calculado
        tempos.push(Math.round(onde * 1000) / 1000); esperado = onde + ab.duration + ((pausas || [])[k] ?? .3);
      }
      return tempos;
    } catch (e) { return null; }
  }
  // onde cada ator senta na cena da mesa do Palco (atores/indice.json › lugarMesa, medido no cenário do Tama em 2026-12-02)
  async function lugarMesa(nome) { try { const ix = await (await fetch("atores/indice.json?v=" + Date.now(), {cache: "no-store"})).json();
    const a = ix.find(x => norm(x.nome) === norm(nome)); return a && a.lugarMesa || null; } catch (e) { return null; } }
  let rodando = false, rodandoDesde = 0;
  async function produzir(nota, aviso0) {
    const ETAPA = {"🔌": "voz", "🎙": "falas", "🎧": "efeitos", "✨": "motions", "👁": "previa", "🎭": "palco", "🎞": "editor", "✓": "pronto"};
    const aviso = t => { (aviso0 || (() => {}))(t); const e = Object.keys(ETAPA).find(k => t.startsWith(k));
      sinal(e ? ETAPA[e] : /^(Parei|Estúdio de voz desligado|O motor|O roteiro está vazio|As \d+ falas|Já estou)/.test(t) ? "erro" : "info", t); };
    sinal("recebido", `📥 Roteiro “${nota.titulo || "Roteiro"}” recebido na Escrita`);
    if (rodando && Date.now() - rodandoDesde < 600000) return aviso("Já estou produzindo um vídeo. Espere terminar (ou toque no ⟳ do navegador para recomeçar).");
    const linhas = linhasDe(nota.html); if (!linhas.length) return aviso("O roteiro está vazio: escreva uma fala por linha.");
    rodando = true; rodandoDesde = Date.now();
    try {
      aviso("🔌 Ligando no Estúdio de voz…");
      if (!(await ligar())) return aviso("Estúdio de voz desligado. Ligue o Kaggle e toque em 🎬 Produzir de novo.");
      const st = await est("/status");
      if (!st.motor || st.motor.estado !== "pronto") return aviso("O motor de voz ainda está carregando no Kaggle. Tente de novo em alguns minutos.");
      const lista = (st.emocoes && st.emocoes.lista) || [], conf = st.conf || {}, semEmo = new Set();
      const emoId = x => { if (!x) return ""; const vs = [norm(x), norm(x).replace(/o$/, "a"), norm(x).replace(/a$/, "o")]; // surpreso (pose do Kaoro) = surpresa (emoção da voz)
        const e = lista.find(e => vs.includes(norm(e.id)) || vs.includes(norm(e.nome))); if (!e || e.pronta === false) { semEmo.add(x); return ""; } return e.id; };
      const pasta = pastaDoVideo(nota.titulo, nota.id), ids = [];
      for (const [i, l] of linhas.entries()) {
        sinal("falas", "", {n: i, total: linhas.length});
        aviso(`🎙 Fala ${i + 1} de ${linhas.length}: ${l.texto.slice(0, 40)}${l.texto.length > 40 ? "…" : ""}`);
        // padrão "vivo" (menos robótico): mais emoção e variação, ritmo menos preso; o tom de cada fala manda quando existe
        const t = l.tom || {}, VIVO = {exaggeration: Math.max(conf.exaggeration ?? .5, .65), cfg_weight: Math.min(conf.cfg_weight ?? .5, .42), temperature: Math.max(conf.temperature ?? .8, .9)};
        const r = await est("/falar", {resp: true, body: {texto: falado(l.texto, nota.pronuncia), emocao: emoId(l.emo), exaggeration: t.exaggeration ?? VIVO.exaggeration, cfg_weight: t.cfg_weight ?? VIVO.cfg_weight, temperature: t.temperature ?? VIVO.temperature}});
        const nome = `${nota.titulo || "Roteiro"} · ${String(i + 1).padStart(2, "0")}${l.emo ? " · " + l.emo.toLowerCase() : ""}`;
        let blobFala = await r.blob(); if (window.TamakiPolir) blobFala = await window.TamakiPolir(blobFala);   // som macio (sem o metálico)
        ids.push(await guardar(blobFala, {origem: "voz", nome, nomeManual: 1, texto: l.linha, pasta: pasta.id, roteiro: nota.id, ordem: i}));
      }
      // gameplay: o vídeo mais novo da pasta (de preferência do Emulador)
      const todos = await bib("readonly", s => s.getAll()), vids = todos.filter(it => it.pasta === pasta.id && it.tipo === "video" && it.blob).sort((a, b) => (b.origem === "emulador") - (a.origem === "emulador") || b.criado - a.criado);
      // efeitos e motions que o roteiro pede (cada um no começo da fala dele)
      const sons = await gerarSons(Array.isArray(nota.sons) ? nota.sons : [], linhas, pasta, nota.titulo || "Roteiro", aviso);
      const mots = await gerarMotions(Array.isArray(nota.motions) ? nota.motions : [], linhas, pasta, nota.titulo || "Roteiro", nota.estetica, aviso);
      // Palco: a Tamaki falando em cima (o texto vai na caixa do Editor, então o balão do Palco fica desligado)
      const pausas = linhas.map(l => (l.tom || {}).pausa ?? .3);
      let durTot = 0; for (const id of ids) { const it = await bib("readonly", s => s.get(id)); try { const c = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100); durTot += (await c.decodeAudioData(await it.blob.arrayBuffer())).duration; } catch (e) { durTot += 4; } }
      sinal("palco", "🎭 Abrindo o Palco…");
      const pr = await palco({ids, textos: linhas.map(l => l.texto), emos: linhas.map(l => l.pose || l.emo || ""), quems: linhas.map(l => l.quem || ""), pausas, ini: .2, semBalao: true, ator: nota.ator || "", lugar: nota.lugar || (nota.ator ? await lugarMesa(nota.ator) : null), titulo: nota.titulo, pasta: pasta.id, duracao: durTot + pausas.reduce((a, b) => a + b, 0)}, aviso);
      if (pr.erro) aviso(`⚠ Sem a cena do Palco (${pr.erro}). Monto só com o jogo.`);
      else if (nota.ator && pr.ator !== nota.ator) aviso(`⚠ O Palco gravou sem trocar para ${nota.ator}: a aba Palco deste aparelho está com um código antigo, sem a troca de ator. Na aba Palco: segure a aba › ↺ Voltar ao original, e produza de novo.`);
      // a voz limpa (não a regravada no Palco, que sai metálica) entra onde a boca mexe; o jogo sem as bordas pretas
      aviso("⏱ Acertando o tempo das falas com o Palco…");
      const palcoTempos = pr.id && pr.audio ? await temposNoPalco(pr.id, ids, pausas) : null;
      const videoJogo = nota.video && todos.some(it => it.id === nota.video) ? nota.video : vids[0] ? vids[0].id : null, jogoCrop = videoJogo ? await cortarJogo(videoJogo) : null;
      const dados = {palco: pr.id || null, palcoDur: pr.dur || null, palcoVoz: false, palcoTempos, jogoCrop, layout: "palco", pausasFinais: pausas, titulo: nota.titulo || "", final: nota.final || "", legendas: linhas.map(l => l.legenda || l.texto), emos: linhas.map(l => l.emo), tons: linhas.map(l => l.tom || {}), falas: ids, pausas: linhas.map(l => (l.tom || {}).pausa ?? null), cenas: linhas.map(l => l.cena), closes: linhas.map(l => !!l.close), redes: nota.redes || "", sons, motions: mots, video: nota.video && todos.some(it => it.id === nota.video) ? nota.video : vids[0] ? vids[0].id : null};
      const extra = semEmo.size ? ` · sem emoção treinada: ${[...semEmo].join(", ")}` : "";
      const resumo = `${ids.length} falas${mots.length ? ` + ${mots.length} motions` : ""}${sons.length ? ` + ${sons.length} sons` : ""}${dados.video ? " + gameplay" : " (sem gameplay na pasta)"}`;
      gravaJ("tamaki-producao-feito", Object.assign(lerJ("tamaki-producao-feito", {}), {[nota.id]: assinatura(nota)}));
      if (nota.previa) { // para na prévia: ele assiste e só então manda pro Editor
        const pv = {titulo: nota.titulo || "Roteiro", dados, resumo, extra, quando: Date.now()}; gravaJ("tamaki-previa", pv);
        sinal("previa", `👁 Prévia pronta: ${resumo}.${extra} Assista e toque em 🎞 Mandar pro Editor.`);
        abrirPrevia(pv); return;
      }
      await paraEditor(dados, resumo, extra, aviso);
    } catch (e) { aviso("Parei: " + e.message); }
    finally { rodando = false; }
  }
  async function paraEditor(dados, resumo, extra, aviso) {
    const r = await editor(dados, aviso);
    if (r.erro) return aviso(`As falas estão na Biblioteca, mas ${r.erro}.${extra || ""}`);
    abrirAba("editor", false);
    aviso(`✓ Vídeo montado no Editor: ${resumo}.${extra || ""}`);
  }
  /* ---------- 👁 Prévia: toca tudo junto (Tamaki em cima, caixa de fala, jogo embaixo, motions e sons) antes do Editor ---------- */
  async function abrirPrevia(pv) {
    pv = pv || lerJ("tamaki-previa", null); if (!pv || !pv.dados) return alert("Ainda não tem prévia. Produza um roteiro primeiro.");
    const d = pv.dados, aviso = t => sinal(t.startsWith("✓") ? "pronto" : t.startsWith("🎞") ? "editor" : "info", t);
    const tira = document.getElementById("tmkPrevia"); if (tira) tira.remove();
    const cx = document.createElement("div"); cx.id = "tmkPrevia";
    cx.style.cssText = "position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.94);display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px;color:#f4f1e8;font:15px system-ui,sans-serif";
    const esc = x => String(x || "").replace(/[<>&"]/g, c => ({"<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;"}[c]));
    const bt = "min-height:46px;padding:0 18px;border-radius:12px;border:0;font-weight:700;font-size:15px";
    cx.innerHTML = `<b style="font-size:16px">👁 Prévia · ${esc(pv.titulo)}</b><small style="color:#a7a39a">${esc(pv.resumo)}</small>
      <canvas width="360" height="640" style="flex:1;min-height:0;max-width:100%;aspect-ratio:9/16;background:#000;border-radius:10px"></canvas>
      <input type="range" min="0" max="1000" value="0" style="width:min(100%,420px)">
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button data-a="play" style="${bt}">▶ Tocar</button>
      <button data-a="ed" style="${bt};background:#f2b51d;color:#151515">🎞 Mandar pro Editor</button><button data-a="x" style="${bt}">✕ Fechar</button></div>
      <small style="color:#a7a39a">Carregando a prévia…</small>`;
    document.body.appendChild(cx);
    const cv = cx.querySelector("canvas"), g = cv.getContext("2d"), barra = cx.querySelector("input"), msg = cx.querySelectorAll("small")[1], W = 360, H = 640;
    const ler = id => id ? bib("readonly", s => s.get(id)).catch(() => null) : Promise.resolve(null), urls = [];
    const vid = async id => { const it = await ler(id); if (!it || !it.blob) return null; const u = URL.createObjectURL(it.blob); urls.push(u);
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = u;
      await new Promise(ok => { v.onloadeddata = ok; v.onerror = ok; setTimeout(ok, 8000); }); return v.videoWidth ? v : null; };
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const buf = async id => { const it = await ler(id); if (!it || !it.blob) return null; try { return await ac.decodeAudioData(await it.blob.arrayBuffer()); } catch (e) { return null; } };
    // a mesma linha do tempo do Editor (montarLayoutPalco)
    const blocos = [], TP = Array.isArray(d.palcoTempos) && d.palco ? d.palcoTempos : null; let t = .2;
    for (const [k, id] of (d.falas || []).entries()) { const b = await buf(id), dur = b ? b.duration : 2, p = (d.pausasFinais || d.pausas || [])[k], pausa = p != null && isFinite(p) ? +p : .3;
      if (TP && isFinite(TP[k])) t = Math.max(t, TP[k]);
      blocos.push({k, ini: t, fala: dur, fim: t + dur + pausa, cena: (d.cenas || [])[k], close: !!(d.closes || [])[k] && !!d.palco, b}); t += dur + pausa; }
    for (let i = 0; i < blocos.length - 1; i++) blocos[i].fim = blocos[i + 1].ini;
    const FIM = t + .4; if (blocos.length) blocos[blocos.length - 1].fim = FIM;
    const jogo = await vid(d.video), palco = await vid(d.palco);
    // as mesmas medidas do Editor (montarLayoutPalco), na metade do tamanho
    const pw0 = palco ? palco.videoWidth : 1280, ph0 = palco ? palco.videoHeight : 720, palcoH = Math.min(280, Math.round(W * ph0 / pw0));
    const jw = jogo ? jogo.videoWidth : 240, jh = jogo ? jogo.videoHeight : 160, cj = d.jogoCrop || (jw === 1152 && jh === 720 ? {l: .215, t: .1, r: .045, b: .1} : {l: 0, t: 0, r: 0, b: 0});
    const jogoH = Math.min(Math.round(W * jh * (1 - cj.t - cj.b) / (jw * (1 - cj.l - cj.r))), H - palcoH - 100), caixaH = Math.max(85, Math.min(150, H - palcoH - jogoH - 15)),
      caixaY = palcoH + Math.round((H - palcoH - jogoH - caixaH) / 2), jogoY = H - jogoH;
    let cur = 0; for (const [i, b] of blocos.entries()) { if (b.cena != null && isFinite(b.cena)) cur = +b.cena; b.gIni = cur; b.gDe = i ? b.ini : 0; cur += b.fim - b.gDe; }
    const sons = []; for (const x of d.sons || []) { const b = blocos.find(y => y.k === x.k), bf = await buf(x.bib); if (b && bf) sons.push({b: bf, t: b.ini + (+x.atraso || 0), vol: x.vol != null ? +x.vol : .7}); }
    const mots = []; for (const x of d.motions || []) { const b = blocos.find(y => y.k === x.k), v = await vid(x.bib); if (b && v) mots.push({v, t: b.ini + (+x.atraso || 0), dur: isFinite(v.duration) ? v.duration : 2.5, tela: x.tela || b.close}); }
    const off = document.createElement("canvas"), og = off.getContext("2d", {willReadFrequently: true});
    try { await document.fonts.load('12px "Press Start 2P"'); } catch (e) {}
    msg.textContent = `${blocos.length} falas · ${FIM.toFixed(1)} s · ${mots.length} motions · ${sons.length} sons${jogo ? "" : " · ⚠ sem o vídeo do jogo"}${palco ? "" : " · ⚠ sem a cena do Palco"}`;
    let tocando = false, t0 = 0, pos = 0, fontes = [], raf = 0;
    // com a voz dentro da gravação do Palco, o relógio é o próprio vídeo do Palco: boca e voz nunca se separam
    const voz = !!(d.palcoVoz && palco); if (voz) palco.muted = false;
    const agora = () => { if (!tocando) return pos; if (voz && !palco.ended && !palco.paused && palco.currentTime > 0) { t0 = ac.currentTime - palco.currentTime; return palco.currentTime; } return ac.currentTime - t0; };
    const sincVid = (v, alvo, toca) => { if (!v) return; alvo = Math.max(0, Math.min(alvo, (isFinite(v.duration) ? v.duration : 1e9) - .05));
      if (Math.abs(v.currentTime - alvo) > .5) try { v.currentTime = alvo; } catch (e) {}
      if (toca && v.paused) v.play().catch(() => {}); else if (!toca && !v.paused) v.pause(); };
    const linhas = (txt, max) => { const ls = []; let l = ""; for (const p of txt.split(" ")) { const n = l ? l + " " + p : p; if (g.measureText(n).width > max && l) { ls.push(l); l = p; } else l = n; } if (l) ls.push(l); return ls; };
    const contorno = (txt, x, y) => { g.strokeText(txt, x, y); g.fillText(txt, x, y); };
    function desenha() {
      const tt = agora(), b = blocos.find(x => tt < x.fim) || blocos[blocos.length - 1]; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.textAlign = "center";
      if (!b) return;
      if (palco) { if (!voz || !tocando) sincVid(palco, tt, tocando); const pw = palco.videoWidth, ph = palco.videoHeight;
        if (b.close) { const h0 = W * ph / pw, s = 2 * (h0 < palcoH ? palcoH / h0 : 1), w = W * s, h = h0 * s; g.drawImage(palco, (W - w) / 2, H * .07, w, h); }
        else { const w = Math.max(W, palcoH * pw / ph), h = w * ph / pw; g.drawImage(palco, (W - w) / 2, (palcoH - h) / 2, w, h); } }
      const txt = String((d.legendas || [])[b.k] || "");
      if (!b.close) {
        if (jogo) { sincVid(jogo, b.gIni + tt - b.gDe, tocando); const vw = jogo.videoWidth, vh = jogo.videoHeight, c = cj,
            sw = vw * (1 - c.l - c.r), sh = vh * (1 - c.t - c.b), s = Math.min(W / sw, jogoH / sh), w = sw * s, h = sh * s;
          g.drawImage(jogo, vw * c.l, vh * c.t, sw, sh, (W - w) / 2, jogoY + (jogoH - h) / 2, w, h); }
        g.fillStyle = "#000"; g.fillRect(0, caixaY, W, caixaH); g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(7, caixaY + 7, W - 14, caixaH - 14); g.lineWidth = 1; g.strokeRect(11, caixaY + 11, W - 22, caixaH - 22);
        const n = Math.round(txt.length * Math.min(1, Math.max(0, (tt - b.ini) / Math.max(.4, b.fala * .85))));
        g.font = '11px "Press Start 2P", monospace'; g.fillStyle = "#fff"; const ls = linhas(txt.slice(0, n), W - 50); ls.forEach((x, i) => g.fillText(x, W / 2, caixaY + caixaH / 2 + 4 - (ls.length - 1) * 9 + i * 18));
      } else { const pal = txt.split(" "), gr = []; for (let i = 0; i < pal.length;) { const q = pal.length - i === 4 ? 2 : Math.min(3, pal.length - i); gr.push(pal.slice(i, i + q).join(" ")); i += q; }
        const tot = gr.reduce((a, x) => a + x.length + 2, 0); let ta = b.ini, trecho = gr[gr.length - 1] || ""; for (const x of gr) { const dd = Math.max(.35, b.fala * (x.length + 2) / tot); if (tt < ta + dd) { trecho = x; break; } ta += dd; }
        g.font = "bold 28px system-ui"; g.lineWidth = 6; g.strokeStyle = "#000"; g.fillStyle = /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}|!/.test(trecho) ? "#F2B51D" : "#fff"; if (tt >= b.ini && tt < b.ini + b.fala + .3) contorno(trecho, W / 2, H * .8); }
      if (tt < 3 && d.titulo && !(d.motions || []).some(x => x.papel === "titulo")) { g.font = "bold 20px system-ui"; g.lineWidth = 4; g.strokeStyle = "#000"; g.fillStyle = "#fff"; contorno(d.titulo, W / 2, b.close ? 60 : palcoH - 15); }
      if (blocos.length && tt > FIM - 3 && d.final && !(d.motions || []).some(x => x.papel === "final")) { g.font = "bold 20px system-ui"; g.lineWidth = 4; g.strokeStyle = "#000"; g.fillStyle = "#fff"; contorno(d.final, W / 2, 70); }
      for (const m of mots) { const dentro = tt >= m.t && tt < m.t + m.dur; sincVid(m.v, tt - m.t, tocando && dentro); if (!dentro) continue;
        const vw = m.v.videoWidth, vh = m.v.videoHeight, w = m.tela ? Math.min(W, H * vw / vh) : W, h = w * vh / vw, x = (W - w) / 2, y = m.tela ? (H - h) / 2 : jogoY + jogoH / 2 - h / 2;
        off.width = Math.max(1, Math.round(w)); off.height = Math.max(1, Math.round(h)); og.drawImage(m.v, 0, 0, off.width, off.height); const im = og.getImageData(0, 0, off.width, off.height), px = im.data;
        for (let i = 0; i < px.length; i += 4) { const r = px[i], gg = px[i + 1], bb = px[i + 2]; if (gg > 90 && gg > r * 1.35 && gg > bb * 1.35) px[i + 3] = 0; }
        og.putImageData(im, 0, 0); g.drawImage(off, x, y); }
      barra.value = Math.round(tt / FIM * 1000);
      if (tocando && tt >= FIM) parar(0);
    }
    const loop = () => { try { desenha(); } catch (e) {} raf = requestAnimationFrame(loop); };
    function parar(em) { tocando = false; pos = em; for (const f of fontes) try { f.stop(); } catch (e) {} fontes = []; for (const v of [jogo, palco, ...mots.map(m => m.v)]) if (v) v.pause(); cx.querySelector('[data-a="play"]').textContent = "▶ Tocar"; }
    async function tocar(de) { try { await ac.resume(); } catch (e) {} if (de >= FIM - .05) de = 0; t0 = ac.currentTime - de; tocando = true;
      const vai = (bf, ini, vol) => { if (ini + bf.duration <= de) return; const s = ac.createBufferSource(), gn = ac.createGain(); gn.gain.value = vol; s.buffer = bf; s.connect(gn); gn.connect(ac.destination);
        s.start(ac.currentTime + Math.max(0, ini - de), Math.max(0, de - ini)); fontes.push(s); };
      if (voz) { try { palco.currentTime = Math.min(de, (palco.duration || 1e9) - .05); } catch (e) {} palco.play().catch(() => {}); } else for (const b of blocos) if (b.b) vai(b.b, b.ini, 1);
      for (const x of sons) vai(x.b, x.t, x.vol);
      cx.querySelector('[data-a="play"]').textContent = "⏸ Pausar"; }
    barra.oninput = () => { const v = barra.value / 1000 * FIM; if (tocando) { parar(v); tocar(v); } else pos = v; };
    cx.onclick = async e => { const a = e.target.closest("[data-a]"); if (!a) return;
      if (a.dataset.a === "play") { if (tocando) parar(agora()); else tocar(pos); return; }
      parar(0); cancelAnimationFrame(raf); urls.forEach(u => URL.revokeObjectURL(u)); try { ac.close(); } catch (er) {} cx.remove();
      if (a.dataset.a === "ed") { sinal("editor", "🎞 Mandando a prévia pro Editor…"); try { await paraEditor(d, pv.resumo || "", pv.extra || "", aviso); } catch (er) { sinal("erro", "⚠ " + er.message); } }
      else sinal("info", "👁 Prévia fechada. Para ver de novo: ⋮ › 🎬 Produção › 👁 Ver a prévia."); };
    loop();
  }
  // para saber se o roteiro mudou desde a última vez que virou vídeo
  const assinatura = n => { const s = (n.titulo || "") + "|" + linhasDe(n.html).map(l => l.linha).join("\n"); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
  const jaFeito = n => lerJ("tamaki-producao-feito", {})[n.id] === assinatura(n);

  window.TamakiProducao = {produzir, linhasDe, tomDe, jaFeito, ocupado: () => rodando, gerarSons, gerarMotions, abrirPrevia, cortarJogo, temposNoPalco, temPrevia: () => !!lerJ("tamaki-previa", null)};
})();
