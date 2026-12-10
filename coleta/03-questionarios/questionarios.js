/*
 * ProPOM Coleta — 03 Questionários e aclimatação
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi (app). Os instrumentos pertencem aos seus autores.
 *
 * Aplicados no tablet durante a aclimatação: 10 min de questionários + 5 min de vídeo,
 * sem falar. A mesma ordem vale para campo e laboratório (comparabilidade).
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.questionarios = (function () {
  'use strict';
  function itens(prefixo, textos) {
    return textos.map(function (t, i) { return { id: prefixo + (i + 1), texto: (i + 1) + '. ' + t }; });
  }

  var CFQ = {
    id: 'cfq', nome: 'CFQ — Questionário de Falhas Cognitivas',
    instrucao: 'Com que frequência isto aconteceu com você nos últimos 6 meses?',
    itens: itens('cfq_', [
      'Você lê alguma coisa, percebe que não estava prestando atenção e precisa lê-la novamente?',
      'Você se esquece por que foi de um cômodo a outro dentro de casa?',
      'Você deixa de notar placas de sinalização ao dirigir?',
      'Você confunde esquerda e direita ao indicar o caminho a alguém?',
      'Você esbarra ("tromba") em outras pessoas?',
      'Você esquece se apagou a luz, a chama do fogão ou se trancou a porta?',
      'Você não se atenta ao nome da pessoa quando ela está sendo apresentada a você?',
      'Você diz alguma coisa e depois percebe que isso pode ter sido interpretado como um insulto?',
      'Você tem dificuldade em escutar as pessoas falando com você quando está fazendo outra coisa?',
      'Você perde a calma e se arrepende?',
      'Você deixa cartas, mensagens ou e-mails importantes sem resposta por dias?',
      'Você esquece onde virar em um caminho que conhece bem, mas usa pouco?',
      'Você tem dificuldades em achar o que você quer no supermercado, embora o produto esteja por lá?',
      'Você se encontra subitamente pensando se usou uma palavra de forma correta?',
      'Você tem problemas em se decidir?',
      'Você esquece os seus compromissos?',
      'Você esquece onde colocou alguma coisa, como o jornal, o celular ou suas chaves?',
      'Você acidentalmente joga fora algo que queria guardar e fica com aquilo que queria descartar (por exemplo, joga fora uma bala e guarda seu papel no bolso)?',
      'Você "viaja" ou fica "no mundo da lua" quando deveria estar ouvindo alguma coisa?',
      'Você esquece o nome das pessoas?',
      'Você começa a fazer alguma coisa em casa e se distrai fazendo algo diferente (sem querer)?',
      'Você não consegue se lembrar de alguma coisa, mesmo que esteja "na ponta da língua"?',
      'Você se esquece do que saiu para comprar?',
      'Você deixa as coisas caírem (as derruba)?',
      'Você não consegue pensar em nada para dizer?'
    ]),
    opcoes: [['4', 'Muito frequentemente'], ['3', 'Frequentemente'], ['2', 'Ocasionalmente'], ['1', 'Raramente'], ['0', 'Nunca']],
    referencias: [
      'BROADBENT, D. E.; COOPER, P. F.; FITZGERALD, P.; PARKES, K. R. The Cognitive Failures Questionnaire (CFQ) and its correlates. British Journal of Clinical Psychology, v. 21, p. 1-16, 1982.',
      'DE PAULA, J. J.; COSTA, D. S.; MIRANDA, D. M.; ROMANO-SILVA, M. A. Brazilian version of the Cognitive Failures Questionnaire (CFQ): cross-cultural adaptation and evidence of validity and reliability. Revista Brasileira de Psiquiatria, v. 40, p. 312-315, 2018.'
    ],
    escore: function (r) {
      var s = 0, faltando = 0;
      this.itens.forEach(function (it) { var v = r[it.id]; if (v === undefined || v === '') faltando++; else s += Number(v); });
      return { total: faltando ? null : s, faltando: faltando, maximo: 100 };
    },
    explicacao: function (e) {
      return 'O CFQ tem 25 perguntas sobre falhas do dia a dia na atenção, na memória e na ação. Cada resposta vale de 0 (nunca) a ' +
        '4 (muito frequentemente), e o total vai de 0 a 100: quanto maior, mais frequentes são as falhas relatadas. ' +
        'O questionário foi criado por Broadbent e colaboradores (1982) e adaptado e validado para o Brasil por de Paula e colaboradores (2018), ' +
        'com evidências de validade e confiabilidade. Ele não tem ponto de corte diagnóstico: o escore descreve a percepção da própria pessoa ' +
        'e é usado em pesquisa para comparar grupos e acompanhar mudanças ao longo do tempo.';
    }
  };

  var AD8 = {
    id: 'ad8', nome: 'AD8-Brasil',
    instrucao: 'Responda "Sim" apenas se houve uma MUDANÇA nos últimos anos causada por problemas cognitivos (de pensamento e de memória).',
    itens: itens('ad8_', [
      'Problemas de julgamento (ex.: cair em trapaças, tomar decisões financeiras ruins, comprar presentes inadequados para os presenteados).',
      'Interesse reduzido por atividades gerais e de lazer.',
      'Fica repetindo perguntas, estórias ou frases.',
      'Dificuldade em aprender a usar uma ferramenta, eletrodoméstico ou aparelho (ex.: aparelho de vídeo, computador, microondas, controle remoto).',
      'Esquece o mês ou ano correto.',
      'Dificuldade em lidar com questões financeiras complicadas (ex.: controlar talões de cheques, imposto de renda, pagamento de contas).',
      'Dificuldade em lembrar compromissos.',
      'Problemas frequentes de pensamento e/ou memória.'
    ]),
    opcoes: [['1', 'Sim'], ['0', 'Não'], ['NS', 'Não sei']],
    CORTE: 3,
    referencias: [
      'CORREIA, C. C.; LIMA, F.; JUNQUEIRA, F.; CAMPOS, M. S.; BASTOS, O.; PETRIBÚ, K.; LAKS, J.; GALVIN, J. E. AD8-Brazil: cross-cultural validation of the Ascertaining Dementia Interview in Portuguese. Journal of Alzheimer\'s Disease, v. 27, n. 1, p. 177-185, 2011. DOI: 10.3233/JAD-2011-100915.'
    ],
    // Pontuação: Sim = 1; Não = 0; Não sei = 0 (convenção do AD8 original; o artigo brasileiro não detalha).
    escore: function (r) {
      var s = 0, faltando = 0, ns = 0;
      this.itens.forEach(function (it) { var v = r[it.id]; if (!v) faltando++; else if (v === '1') s++; else if (v === 'NS') ns++; });
      return { total: faltando ? null : s, faltando: faltando, nao_sei: ns, sugestivo: faltando ? null : (s >= this.CORTE ? 1 : 0), maximo: 8 };
    },
    explicacao: function (e) {
      var base = 'O AD8 tem 8 perguntas sobre mudanças percebidas nos últimos anos no pensamento e na memória. Cada "Sim" vale 1 ponto ' +
        '("Não" e "Não sei" valem 0), e o total vai de 0 a 8. Na validação brasileira (Correia e colaboradores, 2011), o ponto de corte ' +
        'é de 3 pontos ou mais, mais alto que o americano (2), por causa da menor escolaridade média e de itens que podem não fazer parte da ' +
        'rotina de todos. Com esse corte, o teste mostrou 100% de sensibilidade e 67% de especificidade para demência.';
      if (!e || e.total === null) return base;
      return base + (e.sugestivo
        ? ' Seu resultado ficou no ponto de corte ou acima dele. Isso NÃO é diagnóstico: é um rastreio que indica que vale conversar com um médico para uma avaliação completa.'
        : ' Seu resultado ficou abaixo do ponto de corte, o que é considerado normal para este rastreio.') +
        (e.nao_sei ? ' Houve ' + e.nao_sei + ' resposta(s) "Não sei", que não somam pontos.' : '');
    }
  };

  var ACLIMATACAO = { total_min: 15, questionarios_min: 10, video_min: 5 };

  return { CFQ: CFQ, AD8: AD8, LISTA: [CFQ, AD8], ACLIMATACAO: ACLIMATACAO };
})();
