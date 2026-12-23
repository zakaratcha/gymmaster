import { DatabaseService } from '../db/database.service.ts';
import { SplitTagsService } from './splitTags.service.ts';

/**
 * Временный мост для доменов на старых маршрутах (планы, тренировки): сводит тег к пулу клиента
 * сервисом тегов на том же соединении с БД. Код на Nest его не импортирует.
 * Сервис создаётся при вызове, а не при импорте: БД открывается после того, как задан путь к ней и выполнены миграции.
 */
export function ensureSplitTag(trainerId: string, clientId: string, tag: string, now: string): string {
  return new SplitTagsService(new DatabaseService()).ensure(trainerId, clientId, tag, now);
}
