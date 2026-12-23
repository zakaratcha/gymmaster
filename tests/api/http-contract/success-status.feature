# language: ru
Функциональность: HTTP-контракт: статусы успешных ответов

  Предыстория:
    Допустим я авторизован в API как тренер

  Структура сценария: Успешный ответ <метод> <путь>
    Допустим для запроса "<метод> <путь>" с телом "<тело>" подготовлены данные как тренер
    Когда я отправляю подготовленный запрос как тренер
    То ответ имеет статус <статус>
    И тело ответа — <ответ>

    Примеры:
      | метод  | путь                                                         | тело                 | статус | ответ  |
      | POST   | /api/login                                                   | вход                 | 200    | JSON   |
      | POST   | /api/logout                                                  | —                    | 204    | пустое |
      | GET    | /api/current-user                                            | —                    | 200    | JSON   |
      | PUT    | /api/current-user/password                                   | смена пароля         | 204    | пустое |
      | GET    | /api/clients                                                 | —                    | 200    | JSON   |
      | POST   | /api/clients                                                 | клиент               | 201    | JSON   |
      | GET    | /api/clients/{клиент}                                        | —                    | 200    | JSON   |
      | PATCH  | /api/clients/{клиент}                                        | изменение клиента    | 200    | JSON   |
      | DELETE | /api/clients/{клиент}                                        | —                    | 204    | пустое |
      | GET    | /api/exercises                                               | —                    | 200    | JSON   |
      | POST   | /api/exercises                                               | упражнение           | 201    | JSON   |
      | GET    | /api/exercises/custom-tags                                   | —                    | 200    | JSON   |
      | GET    | /api/exercises/custom-measures                               | —                    | 200    | JSON   |
      | DELETE | /api/exercises/custom-measures/{мера}                        | —                    | 204    | пустое |
      | GET    | /api/exercises/{упражнение}                                  | —                    | 200    | JSON   |
      | PATCH  | /api/exercises/{упражнение}                                  | изменение упражнения | 200    | JSON   |
      | DELETE | /api/exercises/{упражнение}                                  | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/plans                                  | —                    | 200    | JSON   |
      | POST   | /api/clients/{клиент}/plans                                  | план                 | 201    | JSON   |
      | GET    | /api/clients/{клиент}/plans/{план}                           | —                    | 200    | JSON   |
      | PATCH  | /api/clients/{клиент}/plans/{план}                           | изменение плана      | 200    | JSON   |
      | DELETE | /api/clients/{клиент}/plans/{план}                           | —                    | 204    | пустое |
      | GET    | /api/clients/{клиент}/exercise-history/{упражнение}          | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/split-tags                             | —                    | 200    | JSON   |
      | POST   | /api/clients/{клиент}/split-tags                             | тег                  | 200    | JSON   |
      | PATCH  | /api/clients/{клиент}/split-tags?tag={тег}                   | новое имя тега       | 200    | JSON   |
      | DELETE | /api/clients/{клиент}/split-tags?tag={тег}                   | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/split-tags/usage?tag={тег}             | —                    | 200    | JSON   |
      | GET    | /api/workout-sessions/active                                 | —                    | 200    | JSON   |
      | POST   | /api/clients/{клиент}/workout-sessions                       | тренировка           | 201    | JSON   |
      | GET    | /api/clients/{клиент}/workout-sessions                       | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/workout-sessions/active                | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/workout-sessions/latest-completed      | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/workout-sessions/{тренировка}          | —                    | 200    | JSON   |
      | GET    | /api/clients/{клиент}/workout-sessions/{тренировка}/previous | —                    | 200    | JSON   |
      | PATCH  | /api/clients/{клиент}/workout-sessions/{тренировка}          | изменение тренировки | 200    | JSON   |
      | POST   | /api/clients/{клиент}/workout-sessions/{тренировка}/complete | завершение           | 200    | JSON   |
      | DELETE | /api/clients/{клиент}/workout-sessions/{тренировка}          | —                    | 204    | пустое |

  Сценарий: Вход с неверным паролем — 200 с ok: false
    Допустим для запроса "POST /api/login" с телом "вход с неверным паролем" подготовлены данные как тренер
    Когда я отправляю подготовленный запрос как тренер
    То ответ имеет статус 200
    И тело ответа — JSON
    И в JSON ответа поле ok равно false
