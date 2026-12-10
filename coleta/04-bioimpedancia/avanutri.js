/*
 * ProPOM Coleta — 04 Bioimpedância (leitura do "Relatório de Avaliações" da Avanutri, offline)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Usa pdf.js (vendor/, licença Apache-2.0) para extrair o texto no próprio aparelho.
 * Layout calibrado com um relatório real (dez/2026), 3 páginas:
 *   pág. 1  cabeçalho (estatura), dados adicionais (TMB, índice apendicular, idade metabólica,
 *           nível de gordura visceral) e tabela de impedâncias Z (Ω) por segmento
 *           (BD braço dir., BE braço esq., TR tronco, PD perna dir., PE perna esq.) em 5/50/250 kHz;
 *   pág. 2  "Histórico da composição corporal": 17 rótulos seguidos de 17 valores, na ordem de HIST;
 *   pág. 3  continuação: 5 rótulos de gordura segmentar seguidos de 5 valores, na ordem de HIST2.
 * O pdf.js separa letras acentuadas ("Á gua"), por isso as buscas toleram espaços.
 * Se a contagem de valores não bater, nada é preenchido por posição (evita trocar campos)
 * e a tela pede digitação. Coletada UMA vez, no bloco ProPOM; o bloco da Márcia referencia.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.bioimpedancia = (function () {
  'use strict';
  var HIST = [
    ['bia_peso_kg', 'Peso (kg)'], ['bia_gordura_pct', 'Gordura corporal (%)'], ['bia_massa_gordura_kg', 'Massa de gordura (kg)'],
    ['bia_mlg_kg', 'Massa livre de gordura (kg)'], ['bia_mme_kg', 'Massa muscular esquelética (kg)'], ['bia_agua_total_l', 'Água corporal total (L)'],
    ['bia_agua_intra_l', 'Água intracelular (L)'], ['bia_agua_extra_l', 'Água extracelular (L)'], ['bia_imc', 'IMC (kg/m²)'],
    ['bia_gord_visceral', 'Gordura visceral (área ou nível)'], ['bia_proteina_kg', 'Proteína (kg)'], ['bia_minerais_kg', 'Minerais (kg)'],
    ['bia_mm_braco_d_kg', 'Massa magra braço direito (kg)'], ['bia_mm_braco_e_kg', 'Massa magra braço esquerdo (kg)'], ['bia_mm_tronco_kg', 'Massa magra tronco (kg)'],
    ['bia_mm_perna_d_kg', 'Massa magra perna direita (kg)'], ['bia_mm_perna_e_kg', 'Massa magra perna esquerda (kg)']
  ];
  var HIST2 = [
    ['bia_gord_braco_d_kg', 'Gordura braço direito (kg)'], ['bia_gord_braco_e_kg', 'Gordura braço esquerdo (kg)'], ['bia_gord_tronco_kg', 'Gordura tronco (kg)'],
    ['bia_gord_perna_d_kg', 'Gordura perna direita (kg)'], ['bia_gord_perna_e_kg', 'Gordura perna esquerda (kg)']
  ];
  var PAG1 = [
    ['bia_estatura_m', 'Estatura registrada na Avanutri (m)'], ['bia_tmb_kcal', 'Taxa metabólica basal (kcal)'],
    ['bia_indice_apendicular', 'Índice apendicular (kg/m²)'], ['bia_idade_metabolica', 'Idade metabólica (anos)']
  ];
  var SEG = ['bd', 'be', 'tr', 'pd', 'pe'], SEG_NOME = { bd: 'braço dir.', be: 'braço esq.', tr: 'tronco', pd: 'perna dir.', pe: 'perna esq.' };
  var FREQ = ['5', '50', '250'];
  var IMP = [];
  FREQ.forEach(function (f) { SEG.forEach(function (s) { IMP.push(['bia_z' + f + '_' + s, 'Z ' + f + ' kHz ' + SEG_NOME[s] + ' (Ω)']); }); });

  var CAMPOS = PAG1.concat(HIST, HIST2, IMP).map(function (c) { return { id: c[0], rotulo: c[1] }; });

  function n(s) { return Number(String(s).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); }
  var RE_NUM = /^\s*-?\d+(?:[.,]\d+)?\s*$/;

  function iniciar() {
    if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = '04-bioimpedancia/vendor/pdf.worker.min.js';
    }
  }

  /** @returns {Promise<string[]>} texto de cada página */
  function extrairPaginas(buf) {
    iniciar();
    return pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise.then(function (pdf) {
      var ps = [];
      for (var p = 1; p <= pdf.numPages; p++) ps.push(pdf.getPage(p).then(function (pg) {
        return pg.getTextContent().then(function (tc) {
          return tc.items.map(function (i) { return i.str + (i.hasEOL ? '\n' : ' '); }).join('');
        });
      }));
      return Promise.all(ps);
    });
  }

  function numerosSoltos(txt) {
    return txt.split('\n').filter(function (l) { return RE_NUM.test(l); }).map(n);
  }

  /** @param {string[]} paginas  @returns {{valores: object, avisos: string[]}} */
  function interpretar(paginas) {
    var out = {}, avisos = [], p1 = paginas[0] || '';
    CAMPOS.forEach(function (c) { out[c.id] = ''; });

    var m;
    if ((m = /Estatura:\s*([\d,]+)\s*m/i.exec(p1))) out.bia_estatura_m = n(m[1]);
    if ((m = /Basal\s*([\d.,]+)\s*kcal/i.exec(p1))) out.bia_tmb_kcal = n(m[1]);
    if ((m = /Apendicular\s*([\d,]+)\s*kg/i.exec(p1))) out.bia_indice_apendicular = n(m[1]);
    if ((m = /Idade\s+Metab\s*ó?\s*lica\s+(\d+)/i.exec(p1))) out.bia_idade_metabolica = n(m[1]);
    FREQ.forEach(function (f) {
      var r = new RegExp('(?:^|\\n)\\s*' + f + '\\s*kHz\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)', 'i').exec(p1);
      if (r) SEG.forEach(function (s, i) { out['bia_z' + f + '_' + s] = n(r[i + 1]); });
      else avisos.push('impedâncias de ' + f + ' kHz não encontradas');
    });

    // Tabelas do histórico: valores soltos, um por linha, na mesma ordem dos rótulos
    var iHist = -1;
    paginas.forEach(function (t, i) { if (iHist < 0 && /Hist\s*ó?\s*rico/i.test(t)) iHist = i; });
    if (iHist < 0) avisos.push('tabela "Histórico da composição corporal" não encontrada');
    else {
      var v = numerosSoltos(paginas[iHist]);
      if (v.length === HIST.length) HIST.forEach(function (c, i) { out[c[0]] = v[i]; });
      else avisos.push('histórico: esperados ' + HIST.length + ' valores, achados ' + v.length + ' — digite à mão');
      var v2 = paginas[iHist + 1] ? numerosSoltos(paginas[iHist + 1]) : [];
      if (v2.length === HIST2.length) HIST2.forEach(function (c, i) { out[c[0]] = v2[i]; });
      else avisos.push('gordura segmentar: esperados ' + HIST2.length + ' valores, achados ' + v2.length + ' — digite à mão');
    }

    // Conferência cruzada com a página 1 (mesmos números aparecem nos dois lugares)
    if ((m = /\n\s*([\d,]+)\s*\n\s*Percentual/i.exec(p1)) && out.bia_peso_kg !== '' && n(m[1]) !== out.bia_peso_kg) avisos.push('peso da pág. 1 difere do histórico — confira');
    if ((m = /Á?\s*gua\s+Corporal\s*\(L\)[^\n]*\n\s*([\d,]+)/i.exec(p1)) && out.bia_agua_total_l !== '' && n(m[1]) !== out.bia_agua_total_l) avisos.push('água corporal da pág. 1 difere do histórico — confira');

    out.bia_texto_tem_conteudo = paginas.join('').replace(/\s/g, '').length > 20 ? 1 : 0;
    return { valores: out, avisos: avisos };
  }

  function lerPDF(buf) {
    return extrairPaginas(buf).then(function (ps) {
      var r = interpretar(ps);
      return { valores: r.valores, avisos: r.avisos, texto: ps.join('\n\n——— página ———\n\n') };
    });
  }

  return { CAMPOS: CAMPOS, lerPDF: lerPDF, interpretar: interpretar };
})();
