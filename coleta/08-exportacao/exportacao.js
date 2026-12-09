/*
 * ProPOM Coleta — 08 Exportação (CSV para análise, JSON para backup)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * CSV: uma linha por SESSÃO, separador ';', decimal '.', UTF-8. SEM nome, telefone, e-mail
 *      ou data de nascimento — só o código pseudonimizado e a idade. Pronto para o Octave
 *      (ver coleta/octave/ler_coleta.m). Colunas descritas em coleta/dicionario_dados.csv.
 * JSON: backup COMPLETO (inclui identificação e matrizes térmicas). Guardar em local seguro;
 *      NUNCA enviar ao GitHub.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.exportacao = (function () {
  'use strict';
  var C = PROPOM.cadastro, Q = PROPOM.questionarios, B = PROPOM.bioimpedancia, TG = PROPOM.termografia, M = PROPOM.marcia;

  function colunas() {
    var c = ['codigo', 'sessao_id', 'local', 'data', 'hora', 'idade', 'sexo',
      'amb_temp_C', 'amb_ur_pct', 'setup_deriva_C', 'setup_aprovado',
      'conforto_termico', 'suor', 'veio_do_sol_ou_andando', 'oculos',
      'aclim_inicio', 'aclim_fim', 'intervalo_aclim_foto_s'];
    C.CRITERIOS.forEach(function (k) { c.push('exc_' + k.id); });
    c.push('flag_exclusao', 'motivo_exclusao', 'impede_termografia');
    C.CONDICOES.forEach(function (k) { c.push('cid_' + k.id); });
    C.MEDICACOES.forEach(function (k) { c.push('atc_' + k.id); });
    c.push('cid_codigos', 'atc_codigos', 'vacinas_covid_doses',
      'sv_spo2_pct', 'sv_pulso_bpm', 'sv_pas_mmhg', 'sv_pad_mmhg', 'sv_temp_corporal_C');
    B.CAMPOS.forEach(function (k) { c.push(k.id); });
    c.push('cfq_total', 'cfq_faltando', 'ad8_total', 'ad8_sugestivo');
    ['od', 'oe'].forEach(function (o) {
      c.push('roi_' + o + '_cx', 'roi_' + o + '_cy');
      TG.NOMES.forEach(function (n) { c.push('t_' + o + '_' + n); });
    });
    TG.NOMES.forEach(function (n) { c.push('t_dif_' + n); });
    c.push('termo_arquivo', 'termo_emissividade', 'termo_firmware', 'termo_distancia');
    M.CAMPOS.forEach(function (k) { c.push(k.id); });
    c.push('observacao');
    return c;
  }

  function achatar(s, p) {
    var r = {};
    r.codigo = s.codigo; r.sessao_id = s.id; r.local = s.local;
    r.data = (s.inicio || '').slice(0, 10); r.hora = (s.inicio || '').slice(11, 16);
    r.idade = p ? C.idade(p.nascimento, s.inicio) : '';
    Object.keys(s.dados || {}).forEach(function (k) { r[k] = s.dados[k]; });
    var exc = s.exclusao || {};
    C.CRITERIOS.forEach(function (k) { r['exc_' + k.id] = exc[k.id] ? 1 : 0; });
    var av = C.avaliar(exc);
    r.flag_exclusao = av.flag_exclusao; r.motivo_exclusao = av.motivos.join('|'); r.impede_termografia = av.impede_termografia ? 1 : 0;
    var h = s.historico || {}, cids = [], atcs = [];
    C.CONDICOES.forEach(function (k) { r['cid_' + k.id] = h[k.id] ? 1 : 0; if (h[k.id]) cids.push(k.cid); });
    C.MEDICACOES.forEach(function (k) { r['atc_' + k.id] = h[k.id] ? 1 : 0; if (h[k.id]) atcs.push(k.atc); });
    r.cid_codigos = cids.join('|'); r.atc_codigos = atcs.join('|');
    var q = s.questionarios || {};
    var cf = Q.CFQ.escore(q), ad = Q.AD8.escore(q);
    r.cfq_total = cf.total; r.cfq_faltando = cf.faltando; r.ad8_total = ad.total; r.ad8_sugestivo = ad.sugestivo;
    var t = s.termo || {};
    ['od', 'oe'].forEach(function (o) {
      if (t[o]) {
        r['roi_' + o + '_cx'] = t[o].roi.cx; r['roi_' + o + '_cy'] = t[o].roi.cy;
        TG.NOMES.forEach(function (n) { r['t_' + o + '_' + n] = t[o].m[n]; });
      }
    });
    if (t.od && t.oe) { var d = TG.diferenca(t.od.m, t.oe.m); TG.NOMES.forEach(function (n) { r['t_dif_' + n] = d[n]; }); }
    if (t.meta) { r.termo_arquivo = t.arquivo; r.termo_emissividade = t.meta.emissividade; r.termo_firmware = t.meta.firmware; r.termo_distancia = t.meta.distancia; }
    return r;
  }

  function celula(v) {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v === 'number') return isFinite(v) ? String(Math.round(v * 10000) / 10000) : '';
    return String(v).replace(/[;\r\n]+/g, ' ');
  }

  function csv(sessoes, participantes) {
    var cols = colunas(), mapa = {};
    participantes.forEach(function (p) { mapa[p.codigo] = p; });
    var linhas = [cols.join(';')];
    sessoes.forEach(function (s) {
      var r = achatar(s, mapa[s.codigo]);
      linhas.push(cols.map(function (c) { return celula(r[c]); }).join(';'));
    });
    return '﻿' + linhas.join('\n') + '\n';
  }

  function b64(f32) {
    var u = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength), s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function deB64(t) {
    var s = atob(t), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Float32Array(u.buffer);
  }

  function backup() {
    return Promise.all([PROPOM.db.todos('participantes'), PROPOM.db.todos('sessoes'), PROPOM.db.todos('matrizes')]).then(function (r) {
      return JSON.stringify({
        formato: 'propom-coleta-backup', versao: 1, gerado_em: new Date().toISOString(),
        participantes: r[0], sessoes: r[1],
        matrizes: r[2].map(function (m) { var c = Object.assign({}, m); c.dados = b64(m.dados); c.codificacao = 'float32-le-base64'; return c; })
      });
    });
  }

  function restaurar(texto) {
    var j = JSON.parse(texto);
    if (j.formato !== 'propom-coleta-backup') throw new Error('arquivo não é um backup ProPOM');
    var ops = [];
    j.participantes.forEach(function (p) { ops.push(PROPOM.db.salvar('participantes', p)); });
    j.sessoes.forEach(function (s) { ops.push(PROPOM.db.salvar('sessoes', s)); });
    j.matrizes.forEach(function (m) { m.dados = deB64(m.dados); delete m.codificacao; ops.push(PROPOM.db.salvar('matrizes', m)); });
    return Promise.all(ops).then(function () { return j.sessoes.length; });
  }

  function baixar(nome, conteudo, tipo) {
    var url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    var a = document.createElement('a'); a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  return { colunas: colunas, achatar: achatar, csv: csv, backup: backup, restaurar: restaurar, baixar: baixar };
})();
