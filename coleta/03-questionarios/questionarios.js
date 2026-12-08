/*
 * ProPOM Coleta — 03 Questionários e aclimatação
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Aplicados no tablet durante a aclimatação: 10 min de questionários + 5 min de vídeo,
 * sem falar. A mesma ordem vale para campo e laboratório (comparabilidade).
 *
 * TEXTO DOS ITENS: os enunciados das versões brasileiras validadas (CFQ e AD8-Brasil)
 * não são reproduzidos aqui. Preencha o campo `texto` de cada item com a versão
 * validada que o projeto usa, respeitando a autorização de uso de cada instrumento.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.questionarios = (function () {
  'use strict';
  function itens(n, prefixo) {
    var a = [];
    for (var i = 1; i <= n; i++) a.push({ id: prefixo + i, texto: 'Item ' + i + ' — inserir enunciado da versão validada' });
    return a;
  }

  var CFQ = {
    id: 'cfq', nome: 'CFQ — Questionário de Falhas Cognitivas',
    itens: itens(25, 'cfq_'),
    opcoes: [['0', 'Nunca'], ['1', 'Raramente'], ['2', 'Ocasionalmente'], ['3', 'Frequentemente'], ['4', 'Muito frequentemente']],
    escore: function (r) {
      var s = 0, faltando = 0;
      this.itens.forEach(function (it) { var v = r[it.id]; if (v === undefined || v === '') faltando++; else s += Number(v); });
      return { total: faltando ? null : s, faltando: faltando };
    }
  };

  var AD8 = {
    id: 'ad8', nome: 'AD8-Brasil',
    itens: itens(8, 'ad8_'),
    opcoes: [['1', 'Sim, mudou'], ['0', 'Não mudou'], ['NS', 'Não sei']],
    escore: function (r) {
      var s = 0, faltando = 0;
      this.itens.forEach(function (it) { var v = r[it.id]; if (!v) faltando++; else if (v === '1') s++; });
      return { total: faltando ? null : s, faltando: faltando, sugestivo: faltando ? null : (s >= 2 ? 1 : 0) };
    }
  };

  var ACLIMATACAO = { total_min: 15, questionarios_min: 10, video_min: 5 };

  return { CFQ: CFQ, AD8: AD8, LISTA: [CFQ, AD8], ACLIMATACAO: ACLIMATACAO };
})();
