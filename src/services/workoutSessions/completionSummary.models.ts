import type { PlannedWorkout } from '../plans/plans.models.ts';
import type { WorkoutSessionSetStatus } from './workoutSessions.models.ts';

export type CompletionSummaryUnit = {
  readonly massKg: number;
  readonly one: string;
  readonly few: string;
  readonly many: string;
};

export type CompletionSummarySet = {
  readonly reps: number;
  readonly weightKg: number;
  readonly status: WorkoutSessionSetStatus;
};

export type CompletionSummaryExercise = {
  readonly exerciseId: string;
  readonly sets: readonly CompletionSummarySet[];
};

export type CompletionSummaryInput = {
  readonly startedAt: string;
  readonly now: number;
  readonly plan: PlannedWorkout | null;
  readonly exercises: readonly CompletionSummaryExercise[];
  readonly units: readonly CompletionSummaryUnit[];
  readonly random: number;
};

export type CompletionSummaryCountedExercise = {
  readonly exerciseId: string;
  readonly sets: readonly unknown[];
};

export type CompletionSummaryUnitCount = {
  readonly unit: CompletionSummaryUnit;
  readonly count: number;
};

export type CompletionSummary = {
  readonly duration: string;
  readonly planCompletion: string;
  readonly volume: string;
  readonly phrase?: string;
  /** Сообщение о неотмеченных подходах; нет неотмеченных — поля нет. */
  readonly unmarked?: string;
};

export const COMPLETION_SUMMARY_UNITS: readonly CompletionSummaryUnit[] = [
  { massKg: 100_000, one: 'кит', few: 'кита', many: 'китов' },
  { massKg: 45_000, one: 'танк', few: 'танка', many: 'танков' },
  { massKg: 40_000, one: 'самолёт', few: 'самолёта', many: 'самолётов' },
  { massKg: 25_000, one: 'вагон', few: 'вагона', many: 'вагонов' },
  { massKg: 20_000, one: 'трамвай', few: 'трамвая', many: 'трамваев' },
  { massKg: 15_000, one: 'самосвал', few: 'самосвала', many: 'самосвалов' },
  { massKg: 12_000, one: 'автобус', few: 'автобуса', many: 'автобусов' },
  { massKg: 8000, one: 'тираннозавр', few: 'тираннозавра', many: 'тираннозавров' },
  { massKg: 6000, one: 'мамонт', few: 'мамонта', many: 'мамонтов' },
  { massKg: 5000, one: 'слон', few: 'слона', many: 'слонов' },
  { massKg: 4000, one: 'трактор', few: 'трактора', many: 'тракторов' },
  { massKg: 2300, one: 'носорог', few: 'носорога', many: 'носорогов' },
  { massKg: 2200, one: 'контейнер', few: 'контейнера', many: 'контейнеров' },
  { massKg: 1500, one: 'бегемот', few: 'бегемота', many: 'бегемотов' },
  { massKg: 1400, one: 'автомобиль', few: 'автомобиля', many: 'автомобилей' },
  { massKg: 1200, one: 'морж', few: 'моржа', many: 'моржей' },
  { massKg: 1100, one: 'жираф', few: 'жирафа', many: 'жирафов' },
  { massKg: 1000, one: 'акула', few: 'акулы', many: 'акул' },
  { massKg: 900, one: 'бык', few: 'быка', many: 'быков' },
  { massKg: 850, one: 'бизон', few: 'бизона', many: 'бизонов' },
  { massKg: 800, one: 'зубр', few: 'зубра', many: 'зубров' },
  { massKg: 600, one: 'корова', few: 'коровы', many: 'коров' },
  { massKg: 550, one: 'верблюд', few: 'верблюда', many: 'верблюдов' },
  { massKg: 500, one: 'лошадь', few: 'лошади', many: 'лошадей' },
  { massKg: 480, one: 'крокодил', few: 'крокодила', many: 'крокодилов' },
  { massKg: 450, one: 'лось', few: 'лося', many: 'лосей' },
  { massKg: 400, one: 'рояль', few: 'рояля', many: 'роялей' },
  { massKg: 380, one: 'медведь', few: 'медведя', many: 'медведей' },
  { massKg: 300, one: 'сейф', few: 'сейфа', many: 'сейфов' },
  { massKg: 220, one: 'тигр', few: 'тигра', many: 'тигров' },
  { massKg: 200, one: 'мотоцикл', few: 'мотоцикла', many: 'мотоциклов' },
  { massKg: 190, one: 'лев', few: 'льва', many: 'львов' },
  { massKg: 180, one: 'олень', few: 'оленя', many: 'оленей' },
  { massKg: 160, one: 'горилла', few: 'гориллы', many: 'горилл' },
  { massKg: 150, one: 'дельфин', few: 'дельфина', many: 'дельфинов' },
  { massKg: 140, one: 'кабан', few: 'кабана', many: 'кабанов' },
  { massKg: 130, one: 'свинья', few: 'свиньи', many: 'свиней' },
  { massKg: 120, one: 'страус', few: 'страуса', many: 'страусов' },
  { massKg: 110, one: 'тюлень', few: 'тюленя', many: 'тюленей' },
  { massKg: 100, one: 'панда', few: 'панды', many: 'панд' },
  { massKg: 80, one: 'шкаф', few: 'шкафа', many: 'шкафов' },
  { massKg: 75, one: 'баран', few: 'барана', many: 'баранов' },
  { massKg: 70, one: 'холодильник', few: 'холодильника', many: 'холодильников' },
  { massKg: 60, one: 'диван', few: 'дивана', many: 'диванов' },
  { massKg: 50, one: 'мешок цемента', few: 'мешка цемента', many: 'мешков цемента' },
  { massKg: 30, one: 'пингвин', few: 'пингвина', many: 'пингвинов' },
  { massKg: 25, one: 'собака', few: 'собаки', many: 'собак' },
  { massKg: 20, one: 'чемодан', few: 'чемодана', many: 'чемоданов' },
  { massKg: 16, one: 'гиря', few: 'гири', many: 'гирь' },
  { massKg: 15, one: 'телевизор', few: 'телевизора', many: 'телевизоров' },
  { massKg: 12, one: 'велосипед', few: 'велосипеда', many: 'велосипедов' },
  { massKg: 11, one: 'микроволновка', few: 'микроволновки', many: 'микроволновок' },
  { massKg: 8, one: 'арбуз', few: 'арбуза', many: 'арбузов' },
  { massKg: 6, one: 'пылесос', few: 'пылесоса', many: 'пылесосов' },
  { massKg: 5, one: 'тыква', few: 'тыквы', many: 'тыкв' },
  { massKg: 4.5, one: 'кот', few: 'кота', many: 'котов' },
  { massKg: 3.5, one: 'кирпич', few: 'кирпича', many: 'кирпичей' },
  { massKg: 2, one: 'ноутбук', few: 'ноутбука', many: 'ноутбуков' },
  { massKg: 1.5, one: 'ананас', few: 'ананаса', many: 'ананасов' },
  { massKg: 0.4, one: 'батон', few: 'батона', many: 'батонов' },
  { massKg: 0.2, one: 'яблоко', few: 'яблока', many: 'яблок' },
  { massKg: 0.06, one: 'яйцо', few: 'яйца', many: 'яиц' }
];
