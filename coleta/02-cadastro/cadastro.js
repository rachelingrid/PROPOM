/*
 * ProPOM Coleta — 02 Cadastro, critérios e classificação clínica
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Princípio: COLETA-SE TUDO. A exclusão é decidida na análise, por critério escrito antes.
 * Cada item tem um nível:
 *   1 = impeditivo de coleta  -> bloqueia só a termografia naquele momento (segurança/impossibilidade)
 *   2 = flag de exclusão analítica -> coleta normal; marcado para sair da análise principal
 *   3 = covariável / alerta clínico -> não exclui; entra como ajuste ou alerta de histórico
 * Os prazos marcados "PROVISÓRIO" devem ser confirmados pela pesquisadora.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.cadastro = (function () {
  'use strict';

  var CRITERIOS = [
    { id: 'lesao_periorbital_ativa', texto: 'Lesão aberta, infecção ou inflamação ativa na região dos olhos', nivel: 1 },
    { id: 'febre',            texto: 'Febre no momento ou nas últimas 24 h', nivel: 2 },
    { id: 'gripe',            texto: 'Gripe / síndrome gripal atual', nivel: 2 },
    { id: 'sol_previo',       texto: 'Exposição ao sol nas últimas 2 h (PROVISÓRIO)', nivel: 2 },
    { id: 'exercicio_previo', texto: 'Exercício físico nas últimas 2 h (PROVISÓRIO)', nivel: 2 },
    { id: 'cafeina',          texto: 'Cafeína nas últimas 2 h (PROVISÓRIO)', nivel: 2 },
    { id: 'lesao_face_dente', texto: 'Lesões de face ou dente', nivel: 2 },
    { id: 'micropigmentacao', texto: 'Tatuagem facial ou micropigmentação de sobrancelha nos últimos 30 dias (PROVISÓRIO)', nivel: 2 },
    { id: 'proc_dentario_dor',texto: 'Procedimento dentário ou dor em face/dente nos últimos 30 dias (PROVISÓRIO)', nivel: 2 },
    { id: 'paralisia_bell',   texto: 'Paralisia facial de Bell (atual ou prévia)', nivel: 2 },
    { id: 'trauma_cirurgia_face', texto: 'Trauma ou cirurgia de face nos últimos 6 meses (PROVISÓRIO)', nivel: 2 },
    { id: 'colirio',          texto: 'Colírio nas últimas 2 h (PROVISÓRIO)', nivel: 2 },
    { id: 'maquiagem_olhos',  texto: 'Maquiagem na região dos olhos (pedir remoção e registrar)', nivel: 2 }
  ];

  // Histórico clínico por grupos da CID-10
  var CONDICOES = [
    { id: 'neoplasia',     texto: 'Câncer / neoplasia (atual ou prévio)', cid: 'C00-D48' },
    { id: 'diabetes',      texto: 'Diabetes', cid: 'E10-E14' },
    { id: 'tireoide',      texto: 'Doença da tireoide', cid: 'E00-E07' },
    { id: 'hipertensao',   texto: 'Hipertensão arterial', cid: 'I10-I15' },
    { id: 'cardiopatia',   texto: 'Doença cardíaca', cid: 'I20-I52' },
    { id: 'neurologica',   texto: 'Doença neurológica', cid: 'G00-G99' },
    { id: 'saude_mental',  texto: 'Transtorno mental / neurodesenvolvimento', cid: 'F00-F99' },
    { id: 'autoimune',     texto: 'Doença autoimune / reumatológica', cid: 'M30-M36' },
    { id: 'oftalmologica', texto: 'Doença dos olhos', cid: 'H00-H59' },
    { id: 'resp_cronica',  texto: 'Doença respiratória crônica', cid: 'J40-J47' },
    { id: 'covid_previa',  texto: 'COVID-19 prévia', cid: 'U07.1' },
    { id: 'pos_covid',     texto: 'Condição pós-COVID', cid: 'U09.9' }
  ];

  // Medicações por classe ATC (OMS) com efeito vascular, térmico ou autonômico
  var MEDICACOES = [
    { id: 'betabloq',        texto: 'Betabloqueador', atc: 'C07' },
    { id: 'anti_hipert',     texto: 'Outros anti-hipertensivos / diuréticos', atc: 'C02 C03 C08 C09' },
    { id: 'vasodilatador',   texto: 'Vasodilatador', atc: 'C01D C04' },
    { id: 'anticolinergico', texto: 'Anticolinérgico', atc: 'A03 N04A R03BB' },
    { id: 'antidepressivo',  texto: 'Antidepressivo', atc: 'N06A' },
    { id: 'ansiol_hipnot',   texto: 'Ansiolítico / hipnótico / antipsicótico', atc: 'N05' },
    { id: 'estimulante',     texto: 'Psicoestimulante', atc: 'N06B' },
    { id: 'hormonio_tireoide', texto: 'Hormônio tireoidiano', atc: 'H03' },
    { id: 'corticoide',      texto: 'Corticoide sistêmico', atc: 'H02' },
    { id: 'aine',            texto: 'Anti-inflamatório (AINE)', atc: 'M01A' },
    { id: 'colirio_continuo',texto: 'Colírio de uso contínuo', atc: 'S01' }
  ];

  /** Resume as respostas: impede termografia? flag analítica? motivos */
  function avaliar(respostas) {
    var r = { impede_termografia: false, flag_exclusao: 0, motivos: [] };
    CRITERIOS.forEach(function (c) {
      if (respostas[c.id]) {
        r.motivos.push(c.id);
        if (c.nivel === 1) r.impede_termografia = true;
        if (c.nivel <= 2) r.flag_exclusao = 1;
      }
    });
    return r;
  }

  function idade(nascISO, refISO) {
    if (!nascISO) return '';
    var n = new Date(nascISO), d = refISO ? new Date(refISO) : new Date();
    var a = d.getFullYear() - n.getFullYear();
    if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) a--;
    return a;
  }

  return { CRITERIOS: CRITERIOS, CONDICOES: CONDICOES, MEDICACOES: MEDICACOES, avaliar: avaliar, idade: idade };
})();
