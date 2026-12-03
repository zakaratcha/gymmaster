# Задачи

Все проверки CLI и запуска серверов идут на временной БД: `export GYMMASTER_DB_PATH=$(mktemp -d)/gm.db`, а для базы с данными — на копии через `npm run db:backup -- <tmp>/copy.db`. Не на `data/gymmaster.db`.

## 1. Dev-учётки и прод-сервер

- [x] 1.1 Создать `src/server/db/devTrainers.ts` по design («Dev-учётки — отдельный шаг dev-сервера»).
  - `DEV_TRAINER_EMAILS`, `DEV_TRAINER_PASSWORD`.
  - `seedDevTrainers()`: каждая отсутствующая учётка создаётся вместе со справочником `buildExerciseSeedRows()` в одной транзакции. `first-admin@local` — `admin: 1`, `second-trainer@local` — `admin: 0`, пароль `changeme`, статус `active`.
  - `findExposedDevTrainerEmails()` по design («Предупреждение прод-сервера»): активные dev-учётки, у которых `verifyPassword(DEV_TRAINER_PASSWORD, …)` истинно, в порядке `DEV_TRAINER_EMAILS`.
  - Убрать `seedBootstrapAdmin()`, `seedSecondTrainer()` и их константы из `migrate.ts`. `migrate()` = SQL-миграции + `seedExercises()`.
  - `dev.ts`: после `await migrate()` вызвать `await seedDevTrainers()`.
  - Покрывает требования «Dev-учётки создаёт только dev-сервер» и «Предупреждение о dev-учётках в прод-базе» (отбор учёток).
  - Проверка — `src/server/db/devTrainers.test.ts` (Vitest, временная SQLite по образцу `passwordChange.test.ts`) покрывает обе функции целиком:
    - пустая БД → обе учётки с ролями, паролем `changeme` (`verifyPassword`) и стартовым справочником;
    - повторный вызов не меняет хеш пароля и `admin` существующих;
    - есть только одна учётка → создаётся вторая;
    - `findExposedDevTrainerEmails()`: пустая БД → пусто; обе активные с `changeme` → обе в порядке `DEV_TRAINER_EMAILS`; одна заблокирована → только другая; у одной сменён пароль → только другая; учётка не из `DEV_TRAINER_EMAILS` с паролем `changeme` не попадает.
  - `npm test` проходит.
- [x] 1.2 Предупреждение в `src/server/index.ts` по design («Предупреждение прод-сервера»): после `migrate()` и до `app.listen` — `console.warn` с email из `findExposedDevTrainerEmails()`, если список не пуст; текст — по design.
  - Покрывает требование «Предупреждение о dev-учётках в прод-базе».
  - Проверка — `npm run build`, затем `npm start` с `PORT` на свободном порту:
    - сценарий «Прод-сервер на базе с dev-учётками»: на копии dev-БД с dev-учётками, у которых пароль `changeme`, лог содержит предупреждение с обоими email, а `POST /api/login` как `first-admin@local`/`changeme` успешен;
    - сценарий «Прод-сервер на базе без dev-учёток»: на временной БД без них предупреждения нет;
    - сценарий «Сменённый пароль и блокировка снимают предупреждение»: на той же копии войти как `first-admin@local`, заблокировать `second-trainer@local` (`PATCH /api/admin/trainers/<id>/status` с `{"status":"blocked"}`) и сменить свой пароль (`PUT /api/current-user/password` с `currentPassword`/`newPassword`); после перезапуска `npm start` предупреждения нет, а `SELECT email, status FROM trainers` по копии показывает обе учётки.
- [x] 1.3 Проверить сценарии «Прод-сервер на новой БД», «Dev-сервер на новой БД», «Миграция без учёток»:
  - новая временная БД, `npm start` на свободном порту → вход `first-admin@local`/`changeme` через API отклоняется;
  - новая временная БД, `npm run dev` с `PORT` на свободном порту → вход успешен, `GET /api/admin/trainers` в этой сессии отвечает 200;
  - новая временная БД, `npm run db:migrate` → `SELECT count(*) FROM trainers` = 0.
  - Серверы остановить вместе с дочерними процессами.

## 2. Сервис учёток

- [x] 2.1 `createTrainerAccount(input, { platformAdmin })` по design («Создание администратора через общий сервис»):
  - обязательный параметр, `admin` пишется в той же транзакции;
  - `trainersAdminRoutes.ts` передаёт `{ platformAdmin: false }`;
  - экспортировать валидатор пароля из `trainerMapper.ts` для CLI, не меняя текстов ошибок.
  - Покрывает требование «Создание администратора командой» и сохраняет «Роль platform_admin не управляется из приложения» (`admin/trainer-account`).
  - Проверка — `src/server/trainers/trainersAdminService.test.ts` (Vitest, временная SQLite) покрывает `createTrainerAccount` целиком:
    - роль при `true` и `false`;
    - стартовый справочник;
    - 409 и неизменная учётка на занятый email;
    - при сбое сида (триггер `BEFORE INSERT ON exercises` с `RAISE(ABORT, …)`) нет ни учётки, ни упражнений.
- [x] 2.2 `setPlatformAdmin(email, platformAdmin)` в `trainersAdminService.ts` по design.
  - Покрывает требование «Выдача и снятие роли командой».
  - Проверка — тот же `trainersAdminService.test.ts` покрывает функцию целиком:
    - выдача и снятие → `changed: true` и новое `admin`;
    - повтор → `changed: false` без изменения `updatedAt`;
    - `not_found`;
    - email в другом регистре и с пробелами находит учётку;
    - пароль, статус и сессии учётки не меняются.

## 3. Команда `admin:*`

- [x] 3.1 Создать `src/server/trainers/adminCli.models.ts` и `adminCli.utils.ts` с `parseAdminCliArgs`, `readFirstLine`, `applyPasswordInput` по design («Консольная команда `admin:*`»). Типы `PasswordInputState` и `PasswordInputStep` и правила обработки ввода (Ctrl+C, Ctrl+D, Backspace по code point, отбрасывание ESC-последовательностей между чанками) — строго по «Контракт `applyPasswordInput`».
  - Техническая, основа требования «Пароль администратора вне командной строки».
  - Проверка — `adminCli.utils.test.ts` покрывает модуль целиком по случаям из «Стратегии проверки» design; `npm test` проходит.
- [x] 3.2 Создать `src/server/trainers/adminCli.ts` и npm-скрипты `admin:create`, `admin:grant`, `admin:revoke`; добавить `adminCli.ts` в исключение ESLint рядом с `backup.ts`.
  - Тексты сообщений, порядок проверок, `migrate()`, чтение пароля из TTY и stdin — по design.
  - Покрывает требования «Создание администратора командой», «Пароль администратора вне командной строки», «Ошибки создания администратора», «Выдача и снятие роли командой», «Ошибки выдачи и снятия роли».
  - Проверка — `npm run lint` проходит и задачи 3.3–3.5.
- [x] 3.3 Проверить сценарии «Первый администратор на новой прод-базе» и «Пароль со стандартного ввода»:
  - на новой временной БД с запущенным `npm start`: `printf 'secret-123\n' | npm run admin:create -- Owner@Example.com` → код 0, вывод без `secret-123`;
  - вход `owner@example.com`/`secret-123` через API успешен, `GET /api/admin/trainers` отвечает 200, `GET /api/exercises` возвращает стартовый набор.
- [x] 3.4 Проверить сценарии «Пароли в терминале не совпадают», «Короткий пароль», «Некорректный email», «Занятый email»:
  - несовпадение — через псевдотерминал: `(sleep 1; printf 'secret-123\r'; sleep 0.5; printf 'secret-124\r') | script -qec "npm run admin:create -- tty@example.com" /dev/null` → ненулевой код, учётки нет, введённые пароли не видны в выводе;
  - тот же способ с одинаковыми паролями → учётка создана;
  - короткий пароль, `not-an-email`, `Second-Trainer@local` на копии dev-БД → ненулевой код и тексты ошибок по спецификации, учёток не прибавилось, у `second-trainer@local` прежние `admin` и хеш пароля.
- [x] 3.5 Проверить сценарии «Выдача роли», «Снятие роли», «Роль уже выдана», «Учётки нет», «Некорректный email при снятии роли»:
  - на временной БД с запущенным `npm start` войти через API учёткой, созданной `admin:create`, и учёткой, созданной из админского API;
  - `admin:grant` и `admin:revoke` меняют ответ `GET /api/admin/trainers` той же сессии (200 ↔ 403);
  - повторный `grant` — код 0 и сообщение «уже выдана»;
  - `ghost@example.com` и `not-an-email` → ненулевой код и сообщения по спецификации, учёток не прибавилось.

## 4. Документация

- [x] 4.1 README по design («README»): пометка «только для dev» у строки про dev-аккаунты, раздел «Первый администратор» с `admin:create` (терминал и stdin), `admin:grant`, `admin:revoke`, `GYMMASTER_DB_PATH` и предупреждением об активных dev-учётках с паролем `changeme`: смена пароля или блокировка его снимают.
  - Техническая.
  - Проверка — команды и тексты в README совпадают с `package.json` и сообщениями `adminCli.ts`.

## 5. Итоговая проверка

- [x] 5.1 Запустить `npm run lint`, `npm test`, затем на `npm run dev` (порт 5173) — `npm run test:api` и `npm run test:e2e` целиком; после прогона остановить сервер вместе с дочерним `tsx watch`.
  - Проверка — всё проходит. API- и e2e-сценарии подтверждают, что dev-учётки создаются и что создание учётки из админки по-прежнему даёт роль тренера.
