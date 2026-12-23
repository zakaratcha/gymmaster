import type { PlanResponse } from '../../services/plans/plans.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { DatabaseService } from '../db/database.service.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { MeasureUsageService } from '../measures/measureUsage.service.ts';
import { SetValuesService } from '../setValues/setValues.service.ts';
import { SplitTagsService } from '../splitTags/splitTags.service.ts';
import { PlansService } from './plans.service.ts';

/**
 * Временный мост для доменов на старых маршрутах (тренировки): план сервисом планов на том же соединении с БД,
 * в том числе внутри транзакции старта тренировки. Код на Nest его не импортирует.
 * Сервис создаётся при вызове, а не при импорте: БД открывается после того, как задан путь к ней и выполнены миграции.
 */
function createPlansService(): PlansService {
  const database = new DatabaseService();
  const measuresService = new MeasuresService(database, new MeasureUsageService(database));
  return new PlansService(
    database,
    new SplitTagsService(database),
    measuresService,
    new SetValuesService(database, measuresService)
  );
}

export function getPlanById(auth: AuthContext, clientId: string, planId: string): PlanResponse | undefined {
  return createPlansService().findOptional(auth, clientId, planId);
}
