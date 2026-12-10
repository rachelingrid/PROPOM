/*
 * Coleta Márcia — formulários do projeto
 * "Termografia Infravermelha como Ferramenta de Estudo do Envelhecimento Fisiológico"
 * Pesquisadora responsável: Márcia Ramos da Silva do Nascimento · Orientador: Prof. Dr. Maurício Cagy
 * PEB/COPPE/UFRJ · CEP da Faculdade de Odontologia/UFRJ
 *
 * Transcrição do "Questionário de Saúde", das "Orientações para os Voluntários" e da folha de
 * coleta de imagens térmicas. Cada campo tem um id estável, que vira coluna no CSV.
 * App: © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi.
 */
var MARCIA = window.MARCIA || (window.MARCIA = {});

MARCIA.form = (function () {
  'use strict';
  function lista(prefixo, rotulos) { return rotulos.map(function (r, i) { return { id: prefixo + (i + 1), rotulo: r }; }); }

  // ---------- Informações do voluntário ----------
  var IDENT = [   // identificação: NÃO vai para o CSV de análise
    { id: 'nome', rotulo: 'Nome', tipo: 'text', obrig: true },
    { id: 'endereco', rotulo: 'Endereço', tipo: 'text' },
    { id: 'cidade', rotulo: 'Cidade', tipo: 'text' },
    { id: 'estado', rotulo: 'Estado', tipo: 'text' },
    { id: 'cep', rotulo: 'CEP', tipo: 'text' },
    { id: 'tel_fixo', rotulo: 'Tel. fixo', tipo: 'tel' },
    { id: 'celular', rotulo: 'Celular', tipo: 'tel' },
    { id: 'email', rotulo: 'E-mail', tipo: 'email' },
    { id: 'nascimento', rotulo: 'Data de nascimento', tipo: 'date', obrig: true }
  ];
  var VOLUNTARIO = [
    { id: 'sexo', rotulo: 'Sexo', tipo: 'select', op: ['Feminino', 'Masculino'] },
    { id: 'estado_civil', rotulo: 'Estado civil', tipo: 'select', op: ['Solteiro(a)', 'Casado(a) / união estável', 'Divorciado(a) / separado(a)', 'Viúvo(a)'] },
    { id: 'cor_raca', rotulo: 'Cor ou raça', tipo: 'select', op: ['Branca', 'Preta', 'Parda', 'Amarela/oriental', 'Indígena'] },
    { id: 'escolaridade', rotulo: 'Nível de escolaridade', tipo: 'select', op: ['Alfabetizado', 'Fundamental I', 'Fundamental II', 'Médio', 'Superior', 'Pós-Graduação'] },
    { id: 'ocupacao_vida', rotulo: 'Ocupação durante a maior parte da vida', tipo: 'text' },
    { id: 'trabalha', rotulo: 'Trabalha atualmente?', tipo: 'simnao' },
    { id: 'trabalho_atual', rotulo: 'Caso sim, o que faz?', tipo: 'text', se: 'trabalha' },
    { id: 'aposentado', rotulo: 'É aposentado?', tipo: 'simnao' },
    { id: 'fumante', rotulo: 'Fumante?', tipo: 'simnao' },
    { id: 'ativ_fisica', rotulo: 'Pratica alguma atividade física?', tipo: 'simnao' },
    { id: 'ativ_fisica_desc', rotulo: 'Qual atividade, qual a frequência e há quanto tempo pratica?', tipo: 'text', se: 'ativ_fisica' }
  ];

  // ---------- Histórico de saúde ----------
  // efeito: 'impede_bia' bloqueia a bioimpedância; 'flag' marca para análise; vazio = só registro
  var HISTORICO = [
    { id: 'hosp_ultimo_ano', rotulo: 'Esteve hospitalizado no último ano?', tipo: 'simnao', efeito: 'flag' },
    { id: 'hosp_motivo', rotulo: 'Caso sim, qual o motivo?', tipo: 'text', se: 'hosp_ultimo_ano' },
    { id: 'marcapasso', rotulo: 'Possui marca-passo cardíaco ou outro implante eletrônico?', tipo: 'simnao', efeito: 'impede_bia' },
    { id: 'queda_12m', rotulo: 'Sofreu alguma queda nos últimos 12 meses?', tipo: 'simnao' },
    { id: 'cirurgia', rotulo: 'Já foi submetido a alguma cirurgia?', tipo: 'simnao' },
    { id: 'cirurgia_qual', rotulo: 'Caso sim, qual?', tipo: 'text', se: 'cirurgia' },
    { id: 'gravidez', rotulo: 'Suspeita de gravidez ou está grávida?', tipo: 'simnao', efeito: 'impede_bia', so: 'Feminino' },
    { id: 'dum', rotulo: 'Data da última menstruação', tipo: 'date', so: 'Feminino' },
    { id: 'vacina_2m', rotulo: 'Foi imunizado (recebeu vacina) nos últimos 2 meses?', tipo: 'simnao', efeito: 'flag' },
    { id: 'medicamentos', rotulo: 'Medicamentos em uso', tipo: 'textarea' }
  ];

  var SINTOMAS = [
    { grupo: 'Intestinais', itens: lista('sint_int_', ['Diarreia', 'Constipação', 'Distensão abdominal', 'Flatulência', 'Dor abdominal', 'Vômitos']) },
    { grupo: 'Metabólicos', itens: lista('sint_met_', ['Intolerância ao frio', 'Intolerância ao calor', 'Hiperidrose palmar', 'Sudorese noturna', 'Mãos e pés frios', 'Agitação']) },
    { grupo: 'Sono', itens: lista('sint_sono_', ['Dificuldade para dormir', 'Acorda no meio da noite', 'Dificuldade para acordar', 'Sonolência durante o dia', 'Pesadelos', 'Cansaço, fadiga', 'Apertamento mandibular']) },
    { grupo: 'Dor', itens: lista('sint_dor_', ['Tensão muscular', 'Formigamento', 'Dor lombar', 'Dor de cabeça', 'Dor nos ombros', 'Dor nos braços']) }
  ];

  var DOENCAS = lista('doenca_', ['Diabetes', 'Hipertensão arterial', 'Infarto ou angina', 'AVC (derrame)', 'Varizes', 'Trombose',
    'Artrose', 'Artrite reumatoide', 'Lúpus E. Sistêmico', 'Doença auto-imune', 'Psoríase', 'Fenômeno de Raynaud',
    'Hipertireoidismo', 'Hipotireoidismo', 'Nódulo de tireoide', 'DPOC', 'Câncer', 'Doença renal',
    'Obesidade', 'Gastrite', 'Hepatite', 'Colecistite', 'Colite / Retocolite ulcerativa', 'Doença de Crohn',
    'Hemorroidas', 'Doença vascular periférica', 'COVID-19', 'Dermatomiosite', 'Dermatite atópica', 'Dermatite de contato',
    'Enxaqueca', 'Sinusite', 'Fragilidade capilar', 'Fratura antiga', 'Osteoporose / osteopenia', 'Doença neurológica central ou periférica',
    'Doença hepática', 'Estresse', 'Ansiedade', 'Depressão', 'Pânico / Medo', 'Rinite', 'Arritmia cardíaca', 'Cistite']);

  // ---------- Orientações de preparo (checklist do que o voluntário cumpriu) ----------
  var ORIENTACOES = lista('prep_', [
    '48 h antes: evitou banho de sol (sessões de UV ou sol direto sem proteção)',
    '48 h antes: evitou exercícios físicos intensos',
    '24 h antes: não fez terapias corporais (massagem, drenagem linfática, infravermelho, bolsa de água quente ou gelo)',
    'No dia: não usou loções, cremes, pomadas e cosméticos',
    'No dia: não tomou analgésicos ou antitérmicos',
    '4 h antes: não ingeriu bebida alcoólica',
    '4 h antes: não fumou',
    '4 h antes: não ingeriu cafeína',
    '4 h antes: não fez grande refeição',
    '4 h antes: não fez atividade física',
    'Fez a barba (homens)',
    'Banho e amamentação: respeitou o intervalo antes do exame (prazo a confirmar no protocolo)',
    'Está com roupa de praia (sunga / biquíni)'
  ]);

  // ---------- Exames ----------
  var EXAMES = [
    { id: 'spo2', rotulo: 'Oximetria — SpO₂ (%)', tipo: 'number' },
    { id: 'pas', rotulo: 'PA sistólica (mmHg)', tipo: 'number' },
    { id: 'pad', rotulo: 'PA diastólica (mmHg)', tipo: 'number' },
    { id: 'fc', rotulo: 'Pulso / FC (bpm)', tipo: 'number' },
    { id: 'temp_tempora', rotulo: 'Temperatura — têmpora (°C)', tipo: 'number' },
    { id: 'altura_us_cm', rotulo: 'Altura — estadiômetro de ultrassom (cm)', tipo: 'number' },
    { id: 'preensao_mao', rotulo: 'Mão avaliada na preensão palmar', tipo: 'select', op: ['Direita', 'Esquerda', 'Dominante', 'Não dominante'] },
    { id: 'preensao_1', rotulo: 'Força de preensão palmar — 1ª tentativa (kgf)', tipo: 'number' },
    { id: 'preensao_2', rotulo: 'Força de preensão palmar — 2ª tentativa (kgf)', tipo: 'number' },
    { id: 'preensao_3', rotulo: 'Força de preensão palmar — 3ª tentativa (kgf)', tipo: 'number' }
  ];

  // ---------- Mini Exame do Estado Mental (folha do projeto) ----------
  var MEEM = [
    { dominio: 'Orientação temporal', itens: lista('meem_ot_', ['Dia da semana', 'Dia do mês', 'Mês', 'Ano', 'Hora aproximada']) },
    { dominio: 'Orientação espacial', itens: lista('meem_oe_', ['Onde estamos (consultório, hospital, residência)', 'Em que lugar estamos (andar, sala, cozinha)', 'Bairro', 'Cidade', 'Estado']) },
    { dominio: 'Memória imediata', itens: lista('meem_mi_', ['Carro', 'Vaso', 'Tijolo']) },
    { dominio: 'Atenção e cálculo', itens: lista('meem_ac_', ['100 − 7', '93 − 7', '86 − 7', '79 − 7', '72 − 7']) },
    { dominio: 'Evocação', itens: lista('meem_ev_', ['Carro', 'Vaso', 'Tijolo']) },
    { dominio: 'Linguagem', itens: lista('meem_li_', ['Nomear caneta', 'Nomear relógio', 'Repetir "Nem aqui, nem ali, nem lá"', 'Ler e executar "Feche os olhos"',
      'Comando: pegar com a mão direita', 'Comando: dobrar ao meio', 'Comando: colocar no chão', 'Escrever uma frase', 'Copiar o desenho']) }
  ];
  var MEEM_REF = 'FOLSTEIN, M. F.; FOLSTEIN, S. E.; McHUGH, P. R. "Mini-mental state". Journal of Psychiatric Research, v. 12, p. 189-198, 1975. ' +
    'BRUCKI, S. M. D. et al. Sugestões para o uso do mini-exame do estado mental no Brasil. Arquivos de Neuro-Psiquiatria, v. 61, n. 3B, p. 777-781, 2003.';

  // ---------- Imagens térmicas: séries carregadas no app (JPG radiométrico da UTi320E) ----------
  // tipo define o algoritmo de ROI automática (pasta termo/); n = imagens esperadas na série
  var SERIES = [
    { id: 'tronco_ap', rotulo: 'MMSS e tronco (AP)', n: 3, tipo: 'bracos', vista: 'AP', regiao: 'Bíceps (braço anterior)' },
    { id: 'tronco_pa', rotulo: 'MMSS e tronco (PA)', n: 3, tipo: 'bracos', vista: 'PA', regiao: 'Tríceps (braço posterior)' },
    { id: 'mmii_ap', rotulo: 'MMII (AP)', n: 3, tipo: 'pernas', vista: 'AP', regiao: 'Quadríceps (coxa anterior)' },
    { id: 'mmii_pa', rotulo: 'MMII (PA)', n: 3, tipo: 'pernas', vista: 'PA', regiao: 'Tríceps sural / gastrocnêmio' },
    { id: 'maos_ap', rotulo: 'Mãos (AP / dorsal)', n: 3, tipo: 'maos', regiao: 'Ponta do dedo, metacarpofalangeana, radial do carpo' },
    { id: 'maos_pa', rotulo: 'Mãos (PA / palmar)', n: 3, tipo: 'maos', regiao: 'Ponta do dedo, metacarpofalangeana, radial do carpo' },
    { id: 'face', rotulo: 'Face', n: 3, tipo: 'face', regiao: 'Quadrante superior medial periorbital 3x3' }
  ];
  var REATIVIDADE = { id: 'reatividade', rotulo: 'Reatividade vascular', n: 25 };

  return { IDENT: IDENT, VOLUNTARIO: VOLUNTARIO, HISTORICO: HISTORICO, SINTOMAS: SINTOMAS, DOENCAS: DOENCAS,
           ORIENTACOES: ORIENTACOES, EXAMES: EXAMES, MEEM: MEEM, MEEM_REF: MEEM_REF, SERIES: SERIES, REATIVIDADE: REATIVIDADE };
})();
