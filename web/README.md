# Фронтенд Hroniq

SPA для ведения Bullet Journal: React 19, TypeScript 6, Vite 8,
TanStack Router и TanStack Query, [`@ory/client-fetch`](https://www.npmjs.com/package/@ory/client-fetch)
для Ory Kratos, [`@floating-ui/react-dom`](https://floating-ui.com/) для позиционирования
меню, oxlint. Собранный бандл (`web/dist`) встраивается в бинарник
`gateway` через `//go:embed dist`
([handler.go](../internal/service/gateway/frontend/handler.go)): SPA и API
работают на одном origin, без отдельного веб-сервера и CORS.

Запуск бэкенда и HTTP API описаны в [корневом README](../README.md) и
[docs/api-design.md](../docs/api-design.md).

## Запуск и сборка

Нужны Node 22 и запущенный `gateway` на `http://localhost:8080`.

```sh
cd web
npm ci
npm run dev       # Vite на http://localhost:5173; /api и /auth проксируются на localhost:8080
npm run build     # tsc -b && vite build -> web/dist
npm run lint      # oxlint
npm run preview   # статический просмотр web/dist (без прокси /api и /auth)
```

В Taskfile из корня есть `task web` (`npm ci && npm run build`) и `task web-lint`.

`gateway` встраивает `internal/service/gateway/frontend/dist` (`//go:embed dist`),
а `npm run build` пишет в `web/dist`. В каталоге встраивания в git лежит заглушка
`index.html`, поэтому Go-сборка проходит и без фронта, но `gateway` отдаёт эту
заглушку. Чтобы `go run ./cmd/gateway` отдавал настоящий SPA, положите сборку в
тот же каталог, как это делает `Dockerfile` (стадия `web-builder`):

```sh
cp -R dist/. ../internal/service/gateway/frontend/dist/
```

После локальных запусков верните каталог в исходное состояние:
`git checkout -- internal/service/gateway/frontend/dist && git clean -fd internal/service/gateway/frontend/dist`.

В CI шаг `.github/actions/build-frontend` остался ради проверки типов (`tsc -b`):
для `go build` и `go test` он больше не нужен.

`npm run build` сначала запускает `tsc -b`, поэтому ошибка типов ломает сборку.

## Фичефлаги

Флаги — переменные Vite (`import.meta.env`): они читаются **при сборке** и
попадают в бандл, поэтому без пересборки значение не изменится. Список — в
[src/shared/config/features.ts](src/shared/config/features.ts).

| Флаг | Что включает | По умолчанию |
| --- | --- | --- |
| `VITE_FF_BULLET_EDIT` | действие «Изменить» у открытой записи и Undo-тост после удаления | выключен |

`npm run dev` включает флаг через [.env.development](.env.development).
Прод-сборка оставляет его выключенным; локально флаг включают в `.env.local`
(не коммитить) или в командной строке:

```sh
VITE_FF_BULLET_EDIT=true npm run build
```

Удаление (`DELETE /api/bullets/{id}`) работает независимо от
`VITE_FF_BULLET_EDIT`. Undo отправляет `POST /api/bullets/{id}/restore`, но
бэкенд RPC `RestoreBullet` пока не реализует, поэтому восстановление завершится
ошибкой.

## Маршруты

Роутер собирается кодом в [src/app/router.tsx](src/app/router.tsx), без файловых
маршрутов. `beforeLoad` проверяет доступ через `sessionQuery`, а `loader`
загружает данные журнала через `prefetchQuery`; ошибку показывает сама страница.

| Путь | Страница | Доступ |
| --- | --- | --- |
| `/` | редирект на `/today` | — |
| `/today` | журнал: лента дней, создание записей | нужна сессия, иначе `/login` |
| `/tomorrow` | future log: завтра и бэклог | нужна сессия, иначе `/login` с `return_to` |
| `/login` | вход (`?flow=`, `?return_to=`, `?refresh=true`) | только гость; с `refresh=true` — повторный вход залогиненного |
| `/registration` | регистрация (`?flow=`, `?return_to=`) | только гость |
| `/recovery` | восстановление пароля по коду из письма (`?flow=`) | только гость |
| `/settings` | смена пароля (`?flow=` из Kratos) | нужна сессия |
| `/error` | ошибка Kratos flow (`?id=`) | публичная |

Неизвестный путь ведёт на `/today`, а незалогиненного — на `/login`. Если
переход по SPA не укладывается в секунду, показывается `Splash`; наведение на
ссылку заранее подгружает соседнюю страницу (`defaultPreload: "intent"`).
`safeReturnPath` пропускает `return_to` только как локальный путь — это
защищает от open redirect.

## Аутентификация

Браузер работает с Kratos только через `gateway` по same-origin пути `/auth/*`
([src/shared/api/auth/kratos.ts](src/shared/api/auth/kratos.ts)). Клиент
`FrontendApi` смотрит на `basePath: "/auth"` с `credentials: "include"`;
browser-flow идут в JSON-режиме (`Accept: application/json`).

- `getSession()` (`toSession`) возвращает identity или `null` на `401`/`403`;
  `sessionQuery` (`entities/session`) кэширует результат.
- `loader` маршрута создаёт flow (`login`, `registration`, `recovery`,
  `settings`), а `AuthFlowForm` (`features/auth-flow`) рисует общую форму.
  Просроченный или чужой flow (`403`/`404`/`410`) при загрузке заменяется
  новым; если flow истёк при отправке, форма получает новый flow с сообщением.
  Ошибки валидации (`400` с flow в теле) показываются прямо в форме.
- `recovery` идёт в два шага: email → код из письма. После принятого кода
  Kratos выдаёт сессию и переводит на settings-flow (`/settings?flow=...`), где
  пользователь задаёт новый пароль.
- Смена пароля требует привилегированной сессии. Если она устарела, клиент
  бросает `SessionRefreshRequired`, и приложение уводит на
  `/login?refresh=true&return_to=/settings`, а после входа возвращает
  пользователя в настройки.
- [src/shared/ui/flow-form/messages.ts](src/shared/ui/flow-form/messages.ts)
  переводит тексты Kratos на русский по id сообщения; неизвестные остаются как
  есть.
- Выход (`useLogout`) чистит кэш прошлого пользователя. Если `/api` ответил
  `401`, `QueryClient` сбрасывает сессию и уводит на `/login` (см.
  [src/app/providers/queryClient.ts](src/app/providers/queryClient.ts)).

## Данные и кэш

Запросы к API идут через `request` в
[src/shared/api/request.ts](src/shared/api/request.ts): он разворачивает конверт
`{ "data": ..., "error": ... }` и бросает `ApiError` с кодом-строкой.

- [src/pages/journal/api/bulletsApi.ts](src/pages/journal/api/bulletsApi.ts)
  содержит методы `GET/POST /api/bullets`, `complete`, `cancel`, `migrate`,
  `delete`, `restore`. `GET /api/bullets` отдаёт плоский список; `listBullets`
  группирует его в `BulletLog`: дни по убыванию `scheduledDate`, внутри дня и
  бэклога — по возрастанию `scheduledAt`. Записи с `scheduledDate: null`
  попадают в `backlog`.
- [src/pages/journal/api/bulletsQueries.ts](src/pages/journal/api/bulletsQueries.ts)
  определяет `bulletsQuery` (добавляет пустой «сегодняшний» день) и мутации.
  Создание, выполнение, отмена и перенос обновляют кэш оптимистично и
  откатываются при ошибке; ответ сервера затем заменяет запись в кэше.
- Удаление сразу уходит на сервер, а запись исчезает из кэша. В течение 5 секунд
  `UndoToast` может вернуть её; при следующем удалении окно Undo для предыдущей
  записи закрывается.

`QueryClient` задаёт `staleTime: 60_000`, до трёх повторов запроса (кроме
`401`) и общий обработчик `401` для `QueryCache` и `MutationCache`.

## Future log

- Вкладки `JournalTabs` переключают `/today` и `/tomorrow`; лента «сегодня» не
  дублирует завтрашний день.
- `/tomorrow` содержит две секции: завтрашний день и бессрочный бэклог
  («предстоящее»).
- Создание записи в «завтра» и бэклоге уходит на сервер (`POST /api/bullets` с
  `scheduledDate` нужной даты или `null` для бэклога), переносы между «сегодня»,
  «завтра» и «предстоящим» — через `POST /api/bullets/{id}/migrate`
  (`useCreateBulletMutation`, `useMigrateBulletMutation`).
- Правка записи меняет только кэш (`useUpdateBulletMutation`, `TODO(backend)` в
  `bulletsQueries.ts`); её интерфейс и Undo-тост закрыты флагом
  `VITE_FF_BULLET_EDIT`.

## Оформление, темы и PWA

- Стили — обычный CSS с CSS-переменными, без UI-библиотеки; выпадающие меню
  позиционирует Floating UI. Общие токены и
  тема по умолчанию «Paper» лежат в
  [src/app/styles/index.css](src/app/styles/index.css), палитры Catppuccin — в
  [src/app/styles/catppuccin.css](src/app/styles/catppuccin.css).
- Темы — «Paper» (без `data-theme`, светлая или тёмная по
  `prefers-color-scheme`) и Catppuccin: «Latte», «Frappé», «Macchiato»,
  «Mocha». `features/theme-switch` хранит выбор в `localStorage` (`hroniq-theme`)
  и ставит `data-theme` на `<html>`. Inline-скрипт и стили сплэша в
  [index.html](index.html) дублируют список тем, чтобы применить её до первой
  отрисовки; при добавлении темы правьте оба места.
- Шрифты — Caveat (записи) и Golos Text (интерфейс), локальные копии из
  Google Fonts в [src/app/styles/fonts](src/app/styles/fonts) (лицензии OFL
  рядом). Корневой loader ждёт их загрузку до 2 секунд (`waitForFonts`), пока
  показывается сплэш; тот же `Splash` приложение показывает при медленных
  переходах и загрузке записей.
- PWA собирает `vite-plugin-pwa`: в [vite.config.ts](vite.config.ts) описан
  манифест, плагин генерирует `manifest.webmanifest` и сервис-воркер с precache
  оболочки (HTML, JS/CSS, шрифты, иконки; `/api` и `/auth` не кэшируются).
  Новый SW ждёт подтверждения: тост «Доступно обновление» из
  `features/pwa-update` по кнопке «Обновить» перезагружает вкладку. Иконки
  `icon-*.png` и `apple-touch-icon.png` лежат в `public/`, мета-теги — в
  `index.html`.

## Структура

Структура в духе Feature-Sliced Design; алиас `@` ведёт на `src` (см.
`vite.config.ts` и `tsconfig.app.json`).

```text
src/
  app/        точка входа, роутер, QueryClient, стили и токены тем
  pages/      страницы маршрутов: journal (today/tomorrow), login,
              registration, recovery, settings, auth-error
  widgets/    page-layout: каркас страницы, шапка, меню аккаунта, AuthLayout
  features/   auth-flow, bullet-legend, pwa-update, theme-switch
  entities/   session: запрос сессии и выход
  shared/     api (request, Kratos), config (фичефлаги), lib (даты, шрифты,
              linkify, useFloatingMenu), ui (flow-form, logo, splash)
```

Новые auth-формы переиспользуют `AuthFlowForm` и `flow-form/messages.ts`;
подписи и иконки типов записей лежат в `pages/journal/ui/bulletMarks.ts` и
`bulletIcons.tsx`.

## Линтер и проверки

`npm run lint` запускает oxlint с плагинами `react`, `typescript`, `oxc`
([.oxlintrc.json](.oxlintrc.json)): `react/rules-of-hooks` — ошибка,
`react/only-export-components` — предупреждение. CI выполняет только
`npm run build`, который проверяет типы через `tsc -b`. Автотестов у фронтенда
пока нет; линтер запускают локально через `npm run lint` или `task web-lint`.
