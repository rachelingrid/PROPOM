/*
 * Coleta Márcia — termo/desenho.js
 * Desenha a matriz térmica (paleta ferro) com as ROIs e linhas de referência por cima.
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.desenho = (function () {
  'use strict';
  var W = 320, H = 240;
  function cor(t) {
    var p = [[0, 0, 0], [40, 0, 110], [150, 0, 150], [230, 70, 20], [255, 190, 0], [255, 255, 220]];
    t = Math.max(0, Math.min(1, t)); var x = t * (p.length - 1), i = Math.floor(x), f = x - i, a = p[i], b = p[Math.min(i + 1, p.length - 1)];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  /** @param marcas [{roi:{x0,y0,w,h}, cor, rotulo}] ; linhas [{y, cor}] horizontais e {x, cor} verticais */
  function imagem(T, marcas, linhas, escala) {
    var z = escala || 2, cv = document.createElement('canvas'); cv.width = W * z; cv.height = H * z;
    var base = document.createElement('canvas'); base.width = W; base.height = H;
    var bctx = base.getContext('2d'), d = bctx.createImageData(W, H), lo = Infinity, hi = -Infinity, i;
    for (i = 0; i < T.length; i++) { if (T[i] < lo) lo = T[i]; if (T[i] > hi) hi = T[i]; }
    for (i = 0; i < T.length; i++) { var c = cor((T[i] - lo) / (hi - lo || 1)); d.data[4 * i] = c[0]; d.data[4 * i + 1] = c[1]; d.data[4 * i + 2] = c[2]; d.data[4 * i + 3] = 255; }
    bctx.putImageData(d, 0, 0);
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(base, 0, 0, W * z, H * z);
    (linhas || []).forEach(function (l) {
      g.strokeStyle = l.cor || 'rgba(255,255,255,0.6)'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath();
      if (l.y !== undefined) { g.moveTo(0, (l.y + 0.5) * z); g.lineTo(W * z, (l.y + 0.5) * z); } else { g.moveTo((l.x + 0.5) * z, 0); g.lineTo((l.x + 0.5) * z, H * z); }
      g.stroke(); g.setLineDash([]);
    });
    (marcas || []).forEach(function (m) {
      if (!m.roi) return; var r = m.roi;
      g.strokeStyle = m.cor || '#00e5ff'; g.lineWidth = 2; g.strokeRect(r.x0 * z - 1, r.y0 * z - 1, r.w * z + 2, r.h * z + 2);
      if (m.rotulo) { g.font = 'bold ' + (6 * z) + 'px system-ui, sans-serif'; g.fillStyle = m.cor || '#00e5ff'; g.fillText(m.rotulo, (r.x0 + r.w) * z + 3, r.y0 * z + 5 * z); }
    });
    return cv;
  }
  return { imagem: imagem, cor: cor };
})();
