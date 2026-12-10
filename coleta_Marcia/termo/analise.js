/*
 * Coleta Márcia — termo/analise.js
 * Ponte entre as séries do formulário e os algoritmos de ROI. Devolve sempre o mesmo formato:
 *   { regioes: { nome: { roi, met } }, alertas: [], linhas: [] }
 * Nome da região: <local>_<lado do participante>, ex.: braco_D, coxa_E, ponta_E, od.
 * Mãos: ladoEsqImg diz de que lado da IMAGEM está a mão ESQUERDA do participante
 * (o braço comprimido na reatividade é o esquerdo).
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.analise = (function () {
  'use strict';
  var NOMES_REGIAO = {
    braco: 'Braço', coxa: 'Coxa', perna: 'Perna', ponta: 'Ponta do dedo', mcp: 'Metacarpofalangeana', radial: 'Radial do carpo', od: 'Olho direito', oe: 'Olho esquerdo'
  };

  function imagem(tipo, T, opc) {
    opc = opc || {};
    var out = { regioes: {}, alertas: [], linhas: [] };
    if (tipo === 'bracos' || tipo === 'pernas') {
      var r = tipo === 'bracos' ? MARCIA.corpo.bracos(T, opc.vista) : MARCIA.corpo.pernas(T, opc.vista);
      out.alertas = r.alertas || [];
      Object.keys(r.regioes || {}).forEach(function (k) { out.regioes[k] = { roi: r.regioes[k].roi, met: r.regioes[k].met }; });
      Object.keys(r.linhas || {}).forEach(function (k) { if (k !== 'linha_media') out.linhas.push({ y: r.linhas[k] }); });
      Object.keys(r.regioes || {}).forEach(function (k) { ['cotovelo', 'joelho', 'tornozelo'].forEach(function (j) { if (r.regioes[k][j] !== undefined) out.linhas.push({ y: r.regioes[k][j] }); }); });
    } else if (tipo === 'maos') {
      var m = MARCIA.maos.analisar(T, opc.ladoEsqImg || 'esq');
      out.alertas = m.alertas.slice();
      [['ocluida', 'E'], ['livre', 'D']].forEach(function (p) {
        var h = m.maos[p[0]]; if (!h) return;
        h.alertas.forEach(function (a) { out.alertas.push('mão ' + p[1] + ': ' + a); });
        Object.keys(h.rois).forEach(function (k) { if (h.rois[k]) out.regioes[k + '_' + p[1]] = { roi: h.rois[k], met: h.met[k] }; });
      });
    } else if (tipo === 'face') {
      var f = MARCIA.face.analisar(T);
      out.alertas = f.alertas || [];
      ['od', 'oe'].forEach(function (o) { if (f.rois && f.rois[o]) out.regioes[o] = { roi: f.rois[o], met: f.met[o] }; });
      if (f.linhas && f.linhas.linha_corneas !== undefined) { out.linhas.push({ y: f.linhas.linha_corneas }); out.linhas.push({ x: f.linhas.linha_media }); }
    }
    return out;
  }

  /** Média de cada métrica de cada região sobre as imagens da série. */
  function mediaSerie(resultados) {
    var acc = {};
    resultados.forEach(function (r) {
      Object.keys(r.regioes).forEach(function (k) {
        var m = r.regioes[k].met; if (!m) return;
        acc[k] = acc[k] || { n: 0 }; acc[k].n++;
        MARCIA.seg.NOMES.forEach(function (q) { acc[k][q] = (acc[k][q] || 0) + m[q]; });
      });
    });
    Object.keys(acc).forEach(function (k) { MARCIA.seg.NOMES.forEach(function (q) { acc[k][q] /= acc[k].n; }); });
    return acc;
  }

  function rotulo(nome) {
    var p = nome.split('_'), base = NOMES_REGIAO[p[0]] || p[0];
    return p[1] ? base + ' ' + (p[1] === 'D' ? 'direito(a)' : 'esquerdo(a)') : base;
  }

  return { imagem: imagem, mediaSerie: mediaSerie, rotulo: rotulo };
})();
