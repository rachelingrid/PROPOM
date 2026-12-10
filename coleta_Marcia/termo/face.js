/*
 * Coleta Márcia — termo/face.js
 * ROI periorbital automática por REFERÊNCIAS TÉRMICAS (não anatômicas):
 *  1. Face = maior região de pele (Otsu). Linha média = coluna do centroide da face.
 *  2. Córneas = mínimos frios (evaporação) de cada lado da linha média, entre 20% e 60% da altura
 *     da face, com forma ARREDONDADA (a sobrancelha também é fria, mas é uma faixa horizontal e é
 *     descartada pela razão largura/altura). Exigem olhos ABERTOS.
 *  3. Sobrancelha = faixa fria logo acima de cada córnea (busca de 4 a 25 px acima).
 *  4. Linha das córneas divide superior × inferior; a linha média divide medial × lateral.
 *  5. Quadrante superior medial de cada olho: da córnea até 85% do caminho para a linha média, da sobrancelha até
 *     PARAM.margem px abaixo da linha das córneas. ROI = janela 3x3 de MAIOR MÉDIA no quadrante.
 * Validação: as córneas precisam estar quase na mesma altura e a distâncias parecidas da linha média.
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.face = (function () {
  'use strict';
  var S = MARCIA.seg, W = S.W, H = S.H;
  var PARAM = { L: 3, margem: 2, erosao: 3, desnivel_max: 8, assimetria_max: 0.25, faixa: 0.4, razao_max: 2.5, alcance_medial: 0.85 };

  function erodir(M, r) {
    var R = new Uint8Array(M.length);
    for (var y = r; y < H - r; y++) for (var x = r; x < W - r; x++) {
      var ok = 1; for (var j = -r; j <= r && ok; j++) for (var i = -r; i <= r; i++) if (!M[(y + j) * W + x + i]) { ok = 0; break; }
      R[y * W + x] = ok;
    }
    return R;
  }
  function suavizar(T) {
    var R = new Float32Array(T.length);
    for (var y = 1; y < H - 1; y++) for (var x = 1; x < W - 1; x++) { var s = 0; for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) s += T[(y + j) * W + x + i]; R[y * W + x] = s / 9; }
    return R;
  }

  function analisar(T) {
    var seg = S.componentes(T, 0.02), al = [];
    if (!seg.comps.length) return { alertas: ['face não encontrada'], rois: {} };
    var c = seg.comps[0], M = S.mascara(seg, [c.id]), Me = erodir(M, PARAM.erosao), Ts = suavizar(T);
    var meio = Math.round(c.cx), h = c.y1 - c.y0, ya = c.y0 + Math.round(0.2 * h), yb = c.y0 + Math.round(0.6 * h), cor = {};
    // Córnea × sobrancelha: as duas são frias. A córnea é uma mancha arredondada; a sobrancelha, uma faixa
    // horizontal. Para cada mínimo local frio mede-se a razão largura/altura da região fria ao redor
    // (pixels até PARAM.faixa °C acima do mínimo) e fica o mínimo mais frio com razão < PARAM.razao_max.
    function regiaoFria(x0, y0, t0) {
      var vis = {}, fila = [[x0, y0]], xa = x0, xb = x0, ya2 = y0, yb2 = y0, n = 0;
      vis[y0 * W + x0] = 1;
      while (fila.length && n < 2000) {
        var q = fila.pop(), x = q[0], y = q[1]; n++;
        if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya2) ya2 = y; if (y > yb2) yb2 = y;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nx = x + d[0], ny = y + d[1], p = ny * W + nx;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && !vis[p] && M[p] && Ts[p] <= t0 + PARAM.faixa) { vis[p] = 1; fila.push([nx, ny]); }
        });
      }
      return { razao: (xb - xa + 1) / (yb2 - ya2 + 1), w: xb - xa + 1, h: yb2 - ya2 + 1, xa: xa, xb: xb, ya: ya2, yb: yb2 };
    }
    ['esq', 'dir'].forEach(function (lado) {
      var xa = lado === 'esq' ? c.x0 : meio + 3, xb = lado === 'esq' ? meio - 3 : c.x1, cands = [];
      for (var y = ya + 2; y <= yb - 2; y++) for (var x = xa + 2; x <= xb - 2; x++) {
        var p = y * W + x; if (!Me[p]) continue; var v = Ts[p], min = true;
        for (var j = -2; j <= 2 && min; j++) for (var i = -2; i <= 2; i++) if ((i || j) && Ts[p + j * W + i] < v) { min = false; break; }
        if (min) cands.push({ x: x, y: y, t: v });
      }
      cands.sort(function (a, b) { return a.t - b.t; });
      var vistos = [], testados = 0;   // uma faixa fria plana gera muitos mínimos iguais: avalia cada região uma vez
      for (var k = 0; k < cands.length && testados < 15; k++) {
        var cd = cands[k];
        if (vistos.some(function (b) { return cd.x >= b.xa && cd.x <= b.xb && cd.y >= b.ya && cd.y <= b.yb; })) continue;
        var r = regiaoFria(cd.x, cd.y, cd.t); testados++; vistos.push(r);
        if (r.razao < PARAM.razao_max) { cor[lado] = cd; cor[lado].forma = r; break; }
      }
    });
    if (!cor.esq || !cor.dir) return { alertas: ['córneas não encontradas'], rois: {}, linhas: {} };
    var dE = meio - cor.esq.x, dD = cor.dir.x - meio;
    if (Math.abs(cor.esq.y - cor.dir.y) > PARAM.desnivel_max) al.push('córneas em alturas diferentes (' + Math.abs(cor.esq.y - cor.dir.y) + ' px): cabeça inclinada ou olho fechado?');
    if (Math.abs(dE - dD) / Math.max(dE, dD) > PARAM.assimetria_max) al.push('córneas assimétricas em relação à linha média: rosto girado ou olho fechado?');
    var linha = Math.round((cor.esq.y + cor.dir.y) / 2), out = { alertas: al, rois: {}, met: {}, linhas: { cornea_e: cor.esq, cornea_d: cor.dir, linha_corneas: linha, linha_media: meio } };
    ['esq', 'dir'].forEach(function (lado) {
      var k = cor[lado], sob = -1, frio = Infinity;
      for (var y = k.y - 25; y <= k.y - 4; y++) { if (y < 0) continue; var p = y * W + k.x; if (M[p] && Ts[p] < frio) { frio = Ts[p]; sob = y; } }
      var topo = sob >= 0 ? sob + 1 : k.y - Math.abs(meio - k.x);
      var lim = Math.round(k.x + (meio - k.x) * PARAM.alcance_medial);   // não avança sobre o dorso do nariz
      var xa = lado === 'esq' ? k.x + 1 : lim, xb = lado === 'esq' ? lim : k.x - 1;
      var busca = { x0: xa, y0: topo, w: xb - xa + 1, h: linha + PARAM.margem - topo + 1 };
      var roi = busca.w >= PARAM.L && busca.h >= PARAM.L ? S.janelaMaisQuente(T, Me, busca, PARAM.L) : null;
      // lado do participante (face de frente para a câmera): lado esquerdo da imagem = olho DIREITO
      var olho = lado === 'esq' ? 'od' : 'oe';
      out.linhas['sobrancelha_' + olho] = sob; out.rois[olho] = roi; out.linhas['quadrante_' + olho] = busca;
      out.met[olho] = roi ? S.metricas(T, roi) : null;
      if (!roi) al.push('quadrante superior medial do ' + olho.toUpperCase() + ' pequeno demais');
    });
    return out;
  }
  return { PARAM: PARAM, analisar: analisar };
})();
