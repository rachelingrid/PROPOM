/*
 * Coleta Márcia — termo/maos.js
 * ROIs automáticas nas mãos (séries de mãos e reatividade vascular). Tudo sobre a matriz térmica.
 *
 * 1. Pele × fundo por limiar de Otsu; as duas maiores regiões são as duas mãos.
 * 2. Orientação: dedos para cima (se estiverem para baixo, a matriz é invertida antes e as
 *    coordenadas voltam no fim).
 * 3. Perfil superior de cada mão: picos = pontas dos dedos; vales = espaços entre os dedos.
 *    Polegar = pico extremo mais baixo. Dedo de referência = o mais alto entre os quatro longos (médio).
 * ROI 1 — PONTA DO DEDO: 3x3 no terço médio entre as bordas do dedo (eixo do dedo), começando
 *         2 px abaixo da transição fundo/dedo (evita pixels mistos da borda).
 * ROI 2 — METACARPOFALANGEANA: 3x3 no eixo do dedo médio, abaixo da linha dos vales vizinhos,
 *         a PARAM.mcp_frac do comprimento visível do dedo (estimativa — calibrar com imagens reais).
 * ROI 3 — RADIAL DO CARPO: linha do carpo = linha mais estreita entre a palma e o antebraço;
 *         3x3 a 2 px acima dessa linha, do lado do polegar (base do polegar).
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.maos = (function () {
  'use strict';
  var S = MARCIA.seg, W = S.W, H = S.H;
  var PARAM = { L: 3, recuo_borda: 2, recuo_carpo: 2, mcp_frac: 0.33, insercao_radial: 0.2, proeminencia_min: 4 };

  function inverter(T) { var R = new Float32Array(T.length); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) R[(H - 1 - y) * W + x] = T[y * W + x]; return R; }
  function dedosParaBaixo(M) {
    var cima = 0, baixo = 0;
    for (var y = 0; y < H; y++) { var n = S.trechos(M, y).length; if (n >= 3) { if (y < H / 2) cima++; else baixo++; } }
    return baixo > cima;
  }

  function analisarMao(T, M, c) {
    var al = [], bw = c.x1 - c.x0 + 1, topo = [], x, y;
    for (x = c.x0; x <= c.x1; x++) { var t = Infinity; for (y = c.y0; y <= c.y1; y++) if (M[y * W + x]) { t = y; break; } topo.push(t); }
    var sm = topo.map(function (v, i) { var a = [topo[Math.max(0, i - 1)], v, topo[Math.min(topo.length - 1, i + 1)]].sort(function (p, q) { return p - q; }); return a[1]; });
    var w = Math.max(2, Math.round(bw / 14)), cand = [];
    for (var i = 0; i < sm.length; i++) {
      if (!isFinite(sm[i])) continue; var ok = true;
      for (var j = Math.max(0, i - w); j <= Math.min(sm.length - 1, i + w); j++) if (sm[j] < sm[i]) { ok = false; break; }
      if (ok) { if (cand.length && i - cand[cand.length - 1].f <= 1 && sm[i] === cand[cand.length - 1].y) cand[cand.length - 1].f = i; else cand.push({ i: i, f: i, y: sm[i] }); }
    }
    cand.forEach(function (p) { p.i = Math.round((p.i + p.f) / 2); });
    // vales pelo perfil BRUTO: a suavização apagaria espaços estreitos entre dedos encostados
    function vale(a, b) { var m = -Infinity, k = a; for (var q = a; q <= b; q++) if (isFinite(topo[q]) && topo[q] > m) { m = topo[q]; k = q; } return { i: k, y: m }; }
    cand.forEach(function (p, k) {
      var vl = k > 0 ? vale(cand[k - 1].i, p.i).y : -Infinity, vr = k < cand.length - 1 ? vale(p.i, cand[k + 1].i).y : -Infinity;
      p.prom = Math.max(vl, vr) - p.y;
    });
    var picos = cand.filter(function (p) { return p.prom >= PARAM.proeminencia_min; });
    if (picos.length > 5) picos = picos.sort(function (a, b) { return b.prom - a.prom; }).slice(0, 5).sort(function (a, b) { return a.i - b.i; });
    if (picos.length < 5) al.push(picos.length + ' dedos detectados (esperados 5)');
    if (!picos.length) return { alertas: al.concat(['mão não reconhecida']), rois: {} };

    var polegar = null;
    if (picos.length >= 5) polegar = picos[0].y > picos[picos.length - 1].y ? 0 : picos.length - 1;
    var longos = picos.filter(function (p, k) { return k !== polegar; });
    var medio = longos.reduce(function (a, b) { return b.y < a.y ? b : a; });
    var km = picos.indexOf(medio);

    // ROI 1 — ponta do dedo médio
    var xm = c.x0 + medio.i, linha = medio.y + PARAM.recuo_borda + 1, run = S.trechos(M, linha, c.x0, c.x1).filter(function (r) { return r.a <= xm && r.b >= xm; })[0];
    var xc = run ? Math.round((run.a + run.b) / 2) : xm, ytip = topo[xc - c.x0];
    if (run && run.b - run.a + 1 < PARAM.L + 2) al.push('dedo estreito na ponta (' + (run.b - run.a + 1) + ' px): ROI ocupa quase toda a largura');
    var ponta = { x0: xc - 1, y0: ytip + PARAM.recuo_borda, w: PARAM.L, h: PARAM.L };

    // ROI 2 — metacarpofalangeana do dedo médio
    var vL = km > 0 ? vale(picos[km - 1].i, medio.i) : null, vR = km < picos.length - 1 ? vale(medio.i, picos[km + 1].i) : null;
    var vs = [vL, vR].filter(Boolean), mcp = null, vy = null;
    if (vs.length) {
      vy = Math.round(vs.reduce(function (a, b) { return a + b.y; }, 0) / vs.length);
      var r2 = S.trechos(M, Math.max(c.y0, vy - 2), c.x0, c.x1).filter(function (r) { return r.a <= xc + 2 && r.b >= xc - 2; })[0];
      var eixo = r2 ? Math.round((r2.a + r2.b) / 2) : xc, ym = vy + Math.round(PARAM.mcp_frac * (vy - ytip));
      mcp = S.quadrado(eixo, ym, PARAM.L);
    } else al.push('espaços entre os dedos não encontrados: ROI metacarpofalangeana não calculada');

    // ROI 3 — radial do carpo (lado do polegar)
    var radial = null, ladoPol = polegar === null ? null : (polegar === 0 ? 'esq' : 'dir');
    var yIni = vy !== null ? vy : Math.round((c.y0 + c.y1) / 2), larg = [];
    for (y = yIni; y <= c.y1; y++) { var n = 0; for (x = c.x0; x <= c.x1; x++) n += M[y * W + x]; larg.push(n); }
    var kmax = 0; for (i = 0; i < Math.round(larg.length * 0.6); i++) if (larg[i] > larg[kmax]) kmax = i;
    var kmin = kmax; for (i = kmax; i < larg.length; i++) if (larg[i] < larg[kmin]) kmin = i;
    var yCarpo = yIni + kmin;
    if (yCarpo >= c.y1 - 1) al.push('linha do carpo no limite da imagem: punho pode estar fora do quadro');
    if (ladoPol) {
      var yr = yCarpo - PARAM.recuo_carpo - 1, rr = S.trechos(M, yr, c.x0, c.x1).sort(function (a, b) { return (b.b - b.a) - (a.b - a.a); })[0];
      if (rr) {
        var ins = Math.max(2, Math.round(PARAM.insercao_radial * (rr.b - rr.a))), cx = ladoPol === 'esq' ? rr.a + ins + 1 : rr.b - ins - 1;
        radial = S.quadrado(cx, yr, PARAM.L);
      }
    } else al.push('polegar não identificado: ROI radial não calculada');

    return { dedos: picos.length, polegar: ladoPol, linha_carpo: yCarpo, alertas: al,
             rois: { ponta: ponta, mcp: mcp, radial: radial } };
  }

  /** Analisa uma imagem com as duas mãos. ladoOcluida: 'esq' ou 'dir' (lado da IMAGEM). */
  function analisar(T0, ladoOcluida) {
    var paraBaixo = false, T = T0;
    var seg = S.componentes(T, 0.01), M0 = S.mascara(seg, seg.comps.map(function (c) { return c.id; }));
    if (dedosParaBaixo(M0)) { paraBaixo = true; T = inverter(T0); seg = S.componentes(T, 0.01); }
    var cs = seg.comps.slice(0, 2).sort(function (a, b) { return a.cx - b.cx; }), res = { invertida: paraBaixo, maos: {}, alertas: [] };
    if (cs.length < 2) res.alertas.push(cs.length + ' mão(s) encontrada(s) na imagem (esperadas 2)');
    cs.forEach(function (c, k) {
      var ladoImg = cs.length === 1 ? (c.cx < W / 2 ? 'esq' : 'dir') : (k === 0 ? 'esq' : 'dir');
      var papel = ladoImg === ladoOcluida ? 'ocluida' : 'livre';
      var M = S.mascara(seg, [c.id]), a = analisarMao(T, M, c), met = {};
      Object.keys(a.rois).forEach(function (r) { var roi = a.rois[r]; met[r] = roi ? S.metricas(T, roi, M) : null; });
      if (paraBaixo) Object.keys(a.rois).forEach(function (r) { var q = a.rois[r]; if (q) a.rois[r] = { x0: q.x0, y0: H - q.y0 - q.h, w: q.w, h: q.h }; });
      res.maos[papel] = { lado_imagem: ladoImg, dedos: a.dedos, polegar: a.polegar, rois: a.rois, met: met, alertas: a.alertas || [] };
    });
    return res;
  }

  var ROIS = [['ponta', 'Ponta do dedo'], ['mcp', 'Metacarpofalangeana'], ['radial', 'Radial do carpo']];
  return { PARAM: PARAM, ROIS: ROIS, analisar: analisar };
})();
