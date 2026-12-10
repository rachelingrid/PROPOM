/*
 * Coleta Márcia — termo/corpo.js
 * ROIs automáticas de corpo, referenciadas por linhas articulares estimadas e limites com o fundo.
 *
 * MMSS e tronco: axila = primeira linha com três trechos de pele (braço | tronco | braço);
 *   cotovelo = linha mais estreita do braço entre 30% e 65% do comprimento axila→fim do braço.
 *   Braço (bíceps em AP, tríceps em PA): terço médio entre axila e cotovelo, 50% central da largura.
 * MMII: períneo = primeira linha com dois trechos (as duas pernas);
 *   joelho = linha mais estreita entre 35% e 65% do comprimento; tornozelo = mais estreita entre
 *   60% e 92% do comprimento joelho→fim. Coxa (quadríceps em AP): terço médio entre períneo e joelho.
 *   Perna (tríceps sural / gastrocnêmio em PA): metade superior entre joelho e tornozelo.
 * Lado do participante: em AP o lado esquerdo da imagem é o DIREITO do participante; em PA, o esquerdo.
 * As proporções são estimativas anatômicas iniciais — calibrar com imagens reais.
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.corpo = (function () {
  'use strict';
  var S = MARCIA.seg, W = S.W, H = S.H;
  var PARAM = { largura_central: 0.5, min_trecho: 3 };

  function mascaraCorpo(T) { var seg = S.componentes(T, 0.01); return S.mascara(seg, seg.comps.map(function (c) { return c.id; })); }
  function largos(M, y) { return S.trechos(M, y).filter(function (r) { return r.b - r.a + 1 >= PARAM.min_trecho; }); }
  function argminLargura(seq, a, b) { var k = -1, m = Infinity; for (var i = Math.max(0, a); i <= Math.min(seq.length - 1, b); i++) if (seq[i] && seq[i].b - seq[i].a < m) { m = seq[i].b - seq[i].a; k = i; } return k; }
  /** Região: para cada linha entre ya e yb, o trecho central (frac) do segmento acompanhado. */
  function regiao(T, M, seq, y0, ya, yb) {
    var v = [], caixa = { x0: W, y0: H, x1: 0, y1: 0 }, Mr = new Uint8Array(W * H);
    for (var y = ya; y <= yb; y++) {
      var r = seq[y - y0]; if (!r) continue;
      var c = (r.a + r.b) / 2, h = (r.b - r.a + 1) * PARAM.largura_central / 2;
      for (var x = Math.ceil(c - h); x <= Math.floor(c + h); x++) { Mr[y * W + x] = 1; if (x < caixa.x0) caixa.x0 = x; if (x > caixa.x1) caixa.x1 = x; }
      if (y < caixa.y0) caixa.y0 = y; if (y > caixa.y1) caixa.y1 = y;
    }
    if (caixa.x1 < caixa.x0) return null;
    var roi = { x0: caixa.x0, y0: caixa.y0, w: caixa.x1 - caixa.x0 + 1, h: caixa.y1 - caixa.y0 + 1 };
    return { roi: roi, mascara: Mr, met: S.metricas(T, roi, Mr) };
  }
  function ladoParticipante(ladoImg, vista) { return vista === 'AP' ? (ladoImg === 'esq' ? 'D' : 'E') : (ladoImg === 'esq' ? 'E' : 'D'); }

  /** MMSS e tronco. vista: 'AP' (bíceps) ou 'PA' (tríceps). */
  function bracos(T, vista) {
    var M = mascaraCorpo(T), al = [], ya = -1, y;
    // axila = início do MAIOR bloco contínuo de linhas com 3+ trechos (evita cabeça + ombros)
    var ini = -1, melhor = 0;
    for (y = 0; y <= H; y++) {
      var tres = y < H && largos(M, y).length >= 3;
      if (tres && ini < 0) ini = y;
      if (!tres && ini >= 0) { if (y - ini > melhor) { melhor = y - ini; ya = ini; } ini = -1; }
    }
    if (melhor < 10) ya = -1;
    if (ya < 0) return { alertas: ['braços não separados do tronco: ROI do braço não calculada'], regioes: {} };
    var out = { alertas: al, regioes: {}, linhas: { axila: ya } };
    ['esq', 'dir'].forEach(function (lado) {
      var seq = [], yfim = ya;
      for (y = ya; y < H; y++) { var t = largos(M, y); if (t.length < 2) break; seq.push(lado === 'esq' ? t[0] : t[t.length - 1]); yfim = y; }
      var L = yfim - ya; if (L < 10) { al.push('braço ' + lado + ' curto demais na imagem'); return; }
      var kc = argminLargura(seq, Math.round(L * 0.3), Math.round(L * 0.65)), yc = ya + kc;
      var r = regiao(T, M, seq, ya, ya + Math.round((yc - ya) / 3), ya + Math.round(2 * (yc - ya) / 3));
      if (r) { r.cotovelo = yc; r.lado = ladoParticipante(lado, vista); out.regioes['braco_' + r.lado] = r; }
    });
    return out;
  }

  /** MMII. vista: 'AP' (quadríceps) ou 'PA' (tríceps sural / gastrocnêmio). */
  function pernas(T, vista) {
    var M = mascaraCorpo(T), al = [], yp = -1, y, ymax = -1;
    for (y = 0; y < H; y++) { var t = largos(M, y); if (t.length) ymax = y; if (yp < 0 && t.length >= 2 && t[0].b - t[0].a >= 5 && t[t.length - 1].b - t[t.length - 1].a >= 5) yp = y; }
    if (yp < 0) return { alertas: ['pernas não separadas na imagem'], regioes: {} };
    // linha média = mediana do ponto entre as duas pernas nas linhas em que estão separadas
    var meios = [];
    for (y = yp; y <= ymax; y++) { var tt = largos(M, y); if (tt.length >= 2) meios.push((tt[0].b + tt[tt.length - 1].a) / 2); }
    meios.sort(function (a, b) { return a - b; }); var xm = Math.round(meios[Math.floor(meios.length / 2)]);
    var out = { alertas: al, regioes: {}, linhas: { perineo: yp, linha_media: xm } };
    ['esq', 'dir'].forEach(function (lado) {
      var seq = [];
      for (y = yp; y <= ymax; y++) {
        var t = largos(M, y), r = t.length ? (lado === 'esq' ? t[0] : t[t.length - 1]) : null;
        // coxas encostadas: um trecho só atravessa a linha média → corta na linha média
        if (r && r.a < xm && r.b > xm) r = lado === 'esq' ? { a: r.a, b: xm - 1 } : { a: xm + 1, b: r.b };
        seq.push(r);
      }
      var L = ymax - yp, kj = argminLargura(seq, Math.round(L * 0.35), Math.round(L * 0.65)), yj = yp + kj;
      var kt = argminLargura(seq, kj + Math.round((L - kj) * 0.6), kj + Math.round((L - kj) * 0.92)), yt = yp + kt;
      var r = vista === 'AP' ? regiao(T, M, seq, yp, yp + Math.round((yj - yp) / 3), yp + Math.round(2 * (yj - yp) / 3))
                             : regiao(T, M, seq, yp, yj + Math.round((yt - yj) * 0.1), yj + Math.round((yt - yj) * 0.5));
      if (r) { r.joelho = yj; r.tornozelo = yt; r.lado = ladoParticipante(lado, vista); out.regioes[(vista === 'AP' ? 'coxa_' : 'perna_') + r.lado] = r; }
    });
    return out;
  }

  return { PARAM: PARAM, bracos: bracos, pernas: pernas };
})();
