# cheburDefi

Персональное приложение для будущего мониторинга DeFi-позиций, доходности и рисков.
Проект разрабатывается **в образовательных целях**: сложная Web3-логика добавляется
постепенно, небольшими проверяемыми шагами.

## Текущий статус

Подготовлен только фундамент: App Router, адаптивная оболочка с Sidebar и Header,
пять страниц-заглушок, тёмная тема по умолчанию и переключение на светлую с сохранением
выбора в браузере. На узких экранах Sidebar сворачивается до панели иконок с доступными
названиями ссылок. Цвета и радиусы заданы CSS variables в `src/app/globals.css`.

Маршруты: `/` (Overview), `/positions`, `/analytics`, `/wallets`, `/settings`.

Настроена инфраструктура Arbitrum One (chain ID `42161`), но приложение **не выполняет
RPC-запросы**. Нет подключения кошелька, финансовых mock-данных, графиков, расчётов,
интеграций протоколов/API, базы данных, авторизации, backend API или транзакций.
Наличие библиотек и директорий протоколов не означает, что эти возможности реализованы.

## Стек

| Назначение            | Технологии                                              |
| --------------------- | ------------------------------------------------------- |
| Приложение            | Next.js 16.5.0 App Router, React / React DOM 19.3.1     |
| Типизация             | TypeScript 5.9.3, `strict: true`, alias `@/*` → `src/*` |
| Интерфейс             | Tailwind CSS 4.3.3, shadcn/ui (new-york), Lucide React  |
| Асинхронное состояние | TanStack Query 5                                        |
| Клиентское состояние  | Zustand 5, установлен без глобального store             |
| Блокчейн              | Viem 2, Wagmi 3                                         |
| Валидация             | Zod 4                                                   |
| Будущие графики       | Recharts 3, установлен без использования в UI           |
| Качество              | ESLint + eslint-config-next, Prettier                   |

Точные версии фиксируются в `package-lock.json`; используйте npm и `npm ci`.
Next.js, React и Tailwind сохранены из исходного проекта.
ESLint приведён с исходной версии 10 к 9: peer-диапазоны плагинов текущего
`eslint-config-next` ещё не включают ESLint 10. npm помечает ESLint 9 как устаревший;
переход на 10 следует выполнить после обновления совместимости этих плагинов.

Дополнительные зависимости ограничены потребностями оболочки:

- `next-themes`: сохранение темы и её установка до гидратации.
- `geist`: локальные Geist Sans/Mono, без загрузки Google Fonts при сборке.
- `@radix-ui/react-slot`, `class-variance-authority`, `clsx`, `tailwind-merge`:
  стандартная композиция и стили единственного добавленного shadcn-компонента Button.

shadcn/ui хранится исходным кодом в `src/shared/ui`, отдельная библиотека компонентов
во время выполнения не требуется. `components.json` направляет будущие компоненты
и их импорты в этот слой. Добавляйте только реально используемые компоненты.
Tailwind 4 использует существующий `@tailwindcss/turbopack`; дополнительный PostCSS
pipeline и `tailwind.config.*` не нужны.

## Запуск

Требуется Node.js 22 LTS и npm. Команды выполняются из корня проекта.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Откройте [localhost:3000](http://localhost:3000).
В macOS/Linux вместо `Copy-Item` используйте `cp .env.example .env.local`.
Публичный RPC используется по умолчанию, поэтому `.env.local` необязателен.

```sh
npm run lint
npm run typecheck
npm run format:check
npm run build
npm run start
```

`typecheck` сначала генерирует route types через `next typegen`, затем запускает
`tsc --noEmit`, поэтому работает и после чистого checkout. `format` исправляет
форматирование. Production-сервер (`start`) требует предварительной сборки (`build`).

## Переменные окружения

| Переменная                     | Назначение                         | Значение по умолчанию                                               |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------- |
| `NEXT_PUBLIC_ARBITRUM_RPC_URL` | Публичный HTTP(S) RPC Arbitrum One | RPC из определения сети Viem, если переменная отсутствует или пуста |

Zod проверяет URL в `src/shared/config/env.ts`; неверное значение останавливает запуск
или сборку без вывода самого URL. `.env.example` содержит только шаблон, `.env.local`
исключён из Git. `NEXT_PUBLIC_*` встраивается в браузерный bundle при сборке: после
изменения production-значения нужна новая сборка. Секретные ключи RPC сюда добавлять
нельзя; используйте публичный endpoint или ключ, предназначенный для браузера.
Приватные ключи и seed-фразы приложению не нужны.

## Архитектура

```text
src/
├── app/
│   ├── (dashboard)/
│   │   ├── _components/page-placeholder.tsx
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── positions/page.tsx
│   │   ├── analytics/page.tsx
│   │   ├── wallets/page.tsx
│   │   └── settings/page.tsx
│   ├── providers/app-providers.tsx
│   ├── icon.svg
│   ├── globals.css
│   └── layout.tsx
├── widgets/
│   ├── sidebar/{sidebar,navigation}.tsx
│   └── header/{header,page-title}.tsx
├── features/
│   ├── README.md
│   └── theme-toggle/theme-toggle.tsx
├── entities/README.md
├── protocols/
│   ├── README.md
│   ├── aave/README.md
│   ├── uniswap/README.md
│   └── lido/README.md
└── shared/
    ├── api/README.md
    ├── config/{chains,env,navigation}.ts
    ├── constants/README.md
    ├── hooks/README.md
    ├── lib/
    │   ├── utils.ts
    │   └── web3/{public-client,wagmi-config}.ts
    ├── types/README.md
    └── ui/button.tsx
```

| Слой        | Ответственность и зависимости                                                  |
| ----------- | ------------------------------------------------------------------------------ |
| `app`       | Маршруты, metadata, layout, глобальные провайдеры; собирает нижние слои        |
| `widgets`   | Крупные блоки интерфейса; использует features, entities, shared                |
| `features`  | Пользовательские сценарии; использует entities, protocols, shared              |
| `entities`  | Бизнес-модели, схемы и UI сущностей; использует shared                         |
| `protocols` | Независимые адаптеры протоколов; использует shared и типы entities             |
| `shared`    | Общие UI-примитивы, конфигурация и инфраструктура; не зависит от верхних слоёв |

Это облегчённая модульная архитектура, вдохновлённая FSD: без лишних сегментов,
barrel-файлов и универсальных интерфейсов до появления реального повторения.
README в пока не реализованных модулях объясняют их назначение.

Страницы, оба layout и оболочки Sidebar/Header — Server Components. Клиентскими
остаются провайдеры, активная навигация, заголовок текущего маршрута и переключатель
темы. Server Components передаются провайдерам через `children`.

## Web3 и SSR

- `shared/config/chains.ts` — единый список сетей и фабрика HTTP-транспортов.
- `shared/lib/web3/public-client.ts` — Viem Public Client без account и подписания.
  Само создание клиента не выполняет запросы.
- `shared/lib/web3/wagmi-config.ts` — фабрика Wagmi config с `ssr: true`.
  Connectors, обнаружение injected providers и reconnect отключены, сохранение
  Web3-состояния отключено через встроенный `noopStorage`:
  инфраструктура пока предназначена только для последующих read-only сценариев.
  `storage: null` не используется: текущая версия Wagmi при SSR-гидратации ожидает
  интерфейс persistence даже при отсутствии сохранённых данных.
- `AppProviders` создаёт стабильные QueryClient/Wagmi config для своего дерева через
  lazy `useState`; изменяемый query cache не разделяется между SSR-запросами.
  Сейчас нет suspense queries или server prefetch. При их появлении добавляйте
  request-scoped prefetch, HydrationBoundary и устойчивый к suspension browser client
  по официальному руководству TanStack Query.
- `next-themes` устанавливает класс темы до гидратации. `suppressHydrationWarning`
  применяется только к `<html>`, атрибуты которого меняет библиотека; остальная
  разметка гидратируется обычно. Иконки темы переключаются CSS без mounted-заглушки.

Чтобы добавить EVM-сеть, добавьте её определение в `supportedChains`, отдельный
транспорт в `createTransports`, явную публичную env-переменную в Zod-схему и
`.env.example`. `defaultChain` определяет сеть standalone Public Client. Не пытайтесь
определять сеть только по URL RPC. Мультисетевой UI и выбор сети добавляйте отдельно.

## Добавление протоколов

1. Согласуйте небольшой учебный этап: конкретный протокол, сеть и одно чтение.
2. Проверьте официальную поддержку сети, версию и deployment-адреса. Lido в Arbitrum
   нельзя автоматически считать эквивалентом стейкинга в Ethereum.
3. Реализацию, адреса и минимальный ABI поместите в `protocols/<name>`.
4. Нормализуйте результат в необходимые типы `entities`; учитывайте decimals,
   chain ID, ошибки и отсутствие позиции. Общую абстракцию вводите только при
   реальном совпадении нескольких адаптеров.
5. Подключайте данные через TanStack Query с ключом, включающим сеть и адрес.
   Проверяйте расчёты отдельными тестами, когда эти расчёты появятся.

Не генерируйте весь адаптер или сложную финансовую математику заранее. Сейчас
запрещены ABI, контрактные вызовы, позиции, PnL, Health Factor, Impermanent Loss
и любые операции подписи.

## Правила разработки

См. [AGENTS.md](AGENTS.md). Сохраняйте `strict`, не добавляйте необоснованный `any`,
не отключайте ESLint-правила. Используйте Server Components по умолчанию и семантические
цветовые токены. Сохраняйте текущий npm lockfile и настройки Next.js. Не создавайте
Zustand store без реального клиентского состояния, общего нескольким компонентам.
Не дублируйте в нём серверные данные TanStack Query.

Официальные руководства:
[Wagmi SSR](https://wagmi.sh/react/guides/ssr),
[Viem Public Client](https://viem.sh/docs/clients/public),
[TanStack Query SSR](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr),
[shadcn/ui](https://ui.shadcn.com/docs/installation/manual).
