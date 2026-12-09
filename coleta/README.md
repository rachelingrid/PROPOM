# ProPOM Coleta

App de coleta para tablet ou celular: setup, cadastro, critérios, aclimatação,
termografia de face, sinais vitais, bioimpedância Avanutri, bloco complementar
(Márcia) e relatório do participante. Um único app para **campo** e **laboratório**.

**Endereço:** https://rachelingrid.github.io/PROPOM/coleta/

## Funciona sem internet

Abra o endereço uma vez com internet; o navegador guarda o app. Depois ele abre
desconectado. Nenhum dado é enviado a servidor nenhum.

## Proteção de dados

- Cadastro, imagens e respostas ficam **somente no aparelho** (armazenamento do navegador).
- O **CSV de análise** não tem nome, telefone, e-mail nem data de nascimento:
  só o código pseudonimizado (`PP-AAMM-XXXX`) e a idade.
- O **backup JSON** tem tudo, inclusive identificação e matrizes térmicas.
  Guarde em local seguro. **Nunca** envie ao GitHub (o `.gitignore` bloqueia esses arquivos).
- Limpar os dados do navegador apaga o banco. Faça o backup JSON ao fim de cada ação.

## Fluxo

| Etapa | Laboratório | Campo |
|---|---|---|
| 1. Setup | temperatura e UR na faixa **e** teste de deriva aprovado liberam "Pronto para coleta" | ambiente apenas registrado |
| 2. Cadastro | nome, nascimento, sexo, telefone, e-mail, TCLE; código gerado ou reaproveitado | igual |
| 3. Critérios | checklist de exclusão (níveis 1–3), histórico CID-10, medicações ATC, vacinação dose a dose pela carteira, exames e suspeitas de COVID com sinalização | igual |
| 4. Aclimatação | higiene do rosto (checagem), conforto térmico em 5 carinhas, 15 min sem falar: 10 de questionários + 5 de vídeo | igual + suor, sol/caminhada, óculos |
| 5. Termografia | 5 JPG de olhos abertos + 5 de fechados → matriz → ROI 9×9 superomedial por olho → 7 métricas, média das 3 imagens centrais | igual |
| 6. Sinais e BIA | SpO₂, pulso, PA, temperatura; "Relatório de Avaliações" da Avanutri lido automaticamente (41 campos: composição, água intra/extracelular, segmentar e impedâncias por segmento em 5/50/250 kHz) | igual |
| 7. Complementar | bloco Márcia: altura por ultrassom, preensão, reatividade vascular, ECG | não se aplica |
| 8. Relatório | modelo único, impresso como PDF e enviado pelo compartilhar | campos de laboratório em aberto |

Um participante que vai ao campo e depois ao laboratório mantém o mesmo código:
as duas sessões formam um **par** para comparação.

## Critérios: coleta-se tudo, exclui-se na análise

| Nível | Efeito |
|---|---|
| 1 — impeditivo | só a termografia não é feita naquele dia (ex.: lesão ativa na região dos olhos) |
| 2 — exclusão analítica | coleta normal; `flag_exclusao = 1` tira o registro da análise principal |
| 3 — covariável / alerta | não exclui; entra como variável de ajuste (CID-10, ATC, sinais vitais…) |

Itens marcados **PROVISÓRIO** em `02-cadastro/cadastro.js` têm prazos a confirmar.

## Termografia

O JPG da UTi320E é convertido em matriz 320×240 °C pelo mesmo núcleo do
[Conversor JPG-CSV UTi320E](https://rachelingrid.github.io/conversor-jpg-csv-uti320e/)
(validado em 09/10/2026: diferença 0,00 °C em 384.000 pixels).

- **Séries:** 5 imagens de olhos abertos e 5 de olhos fechados.
- **ROI:** na imagem central de cada série, toca-se perto do olho; abre uma lupa ampliada onde se toca o canto interno com precisão de pixel, com setas para ajuste fino, e confirma. A ROI é um
  quadrado de 9×9 pixels no **quadrante superior medial** desse canto (sobe e vai em direção ao nariz).
  A mesma ROI vale para as 5 imagens da série.
- **Métricas por imagem:** máxima, mínima, média, mediana, variância, desvio padrão e amplitude.
- **Medida final:** descarta a 1ª e a 5ª imagem e faz a média de cada métrica nas 3 centrais.
  O desvio padrão da média entre essas 3 imagens vai para o CSV como indicador de estabilidade.
- **Relatório:** uma figura por condição (abertos e fechados) com a imagem central, as ROIs marcadas e setas ligando cada ROI ao quadro de valores do olho (média das 3 imagens centrais), além das tabelas.

A posição da ROI vai para o CSV e todas as matrizes para o backup, para auditoria e reprocessamento no Octave.

## Pastas

```
index.html              o app
nucleo/                 armazenamento, fluxo, estilo
01-setup/               ambiente e teste de deriva
02-cadastro/            critérios, histórico CID-10, medicações ATC
03-questionarios/       CFQ, AD8-Brasil, tempos de aclimatação
04-bioimpedancia/       leitura do PDF da Avanutri (pdf.js em vendor/, Apache-2.0)
05-termografia/         conversor UTi320E e ROI periorbital
06-bloco-marcia/        avaliações complementares (só laboratório)
07-relatorio/           relatório do participante
08-exportacao/          CSV de análise e backup JSON
octave/ler_coleta.m     lê o CSV no GNU Octave
dicionario_dados.csv    descrição de cada coluna do CSV (nível, CID-10, ATC)
sw.js                   guarda o app para uso offline
```

## Questionários

- **CFQ** (25 itens, 0–4, total 0–100). Broadbent et al., 1982; adaptação brasileira de Paula et al., 2018 (Rev Bras Psiquiatr 40:312-315). Sem ponto de corte diagnóstico.
- **AD8-Brasil** (8 itens; Sim = 1, Não e Não sei = 0; total 0–8; corte ≥ 3). Correia et al., 2011 (J Alzheimers Dis 27:177-185, DOI 10.3233/JAD-2011-100915).

O relatório do participante traz o escore, a explicação da validação e as referências.

## Pendências antes da coleta oficial

2. **ROI:** confirmar que a ROI 9×9 no quadrante superior medial bate com o script Octave do ProPOM; reprocessar os primeiros participantes no Octave.
3. **Setup:** confirmar faixa ambiental e limite de deriva com o experimento `01_deriva_termica`.
5. **Prazos** dos critérios marcados PROVISÓRIO.
6. **ECG:** taxa de amostragem e formato de exportação do aparelho da UFRJ (mínimo 250 Hz, sinal bruto ou RR).
7. **Reatividade vascular:** definir o processamento com a Márcia.

© 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados — ver [LICENSE](../LICENSE).
