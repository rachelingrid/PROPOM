/*
 * Coleta Márcia — termo/segmentacao.js
 * Ferramentas comuns sobre a matriz térmica 320x240 (°C): separação pele × fundo,
 * componentes conectados, perfis de borda, métricas de ROI e busca de janela mais quente.
 * Todas as ROIs do app são AUTOMÁTICAS e calculadas sobre a matriz de temperaturas
 * (nunca sobre a imagem colorida).
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.seg = (function () {
  'use strict';
  var W = 320, H = 240;

  /** Limiar de Otsu sobre as temperaturas: separa fundo (frio) de pele (quente). */
  function otsu(T) {
    var lo = Infinity, hi = -Infinity, i, N = 256;
    for (i = 0; i < T.length; i++) { if (T[i] < lo) lo = T[i]; if (T[i] > hi) hi = T[i]; }
    if (!(hi > lo)) return lo;
    var hist = new Float64Array(N), k = (N - 1) / (hi - lo);
    for (i = 0; i < T.length; i++) hist[Math.round((T[i] - lo) * k)]++;
    var tot = T.length, soma = 0; for (i = 0; i < N; i++) soma += i * hist[i];
    var sB = 0, wB = 0, melhor = 0, limiar = 0;
    for (i = 0; i < N; i++) {
      wB += hist[i]; if (!wB) continue;
      var wF = tot - wB; if (!wF) break;
      sB += i * hist[i];
      var mB = sB / wB, mF = (soma - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > melhor) { melhor = v; limiar = i; }
    }
    return lo + (limiar + 0.5) / k;
  }

  /** Máscara binária da pele (1) e a lista de componentes conectados (4-vizinhança), maiores primeiro. */
  function componentes(T, minFracao) {
    var lim = otsu(T), M = new Uint8Array(W * H), rot = new Int32Array(W * H), comps = [], i;
    for (i = 0; i < M.length; i++) M[i] = T[i] > lim ? 1 : 0;
    var fila = new Int32Array(W * H), n = 0;
    for (i = 0; i < M.length; i++) {
      if (!M[i] || rot[i]) continue;
      n++; var ini = 0, fim = 0, area = 0, sx = 0, sy = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
      fila[fim++] = i; rot[i] = n;
      while (ini < fim) {
        var p = fila[ini++], x = p % W, y = (p - x) / W; area++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        var viz = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
        for (var v = 0; v < 4; v++) { var q = viz[v]; if (q >= 0 && M[q] && !rot[q]) { rot[q] = n; fila[fim++] = q; } }
      }
      comps.push({ id: n, area: area, cx: sx / area, cy: sy / area, x0: x0, x1: x1, y0: y0, y1: y1 });
    }
    var min = (minFracao || 0.005) * W * H;
    comps = comps.filter(function (c) { return c.area >= min; }).sort(function (a, b) { return b.area - a.area; });
    return { limiar: lim, rot: rot, comps: comps };
  }

  /** Máscara de um componente (ou da união de vários ids). */
  function mascara(seg, ids) {
    var M = new Uint8Array(W * H), set = {};
    ids.forEach(function (d) { set[d] = 1; });
    for (var i = 0; i < M.length; i++) if (set[seg.rot[i]]) M[i] = 1;
    return M;
  }

  /** Trechos contínuos de pele numa linha: [{a, b}] (a e b inclusivos). */
  function trechos(M, y, xa, xb) {
    var r = [], dentro = false, a = 0;
    xa = xa === undefined ? 0 : xa; xb = xb === undefined ? W - 1 : xb;
    for (var x = xa; x <= xb; x++) {
      var v = M[y * W + x];
      if (v && !dentro) { dentro = true; a = x; }
      if (!v && dentro) { dentro = false; r.push({ a: a, b: x - 1 }); }
    }
    if (dentro) r.push({ a: a, b: xb });
    return r;
  }

  /** Métricas de uma ROI retangular {x0, y0, w, h} (variância e DP amostrais, n−1). */
  function metricas(T, roi, M) {
    var v = [];
    for (var y = roi.y0; y < roi.y0 + roi.h; y++) for (var x = roi.x0; x < roi.x0 + roi.w; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      if (M && !M[y * W + x]) continue;
      v.push(T[y * W + x]);
    }
    if (!v.length) return null;
    v.sort(function (a, b) { return a - b; });
    var n = v.length, s = 0, i; for (i = 0; i < n; i++) s += v[i];
    var m = s / n, q = 0; for (i = 0; i < n; i++) q += (v[i] - m) * (v[i] - m);
    var va = n > 1 ? q / (n - 1) : 0;
    return { max: v[n - 1], min: v[0], media: m, mediana: n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2,
             dp: Math.sqrt(va), variancia: va, amplitude: v[n - 1] - v[0], n: n };
  }

  /** Janela LxL de maior média dentro de um retângulo de busca (só pixels de pele). */
  function janelaMaisQuente(T, M, busca, L) {
    var best = -Infinity, bx = -1, by = -1;
    for (var y = busca.y0; y <= busca.y0 + busca.h - L; y++) for (var x = busca.x0; x <= busca.x0 + busca.w - L; x++) {
      var s = 0, ok = true;
      for (var j = 0; j < L && ok; j++) for (var i = 0; i < L; i++) {
        var p = (y + j) * W + x + i; if (x + i < 0 || y + j < 0 || x + i >= W || y + j >= H || (M && !M[p])) { ok = false; break; } s += T[p];
      }
      if (ok && s > best) { best = s; bx = x; by = y; }
    }
    return bx < 0 ? null : { x0: bx, y0: by, w: L, h: L };
  }

  function quadrado(cx, cy, L) { var r = Math.floor(L / 2); return { x0: cx - r, y0: cy - r, w: L, h: L }; }

  var NOMES = ['max', 'min', 'media', 'mediana', 'dp', 'variancia', 'amplitude'];
  return { W: W, H: H, otsu: otsu, componentes: componentes, mascara: mascara, trechos: trechos,
           metricas: metricas, janelaMaisQuente: janelaMaisQuente, quadrado: quadrado, NOMES: NOMES };
})();
