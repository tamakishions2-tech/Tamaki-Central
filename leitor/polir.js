/* Som macio (versão 2): tira o metálico e o estridente das falas geradas, no aparelho, sem mexer no Kaggle.
   O som metálico do Chatterbox vem do vocoder (harmônicos "de lata" entre 2 e 5 kHz e chiado em cima). O que ajuda, pela ordem:
   1) corte de graves inúteis; 2) calor no corpo da voz; 3) corte da faixa "de lata" (frequência ajustável);
   4) de-esser (comprime só a faixa do "s" quando ela estoura, em vez de abafar sempre); 5) tira o brilho falso de cima;
   6) saturação bem leve (harmônicos quentes, tipo fita); 7) um pouco de sala (reverb curto disfarça o metálico);
   8) compressor leve para o volume ficar parelho.
   Os ajustes ficam em localStorage "tamaki-som" (aba 🎚 Som do Estúdio de voz) e valem também na linha de produção.
   TamakiPolir(blob) usa os ajustes salvos; TamakiPolir(blob, ajustes) usa os ajustes dados. Devolve um WAV. */
(function () {
  "use strict";
  const PADRAO = {ligado: true, grave: 75, calor: 2, lata: -3, lataHz: 3100, sss: 6, brilho: -6, corte: 11500, quente: 0, sala: 0, comp: 2.5};
  const PRESETS = {
    "Leve": {ligado: true, grave: 70, calor: 1, lata: -2, lataHz: 3200, sss: 3, brilho: -3, corte: 13000, quente: 0, sala: 0, comp: 2},
    "Padrão": {...PADRAO},
    "Anti-metálico forte": {ligado: true, grave: 85, calor: 3, lata: -6, lataHz: 2900, sss: 10, brilho: -9, corte: 9500, quente: 15, sala: 12, comp: 3},
    "Quente (voz de rádio)": {ligado: true, grave: 90, calor: 4, lata: -4, lataHz: 3400, sss: 7, brilho: -7, corte: 10000, quente: 30, sala: 5, comp: 3.5},
    "Desligado": {...PADRAO, ligado: false}
  };
  const CHAVE = "tamaki-som";
  function lerAjustes() { try { return {...PADRAO, ...(JSON.parse(localStorage.getItem(CHAVE) || "{}"))}; } catch (e) { return {...PADRAO}; } }
  function salvarAjustes(a) { try { localStorage.setItem(CHAVE, JSON.stringify({...PADRAO, ...a})); return true; } catch (e) { return false; } }

  function wav(buf) {
    const n = buf.length, ch = buf.numberOfChannels, sr = buf.sampleRate, d = new DataView(new ArrayBuffer(44 + n * 2));
    const s = (o, t) => { for (let i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
    s(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); s(8, "WAVE"); s(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, "data"); d.setUint32(40, n * 2, true);
    const cs = []; for (let c = 0; c < ch; c++) cs.push(buf.getChannelData(c));
    let pico = 1e-6; for (let i = 0; i < n; i++) { let v = 0; for (const x of cs) v += x[i]; pico = Math.max(pico, Math.abs(v / ch)); }
    const g = 0.92 / pico;
    for (let i = 0; i < n; i++) { let v = 0; for (const x of cs) v += x[i]; v = Math.max(-1, Math.min(1, v / ch * g)); d.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
    return new Blob([d], {type: "audio/wav"});
  }
  function salaIR(c, seg) {   // sala pequena: ruído que some rápido (sem eco longo)
    const sr = c.sampleRate, n = Math.round(sr * seg), b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < sr * .004 ? i / (sr * .004) : 1); }
    return b;
  }
  async function polir(blob, ajustes) {
    const a = {...PADRAO, ...(ajustes || lerAjustes())};
    if (!a.ligado) return blob;
    try {
      const AC = window.AudioContext || window.webkitAudioContext, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const tmp = new AC(); const src = await tmp.decodeAudioData(await blob.arrayBuffer()); try { tmp.close(); } catch (e) {}
      const cauda = a.sala > 0 ? Math.round(src.sampleRate * .35) : 0;
      const c = new OAC(1, src.length + cauda, src.sampleRate), b = c.createBufferSource(); b.buffer = src;
      const f = (tipo, freq, ganho, q) => { const x = c.createBiquadFilter(); x.type = tipo; x.frequency.value = freq; if (ganho != null) x.gain.value = ganho; if (q) x.Q.value = q; return x; };
      const liga = lista => { for (let i = 1; i < lista.length; i++) lista[i - 1].connect(lista[i]); return lista[lista.length - 1]; };
      // 1–3: graves, calor e faixa de lata
      let no = liga([b, f("highpass", a.grave, null, .7), f("lowshelf", 220, a.calor), f("peaking", a.lataHz, a.lata, 1.1)]);
      // 4: de-esser = divide em duas faixas e comprime só a de cima
      if (a.sss > 0) {
        const baixo = f("lowpass", 5200, null, .5), alto = f("highpass", 5200, null, .5), ds = c.createDynamicsCompressor(), soma = c.createGain();
        ds.threshold.value = -24 - a.sss * 1.5; ds.ratio.value = 2 + a.sss * .8; ds.knee.value = 4; ds.attack.value = .002; ds.release.value = .08;
        no.connect(baixo); no.connect(alto); alto.connect(ds); baixo.connect(soma); ds.connect(soma); no = soma;
      }
      // 5: brilho falso de cima
      no = liga([no, f("highshelf", 9000, a.brilho), f("lowpass", Math.min(a.corte, src.sampleRate / 2 - 200), null, .7)]);
      // 6: saturação leve (mistura do som "de fita")
      if (a.quente > 0) {
        const ws = c.createWaveShaper(), k = 1 + a.quente / 12, curva = new Float32Array(2048);
        for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1; curva[i] = Math.tanh(k * x) / Math.tanh(k); }
        ws.curve = curva; ws.oversample = "2x";
        const seco = c.createGain(), molhado = c.createGain(), soma = c.createGain(); molhado.gain.value = a.quente / 100; seco.gain.value = 1 - a.quente / 200;
        no.connect(seco); no.connect(ws); ws.connect(molhado); seco.connect(soma); molhado.connect(soma); no = soma;
      }
      // 8: compressor
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = Math.max(1, a.comp); comp.knee.value = 8; comp.attack.value = .008; comp.release.value = .2;
      no.connect(comp); no = comp;
      // 7: sala
      if (a.sala > 0) {
        const conv = c.createConvolver(), molhado = c.createGain(); conv.buffer = salaIR(c, .3); molhado.gain.value = a.sala / 100 * .5;
        no.connect(conv); conv.connect(molhado); molhado.connect(c.destination);
      }
      no.connect(c.destination);
      b.start(); return wav(await c.startRendering());
    } catch (e) { return blob; }   // se o aparelho não conseguir, fica o áudio original
  }
  window.TamakiPolir = polir;
  window.TamakiSom = {PADRAO, PRESETS, ler: lerAjustes, salvar: salvarAjustes, polir};
})();
