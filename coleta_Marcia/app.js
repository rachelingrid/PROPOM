/*
 * Coleta Márcia — fluxo da sessão
 * Projeto "Termografia Infravermelha como Ferramenta de Estudo do Envelhecimento Fisiológico" (PEB/COPPE/UFRJ)
 * App: © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 *
 * Fluxo: Início → Ambiente e aclimatação (cronômetro) → Voluntário → Questionário de saúde
 *        → Orientações de preparo → Exames (+ bioimpedância Avanutri) → MEEM → Imagens térmicas → Resumo
 * Banco PRÓPRIO no aparelho (IndexedDB "marcia_coleta"), separado do app ProPOM.
 */
(function () {
  'use strict';
  var F = MARCIA.form, $ = function (s) { return document.querySelector(s); };
  var app = $('#app'), s = null, relogio = null, oclusaoTimer = null;
  var ETAPAS = ['Ambiente', 'Voluntário', 'Saúde', 'Orientações', 'Exames', 'MEEM', 'Imagens', 'Resumo'];
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = '../coleta/04-bioimpedancia/vendor/pdf.worker.min.js';

  // ---------------- banco ----------------
  var db = (function () {
    var con = null;
    function abrir() {
      if (con) return Promise.resolve(con);
      return new Promise(function (ok, er) {
        var r = indexedDB.open('marcia_coleta', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('sessoes', { keyPath: 'id' }); };
        r.onsuccess = function () { con = r.result; ok(con); }; r.onerror = function () { er(r.error); };
      });
    }
    function op(modo, fn) {
      return abrir().then(function (d) {
        return new Promise(function (ok, er) {
          var tx = d.transaction('sessoes', modo), q = fn(tx.objectStore('sessoes')), res;
          if (q) q.onsuccess = function () { res = q.result; };
          tx.oncomplete = function () { ok(res); }; tx.onerror = function () { er(tx.error); };
        });
      });
    }
    return {
      salvar: function (o) { return op('readwrite', function (st) { return st.put(o); }); },
      obter: function (id) { return op('readonly', function (st) { return st.get(id); }); },
      todas: function () { return op('readonly', function (st) { return st.getAll(); }); }
    };
  })();

  function codigo() {
    var d = new Date(), a = new Uint8Array(2); crypto.getRandomValues(a);
    var r = ((a[0] << 8) | a[1]).toString(16).toUpperCase(); while (r.length < 4) r = '0' + r;
    return 'EF-' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + r;
  }
  function salvar() { return s ? db.salvar(s) : Promise.resolve(); }
  function esc(v) { return String(v === undefined || v === null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mmss(seg) { seg = Math.max(0, Math.floor(seg)); return ('0' + Math.floor(seg / 60)).slice(-2) + ':' + ('0' + seg % 60).slice(-2); }
  function idade(nasc, ref) {
    if (!nasc) return ''; var n = new Date(nasc), d = ref ? new Date(ref) : new Date(), a = d.getFullYear() - n.getFullYear();
    if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) a--; return a;
  }

  // ---------------- campos genéricos ----------------
  function campo(f, obj) {
    var v = obj[f.id], h = '<div class="campo" data-campo="' + f.id + '"' + (f.se ? ' data-se="' + f.se + '"' : '') + '>';
    if (f.tipo === 'simnao') {
      h += '<span class="rot">' + esc(f.rotulo) + '</span><span class="simnao">' + ['Sim', 'Não'].map(function (o) {
        return '<label><input type="radio" name="' + f.id + '" value="' + o + '"' + (v === o ? ' checked' : '') + '> ' + o + '</label>';
      }).join('') + '</span>';
    } else if (f.tipo === 'select') {
      h += '<label>' + esc(f.rotulo) + '<select name="' + f.id + '"><option value=""></option>' + f.op.map(function (o) { return '<option' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>';
    } else if (f.tipo === 'textarea') {
      h += '<label>' + esc(f.rotulo) + '<textarea name="' + f.id + '">' + esc(v) + '</textarea></label>';
    } else {
      h += '<label>' + esc(f.rotulo) + '<input name="' + f.id + '" type="' + f.tipo + '"' + (f.tipo === 'number' ? ' step="any" inputmode="decimal"' : '') + ' value="' + esc(v) + '"></label>';
    }
    return h + '</div>';
  }
  function marcas(itens, obj) {
    return '<div class="marcas">' + itens.map(function (i) { return '<label class="check"><input type="checkbox" name="' + i.id + '"' + (obj[i.id] ? ' checked' : '') + '> ' + esc(i.rotulo) + '</label>'; }).join('') + '</div>';
  }
  function ler(obj) {
    app.querySelectorAll('[name]').forEach(function (e) {
      if (e.type === 'radio') { if (e.checked) obj[e.name] = e.value; }
      else if (e.type === 'checkbox') obj[e.name] = e.checked ? 1 : 0;
      else if (e.type === 'number') obj[e.name] = e.value === '' ? '' : Number(e.value.replace(',', '.'));
      else obj[e.name] = e.value;
    });
  }
  function condicionais(obj) {
    function aplicar() {
      app.querySelectorAll('[data-se]').forEach(function (d) {
        var m = app.querySelector('input[name="' + d.getAttribute('data-se') + '"]:checked');
        d.hidden = !(m && m.value === 'Sim');
      });
    }
    app.querySelectorAll('input[type=radio]').forEach(function (r) { r.addEventListener('change', aplicar); });
    aplicar();
  }

  // ---------------- tela ----------------
  function cabecalho(n) {
    var a = s && s.aclim_inicio ? Math.floor((Date.now() - new Date(s.aclim_inicio)) / 1000) : null;
    return '<ol class="passos">' + ETAPAS.map(function (t, i) { return '<li class="' + (i === n ? 'atual' : i < n ? 'feito' : '') + '">' + t + '</li>'; }).join('') + '</ol>' +
      '<div class="barra"><span class="etiqueta">FASE ' + esc(s.fase) + (s.codigo ? ' · ' + esc(s.codigo) : '') + '</span>' +
      '<span class="aclim">Aclimatação: <b id="aclimT">' + (a === null ? 'não iniciada' : mmss(a)) + '</b></span></div>';
  }
  function tela(n, corpo, depois) {
    app.innerHTML = cabecalho(n) + corpo; window.scrollTo(0, 0);
    clearInterval(relogio);
    relogio = setInterval(function () { var e = $('#aclimT'); if (!e || !s || !s.aclim_inicio) return; e.textContent = mmss((Date.now() - new Date(s.aclim_inicio)) / 1000); }, 1000);
    if (depois) depois();
  }
  function navegacao(voltar, seguir, txt) {
    return '<div class="botoes"><button id="voltar">Voltar</button><button id="seguir" class="grande">' + (txt || 'Salvar e seguir') + '</button></div>';
  }
  function ligar(voltar, seguir, obj) {
    $('#voltar').onclick = function () { if (obj) ler(obj); salvar().then(voltar); };
    $('#seguir').onclick = function () { if (obj) ler(obj); var r = seguir(); if (r !== false) salvar(); };
  }
  var FLUXO;

  // ---------------- 0. Início ----------------
  function inicio() {
    s = null; clearInterval(relogio);
    db.todas().then(function (ss) {
      ss.sort(function (a, b) { return (b.inicio || '').localeCompare(a.inicio || ''); });
      app.innerHTML = '<h1>Coleta — Envelhecimento Fisiológico</h1>' +
        '<p class="sub">Termografia Infravermelha como Ferramenta de Estudo do Envelhecimento Fisiológico · PEB/COPPE/UFRJ</p>' +
        '<h2>Nova sessão</h2><div class="linha"><label>Fase<select id="fase"><option>1</option><option>2</option><option>3</option></select></label>' +
        '<label>Avaliador<input id="avaliador"></label><label>Código (fases 2 e 3)<input id="codAnt" placeholder="EF-AAMM-XXXX"></label></div>' +
        '<div class="botoes"><button id="nova" class="grande">Iniciar — participante chegou</button></div>' +
        '<h2>Sessões neste aparelho (' + ss.length + ')</h2>' +
        (ss.length ? '<table class="lista"><tr><th>Início</th><th>Código</th><th>Fase</th><th>Situação</th><th></th></tr>' + ss.slice(0, 40).map(function (x) {
          return '<tr><td>' + esc((x.inicio || '').slice(0, 16).replace('T', ' ')) + '</td><td>' + esc(x.codigo) + '</td><td>' + esc(x.fase) + '</td><td>' + (x.concluida ? 'concluída' : 'em andamento') + '</td><td><button data-abrir="' + x.id + '">Abrir</button></td></tr>';
        }).join('') + '</table>' : '<p class="sub">Nenhuma sessão ainda.</p>') +
        '<h2>Exportação</h2><div class="botoes"><button id="csv">Exportar CSV para análise</button><button id="json">Backup completo (JSON)</button>' +
        '<label class="botao">Restaurar backup<input id="rest" type="file" accept=".json" hidden></label></div>' +
        '<div class="aviso-dados"><p><strong>Os dados ficam só neste aparelho e neste navegador.</strong> Use sempre o mesmo aparelho. Para levar a outro aparelho: Backup completo aqui e Restaurar backup no outro. Faça o backup ao fim de cada dia.</p>' +
        '<p class="nota">O CSV não contém nome, endereço, telefones, e-mail nem data de nascimento. O JSON contém tudo: guarde em local seguro e nunca envie ao GitHub.</p></div>';
      $('#nova').onclick = function () {
        var ant = $('#codAnt').value.trim().toUpperCase(), base = ant ? ss.filter(function (x) { return x.codigo === ant; }).sort(function (a, b) { return (b.inicio || '').localeCompare(a.inicio || ''); })[0] : null;
        if (ant && !base) { alert('Código não encontrado neste aparelho.'); return; }
        s = { id: 'M' + Date.now().toString(36), versao_app: 1, fase: $('#fase').value, avaliador: $('#avaliador').value, inicio: new Date().toISOString(),
              codigo: base ? base.codigo : codigo(), ident: base ? JSON.parse(JSON.stringify(base.ident)) : {}, vol: base ? JSON.parse(JSON.stringify(base.vol)) : {},
              amb: {}, saude: {}, prep: {}, exames: {}, bia: {}, meem: {}, img: {}, etapa: 0 };
        salvar().then(ambiente);
      };
      app.querySelectorAll('[data-abrir]').forEach(function (b) { b.onclick = function () { db.obter(b.getAttribute('data-abrir')).then(function (x) { s = x; FLUXO[s.etapa || 0](); }); }; });
      $('#csv').onclick = function () { baixar('envelhecimento_coleta_' + carimbo() + '.csv', csv(ss), 'text/csv;charset=utf-8'); };
      $('#json').onclick = function () { baixar('envelhecimento_backup_' + carimbo() + '.json', JSON.stringify({ formato: 'marcia-coleta-backup', versao: 1, gerado_em: new Date().toISOString(), sessoes: ss }), 'application/json'); };
      $('#rest').onchange = function (e) {
        var f = e.target.files[0]; if (!f) return;
        f.text().then(function (t) { var j = JSON.parse(t); if (j.formato !== 'marcia-coleta-backup') throw new Error('não é um backup deste app'); return Promise.all(j.sessoes.map(db.salvar)).then(function () { return j.sessoes.length; }); })
          .then(function (n) { alert(n + ' sessões restauradas.'); inicio(); }).catch(function (er) { alert('Erro: ' + er.message); });
      };
    });
  }

  // ---------------- 1. Ambiente e aclimatação ----------------
  function ambiente() {
    var a = s.amb;
    tela(0, '<h2>Ambiente e aclimatação</h2>' +
      campo({ id: 'temp_sala', rotulo: 'Temperatura da sala (°C)', tipo: 'number' }, a) + campo({ id: 'ur', rotulo: 'Umidade relativa (%)', tipo: 'number' }, a) +
      '<div class="botoes"><button id="aclim" class="grande">' + (s.aclim_inicio ? 'Aclimatação iniciada às ' + new Date(s.aclim_inicio).toTimeString().slice(0, 5) : 'Iniciar contador de aclimatação') + '</button></div>' +
      '<p class="nota">O contador fica visível no topo de todas as telas até a coleta das imagens térmicas.</p>' + navegacao(),
      function () {
        $('#aclim').onclick = function () { if (s.aclim_inicio) return; ler(a); s.aclim_inicio = new Date().toISOString(); salvar(); this.textContent = 'Aclimatação iniciada às ' + new Date().toTimeString().slice(0, 5); };
        ligar(inicio, function () {
          if (a.temp_sala === '' || a.ur === '') { alert('Registre temperatura e umidade.'); return false; }
          if (!s.aclim_inicio && !confirm('O contador de aclimatação não foi iniciado. Seguir mesmo assim?')) return false;
          s.etapa = 1; salvar().then(voluntario);
        }, a);
      });
  }

  // ---------------- 2. Voluntário ----------------
  function voluntario() {
    tela(1, '<h2>Informações do voluntário</h2><div class="grade">' + F.IDENT.map(function (f) { return campo(f, s.ident); }).join('') + '</div>' +
      '<div class="grade">' + F.VOLUNTARIO.map(function (f) { return campo(f, s.vol); }).join('') + '</div>' +
      '<label class="check grande-check"><input type="checkbox" id="tcle"' + (s.tcle ? ' checked' : '') + '> TCLE lido, rubricado e assinado (duas vias)</label>' + navegacao(),
      function () {
        condicionais();
        ligar(ambiente, function () {
          var ok = true;
          app.querySelectorAll('[name]').forEach(function (e) {
            var dest = F.IDENT.some(function (f) { return f.id === e.name; }) ? s.ident : s.vol;
            if (e.type === 'radio') { if (e.checked) dest[e.name] = e.value; } else dest[e.name] = e.value;
          });
          if (!s.ident.nome || !s.ident.nascimento) { alert('Nome e data de nascimento são obrigatórios.'); ok = false; }
          else if (!$('#tcle').checked) { alert('Confirme o TCLE antes de seguir.'); ok = false; }
          if (!ok) return false;
          s.tcle = 1; s.etapa = 2; salvar().then(saude);
        });
      });
  }

  // ---------------- 3. Questionário de saúde ----------------
  function saude() {
    var q = s.saude, fem = s.vol.sexo === 'Feminino';
    tela(2, '<h2>Histórico de saúde</h2>' + F.HISTORICO.filter(function (f) { return !f.so || fem; }).map(function (f) { return campo(f, q); }).join('') +
      '<h2>Você apresenta algum destes sintomas?</h2>' + F.SINTOMAS.map(function (g) { return '<h3>' + g.grupo + '</h3>' + marcas(g.itens, q); }).join('') +
      campo({ id: 'sint_dor_outro', rotulo: 'Outro local de dor', tipo: 'text' }, q) +
      '<h2>Você tem ou já teve alguma destas doenças?</h2>' + marcas(F.DOENCAS, q) + campo({ id: 'doenca_outras', rotulo: 'Outras', tipo: 'text' }, q) +
      '<div id="alertas"></div>' + navegacao(),
      function () {
        condicionais();
        function alertas() { ler(q); var a = avaliar(s); $('#alertas').innerHTML = a.textos.length ? '<p class="sinal">' + a.textos.map(esc).join('<br>') + '</p>' : ''; }
        app.querySelectorAll('input').forEach(function (e) { e.addEventListener('change', alertas); }); alertas();
        ligar(voluntario, function () { s.etapa = 3; salvar().then(orientacoes); }, q);
      });
  }

  // ---------------- 4. Orientações ----------------
  function orientacoes() {
    var p = s.prep;
    tela(3, '<h2>Orientações de preparo — o voluntário cumpriu?</h2><p class="nota">Marque o que foi cumprido. O que ficar desmarcado é registrado como não cumprido e sinalizado para a análise.</p>' +
      marcas(F.ORIENTACOES, p) + campo({ id: 'prep_obs', rotulo: 'Observações sobre o preparo', tipo: 'textarea' }, p) + navegacao(),
      function () { ligar(saude, function () { s.etapa = 4; salvar().then(exames); }, p); });
  }

  // ---------------- 5. Exames ----------------
  function exames() {
    var e = s.exames, impede = avaliar(s).impede_bia;
    tela(4, '<h2>Exames</h2>' + F.EXAMES.map(function (f) { return campo(f, e); }).join('') +
      '<p class="nota" id="maxPreensao"></p>' +
      '<h2>Bioimpedância — Avanutri</h2>' + (impede ? '<p class="sinal">Marca-passo / implante eletrônico ou gravidez registrados: a bioimpedância NÃO deve ser feita.</p>' : '') +
      '<label class="botao">Carregar PDF da Avanutri<input id="pdf" type="file" accept=".pdf,application/pdf" hidden></label><p id="resPdf" class="nota">Confira os valores lidos; corrija se necessário.</p>' +
      '<div class="grade">' + MARCIA_BIA().map(function (c) { return campo({ id: c.id, rotulo: c.rotulo, tipo: 'number' }, s.bia); }).join('') + '</div>' + navegacao(),
      function () {
        function maxP() { var v = ['preensao_1', 'preensao_2', 'preensao_3'].map(function (k) { var x = app.querySelector('[name=' + k + ']').value; return x === '' ? NaN : Number(x.replace(',', '.')); }).filter(function (x) { return !isNaN(x); });
          $('#maxPreensao').textContent = v.length ? 'Maior valor: ' + Math.max.apply(null, v) + ' kgf · média: ' + (v.reduce(function (a, b) { return a + b; }, 0) / v.length).toFixed(1) + ' kgf' : ''; }
        ['preensao_1', 'preensao_2', 'preensao_3'].forEach(function (k) { app.querySelector('[name=' + k + ']').addEventListener('input', maxP); }); maxP();
        $('#pdf').onchange = function (ev) {
          var f = ev.target.files[0]; if (!f) return;
          f.arrayBuffer().then(PROPOM.bioimpedancia.lerPDF).then(function (r) {
            var n = 0; MARCIA_BIA().forEach(function (c) { var v = r.valores[c.id]; if (v !== '' && v !== undefined) { app.querySelector('[name=' + c.id + ']').value = v; n++; } });
            s.bia_arquivo = f.name;
            $('#resPdf').innerHTML = n + ' de ' + MARCIA_BIA().length + ' campos lidos. Confira.' + (r.avisos && r.avisos.length ? '<br><span class="alerta">' + esc(r.avisos.join(' · ')) + '</span>' : '');
          }).catch(function (er) { $('#resPdf').innerHTML = '<span class="alerta">Erro ao ler o PDF: ' + esc(er.message) + '</span>'; });
        };
        $('#voltar').onclick = function () { lerExames(); salvar().then(orientacoes); };
        $('#seguir').onclick = function () { lerExames(); s.etapa = 5; salvar().then(meem); };
      });
    function lerExames() {
      app.querySelectorAll('[name]').forEach(function (el) {
        var dest = el.name.indexOf('bia_') === 0 ? s.bia : e;
        dest[el.name] = el.type === 'number' ? (el.value === '' ? '' : Number(el.value.replace(',', '.'))) : el.value;
      });
    }
  }
  function MARCIA_BIA() { return PROPOM.bioimpedancia.CAMPOS; }

  // ---------------- 6. MEEM ----------------
  function meem() {
    var m = s.meem;
    tela(5, '<h2>Mini Exame do Estado Mental</h2><p class="nota">Marque cada item acertado (1 ponto).</p>' +
      F.MEEM.map(function (d) { return '<h3>' + d.dominio + '</h3>' + marcas(d.itens, m); }).join('') +
      '<p class="escore">Escore: <b id="meemT">0</b> / 30</p><p class="nota">Referências: ' + esc(F.MEEM_REF) + '</p>' + navegacao(),
      function () {
        function tot() { var t = 0; app.querySelectorAll('.marcas input:checked').forEach(function () { t++; }); $('#meemT').textContent = t; }
        app.querySelectorAll('.marcas input').forEach(function (c) { c.addEventListener('change', tot); }); tot();
        ligar(exames, function () { s.etapa = 6; salvar().then(imagens); }, m);
      });
  }

  // ---------------- 7. Imagens térmicas ----------------
  function imagens() {
    var g = s.img;
    tela(6, '<h2>Coleta de imagens térmicas</h2>' +
      '<div class="linha">' + campo({ id: 'img_horario', rotulo: 'Horário', tipo: 'time' }, g) + campo({ id: 'img_temp_sala', rotulo: 'Temp. sala (°C)', tipo: 'number' }, g) + campo({ id: 'img_ur', rotulo: 'UR (%)', tipo: 'number' }, g) + '</div>' +
      '<table class="regioes"><tr><th>Região</th><th>R1</th><th>R2</th><th>R3</th></tr>' + F.IMAGENS.map(function (r) {
        return '<tr><td>' + esc(r.rotulo) + '</td>' + F.REPETICOES.map(function (k) { return '<td><input type="checkbox" name="' + r.id + '_' + k + '"' + (g[r.id + '_' + k] ? ' checked' : '') + '></td>'; }).join('') + '</tr>';
      }).join('') + '</table>' +
      '<h3>Mãos — antes e depois da compressão (manguito no braço esquerdo, 2 min)</h3>' +
      '<table class="regioes"><tr><th></th><th>R1</th><th>R2</th><th>R3</th></tr>' + [['img_maos_pre', 'Mãos antes da compressão'], ['img_maos_pos', 'Mãos após liberar o manguito']].map(function (r) {
        return '<tr><td>' + r[1] + '</td>' + F.REPETICOES.map(function (k) { return '<td><input type="checkbox" name="' + r[0] + '_' + k + '"' + (g[r[0] + '_' + k] ? ' checked' : '') + '></td>'; }).join('') + '</tr>';
      }).join('') + '</table>' +
      campo({ id: 'oclusao_pressao', rotulo: 'Pressão do manguito (mmHg)', tipo: 'number' }, g) +
      '<div class="crono"><span id="ocl">' + mmss(F.OCLUSAO_S) + '</span></div><div class="botoes"><button id="oclIni">Inflar manguito — iniciar 2 min</button></div>' +
      '<p class="nota" id="oclInf">' + (g.oclusao_inicio ? 'Oclusão iniciada às ' + esc(g.oclusao_inicio.slice(11, 19)) + (g.oclusao_fim ? ', liberada às ' + esc(g.oclusao_fim.slice(11, 19)) : '') : '') + '</p>' +
      campo({ id: 'img_obs', rotulo: 'Observações', tipo: 'textarea' }, g) + navegacao(null, null, 'Concluir coleta'),
      function () {
        if (!g.img_horario) app.querySelector('[name=img_horario]').value = new Date().toTimeString().slice(0, 5);
        if (g.img_temp_sala === undefined && s.amb.temp_sala !== '') { app.querySelector('[name=img_temp_sala]').value = s.amb.temp_sala; app.querySelector('[name=img_ur]').value = s.amb.ur; }
        $('#oclIni').onclick = function () {
          ler(g); g.oclusao_inicio = new Date().toISOString(); delete g.oclusao_fim; salvar();
          if (s.aclim_inicio && !s.aclim_tempo_s) s.aclim_tempo_s = Math.round((Date.now() - new Date(s.aclim_inicio)) / 1000);
          clearInterval(oclusaoTimer);
          oclusaoTimer = setInterval(function () {
            var rest = F.OCLUSAO_S - (Date.now() - new Date(g.oclusao_inicio)) / 1000, e = $('#ocl'); if (!e) { clearInterval(oclusaoTimer); return; }
            e.textContent = mmss(rest);
            if (rest <= 0) { clearInterval(oclusaoTimer); g.oclusao_fim = new Date().toISOString(); salvar(); e.textContent = 'LIBERAR O MANGUITO'; $('#oclInf').textContent = 'Oclusão de ' + F.OCLUSAO_S + ' s concluída. Libere e faça as imagens das mãos.'; if (navigator.vibrate) navigator.vibrate([400, 200, 400]); }
          }, 250);
        };
        ligar(meem, function () {
          if (s.aclim_inicio && !s.aclim_tempo_s) s.aclim_tempo_s = Math.round((Date.now() - new Date(s.aclim_inicio)) / 1000);
          s.concluida = true; s.etapa = 7; salvar().then(resumo);
        }, g);
      });
  }

  // ---------------- 8. Resumo ----------------
  function resumo() {
    var a = avaliar(s), e = s.exames, mt = escoreMeem(s);
    tela(7, '<h2>Resumo da sessão</h2>' + (a.textos.length ? '<p class="sinal">' + a.textos.map(esc).join('<br>') + '</p>' : '<p class="ok">Nenhum alerta.</p>') +
      '<table><tr><th>Código</th><td>' + esc(s.codigo) + '</td><th>Fase</th><td>' + esc(s.fase) + '</td></tr>' +
      '<tr><th>Idade</th><td>' + idade(s.ident.nascimento, s.inicio) + ' anos</td><th>Ambiente</th><td>' + esc(s.amb.temp_sala) + ' °C · ' + esc(s.amb.ur) + '% UR</td></tr>' +
      '<tr><th>Aclimatação até as imagens</th><td>' + (s.aclim_tempo_s ? mmss(s.aclim_tempo_s) : '—') + '</td><th>MEEM</th><td>' + mt + ' / 30</td></tr>' +
      '<tr><th>PA</th><td>' + esc(e.pas) + ' / ' + esc(e.pad) + ' mmHg</td><th>FC · SpO₂</th><td>' + esc(e.fc) + ' bpm · ' + esc(e.spo2) + ' %</td></tr>' +
      '<tr><th>Preensão (máx.)</th><td>' + maxPreensao(e) + ' kgf</td><th>Água corporal total</th><td>' + esc(s.bia.bia_agua_total_l) + ' L</td></tr>' +
      '<tr><th>Imagens marcadas</th><td colspan="3">' + contaImagens(s) + '</td></tr></table>' +
      '<div class="botoes"><button id="voltar">Voltar</button><button id="fim" class="grande">Concluir</button></div>',
      function () { $('#voltar').onclick = imagens; $('#fim').onclick = inicio; });
  }

  // ---------------- regras ----------------
  function avaliar(x) {
    var q = x.saude || {}, p = x.prep || {}, r = { impede_bia: false, flag: 0, motivos: [], textos: [] };
    if (q.marcapasso === 'Sim') { r.impede_bia = true; r.textos.push('Marca-passo / implante eletrônico: NÃO fazer bioimpedância.'); r.motivos.push('marcapasso'); }
    if (q.gravidez === 'Sim') { r.impede_bia = true; r.textos.push('Gravidez ou suspeita: NÃO fazer bioimpedância.'); r.motivos.push('gravidez'); }
    if (q.vacina_2m === 'Sim') { r.flag = 1; r.motivos.push('vacina_2m'); r.textos.push('Vacina nos últimos 2 meses (sinalizado para análise).'); }
    if (q.hosp_ultimo_ano === 'Sim') { r.flag = 1; r.motivos.push('hosp_ultimo_ano'); r.textos.push('Hospitalização no último ano (sinalizado para análise).'); }
    var nao = F.ORIENTACOES.filter(function (o) { return x.etapa > 3 && !p[o.id] && !(o.id === 'prep_11' && x.vol && x.vol.sexo === 'Feminino'); });
    if (nao.length) { r.flag = 1; r.motivos.push('preparo:' + nao.map(function (o) { return o.id; }).join(',')); r.textos.push(nao.length + ' orientação(ões) de preparo não cumprida(s).'); }
    return r;
  }
  function escoreMeem(x) { var t = 0; F.MEEM.forEach(function (d) { d.itens.forEach(function (i) { if (x.meem && x.meem[i.id]) t++; }); }); return t; }
  function maxPreensao(e) { var v = [e.preensao_1, e.preensao_2, e.preensao_3].filter(function (k) { return k !== '' && k !== undefined; }); return v.length ? Math.max.apply(null, v) : ''; }
  function contaImagens(x) {
    var g = x.img || {}, n = 0, t = 0;
    F.IMAGENS.map(function (r) { return r.id; }).concat(['img_maos_pre', 'img_maos_pos']).forEach(function (id) { F.REPETICOES.forEach(function (k) { t++; if (g[id + '_' + k]) n++; }); });
    return n + ' de ' + t;
  }

  // ---------------- exportação ----------------
  function colunas() {
    var c = ['codigo', 'sessao_id', 'fase', 'avaliador', 'data', 'hora', 'idade', 'tcle', 'amb_temp_sala_C', 'amb_ur_pct', 'aclim_inicio', 'aclim_ate_imagens_s'];
    F.VOLUNTARIO.forEach(function (f) { c.push(f.id); });
    F.HISTORICO.forEach(function (f) { c.push(f.id); });
    F.SINTOMAS.forEach(function (g) { g.itens.forEach(function (i) { c.push(i.id); }); }); c.push('sint_dor_outro');
    F.DOENCAS.forEach(function (i) { c.push(i.id); }); c.push('doenca_outras');
    F.ORIENTACOES.forEach(function (i) { c.push(i.id); }); c.push('prep_n_nao_cumpridas', 'prep_obs');
    c.push('impede_bia', 'flag_analise', 'motivos_flag');
    F.EXAMES.forEach(function (f) { c.push(f.id); }); c.push('preensao_max', 'preensao_media');
    PROPOM.bioimpedancia.CAMPOS.forEach(function (f) { c.push(f.id); }); c.push('bia_arquivo');
    F.MEEM.forEach(function (d) { d.itens.forEach(function (i) { c.push(i.id); }); });
    c.push('meem_orient_temporal', 'meem_orient_espacial', 'meem_memoria_imediata', 'meem_atencao_calculo', 'meem_evocacao', 'meem_linguagem', 'meem_total');
    c.push('img_horario', 'img_temp_sala', 'img_ur');
    F.IMAGENS.map(function (r) { return r.id; }).concat(['img_maos_pre', 'img_maos_pos']).forEach(function (id) { F.REPETICOES.forEach(function (k) { c.push(id + '_' + k); }); });
    c.push('oclusao_pressao', 'oclusao_inicio', 'oclusao_fim', 'oclusao_duracao_s', 'img_obs');
    return c;
  }
  function linha(x) {
    var r = {}, sn = function (v) { return v === 'Sim' ? 1 : v === 'Não' ? 0 : ''; };
    r.codigo = x.codigo; r.sessao_id = x.id; r.fase = x.fase; r.avaliador = x.avaliador; r.data = (x.inicio || '').slice(0, 10); r.hora = (x.inicio || '').slice(11, 16);
    r.idade = idade(x.ident && x.ident.nascimento, x.inicio); r.tcle = x.tcle ? 1 : 0;
    r.amb_temp_sala_C = x.amb.temp_sala; r.amb_ur_pct = x.amb.ur; r.aclim_inicio = x.aclim_inicio || ''; r.aclim_ate_imagens_s = x.aclim_tempo_s || '';
    F.VOLUNTARIO.forEach(function (f) { r[f.id] = f.tipo === 'simnao' ? sn(x.vol[f.id]) : x.vol[f.id]; });
    F.HISTORICO.forEach(function (f) { r[f.id] = f.tipo === 'simnao' ? sn(x.saude[f.id]) : x.saude[f.id]; });
    F.SINTOMAS.forEach(function (g) { g.itens.forEach(function (i) { r[i.id] = x.saude[i.id] ? 1 : 0; }); }); r.sint_dor_outro = x.saude.sint_dor_outro;
    F.DOENCAS.forEach(function (i) { r[i.id] = x.saude[i.id] ? 1 : 0; }); r.doenca_outras = x.saude.doenca_outras;
    var nao = 0; F.ORIENTACOES.forEach(function (i) { r[i.id] = x.etapa > 3 ? (x.prep[i.id] ? 1 : 0) : ''; if (x.etapa > 3 && !x.prep[i.id]) nao++; });
    r.prep_n_nao_cumpridas = x.etapa > 3 ? nao : ''; r.prep_obs = x.prep.prep_obs;
    var a = avaliar(x); r.impede_bia = a.impede_bia ? 1 : 0; r.flag_analise = a.flag; r.motivos_flag = a.motivos.join('|');
    F.EXAMES.forEach(function (f) { r[f.id] = x.exames[f.id]; });
    r.preensao_max = maxPreensao(x.exames);
    var pv = [x.exames.preensao_1, x.exames.preensao_2, x.exames.preensao_3].filter(function (k) { return k !== '' && k !== undefined; });
    r.preensao_media = pv.length ? pv.reduce(function (p, q) { return p + q; }, 0) / pv.length : '';
    PROPOM.bioimpedancia.CAMPOS.forEach(function (f) { r[f.id] = x.bia[f.id]; }); r.bia_arquivo = x.bia_arquivo;
    var dom = ['meem_orient_temporal', 'meem_orient_espacial', 'meem_memoria_imediata', 'meem_atencao_calculo', 'meem_evocacao', 'meem_linguagem'];
    F.MEEM.forEach(function (d, k) { var t = 0; d.itens.forEach(function (i) { r[i.id] = x.meem[i.id] ? 1 : 0; t += r[i.id]; }); r[dom[k]] = x.etapa > 5 ? t : ''; });
    r.meem_total = x.etapa > 5 ? escoreMeem(x) : '';
    var g = x.img; r.img_horario = g.img_horario; r.img_temp_sala = g.img_temp_sala; r.img_ur = g.img_ur;
    F.IMAGENS.map(function (q) { return q.id; }).concat(['img_maos_pre', 'img_maos_pos']).forEach(function (id) { F.REPETICOES.forEach(function (k) { r[id + '_' + k] = g[id + '_' + k] ? 1 : 0; }); });
    r.oclusao_pressao = g.oclusao_pressao; r.oclusao_inicio = g.oclusao_inicio; r.oclusao_fim = g.oclusao_fim;
    r.oclusao_duracao_s = g.oclusao_inicio && g.oclusao_fim ? Math.round((new Date(g.oclusao_fim) - new Date(g.oclusao_inicio)) / 1000) : ''; r.img_obs = g.img_obs;
    return r;
  }
  function cel(v) {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v === 'number') return isFinite(v) ? String(Math.round(v * 10000) / 10000) : '';
    return String(v).replace(/[;\r\n]+/g, ' ');
  }
  function csv(ss) { var c = colunas(); return '﻿' + [c.join(';')].concat(ss.map(function (x) { var r = linha(x); return c.map(function (k) { return cel(r[k]); }).join(';'); })).join('\n') + '\n'; }
  function carimbo() { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
  function baixar(nome, conteudo, tipo) {
    var url = URL.createObjectURL(new Blob([conteudo], { type: tipo })), a = document.createElement('a');
    a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  FLUXO = [ambiente, voluntario, saude, orientacoes, exames, meem, imagens, resumo];
  MARCIA.colunas = colunas;
  inicio();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
