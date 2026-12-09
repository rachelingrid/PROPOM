/*
 * ProPOM Coleta — 04 Bioimpedância (leitura do PDF da Avanutri, offline)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Usa pdf.js (vendor/, licença Apache-2.0) para extrair o texto do PDF no próprio aparelho.
 * Cada campo é procurado pelo rótulo; o valor lido aparece no formulário para conferência
 * e pode ser corrigido à mão. O texto bruto também é guardado na sessão (auditoria).
 *
 * CALIBRAR: os rótulos abaixo foram escritos sem o PDF real em mãos. Ajuste `CAMPOS`
 * com um PDF de exemplo (sem dados reais) antes da primeira coleta.
 * Coletada UMA vez, no bloco ProPOM; o bloco da Márcia apenas referencia estes valores.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.bioimpedancia = (function () {
  'use strict';
  var NUM = '(-?\\d+(?:[.,]\\d+)?)';
  var CAMPOS = [
    { id: 'bia_peso_kg',          rotulo: 'Peso',                    re: 'peso[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_altura_cm',        rotulo: 'Altura (Avanutri)',       re: 'altura[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_imc',              rotulo: 'IMC',                     re: 'imc[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_gordura_pct',      rotulo: 'Gordura corporal (%)',    re: 'gordura[^\\d\\n]{0,30}%?[^\\d\\n]{0,10}' + NUM },
    { id: 'bia_massa_magra_kg',   rotulo: 'Massa magra (kg)',        re: 'massa\\s+magra[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_massa_musc_kg',    rotulo: 'Massa muscular (kg)',     re: 'massa\\s+muscular[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_agua_total_l',     rotulo: 'Água corporal total',     re: '[áa]gua\\s+corporal\\s+total[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_agua_intra_l',     rotulo: 'Água intracelular',       re: '[áa]gua\\s+intracelular[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_agua_extra_l',     rotulo: 'Água extracelular',       re: '[áa]gua\\s+extracelular[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_tmb_kcal',         rotulo: 'Taxa metabólica basal',   re: '(?:taxa\\s+metab[óo]lica\\s+basal|tmb)[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_gord_visceral',    rotulo: 'Gordura visceral',        re: 'gordura\\s+visceral[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_angulo_fase',      rotulo: 'Ângulo de fase',          re: '[âa]ngulo\\s+de\\s+fase[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_z5_ohm',           rotulo: 'Impedância 5 kHz',        re: '5\\s*khz[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_z50_ohm',          rotulo: 'Impedância 50 kHz',       re: '50\\s*khz[^\\d\\n]{0,20}' + NUM },
    { id: 'bia_z250_ohm',         rotulo: 'Impedância 250 kHz',      re: '250\\s*khz[^\\d\\n]{0,20}' + NUM }
  ];

  function iniciar() {
    if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = '04-bioimpedancia/vendor/pdf.worker.min.js';
    }
  }

  function extrairTexto(buf) {
    iniciar();
    return pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise.then(function (pdf) {
      var paginas = [];
      for (var p = 1; p <= pdf.numPages; p++) paginas.push(pdf.getPage(p).then(function (pg) {
        return pg.getTextContent().then(function (tc) {
          return tc.items.map(function (i) { return i.str + (i.hasEOL ? '\n' : ' '); }).join('');
        });
      }));
      return Promise.all(paginas).then(function (t) { return t.join('\n'); });
    });
  }

  function interpretar(texto) {
    var t = texto.toLowerCase(), out = {};
    CAMPOS.forEach(function (c) {
      var m = new RegExp(c.re, 'i').exec(t);
      out[c.id] = m ? Number(m[1].replace(',', '.')) : '';
    });
    out.bia_texto_tem_conteudo = texto.replace(/\s/g, '').length > 20 ? 1 : 0;
    return out;
  }

  function lerPDF(buf) {
    return extrairTexto(buf).then(function (txt) { return { valores: interpretar(txt), texto: txt }; });
  }

  return { CAMPOS: CAMPOS, lerPDF: lerPDF, interpretar: interpretar };
})();
