# Задачи

## 1. Действие «Открыть» на карточке клиента

- [x] 1.1 Создать элемент `ClientHub-OpenPlan` (`Button asChild color='primary'` с `Link` на `/clients/:clientId/plans/:planId`, текст «Открыть», в `ClientHub-OpenPlan.scss` — `margin-left: auto` и `flex-shrink: 0`) и рендерить его в `ClientHub-PlanRow` у ближайшего плана в `ClientHub-Plan` последним — после текста и `ClientHub-PlanCount`, без правок `ClientHub-PlanRow.scss` (требования «Открытие ближайшего плана с карточки клиента», «Нет действия «Открыть» без загруженного ближайшего плана»); проверка — `npm run lint` и e2e из 2.2

## 2. Приёмочные тесты

- [x] 2.1 Добавить harness-методы и шаги из «Стратегии проверки» design: создание плана клиента на заданную дату, «Открыть» ближайшего плана с ожиданием экрана плана, адрес экрана плана, значения даты и тега в редакторе плана, состояния блока «Ближайший план» (загрузка, ошибка, «Нет предстоящих планов») и отсутствие «Открыть» после видимого состояния; проверка — `npm run test:e2e -- tests/e2e/clients/nearest-plan.feature` без undefined/ambiguous шагов
- [x] 2.2 Написать `tests/e2e/clients/nearest-plan.feature` по всем сценариям `workout/nearest-plan` (требования «Открытие ближайшего плана с карточки клиента», «Нет действия «Открыть» без загруженного ближайшего плана») без изменения `first-admin@local` и `second-trainer@local`; проверка — файл проходит целиком

## 3. Итоговые проверки

- [x] 3.1 Запустить `npm run lint`, `npm test`, `npm run test:api` и `npm run test:e2e` целиком при запущенном `npm run dev` и убедиться, что всё зелёное
