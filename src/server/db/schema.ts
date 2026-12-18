import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text, unique, uniqueIndex } from 'drizzle-orm/sqlite-core';

import type { MeasureKind } from '../../services/exercises/exerciseMeasures.models.ts';
import type { TrainerStatus } from '../../services/trainers/trainers.models.ts';
import type {
  WorkoutSessionSetStatus,
  WorkoutSessionStatus
} from '../../services/workoutSessions/workoutSessions.models.ts';

export const trainers = sqliteTable('trainers', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  password: text('password').notNull(),
  status: text('status').$type<TrainerStatus>().notNull(),
  admin: integer('admin').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull()
  },
  table => [index('idx_sessions_trainer_id').on(table.trainerId)]
);

export const clients = sqliteTable(
  'clients',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    notes: text('notes'),
    bodyWeightKg: real('body_weight_kg'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [index('idx_clients_trainer_id').on(table.trainerId)]
);

export const exercises = sqliteTable(
  'exercises',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    notes: text('notes'),
    archivedAt: text('archived_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [
    index('idx_exercises_trainer_id').on(table.trainerId),
    index('idx_exercises_trainer_archived').on(table.trainerId, table.archivedAt)
  ]
);

/** Вид тега упражнения: группа мышц, оборудование или свой тег тренера. */
export type ExerciseTagKind = 'custom' | 'equipment' | 'muscle_group';

export const exerciseTags = sqliteTable(
  'exercise_tags',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<ExerciseTagKind>().notNull(),
    /** Код группы или оборудования, у своего тега — написание. */
    tag: text('tag').notNull(),
    tagKey: text('tag_key').notNull(),
    createdAt: text('created_at').notNull()
  },
  table => [
    index('idx_exercise_tags_trainer_kind_key').on(table.trainerId, table.kind, table.tagKey),
    unique().on(table.exerciseId, table.kind, table.tagKey),
    check('chk_exercise_tags_kind', sql`${table.kind} in ('muscle_group', 'equipment', 'custom')`),
    check('chk_exercise_tags_tag', sql`length(trim(${table.tag})) > 0`)
  ]
);

/** Свои меры тренера. Готовых мер здесь нет: они в каталоге `readyMeasures`. */
export const customMeasures = sqliteTable(
  'custom_measures',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    unit: text('unit'),
    kind: text('kind').$type<MeasureKind>().notNull(),
    createdAt: text('created_at').notNull()
  },
  table => [
    unique().on(table.trainerId, table.nameKey),
    check('chk_custom_measures_name', sql`length(trim(${table.name})) > 0`),
    check('chk_custom_measures_kind', sql`${table.kind} in ('integer', 'decimal', 'time')`)
  ]
);

/** Меры упражнения по порядку: в строке либо код готовой меры, либо своя мера тренера. */
export const exerciseMeasures = sqliteTable(
  'exercise_measures',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    readyMeasure: text('ready_measure'),
    customMeasureId: text('custom_measure_id').references(() => customMeasures.id),
    createdAt: text('created_at').notNull()
  },
  table => [
    index('idx_exercise_measures_trainer_exercise').on(table.trainerId, table.exerciseId),
    unique().on(table.exerciseId, table.position),
    unique().on(table.exerciseId, table.readyMeasure),
    unique().on(table.exerciseId, table.customMeasureId),
    check('chk_exercise_measures_position', sql`${table.position} >= 0`),
    check('chk_exercise_measures_measure', sql`(${table.readyMeasure} is null) <> (${table.customMeasureId} is null)`)
  ]
);

export const plannedWorkouts = sqliteTable(
  'planned_workouts',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),
    plannedDate: text('planned_date').notNull(),
    splitTag: text('split_tag').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [index('idx_planned_workouts_trainer_client_date').on(table.trainerId, table.clientId, table.plannedDate)]
);

export const plannedExercises = sqliteTable(
  'planned_exercises',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    plannedWorkoutId: text('planned_workout_id')
      .notNull()
      .references(() => plannedWorkouts.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    position: integer('position').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [
    index('idx_planned_exercises_workout_position').on(table.trainerId, table.plannedWorkoutId, table.position),
    unique('uq_planned_exercises_workout_position').on(table.plannedWorkoutId, table.position)
  ]
);

export const plannedSets = sqliteTable(
  'planned_sets',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    plannedExerciseId: text('planned_exercise_id')
      .notNull()
      .references(() => plannedExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [
    index('idx_planned_sets_exercise_position').on(table.trainerId, table.plannedExerciseId, table.position),
    unique('uq_planned_sets_exercise_position').on(table.plannedExerciseId, table.position)
  ]
);

/** Значения подхода плана: по строке на каждую меру упражнения, пустое — `null`, время — в секундах. */
export const plannedSetValues = sqliteTable(
  'planned_set_values',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    plannedSetId: text('planned_set_id')
      .notNull()
      .references(() => plannedSets.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    readyMeasure: text('ready_measure'),
    customMeasureId: text('custom_measure_id').references(() => customMeasures.id),
    value: real('value')
  },
  table => [
    index('idx_planned_set_values_custom_measure').on(table.customMeasureId),
    unique().on(table.plannedSetId, table.position),
    unique().on(table.plannedSetId, table.readyMeasure),
    unique().on(table.plannedSetId, table.customMeasureId),
    check('chk_planned_set_values_position', sql`${table.position} >= 0`),
    check('chk_planned_set_values_measure', sql`(${table.readyMeasure} is null) <> (${table.customMeasureId} is null)`),
    check('chk_planned_set_values_value', sql`${table.value} is null or ${table.value} >= 0`)
  ]
);

export const workoutSessions = sqliteTable(
  'workout_sessions',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),
    plannedWorkoutId: text('planned_workout_id').references(() => plannedWorkouts.id, { onDelete: 'set null' }),
    splitTag: text('split_tag').notNull(),
    status: text('status').$type<WorkoutSessionStatus>().notNull(),
    startedAt: text('started_at').notNull(),
    completedAt: text('completed_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [
    index('idx_workout_sessions_trainer_client').on(table.trainerId, table.clientId),
    index('idx_workout_sessions_trainer_client_status').on(table.trainerId, table.clientId, table.status),
    uniqueIndex('uq_workout_sessions_trainer_client_active')
      .on(table.trainerId, table.clientId)
      .where(sql`${table.status} = 'in_progress'`),
    check('chk_workout_sessions_status', sql`${table.status} in ('in_progress', 'completed')`),
    check(
      'chk_workout_sessions_completed_at',
      sql`(${table.status} = 'in_progress' and ${table.completedAt} is null) or (${table.status} = 'completed' and ${table.completedAt} is not null)`
    ),
    check('chk_workout_sessions_split_tag', sql`length(trim(${table.splitTag})) > 0`)
  ]
);

export const sessionExercises = sqliteTable(
  'session_exercises',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    workoutSessionId: text('workout_session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    position: integer('position').notNull(),
    removedBefore: integer('removed_before').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [
    index('idx_session_exercises_workout_position').on(table.trainerId, table.workoutSessionId, table.position),
    unique('uq_session_exercises_workout_position').on(table.workoutSessionId, table.position),
    check('chk_session_exercises_position', sql`${table.position} >= 0`),
    check('chk_session_exercises_removed_before', sql`${table.removedBefore} >= 0`)
  ]
);

export const sessionSets = sqliteTable(
  'session_sets',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    sessionExerciseId: text('session_exercise_id')
      .notNull()
      .references(() => sessionExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    status: text('status').$type<WorkoutSessionSetStatus>().notNull().default('done'),
    /** 1 — подход перенесён из плана: у него есть цель, даже если все её значения пусты. */
    planned: integer('planned').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  table => [
    index('idx_session_sets_exercise_position').on(table.trainerId, table.sessionExerciseId, table.position),
    unique('uq_session_sets_exercise_position').on(table.sessionExerciseId, table.position),
    check('chk_session_sets_position', sql`${table.position} >= 0`),
    check('chk_session_sets_status', sql`${table.status} in ('pending', 'done', 'skipped')`),
    check('chk_session_sets_planned', sql`${table.planned} in (0, 1)`)
  ]
);

/**
 * Значения подхода тренировки и его цели. У идущей тренировки меры те же, что у упражнения, у завершённой остаются
 * теми, с которыми её завершили.
 */
export const sessionSetValues = sqliteTable(
  'session_set_values',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    sessionSetId: text('session_set_id')
      .notNull()
      .references(() => sessionSets.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    readyMeasure: text('ready_measure'),
    customMeasureId: text('custom_measure_id').references(() => customMeasures.id),
    value: real('value'),
    targetValue: real('target_value')
  },
  table => [
    index('idx_session_set_values_custom_measure').on(table.customMeasureId),
    unique().on(table.sessionSetId, table.position),
    unique().on(table.sessionSetId, table.readyMeasure),
    unique().on(table.sessionSetId, table.customMeasureId),
    check('chk_session_set_values_position', sql`${table.position} >= 0`),
    check('chk_session_set_values_measure', sql`(${table.readyMeasure} is null) <> (${table.customMeasureId} is null)`),
    check('chk_session_set_values_value', sql`${table.value} is null or ${table.value} >= 0`),
    check('chk_session_set_values_target_value', sql`${table.targetValue} is null or ${table.targetValue} >= 0`)
  ]
);

export const clientSplitTags = sqliteTable(
  'client_split_tags',
  {
    id: text('id').primaryKey(),
    trainerId: text('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => clients.id, { onDelete: 'cascade' }),
    tag: text('tag').notNull(),
    tagKey: text('tag_key').notNull(),
    createdAt: text('created_at').notNull()
  },
  table => [
    index('idx_client_split_tags_trainer_client').on(table.trainerId, table.clientId),
    unique().on(table.clientId, table.tagKey),
    check('chk_client_split_tags_tag', sql`length(trim(${table.tag})) > 0`)
  ]
);

export type TrainerRow = typeof trainers.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type ClientRow = typeof clients.$inferSelect;
export type ExerciseRow = typeof exercises.$inferSelect;
export type ExerciseTagRow = typeof exerciseTags.$inferSelect;
export type CustomMeasureRow = typeof customMeasures.$inferSelect;
export type PlannedWorkoutRow = typeof plannedWorkouts.$inferSelect;
export type PlannedExerciseRow = typeof plannedExercises.$inferSelect;
export type PlannedSetRow = typeof plannedSets.$inferSelect;
export type WorkoutSessionRow = typeof workoutSessions.$inferSelect;
export type SessionExerciseRow = typeof sessionExercises.$inferSelect;
export type SessionSetRow = typeof sessionSets.$inferSelect;
export type ClientSplitTagRow = typeof clientSplitTags.$inferSelect;
