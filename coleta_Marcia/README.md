# Coleta — Envelhecimento Fisiológico (Márcia)

App offline de coleta do projeto **"Termografia Infravermelha como Ferramenta de Estudo do
Envelhecimento Fisiológico"** (PEB/COPPE/UFRJ). Pesquisadora responsável: Márcia Ramos da Silva
do Nascimento. Orientador: Prof. Dr. Maurício Cagy.

**Endereço:** https://rachelingrid.github.io/PROPOM/coleta_Marcia/

App independente do ProPOM: banco próprio no aparelho, exportação própria, códigos `EF-AAMM-XXXX`.
Reaproveita do ProPOM apenas o leitor do PDF da Avanutri (`../coleta/04-bioimpedancia/`).

## Fluxo

1. **Início:** fase (1, 2 ou 3; intervalo de 12 meses), avaliador e, nas fases 2 e 3, o código anterior.
2. **Ambiente e aclimatação:** temperatura e UR da sala; botão que inicia o contador de aclimatação,
   visível no topo de todas as telas. O tempo até as imagens térmicas vai para o CSV.
3. **Voluntário:** dados do Questionário de Saúde e confirmação do TCLE.
4. **Histórico de saúde:** hospitalização, marca-passo, quedas, cirurgias, gravidez e DUM, vacina
   nos últimos 2 meses, medicamentos, sintomas (intestinais, metabólicos, sono, dor) e 44 doenças.
5. **Orientações de preparo:** checklist do que o voluntário cumpriu (48 h, 24 h, no dia, 4 h).
6. **Exames:** SpO₂, PA, pulso, temperatura (têmpora), altura por ultrassom, preensão palmar em
   3 tentativas (máximo e média calculados) e bioimpedância Avanutri lida do PDF.
7. **MEEM:** item a item, escore por domínio e total /30.
8. **Imagens térmicas:** checklist R1–R3 por região, mãos antes e depois da compressão, com
   cronômetro de 2 min do manguito no braço esquerdo.
9. **Resumo** com alertas.

## Alertas

| Situação | Efeito |
|---|---|
| Marca-passo ou implante eletrônico | bioimpedância **não** deve ser feita (`impede_bia = 1`) |
| Gravidez ou suspeita | bioimpedância **não** deve ser feita |
| Vacina nos últimos 2 meses | `flag_analise = 1` |
| Hospitalização no último ano | `flag_analise = 1` |
| Orientação de preparo não cumprida | `flag_analise = 1`, com os itens em `motivos_flag` |

Coleta-se tudo; a exclusão é decidida na análise.

## Dados

- Ficam **somente no aparelho**. Backup JSON ao fim de cada dia; restaurar em outro aparelho se preciso.
- O **CSV** não contém nome, endereço, telefones, e-mail nem data de nascimento (só idade).
- Nunca enviar CSV ou JSON de participantes ao GitHub (repositório público).

## Pendências

1. Intervalo de "banho e amamentação" antes do exame (o texto das orientações está sem o número de horas).
2. Confirmar a mão avaliada na preensão palmar e se vale o maior valor ou a média.
3. Lista completa das imagens de pés e mãos em pé e sentado citadas no TCLE, se forem além da folha de coleta.
