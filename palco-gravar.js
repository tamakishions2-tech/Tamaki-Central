/* Injetado pela Central dentro da aba Palco (funciona com qualquer versão do Palco, até código guardado no aparelho).
   Toca as falas do roteiro (a boca anima com o áudio), grava a cena e guarda na Biblioteca.
   Usa as variáveis do próprio Palco: cv, cfg, audio(), tocarBuffer(), parar(), rec, hold, cap. */
window.__tamakiGravar = async function (d, sinal) {
  sinal = sinal || (() => {});
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const abrir = () => new Promise((ok, no) => { const r = indexedDB.open("tamaki-biblioteca", 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("itens")) r.result.createObjectStore("itens", {keyPath: "id"}); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (modo, fn) => { const db = await abrir(); try { return await new Promise((ok, no) => { const t = db.transaction("itens", modo), q = fn(t.objectStore("itens")); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); } finally { db.close(); } };
  if (typeof cv === "undefined" || typeof tocarBuffer !== "function" || typeof audio !== "function") throw new Error("esta versão do Palco não tem a cena ou o tocador de áudio");
  if (rec) throw new Error("o Palco já está gravando (toque em ■ Parar gravação)");
  const c = audio(); try { await c.resume(); } catch (e) {}
  if (c.state != "running") throw new Error("o som do Palco está bloqueado: toque uma vez na cena do Palco e produza de novo");
  sinal("Palco: carregando as falas…");
  const bufs = []; for (const id of d.ids) { const it = await tx("readonly", s => s.get(id)); if (!it || !it.blob) throw new Error("uma fala não chegou na Biblioteca"); bufs.push(await c.decodeAudioData(await it.blob.arrayBuffer())); }
  const antes = {bal: cfg.bal.on, guias: cfg.guides}, trocados = [];
  // "ator": "Kaoro" → quem aparece no Palco durante a gravação (troca o ator das camadas visíveis e devolve no fim)
  if (d.ator && typeof quemDe === "function" && typeof ATRIZ !== "undefined") { const id = quemDe(d.ator); if (!id) throw new Error(`o ator “${d.ator}” não existe neste aparelho (abra a Central de novo para instalar os atores prontos)`);
    const vis = cfg.layers.filter(L => L.tipo == "atriz" && L.vis), alvo = vis.filter(L => (L.ator || "principal") == "principal");
    for (const L of (alvo.length ? alvo : vis.slice(0, 1))) { trocados.push([L, L.ator, {x: L.x, y: L.y, w: L.w}]); L.ator = id;
      if (d.lugar) for (const k of ["x", "y", "w"]) if (isFinite(+d.lugar[k])) L[k] = +d.lugar[k]; } // "lugar": onde esse ator senta no cenário (% da tela)
    if (!trocados.length) throw new Error("o Palco não tem nenhuma camada de ator visível");
    ATRIZ.dados(id); for (let i = 0; i < 40 && !ATRIZ.dados(id).pronto; i++) await espera(150); await espera(300); }
  try { parar(); } catch (e) {}
  if (d.semBalao) cfg.bal.on = 0; cfg.guides = 0; hold = false;
  rec = {stop() {}, state: "recording", roteiro: true}; // o Palco esconde guias e marcações enquanto "grava"
  try {
    // a voz vai junto na gravação: boca e som ficam sempre juntos, mesmo se o aparelho ficar lento
    const st0 = cv.captureStream(30), st = new MediaStream([...st0.getVideoTracks(), ...(typeof saida !== "undefined" && saida ? saida.stream.getAudioTracks() : [])]), tipo = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(m => MediaRecorder.isTypeSupported(m));
    const r = new MediaRecorder(st, tipo ? {mimeType: tipo, videoBitsPerSecond: 4e6} : {}), pts = [], fim = new Promise(ok => r.onstop = ok);
    r.ondataavailable = e => { if (e.data.size) pts.push(e.data); };
    r.start(250); const t0 = performance.now();
    await espera((d.ini ?? .2) * 1000);
    for (const [i, ab] of bufs.entries()) {
      sinal(`Palco: fala ${i + 1} de ${bufs.length}`);
      try { const qn = String((d.quems || [])[i] || "").trim(); if (typeof FALA !== "undefined") { FALA.quem = qn && typeof quemDe === "function" ? (quemDe(qn) || "__ninguem") : null; if (typeof emoDaFrase === "function") FALA.emo = emoDaFrase({texto: (d.textos || [])[i] || "", emo: (EMO.limpa((d.emos || [])[i] || "") || null), quem: FALA.quem == "__ninguem" ? null : FALA.quem}); } } catch (e) {}
      await tocarBuffer(ab, (d.textos || [])[i] || "");
      try { if (typeof FALA !== "undefined") { FALA.quem = null; FALA.emo = null; } } catch (e) {}
      await espera(((d.pausas || [])[i] ?? .3) * 1000);
    }
    await espera(900); r.stop(); await fim; cap = ""; // folga: o som da gravação termina um pouco depois da imagem
    const dur = (performance.now() - t0) / 1000, mime = (tipo || "video/webm").split(";")[0], blob = new Blob(pts, {type: mime});
    if (blob.size < 2000) throw new Error("a gravação da cena saiu vazia");
    const it = {id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), origem: "palco", tipo: "video", nome: "Palco · " + (d.titulo || "Roteiro"), nomeManual: 1, pasta: d.pasta || null, texto: "", mime, tamanho: blob.size, criado: Date.now(), dur, blob};
    await tx("readwrite", s => s.put(it));
    try { const b = new BroadcastChannel("tamaki-biblioteca"); b.postMessage({novo: it.id}); b.close(); } catch (e) {}
    return {id: it.id, dur, w: cv.width, h: cv.height, audio: st.getAudioTracks().length > 0, ator: d.ator ? (trocados.length ? d.ator : "") : ""};
  } finally { for (const [L, a, g] of trocados) { L.ator = a; Object.assign(L, g); } rec = null; cfg.bal.on = antes.bal; cfg.guides = antes.guias; }
};
