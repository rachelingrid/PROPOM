/*
 * ProPOM Coleta — 01 Validação do setup
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Laboratório: só libera "Pronto para coleta" quando
 *   (a) ambiente dentro da faixa e (b) teste de deriva térmica aprovado.
 * Campo: apenas registra temperatura e umidade (não bloqueia — o ruído é o objeto de estudo).
 *
 * Teste de deriva: N imagens JPG do alvo de referência, uma por minuto (padrão do POP: 5).
 * Para cada imagem, média da região central 21x21 px; ajuste linear temperatura x tempo.
 * Aprovado se |inclinação| x duração da janela <= limite.
 *
 * ATENÇÃO: os limites abaixo são PROVISÓRIOS. Confirmar com os resultados do
 * experimento 01_deriva_termica e com o protocolo do laboratório antes da coleta oficial.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.setup = (function () {
  'use strict';
  var CRITERIOS = {
    temp_alvo: 25.0, temp_tol: 1.0,      // °C   (laboratório)
    ur_max: 60,                          // %UR  (laboratório)
    deriva_max: 0.10,                    // °C na janela de aquisição
    intervalo_min: 1, n_imagens: 5       // POP: 5 imagens, 1 por minuto
  };

  function mediaCentral(T, larg, alt, lado) {
    var cx = Math.floor(larg / 2), cy = Math.floor(alt / 2), h = Math.floor(lado / 2), s = 0, n = 0;
    for (var y = cy - h; y <= cy + h; y++) for (var x = cx - h; x <= cx + h; x++) { s += T[y * larg + x]; n++; }
    return s / n;
  }

  function ajusteLinear(t, y) {
    var n = t.length, mt = 0, my = 0, sxy = 0, sxx = 0, i;
    for (i = 0; i < n; i++) { mt += t[i]; my += y[i]; }
    mt /= n; my /= n;
    for (i = 0; i < n; i++) { sxy += (t[i] - mt) * (y[i] - my); sxx += (t[i] - mt) * (t[i] - mt); }
    var b = sxx > 0 ? sxy / sxx : 0;
    return { inclinacao: b, intercepto: my - b * mt };
  }

  /** @param {ArrayBuffer[]} arquivos  JPGs em ordem de aquisição */
  function testeDeriva(arquivos) {
    var c = CRITERIOS, medias = [], tempos = [];
    arquivos.forEach(function (buf, i) {
      var r = ConversorUTi320E.converter(buf);
      medias.push(mediaCentral(r.temperaturas, 320, 240, 21));
      tempos.push(i * c.intervalo_min);
    });
    if (medias.length < 3) throw new Error('são necessárias pelo menos 3 imagens');
    var aj = ajusteLinear(tempos, medias);
    var janela = (medias.length - 1) * c.intervalo_min;
    var deriva = Math.abs(aj.inclinacao) * janela;
    return {
      medias: medias, inclinacao_C_min: aj.inclinacao,
      deriva_janela_C: deriva, aprovado: deriva <= c.deriva_max
    };
  }

  function checarAmbiente(temp, ur, local) {
    var c = CRITERIOS, msgs = [];
    if (isNaN(temp) || isNaN(ur)) return { ok: false, msgs: ['informe temperatura e umidade'] };
    if (local === 'campo') return { ok: true, msgs: ['campo: ambiente apenas registrado'] };
    if (Math.abs(temp - c.temp_alvo) > c.temp_tol) msgs.push('temperatura fora de ' + c.temp_alvo + ' ± ' + c.temp_tol + ' °C');
    if (ur > c.ur_max) msgs.push('umidade acima de ' + c.ur_max + '%');
    return { ok: msgs.length === 0, msgs: msgs };
  }

  return { CRITERIOS: CRITERIOS, testeDeriva: testeDeriva, checarAmbiente: checarAmbiente, ajusteLinear: ajusteLinear };
})();
