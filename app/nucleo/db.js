/*
 * ProPOM Coleta — armazenamento local (IndexedDB)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Tudo fica SOMENTE no aparelho. Nada é enviado à internet nem ao GitHub.
 * Lojas:
 *   participantes  {codigo, nome, nascimento, telefone, email, criado_em}
 *   sessoes        {id, codigo, local ('campo'|'laboratorio'), inicio, ...blocos}
 *   matrizes       {id, sessao_id, rotulo, largura, altura, dados(Float32Array), meta}
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.db = (function () {
  'use strict';
  var NOME = 'propom_coleta', VERSAO = 1, conexao = null;

  function abrir() {
    if (conexao) return Promise.resolve(conexao);
    return new Promise(function (ok, erro) {
      var r = indexedDB.open(NOME, VERSAO);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('participantes')) d.createObjectStore('participantes', { keyPath: 'codigo' });
        if (!d.objectStoreNames.contains('sessoes')) {
          var s = d.createObjectStore('sessoes', { keyPath: 'id' });
          s.createIndex('codigo', 'codigo');
        }
        if (!d.objectStoreNames.contains('matrizes')) {
          var m = d.createObjectStore('matrizes', { keyPath: 'id' });
          m.createIndex('sessao_id', 'sessao_id');
        }
      };
      r.onsuccess = function () { conexao = r.result; ok(conexao); };
      r.onerror = function () { erro(r.error); };
    });
  }

  function op(loja, modo, fn) {
    return abrir().then(function (d) {
      return new Promise(function (ok, erro) {
        var tx = d.transaction(loja, modo), st = tx.objectStore(loja), res;
        var req = fn(st);
        if (req) req.onsuccess = function () { res = req.result; };
        tx.oncomplete = function () { ok(res); };
        tx.onerror = function () { erro(tx.error); };
      });
    });
  }

  return {
    salvar: function (loja, obj) { return op(loja, 'readwrite', function (s) { return s.put(obj); }); },
    obter: function (loja, chave) { return op(loja, 'readonly', function (s) { return s.get(chave); }); },
    todos: function (loja) { return op(loja, 'readonly', function (s) { return s.getAll(); }); },
    porIndice: function (loja, indice, valor) {
      return op(loja, 'readonly', function (s) { return s.index(indice).getAll(valor); });
    },
    apagarTudo: function () {
      return Promise.all(['participantes', 'sessoes', 'matrizes'].map(function (l) {
        return op(l, 'readwrite', function (s) { return s.clear(); });
      }));
    },
    // Código pseudonimizado: PP-AAMM-XXXX (sem nada que identifique a pessoa)
    novoCodigo: function () {
      var d = new Date(), a = new Uint8Array(2);
      crypto.getRandomValues(a);
      var r = ((a[0] << 8) | a[1]).toString(16).toUpperCase();
      while (r.length < 4) r = '0' + r;
      return 'PP-' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + r;
    },
    novoId: function () {
      return 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }
  };
})();
