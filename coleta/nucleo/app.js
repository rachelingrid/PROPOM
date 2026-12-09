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
  var app = $('#app'), sessao = null, participante = null, img = null, rois = [], cronometro = null;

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
    sessao = null; participante = null; img = null; rois = [];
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
    sessao = { id: P.db.novoId(), local: local, inicio: new Date().toISOString(), dados: {}, exclusao: {}, historico: {}, questionarios: {}, termo: {}, etapa: 0 };
    setup();
  }

  function abrir(id) {
    P.db.obter('sessoes', id).then(function (s) {
      sessao = s;
      return s.codigo ? P.db.obter('participantes', s.codigo) : null;
    }).then(function (p) {
      participante = p;
      return P.db.porIndice('matrizes', 'sessao_id', sessao.id);
    }).then(function (ms) {
      if (ms && ms.length) { var m = ms[0]; img = { T: m.dados, meta: m.meta, largura: m.largura, altura: m.altura }; rois = [sessao.termo.od && sessao.termo.od.roi, sessao.termo.oe && sessao.termo.oe.roi]; }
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
    function lista(arr, obj, pref, extra) {
      return arr.map(function (k) { return '<label class="check"><input type="checkbox" data-' + pref + '="' + k.id + '"' + (obj[k.id] ? ' checked' : '') + '> ' + esc(k.texto) + (extra ? ' <span class="cod">' + esc(k[extra]) + '</span>' : '') + (k.nivel === 1 ? ' <b class="alerta">impede a termografia</b>' : '') + '</label>'; }).join('');
    }
    tela(2, '<h2>Critérios (coleta-se tudo; a exclusão é decidida na análise)</h2>' + lista(C.CRITERIOS, ex, 'ex') +
      '<h2>Histórico clínico (CID-10)</h2>' + lista(C.CONDICOES, hi, 'hi', 'cid') +
      '<h2>Medicações em uso (classe ATC)</h2>' + lista(C.MEDICACOES, hi, 'hi', 'atc') +
      campoNum('vacinas_covid_doses', 'Doses de vacina contra COVID-19', sessao.dados.vacinas_covid_doses) +
      '<label>Observação livre<textarea id="obs">' + esc(sessao.dados.observacao) + '</textarea></label>' +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Seguir para aclimatação</button></div>',
      function () {
        $('#voltar').onclick = cadastro;
        $('#seguir').onclick = function () {
          app.querySelectorAll('[data-ex]').forEach(function (c) { ex[c.getAttribute('data-ex')] = c.checked; });
          app.querySelectorAll('[data-hi]').forEach(function (c) { hi[c.getAttribute('data-hi')] = c.checked; });
          sessao.dados.vacinas_covid_doses = num('vacinas_covid_doses'); sessao.dados.observacao = val('obs');
          var av = C.avaliar(ex);
          if (av.impede_termografia) alert('Atenção: há critério que impede a termografia hoje. O restante da coleta segue normalmente.');
          sessao.etapa = 3; salvar().then(aclimatacao);
        };
      });
  }

  // ---------------- 4. Aclimatação ----------------
  function aclimatacao() {
    var A = P.questionarios.ACLIMATACAO, d = sessao.dados, q = sessao.questionarios;
    var html = '<h2>Aclimatação — ' + A.total_min + ' min sem falar</h2>' +
      '<p class="nota">Higiene do rosto (água mineral em temperatura ambiente, sabão neutro), secar encostando papel toalha. Depois: ' + A.questionarios_min + ' min de questionários e ' + A.video_min + ' min só de vídeo.</p>' +
      '<div class="crono"><span id="tempo">--:--</span> <span id="fase"></span></div>' +
      '<div class="botoes"><button id="iniciar">' + (d.aclim_inicio ? 'Cronômetro em andamento' : 'Iniciar aclimatação') + '</button></div>';
    if (sessao.local === 'campo') html += '<h3>Contexto de campo</h3>' +
      '<label>Conforto térmico<select id="conforto_termico"><option></option><option>frio</option><option>confortável</option><option>calor</option></select></label>' +
      '<label>Suor no rosto<select id="suor"><option></option><option>não</option><option>leve</option><option>evidente</option></select></label>' +
      '<label>Veio do sol ou andando?<select id="veio_do_sol_ou_andando"><option></option><option>não</option><option>sol</option><option>andando</option><option>ambos</option></select></label>' +
      '<label>Usa óculos?<select id="oculos"><option></option><option>não</option><option>sim, retirou</option></select></label>';
    P.questionarios.LISTA.forEach(function (Qn) {
      html += '<details><summary>' + esc(Qn.nome) + '</summary>' + Qn.itens.map(function (it) {
        return '<fieldset><legend>' + esc(it.texto) + '</legend>' + Qn.opcoes.map(function (o) {
          return '<label class="opt"><input type="radio" name="' + it.id + '" value="' + o[0] + '"' + (q[it.id] === o[0] ? ' checked' : '') + '> ' + esc(o[1]) + '</label>';
        }).join('') + '</fieldset>';
      }).join('') + '</details>';
    });
    html += '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">Aclimatação concluída → termografia</button></div>';
    tela(3, html, function () {
      ['conforto_termico', 'suor', 'veio_do_sol_ou_andando', 'oculos'].forEach(function (k) { if ($('#' + k)) $('#' + k).value = d[k] || ''; });
      function tick() {
        if (!d.aclim_inicio) return;
        var s = Math.floor((Date.now() - new Date(d.aclim_inicio)) / 1000), rest = A.total_min * 60 - s;
        var t = Math.max(0, rest); $('#tempo').textContent = ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2);
        $('#fase').textContent = rest <= 0 ? 'PRONTO PARA A FOTO' : s < A.questionarios_min * 60 ? 'questionários' : 'somente vídeo — recolher o tablet';
      }
      clearInterval(cronometro); cronometro = setInterval(function () { if ($('#tempo')) tick(); else clearInterval(cronometro); }, 1000); tick();
      $('#iniciar').onclick = function () { if (!d.aclim_inicio) { d.aclim_inicio = new Date().toISOString(); salvar(); this.textContent = 'Cronômetro em andamento'; tick(); } };
      app.querySelectorAll('input[type=radio]').forEach(function (r) { r.onchange = function () { q[r.name] = r.value; salvar(); }; });
      $('#voltar').onclick = criterios;
      $('#seguir').onclick = function () {
        ['conforto_termico', 'suor', 'veio_do_sol_ou_andando', 'oculos'].forEach(function (k) { if ($('#' + k)) d[k] = val(k); });
        if (!d.aclim_inicio) { alert('Inicie o cronômetro de aclimatação.'); return; }
        var dec = (Date.now() - new Date(d.aclim_inicio)) / 60000;
        if (dec < A.total_min && !confirm('Só passaram ' + dec.toFixed(1) + ' min. Seguir mesmo assim? (fica registrado)')) return;
        d.aclim_fim = new Date().toISOString(); sessao.etapa = 4; salvar().then(termografia);
      };
    });
  }

  // ---------------- 5. Termografia ----------------
  function termografia() {
    var t = sessao.termo, impede = P.cadastro.avaliar(sessao.exclusao).impede_termografia;
    tela(4, '<h2>Termografia da face</h2>' + (impede ? '<p class="alerta">Critério de nível 1 marcado: termografia não deve ser feita hoje.</p>' : '') +
      '<p class="nota">Sentado, lente na altura dos olhos, 50 cm, perpendicular. Carregue o JPG da UTi320E e toque perto do canto medial do olho DIREITO do participante (lado esquerdo da imagem), depois do ESQUERDO.</p>' +
      '<label class="botao">Carregar JPG da câmera<input id="jpg" type="file" accept=".jpg,.jpeg,image/jpeg" hidden></label>' +
      '<p id="instr" class="nota"></p><canvas id="cv" class="termo"></canvas><div id="metr"></div>' +
      '<div class="botoes"><button id="refazer">Refazer ROIs</button><button id="voltar">Voltar</button><button id="seguir" class="grande">Seguir</button></div>',
      function () {
        var cv = $('#cv');
        function instr() { $('#instr').textContent = !img ? '' : !rois[0] ? 'Toque no canto medial do olho DIREITO.' : !rois[1] ? 'Toque no canto medial do olho ESQUERDO.' : 'ROIs definidas.'; }
        function mostrar() {
          if (!img) return;
          P.termografia.desenhar(cv, img, rois); instr();
          if (rois[0] && rois[1]) {
            t.od = { roi: rois[0], m: P.termografia.metricas(img.T, rois[0]) };
            t.oe = { roi: rois[1], m: P.termografia.metricas(img.T, rois[1]) };
            var dif = P.termografia.diferenca(t.od.m, t.oe.m);
            $('#metr').innerHTML = '<table><tr><th>°C</th><th>OD</th><th>OE</th><th>D−E</th></tr>' + P.termografia.NOMES.map(function (n) {
              var dd = n === 'variancia' ? 4 : 2; return '<tr><th>' + n + '</th><td>' + t.od.m[n].toFixed(dd) + '</td><td>' + t.oe.m[n].toFixed(dd) + '</td><td>' + dif[n].toFixed(dd) + '</td></tr>';
            }).join('') + '</table>';
          } else $('#metr').innerHTML = '';
        }
        $('#jpg').onchange = function (e) {
          var f = e.target.files[0]; if (!f) return;
          lerArquivo(f).then(function (buf) {
            try { img = P.termografia.lerJPG(buf); } catch (er) { alert('Arquivo recusado: ' + er.message); return; }
            rois = []; t.arquivo = f.name; t.meta = img.meta; t.foto_em = new Date().toISOString();
            if (sessao.dados.aclim_fim) sessao.dados.intervalo_aclim_foto_s = Math.round((Date.now() - new Date(sessao.dados.aclim_fim)) / 1000);
            P.db.salvar('matrizes', { id: sessao.id + '_face', sessao_id: sessao.id, rotulo: 'face', largura: 320, altura: 240, dados: img.T, meta: img.meta, arquivo: f.name });
            mostrar();
          });
        };
        cv.onclick = function (e) {
          if (!img || (rois[0] && rois[1])) return;
          var r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) * 320 / r.width), y = Math.floor((e.clientY - r.top) * 240 / r.height);
          rois.push(P.termografia.localizarROI(img.T, x, y)); mostrar(); salvar();
        };
        $('#refazer').onclick = function () { rois = []; delete t.od; delete t.oe; mostrar(); };
        $('#voltar').onclick = aclimatacao;
        $('#seguir').onclick = function () { sessao.etapa = 5; salvar().then(sinais); };
        mostrar();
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
            $('#resPdf').innerHTML = r.valores.bia_texto_tem_conteudo ? n + ' de ' + P.bioimpedancia.CAMPOS.length + ' campos lidos. Confira.' : '<span class="alerta">PDF sem texto selecionável — digite os valores.</span>';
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
    var url = '';
    if (img) { var cv = document.createElement('canvas'); P.termografia.desenhar(cv, img, rois); url = cv.toDataURL('image/png'); }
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
