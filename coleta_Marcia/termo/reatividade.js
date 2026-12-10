/*
 * Coleta Márcia — termo/reatividade.js
 * Reatividade vascular (POP): repouso → manguito no braço esquerdo a 200 mmHg por 2 min
 * (imagens a cada 30 s) → liberação → recuperação (imagens a cada 30 s).
 * As imagens são ordenadas pelo nome do arquivo; o tempo de cada uma sai do protocolo
 * (o JPG da UTi320E não grava a hora). t = 0 no momento em que o manguito infla.
 *
 * Índices por mão (ocluída / livre) e por ROI (ponta, MCP, radial), sobre a temperatura MÉDIA da ROI:
 *   basal, fim_oclusao, delta_oclusao (= fim_oclusao − basal), pico_pos, t_pico_s (desde a liberação),
 *   rebote (= pico_pos − fim_oclusao), ultrapassagem (= pico_pos − basal), final, recuperacao_final
 *   (= final − basal) e auc_pos (área de T − basal após a liberação, °C·min).
 * Resposta autonômica: delta_oclusao da mão LIVRE e diferença ocluída − livre em cada instante.
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.reatividade = (function () {
  'use strict';
  var PADRAO = { intervalo_s: 30, n_repouso: 1, oclusao_s: 120, pressao_mmhg: 200 };
  var INDICES = ['basal', 'fim_oclusao', 'delta_oclusao', 'pico_pos', 't_pico_s', 'rebote', 'ultrapassagem', 'final', 'recuperacao_final', 'auc_pos'];

  /** Tempo (s) e fase de cada imagem i de n. */
  function cronograma(n, cfg) {
    var nOc = Math.round(cfg.oclusao_s / cfg.intervalo_s), out = [];
    for (var i = 0; i < n; i++) {
      var t, fase;
      if (i < cfg.n_repouso) { t = -(cfg.n_repouso - i) * cfg.intervalo_s; fase = 'repouso'; }
      else if (i < cfg.n_repouso + nOc) { t = (i - cfg.n_repouso + 1) * cfg.intervalo_s; fase = 'oclusao'; }
      else { t = cfg.oclusao_s + (i - cfg.n_repouso - nOc + 1) * cfg.intervalo_s; fase = 'recuperacao'; }
      out.push({ t: t, fase: fase });
    }
    return out;
  }

  /** serie: [{t, fase, v}] com v = média da ROI (ou null). */
  function indices(serie, cfg) {
    var rep = serie.filter(function (p) { return p.fase === 'repouso' && p.v != null; }),
        oc = serie.filter(function (p) { return p.fase === 'oclusao' && p.v != null; }),
        pos = serie.filter(function (p) { return p.fase === 'recuperacao' && p.v != null; }), r = {};
    if (!rep.length) return r;
    r.basal = rep.reduce(function (a, p) { return a + p.v; }, 0) / rep.length;
    if (oc.length) { r.fim_oclusao = oc[oc.length - 1].v; r.delta_oclusao = r.fim_oclusao - r.basal; }
    if (pos.length) {
      var pk = pos.reduce(function (a, p) { return p.v > a.v ? p : a; });
      r.pico_pos = pk.v; r.t_pico_s = pk.t - cfg.oclusao_s; r.ultrapassagem = r.pico_pos - r.basal;
      if (r.fim_oclusao !== undefined) r.rebote = r.pico_pos - r.fim_oclusao;
      r.final = pos[pos.length - 1].v; r.recuperacao_final = r.final - r.basal;
      var a = 0, ant = { t: cfg.oclusao_s, v: r.fim_oclusao !== undefined ? r.fim_oclusao : pos[0].v };
      pos.forEach(function (p) { a += ((ant.v - r.basal) + (p.v - r.basal)) / 2 * (p.t - ant.t) / 60; ant = p; });
      r.auc_pos = a;
    }
    return r;
  }

  var CORES = { ponta: '#d1495b', mcp: '#edae49', radial: '#00798c' };

  /** Gráfico de linhas: temperatura média × tempo, uma linha por ROI e mão. @returns canvas */
  function grafico(series, cfg, titulo) {
    var cv = document.createElement('canvas'), Wc = 1000, Hc = 520, m = { e: 70, d: 250, t: 50, b: 60 };
    cv.width = Wc; cv.height = Hc; var g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, Wc, Hc);
    var pts = []; Object.keys(series).forEach(function (k) { series[k].forEach(function (p) { if (p.v != null) pts.push(p); }); });
    if (!pts.length) return cv;
    var t0 = Math.min.apply(null, pts.map(function (p) { return p.t; })), t1 = Math.max.apply(null, pts.map(function (p) { return p.t; }));
    var v0 = Math.min.apply(null, pts.map(function (p) { return p.v; })), v1 = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    var pad = Math.max(0.2, (v1 - v0) * 0.1); v0 -= pad; v1 += pad;
    var X = function (t) { return m.e + (t - t0) / (t1 - t0 || 1) * (Wc - m.e - m.d); }, Y = function (v) { return Hc - m.b - (v - v0) / (v1 - v0) * (Hc - m.t - m.b); };
    g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(X(0), m.t, X(cfg.oclusao_s) - X(0), Hc - m.t - m.b);
    g.fillStyle = '#555'; g.font = '13px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('manguito ' + cfg.pressao_mmhg + ' mmHg', (X(0) + X(cfg.oclusao_s)) / 2, m.t + 16);
    g.strokeStyle = '#ddd'; g.lineWidth = 1; g.fillStyle = '#444'; g.font = '12px system-ui, sans-serif';
    var passoV = (v1 - v0) > 4 ? 1 : 0.5;
    for (var v = Math.ceil(v0 / passoV) * passoV; v <= v1; v += passoV) { g.beginPath(); g.moveTo(m.e, Y(v)); g.lineTo(Wc - m.d, Y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(v.toFixed(1).replace('.', ','), m.e - 8, Y(v) + 4); }
    for (var mi = Math.ceil(t0 / 60); mi <= t1 / 60; mi++) { g.beginPath(); g.moveTo(X(mi * 60), m.t); g.lineTo(X(mi * 60), Hc - m.b); g.stroke(); g.textAlign = 'center'; g.fillText(mi, X(mi * 60), Hc - m.b + 18); }
    g.fillStyle = '#111'; g.font = 'bold 15px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(titulo || 'Reatividade vascular', m.e, 28);
    g.font = '13px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('tempo (min) — 0 = manguito inflado', (m.e + Wc - m.d) / 2, Hc - 16);
    g.save(); g.translate(20, (m.t + Hc - m.b) / 2); g.rotate(-Math.PI / 2); g.fillText('temperatura média da ROI (°C)', 0, 0); g.restore();
    var leg = 0;
    Object.keys(series).forEach(function (k) {
      var roi = k.split('_')[0], mao = k.split('_')[1], s = series[k].filter(function (p) { return p.v != null; });
      if (!s.length) return;
      g.strokeStyle = CORES[roi]; g.fillStyle = CORES[roi]; g.lineWidth = 2.5; g.setLineDash(mao === 'livre' ? [8, 6] : []);
      g.beginPath(); s.forEach(function (p, i) { if (i) g.lineTo(X(p.t), Y(p.v)); else g.moveTo(X(p.t), Y(p.v)); }); g.stroke(); g.setLineDash([]);
      s.forEach(function (p) { g.beginPath(); g.arc(X(p.t), Y(p.v), 3, 0, 7); g.fill(); });
      var ly = m.t + 10 + leg * 26; leg++;
      g.setLineDash(mao === 'livre' ? [8, 6] : []); g.beginPath(); g.moveTo(Wc - m.d + 16, ly); g.lineTo(Wc - m.d + 50, ly); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#222'; g.textAlign = 'left'; g.font = '13px system-ui, sans-serif';
      g.fillText(({ ponta: 'Ponta do dedo', mcp: 'Metacarpofalang.', radial: 'Radial do carpo' })[roi] + (mao === 'livre' ? ' — livre' : ' — ocluída'), Wc - m.d + 56, ly + 4);
    });
    return cv;
  }

  return { PADRAO: PADRAO, INDICES: INDICES, cronograma: cronograma, indices: indices, grafico: grafico };
})();
