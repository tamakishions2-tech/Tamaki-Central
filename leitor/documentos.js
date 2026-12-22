/* PDF e Word (.docx e .doc) para o Leitor. Usa o que o livro.js deixa em Livro._ e devolve {titulo, autor, capa, caps}.
   O pdf.js (pasta pdf/, Apache-2.0) só é carregado quando alguém abre um PDF. */
(function (G) {
  "use strict";
  const {limpa, abrirZip, cortar, TIT} = G.Livro._, nomeDe = n => n.replace(/\.[a-z]+$/i, "").replace(/[_-]+/g, " ").trim() || "Livro";
  const chave = t => t.toLowerCase().replace(/[^\p{L}\d]/gu, "");

  /* blocos {x, h, n (tamanho ou nível do título)} → capítulos: "Capítulo X" manda; senão, os títulos maiores que se repetem; senão, partes iguais */
  function capitulos(blocos) {
    blocos = blocos.filter(b => !/(?:\.\s?){4,}\s*\d+$/.test(b.x));   // linha de sumário com pontinhos
    const primeiro = l => l.filter((b, k) => !(k && b.i - 1 === l[k - 1].i && b.h && l[k - 1].h));
    let ini = primeiro(blocos.map((b, i) => ({t: b.x, i, h: b.h})).filter(b => b.h && TIT.test(b.t)));
    const doSumario = (s, o) => { const a = chave(s.t), b = chave(o.t); return b.length > 7 && (a === b || /\s\d{1,4}$/.test(s.t) && a.replace(/\d+$/, "").startsWith(b) && a.length - b.length > 3); };
    ini = ini.filter((s, k) => !ini.slice(k + 1).some(o => doSumario(s, o)));   // o mesmo título no sumário e no livro: vale o do livro
    if (ini.length < 2) {
      const hs = blocos.map((b, i) => ({t: b.x, i, h: b.h, n: b.n || 0})).filter(b => b.h);
      const quantos = n => hs.filter(b => b.n === n).length, ns = [...new Set(hs.map(b => b.n))].sort((a, b) => b - a), N = ns.find(n => quantos(n) >= 3) ?? ns.find(n => quantos(n) === 2);
      ini = N == null ? [] : hs.filter(b => b.n > N ? !(blocos[b.i + 1] || {}).h : b.n === N && !(b.i && blocos[b.i - 1].h && blocos[b.i - 1].n === N));   // o nível de título que mais se repete
    }
    if (ini.length < 2) {   // sem estilo de título: linha curta, sem ponto no fim, seguida de texto comprido
      ini = blocos.map((b, i) => ({t: b.x, i})).filter(b => b.t.length < 70 && /^[\p{Lu}\d]/u.test(b.t) && !/[.!?…,;:”"]$/.test(b.t) && (blocos[b.i + 1] || {x: ""}).x.length > 80);
      if (ini.length < 2 || ini.length > blocos.length / 3) ini = []; else ini.forEach(s => blocos[s.i].h = 1);
    }
    if (ini.length < 2) { ini = [{t: "Parte 1", i: 0}]; let c = 0; blocos.forEach((b, i) => { if (c > 15000) { ini.push({t: "Parte " + (ini.length + 1), i}); c = 0; } c += b.x.length; }); }
    return cortar(blocos.map(b => b.h ? {x: b.x, h: 1} : {x: b.x}), ini);
  }

  /* ---------- PDF ---------- */
  let motor = null;
  const pdfjs = () => motor || (motor = import(new URL("pdf/pdf.min.mjs", document.baseURI).href).then(m => { m.GlobalWorkerOptions.workerSrc = new URL("pdf/pdf.worker.min.mjs", document.baseURI).href; return m; }).catch(e => { motor = null; throw new Error("Não consegui carregar o leitor de PDF. Confira a internet e tente de novo."); }));
  function linhasDe(itens, pag, alt) {
    const ls = []; let l = null;
    for (const it of itens) {
      const [a, b, c, d, x, y] = it.transform, s = Math.hypot(c, d) || it.height;
      if (Math.abs(b) > Math.abs(a) * .3) continue;   // texto virado (marca-d'água, margem)
      if (!it.str) { if (it.hasEOL) l = l && {...l, fim: 1} && (ls[ls.length - 1].fim = 1, null); continue; }
      if (l && it.str.trim() && (Math.abs(y - l.y) > Math.max(s, l.s) * .5 || x < l.x2 - l.s * 3)) l = null;
      if (l && s < l.s * .78 && /^[\d*†]{1,3}$/.test(it.str.trim())) { l.x2 = x + it.width; if (it.hasEOL) l = null; continue; }   // número de nota de rodapé
      if (!l) { if (!it.str.trim()) continue; l = {t: "", x, x2: x, y, s, pag, alt, n: 0}; ls.push(l); }
      if (l.t && x - l.x2 > s * .17 && !/\s$/.test(l.t) && !/^\s/.test(it.str)) l.t += " ";
      l.t += it.str; const k = it.str.trim().length; if (k > l.n) { l.n = k; l.s = s; } if (k) l.x2 = x + it.width;
      if (it.hasEOL) l = null;
    }
    ls.forEach(q => { const w = q.t.trim().split(/\s+/); if (w.length > 4 && w.filter(x => [...x].length === 1).length > w.length * .7) q.t = q.t.trim().split(/\s{2,}/).map(x => x.replace(/\s/g, "")).join(" "); });   // título com letras espaçadas: H Á  A L G O
    ls.forEach(q => q.t = q.t.replace(/\u00ad$/, "-").replace(/\s+/g, " ").trim()); return ls.filter(q => q.t);
  }
  async function lerPdf(buf, nome, diz) {
    const m = await pdfjs(); let doc;
    try { doc = await m.getDocument({data: new Uint8Array(buf), isEvalSupported: false}).promise; }
    catch (e) { throw new Error(e.name === "PasswordException" ? "Este PDF tem senha. Abra um PDF sem senha." : "Este PDF está com defeito ou baixou pela metade."); }
    const pags = [];
    for (let p = 1; p <= doc.numPages; p++) {
      if (p % 10 === 1) diz(`Lendo a página ${p} de ${doc.numPages}…`);
      const g = await doc.getPage(p), t = await g.getTextContent(); pags.push(linhasDe(t.items, p - 1, g.view[3] - g.view[1])); g.cleanup();
    }
    const total = pags.flat().reduce((s, l) => s + l.t.length, 0);
    if (total < doc.numPages * 25) throw new Error("Este PDF é feito de fotos das páginas, sem texto dentro. Ainda não consigo ler esse tipo.");
    // letra do corpo = o tamanho que mais aparece
    const peso = {}; pags.flat().forEach(l => { const k = Math.round(l.s * 2) / 2; peso[k] = (peso[k] || 0) + l.t.length; });
    const corpo = +Object.keys(peso).sort((a, b) => peso[b] - peso[a])[0];
    // cabeçalho e rodapé que se repetem, número de página e notas de rodapé
    const molde = l => l.t.toLowerCase().replace(/\d+/g, "#") + "|" + Math.round(l.y / 6), conta = {}, borda = ls => { const o = [...ls].sort((a, b) => b.y - a.y); return new Set([...o.slice(0, 2), ...o.slice(-2)]); };
    pags.forEach(ls => new Set([...borda(ls)].map(molde)).forEach(k => conta[k] = (conta[k] || 0) + 1));
    const exato = {}; pags.forEach(ls => borda(ls).forEach(l => exato[l.t] = (exato[l.t] || 0) + 1));
    const minimo = Math.max(3, Math.min(6, doc.numPages * .15));
    const limpas = pags.map(ls => { const b = borda(ls);
      ls = ls.filter(l => !(b.has(l) && (conta[molde(l)] >= minimo && l.t.length < 120 && !((l.s > corpo * 1.13 || TIT.test(l.t)) && exato[l.t] < 3) || /^[-–—\s]*(?:p[áa]g(?:ina|\.)?\s*)?(?:\d{1,4}|[ivxl]{1,6})(?:\s*(?:\/|de)\s*\d+)?[-–—\s]*$/.test(l.t) && (l.y < l.alt * .12 || l.y > l.alt * .88))));
      const pe = []; for (const l of [...ls].sort((a, b) => a.y - b.y)) { if (l.s >= corpo * .88 || l.y > l.alt * .45) break; pe.push(l); }
      if (pe.length && /^[\d*†]/.test(pe[pe.length - 1].t)) ls = ls.filter(l => !pe.includes(l));
      return ls; });
    const L = limpas.flat(), blocos = []; let p = null;
    const fimFrase = t => /[.!?…:;”"»)]$/.test(t);
    for (let i = 0; i < L.length; i++) {
      const l = L[i], a = L[i - 1], h = l.t.length < 130 && (l.s > corpo * 1.13 || TIT.test(l.t) && !/[.,;]$/.test(l.t.replace(/^[IVXLC]+\.$/, "I")) && l.t.length < 70 && (!a || a.pag !== l.pag || Math.abs(a.y - l.y) > corpo * 1.7 || p && p.h));
      let novo = !p || !!p.h !== h;
      if (!novo && h) novo = a.pag !== l.pag || Math.abs(a.s - l.s) > 1 || a.y - l.y > l.s * 2.2 || TIT.test(l.t);
      if (!novo && !h) {
        let dir = 0; for (let k = Math.max(0, i - 12); k < Math.min(L.length, i + 12); k++) if (L[k].pag === a.pag && Math.abs(L[k].x - a.x) < a.s * 4) dir = Math.max(dir, L[k].x2);
        const curta = a.x2 < dir - (dir - a.x) * .1, recuo = l.x > a.x + l.s * .7 && l.x < a.x + l.s * 6, vao = a.pag === l.pag && a.y - l.y > Math.max(l.s * 1.9, p.vao ? p.vao * 1.35 : 0);
        novo = vao || /^[—–•]\s?/.test(l.t) && (curta || fimFrase(a.t)) || fimFrase(a.t) && (curta || recuo) || recuo && a.pag === l.pag && curta;
      }
      if (novo) { p = {x: "", pag: l.pag, y: l.y, s: l.s}; if (h) { p.h = 1; p.n = Math.round(l.s * 2) / 2; } blocos.push(p); }
      else if (a.pag === l.pag && a.y > l.y && !h) p.vao = Math.min(p.vao || 1e9, a.y - l.y);
      const hifen = /\p{L}-$/u.test(p.x) && /^\p{Ll}/u.test(l.t);   // palavra partida no fim da linha
      p.x = hifen ? (/^(?:se|me|te|lhes?|nos|vos|l[oa]s?|n?[oa]s?)\b/.test(l.t) ? p.x + l.t : p.x.slice(0, -1) + l.t) : /^\p{Lu}$/u.test(p.x) && a.s > corpo * 1.8 ? p.x + l.t : (p.x + " " + l.t).trim();
    }
    // letra grande sozinha no começo do capítulo (capitular)
    for (let i = blocos.length - 2; i >= 0; i--) if (/^\p{Lu}$/u.test(blocos[i].x) && blocos[i].s > corpo * 1.8 && !blocos[i + 1].h) { blocos[i + 1].x = blocos[i].x + blocos[i + 1].x; blocos.splice(i, 1); }
    // sumário do próprio PDF, quando existe
    let caps = null;
    try {
      let o = await doc.getOutline() || []; if (o.length < 3) o = o.flatMap(x => [x, ...x.items || []]);
      const ini = [];
      for (const x of o) { const d = typeof x.dest === "string" ? await doc.getDestination(x.dest) : x.dest; if (!d || !d[0]) continue;
        const pg = typeof d[0] === "object" ? await doc.getPageIndex(d[0]) : d[0], y = d[1] && d[1].name === "XYZ" && d[3] != null ? d[3] : 1e9, t = limpa(x.title), k = chave(t);
        let i = blocos.findIndex(b => b.pag === pg && b.x.length < 160 && k && (chave(b.x).includes(k) || chave(b.x).length > 7 && k.includes(chave(b.x)))); if (i < 0) i = blocos.findIndex(b => b.pag > pg || b.pag === pg && b.y <= y + 4);
        if (i >= 0) ini.push({t, i}); }
      ini.sort((a, b) => a.i - b.i); if (new Set(ini.map(s => s.i)).size >= 2) caps = cortar(blocos.map(b => b.h ? {x: b.x, h: 1} : {x: b.x}), ini);
    } catch (e) {}
    caps = caps || capitulos(blocos);
    let capa = null, info = {};
    try { info = (await doc.getMetadata()).info || {}; } catch (e) {}
    try { const g = await doc.getPage(1), v = g.getViewport({scale: 1}), w = g.getViewport({scale: 360 / v.width}), c = document.createElement("canvas"); c.width = w.width; c.height = Math.min(w.height, 700);
      await g.render({canvas: c, canvasContext: c.getContext("2d"), viewport: w}).promise; capa = await new Promise(r => c.toBlob(r, "image/jpeg", .82)); } catch (e) {}
    (doc.loadingTask || doc).destroy();
    const tit = limpa(info.Title || ""); return {titulo: tit.length > 2 && !/^(?:\(?an[oô]nym|untitled|sem t[íi]tulo|microsoft word|documento?\d*$)|\.(?:docx?|pdf|indd|qxd|tex)$/i.test(tit) ? tit : nomeDe(nome), autor: limpa(info.Author || "").replace(/^\(?anonymous\)?$/i, ""), capa, caps};
  }

  /* ---------- Word novo (.docx) ---------- */
  async function lerDocx(buf, nome) {
    const z = await abrirZip(buf), W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", xml = t => new DOMParser().parseFromString(t || "<x/>", "application/xml");
    const at = (e, n) => e ? e.getAttributeNS(W, n) || e.getAttribute("w:" + n) || "" : "", um = (e, n) => e && e.getElementsByTagNameNS(W, n)[0];
    const nivel = {};   // estilo → nível do título (1 = maior); -1 = linha de sumário
    for (const s of xml(await z.texto("word/styles.xml")).getElementsByTagNameNS(W, "style")) {
      const n = at(um(s, "name"), "val").toLowerCase(), o = um(s, "outlineLvl"), m = n.match(/^(?:heading|t[íi]tulo)\s*(\d)$/);
      if (m) nivel[at(s, "styleId")] = +m[1]; else if (/^(?:title|t[íi]tulo)$/.test(n)) nivel[at(s, "styleId")] = .5; else if (/^(?:toc|sum[áa]rio)\s*\d/.test(n)) nivel[at(s, "styleId")] = -1; else if (o && +at(o, "val") < 9) nivel[at(s, "styleId")] = +at(o, "val") + 1;
    }
    const d = xml(await z.texto("word/document.xml")), blocos = [];
    [...d.getElementsByTagNameNS("*", "Fallback")].forEach(e => e.remove());
    for (const p of [...d.getElementsByTagNameNS(W, "p")]) {
      let t = ""; (function anda(e) { for (const c of e.childNodes) { if (c.nodeType !== 1) continue; const n = c.localName; if (n === "p" || n === "del" || n === "instrText" || n === "pPr" || n === "rPr") continue; if (n === "t") t += c.textContent; else if (n === "tab" || n === "br" || n === "cr") t += " "; else if (n === "noBreakHyphen") t += "-"; else anda(c); } })(p);
      t = limpa(t); if (!/[\p{L}\d]/u.test(t)) continue;
      const pr = [...p.children].find(c => c.localName === "pPr"), o = um(pr, "outlineLvl"); let n = nivel[at(um(pr, "pStyle"), "val")] || 0; if (n < 0) continue; if (o && +at(o, "val") < 9) n = +at(o, "val") + 1;
      blocos.push(n && t.length < 200 ? {x: t, h: 1, n: -n} : TIT.test(t) && !/[.,;]$/.test(t) ? {x: t, h: 1, n: -9} : {x: t});
    }
    if (!blocos.length) throw new Error("Não achei texto neste documento.");
    const c = xml(await z.texto("docProps/core.xml")), v = n => limpa((c.getElementsByTagNameNS("*", n)[0] || {textContent: ""}).textContent);
    return {titulo: v("title") || nomeDe(nome), autor: v("creator"), capa: null, caps: capitulos(blocos)};
  }

  /* ---------- LibreOffice (.odt) ---------- */
  async function lerOdt(z, nome) {
    const d = new DOMParser().parseFromString(await z.texto("content.xml"), "application/xml"), blocos = [];
    for (const n of ["tracked-changes", "note", "annotation", "table-of-content"]) [...d.getElementsByTagNameNS("*", n)].forEach(e => e.remove());
    for (const n of ["s", "tab", "line-break"]) [...d.getElementsByTagNameNS("*", n)].forEach(e => e.replaceWith(" "));
    for (const e of d.getElementsByTagName("*")) if (/^text:[ph]$/.test(e.tagName)) { const t = limpa(e.textContent); if (/[\p{L}\d]/u.test(t)) blocos.push(e.localName === "h" && t.length < 200 ? {x: t, h: 1, n: -(+e.getAttribute("text:outline-level") || 1)} : TIT.test(t) && !/[.,;]$/.test(t) ? {x: t, h: 1, n: -9} : {x: t}); }
    if (!blocos.length) throw new Error("Não achei texto neste documento.");
    return {titulo: nomeDe(nome), autor: "", capa: null, caps: capitulos(blocos)};
  }

  /* ---------- Word antigo (.doc, até 2003) ---------- */
  function lerDoc(buf, nome) {
    const d = new DataView(buf), u = new Uint8Array(buf), ruim = () => new Error("Não consegui ler este .doc. Abra no Word ou no Google Docs, salve como .docx e tente de novo."), u32 = o => d.getUint32(o, true), u16 = o => d.getUint16(o, true);
    try {
      const T = 1 << u16(30), t = 1 << u16(32), set = n => (n + 1) * T, fat = [];   // o .doc é um "disco" pequeno com arquivos dentro
      const difat = []; for (let i = 0; i < 109; i++) difat.push(u32(76 + i * 4));
      for (let s = u32(68), k = 0; s < 0xfffffffa && k < 999; k++) { for (let i = 0; i < T / 4 - 1; i++) difat.push(u32(set(s) + i * 4)); s = u32(set(s) + T - 4); }
      for (const s of difat) if (s < 0xfffffffa) for (let i = 0; i < T / 4; i++) fat.push(set(s) + i * 4 + 4 <= buf.byteLength ? u32(set(s) + i * 4) : 0xffffffff);
      const cadeia = (s, f, tam, pega) => { const q = []; for (let k = 0; s < 0xfffffffa && k <= f.length; k++) { q.push(pega(s)); s = f[s]; } const r = new Uint8Array(q.reduce((a, b) => a + b.length, 0)); let o = 0; q.forEach(b => { r.set(b, o); o += b.length; }); return tam == null ? r : r.subarray(0, tam); };
      const grande = (s, tam) => cadeia(s, fat, tam, x => u.subarray(set(x), set(x) + T)), dir = grande(u32(48)), dd = new DataView(dir.buffer), ent = {};
      for (let o = 0; o + 128 <= dir.length; o += 128) { const n = dd.getUint16(o + 64, true); if (n > 2) ent[new TextDecoder("utf-16le").decode(dir.subarray(o, o + n - 2))] = {s: dd.getUint32(o + 116, true), tam: dd.getUint32(o + 120, true)}; }
      const mf = grande(u32(60)), mfat = []; for (let i = 0; i + 4 <= mf.length; i += 4) mfat.push(new DataView(mf.buffer).getUint32(i, true));
      const mini = grande(ent["Root Entry"].s), arq = n => { const e = ent[n]; if (!e) throw 0; return e.tam < u32(56) ? cadeia(e.s, mfat, e.tam, x => mini.subarray(x * t, x * t + t)) : grande(e.s, e.tam); };
      const w = arq("WordDocument"), wd = new DataView(w.buffer, w.byteOffset, w.length), fl = wd.getUint16(10, true);
      if (wd.getUint16(0, true) !== 0xa5ec || wd.getUint16(2, true) < 0xc1) throw 0; if (fl & 0x100) throw new Error("Este documento tem senha.");
      const tb = arq(fl & 0x200 ? "1Table" : "0Table"), td = new DataView(tb.buffer, tb.byteOffset, tb.length); let o = wd.getUint32(0x1a2, true); while (tb[o] === 1) o += 3 + td.getUint16(o + 1, true); if (tb[o] !== 2) throw 0;
      const n = (td.getUint32(o + 1, true) - 4) / 12, cp = o + 5, pc = cp + (n + 1) * 4, fim = wd.getUint32(0x4c, true); let txt = "";
      for (let i = 0; i < n; i++) { const a = td.getUint32(cp + i * 4, true), b = Math.min(fim, td.getUint32(cp + i * 4 + 4, true)); if (a >= b) continue; const fc = td.getUint32(pc + i * 8 + 2, true), um = fc & 0x40000000, p = um ? (fc & 0x3fffffff) / 2 : fc; txt += new TextDecoder(um ? "windows-1252" : "utf-16le").decode(w.subarray(p, p + (b - a) * (um ? 1 : 2))); }
      while (/\x13[^\x13\x15]*\x15/.test(txt)) txt = txt.replace(/\x13[^\x13\x14\x15]*(?:\x14([^\x13\x15]*))?\x15/g, "$1");   // campos do Word (links, número de página)
      const blocos = txt.split(/[\r\x07\x0c]/).map(l => limpa(l.replace(/[\x00-\x08\x0b-\x1f]/g, " "))).filter(l => /[\p{L}\d]/u.test(l)).map(x => TIT.test(x) && !/[.,;]$/.test(x) ? {x, h: 1} : {x});
      if (!blocos.length) throw 0; return {titulo: nomeDe(nome), autor: "", capa: null, caps: capitulos(blocos)};
    } catch (e) { throw e instanceof Error && /senha/.test(e.message) ? e : ruim(); }
  }
  Object.assign(G.Livro._, {lerPdf, lerDocx, lerDoc, lerOdt});
})(window);
