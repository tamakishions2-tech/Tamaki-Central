/* Lê o livro (EPUB ou TXT), separa em capítulos e prepara o texto para a voz. Não usa a internet. */
(function (G) {
  "use strict";
  /* ---------- abrir o .epub (é um .zip) ---------- */
  async function abrirZip(buf) {
    const d = new DataView(buf), u = new Uint8Array(buf); let f = -1;
    for (let i = u.length - 22; i >= Math.max(0, u.length - 70000); i--) if (d.getUint32(i, true) === 0x06054b50) { f = i; break; }
    if (f < 0) throw new Error("Este arquivo não é um EPUB válido (pode ter baixado pela metade).");
    const itens = new Map(); let p = d.getUint32(f + 16, true); const n = d.getUint16(f + 10, true);
    for (let k = 0; k < n && d.getUint32(p, true) === 0x02014b50; k++) {
      const nl = d.getUint16(p + 28, true), el = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true);
      itens.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)), {m: d.getUint16(p + 10, true), c: d.getUint32(p + 20, true), o: d.getUint32(p + 42, true)});
      p += 46 + nl + el + cl;
    }
    const ler = async nome => {
      const e = itens.get(nome) || itens.get([...itens.keys()].find(k => k.toLowerCase() === nome.toLowerCase())); if (!e) return null;
      const ini = e.o + 30 + d.getUint16(e.o + 26, true) + d.getUint16(e.o + 28, true), dados = u.subarray(ini, ini + e.c);
      if (e.m === 0) return new Blob([dados]);
      if (e.m !== 8) throw new Error("Compactação do EPUB não reconhecida.");
      return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
    };
    return {ler, nomes: [...itens.keys()].filter(n => !/\/$|^__MACOSX|(?:^|\/)\./.test(n)), texto: async n => { const b = await ler(n); return b ? b.text() : null; }};
  }
  const juntar = (base, rel) => { const s = base.split("/"); s.pop(); for (const x of rel.split("/")) { if (x === "..") s.pop(); else if (x && x !== ".") s.push(x); } return s.join("/"); };
  const soltar = t => { try { return decodeURIComponent(t); } catch (e) { return t; } };
  const xml = t => new DOMParser().parseFromString(t, "application/xml");
  const nomes = (doc, n) => [...doc.getElementsByTagNameNS("*", n)];
  // XHTML lido como HTML: <a id="x"/> precisa virar <a id="x"></a>, senão engole o resto da página
  const html = t => new DOMParser().parseFromString(t.replace(/<\?xml[^>]*\?>/, "").replace(/<(title|a|span|div|p|script|i|b|em|strong|h[1-6]|td|li|section)((?:\s[^<>]*?)?)\/>/gi, "<$1$2></$1>"), "text/html");
  const limpa = t => t.replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
  const BLOCOS = "p,h1,h2,h3,h4,h5,h6,li,blockquote,div,section,article,table,tr,ul,ol,dl,dt,dd,pre,figure,figcaption,header,footer,main,aside,body";

  function blocosDe(doc, arq, blocos, ancoras) {
    doc.querySelectorAll("script,style,nav,svg,math,img,[hidden],[role=doc-pagebreak]").forEach(e => e.remove());
    doc.querySelectorAll("a").forEach(a => { if (/noteref/i.test(a.getAttribute("epub:type") || "") || (/^#|\.x?html?#/.test(a.getAttribute("href") || "") && /^[\[(]?(\d+|\*+)[\])]?$/.test(a.textContent.trim()))) a.textContent = ""; });
    ancoras.set(arq, blocos.length);
    const por = (t, h) => { t = limpa(t); if (/[\p{L}\d]/u.test(t)) blocos.push(h ? {x: t, h: 1} : {x: t}); };
    (function anda(el, titulo) {
      if (el.id || el.getAttribute("name")) ancoras.set(arq + "#" + (el.id || el.getAttribute("name")), blocos.length);
      const h = titulo || /^H[1-6]$/.test(el.tagName);
      if (!el.querySelector(BLOCOS)) {
        el.querySelectorAll("[id],a[name]").forEach(x => ancoras.set(arq + "#" + (x.id || x.getAttribute("name")), blocos.length));
        el.querySelectorAll("br").forEach(b => b.replaceWith(h ? " " : "\n"));
        if (h) return por(el.textContent, h);
        return el.textContent.split(/\n\s*\n/).forEach(t => por(t));
      }
      let solto = "";
      for (const c of el.childNodes) {
        if (c.nodeType === 3) solto += c.data;
        else if (c.nodeType === 1) { if (c.matches(BLOCOS)) { por(solto, h); solto = ""; anda(c, h); } else if (c.querySelector(BLOCOS)) { por(solto, h); solto = ""; anda(c, h); } else { if (c.id) ancoras.set(arq + "#" + c.id, blocos.length); solto += c.tagName === "BR" ? " " : c.textContent; } }
      }
      por(solto, h);
    })(doc.body, false);
  }

  async function lerEpub(z) {
    const cont = await z.texto("META-INF/container.xml");
    if (!cont) throw new Error("Este arquivo não é um EPUB válido.");
    const cif = await z.texto("META-INF/encryption.xml");
    if (cif && nomes(xml(cif), "EncryptedData").some(e => !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test((nomes(e, "EncryptionMethod")[0] || e).getAttribute("Algorithm") || "")))
      throw new Error("Este EPUB tem proteção da loja (DRM) e só abre no app dela. Use um EPUB sem proteção.");
    const opfN = nomes(xml(cont), "rootfile")[0].getAttribute("full-path"), opf = xml(await z.texto(opfN));
    const meta = n => { const e = nomes(opf, n)[0]; return e ? limpa(e.textContent) : ""; };
    const man = new Map(nomes(opf, "item").map(i => [i.getAttribute("id"), {arq: juntar(opfN, soltar(i.getAttribute("href") || "")), tipo: i.getAttribute("media-type") || "", prop: i.getAttribute("properties") || ""}]));
    const blocos = [], ancoras = new Map(), arquivos = [];
    for (const r of nomes(opf, "itemref")) {
      const it = man.get(r.getAttribute("idref")); if (!it || /\bnav\b/.test(it.prop)) continue;
      const t = await z.texto(it.arq); if (t == null) continue;
      arquivos.push(it.arq); blocosDe(html(t), it.arq, blocos, ancoras);
    }
    // sumário: EPUB 3 (nav) ou EPUB 2 (ncx)
    let sum = []; const nav = [...man.values()].find(i => /\bnav\b/.test(i.prop)), spine = nomes(opf, "spine")[0];
    if (nav) { const d = html(await z.texto(nav.arq) || ""), n = [...d.querySelectorAll("nav")].find(x => /toc/.test(x.getAttribute("epub:type") || "")) || d.querySelector("nav");
      if (n) sum = [...n.querySelectorAll("a[href]")].map(a => ({t: limpa(a.textContent), a: juntar(nav.arq, soltar(a.getAttribute("href")))})); }
    const ncx = man.get(spine && spine.getAttribute("toc")) || [...man.values()].find(i => /dtbncx/.test(i.tipo));
    if (sum.length < 2 && ncx) { const d = xml(await z.texto(ncx.arq) || "<x/>");
      sum = nomes(d, "navPoint").map(n => ({t: limpa((nomes(n, "text")[0] || {textContent: ""}).textContent), a: juntar(ncx.arq, soltar((nomes(n, "content")[0] || n).getAttribute("src") || ""))})); }
    let ini = sum.map(s => ({t: s.t, i: ancoras.has(s.a) ? ancoras.get(s.a) : ancoras.get(s.a.split("#")[0])})).filter(s => s.i != null && s.i < blocos.length).sort((a, b) => a.i - b.i);
    if (new Set(ini.map(s => s.i)).size < 2) {   // sem sumário que preste: um capítulo por arquivo que começa com título; ou por título grande
      ini = arquivos.map(a => ancoras.get(a)).filter(i => blocos[i] && blocos[i].h).map(i => ({t: blocos[i].x, i}));
      if (ini.length < 2) ini = blocos.map((b, i) => ({t: b.x, i, h: b.h})).filter((b, k, l) => b.h && !(k && blocos[b.i - 1].h));
    }
    const caps = cortar(blocos, ini);
    if (!caps.length) throw new Error("Não achei texto neste livro. Ele pode ser feito só de imagens.");
    let capa = null; const mc = nomes(opf, "meta").find(m => m.getAttribute("name") === "cover");
    const ic = [...man.values()].find(i => /cover-image/.test(i.prop)) || (mc && man.get(mc.getAttribute("content"))) || [...man.values()].find(i => /^image\/(jpe?g|png|webp)/.test(i.tipo) && /cover|capa/i.test(i.arq));
    if (ic && /^image\//.test(ic.tipo)) { const b = await z.ler(ic.arq); if (b) capa = new Blob([b], {type: ic.tipo}); }
    return {titulo: meta("title") || "Livro sem título", autor: meta("creator"), capa, caps};
  }
  function cortar(blocos, ini) {
    const m = []; for (const s of ini) { const u = m[m.length - 1]; if (u && u.i === s.i) { if (s.t && !u.t.includes(s.t)) u.t += " · " + s.t; } else m.push({t: s.t, i: s.i}); }
    if (!m.length || m[0].i > 0) m.unshift({t: m.length ? "Abertura" : "Texto", i: 0, auto: 1});
    return m.map((s, k) => ({t: s.t || "Capítulo " + (k + 1), auto: s.auto, paras: blocos.slice(s.i, k + 1 < m.length ? m[k + 1].i : undefined)})).filter(c => c.paras.length)
      .map(c => { const so = t => t.toLowerCase().replace(/[^\p{L}\d]/gu, ""), cabeca = so(c.paras.slice(0, 3).map(p => p.x).join("")).slice(0, 300);
        if (!c.auto && !c.paras[0].h) { if (cabeca.startsWith(so(c.t))) c.paras[0] = c.paras[0].x.length < 90 ? {x: c.paras[0].x, h: 1} : c.paras[0]; else c.paras.unshift({x: c.t, h: 1}); }
        return {t: c.t.slice(0, 160), paras: c.paras}; });
  }

  const TIT = /^(?:(?:cap[íi]tulo|parte|livro)\s+(?:[\divxlc]+|[a-zà-ú]+)\b.{0,80}|(?:pr[óo]logo|ep[íi]logo|pref[áa]cio|introdu[çc][ãa]o)\b.{0,60}|[IVXLC]+\.?(?:\s*[-–—:]\s*.{1,80})?)$/i;
  function lerTxt(buf, nome) {
    let t; try { t = new TextDecoder("utf-8", {fatal: true}).decode(buf); } catch (e) { t = new TextDecoder("windows-1252").decode(buf); }
    t = t.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
    const g = t.match(/\*\*\* ?START OF TH[^\n]*\n([\s\S]*?)\*\*\* ?END OF TH/); if (g) t = g[1];   // tira o aviso em inglês do Gutenberg
    const linhas = t.split("\n"), vazias = linhas.filter(l => !l.trim()).length, partes = vazias > linhas.length * .08 ? t.split(/\n\s*\n/) : linhas;
    const blocos = partes.map(limpa).filter(x => /[\p{L}\d]/u.test(x)).map(x => TIT.test(x) && !/[.!?…,;]$/.test(x.replace(/^[IVXLC]+\.$/, "I")) ? {x, h: 1} : {x});
    if (!blocos.length) throw new Error("O arquivo está vazio.");
    let ini = blocos.map((b, i) => ({t: b.x, i, h: b.h})).filter(b => b.h && !(b.i && blocos[b.i - 1].h));
    if (ini.length < 2) { ini = [{t: "Parte 1", i: 0}]; let n = 0; blocos.forEach((b, i) => { if (n > 15000) { ini.push({t: "Parte " + (ini.length + 1), i}); n = 0; } n += b.x.length; }); }
    return {titulo: nome.replace(/\.txt$/i, "").replace(/[_-]+/g, " ").trim() || "Livro", autor: "", capa: null, caps: cortar(blocos, ini)};
  }
  /* EPUB, Word e LibreOffice são .zip por dentro; e às vezes o livro vem mesmo dentro de um .zip comum */
  async function lerZip(buf, n, diz) {
    const z = await abrirZip(buf), tem = x => z.nomes.includes(x);
    if (tem("word/document.xml")) return G.Livro._.lerDocx(buf, n);
    if (tem("META-INF/container.xml")) return lerEpub(z);
    if (tem("content.xml")) return G.Livro._.lerOdt(z, n);
    const c = z.nomes.find(x => /(?:^|\/)META-INF\/container\.xml$/i.test(x));   // EPUB compactado com uma pasta a mais
    if (c) { const p = c.slice(0, -"META-INF/container.xml".length); return lerEpub({ler: x => z.ler(p + x), texto: x => z.texto(p + x)}); }
    for (const e of [/\.epub$/i, /\.docx$/i, /\.pdf$/i, /\.odt$/i, /\.doc$/i, /\.txt$/i]) { const l = z.nomes.find(x => e.test(x)); if (l) return ler(new File([await z.ler(l)], l.split("/").pop()), diz); }
    if (z.nomes.filter(x => /\.(?:jpe?g|png|webp)$/i.test(x)).length > z.nomes.length / 2) throw new Error(`“${n}” só tem imagens (parece quadrinho ou mangá), sem texto para a voz ler.`);
    if (tem("xl/workbook.xml") || tem("ppt/presentation.xml")) throw new Error(`“${n}” é uma planilha ou apresentação, não um livro.`);
    throw new Error(`Não achei um livro dentro de “${n}”. Lá tem: ${z.nomes.slice(0, 3).join(", ") || "nada"}.`);
  }
  /* livro mandado por outro Leitor (.zip sem compressão, na ordem: dados, capa, áudios). Lê aos pedaços, para caber na memória. */
  async function lerPacote(f) {
    const cab = async o => { const d = new DataView(await f.slice(o, o + 30).arrayBuffer()); if (d.byteLength < 30 || d.getUint32(0, true) !== 0x04034b50) throw new Error("O arquivo do livro veio incompleto. Peça para mandarem de novo."); const a = o + 30 + d.getUint16(26, true) + d.getUint16(28, true); return [a, a + d.getUint32(18, true)]; };
    let [a, b] = await cab(0); const j = JSON.parse(await f.slice(a, b).text()); let capa = null; const sons = [];
    if (j.capa) { [a, b] = await cab(b); capa = new Blob([await f.slice(a, b).arrayBuffer()], {type: j.capa[0]}); }
    for (const [c, i, dur] of j.sons) { [a, b] = await cab(b); if (b > f.size) throw new Error("O arquivo do livro veio incompleto. Peça para mandarem de novo."); sons.push([c, i, dur, f.slice(a, b)]); }
    return {titulo: j.titulo, autor: j.autor, capa, caps: j.caps, pacote: {voz: j.voz, nomeVoz: j.nomeVoz, sons}};
  }
  async function ler(arquivo, diz = () => {}) {
    if (/^PK\x03\x04[\s\S]{26}leitor-livro\.json/.test(new TextDecoder("latin1").decode(await arquivo.slice(0, 60).arrayBuffer()))) return lerPacote(arquivo);
    const buf = await arquivo.arrayBuffer(), u = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)), n = arquivo.name || "livro";
    if (u[0] === 0x50 && u[1] === 0x4b) return lerZip(buf, n, diz);
    if (u[0] === 0xd0 && u[1] === 0xcf) return G.Livro._.lerDoc(buf, n);
    if (u[0] === 0x7b && u[1] === 0x5c) throw new Error("Este documento é RTF. Abra no Word ou no Google Docs, salve como .docx e tente de novo.");
    if (u[0] === 0x25 && u[1] === 0x50) return G.Livro._.lerPdf(buf, n, diz);
    if (/\.(mobi|azw3?|kfx)$/i.test(n)) throw new Error("Livro do Kindle não entra aqui. Procure o mesmo livro em EPUB.");
    return lerTxt(buf, n);
  }

  /* ---------- do texto escrito para o texto falado ---------- */
  const U = "zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove".split(" "),
    D = ",,vinte,trinta,quarenta,cinquenta,sessenta,setenta,oitenta,noventa".split(","), C = ",cento,duzentos,trezentos,quatrocentos,quinhentos,seiscentos,setecentos,oitocentos,novecentos".split(","),
    ORD = ",primeiro,segundo,terceiro,quarto,quinto,sexto,sétimo,oitavo,nono,décimo".split(",");
  function extenso(n) {
    if (n < 20) return U[n];
    if (n < 100) return D[n / 10 | 0] + (n % 10 ? " e " + U[n % 10] : "");
    if (n === 100) return "cem";
    if (n < 1000) return C[n / 100 | 0] + (n % 100 ? " e " + extenso(n % 100) : "");
    const [b, s] = n < 1e6 ? [1000, "mil"] : [1e6, n < 2e6 ? "milhão" : "milhões"], q = Math.floor(n / b), r = n % b;
    return (b === 1000 && q === 1 ? "mil" : extenso(q) + " " + s) + (r ? (r <= 100 || (r < 1000 && r % 100 === 0) ? " e " : " ") + extenso(r) : "");
  }
  const numero = s => { const n = parseInt(s, 10); return s.length > 9 || (s.length > 1 && s[0] === "0") ? [...s].map(x => U[+x]).join(" ") : extenso(n); };
  const romano = r => { const v = {I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000}; r = r.toUpperCase(); let n = 0; for (let i = 0; i < r.length; i++) n += v[r[i]] < (v[r[i + 1]] || 0) ? -v[r[i]] : v[r[i]]; return n; };
  const ROM = "M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})";
  const fem = p => /(?:a|as)$/i.test(p || "") && !/^(?:dias?|mapas?|planetas?|cometas?|\p{L}*[eo]mas?|a|as|da|das|na|nas|para|cada|era)$/iu.test(p);
  function falado(t) {
    if (t.length > 1 && t === t.toUpperCase() && !new RegExp("^" + ROM + "\\.?$").test(t)) t = t[0] + t.slice(1).toLowerCase().replace(/\b(cap[íi]tulo|parte|livro)\s+([ivxlc]+)\b/g, (m, a, r) => a + " " + r.toUpperCase());
    t = t.replace(/(?:https?:\/\/|www\.)\S+/gi, "").replace(/[“”„"«»*_]/g, "").replace(/[‘’]/g, "'").replace(/\[\d+\]/g, "").replace(/\.\.\.+/g, "…");
    t = t.replace(/^\s*[-–—]\s*/, "").replace(/\s*[—–·•]\s*|\s+-\s+/g, ", ").replace(/\s*[(\[{]\s*/g, ", ").replace(/\s*[)\]}]\s*/g, ", ");
    t = t.replace(/\bSr\.\s/g, "senhor ").replace(/\bSra\.\s/g, "senhora ").replace(/\bSrta\.\s/g, "senhorita ").replace(/\bDr\.\s/g, "doutor ").replace(/\bDra\.\s/g, "doutora ").replace(/\bSt[oa]\.\s/g, m => m[2] === "a" ? "Santa " : "Santo ")
      .replace(/\bV\.\s?Ex\.?[ªa]?\.?/g, "vossa excelência").replace(/\bD\.\s+(\p{Lu}[\p{L}]*)/gu, (m, n) => (/a$/i.test(n) ? "dona " : "dom ") + n)
      .replace(/\betc\.(?=\s*[a-zà-ú,;])/g, "etcétera").replace(/\betc\./g, "etcétera.").replace(/\bp[áa]gs?\.\s/g, "página ").replace(/\bn[º°]\.?\s*(?=\d)/gi, "número ");
    t = t.replace(new RegExp("\\b(cap[íi]tulo|parte|livro|tomo|volume|século|séc\\.|ato|cena)\\s+(?=[IVXLCDM])(" + ROM + ")(?![\\p{L}])", "giu"), (m, a, r) => (/^séc\./i.test(a) ? "século" : a) + " " + extenso(romano(r)));
    if (new RegExp("^(?=[IVXLCDM])" + ROM + "(?=\\.?$|\\s*[.,:])").test(t)) t = t.replace(new RegExp("^" + ROM), r => extenso(romano(r)));
    t = t.replace(/\b(\d{1,2})[hH:](\d{2})\b/g, (m, h, x) => numero(String(+h)) .replace(/um$/, "uma").replace(/dois$/, "duas") + (+x ? " e " + extenso(+x) : " horas"))
      .replace(/\b(\d{1,2})\s?([ºªo°])(?=\s|[.,;]|$)/g, (m, n, g) => ORD[+n] ? (g === "ª" ? ORD[+n].replace(/o$/, "a") : ORD[+n]) : m)
      .replace(/\b\d{1,3}(?:\.\d{3})+\b/g, m => m.replace(/\./g, "")).replace(/(\d)\s?%/g, "$1 por cento")
      .replace(/\b(\d+),(\d{1,3})\b/g, (m, a, b) => numero(a) + " vírgula " + numero(b))
      .replace(/\b(\d+)\b(?=(?:\s+(\p{L}+))?)/gu, (m, n, p) => { let x = numero(n); if (fem(p)) x = x.replace(/\bum$/, "uma").replace(/\bdois$/, "duas").replace(/entos\b/g, "entas"); return x; });
    t = t.replace(/\s+/g, " ").replace(/\s+([,.;:!?…])/g, "$1").replace(/^[,;:\s]+/, "").replace(/([.!?…:;,])(?:,\s*)+/g, "$1 ").replace(/,\s*([.!?…;:])/g, "$1").replace(/[,;:\s]+$/, "").trim();
    if (t && !/[.!?…]$/.test(t)) t += ".";
    return t[0] ? t[0].toUpperCase() + t.slice(1) : "";
  }
  /* Pedaços de até ~240 letras (a voz embola em frase comprida e em frase curtinha demais).
     Cada pedaço: {t: texto falado, a: 1º parágrafo, b: último parágrafo, s: silêncio depois} */
  const MAX = 240, MIN = 60;
  function frases(t) {
    const r = [];
    for (let f of t.split(/(?<=[.!?…])\s+/)) {
      while (f.length > MAX) {   // frase longa: corta na vírgula (ou no espaço) mais perto do meio
        const alvo = f.length / Math.ceil(f.length / (MAX * .85)); let c = -1;
        for (const re of [/[;:]\s/g, /,\s/g, /\s/g]) { let m, d = 1e9; while ((m = re.exec(f))) if (m.index < MAX && Math.abs(m.index - alvo) < d) { d = Math.abs(m.index - alvo); c = m.index + 1; } if (c > 0 && d < alvo * .6) break; }
        if (c <= 0) c = MAX;
        r.push(f.slice(0, c).trim()); f = f.slice(c).trim();
      }
      if (f) r.push(f);
    }
    return r;
  }
  function pedacos(cap) {
    const r = []; let x = null; const fecha = s => { if (x) { x.s = s; r.push(x); x = null; } };
    cap.paras.forEach((p, i) => {
      const fs = frases(falado(p.x)); if (!fs.length) return;
      if (p.h && x && !x.h) fecha(.6);
      if (!p.h && x && x.h && x.t.length >= 10) fecha(1);
      for (const f of fs) {
        if (x && x.t.length + f.length + 1 > MAX) fecha(x.b === i ? .3 : .55);
        if (x) { x.t += " " + f; x.b = i; x.h = p.h; } else x = {t: f, a: i, b: i, h: p.h};
      }
      if (x && !p.h && x.t.length >= MIN) fecha(.55);
    });
    fecha(.8);
    return r.map(({t, a, b, s}) => { t = t.replace(/[,;:]$/, ","); return {t, a, b, s: t.endsWith(",") ? .12 : s}; });
  }
  G.Livro = {ler, falado, pedacos, extenso, _: {limpa, abrirZip, cortar, TIT}};
})(window);
