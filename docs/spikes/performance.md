# Spike FT-6: desempenho do mobile

**Pergunta:** o app em React Native com Expo registra uma série em até 3 toques e abre sem travar num aparelho Android modesto?
**Branch:** `spike/perf` (descartável)
**Situação:** método e metas definidos; medições pendentes.

## Aparelho e build

| Item               | Valor                                                            |
| ------------------ | ---------------------------------------------------------------- |
| Aparelho           | _a preencher_ (emulador: modelo do AVD, imagem do sistema e API) |
| RAM / CPU          | _a preencher_ (proposta para o emulador: 2 GB, 2 núcleos)        |
| Máquina hospedeira | _a preencher_ (CPU e RAM do computador, só se for emulador)      |
| Android            | _a preencher_                                                    |
| Stack              | Expo SDK 58, React Native 0.88, Nova Arquitetura, Hermes         |
| Build              | release (`pnpm android:release`), assinado com a chave de debug  |
| Commit medido      | _a preencher_                                                    |

Não havia aparelho Android físico disponível, por isso as medições usam um emulador com RAM e núcleos limitados. A CPU continua sendo a do computador, então os tempos tendem a sair melhores que num aparelho intermediário de verdade. Os números servem para encontrar gargalos, mas não substituem a validação em aparelho real (ver ações).

## Tela medida

A tela `spike-perf` tem uma ficha fixa de 8 exercícios com 4 séries cada (32 linhas). Todas as linhas são montadas na abertura, com carga e repetições já preenchidas. "Concluir" grava a série no SQLite (`spike-perf.db`, modo WAL).

**Toques por série:** 1 quando o valor sugerido é aceito e 3 quando a carga é alterada (campo, valor, concluir). O requisito de até 3 toques é atendido pela estrutura da tela, e os testes cobrem os dois caminhos.

## Método

Cada medição foi repetida 5 vezes. A tabela registra a média e o pior caso. Antes de cada série de repetições, o app é instalado do zero e aberto uma vez.

| Medição                | Como                                                                                                                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Abertura a frio        | `adb shell am force-stop com.example.fittrack` e depois `adb shell am start -W -n com.example.fittrack/.MainActivity`; vale o `TotalTime`. Mede até o primeiro quadro do app, não da tela do spike.                                                           |
| Toque em "Concluir"    | Painel "Medições" da tela: do toque até o primeiro quadro com a linha concluída, com a gravação no SQLite incluída. Uma repetição são as 32 séries de um treino; o painel é zerado entre as repetições.                                                       |
| Fluidez da rolagem     | `adb shell dumpsys gfxinfo com.example.fittrack reset`, rolar a ficha inteira para baixo e para cima por cerca de 10 s, e depois `adb shell dumpsys gfxinfo com.example.fittrack`; anotar os quadros lentos (_janky frames_) em porcentagem e o percentil 90. |
| Gravação de 500 séries | Botão "Gravar 500 séries" do painel: 500 gravações individuais, sem transação em lote, como acontece no treino. O painel mostra o total por rodada e o tempo de cada gravação da última rodada.                                                               |

## Metas

A ERS não fixa números para o app. Estes valores são uma proposta para decidir o spike e precisam ser confirmados na revisão dos RNFs:

| Medição                         | Meta                                                | Referência                                                          |
| ------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------- |
| Abertura a frio (média)         | ≤ 2 s                                               | Android vitals considera excessiva a abertura a frio de 5 s ou mais |
| Abertura a frio (pior caso)     | ≤ 3 s                                               |                                                                     |
| Toque em "Concluir" (média)     | ≤ 100 ms                                            | limite em que a resposta é percebida como imediata                  |
| Toque em "Concluir" (pior caso) | ≤ 200 ms                                            |                                                                     |
| Rolagem                         | ≤ 5% de quadros lentos, nenhum congelado (> 700 ms) |                                                                     |
| 500 gravações (total)           | ≤ 5 s                                               | equivale a cerca de 10 ms por série                                 |

## Resultados

| Medição                    | 1   | 2   | 3   | 4   | 5   | Média | Pior caso | Meta atendida? |
| -------------------------- | --- | --- | --- | --- | --- | ----- | --------- | -------------- |
| Abertura a frio (ms)       |     |     |     |     |     |       |           |                |
| Toque em "Concluir" (ms)¹  |     |     |     |     |     |       |           |                |
| Rolagem (% quadros lentos) |     |     |     |     |     |       |           |                |
| Rolagem (p90, ms)          |     |     |     |     |     |       |           |                |
| 500 gravações, total (ms)  |     |     |     |     |     |       |           |                |
| Por gravação, média (ms)²  |     |     |     |     |     |       |           |                |
| Por gravação, pior (ms)²   |     |     |     |     |     |       |           |                |

¹ Cada coluna é a média das 32 séries de uma repetição; o "Pior caso" é o maior tempo de toque entre todas as repetições.
² Valores da linha "Última rodada, por gravação" do painel em cada rodada.

## Conclusão

_A preencher depois das medições._ Regra de decisão:

- **Todas as metas atendidas:** seguir com Expo e React Native como está.
- **Alguma meta perdida por até 50%:** seguir com Expo e fazer as ações correspondentes abaixo antes da Sprint 5.
- **Alguma meta perdida por mais de 50%, ou a interface travando ao gravar:** parar e reavaliar a stack antes de começar as telas de execução.

## Ações antes da Sprint 5

- Repetir as medições num aparelho Android intermediário físico e comparar com os números do emulador.
- _Ações conforme os resultados, por exemplo:_
  - abertura lenta: adiar a abertura do banco e dos providers que a primeira tela não usa;
  - toque lento: tirar a gravação do caminho da renderização (atualização otimista);
  - rolagem: trocar a `SectionList` por uma lista com reciclagem e não montar todas as linhas na abertura;
  - gravação: agrupar as escritas em transação ou revisar os índices e o `PRAGMA synchronous`.
