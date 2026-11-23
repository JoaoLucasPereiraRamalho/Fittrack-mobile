# Changelog

Todas as mudanças relevantes do app do atleta. Segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/) e acompanha a versão do contrato da API: a 1.0.0 usa o `openapi.json` da release `v1.0.0` do `fittrack-api`. A versão do app (`app.config.ts`) é a que a API compara com a versão mínima (`426 UPDATE_REQUIRED`); o número do build é incrementado pelo EAS. As entradas saem dos commits (Conventional Commits).

## [1.0.0] - 2026-11-23

Primeira versão estável (2026-11-16 a 2026-11-23).

### Funcionalidades

- **api:** add generated api client
- **auth:** add mobile login and registration with secure storage
- **db:** add local sqlite schema and migrations
- **db:** add local repositories
- **execution:** add session flow and exercise list
- **execution:** add set logging screen
- **execution:** add rest timer, skip and swap
- **execution:** improve accessibility of workout screen
- **execution:** add finish session and summary
- **feedback:** add feedback entry point
- **files:** add attachment ui
- **gamification:** add mobile achievements screens
- **gamification:** add post-workout celebration after server confirmation
- **library:** add mobile exercise detail
- **linking:** add mobile invite acceptance flow
- **messaging:** add mobile chat
- **notifications:** add mobile home and notifications list
- **notifications:** add mobile push registration and preferences
- **platform:** add error tracking
- **platform:** add update required screen
- **prescription:** add mobile workouts screens
- **privacy:** add consent versions and privacy screens
- **privacy:** add export and deletion screens
- **progress:** add timeline screens
- **progress:** add exercise progress charts
- **progress:** expose estimated 1rm
- **students:** add mobile anamnesis and measurements screens
- **sync:** cache active mesocycle for offline use
- **sync:** add media cache for workout exercises
- **sync:** write local data and outbox mutation atomically
- **sync:** add outbox sender with retry
- **sync:** add sync status indicator
- **sync:** handle rejected and deferred mutations
- **sync:** apply server changes from pull

### Correções

- **a11y:** address mobile accessibility audit
- **execution:** return to existing tabs from session summary
- **workouts:** suggest the session the server picks for today

### Documentação

- **perf:** add final performance and reliability report
- document local development setup

### Testes

- **e2e:** add mobile critical flow test
- **sync:** add outbox failure injection test
- keep tests off a local api websocket

### Integração contínua

- add mobile pipeline
- add pull request template
- add api contract check

### Manutenção

- **mobile:** configure internal distribution builds
- **security:** fix findings from dependency and input review
- estrutura inicial do front do atleta
- update api contract for gamification
- update api contract for chat, push and attachments
- final cleanup and documentation update
