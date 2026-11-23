# FitTrack Pro — App do atleta

Aplicativo do aluno para ver o treino prescrito, executá-lo sem internet, sincronizar quando houver rede e acompanhar a evolução. As regras de negócio pertencem à API; o app registra fatos e exibe o que o servidor decide.

## Requisitos

- Node.js `24.21.0` (use `nvm use`).
- pnpm `12.21.0`, gerenciado via Corepack (`corepack enable`).
- Emulador Android/iOS ou aparelho com o app Expo Go, ou um build de desenvolvimento.

## Ambiente local

1. Suba a API seguindo a seção "Ambiente local" do README do `fittrack-api` (`pnpm dev` lá sobe banco, armazenamento e API na porta `3000`). Para usar a API de homologação, pule este passo.
2. Instale e configure o app:

   ```sh
   corepack enable
   pnpm install
   cp .env.example .env
   ```

3. Escolha a API em `EXPO_PUBLIC_API_URL` no `.env`, conforme onde o app roda:

   | Onde o app roda  | `EXPO_PUBLIC_API_URL`                                               |
   | ---------------- | ------------------------------------------------------------------- |
   | Emulador Android | `http://10.0.2.2:3000/v1` (a máquina não é `localhost` no emulador) |
   | Simulador iOS    | `http://localhost:3000/v1`                                          |
   | Aparelho físico  | `http://<IP da máquina na rede>:3000/v1`, na mesma rede             |
   | Homologação      | URL base de homologação, incluindo `/v1`                            |

4. Inicie o app:

   ```sh
   pnpm dev
   ```

No terminal do Expo, pressione `a` para abrir no emulador Android, `i` no simulador iOS (somente macOS) ou leia o QR code com o aparelho. O valor de `EXPO_PUBLIC_*` entra no bundle: depois de alterar o `.env`, reinicie com `pnpm dev --clear`.

No Windows com WSL 2, o aparelho físico não alcança portas abertas dentro do WSL pela rede local no modo de rede padrão. Ative `networkingMode=mirrored` no `.wslconfig` ou rode o Expo com `pnpm dev --tunnel` e aponte a API para um endereço acessível pelo aparelho.

## Variáveis de ambiente

| Variável                         | Obrigatória | Descrição                                                                                                                  |
| -------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`            | Sim         | URL base da API, incluindo o prefixo `/v1`.                                                                                |
| `EXPO_PUBLIC_DEV_BYPASS_AUTH`    | Não         | `true` libera as abas sem sessão durante o desenvolvimento. O padrão é `false`.                                            |
| `EXPO_PUBLIC_SENTRY_DSN`         | Não         | DSN do projeto no Sentry. Vazio desliga o rastreamento de erros.                                                           |
| `EXPO_PUBLIC_EAS_PROJECT_ID`     | Não         | Id do projeto no EAS, usado para o token de push do Expo. Vazio desliga o registro do aparelho (push).                     |
| `EXPO_PUBLIC_SENTRY_ENVIRONMENT` | Não         | Ambiente mostrado no Sentry (ex.: `staging`). O padrão é `development` no modo de desenvolvimento e `production` no build. |

As variáveis `EXPO_PUBLIC_*` são incorporadas ao app e não podem conter segredos. O app não inicia se `EXPO_PUBLIC_API_URL` faltar ou for inválida. O DSN do Sentry pode ficar no bundle: ele só permite enviar eventos.

### Rastreamento de erros

Com `EXPO_PUBLIC_SENTRY_DSN` definido, vão para o Sentry: falhas não tratadas e de renderização, e respostas `5xx` ou fora do formato da API, com a tag `requestId`. Cada chamada à API envia um `X-Request-Id` gerado no app, que a API reaproveita, então o mesmo id aparece no Sentry do app, no da API e nos logs. Erros `4xx` e falta de rede não são enviados. Antes do envio saem e-mails, cabeçalhos, corpo, query das URLs, token do convite e os campos sensíveis; do usuário vai só o id.

O plugin do Sentry está com o envio automático de source maps desligado (`disableAutoUpload`), então o build não depende de token. Sem source maps, a stack trace do build de release aparece minificada.

### Bypass de desenvolvimento

Enquanto a sessão real não existe, as abas só abrem com `EXPO_PUBLIC_DEV_BYPASS_AUTH=true`. Sem ele, o app redireciona para o login. Nunca habilite o bypass em builds distribuídos.

## Scripts

| Comando             | Descrição                                                                 |
| ------------------- | ------------------------------------------------------------------------- |
| `pnpm dev`          | Inicia o Metro e o Expo (o mesmo que `pnpm start`).                       |
| `pnpm start`        | Inicia o Metro e o Expo.                                                  |
| `pnpm android`      | Inicia e abre no emulador Android.                                        |
| `pnpm ios`          | Inicia e abre no simulador iOS.                                           |
| `pnpm lint`         | Executa o ESLint (configuração do Expo, incluindo React Hooks).           |
| `pnpm typecheck`    | Verifica os tipos TypeScript.                                             |
| `pnpm test`         | Executa os testes com Jest.                                               |
| `pnpm check`        | Executa lint, typecheck e testes em sequência.                            |
| `pnpm format`       | Formata os arquivos com Prettier.                                         |
| `pnpm api:generate` | Gera o cliente tipado em `src/api/generated/` a partir do `openapi.json`. |

## Distribuição interna (beta)

Os builds de teste saem pelo EAS Build (`eas.json`), sem passar pelas lojas: perfil `preview`, distribuição interna, APK no Android e build ad hoc no iOS. O perfil `production` é o das lojas (seção seguinte). Os números de build sobem sozinhos (`appVersionSource: remote`); a versão que a API compara com a mínima (`X-App-Version`) é a `version` do `app.config.ts`.

Configuração (uma vez, com a conta do Expo do projeto):

1. `npx eas-cli login` e `npx eas-cli init`; copie o id do projeto para `EXPO_PUBLIC_EAS_PROJECT_ID` (no `.env` local e nos ambientes do EAS). O `app.config.ts` o usa como `extra.eas.projectId`.
2. Crie as variáveis dos ambientes `preview` e `production` no EAS (`npx eas-cli env:create`): `EXPO_PUBLIC_API_URL` (API de homologação no `preview`, de produção no `production`), `EXPO_PUBLIC_EAS_PROJECT_ID`, `EXPO_PUBLIC_SENTRY_DSN` e `EXPO_PUBLIC_SENTRY_ENVIRONMENT`. Nenhuma delas é segredo: vão para o bundle.
3. **iOS:** exige uma conta Apple Developer paga. Cada aparelho de teste precisa ser registrado antes do build: `npx eas-cli device:create` gera um link que a pessoa abre no iPhone.
4. Ícone e splash ainda são os padrões do Expo (`TODO(design)` no `app.config.ts`).

Gerar e compartilhar:

```bash
npx eas-cli build --profile preview --platform android
npx eas-cli build --profile preview --platform ios
```

Ao terminar, o EAS mostra a página do build com link e QR code; é ele que vai para quem testa.

**Para quem testa:**

- **Android:** abra o link no celular, toque em Instalar e baixe o arquivo. Na primeira vez, o Android pede para permitir a instalação vinda do navegador: autorize só para esse app. Para atualizar, instale o link do build novo por cima (os treinos salvos continuam).
- **iPhone:** abra antes o link de registro do aparelho (passo 3), instale o perfil que ele pede e avise quem gera o build. Depois do build novo, abra o link do build e toque em Instalar. Se o app não abrir, vá em Ajustes > Privacidade e Segurança > Modo de Desenvolvedor e ligue.
- Se a tela "Atualize o app" aparecer, peça o link do build novo: os treinos salvos no celular não se perdem.

## Build de produção (1.0)

Perfil `production` do `eas.json`: AAB para a Play Store e build da App Store, com as variáveis do ambiente `production` do EAS (API de produção). Pré-requisitos: a configuração da seção anterior, o ícone e o splash definitivos e a revisão jurídica dos termos e da política de privacidade.

```bash
npx eas-cli build --profile production --platform android
npx eas-cli build --profile production --platform ios
npx eas-cli submit --profile production --platform android   # envia o último build para a loja
npx eas-cli submit --profile production --platform ios
```

Na primeira vez, o `submit` pede a chave de conta de serviço do Google Play e o login da Apple; a ficha do app é criada no console de cada loja.

**Ficha da loja:** nome, descrição curta e completa, capturas de tela (Início, treino em andamento, Conquistas e Evolução, com os dados de `pnpm db:seed:demo` da API), URL da política de privacidade (a página `/privacidade` do painel de produção), e-mail de suporte, e os formulários de privacidade (Segurança dos dados no Google Play, Privacidade do app na App Store) preenchidos a partir de `fittrack-api/docs/privacy/data-map.md`: dados de saúde, coletados só com consentimento, cifrados, não compartilhados com terceiros, com exclusão pelo app.

**Versão mínima:** a API compara o `X-App-Version` com `minAppVersionAndroid` e `minAppVersionIos` de `system_settings` (padrão `1.0.0`, que `GET /config` também devolve). Quando um build exigir atualização, publique-o, aguarde a aprovação da loja e só então suba a versão mínima e preencha `appUpdateUrlAndroid` e `appUpdateUrlIos` com o link da loja, que o botão "Abrir a loja" da tela de atualização abre.

## Fluxo crítico

`src/test/offline-workout-flow.test.tsx` cobre o fluxo mais importante do app de ponta a ponta,
em nível de integração: com o aparelho sem rede, o aluno inicia o treino, registra as séries e
finaliza pela interface; a fila fica no SQLite (o mesmo `node:sqlite` dos outros testes). Quando
a conexão volta, o servidor simulado no `fetch` grava o lote mas a resposta se perde; no reenvio
tudo volta como duplicado, a fila esvazia, cada registro foi gravado uma vez só, na ordem em que
foi feito, e a conquista só aparece depois da confirmação do servidor. Roda com `pnpm test`, no
CI de sempre.

Teste em aparelho (por exemplo com Maestro) ficou de fora por ora: exige emulador ou build no CI
(minutos de máquina macOS ou Android a cada PR) para cobrir o mesmo fluxo que o teste acima já
protege. Vale reavaliar quando houver build de distribuição interna estável.

## Link profundo do convite

O esquema do app é `fittrack`. Para abrir um convite no emulador com o app em execução:

```sh
npx uri-scheme open "fittrack://convite/TOKEN" --android
npx uri-scheme open "fittrack://convite/TOKEN" --ios
```

No Expo Go, o endereço usa o prefixo do Expo (`exp://<host>:8081/--/convite/TOKEN`).

## Nova Arquitetura

O projeto usa o Expo SDK 58 (React Native 0.88). A partir do SDK 55, a Nova Arquitetura do React Native fica sempre ativa e não pode ser desligada, conforme o guia oficial do Expo sobre a Nova Arquitetura. Por isso não há `newArchEnabled` na configuração.

## Estrutura e dependências entre pastas

- `app/`: rotas do Expo Router, finas. Grupos `(auth)` (login, cadastro, esqueci a senha, convite) e `(tabs)` (Início, Treinos, Evolução, Conquistas, Perfil).
- `src/core/`: provedores, configuração de ambiente, sessão e preparação do banco na abertura.
- `src/api/`: cliente HTTP, erros, configuração do TanStack Query e destino do cliente gerado.
- `src/db/`: banco local SQLite, executor de migrações numeradas e repositórios (ficha baixada, sessões, séries e fila).
- `src/sync/`: fila de mutações e sincronização (FT-33).
- `src/features/`: áreas de funcionalidade; uma feature não importa outra.
- `src/components/ui/`: componentes base, sem dependência de features, API ou banco.
- `src/components/states/`: estados de carregando, vazio e erro.
- `src/lib/`: utilitários (gerador de IDs UUID v7, armazenamento seguro).
- `src/theme/`: tokens do design system com tema claro e escuro do sistema.
- `src/test/`: setup, simulações de módulos nativos e utilitários de teste. Nos testes, o `expo-sqlite` é trocado pelo SQLite embutido no Node (`node:sqlite`, Node 24), atrás da mesma interface `LocalDatabase`: migrações e repositórios rodam SQL de verdade, em memória.

`app/` importa de `src/features`, `src/components` e `src/core`. `features` pode importar de `components`, `api`, `db`, `sync`, `lib` e `theme`, nunca de outra feature. Só `src/sync` e as funções de repositório de `src/db` escrevem no banco. Telas nunca chamam `fetch` diretamente.

Os provedores e a configuração ficam em `src/core` e não em `src/app` porque o Expo Router usa `src/app` como pasta de rotas quando ela existe.

Os tokens em `src/theme/tokens.ts` seguem o design do projeto, com o primário (`#175fcc`) e o verde de sucesso (`#0e7442`) mais escuros para chegar ao contraste AA, iguais aos do painel web (`src/theme/contrast.test.ts`). Ainda provisórios, marcados com `TODO(design)`: o fundo atrás de diálogos e o ícone do sino.

## Dados no aparelho

- Tokens e segredos ficam somente no armazenamento seguro do sistema (Keychain/Keystore), por `src/lib/secure-storage.ts`.
- O banco local abre e aplica as migrações pendentes antes de exibir as rotas; uma falha mostra a tela de erro com a opção de tentar de novo.

## API e contrato

As chamadas à API usam o cliente gerado com [orval](https://orval.dev) a partir do `openapi.json` publicado nas releases do backend: uma função tipada por rota em `src/api/generated/fittrack.ts` (não editar à mão; telas nunca chamam `fetch`). Todas passam pela instância única `apiFetch` (`src/api/http.ts`), que envia `X-App-Version`, `X-Client: mobile`, `X-Platform` (`ANDROID` ou `IOS`, para a versão mínima por plataforma), `Accept-Language`, `X-Request-Id` e o access token, renova a sessão quando a API responde `TOKEN_EXPIRED`, converte falhas em `ApiError` e avisa quando a API responde `426 UPDATE_REQUIRED`.

Só os corpos de sucesso são tipados; o envelope de erro é o mesmo em todas as rotas e é lido pelo `code`. As rotas do contrato vêm com `/v1`, que o gerador remove porque a versão já está em `EXPO_PUBLIC_API_URL`.

```bash
pnpm api:generate                                      # última release do backend
OPENAPI_VERSION=v0.2.0 pnpm api:generate               # release específica
OPENAPI_SOURCE=../fittrack-api/openapi.json pnpm api:generate  # arquivo local ou outra URL
```

O cliente gerado é versionado. Depois de gerar, rode `pnpm typecheck`: se o app usa um campo ou rota que mudou no contrato, o erro aparece aqui.
