# Соглашения cheburDefi

## Назначение и границы

Проект разрабатывается для реального использования в продакшене. Приоритеты —
корректность данных, надёжность и безопасность. Изменения должны быть проверяемыми
и соответствовать согласованному объёму задачи.

Текущий этап — App Shell, подключение одного браузерного кошелька, наблюдаемые
публичные адреса с названиями и выбором активного кошелька, чтение ETH и USDC
в Ethereum Mainnet и Arbitrum One, а также USDC.e в Arbitrum One; долларовая оценка
этих активов и их общей стоимости по котировкам DefiLlama. Также разрешён read-only
адаптер Uniswap v3: NFT-позиции непосредственно на выбранном адресе, WETH/USDC и WBTC/USDC
в Ethereum и Arbitrum, WETH/USDC.e и WBTC/USDC.e в Arbitrum, состав ликвидности, средства к получению
и отдельная USD-оценка на странице Positions. WETH и WBTC разрешены для этого адаптера.

Первый этап Liquidity Pools использует существующий `/positions` и реальные снимки
Uniswap v3 без демонстрационного портфеля. Разрешены доменная модель аналитики,
чистые расчёты периодов, диапазона, Fee return/APR, PnL, ROI, IL и HODL, а также их тесты.
Исторические метрики доступны только при полных подтверждённых исходных данных;
текущий адаптер истории не получает, поэтому возвращайте недоступность с причиной.
Это не разрешает новые источники данных, сканирование истории, протоколы или ABI.

Второй этап — интерфейс Liquidity Pools на `/positions`: текущая сводка, Cards/Table,
фильтры, сортировки, выбор периода и честные состояния отсутствующей истории.
Не рисуйте графики или sparkline без реальных исторических данных. Нулевую liquidity
не называйте закрытой позицией; история Closed пока недоступна. Настройку Cards/Table
можно сохранять в localStorage, финансовые данные — только в TanStack Query.

Без явного расширения задачи не добавляйте другие токены, контрактные вызовы и ABI,
WalletConnect, транзакции, PnL, Health Factor, Impermanent Loss, финансовые
mock-данные, сторонние DeFi API и backend API за пределами текущего /api/prices,
БД, авторизацию или смарт-контракты.
Никогда не запрашивайте и не храните приватные ключи или seed-фразы.

## Архитектура

- `src/app` — App Router, layout, metadata и глобальные провайдеры.
- `widgets` — крупные UI-блоки; зависит от features, entities, shared.
- `features` — сценарии; зависит от entities, protocols, shared.
- `entities` — бизнес-сущности; зависит только от shared.
- `protocols` — изолированные адаптеры; зависит от shared и типов entities.
- `shared` — общая инфраструктура/UI, без импортов верхних слоёв.
- Не импортируйте соседние адаптеры друг в друга. Не создавайте универсальные
  интерфейсы, barrel exports, пустые реализации и лишние сегменты заранее.
- Используйте `@/` → `src/`. Будущим модулям достаточно README с ответственностью.

## Реализация

- Server Components по умолчанию; `use client` только для контекста, hooks,
  интерактивности и browser API. Передавайте серверный UI в providers через children.
- TypeScript strict; не используйте необоснованный `any` и не отключайте ESLint.
- TanStack Query хранит асинхронные данные. Zustand — только действительно общее
  клиентское состояние; не дублируйте query cache и не создавайте store заранее.
- Web3-сети и HTTP transports определяются в `shared/config/chains.ts`.
  Wagmi config создаётся фабрикой с `ssr: true`; не делите изменяемый query cache
  между SSR-запросами. Разрешены обнаружение EIP-6963 кошельков, явное подключение
  пользователем, чтение ETH через Wagmi useBalance и balanceOf проверенных контрактов
  USDC/USDC.e через useReadContract. Список и decimals заданы в wallet/supported-tokens.ts.
  Для Uniswap v3 разрешены только чтения ABI из protocols/uniswap: перечисление NFT,
  параметры позиции, getPool, проверка пары/комиссии, slot0, ticks и fee growth.
  Общие метаданные токенов заданы в shared/config/tokens.ts. Снимок каждой сети читается
  на одном блоке; неполные данные и неуспешные обновления отмечаются явно. Не добавляйте
  staking/vault-адаптеры, сканирование истории, collect/decreaseLiquidity, подписи
  или транзакции. Средства к получению могут включать ранее снятый капитал:
  не называйте всю эту сумму заработанными комиссиями.
  Балансы активов запрашиваются независимо; ошибка не равна нулевому балансу.
  Сеть чтения задаётся явно;
  не запрашивайте переключение сети в расширении, подписи или транзакции.
  WalletSessionProvider восстанавливает только последний выбранный кошелёк через
  публичный reconnect API Wagmi; общий reconnectOnMount отключён. До подтверждения
  расширением не показывайте сохранённый адрес или баланс. Явный Disconnect должен
  сохраняться после перезагрузки. В localStorage допустимы только публичные метаданные
  подключения и настройки; при недоступном хранилище поддерживайте текущую вкладку.
  Наблюдаемые адреса и выбор активного кошелька хранятся отдельно в Zustand store,
  создаваемом на дерево провайдеров. Восстанавливайте настройки после гидратации,
  проверяйте адреса и сохранённые данные. Активный наблюдаемый адрес не зависит от
  смены аккаунта и Disconnect в расширении. Балансы остаются в TanStack Query.
- Котировки DefiLlama читаются через /api/prices только для фиксированного списка
  публичных market IDs. Не передавайте поставщику цен адреса кошельков. Кэш сервера
  содержит только общие котировки, клиентские котировки остаются в TanStack Query.
  Не приравнивайте USDC/USDC.e к $1. Сохраняйте timestamp источника, явно отмечайте
  неполную или устаревшую оценку. Количества, USD-расчёты и суммы — bigint;
  округляйте общий итог после суммирования, не переводите балансы в Number.
- Проверяйте официальные deployments и поддержку сети перед каждым новым адаптером.
  Не предполагайте, что все протоколы доступны в Arbitrum One в одинаковом виде.
- `NEXT_PUBLIC_*` видимы в браузере и фиксируются при build. Не помещайте туда секреты.
  При добавлении env обновляйте Zod-схему, `.env.example` и README, не выводите значения
  RPC в диагностику ошибок.
- Цвета и радиусы берите из CSS tokens; тёмная тема — по умолчанию. Сохраняйте
  поддержку светлой темы, клавиатуры и мобильных экранов. shadcn компоненты добавляйте
  в `shared/ui` только по фактической необходимости.
- Сохраняйте npm и `package-lock.json`. Не переинициализируйте проект и не обновляйте
  зависимости без необходимости. Не меняйте Next.js flags без изучения локальных docs.

## Проверки и завершение

Перед завершением запускайте `npm run lint`, `npm run typecheck`,
`npm run format:check`, `npm test`, `npm run build`; исправляйте ошибки. При UI-изменениях
проверяйте навигацию, обе темы и узкий экран. Тесты добавляйте для реального поведения
и будущей финансовой логики, а не для повторения разметки placeholders.
Документируйте ограничения и неуспешные проверки. Не создавайте git commit
самостоятельно. Сохраняйте автоматически управляемые блоки Next.js ниже.
Тестовые провайдеры и ответы RPC допускаются только в `tests/`; не добавляйте
тестовый кошелёк или демонстрационные балансы в интерфейс приложения.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
