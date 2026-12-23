# api/error-responses Specification

## Purpose

Функциональность задаёт служебные ответы API на испорченные запросы, неизвестные пути и непойманные ошибки: всегда JSON с кодом ошибки, без HTML, без стека и без внутренних подробностей сервера.

## Requirements

### Requirement: Битый JSON в теле запроса

- **SHALL** маршрут под `/api` отвечает на запрос с телом, которое не разбирается как JSON, так же, как на запрос с телом `null`: те же проверки входа, роли и лимита действий, затем та же проверка тела и тот же ответ. Ответ входа на такое тело задаёт `auth/login-protection`, «Вход с некорректным телом».
- **MUST NOT** такой запрос меняет данные, если маршрут отклоняет тело `null`.
- **SHALL** маршрут, который тело не читает, отвечает на такой запрос так же, как на запрос без тела.

#### Scenario: Битый JSON без входа

- **WHEN** без входа отправляется `POST /api/clients` с `Content-Type: application/json` и телом `{bad`
- **THEN** API отвечает 403 с телом `{"error":"forbidden"}`

#### Scenario: Битый JSON с входом

- **GIVEN** тренер авторизован в API
- **WHEN** он отправляет `POST /api/clients` с `Content-Type: application/json` и телом `{bad`
- **THEN** API отвечает 400 с телом `{"error":"Некорректное тело запроса"}` и `Content-Type: application/json; charset=utf-8`

#### Scenario: Битый JSON в админке от тренера без роли

- **GIVEN** тренер без роли администратора авторизован в API
- **WHEN** он отправляет `POST /api/admin/trainers` с `Content-Type: application/json` и телом `{bad`
- **THEN** API отвечает 403 с телом `{"error":"forbidden"}`

#### Scenario: Битый JSON на маршруте без тела

- **GIVEN** тренер авторизован в API
- **WHEN** он отправляет `POST /api/logout` с `Content-Type: application/json` и телом `{bad`
- **THEN** API отвечает 204 с пустым телом, как на выход без тела

#### Scenario: Битый JSON при завершении тренировки

- **GIVEN** тренер авторизован в API, и у его клиента идёт тренировка
- **WHEN** он отправляет `POST /api/clients/<клиент>/workout-sessions/<тренировка>/complete` с `Content-Type: application/json` и телом `{bad`
- **AND** запрашивает эту тренировку
- **THEN** завершение отклонено ответом 400 с телом `{"error":"Некорректное тело запроса"}`
- **AND** тренировка не завершена

### Requirement: Неверное кодирование пути

- **SHALL** запрос под `/api` с путём, в котором процентное кодирование не разбирается, отклоняется ответом 400 `{"error":"bad_request"}`, если его не отклонила раньше проверка входа маршрута.

#### Scenario: Путь с `%ZZ`

- **GIVEN** тренер авторизован в API
- **WHEN** он отправляет `GET /api/clients/%ZZ`
- **THEN** API отвечает 400 с телом `{"error":"bad_request"}` и `Content-Type: application/json; charset=utf-8`

### Requirement: Слишком большое тело запроса

- **SHALL** запрос под `/api` с JSON-телом больше 100 КБ отклоняется ответом 413 `{"error":"payload_too_large"}`.
- **MUST NOT** такой запрос меняет данные.

#### Scenario: Тело больше лимита

- **GIVEN** тренер авторизован в API
- **WHEN** он отправляет `POST /api/clients` с `Content-Type: application/json` и JSON-телом размером 200 КБ
- **THEN** API отвечает 413 с телом `{"error":"payload_too_large"}` и `Content-Type: application/json; charset=utf-8`

### Requirement: Неподдерживаемая кодировка тела

- **SHALL** запрос под `/api` с JSON-телом в неподдерживаемой кодировке содержимого (`Content-Encoding`) отклоняется ответом 415 `{"error":"unsupported_media_type"}`.

#### Scenario: Неизвестная Content-Encoding

- **GIVEN** тренер авторизован в API
- **WHEN** он отправляет `POST /api/clients` с `Content-Type: application/json`, `Content-Encoding: unknown-encoding` и телом `{"name":"Клиент"}`
- **THEN** API отвечает 415 с телом `{"error":"unsupported_media_type"}` и `Content-Type: application/json; charset=utf-8`

### Requirement: Непойманная ошибка сервера

- **SHALL** непойманная ошибка при обработке запроса под `/api` даёт ответ 500 ровно с телом `{"message":"internal_error"}`.
- **SHALL** ошибка со стеком пишется в лог сервера.
- **MUST NOT** ответ содержит поле `error`, текст или стек ошибки.

#### Scenario: Ошибка базы данных при чтении списка клиентов

- **GIVEN** прод-сервер запущен на своей временной БД, и тренер вошёл в него
- **AND** в этой БД таблица клиентов переименована
- **WHEN** тренер запрашивает `GET /api/clients`
- **THEN** API отвечает 500 ровно с телом `{"message":"internal_error"}` и `Content-Type: application/json; charset=utf-8`
- **AND** тело ответа не содержит `no such table`
- **AND** в логе прод-сервера есть `no such table` и строки стека ошибки

### Requirement: Неизвестный путь или метод под `/api`

- **SHALL** запрос под `/api` на путь или метод, которого нет в API, отклоняется ответом 404 `{"error":"not_found"}`, если его не отклонила раньше проверка входа маршрута.
- **MUST NOT** такой запрос получает страницу приложения.

#### Scenario: Неизвестный путь без входа

- **WHEN** без входа отправляется `GET /api/unknown`
- **THEN** API отвечает 404 с телом `{"error":"not_found"}` и `Content-Type: application/json; charset=utf-8`

#### Scenario: Неизвестный метод известного пути

- **GIVEN** тренер авторизован в API
- **WHEN** он отправляет `PUT /api/clients` с телом `{}`
- **THEN** API отвечает 404 с телом `{"error":"not_found"}`
