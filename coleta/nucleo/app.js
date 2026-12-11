/*
 * ProPOM Coleta — fluxo da sessão (interface)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Etapas: Setup -> Cadastro -> Critérios e histórico -> Aclimatação (questionários + vídeo)
 *         -> Termografia -> Sinais vitais e bioimpedância -> Bloco Márcia (só laboratório) -> Relatório
 * A sessão é salva no aparelho a cada etapa.
 */
(function () {
  'use strict';
  var P = PROPOM, $ = function (s) { return document.querySelector(s); };
  var app = $('#app'), sessao = null, participante = null, mats = { aberto: [], fechado: [] }, cronometro = null;

  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d; }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(id) { var v = $('#' + id); return v && v.value !== '' ? Number(String(v.value).replace(',', '.')) : ''; }
  function val(id) { var v = $('#' + id); return v ? v.value : ''; }
  function salvar() { return sessao ? P.db.salvar('sessoes', sessao) : Promise.resolve(); }
  function lerArquivo(f) { return new Promise(function (ok, er) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = er; r.readAsArrayBuffer(f); }); }
  function campoNum(id, rotulo, v) { return '<label>' + rotulo + '<input id="' + id + '" type="number" step="any" inputmode="decimal" value="' + esc(v) + '"></label>'; }
  function passos(atual) {
    var n = ['Setup', 'Cadastro', 'Critérios', 'Aclimatação', 'Termografia', 'Sinais e BIA', 'Complementar', 'Relatório'];
    return '<ol class="passos">' + n.map(function (t, i) { return '<li class="' + (i === atual ? 'atual' : i < atual ? 'feito' : '') + '">' + t + '</li>'; }).join('') + '</ol>' +
      (sessao ? '<p class="etiqueta ' + sessao.local + '">' + (sessao.local === 'campo' ? 'CAMPO' : 'LABORATÓRIO') + (sessao.codigo ? ' · ' + esc(sessao.codigo) : '') + '</p>' : '');
  }
  function tela(atual, corpo, depois) { app.innerHTML = passos(atual) + corpo; window.scrollTo(0, 0); if (depois) depois(); }

  // ---------------- Início ----------------
  function inicio() {
    sessao = null; participante = null; mats = { aberto: [], fechado: [] };
    Promise.all([P.db.todos('sessoes'), P.db.todos('participantes')]).then(function (r) {
      var mapa = {}; r[1].forEach(function (p) { mapa[p.codigo] = p; });
      var lista = r[0].sort(function (a, b) { return (b.inicio || '').localeCompare(a.inicio || ''); }).slice(0, 30).map(function (s) {
        return '<tr><td>' + esc((s.inicio || '').slice(0, 16).replace('T', ' ')) + '</td><td>' + esc(s.codigo || '—') + '</td><td>' + (s.local === 'campo' ? 'campo' : 'laboratório') + '</td><td>' + (s.concluida ? 'concluída' : 'em andamento') +
          '</td><td><button data-abrir="' + s.id + '">Abrir</button></td></tr>';
      }).join('');
      app.innerHTML = '<h1>ProPOM — Coleta</h1><p class="sub">Funciona sem internet. Os dados ficam só neste aparelho.</p>' +
        '<div class="botoes"><button id="novaLab" class="grande">Nova sessão — Laboratório</button><button id="novaCampo" class="grande">Nova sessão — Campo</button></div>' +
        '<h2>Sessões neste aparelho (' + r[0].length + ' · ' + r[1].length + ' participantes)</h2>' +
        (lista ? '<table class="lista"><tr><th>Início</th><th>Código</th><th>Local</th><th>Situação</th><th></th></tr>' + lista + '</table>' : '<p class="sub">Nenhuma sessão ainda.</p>') +
        '<h2>Exportação</h2><div class="botoes"><button id="expCsv">Exportar CSV para análise</button><button id="expJson">Backup completo (JSON)</button>' +
        '<label class="botao">Restaurar backup<input id="impJson" type="file" accept=".json,application/json" hidden></label></div>' +
        '<div class="aviso-dados"><p><strong>Atenção: os dados ficam só neste aparelho e neste navegador.</strong> Outro aparelho, ou outro navegador neste mesmo aparelho, não vê estas sessões. Use sempre o mesmo aparelho na coleta.</p>' +
        '<p>Para levar os dados a outro aparelho ou juntar a coleta de duas pessoas: <strong>Backup completo (JSON)</strong> aqui e <strong>Restaurar backup</strong> no outro. Faça o backup ao fim de cada dia.</p>' +
        '<p class="nota">O CSV não contém nome, telefone, e-mail nem data de nascimento. O JSON contém tudo: guarde em local seguro e nunca envie ao GitHub.</p></div>';
      $('#novaLab').onclick = function () { nova('laboratorio'); };
      $('#novaCampo').onclick = function () { nova('campo'); };
      app.querySelectorAll('[data-abrir]').forEach(function (b) { b.onclick = function () { abrir(b.getAttribute('data-abrir')); }; });
      $('#expCsv').onclick = function () { P.exportacao.baixar('propom_coleta_' + ConversorUTi320E.carimbo() + '.csv', P.exportacao.csv(r[0], r[1]), 'text/csv;charset=utf-8'); };
      $('#expJson').onclick = function () { P.exportacao.backup().then(function (t) { P.exportacao.baixar('propom_backup_' + ConversorUTi320E.carimbo() + '.json', t, 'application/json'); }); };
      $('#impJson').onchange = function (e) {
        var f = e.target.files[0]; if (!f) return;
        f.text().then(P.exportacao.restaurar).then(function (n) { alert(n + ' sessões restauradas.'); inicio(); }).catch(function (er) { alert('Erro: ' + er.message); });
      };
    });
  }

  function nova(local) {
    sessao = { id: P.db.novoId(), versao_app: 2, local: local, inicio: new Date().toISOString(), dados: {}, exclusao: {}, historico: {}, questionarios: {}, termo: {}, vacinas: [], covid_exames: [], covid_suspeitas: [], etapa: 0 };
    mats = { aberto: [], fechado: [] };
    setup();
  }

  function abrir(id) {
    P.db.obter('sessoes', id).then(function (s) {
      sessao = s;
      return s.codigo ? P.db.obter('participantes', s.codigo) : null;
    }).then(function (p) { participante = p; return carregarMatrizes(); }).then(function () {
      [setup, cadastro, criterios, aclimatacao, termografia, sinais, complementar, final][sessao.etapa || 0]();
    });
  }

  // ---------------- 1. Setup ----------------
  function setup() {
    var lab = sessao.local === 'laboratorio', c = P.setup.CRITERIOS, d = sessao.dados;
    tela(0, '<h2>Validação do setup</h2>' +
      campoNum('amb_temp_C', 'Temperatura do ambiente (°C)', d.amb_temp_C) + campoNum('amb_ur_pct', 'Umidade relativa (%)', d.amb_ur_pct) +
      (lab ? '<p class="nota">Faixa do laboratório: ' + c.temp_alvo + ' ± ' + c.temp_tol + ' °C, UR ≤ ' + c.ur_max + '% (provisório).</p>' +
        '<h3>Teste de deriva térmica</h3><p class="nota">' + c.n_imagens + ' imagens do alvo de referência, uma por minuto. Aprovado se a deriva na janela for ≤ ' + c.deriva_max + ' °C (provisório).</p>' +
        '<label class="botao">Carregar imagens JPG<input id="deriva" type="file" accept=".jpg,.jpeg,image/jpeg" multiple hidden></label><div id="resDeriva"></div>'
        : '<p class="nota">Campo: o ambiente é apenas registrado, sem bloqueio.</p>') +
      '<div id="resAmb"></div><div class="botoes"><button id="voltar">Início</button><button id="pronto" class="grande" disabled>Pronto para coleta</button></div>',
      function () {
        function checar() {
          var a = P.setup.checarAmbiente(num('amb_temp_C'), num('amb_ur_pct'), sessao.local);
          $('#resAmb').innerHTML = '<p class="' + (a.ok ? 'ok' : 'alerta') + '">' + a.msgs.join(' · ') + (a.ok && !a.msgs.length ? 'Ambiente dentro da faixa.' : '') + '</p>';
          $('#pronto').disabled = !(a.ok && (!lab || d.setup_aprovado === 1));
        }
        ['amb_temp_C', 'amb_ur_pct'].forEach(function (i) { $('#' + i).oninput = checar; });
        if (lab) $('#deriva').onchange = function (e) {
          var fs = Array.prototype.slice.call(e.target.files).sort(function (a, b) { return a.name.localeCompare(b.name); });
          Promise.all(fs.map(lerArquivo)).then(function (bufs) {
            try {
              var r = P.setup.testeDeriva(bufs);
              d.setup_deriva_C = r.deriva_janela_C; d.setup_aprovado = r.aprovado ? 1 : 0;
              $('#resDeriva').innerHTML = '<p class="' + (r.aprovado ? 'ok' : 'alerta') + '">' + fs.length + ' imagens · deriva ' + r.deriva_janela_C.toFixed(3) + ' °C · ' + (r.aprovado ? 'APROVADO' : 'REPROVADO — aguarde estabilizar e repita') + '</p>';
            } catch (er) { $('#resDeriva').innerHTML = '<p class="alerta">Erro: ' + esc(er.message) + '</p>'; }
            checar();
          });
        };
        if (lab && d.setup_aprovado !== undefined) $('#resDeriva').innerHTML = '<p class="' + (d.setup_aprovado ? 'ok' : 'alerta') + '">Deriva registrada: ' + Number(d.setup_deriva_C).toFixed(3) + ' °C</p>';
        checar();
        $('#voltar').onclick = inicio;
        $('#pronto').onclick = function () { d.amb_temp_C = num('amb_temp_C'); d.amb_ur_pct = num('amb_ur_pct'); sessao.etapa = 1; salvar().then(cadastro); };
      });
  }

  // ---------------- 2. Cadastro ----------------
  function cadastro() {
    var p = participante || {};
    tela(1, '<h2>Cadastro do participante</h2>' +
      '<label>Já participou? Código existente (opcional)<input id="codExist" placeholder="PP-AAMM-XXXX" value="' + esc(sessao.codigo || '') + '"></label><button id="buscar">Buscar</button><div id="resBusca"></div>' +
      '<label>Nome completo<input id="nome" value="' + esc(p.nome) + '"></label>' +
      '<label>Data de nascimento<input id="nasc" type="date" value="' + esc(p.nascimento) + '"></label>' +
      '<label>Sexo<select id="sexo"><option value=""></option><option>F</option><option>M</option><option>Outro</option></select></label>' +
      '<label>Telefone<input id="tel" type="tel" value="' + esc(p.telefone) + '"></label>' +
      '<label>E-mail<input id="email" type="email" value="' + esc(p.email) + '"></label>' +
      '<label class="check"><input id="tcle" type="checkbox"' + (sessao.dados.tcle ? ' checked' : '') + '> Termo de consentimento (TCLE) assinado</label>' +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Salvar e seguir</button></div>',
      function () {
        $('#sexo').value = sessao.dados.sexo || '';
        $('#buscar').onclick = function () {
          P.db.obter('participantes', val('codExist').trim().toUpperCase()).then(function (q) {
            if (!q) { $('#resBusca').innerHTML = '<p class="alerta">Código não encontrado neste aparelho.</p>'; return; }
            participante = q; $('#nome').value = q.nome; $('#nasc').value = q.nascimento; $('#tel').value = q.telefone; $('#email').value = q.email;
            $('#resBusca').innerHTML = '<p class="ok">Participante encontrado. Esta sessão ficará ligada ao mesmo código (par campo × laboratório).</p>';
          });
        };
        $('#voltar').onclick = setup;
        $('#seguir').onclick = function () {
          if (!val('nome') || !val('nasc')) { alert('Nome e data de nascimento são obrigatórios.'); return; }
          if (!$('#tcle').checked) { alert('Confirme o TCLE antes de seguir.'); return; }
          var cod = (participante && participante.codigo) || P.db.novoCodigo();
          participante = { codigo: cod, nome: val('nome').trim(), nascimento: val('nasc'), telefone: val('tel'), email: val('email'), criado_em: (participante && participante.criado_em) || new Date().toISOString() };
          sessao.codigo = cod; sessao.dados.sexo = val('sexo'); sessao.dados.tcle = 1; sessao.etapa = 2;
          P.db.salvar('participantes', participante).then(salvar).then(criterios);
        };
      });
  }

  // ---------------- 3. Critérios e histórico ----------------
  function criterios() {
    var C = P.cadastro, ex = sessao.exclusao, hi = sessao.historico;
    sessao.vacinas = sessao.vacinas || []; sessao.covid_exames = sessao.covid_exames || []; sessao.covid_suspeitas = sessao.covid_suspeitas || [];
    function lista(arr, obj, pref, extra) {
      return arr.map(function (k) { return '<label class="check"><input type="checkbox" data-' + pref + '="' + k.id + '"' + (obj[k.id] ? ' checked' : '') + '> ' + esc(k.texto) + (extra ? ' <span class="cod">' + esc(k[extra]) + '</span>' : '') + (k.nivel === 1 ? ' <b class="alerta">impede a termografia</b>' : '') + '</label>'; }).join('');
    }
    function opcoes(arr, v) { return '<option value=""></option>' + arr.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join(''); }
    function tabVacinas() {
      return '<table class="editavel"><tr><th>#</th><th>Data</th><th>Dose</th><th>Imunizante</th><th></th></tr>' + sessao.vacinas.map(function (d, i) {
        return '<tr><td>' + (i + 1) + '</td><td><input type="date" data-vac="' + i + '" data-k="data" value="' + esc(d.data) + '"></td>' +
          '<td><select data-vac="' + i + '" data-k="tipo">' + opcoes(C.TIPOS_DOSE, d.tipo) + '</select></td>' +
          '<td><select data-vac="' + i + '" data-k="imunizante">' + opcoes(C.IMUNIZANTES, d.imunizante) + '</select></td>' +
          '<td><button data-rmvac="' + i + '">×</button></td></tr>';
      }).join('') + '</table><button id="addVac">+ Dose</button>';
    }
    function tabExames() {
      return '<table class="editavel"><tr><th>Data</th><th>Exame / marcador</th><th>Resultado</th><th></th></tr>' + sessao.covid_exames.map(function (e, i) {
        return '<tr><td><input type="date" data-exa="' + i + '" data-k="data" value="' + esc(e.data) + '"></td>' +
          '<td><select data-exa="' + i + '" data-k="tipo">' + opcoes(C.EXAMES_COVID, e.tipo) + '</select></td>' +
          '<td><select data-exa="' + i + '" data-k="resultado">' + opcoes(C.RESULTADOS, e.resultado) + '</select></td>' +
          '<td><button data-rmexa="' + i + '">×</button></td></tr>';
      }).join('') + '</table><button id="addExa">+ Exame</button>';
    }
    function tabSuspeitas() {
      return '<table class="editavel"><tr><th>Data aproximada</th><th>Sintomas / motivo da suspeita</th><th></th></tr>' + sessao.covid_suspeitas.map(function (x, i) {
        return '<tr><td><input type="date" data-sus="' + i + '" data-k="data" value="' + esc(x.data) + '"></td>' +
          '<td><input data-sus="' + i + '" data-k="descricao" value="' + esc(x.descricao) + '"></td><td><button data-rmsus="' + i + '">×</button></td></tr>';
      }).join('') + '</table><button id="addSus">+ Suspeita</button>';
    }
    function alertaCovid() {
      var r = C.resumoCovid(sessao.covid_exames, sessao.covid_suspeitas);
      $('#alertaCovid').innerHTML = r.covid_alerta ? '<p class="sinal">⚠ COVID ' + (r.covid_confirmada ? 'CONFIRMADA — ' + r.covid_n_positivos + ' positivo(s): ' + esc(r.covid_datas_positivos.replace(/\|/g, ', ')) : 'SUSPEITA sem confirmação') +
        (r.covid_n_suspeitas ? ' · ' + r.covid_n_suspeitas + ' suspeita(s)' : '') + (r.covid_tc_vidro_fosco ? ' · TC com vidro fosco' : '') + '</p>' : '';
    }
    function coletarTabelas() {
      app.querySelectorAll('[data-vac]').forEach(function (e) { sessao.vacinas[+e.getAttribute('data-vac')][e.getAttribute('data-k')] = e.value; });
      app.querySelectorAll('[data-exa]').forEach(function (e) { sessao.covid_exames[+e.getAttribute('data-exa')][e.getAttribute('data-k')] = e.value; });
      app.querySelectorAll('[data-sus]').forEach(function (e) { sessao.covid_suspeitas[+e.getAttribute('data-sus')][e.getAttribute('data-k')] = e.value; });
      app.querySelectorAll('[data-ex]').forEach(function (c) { ex[c.getAttribute('data-ex')] = c.checked; });
      app.querySelectorAll('[data-hi]').forEach(function (c) { hi[c.getAttribute('data-hi')] = c.checked; });
      sessao.dados.observacao = val('obs');
    }
    function redesenhar() { coletarTabelas(); var y = window.scrollY; criterios(); window.scrollTo(0, y); }
    tela(2, '<h2>Critérios (coleta-se tudo; a exclusão é decidida na análise)</h2>' + lista(C.CRITERIOS, ex, 'ex') +
      '<h2>Histórico clínico (CID-10)</h2>' + lista(C.CONDICOES, hi, 'hi', 'cid') +
      '<h2>Medicações em uso (classe ATC)</h2>' + lista(C.MEDICACOES, hi, 'hi', 'atc') +
      '<h2>Vacinação contra COVID-19 — pela carteira de vacinação</h2>' +
      '<label class="check"><input type="checkbox" id="carteira"' + (sessao.dados.vac_carteira_em_maos ? ' checked' : '') + '> Carteira de vacinação conferida em mãos</label>' +
      '<p class="nota">Uma linha por dose, na ordem da carteira. A ordenação final é feita pela data.</p>' + tabVacinas() +
      '<h2>COVID-19 — exames e marcadores</h2><p class="nota">Cada RT-PCR, antígeno, sorologia ou TC, com data e resultado. Inclua os negativos.</p>' + tabExames() +
      '<h2>COVID-19 — suspeitas sem confirmação</h2>' + tabSuspeitas() + '<div id="alertaCovid"></div>' +
      '<label>Observação livre<textarea id="obs">' + esc(sessao.dados.observacao) + '</textarea></label>' +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Seguir para aclimatação</button></div>',
      function () {
        alertaCovid();
        // atualiza o aviso enquanto o campo muda (não no 'blur'), para a tela não pular quando se toca em Seguir
        app.querySelectorAll('[data-exa]').forEach(function (e) { e.oninput = function () { coletarTabelas(); alertaCovid(); }; });
        $('#addVac').onclick = function () { coletarTabelas(); sessao.vacinas.push({ data: '', tipo: '', imunizante: '' }); redesenhar(); };
        $('#addExa').onclick = function () { coletarTabelas(); sessao.covid_exames.push({ data: '', tipo: '', resultado: '' }); redesenhar(); };
        $('#addSus').onclick = function () { coletarTabelas(); sessao.covid_suspeitas.push({ data: '', descricao: '' }); redesenhar(); };
        app.querySelectorAll('[data-rmvac]').forEach(function (b) { b.onclick = function () { coletarTabelas(); sessao.vacinas.splice(+b.getAttribute('data-rmvac'), 1); redesenhar(); }; });
        app.querySelectorAll('[data-rmexa]').forEach(function (b) { b.onclick = function () { coletarTabelas(); sessao.covid_exames.splice(+b.getAttribute('data-rmexa'), 1); redesenhar(); }; });
        app.querySelectorAll('[data-rmsus]').forEach(function (b) { b.onclick = function () { coletarTabelas(); sessao.covid_suspeitas.splice(+b.getAttribute('data-rmsus'), 1); redesenhar(); }; });
        $('#carteira').onchange = function () { sessao.dados.vac_carteira_em_maos = this.checked ? 1 : 0; };
        $('#voltar').onclick = function () { coletarTabelas(); salvar().then(cadastro); };
        $('#seguir').onclick = function () {
          coletarTabelas(); sessao.dados.vac_carteira_em_maos = $('#carteira').checked ? 1 : 0;
          if (C.avaliar(ex).impede_termografia) alert('Atenção: há critério que impede a termografia hoje. O restante da coleta segue normalmente.');
          sessao.etapa = 3; salvar().then(aclimatacao);
        };
      });
  }

  // ---------------- 4. Aclimatação ----------------
  var CONFORTO = [['-2', '🥶', 'Muito frio'], ['-1', '😬', 'Frio'], ['0', '🙂', 'Confortável'], ['1', '😓', 'Calor'], ['2', '🥵', 'Muito calor']];

  function aclimatacao() {
    var A = P.questionarios.ACLIMATACAO, d = sessao.dados, q = sessao.questionarios;
    var html = '<h2>Aclimatação — ' + A.total_min + ' min sem falar</h2>' +
      '<label class="check grande-check"><input type="checkbox" id="higiene"' + (d.higiene_face ? ' checked' : '') + '> Higiene do rosto feita (água mineral em temperatura ambiente, sabão neutro, secar encostando papel toalha)</label>' +
      '<p class="nota">Depois: ' + A.questionarios_min + ' min de questionários e ' + A.video_min + ' min só de vídeo.</p>' +
      '<div class="crono"><span id="tempo">--:--</span> <span id="fase"></span></div>' +
      '<div class="botoes"><button id="iniciar">' + (d.aclim_inicio ? 'Cronômetro em andamento' : 'Iniciar aclimatação') + '</button></div>' +
      '<h3>Conforto térmico — como você está se sentindo agora?</h3><div class="carinhas">' + CONFORTO.map(function (c) {
        return '<label class="carinha"><input type="radio" name="conforto" value="' + c[0] + '"' + (String(d.conforto_termico) === c[0] ? ' checked' : '') + '><span class="emo">' + c[1] + '</span><span>' + c[2] + '</span></label>';
      }).join('') + '</div>';
    if (sessao.local === 'campo') html += '<h3>Contexto de campo</h3>' +
      '<label>Suor no rosto<select id="suor"><option></option><option>não</option><option>leve</option><option>evidente</option></select></label>' +
      '<label>Veio do sol ou andando?<select id="veio_do_sol_ou_andando"><option></option><option>não</option><option>sol</option><option>andando</option><option>ambos</option></select></label>' +
      '<label>Usa óculos?<select id="oculos"><option></option><option>não</option><option>sim, retirou</option></select></label>';
    P.questionarios.LISTA.forEach(function (Qn) {
      html += '<details><summary>' + esc(Qn.nome) + '</summary><p class="instrucao">' + esc(Qn.instrucao) + '</p>' + Qn.itens.map(function (it) {
        return '<fieldset><legend>' + esc(it.texto) + '</legend>' + Qn.opcoes.map(function (o) {
          return '<label class="opt"><input type="radio" name="' + it.id + '" value="' + o[0] + '"' + (q[it.id] === o[0] ? ' checked' : '') + '> ' + esc(o[1]) + '</label>';
        }).join('') + '</fieldset>';
      }).join('') + '</details>';
    });
    html += '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Aclimatação concluída → termografia</button></div>';
    tela(3, html, function () {
      ['suor', 'veio_do_sol_ou_andando', 'oculos'].forEach(function (k) { if ($('#' + k)) $('#' + k).value = d[k] || ''; });
      function tick() {
        if (!d.aclim_inicio) return;
        var s = Math.floor((Date.now() - new Date(d.aclim_inicio)) / 1000), rest = A.total_min * 60 - s;
        var t = Math.max(0, rest); $('#tempo').textContent = ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2);
        $('#fase').textContent = rest <= 0 ? 'PRONTO PARA A FOTO' : s < A.questionarios_min * 60 ? 'questionários' : 'somente vídeo — recolher o tablet';
      }
      clearInterval(cronometro); cronometro = setInterval(function () { if ($('#tempo')) tick(); else clearInterval(cronometro); }, 1000); tick();
      $('#higiene').onchange = function () { d.higiene_face = this.checked ? 1 : 0; d.higiene_hora = this.checked ? new Date().toISOString() : ''; salvar(); };
      $('#iniciar').onclick = function () {
        if (!$('#higiene').checked && !confirm('A higiene do rosto ainda não foi marcada. Iniciar mesmo assim?')) return;
        if (!d.aclim_inicio) { d.aclim_inicio = new Date().toISOString(); salvar(); this.textContent = 'Cronômetro em andamento'; tick(); }
      };
      app.querySelectorAll('input[name=conforto]').forEach(function (r) { r.onchange = function () { d.conforto_termico = Number(r.value); salvar(); }; });
      app.querySelectorAll('fieldset input[type=radio]').forEach(function (r) { r.onchange = function () { q[r.name] = r.value; salvar(); }; });
      $('#voltar').onclick = criterios;
      $('#seguir').onclick = function () {
        ['suor', 'veio_do_sol_ou_andando', 'oculos'].forEach(function (k) { if ($('#' + k)) d[k] = val(k); });
        if (!d.aclim_inicio) { alert('Inicie o cronômetro de aclimatação.'); return; }
        var dec = (Date.now() - new Date(d.aclim_inicio)) / 60000;
        if (dec < A.total_min && !confirm('Só passaram ' + dec.toFixed(1) + ' min. Seguir mesmo assim? (fica registrado)')) return;
        d.aclim_fim = new Date().toISOString(); sessao.etapa = 4; salvar().then(termografia);
      };
    });
  }

  // ---------------- 5. Termografia ----------------
  var CONDICOES_T = [['aberto', 'Olhos ABERTOS'], ['fechado', 'Olhos FECHADOS']];

  function carregarMatrizes() {
    return P.db.porIndice('matrizes', 'sessao_id', sessao.id).then(function (ms) {
      mats = { aberto: [], fechado: [] };
      (ms || []).forEach(function (m) { if (mats[m.condicao]) mats[m.condicao][m.ordem] = m.dados; });
    });
  }

  function recalcular(cond) {
    var t = sessao.termo[cond];
    if (!t || !t.roi || !t.roi.od || !t.roi.oe || !mats[cond] || mats[cond].length < 3) return;
    t.res = { od: P.termografia.serie(mats[cond], t.roi.od), oe: P.termografia.serie(mats[cond], t.roi.oe) };
  }

  function termografia() {
    var impede = P.cadastro.avaliar(sessao.exclusao).impede_termografia, TG = P.termografia, N = TG.PARAM.N_IMAGENS, RAIO = 20;
    var NOME_OLHO = { od: 'DIREITO do participante (lado esquerdo da imagem)', oe: 'ESQUERDO do participante (lado direito da imagem)' };
    var marcando = {};   // por série: { olho, zx, zy, cand:{x,y} }
    sessao.termo = sessao.termo || {};
    var html = '<h2>Termografia da face</h2>' + (impede ? '<p class="alerta">Critério de nível 1 marcado: termografia não deve ser feita hoje.</p>' : '') +
      '<p class="nota">Sentado, lente na altura dos olhos, 50 cm, perpendicular. ' + N + ' imagens de olhos abertos e ' + N + ' de olhos fechados. ' +
      'Selecione as ' + N + ' de cada série de uma vez (a ordem segue o nome do arquivo). ' +
      'Para marcar: toque perto do olho na imagem; na lupa ampliada, toque exatamente no <b>canto interno</b>, ajuste com as setas se precisar e confirme. ' +
      'A ROI ' + TG.PARAM.LADO + '×' + TG.PARAM.LADO + ' fica no quadrante superior medial do canto. A 1ª e a última imagem são descartadas; a medida é a média das 3 centrais.</p>';
    CONDICOES_T.forEach(function (c) {
      html += '<section class="serie"><h3>' + c[1] + '</h3><label class="botao">Carregar ' + N + ' JPG<input data-serie="' + c[0] + '" type="file" accept=".jpg,.jpeg,image/jpeg" multiple hidden></label>' +
        '<p class="nota" id="arq_' + c[0] + '"></p><p class="passo-roi" id="inf_' + c[0] + '"></p>' +
        '<canvas data-cv="' + c[0] + '" class="termo"></canvas>' +
        '<div class="lupa" id="lupa_' + c[0] + '" hidden><canvas data-lupa="' + c[0] + '"></canvas>' +
        '<p class="nota" id="lupainf_' + c[0] + '"></p>' +
        '<div class="setas"><button data-seta="' + c[0] + '" data-dx="0" data-dy="-1">↑</button><button data-seta="' + c[0] + '" data-dx="-1" data-dy="0">←</button>' +
        '<button data-seta="' + c[0] + '" data-dx="1" data-dy="0">→</button><button data-seta="' + c[0] + '" data-dx="0" data-dy="1">↓</button></div>' +
        '<div class="botoes"><button data-cancelar="' + c[0] + '">Cancelar</button><button class="grande" data-confirmar="' + c[0] + '">Confirmar canto</button></div></div>' +
        '<div class="botoes"><button data-refazer="' + c[0] + '" data-olho="od">Remarcar olho direito</button><button data-refazer="' + c[0] + '" data-olho="oe">Remarcar olho esquerdo</button></div>' +
        '<div id="met_' + c[0] + '"></div></section>';
    });
    html += '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Seguir</button></div>';
    tela(4, html, function () {
      function proximoOlho(t) { return !t.roi || !t.roi.od ? 'od' : !t.roi.oe ? 'oe' : null; }
      function meio(cond) { var M = mats[cond] || []; return M[Math.floor((M.length - 1) / 2)]; }

      function mostrar(cond) {
        var t = sessao.termo[cond] || {}, M = mats[cond] || [], cv = app.querySelector('[data-cv=' + cond + ']'), mk = marcando[cond];
        $('#arq_' + cond).textContent = M.length ? M.length + ' imagens: ' + (t.arquivos || []).join(', ') + (M.length !== N ? ' — ATENÇÃO: esperadas ' + N : '') : '';
        var prox = M.length ? proximoOlho(t) : null;
        $('#inf_' + cond).innerHTML = !M.length ? '' : mk ? 'Marcando o olho <b>' + NOME_OLHO[mk.olho] + '</b> na lupa abaixo.'
          : prox ? '① Toque perto do olho <b>' + NOME_OLHO[prox] + '</b>.' : '✓ ROIs definidas nos dois olhos.';
        if (!M.length) { cv.style.display = 'none'; $('#met_' + cond).innerHTML = ''; $('#lupa_' + cond).hidden = true; return; }
        cv.style.display = '';
        var rois = t.roi ? [t.roi.od, t.roi.oe] : [];
        if (mk && mk.cand) rois = rois.concat([TG.roiSuperiorMedial(mk.cand.x, mk.cand.y, mk.olho)]);
        TG.desenhar(cv, meio(cond), rois);
        var lupa = $('#lupa_' + cond);
        lupa.hidden = !mk;
        if (mk) {
          var T = meio(cond), esc = TG.escalaCor(T);
          mk.rec = TG.desenharLupa(app.querySelector('[data-lupa=' + cond + ']'), T, mk.zx, mk.zy, RAIO, mk.cand, mk.olho, esc);
          $('#lupainf_' + cond).textContent = mk.cand ? '② Canto interno em x ' + mk.cand.x + ', y ' + mk.cand.y + ' (' + T[mk.cand.y * 320 + mk.cand.x].toFixed(2) + ' °C). Ajuste com as setas ou toque de novo, e confirme.'
            : '② Toque exatamente no canto interno do olho.';
          app.querySelector('[data-confirmar=' + cond + ']').disabled = !mk.cand;
        }
        recalcular(cond);
        if (t.res) {
          var dif = TG.diferenca(t.res.od.final, t.res.oe.final);
          $('#met_' + cond).innerHTML = '<table><tr><th>°C (média das imagens ' + t.res.od.usadas.map(function (i) { return i + 1; }).join(', ') + ')</th><th>OD</th><th>OE</th><th>D−E</th></tr>' + TG.NOMES.map(function (n) {
            var dd = n === 'variancia' ? 4 : n === 'dp' ? 3 : 2;
            return '<tr><th>' + TG.ROTULOS[n] + '</th><td>' + t.res.od.final[n].toFixed(dd) + '</td><td>' + t.res.oe.final[n].toFixed(dd) + '</td><td>' + dif[n].toFixed(dd) + '</td></tr>';
          }).join('') + '<tr><th>Estabilidade (DP da média entre as 3)</th><td>' + t.res.od.estab_dp_media.toFixed(3) + '</td><td>' + t.res.oe.estab_dp_media.toFixed(3) + '</td><td></td></tr></table>';
        } else $('#met_' + cond).innerHTML = '';
      }

      app.querySelectorAll('[data-serie]').forEach(function (inp) {
        inp.onchange = function (e) {
          var cond = inp.getAttribute('data-serie'), fs = Array.prototype.slice.call(e.target.files).sort(function (a, b) { return a.name.localeCompare(b.name); });
          if (!fs.length) return;
          if (fs.length !== N && !confirm('Foram selecionadas ' + fs.length + ' imagens (o protocolo pede ' + N + '). Continuar?')) return;
          Promise.all(fs.map(lerArquivo)).then(function (bufs) {
            var lidas = [];
            try { lidas = bufs.map(TG.lerJPG); } catch (er) { alert('Arquivo recusado: ' + er.message + '\nUse o JPG original da câmera (não enviado por WhatsApp nem editado).'); return; }
            mats[cond] = lidas.map(function (x) { return x.T; });
            sessao.termo[cond] = { arquivos: fs.map(function (f) { return f.name; }), meta: lidas[0].meta, carregado_em: new Date().toISOString() };
            delete marcando[cond];
            if (cond === 'aberto' && sessao.dados.aclim_fim) sessao.dados.intervalo_aclim_foto_s = Math.round((Date.now() - new Date(sessao.dados.aclim_fim)) / 1000);
            var ops = lidas.map(function (x, i) { return P.db.salvar('matrizes', { id: sessao.id + '_' + cond + '_' + i, sessao_id: sessao.id, condicao: cond, ordem: i, largura: 320, altura: 240, dados: x.T, meta: x.meta, arquivo: fs[i].name }); });
            Promise.all(ops).then(salvar); mostrar(cond);
          });
        };
      });

      // ① toque na imagem inteira: abre a lupa em torno do ponto
      app.querySelectorAll('[data-cv]').forEach(function (cv) {
        cv.onclick = function (e) {
          var cond = cv.getAttribute('data-cv'), t = sessao.termo[cond]; if (!t) return;
          var mk = marcando[cond], olho = mk ? mk.olho : proximoOlho(t); if (!olho) return;
          var r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) * 320 / r.width), y = Math.floor((e.clientY - r.top) * 240 / r.height);
          marcando[cond] = { olho: olho, zx: x, zy: y, cand: null };
          mostrar(cond);
          $('#lupa_' + cond).scrollIntoView({ block: 'center', behavior: 'smooth' });
        };
      });
      // ② toque na lupa: escolhe o pixel exato
      app.querySelectorAll('[data-lupa]').forEach(function (lc) {
        lc.onclick = function (e) {
          var cond = lc.getAttribute('data-lupa'), mk = marcando[cond]; if (!mk || !mk.rec) return;
          var r = lc.getBoundingClientRect(), lado = mk.rec.lado;
          mk.cand = { x: mk.rec.x0 + Math.min(lado - 1, Math.floor((e.clientX - r.left) * lado / r.width)),
                      y: mk.rec.y0 + Math.min(lado - 1, Math.floor((e.clientY - r.top) * lado / r.height)) };
          mostrar(cond);
        };
      });
      app.querySelectorAll('[data-seta]').forEach(function (b) {
        b.onclick = function () {
          var cond = b.getAttribute('data-seta'), mk = marcando[cond]; if (!mk) return;
          var c = mk.cand || { x: mk.zx, y: mk.zy };
          mk.cand = { x: Math.max(0, Math.min(319, c.x + Number(b.getAttribute('data-dx')))), y: Math.max(0, Math.min(239, c.y + Number(b.getAttribute('data-dy')))) };
          mostrar(cond);
        };
      });
      app.querySelectorAll('[data-confirmar]').forEach(function (b) {
        b.onclick = function () {
          var cond = b.getAttribute('data-confirmar'), mk = marcando[cond], t = sessao.termo[cond]; if (!mk || !mk.cand) return;
          t.roi = t.roi || {}; t.roi[mk.olho] = TG.roiSuperiorMedial(mk.cand.x, mk.cand.y, mk.olho);
          delete t.res; delete marcando[cond]; mostrar(cond); salvar();
          app.querySelector('[data-cv=' + cond + ']').scrollIntoView({ block: 'center', behavior: 'smooth' });
        };
      });
      app.querySelectorAll('[data-cancelar]').forEach(function (b) { b.onclick = function () { delete marcando[b.getAttribute('data-cancelar')]; mostrar(b.getAttribute('data-cancelar')); }; });
      app.querySelectorAll('[data-refazer]').forEach(function (b) {
        b.onclick = function () {
          var c = b.getAttribute('data-refazer'), o = b.getAttribute('data-olho'), t = sessao.termo[c]; if (!t) return;
          if (t.roi) delete t.roi[o]; delete t.res;
          var ex = t.roi && t.roi[o === 'od' ? 'oe' : 'od'];
          marcando[c] = { olho: o, zx: ex ? 320 - ex.canto_x : (o === 'od' ? 130 : 190), zy: ex ? ex.canto_y : 110, cand: null };
          mostrar(c); salvar(); $('#lupa_' + c).scrollIntoView({ block: 'center', behavior: 'smooth' });
        };
      });
      $('#voltar').onclick = aclimatacao;
      $('#seguir').onclick = function () {
        var faltam = CONDICOES_T.filter(function (c) { var t = sessao.termo[c[0]]; return t && (!t.roi || !t.roi.od || !t.roi.oe); });
        if (faltam.length && !confirm('A série de ' + faltam.map(function (c) { return c[1].toLowerCase(); }).join(' e ') + ' está com ROI incompleta. Seguir mesmo assim?')) return;
        sessao.etapa = 5; salvar().then(sinais);
      };
      carregarMatrizes().then(function () { CONDICOES_T.forEach(function (c) { mostrar(c[0]); }); });
    });
  }

  // ---------------- 6. Sinais vitais e bioimpedância ----------------
  function sinais() {
    var d = sessao.dados;
    tela(5, '<h2>Sinais vitais</h2>' + campoNum('sv_spo2_pct', 'SpO₂ (%)', d.sv_spo2_pct) + campoNum('sv_pulso_bpm', 'Pulso (bpm)', d.sv_pulso_bpm) +
      campoNum('sv_pas_mmhg', 'PA sistólica (mmHg)', d.sv_pas_mmhg) + campoNum('sv_pad_mmhg', 'PA diastólica (mmHg)', d.sv_pad_mmhg) + campoNum('sv_temp_corporal_C', 'Temperatura corporal (°C)', d.sv_temp_corporal_C) +
      '<h2>Bioimpedância — Avanutri</h2><label class="botao">Carregar PDF da Avanutri<input id="pdf" type="file" accept=".pdf,application/pdf" hidden></label><p id="resPdf" class="nota">Confira cada valor lido; corrija se necessário.</p>' +
      P.bioimpedancia.CAMPOS.map(function (c) { return campoNum(c.id, c.rotulo, d[c.id]); }).join('') +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Seguir</button></div>',
      function () {
        $('#pdf').onchange = function (e) {
          var f = e.target.files[0]; if (!f) return;
          lerArquivo(f).then(P.bioimpedancia.lerPDF).then(function (r) {
            var n = 0; P.bioimpedancia.CAMPOS.forEach(function (c) { if (r.valores[c.id] !== '') { $('#' + c.id).value = r.valores[c.id]; n++; } });
            sessao.bia_texto_pdf = r.texto; sessao.dados.bia_arquivo = f.name;
            $('#resPdf').innerHTML = (r.valores.bia_texto_tem_conteudo ? (n ? n + ' de ' + P.bioimpedancia.CAMPOS.length + ' campos lidos. Confira.' + (r.avisos && r.avisos.length ? '<br><span class="alerta">' + esc(r.avisos.join(' · ')) + '</span>' : '') : '<span class="alerta">O texto do PDF foi lido, mas nenhum rótulo foi reconhecido. Digite os valores e envie à desenvolvedora o texto abaixo, apagando nome e dados pessoais.</span>')
              : '<span class="alerta">PDF sem texto selecionável — digite os valores.</span>') +
              '<details><summary>Ver o texto lido do PDF</summary><pre class="texto-pdf">' + esc(r.texto) + '</pre></details>';
          }).catch(function (er) { $('#resPdf').innerHTML = '<span class="alerta">Erro ao ler o PDF: ' + esc(er.message) + '</span>'; });
        };
        $('#voltar').onclick = termografia;
        $('#seguir').onclick = function () {
          ['sv_spo2_pct', 'sv_pulso_bpm', 'sv_pas_mmhg', 'sv_pad_mmhg', 'sv_temp_corporal_C'].concat(P.bioimpedancia.CAMPOS.map(function (c) { return c.id; })).forEach(function (k) { d[k] = num(k); });
          sessao.etapa = sessao.local === 'campo' ? 7 : 6; salvar().then(sessao.local === 'campo' ? final : complementar);
        };
      });
  }

  // ---------------- 7. Bloco Márcia ----------------
  function complementar() {
    var d = sessao.dados;
    tela(6, '<h2>Avaliações complementares (bloco Márcia — só laboratório)</h2>' +
      '<p class="nota">Bioimpedância: usa os valores já lançados nesta sessão (não digitar de novo). Água corporal total: ' + (d.bia_agua_total_l === '' || d.bia_agua_total_l === undefined ? '—' : d.bia_agua_total_l) + '.</p>' +
      P.marcia.CAMPOS.map(function (c) { return c.tipo === 'number' ? campoNum(c.id, c.rotulo, d[c.id]) : '<label>' + esc(c.rotulo) + '<input id="' + c.id + '" value="' + esc(d[c.id]) + '"></label>'; }).join('') +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Seguir</button></div>',
      function () {
        $('#voltar').onclick = sinais;
        $('#seguir').onclick = function () { P.marcia.CAMPOS.forEach(function (c) { d[c.id] = c.tipo === 'number' ? num(c.id) : val(c.id); }); sessao.etapa = 7; salvar().then(final); };
      });
  }

  // ---------------- 8. Relatório ----------------
  function final() {
    sessao.concluida = true; salvar();
    var figs = {};
    [['aberto', 'Olhos abertos — imagem central da série'], ['fechado', 'Olhos fechados — imagem central da série']].forEach(function (c) {
      var t = sessao.termo && sessao.termo[c[0]], M = mats[c[0]] || [];
      if (!M.length || !t || !t.roi) return;
      recalcular(c[0]);
      figs[c[0]] = P.termografia.figuraRelatorio(M[Math.floor((M.length - 1) / 2)], t.roi, t.res, c[1]);
    });
    var url = figs;
    tela(7, '<h2>Relatório</h2><div class="previa">' + P.relatorio.gerar(sessao, participante, url) + '</div>' +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="pdfRel" class="grande">Gerar PDF (imprimir → salvar como PDF)</button><button id="fim">Concluir</button></div>',
      function () {
        $('#voltar').onclick = sessao.local === 'campo' ? sinais : complementar;
        $('#pdfRel').onclick = function () { P.relatorio.imprimir(sessao, participante, url); };
        $('#fim').onclick = inicio;
      });
  }

  inicio();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
