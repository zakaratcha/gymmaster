import type { ExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import { DatabaseService } from '../db/database.service.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { MeasureUsageService } from '../measures/measureUsage.service.ts';
import { ExerciseSeedService } from './exerciseSeed.service.ts';
import { ExerciseTagsService } from './exerciseTags.service.ts';

/**
 * Временный мост для кода вне Nest: стартовый набор при создании учётки (админка, команда создания учётки,
 * dev-учётки) и замена тегов в миграции — сервисами упражнений на том же соединении с БД, внутри транзакции
 * вызывающего. Код на Nest его не импортирует.
 * Сервис создаётся при вызове, а не при импорте: БД открывается после того, как задан путь к ней и выполнены миграции.
 */
function createExerciseSeedService(): ExerciseSeedService {
  const database = new DatabaseService();
  return new ExerciseSeedService(
    database,
    new ExerciseTagsService(database),
    new MeasuresService(database, new MeasureUsageService(database))
  );
}

export function insertExerciseSeed(trainerId: string, now: string): void {
  createExerciseSeedService().add(trainerId, now);
}

export function replaceExerciseTags(
  trainerId: string,
  exerciseId: string,
  tags: Partial<ExerciseTags>,
  now: string
): void {
  new ExerciseTagsService(new DatabaseService()).replaceForExercise(trainerId, exerciseId, tags, now);
}
