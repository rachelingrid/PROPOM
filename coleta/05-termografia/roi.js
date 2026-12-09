/*
 * ProPOM Coleta — 05 Termografia: série de imagens, ROI periorbital medial e métricas
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Entrada: JPG radiométrico da UTi320E -> matriz 320x240 em °C via conversor-core.js
 * (validado em 09/10/2026: 0,00 °C de diferença em 384.000 pixels vs. software UNI-T).
 *
 * Protocolo: 5 imagens de olhos ABERTOS e 5 de olhos FECHADOS.
 *
 * ROI (por olho): quadrado LADO x LADO (9x9 px) no QUADRANTE SUPERIOR MEDIAL do canto interno.
 *   A pesquisadora toca exatamente no canto interno (medial) do olho, na imagem CENTRAL da série.
 *   O canto tocado é o vértice inferior-lateral do quadrado; o quadrado sobe (superior) e vai
 *   em direção ao nariz (medial). Na imagem (câmera de frente, não espelhada), o nariz fica
 *   entre os olhos: para o olho DIREITO do participante (lado esquerdo da imagem) medial é +x;
 *   para o olho ESQUERDO (lado direito da imagem) medial é −x.
 *   A mesma ROI é aplicada às 5 imagens da série (participante imóvel, tripé fixo).
 *
 * Métricas por imagem: máxima, mínima, média, mediana, variância (n−1), desvio padrão (n−1)
 * e amplitude. Medida final de cada série: descarta a 1ª e a 5ª imagem e faz a MÉDIA de cada
 * métrica nas 3 imagens centrais. Também registra o desvio padrão da temperatura média entre
 * essas 3 imagens (estabilidade da série).
 *
 * CONFERIR com o script Octave do ProPOM antes de usar os números na dissertação.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.termografia = (function () {
  'use strict';
  var LARG = 320, ALT = 240;
  var PARAM = { LADO: 9, N_IMAGENS: 5, DESCARTE_INICIO: 1, DESCARTE_FIM: 1 };
  var NOMES = ['max', 'min', 'media', 'mediana', 'variancia', 'dp', 'amplitude'];
  var ROTULOS = { max: 'Máxima', min: 'Mínima', media: 'Média', mediana: 'Mediana', variancia: 'Variância', dp: 'Desvio padrão', amplitude: 'Amplitude' };

  function lerJPG(buf) {
    var r = ConversorUTi320E.converter(buf);
    return { T: Float32Array.from(r.temperaturas), meta: r.meta, largura: LARG, altura: ALT };
  }

  function limitar(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /** olho: 'od' (direito do participante, lado esquerdo da imagem) ou 'oe' */
  function roiSuperiorMedial(xCanto, yCanto, olho) {
    var L = PARAM.LADO;
    var x0 = olho === 'od' ? xCanto : xCanto - (L - 1);
    var y0 = yCanto - (L - 1);
    x0 = limitar(x0, 0, LARG - L); y0 = limitar(y0, 0, ALT - L);
    return { olho: olho, canto_x: xCanto, canto_y: yCanto, x0: x0, y0: y0, lado: L };
  }

  function metricas(T, roi) {
    var v = [];
    for (var y = roi.y0; y < roi.y0 + roi.lado; y++)
      for (var x = roi.x0; x < roi.x0 + roi.lado; x++) v.push(T[y * LARG + x]);
    v.sort(function (a, b) { return a - b; });
    var n = v.length, s = 0, i;
    for (i = 0; i < n; i++) s += v[i];
    var m = s / n, q = 0;
    for (i = 0; i < n; i++) q += (v[i] - m) * (v[i] - m);
    var vari = n > 1 ? q / (n - 1) : 0;
    var med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    return { max: v[n - 1], min: v[0], media: m, mediana: med, variancia: vari, dp: Math.sqrt(vari), amplitude: v[n - 1] - v[0], n: n };
  }

  /** Índices das imagens usadas na medida final (as centrais) */
  function indicesCentrais(n) {
    var a = [];
    for (var i = PARAM.DESCARTE_INICIO; i < n - PARAM.DESCARTE_FIM; i++) a.push(i);
    return a;
  }

  /**
   * @param {Float32Array[]} mats  matrizes da série, em ordem de captura
   * @param {object} roi
   * @returns {{porImagem: object[], final: object, estab_dp_media: number, usadas: number[]}}
   */
  function serie(mats, roi) {
    var por = mats.map(function (T) { return metricas(T, roi); });
    var us = indicesCentrais(mats.length), fin = {};
    NOMES.forEach(function (k) {
      var s = 0; us.forEach(function (i) { s += por[i][k]; }); fin[k] = us.length ? s / us.length : NaN;
    });
    var med = us.map(function (i) { return por[i].media; }), mm = fin.media, q = 0;
    med.forEach(function (v) { q += (v - mm) * (v - mm); });
    return { porImagem: por, final: fin, estab_dp_media: med.length > 1 ? Math.sqrt(q / (med.length - 1)) : 0, usadas: us };
  }

  function diferenca(md, me) {
    var d = {};
    NOMES.forEach(function (k) { d[k] = md[k] - me[k]; });
    return d;
  }

  function cor(t) {
    var p = [[0, 0, 0], [40, 0, 110], [150, 0, 150], [230, 70, 20], [255, 190, 0], [255, 255, 220]];
    var x = limitar(t, 0, 1) * (p.length - 1), i = Math.floor(x), f = x - i, a = p[i], b = p[Math.min(i + 1, p.length - 1)];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function desenhar(canvas, T, rois) {
    canvas.width = LARG; canvas.height = ALT;
    var ctx = canvas.getContext('2d'), d = ctx.createImageData(LARG, ALT);
    var lo = Infinity, hi = -Infinity, i;
    for (i = 0; i < T.length; i++) { if (T[i] < lo) lo = T[i]; if (T[i] > hi) hi = T[i]; }
    var esc = hi > lo ? 1 / (hi - lo) : 1;
    for (i = 0; i < T.length; i++) {
      var c = cor((T[i] - lo) * esc);
      d.data[4 * i] = c[0]; d.data[4 * i + 1] = c[1]; d.data[4 * i + 2] = c[2]; d.data[4 * i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
    (rois || []).forEach(function (r) {
      if (!r) return;
      ctx.strokeStyle = r.olho === 'od' ? '#00e5ff' : '#7CFC00'; ctx.lineWidth = 1;
      ctx.strokeRect(r.x0 - 0.5, r.y0 - 0.5, r.lado + 1, r.lado + 1);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(r.canto_x, r.canto_y, 1, 1);
    });
    return { tmin: lo, tmax: hi };
  }

  return { PARAM: PARAM, NOMES: NOMES, ROTULOS: ROTULOS, lerJPG: lerJPG, roiSuperiorMedial: roiSuperiorMedial,
           metricas: metricas, serie: serie, indicesCentrais: indicesCentrais, diferenca: diferenca, desenhar: desenhar };
})();
