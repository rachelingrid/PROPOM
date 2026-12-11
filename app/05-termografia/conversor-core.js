/*
 * CONVERSOR JPG-CSV UTi320E — núcleo de conversão
 * Copyright (c) 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 * Uso permitido apenas nos termos do arquivo LICENSE.md.
 *
 * Lê o arquivo JPG radiométrico da câmera UNI-T UTi320E e devolve a matriz
 * de temperaturas no mesmo formato CSV do software do fabricante.
 *
 * Estrutura do arquivo (engenharia reversa, out/2026):
 *   [JPEG principal 640x480]
 *   [uint32 BE = N][JPEG secundário, N bytes]
 *   [uint32 BE = N (cópia)]
 *   [76.800 pares: float32 BE temperatura (°C) + uint32 BE valor bruto]
 *   [rodapé de 4.062 bytes com parâmetros e textos]
 */
(function (raiz) {
  'use strict';

  var VERSAO = '1.0.0';
  var LARG = 320, ALT = 240, NPIX = LARG * ALT;
  var TAM_DADOS = NPIX * 8, TAM_RODAPE = 4062;

  function u32(b, p) {
    return ((b[p] << 24) >>> 0) + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3];
  }

  // Índice (base 0) do byte D9 que fecha o JPEG principal.
  function fimDoJpeg(b) {
    if (b[0] !== 0xFF || b[1] !== 0xD8) throw new Error('o arquivo não é um JPEG');
    var i = 2;
    while (i + 3 < b.length) {
      if (b[i] !== 0xFF) throw new Error('marcador JPEG inválido');
      var m = b[i + 1];
      var L = (b[i + 2] << 8) + b[i + 3];
      if (m === 0xDA) {                       // SOS: dados comprimidos até o EOI
        for (var j = i + 2 + L; j + 1 < b.length; j++) {
          if (b[j] === 0xFF && b[j + 1] === 0xD9) return j + 1;
        }
        throw new Error('fim do JPEG não encontrado');
      }
      i += 2 + L;
    }
    throw new Error('JPEG incompleto');
  }

  function textosDoRodape(b, ini) {
    var out = [], atual = '';
    for (var i = ini; i < b.length; i++) {
      var c = b[i];
      if (c >= 32 && c <= 126) { atual += String.fromCharCode(c); }
      else { if (atual.length >= 2) out.push(atual); atual = ''; }
    }
    if (atual.length >= 2) out.push(atual);
    return out;
  }

  function campo(txt, re) {
    for (var i = 0; i < txt.length; i++) if (re.test(txt[i])) return txt[i];
    return '';
  }

  function umidade(txt) {
    // firmware novo: '48%RH'; antigo: só '48', logo antes do campo '26.0_0_0'
    var v = campo(txt, /%RH$/);
    if (v) return v;
    for (var i = 1; i < txt.length; i++) {
      if (/_/.test(txt[i]) && /^\d{1,3}$/.test(txt[i - 1])) return txt[i - 1];
    }
    return '';
  }

  // Arredonda para centésimos, metade para longe do zero (igual ao software nativo)
  // e formata sem passar por toFixed (evita armadilhas de ponto flutuante).
  function fmt2(t) {
    var r = Math.round(Math.abs(t) * 100);
    var s = Math.floor(r / 100) + '.' + (r % 100 < 10 ? '0' : '') + (r % 100);
    return (t < 0 && r !== 0) ? '-' + s : s;
  }

  /**
   * Converte um arquivo UTi320E.
   * @param {ArrayBuffer|Uint8Array} dados  conteúdo do .jpg
   * @returns {{temperaturas: Float64Array, csv: string, meta: object}}
   */
  function converter(dados) {
    var b = dados instanceof Uint8Array ? dados : new Uint8Array(dados);
    var n = b.length;

    // Localiza o bloco de dados de duas formas independentes e confere.
    var iniRodape = n - TAM_RODAPE;
    var iniDados = iniRodape - TAM_DADOS;               // ancorado no fim
    var eoi = fimDoJpeg(b);                             // ancorado no início
    var N1 = u32(b, eoi + 1);
    var iniEstrut = eoi + 1 + 4 + N1 + 4;
    if (iniDados < 0 || iniEstrut !== iniDados) {
      throw new Error('estrutura diferente da esperada (não é um JPG radiométrico da UTi320E?)');
    }

    var txt = textosDoRodape(b, iniRodape);
    var res = campo(txt, /^\d+x\d+$/);
    if (res && res !== LARG + 'x' + ALT) throw new Error('resolução gravada (' + res + ') diferente de 320x240');

    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var T = new Float64Array(NPIX);
    var linhas = new Array(ALT);
    var tmin = Infinity, tmax = -Infinity;
    for (var y = 0; y < ALT; y++) {
      var partes = new Array(LARG);
      for (var x = 0; x < LARG; x++) {
        var k = y * LARG + x;
        var t = dv.getFloat32(iniDados + 8 * k, false);
        T[k] = t;
        var s = fmt2(t);
        partes[x] = s;
        var tr = parseFloat(s);
        if (tr < tmin) tmin = tr;
        if (tr > tmax) tmax = tr;
      }
      linhas[y] = partes.join(',') + ',\n';
    }

    return {
      temperaturas: T,
      csv: linhas.join(''),
      meta: {
        modelo: campo(txt, /^UTi/),
        firmware: campo(txt, /^\d+\.\d+\.\d+$/),
        emissividade: campo(txt, /^[01]\.\d\d$/),
        distancia: campo(txt, /m$|^:/),
        umidade: umidade(txt),
        campo_temp_ref: campo(txt, /_/),
        resolucao: res,
        tmin: fmt2(tmin),
        tmax: fmt2(tmax)
      }
    };
  }

  var CAB_META = 'arquivo;modelo;firmware;emissividade;distancia;umidade;campo_temp_ref;resolucao;Tmin;Tmax;status\n';

  function linhaMeta(nome, m, erro) {
    if (erro) return nome + ';;;;;;;;;;ERRO: ' + erro + '\n';
    return [nome, m.modelo, m.firmware, m.emissividade, m.distancia, m.umidade,
            m.campo_temp_ref, m.resolucao, m.tmin, m.tmax, 'ok'].join(';') + '\n';
  }

  function carimbo(d) {
    d = d || new Date();
    function p(v) { return (v < 10 ? '0' : '') + v; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' +
           p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  // ---------- ZIP sem compressão (store), sem bibliotecas externas ----------
  var TAB_CRC = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = TAB_CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(s) { return new TextEncoder().encode(s); }

  /** @param {{nome:string, dados:Uint8Array}[]} arquivos  @returns {Uint8Array} */
  function criarZip(arquivos, data) {
    data = data || new Date();
    var hora = (data.getHours() << 11) | (data.getMinutes() << 5) | (data.getSeconds() >> 1);
    var dia = ((data.getFullYear() - 1980) << 9) | ((data.getMonth() + 1) << 5) | data.getDate();
    var locais = [], centrais = [], desloc = 0;

    arquivos.forEach(function (a) {
      var nome = utf8(a.nome), crc = crc32(a.dados), tam = a.dados.length;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true); h.setUint16(10, hora, true); h.setUint16(12, dia, true);
      h.setUint32(14, crc, true); h.setUint32(18, tam, true); h.setUint32(22, tam, true);
      h.setUint16(26, nome.length, true); h.setUint16(28, 0, true);
      locais.push(new Uint8Array(h.buffer), nome, a.dados);

      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, hora, true);
      c.setUint16(14, dia, true); c.setUint32(16, crc, true); c.setUint32(20, tam, true);
      c.setUint32(24, tam, true); c.setUint16(28, nome.length, true);
      c.setUint32(42, desloc, true);
      centrais.push(new Uint8Array(c.buffer), nome);
      desloc += 30 + nome.length + tam;
    });

    var tamCentral = centrais.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, arquivos.length, true); e.setUint16(10, arquivos.length, true);
    e.setUint32(12, tamCentral, true); e.setUint32(16, desloc, true);

    var partes = locais.concat(centrais, [new Uint8Array(e.buffer)]);
    var total = partes.reduce(function (s, p) { return s + p.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    partes.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  var api = {
    VERSAO: VERSAO, converter: converter, CAB_META: CAB_META, linhaMeta: linhaMeta,
    carimbo: carimbo, criarZip: criarZip, utf8: utf8
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.ConversorUTi320E = api;
})(typeof self !== 'undefined' ? self : this);
