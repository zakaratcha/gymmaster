# language: ru
Функциональность: HTTP-контракт: 403 без входа

  Структура сценария: Без входа <метод> <путь> — 403 forbidden
    Когда я отправляю запрос "<метод> <путь>" без входа
    То ответ имеет статус 403
    И тело ответа — JSON
    И тело ответа ровно '{"error":"forbidden"}'

    Примеры:
      | метод  | путь                                                   |
      | GET    | /api/current-user                                      |
      | PUT    | /api/current-user/password                             |
      | GET    | /api/clients                                           |
      | POST   | /api/clients                                           |
      | GET    | /api/clients/missing                                   |
      | PATCH  | /api/clients/missing                                   |
      | DELETE | /api/clients/missing                                   |
      | GET    | /api/exercises                                         |
      | POST   | /api/exercises                                         |
      | GET    | /api/exercises/custom-tags                             |
      | GET    | /api/exercises/custom-measures                         |
      | DELETE | /api/exercises/custom-measures/missing                 |
      | GET    | /api/exercises/missing                                 |
      | PATCH  | /api/exercises/missing                                 |
      | DELETE | /api/exercises/missing                                 |
      | GET    | /api/clients/missing/plans                             |
      | POST   | /api/clients/missing/plans                             |
      | GET    | /api/clients/missing/plans/missing                     |
      | PATCH  | /api/clients/missing/plans/missing                     |
      | DELETE | /api/clients/missing/plans/missing                     |
      | GET    | /api/clients/missing/exercise-history/missing          |
      | GET    | /api/clients/missing/split-tags                        |
      | POST   | /api/clients/missing/split-tags                        |
      | PATCH  | /api/clients/missing/split-tags?tag=missing            |
      | DELETE | /api/clients/missing/split-tags?tag=missing            |
      | GET    | /api/clients/missing/split-tags/usage?tag=missing      |
      | GET    | /api/workout-sessions/active                           |
      | POST   | /api/clients/missing/workout-sessions                  |
      | GET    | /api/clients/missing/workout-sessions                  |
      | GET    | /api/clients/missing/workout-sessions/active           |
      | GET    | /api/clients/missing/workout-sessions/latest-completed |
      | GET    | /api/clients/missing/workout-sessions/missing          |
      | GET    | /api/clients/missing/workout-sessions/missing/previous |
      | PATCH  | /api/clients/missing/workout-sessions/missing          |
      | POST   | /api/clients/missing/workout-sessions/missing/complete |
      | DELETE | /api/clients/missing/workout-sessions/missing          |
      | GET    | /api/admin/trainers                                    |
      | POST   | /api/admin/trainers                                    |
      | PATCH  | /api/admin/trainers/missing/status                     |
      | PUT    | /api/admin/trainers/missing/password                   |
