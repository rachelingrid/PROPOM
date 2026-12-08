/*
 * ProPOM Coleta — 05 Termografia: imagem, ROI periorbital medial e métricas
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Entrada: JPG radiométrico da UTi320E -> matriz 320x240 em °C via conversor-core.js
 * (validado em 09/10/2026: 0,00 °C de diferença em 384.000 pixels vs. software UNI-T).
 *
 * Localização da ROI, para cada olho:
 *   1. a pesquisadora toca perto do canto medial na imagem;
 *   2. uma janela de busca JANELA x JANELA (9x9) centrada no toque é varrida
 *      e o pixel mais quente é tomado como centro do canto medial;
 *   3. a ROI é o quadrado LADO x LADO (3x3) centrado nesse pixel.
 * Métricas na ROI: máxima, mínima, média, mediana, variância amostral (n-1, igual ao var
 * do Octave) e amplitude. Também a diferença direito - esquerdo de cada métrica.
 *
 * CONFERIR: JANELA e LADO devem bater com o script Octave do ProPOM. Valide os primeiros
 * participantes reprocessando a mesma matriz (exportada no backup) no Octave.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.termografia = (function () {
  'use strict';
  var LARG = 320, ALT = 240;
  var PARAM = { JANELA: 9, LADO: 3 };

  function lerJPG(buf) {
    var r = ConversorUTi320E.converter(buf);
    return { T: Float32Array.from(r.temperaturas), meta: r.meta, largura: LARG, altura: ALT };
  }

  function limitar(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function localizarROI(T, x0, y0) {
    var h = Math.floor(PARAM.JANELA / 2), best = -Infinity, bx = x0, by = y0;
    for (var y = y0 - h; y <= y0 + h; y++) {
      for (var x = x0 - h; x <= x0 + h; x++) {
        if (x < 0 || y < 0 || x >= LARG || y >= ALT) continue;
        var v = T[y * LARG + x];
        if (v > best) { best = v; bx = x; by = y; }
      }
    }
    var r = Math.floor(PARAM.LADO / 2);
    bx = limitar(bx, r, LARG - 1 - r); by = limitar(by, r, ALT - 1 - r);
    return { cx: bx, cy: by, x0: bx - r, y0: by - r, lado: PARAM.LADO, toque_x: x0, toque_y: y0, janela: PARAM.JANELA };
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
    var med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    return { max: v[n - 1], min: v[0], media: m, mediana: med, variancia: n > 1 ? q / (n - 1) : 0, amplitude: v[n - 1] - v[0], n: n };
  }

  var NOMES = ['max', 'min', 'media', 'mediana', 'variancia', 'amplitude'];

  function diferenca(md, me) {
    var d = {};
    NOMES.forEach(function (k) { d[k] = md[k] - me[k]; });
    return d;
  }

  // Paleta "ferro" simples para exibição (a análise usa só a matriz)
  function cor(t) {
    var p = [[0, 0, 0], [40, 0, 110], [150, 0, 150], [230, 70, 20], [255, 190, 0], [255, 255, 220]];
    var x = limitar(t, 0, 1) * (p.length - 1), i = Math.floor(x), f = x - i, a = p[i], b = p[Math.min(i + 1, p.length - 1)];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function desenhar(canvas, img, rois) {
    canvas.width = LARG; canvas.height = ALT;
    var ctx = canvas.getContext('2d'), d = ctx.createImageData(LARG, ALT), T = img.T;
    var lo = Infinity, hi = -Infinity, i;
    for (i = 0; i < T.length; i++) { if (T[i] < lo) lo = T[i]; if (T[i] > hi) hi = T[i]; }
    var esc = hi > lo ? 1 / (hi - lo) : 1;
    for (i = 0; i < T.length; i++) {
      var c = cor((T[i] - lo) * esc);
      d.data[4 * i] = c[0]; d.data[4 * i + 1] = c[1]; d.data[4 * i + 2] = c[2]; d.data[4 * i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
    ['#00e5ff', '#7CFC00'].forEach(function (cr, k) {
      var r = rois && rois[k];
      if (!r) return;
      ctx.strokeStyle = cr; ctx.lineWidth = 1;
      var h = Math.floor(r.janela / 2);
      ctx.setLineDash([2, 2]); ctx.strokeRect(r.toque_x - h - 0.5, r.toque_y - h - 0.5, r.janela + 1, r.janela + 1);
      ctx.setLineDash([]); ctx.strokeRect(r.x0 - 0.5, r.y0 - 0.5, r.lado + 1, r.lado + 1);
    });
    return { tmin: lo, tmax: hi };
  }

  return { PARAM: PARAM, NOMES: NOMES, lerJPG: lerJPG, localizarROI: localizarROI, metricas: metricas, diferenca: diferenca, desenhar: desenhar };
})();
