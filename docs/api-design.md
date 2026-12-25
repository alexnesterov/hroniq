# API — проектирование

> Документ описывает HTTP API сервиса `gateway` (`internal/service/gateway/`) —
> единственной точки входа для браузера. Сессию `gateway` проверяет через Ory Kratos
> (`/sessions/whoami`, см. раздел «Аутентификация»), а операции с bullet'ами проксирует
> в `journal` по gRPC. Тела ответов — gRPC-ответы `journal`, сериализованные `protojson`
> (`api/proto/journal/v1/journal.proto`), поэтому поля приходят в camelCase, а значения
> enum'ов — полными именами из proto (`KIND_TASK`, `SIGNIFIER_OPEN`).
>
> **Обработка ошибок:** `gateway` переводит gRPC-статусы `journal` во всех
> bullet-эндпоинтах в HTTP-статусы (`server.RespondGRPCError` / `server.GRPCCodeToHTTPStatus`):
> `InvalidArgument` → `400`, `NotFound` → `404`, для 5xx сообщение заменяется на
> `http.StatusText`. `gateway` маршалит ответы bullet-эндпоинтов через `protojson` с
> `EmitUnpopulated: true`, поэтому у активных записей приходит `"deletedAt": null`,
> а у записей бэклога — `"scheduledDate": null`.

## 1. Сущности

### Bullet

| Поле          | Тип       | Описание                                                          |
| ------------- | --------- | ----------------------------------------------------------------- |
| id            | UUID      |                                                                   |
| userId        | UUID      | владелец — ID identity в Ory Kratos                               |
| kind          | string    | `KIND_TASK` \| `KIND_EVENT` \| `KIND_NOTE`, обязательное |
| signifier     | string    | `SIGNIFIER_OPEN` \| `SIGNIFIER_COMPLETED` \| `SIGNIFIER_CANCELLED` |
| content       | string    | обязательное, ≤200 рун                                            |
| scheduledDate | string \| null | дата дня `YYYY-MM-DD`; `null` — бэклог (предстоящее, future log); по дате фронтенд группирует список |
| scheduledAt   | timestamp | время внутри дня (RFC 3339, UTC); порядок сортировки в дне; при создании и переносе равно моменту операции |
| createdAt     | timestamp | RFC 3339, UTC                                                     |
| updatedAt     | timestamp | RFC 3339, UTC                                                     |
| deletedAt     | timestamp \| null | заполняется при soft-delete; в ответах bullet-эндпоинтов у активных записей приходит `null` |

Как в нотации Bullet Journal, `kind` описывает разновидность записи (задача,
событие, заметка), а `signifier` — её состояние (открыта, выполнена, отменена).
Реализованы переходы `open` → `completed` и `open` → `cancelled` (см. `POST
/api/bullets/{id}/complete` и `POST /api/bullets/{id}/cancel`); повторный вызов
для уже `completed`/`cancelled` записи идемпотентен. Завершить задачу можно,
только если она запланирована на сегодня или раньше; задачи из «Завтра» и
бэклога сначала переносят в сегодня. Записи без даты
(`scheduledDate = null`) попадают в бэклог (предстоящее, future log). Перенос
(`POST /api/bullets/{id}/migrate`) статус не меняет: открытая запись переезжает на
выбранную дату или в бэклог (`scheduledDate` = дата или `null`, `scheduledAt` и
`updatedAt` = момент переноса, `createdAt` сохраняется). Удаление — soft-delete:
`deletedAt` заполняется, запись пропадает из `GET /api/bullets`, и операции её
больше не находят. Ниже в тексте значения сокращены (`open`, `task`), в JSON они
всегда полные.

**Операции:** Create, List, Complete, Migrate, Cancel, Delete.
`RestoreBullet` объявлен в proto: фронтенд вызывает его для Undo после удаления
(`POST /api/bullets/{id}/restore`), но на бэкенде метод пока не реализован.

### Collection

> Реализация отложена: сначала MVP на `Bullet`, `Collection`
> подключается позже.

Как в Bullet Journal, каждый bullet живёт в коллекции — произвольном
именованном списке.

| Поле       | Тип       | Описание                    |
| ---------- | --------- | --------------------------- |
| id         | UUID      |                             |
| topic      | string    | обязательное, ≤100 символов |
| created_at | timestamp |                             |
| updated_at | timestamp |                             |

**Операции:** Create, List, Get, Update, Delete.

---

## 2. Общий формат ответов

**Успех — одиночный объект:**

```json
{
  "data": {
    /* сущность */
  }
}
```

**Успех — список:**

```json
{
  "data": [
    /* Bullet[] */
  ]
}
```

**Ошибка:**

```json
{
  "data": null,
  "error": {
    "code": 400,
    "message": "invalid request body"
  }
}
```

`error.code` — числовой HTTP-статус (дублирует статус-код ответа),
отдельного строкового кода ошибки нет. `message` — текст ошибки: ошибки `gateway`
используют `http.StatusText` или своё сообщение (`invalid request body`), а
переведённые ошибки `journal` — сообщение gRPC-статуса (кроме 5xx: там
подставляется `http.StatusText`).

| Код | Когда                                                 |
| --- | ----------------------------------------------------- |
| 200 | успешный GET/POST/DELETE                              |
| 201 | ресурс создан                                         |
| 400 | некорректный JSON или `id` в пути, дата в прошлом, доменная валидация |
| 401 | нет действующей сессии Kratos (`"Unauthorized"`)      |
| 404 | ресурс не найден (`complete`/`migrate`/`cancel`/`delete`) |
| 500 | внутренняя ошибка или недоступный Kratos              |
| 503 | `journal` недоступен (`Unavailable`)                  |

### Обработка ошибок

- **Gateway без вызова `journal`:** `POST /api/bullets` и
  `POST /api/bullets/{id}/migrate` на тело, которое не разбирается `protojson`
  (включая пустое тело у `migrate`, невалидный JSON или неизвестное имя enum'а,
  например `"task"`), отвечают `400` с `"message": "invalid request body"`;
  `POST /api/bullets/{id}/{complete,migrate,cancel}` на невалидный `id` в пути —
  `400` с `"message": "Bad Request"`. Middleware аутентификации при
  отсутствии или неактивности сессии отвечает `401` `"Unauthorized"`, а при
  недоступном Kratos — `500` `"Internal Server Error"`.
- **Ошибки `journal`:** все bullet-эндпоинты переводят gRPC-коды через
  `server.GRPCCodeToHTTPStatus`: `InvalidArgument` → `400`, `NotFound` → `404`
  с сообщением из `journal`; `Internal` и прочие 5xx → стандартный
  `http.StatusText` (например, `500 "Internal Server Error"`). В разделах ниже
  для ошибок `journal` указаны HTTP-код и сообщение ответа.

---

## 3. Аутентификация

Аккаунты и сессии ведёт [Ory Kratos](https://www.ory.sh/docs/kratos/). Вход — по email и
паролю; регистрация проходит одной формой и сразу выдаёт сессию. Своих эндпоинтов логина
у `gateway` нет.

- **`/auth/*`** — публичный API Kratos: `gateway` проксирует его без изменений, снимая
  префикс `/auth`. Браузер обращается к Kratos только так: cookie сессии
  `ory_kratos_session` и CSRF-cookie живут на том же origin, что и SPA, поэтому CORS не
  нужен. Основные пути:
  `/auth/self-service/{login,registration}/browser` (SPA, `Accept: application/json`),
  `/auth/self-service/{login,registration}/api` (API-клиенты), `/auth/sessions/whoami`,
  `/auth/self-service/logout/browser`.
- **`/api/*`** — на каждый запрос `gateway` вызывает Kratos `/sessions/whoami` и передаёт
  `Cookie` браузера или заголовок `X-Session-Token` (API-клиенты: Bruno, curl). При
  действующей сессии ID identity из Kratos уходит в `journal` полем `user_id`, и каждая
  операция с bullet затрагивает только записи этого пользователя. Нет сессии или она
  неактивна → `401`:

```json
// response 401
{
  "data": null,
  "error": {
    "code": 401,
    "message": "Unauthorized"
  }
}
```

SPA на `401` от `/api` сбрасывает сессию (`ApiError` с кодом `401`) и уводит на `/login`.

---

## 4. Эндпоинты

### Health

**GET /health** → `200 { "status": "ok" }` — для healthcheck в Docker и оркестраторах.
Состояние Kratos и `journal` он не проверяет, сессия на этом пути не требуется.

### Bullets

> Даты в примерах условные: `2027-01-15` (сегодня) и `2027-01-16` (завтра). В реальном
> запросе `scheduledDate` не может быть раньше сегодняшней даты.

#### POST /api/bullets

**Сценарий**: пользователь записывает новую задачу, событие или заметку —
на сегодня, на завтра или в предстоящее (бэклог future log).

- **Актор**: пользователь
- **Предусловие**: нет (создаётся новый bullet)
- **Основной поток**: `content` и `kind` заполнены, `scheduledDate` передан →
  `journal` создаёт bullet со `signifier = open`; `scheduledDate` — дата
  `YYYY-MM-DD` или `null` (бэклог, запись без даты); `scheduledAt` равен
  моменту создания
- **Особенности**:
  - `scheduledDate` передаётся явно: сегодняшняя дата — для сегодняшнего дня,
    завтрашняя — для «Завтра», `null` — для предстоящего. Отсутствие поля и
    пустая строка `""` тоже попадают в бэклог, а не в сегодня.
  - сервер отклоняет дату раньше сегодняшней
  - `scheduledAt` всегда равен моменту создания; записи в бэклоге сортируются
    по `scheduledAt`
- **Ошибка**:
  - тело не разбирается как `CreateBulletRequest` (невалидный JSON или
    неизвестное значение `kind`, например `"task"`) → `400`
    (`"invalid request body"`);
  - `kind` не указан или `KIND_UNSPECIFIED` → `400` (`"invalid kind"`);
  - `scheduledDate` не в формате `YYYY-MM-DD` → `400` (`"invalid scheduled date"`);
  - `scheduledDate` раньше сегодняшней даты → `400` (`"bullet scheduled date is past"`);
  - `content` пустой → `400` (`"bullet content is required"`);
  - `content` длиннее 200 рун → `400` (`"bullet content is too long"`)

```json
// request — на сегодня
{
  "content": "Оплатить хостинг",
  "kind": "KIND_TASK",
  "scheduledDate": "2027-01-15"
}
```

```json
// request — в предстоящее (бэклог)
{
  "content": "Идея для проекта",
  "kind": "KIND_NOTE",
  "scheduledDate": null
}
```

```json
// response 201
{
  "data": {
    "id": "uuid",
    "userId": "uuid",
    "kind": "KIND_TASK",
    "signifier": "SIGNIFIER_OPEN",
    "content": "Оплатить хостинг",
    "scheduledDate": "2027-01-15",
    "scheduledAt": "2027-01-15T08:20:51.871177Z",
    "createdAt": "2027-01-15T08:20:51.871177Z",
    "updatedAt": "2027-01-15T08:20:51.871177Z",
    "deletedAt": null
  }
}
```

Для записи в бэклоге в ответе приходит `"scheduledDate": null`.

```json
// response 400
{
  "data": null,
  "error": {
    "code": 400,
    "message": "invalid request body"
  }
}
```

#### GET /api/bullets

**Сценарий**: пользователь просматривает свои задачи, события и заметки,
сгруппированные по дням — как разворот страниц в Bullet Journal.

- **Актор**: пользователь
- **Предусловие**: нет
- **Основной поток**: `journal` возвращает плоский список всех неудалённых
  bullet'ов пользователя (`deletedAt IS NULL`)
- **Альтернативный поток**: у пользователя ещё нет ни одного bullet →
  `journal` возвращает пустой список

Группировки по дням в ответе нет: её делает фронтенд
(`web/src/pages/journal/api/bulletsApi.ts`) — по `scheduledDate` (дни по
убыванию), внутри дня — по `scheduledAt` по возрастанию.

`gateway` маршалит ответ через `protojson` с `EmitUnpopulated: true`: у активных
записей приходит `"deletedAt": null`, у записей бэклога — `"scheduledDate": null`.
Если список пуст, ответ приходит как `{"data": []}`.

```json
// response 200
{
  "data": [
    {
      "id": "uuid",
      "userId": "uuid",
      "kind": "KIND_TASK",
      "signifier": "SIGNIFIER_OPEN",
      "content": "Оплатить хостинг",
      "scheduledDate": "2027-01-15",
      "scheduledAt": "2027-01-15T08:20:51.871177Z",
      "createdAt": "2027-01-15T08:20:51.871177Z",
      "updatedAt": "2027-01-15T08:20:51.871177Z",
      "deletedAt": null
    }
  ]
}
```

#### POST /api/bullets/{id}/complete

**Сценарий**: пользователь отмечает задачу выполненной и не удаляет её —
как галочка в бумажном Bullet Journal.

- **Актор**: пользователь
- **Предусловие**: bullet с данным `id` существует, имеет `kind = task`,
  `signifier = open`, а `scheduledDate` — сегодня или раньше
- **Основной поток**: bullet переходит в `signifier = completed`
- **Ошибка**:
  - `{id}` в пути не UUID → `400` (`"Bad Request"`, gateway);
  - bullet не найден → `404` (`"NotFound"`);
  - bullet в статусе `cancelled` → `400` (`"bullet is not open"`);
  - bullet не задача (`event`/`note`) → `400` (`"bullet is not a task"`);
  - задача запланирована на будущее или лежит в бэклоге →
    `400` (`"bullet is scheduled in the future"`).
    Если запись уже `completed`, это не ошибка (см. ниже)

Тело запроса отсутствует. Запись остаётся, меняются `signifier`
и `updatedAt`. Операция идемпотентна: повторный вызов для уже
`completed` задачи возвращает `200` с текущим bullet без изменений.

```json
// response 200
{
  "data": {
    "id": "uuid",
    "userId": "uuid",
    "kind": "KIND_TASK",
    "signifier": "SIGNIFIER_COMPLETED",
    "content": "Оплатить хостинг",
    "scheduledDate": "2027-01-15",
    "scheduledAt": "2027-01-15T08:20:51.871177Z",
    "createdAt": "2027-01-15T08:20:51.871177Z",
    "updatedAt": "2027-01-15T08:23:20.751189209Z",
    "deletedAt": null
  }
}
```

#### POST /api/bullets/{id}/migrate

**Сценарий**: пользователь переносит открытую запись на выбранную дату или в
предстоящее (бэклог future log): запись переезжает туда целиком, а в исходном
дне от неё ничего не остаётся.

- **Актор**: пользователь
- **Предусловие**: bullet существует, имеет `signifier = open`
  (подходит любой `kind`: `task`, `event`, `note`); перенести можно и
  созданную сегодня запись
- **Основной поток**: тот же bullet (тот же `id`, `content`,
  `signifier = open`) получает `scheduledDate` (дата или `null` — бэклог),
  `scheduledAt` и `updatedAt`, равные моменту переноса; `createdAt` не меняется
- **Ошибка**:
  - `{id}` в пути не UUID → `400` (`"Bad Request"`, gateway);
  - тело отсутствует или не разбирается как `MigrateBulletRequest` →
    `400` (`"invalid request body"`, gateway);
  - `scheduledDate` не в формате `YYYY-MM-DD` → `400` (`"invalid scheduled date"`);
  - `scheduledDate` раньше сегодняшней даты → `400` (`"bullet scheduled date is past"`);
  - bullet не найден → `404` (`"NotFound"`);
  - bullet не открыт → `400` (`"bullet is not open"`)

Тело запроса обязательно (JSON-объект). Для переноса на дату передаётся
`scheduledDate: "YYYY-MM-DD"`, для переноса в бэклог — `scheduledDate: null`
(отсутствие поля и пустая строка `""` также трактуются как `null`). Запись
остаётся той же: меняются `scheduledDate`, `scheduledAt` и `updatedAt`;
`createdAt` сохраняется. В ответе приходит перенесённый bullet.

```json
// request — на дату
{
  "scheduledDate": "2027-01-16"
}
```

```json
// request — в предстоящее (бэклог)
{
  "scheduledDate": null
}
```

```json
// response 200
{
  "data": {
    "id": "uuid",
    "userId": "uuid",
    "kind": "KIND_TASK",
    "signifier": "SIGNIFIER_OPEN",
    "content": "Оплатить хостинг",
    "scheduledDate": "2027-01-16",
    "scheduledAt": "2027-01-16T09:00:00Z",
    "createdAt": "2027-01-15T08:20:51.871177Z",
    "updatedAt": "2027-01-16T09:00:00Z",
    "deletedAt": null
  }
}
```

Для переноса в бэклог в ответе будет `"scheduledDate": null`.

#### POST /api/bullets/{id}/cancel

**Сценарий**: пользователь отменяет запись, которая больше не актуальна, и
не удаляет её — как зачёркнутая строка в бумажном Bullet Journal.

- **Актор**: пользователь
- **Предусловие**: bullet с данным `id` существует, имеет
  `signifier = open` (любой `kind`, не только `task`)
- **Основной поток**: bullet переходит в `signifier = cancelled`
- **Ошибка**:
  - `{id}` в пути не UUID → `400` (`"Bad Request"`, gateway);
  - bullet не найден → `404` (`"NotFound"`);
  - bullet в другом закрытом состоянии (например, `completed`) →
    `400` (`"bullet is not open"`).
    Если запись уже `cancelled`, это не ошибка (см. ниже)

Тело запроса отсутствует. Запись остаётся, меняются `signifier`
и `updatedAt`. Операция идемпотентна: повторный вызов для уже
`cancelled` записи возвращает `200` с текущим bullet без изменений.

```json
// response 200
{
  "data": {
    "id": "bac1e168-356d-41f5-ab1b-c5c1046a6158",
    "userId": "2f168d69-2bd3-4691-ad7f-72addb4270e0",
    "kind": "KIND_TASK",
    "signifier": "SIGNIFIER_CANCELLED",
    "content": "Оплатить хостинг",
    "scheduledDate": "2027-01-15",
    "scheduledAt": "2027-01-15T08:20:51.871177Z",
    "createdAt": "2027-01-15T08:20:51.871177Z",
    "updatedAt": "2027-01-15T08:23:20.751189209Z",
    "deletedAt": null
  }
}
```

#### DELETE /api/bullets/{id}

**Сценарий**: пользователь удаляет запись, которую не хочет видеть
в журнале.

- **Актор**: пользователь
- **Предусловие**: bullet с данным `id` существует и не удалён
- **Основной поток**: soft-delete — `gateway` выставляет `deletedAt` и
  `updatedAt` и возвращает удалённый bullet с `deletedAt`
- **Ошибка**:
  - `id` не UUID → `400` (`"invalid bullet id"`);
  - bullet не найден (в том числе уже удалён) → `404` (`"bullet not found"`);
  - внутренняя ошибка → `500` (`"Internal Server Error"`)

Тело запроса отсутствует. Запись остаётся в БД, но `Get`/`List` и все
операции её больше не видят (`WHERE deleted_at IS NULL`); повторное удаление
возвращает `404`. Восстановления через API пока нет: фронтенд вызывает
`RestoreBullet` (`POST /api/bullets/{id}/restore` в Undo-тосте), но на бэкенде
метод не реализован.

```json
// response 200
{
  "data": {
    "id": "bac1e168-356d-41f5-ab1b-c5c1046a6158",
    "userId": "2f168d69-2bd3-4691-ad7f-72addb4270e0",
    "kind": "KIND_TASK",
    "signifier": "SIGNIFIER_OPEN",
    "content": "Оплатить хостинг",
    "scheduledDate": "2027-01-15",
    "scheduledAt": "2027-01-15T08:20:51.871177Z",
    "createdAt": "2027-01-15T08:20:51.871177Z",
    "updatedAt": "2027-01-16T09:00:00Z",
    "deletedAt": "2027-01-16T09:00:00Z"
  }
}
```

### Collections

> Реализация отложена: сначала MVP на `Bullet`, `Collection`
> подключается позже.

#### POST /api/collections

**Сценарий**: пользователь заводит новую коллекцию — тематический
список, в который потом попадут bullets, как открыть новый раздел в
Bullet Journal.

- **Актор**: пользователь
- **Предусловие**: нет (создаётся новая коллекция)
- **Основной поток**: `topic` заполнен → эндпоинт создаёт коллекцию
- **Ошибка**: `topic` пустой или невалидный → `400`

```json
// request
{ "topic": "Идеи для проекта" }
```

```json
// response 201
{
  "data": {
    "id": "uuid",
    "topic": "Идеи для проекта",
    "created_at": "...",
    "updated_at": "..."
  }
}
```

#### GET /api/collections

**Сценарий**: пользователь просматривает список своих коллекций, чтобы
выбрать, в какую добавлять bullets.

- **Актор**: пользователь
- **Предусловие**: нет (список может быть пустым)
- **Основной поток**: эндпоинт возвращает список коллекций
- **Альтернативный поток**: коллекций нет → `200` с пустым списком
  (`"data": []`), не `null`

```json
// response 200
{
  "data": [
    /* Collection[] */
  ]
}
```

#### GET /api/collections/{id}

**Сценарий**: пользователь открывает конкретную коллекцию.

- **Актор**: пользователь
- **Предусловие**: коллекция с данным `id` существует
- **Основной поток**: эндпоинт возвращает коллекцию
- **Ошибка**: коллекция с данным `id` не найдена → `404`

```json
// response 200
{
  "data": {
    "id": "uuid",
    "topic": "Идеи для проекта",
    "created_at": "...",
    "updated_at": "..."
  }
}
```

```json
// response 404
{
  "data": null,
  "error": {
    "code": 404,
    "message": "collection not found"
  }
}
```

#### PUT /api/collections/{id}

**Сценарий**: пользователь переименовывает коллекцию.

- **Актор**: пользователь
- **Предусловие**: коллекция с данным `id` существует
- **Основной поток**: `topic` заполнен → эндпоинт обновляет коллекцию
- **Ошибка**: коллекция не найдена → `404`; `topic` пустой или невалидный
  → `400`

```json
// request — полная замена
{ "topic": "Идеи для проекта" }
```

```json
// response 200
{
  "data": {
    "id": "uuid",
    "topic": "Идеи для проекта",
    "created_at": "...",
    "updated_at": "..."
  }
}
```

```json
// response 404
{
  "data": null,
  "error": {
    "code": 404,
    "message": "collection not found"
  }
}
```

```json
// response 400
{
  "data": null,
  "error": {
    "code": 400,
    "message": "topic is required"
  }
}
```
