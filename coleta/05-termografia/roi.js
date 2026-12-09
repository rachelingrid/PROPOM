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

  /**
   * Lupa: recorte (2*raio+1)² px em torno de (zx, zy), ampliado, na mesma escala de cor da imagem inteira.
   * Desenha o pixel candidato a canto interno (branco) e a prévia da ROI (cor do olho).
   * @returns {{x0:number, y0:number, lado:number}} origem do recorte, para converter toques
   */
  function desenharLupa(canvas, T, zx, zy, raio, cand, olho, esc) {
    var lado = 2 * raio + 1, z = 12;
    var x0 = limitar(zx - raio, 0, LARG - lado), y0 = limitar(zy - raio, 0, ALT - lado);
    canvas.width = lado * z; canvas.height = lado * z;
    var ctx = canvas.getContext('2d'), lo = esc.tmin, k = esc.tmax > lo ? 1 / (esc.tmax - lo) : 1;
    for (var y = 0; y < lado; y++) for (var x = 0; x < lado; x++) {
      var c = cor((T[(y0 + y) * LARG + x0 + x] - lo) * k);
      ctx.fillStyle = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      ctx.fillRect(x * z, y * z, z, z);
    }
    if (cand) {
      var r = roiSuperiorMedial(cand.x, cand.y, olho);
      ctx.strokeStyle = olho === 'od' ? '#00e5ff' : '#7CFC00'; ctx.lineWidth = 3;
      ctx.strokeRect((r.x0 - x0) * z, (r.y0 - y0) * z, r.lado * z, r.lado * z);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.strokeRect((cand.x - x0) * z + 1, (cand.y - y0) * z + 1, z - 2, z - 2);
    }
    return { x0: x0, y0: y0, lado: lado, zoom: z };
  }

  function escalaCor(T) {
    var lo = Infinity, hi = -Infinity;
    for (var i = 0; i < T.length; i++) { if (T[i] < lo) lo = T[i]; if (T[i] > hi) hi = T[i]; }
    return { tmin: lo, tmax: hi };
  }

  /**
   * Figura do relatório: imagem central ampliada com as ROIs marcadas e uma seta de cada ROI
   * até um quadro com as métricas finais (média das imagens centrais) daquele olho.
   * OD à esquerda (lado do olho direito na imagem), OE à direita.
   * @returns {string} PNG em data URL
   */
  function figuraRelatorio(T, roi, res, titulo) {
    var Z = 2, IW = LARG * Z, IH = ALT * Z, PAINEL = 210, M = 14, TOPO = 30, W = IW + 2 * PAINEL + 4 * M, H = IH + TOPO + M;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    var base = document.createElement('canvas'); desenhar(base, T, []);
    var IX = PAINEL + 2 * M, IY = TOPO;
    ctx.imageSmoothingEnabled = false; ctx.drawImage(base, IX, IY, IW, IH);
    ctx.fillStyle = '#111'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(titulo, W / 2, 20);
    var CORES = { od: '#00b8d4', oe: '#3fae1a' }, NOMEO = { od: 'Olho direito', oe: 'Olho esquerdo' };
    var linhas = [['media', 'Média'], ['max', 'Máxima'], ['min', 'Mínima'], ['mediana', 'Mediana'], ['dp', 'Desvio padrão'], ['variancia', 'Variância'], ['amplitude', 'Amplitude']];
    ['od', 'oe'].forEach(function (o) {
      var r = roi && roi[o], m = res && res[o] && res[o].final; if (!r || !m) return;
      var rx = IX + r.x0 * Z, ry = IY + r.y0 * Z, rl = r.lado * Z;
      ctx.strokeStyle = CORES[o]; ctx.lineWidth = 3; ctx.strokeRect(rx - 1.5, ry - 1.5, rl + 3, rl + 3);
      var px = o === 'od' ? M : IX + IW + M, alt = 26 + linhas.length * 19 + 22, py = IY + IH / 2 - alt / 2;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px, py, PAINEL, alt);
      ctx.strokeRect(px, py, PAINEL, alt);
      ctx.fillStyle = CORES[o]; ctx.fillRect(px, py, PAINEL, 24);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(NOMEO[o], px + 8, py + 17);
      ctx.font = '13px system-ui, sans-serif';
      linhas.forEach(function (l, i) {
        var y = py + 42 + i * 19, dd = l[0] === 'variancia' ? 3 : 2, u = l[0] === 'variancia' ? ' °C²' : ' °C';
        ctx.fillStyle = '#333'; ctx.textAlign = 'left'; ctx.fillText(l[1], px + 8, y);
        ctx.fillStyle = '#000'; ctx.textAlign = 'right'; ctx.font = (l[0] === 'media' ? 'bold ' : '') + '13px system-ui, sans-serif';
        ctx.fillText(m[l[0]].toFixed(dd).replace('.', ',') + u, px + PAINEL - 8, y); ctx.font = '13px system-ui, sans-serif';
      });
      ctx.fillStyle = '#555'; ctx.textAlign = 'left'; ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('média das imagens ' + res[o].usadas.map(function (i) { return i + 1; }).join(', ') + ' de ' + res[o].porImagem.length, px + 8, py + alt - 7);
      // seta: da borda do quadro até a ROI
      var ax = o === 'od' ? px + PAINEL : px, ay = py + alt / 2, bx = o === 'od' ? rx - 3 : rx + rl + 3, by = ry + rl / 2;
      ctx.strokeStyle = CORES[o]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      var ang = Math.atan2(by - ay, bx - ax), L = 13;
      ctx.fillStyle = CORES[o]; ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.lineTo(bx - L * Math.cos(ang - 0.4), by - L * Math.sin(ang - 0.4)); ctx.lineTo(bx - L * Math.cos(ang + 0.4), by - L * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill();
    });
    return cv.toDataURL('image/png');
  }

  return { PARAM: PARAM, NOMES: NOMES, figuraRelatorio: figuraRelatorio, desenharLupa: desenharLupa, escalaCor: escalaCor, ROTULOS: ROTULOS, lerJPG: lerJPG, roiSuperiorMedial: roiSuperiorMedial,
           metricas: metricas, serie: serie, indicesCentrais: indicesCentrais, diferenca: diferenca, desenhar: desenhar };
})();
