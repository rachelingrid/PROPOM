/*
 * ProPOM Coleta — 06 Bloco complementar (Márcia — envelhecimento)
 * © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.
 *
 * Bloco SEPARADO do ProPOM. Somente laboratório.
 * A bioimpedância NÃO é coletada aqui: é referenciada da sessão ProPOM (mesma sessão,
 * mesma etiqueta campo/laboratório), para nunca existirem dois valores do mesmo exame.
 *
 * ECG / VFC: PENDENTE — aparelho em desenvolvimento na UFRJ, sem especificação.
 * Requisitos mínimos para VFC: sinal bruto ou intervalos RR exportáveis, amostragem
 * >= 250 Hz (ideal 500 Hz). Protocolo: 5 min repouso sentado, oclusão, 5 min pós-liberação.
 * Processamento de reatividade vascular: a definir com a Márcia.
 */
var PROPOM = window.PROPOM || (window.PROPOM = {});

PROPOM.marcia = (function () {
  'use strict';
  var CAMPOS = [
    { id: 'mc_altura_us_cm',      rotulo: 'Altura — estadiômetro de ultrassom (cm)', tipo: 'number' },
    { id: 'mc_preensao_d_kgf',    rotulo: 'Preensão palmar máx. — direita (kgf)', tipo: 'number' },
    { id: 'mc_preensao_e_kgf',    rotulo: 'Preensão palmar máx. — esquerda (kgf)', tipo: 'number' },
    { id: 'mc_handgrip_30_feito', rotulo: 'Handgrip sustentado 30% / 3 min realizado (0/1)', tipo: 'number' },
    { id: 'mc_rv_braco_ocluido',  rotulo: 'Reatividade vascular — braço ocluído (D/E)', tipo: 'text' },
    { id: 'mc_rv_tempo_oclusao_s',rotulo: 'Tempo de oclusão (s)', tipo: 'number' },
    { id: 'mc_rv_pressao_mmhg',   rotulo: 'Pressão do manguito (mmHg)', tipo: 'number' },
    { id: 'mc_rv_arquivos',       rotulo: 'Arquivos da reatividade vascular (nomes)', tipo: 'text' },
    { id: 'mc_rv_obs',            rotulo: 'Observações da reatividade vascular', tipo: 'text' },
    { id: 'mc_ecg_arquivo',       rotulo: 'ECG — arquivo do sinal (PENDENTE de especificação)', tipo: 'text' },
    { id: 'mc_ecg_fs_hz',         rotulo: 'ECG — taxa de amostragem (Hz)', tipo: 'number' }
  ];
  var SO_LABORATORIO = true;
  return { CAMPOS: CAMPOS, SO_LABORATORIO: SO_LABORATORIO };
})();
