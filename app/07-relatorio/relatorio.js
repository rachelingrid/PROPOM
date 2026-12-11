/*
 * ProPOM Coleta — 07 Relatório do participante (modelo único: campo e laboratório)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Gera o relatório numa janela de impressão; "Salvar como PDF" do próprio aparelho
 * produz o arquivo, que é enviado pelo botão compartilhar (e-mail/WhatsApp). Sem servidor.
 * O que não foi coletado aparece como "coletado apenas em laboratório" ou "não realizado".
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.relatorio = (function () {
  'use strict';
  var B = PROPOM.bioimpedancia, TG = PROPOM.termografia, M = PROPOM.marcia;

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f(v, d) { return (v === '' || v === undefined || v === null || isNaN(v)) ? '—' : Number(v).toFixed(d === undefined ? 1 : d); }

  function aberto(s, txt) {
    return '<p class="aberto">' + (s.local === 'campo' ? 'Coletado apenas em laboratório.' : esc(txt || 'Não realizado nesta sessão.')) + '</p>';
  }

  function gerar(s, p, imgDataURL) {
    var d = s.dados || {}, t = s.termo || {}, local = s.local === 'campo' ? 'Ação de campo (ambiente não controlado)' : 'Laboratório (ambiente controlado)';
    var h = [];
    h.push('<h1>Relatório de participação — ProPOM</h1>');
    h.push('<p class="tag">' + local + '</p>');
    h.push('<table><tr><th>Participante</th><td>' + esc(p.nome) + '</td><th>Código</th><td>' + esc(p.codigo) + '</td></tr>' +
      '<tr><th>Data</th><td>' + esc((s.inicio || '').slice(0, 10)) + '</td><th>Idade</th><td>' + esc(PROPOM.cadastro.idade(p.nascimento, s.inicio)) + ' anos</td></tr>' +
      '<tr><th>Ambiente</th><td colspan="3">' + f(d.amb_temp_C) + ' °C · ' + f(d.amb_ur_pct, 0) + '% UR</td></tr></table>');

    h.push('<h2>Sinais vitais</h2><table><tr><th>SpO₂</th><td>' + f(d.sv_spo2_pct, 0) + ' %</td><th>Pulso</th><td>' + f(d.sv_pulso_bpm, 0) + ' bpm</td></tr>' +
      '<tr><th>Pressão arterial</th><td>' + f(d.sv_pas_mmhg, 0) + ' / ' + f(d.sv_pad_mmhg, 0) + ' mmHg</td><th>Temperatura</th><td>' + f(d.sv_temp_corporal_C) + ' °C</td></tr></table>');

    h.push('<h2>Bioimpedância (Avanutri)</h2><table>');
    B.CAMPOS.forEach(function (c, i) {
      if (i % 2 === 0) h.push('<tr>');
      h.push('<th>' + esc(c.rotulo) + '</th><td>' + f(d[c.id], 2) + '</td>');
      if (i % 2 === 1) h.push('</tr>');
    });
    h.push('</table>');

    h.push('<h2>Termografia da face — região periorbital medial</h2>');
    [['aberto', 'Olhos abertos'], ['fechado', 'Olhos fechados']].forEach(function (cc, k) {
      var x = t[cc[0]];
      if (!x || !x.res || !x.res.od || !x.res.oe) { h.push('<h3>' + cc[1] + '</h3><p class="aberto">Não realizada nesta sessão.</p>'); return; }
      h.push('<h3>' + cc[1] + '</h3>');
      var fig = imgDataURL && (typeof imgDataURL === 'string' ? (k === 0 ? imgDataURL : '') : imgDataURL[cc[0]]);
      if (fig) h.push('<img class="figura" src="' + fig + '" alt="Imagem térmica central — ' + cc[1].toLowerCase() + ', com as ROIs e os valores de cada olho">');
      var dif = TG.diferenca(x.res.od.final, x.res.oe.final);
      h.push('<table><tr><th>°C</th><th>Olho direito</th><th>Olho esquerdo</th><th>Diferença D−E</th></tr>');
      TG.NOMES.forEach(function (n) {
        var dd = n === 'variancia' ? 4 : n === 'dp' ? 3 : 2;
        h.push('<tr><th>' + TG.ROTULOS[n] + '</th><td>' + f(x.res.od.final[n], dd) + '</td><td>' + f(x.res.oe.final[n], dd) + '</td><td>' + f(dif[n], dd) + '</td></tr>');
      });
      h.push('</table>');
    });
    h.push('<p class="nota">ROI de ' + TG.PARAM.LADO + '×' + TG.PARAM.LADO + ' pixels no quadrante superior medial do canto interno de cada olho. ' +
      'Série de ' + TG.PARAM.N_IMAGENS + ' imagens por condição; descartadas a primeira e a última; valores = média das 3 imagens centrais. ' +
      'Em cada figura, a imagem é a central da série; as setas ligam cada ROI aos valores daquele olho.</p>');

    h.push('<h2>Questionários</h2>');
    PROPOM.questionarios.LISTA.forEach(function (Qn) {
      var e = Qn.escore(s.questionarios || {});
      h.push('<h3>' + esc(Qn.nome) + '</h3>');
      if (e.total === null) {
        h.push('<p class="aberto">' + (e.faltando === Qn.itens.length ? 'Não aplicado nesta sessão.' : 'Incompleto: ' + e.faltando + ' item(ns) sem resposta; escore não calculado.') + '</p>');
        return;
      }
      h.push('<p class="escore">Escore: <strong>' + e.total + '</strong> de ' + e.maximo + (Qn.id === 'ad8' ? ' — ' + (e.sugestivo ? 'no ponto de corte ou acima (≥ ' + Qn.CORTE + ')' : 'abaixo do ponto de corte (< ' + Qn.CORTE + ')') : '') + '</p>');
      h.push('<p>' + esc(Qn.explicacao(e)) + '</p>');
      h.push('<p class="nota">Referências: ' + Qn.referencias.map(esc).join(' ') + '</p>');
    });

    var cv = PROPOM.cadastro.resumoCovid(s.covid_exames, s.covid_suspeitas), vr = PROPOM.cadastro.resumoVacinas(s.vacinas, s.inicio);
    h.push('<h2>Histórico de COVID-19 e vacinação (informado)</h2><table>' +
      '<tr><th>Doses de vacina registradas</th><td>' + vr.vac_n_doses + (vr.vac_ultima_data ? ' · última em ' + esc(vr.vac_ultima_data) : '') + '</td></tr>' +
      '<tr><th>Exames positivos</th><td>' + cv.covid_n_positivos + (cv.covid_datas_positivos ? ' (' + esc(cv.covid_datas_positivos.replace(/\|/g, ', ')) + ')' : '') + '</td></tr>' +
      '<tr><th>Suspeitas sem confirmação</th><td>' + cv.covid_n_suspeitas + '</td></tr></table>');

    h.push('<h2>Avaliações complementares</h2>');
    if (s.local === 'campo') h.push(aberto(s));
    else {
      h.push('<table>');
      M.CAMPOS.forEach(function (c) { if (d[c.id] !== undefined && d[c.id] !== '') h.push('<tr><th>' + esc(c.rotulo) + '</th><td>' + esc(d[c.id]) + '</td></tr>'); });
      h.push('</table>');
    }

    h.push('<p class="aviso">Este relatório tem finalidade de pesquisa e de divulgação científica. Não é laudo nem diagnóstico. ' +
      (s.local === 'campo' ? 'Medidas de campo foram feitas sem controle ambiental e podem diferir das de laboratório. ' : '') +
      'Dúvidas: equipe ProPOM — PEB/COPPE/UFRJ.</p>');
    return h.join('\n');
  }

  var CSS = 'body{font:11pt/1.45 system-ui,sans-serif;color:#111;margin:18mm}h1{font-size:16pt;margin:0 0 4px}h2{font-size:12pt;margin:18px 0 6px;border-bottom:1px solid #999}' +
    'table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:3px 6px;text-align:left;font-size:10pt}th{background:#f2f2f2;font-weight:600}' +
    '.tag{display:inline-block;padding:2px 8px;border:1px solid #333;border-radius:3px;font-weight:600}.aberto{color:#555;font-style:italic}' +
    '.nota,.aviso{font-size:9pt;color:#444}.escore{font-size:13pt}.figura{width:100%;display:block;margin:6px 0 10px;page-break-inside:avoid}.termo{width:100%;max-width:480px;image-rendering:pixelated;display:block;margin:6px 0}';

  function imprimir(s, p, imgDataURL) {
    var w = window.open('', '_blank');
    if (!w) { alert('Permita janelas pop-up para gerar o relatório.'); return; }
    w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatorio ProPOM ' + esc(p.codigo) + '</title><style>' + CSS + '</style></head><body>' + gerar(s, p, imgDataURL) + '</body></html>');
    w.document.close();
    w.onload = function () { w.focus(); w.print(); };
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 600);
  }

  return { gerar: gerar, imprimir: imprimir };
})();
