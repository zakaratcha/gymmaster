import type { PlannedWorkout } from '../plans/plans.models.ts';
import type { SetValueInput } from '../setValues/setValues.models.ts';
import type { WorkoutSessionSetStatus } from './workoutSessions.models.ts';

export type CompletionSummaryUnit = {
  readonly massKg: number;
  readonly one: string;
  readonly few: string;
  readonly many: string;
  /** Родительный падеж единственного числа — для дробного N: «0,5 чугунного люка». */
  readonly genitive: string;
};

export type CompletionSummarySet = {
  readonly values: readonly SetValueInput[];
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
  /** Упражнения, которые уберёт завершение с удалением, в порядке тренировки; названия могут повторяться. */
  readonly unmarkedExerciseNames: readonly string[];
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

export type CompletionSummaryUnmarked = {
  /** Сколько подходов не отмечено. */
  readonly text: string;
  /** Чем отличаются варианты завершения. */
  readonly hint: string;
};

export type CompletionSummary = {
  readonly duration: string;
  readonly planCompletion: string;
  readonly volume: string;
  readonly phrase?: string;
  /** Сообщение о неотмеченных подходах и выборе; нет неотмеченных — поля и выбора нет. */
  readonly unmarked?: CompletionSummaryUnmarked;
};

export const COMPLETION_SUMMARY_UNITS: readonly CompletionSummaryUnit[] = [
  { massKg: 100_000, one: 'кит', few: 'кита', many: 'китов', genitive: 'кита' },
  { massKg: 90_000, one: 'паровоз', few: 'паровоза', many: 'паровозов', genitive: 'паровоза' },
  { massKg: 45_000, one: 'танк', few: 'танка', many: 'танков', genitive: 'танка' },
  { massKg: 40_000, one: 'самолёт', few: 'самолёта', many: 'самолётов', genitive: 'самолёта' },
  { massKg: 40_000, one: 'кашалот', few: 'кашалота', many: 'кашалотов', genitive: 'кашалота' },
  { massKg: 39_300, one: 'Царь-пушка', few: 'Царь-пушки', many: 'Царь-пушек', genitive: 'Царь-пушки' },
  { massKg: 25_000, one: 'вагон', few: 'вагона', many: 'вагонов', genitive: 'вагона' },
  { massKg: 20_000, one: 'трамвай', few: 'трамвая', many: 'трамваев', genitive: 'трамвая' },
  { massKg: 20_000, one: 'бронтозавр', few: 'бронтозавра', many: 'бронтозавров', genitive: 'бронтозавра' },
  { massKg: 17_000, one: 'бульдозер', few: 'бульдозера', many: 'бульдозеров', genitive: 'бульдозера' },
  { massKg: 15_000, one: 'самосвал', few: 'самосвала', many: 'самосвалов', genitive: 'самосвала' },
  { massKg: 12_000, one: 'автобус', few: 'автобуса', many: 'автобусов', genitive: 'автобуса' },
  { massKg: 10_000, one: 'троллейбус', few: 'троллейбуса', many: 'троллейбусов', genitive: 'троллейбуса' },
  { massKg: 9000, one: 'КАМАЗ', few: 'КАМАЗа', many: 'КАМАЗов', genitive: 'КАМАЗа' },
  { massKg: 9000, one: 'трицератопс', few: 'трицератопса', many: 'трицератопсов', genitive: 'трицератопса' },
  { massKg: 8000, one: 'тираннозавр', few: 'тираннозавра', many: 'тираннозавров', genitive: 'тираннозавра' },
  { massKg: 7000, one: 'вертолёт', few: 'вертолёта', many: 'вертолётов', genitive: 'вертолёта' },
  { massKg: 6000, one: 'мамонт', few: 'мамонта', many: 'мамонтов', genitive: 'мамонта' },
  { massKg: 5000, one: 'слон', few: 'слона', many: 'слонов', genitive: 'слона' },
  { massKg: 5000, one: 'яхта', few: 'яхты', many: 'яхт', genitive: 'яхты' },
  { massKg: 4000, one: 'трактор', few: 'трактора', many: 'тракторов', genitive: 'трактора' },
  { massKg: 2300, one: 'носорог', few: 'носорога', many: 'носорогов', genitive: 'носорога' },
  { massKg: 2000, one: '«Газель»', few: '«Газели»', many: '«Газелей»', genitive: '«Газели»' },
  { massKg: 1500, one: 'бегемот', few: 'бегемота', many: 'бегемотов', genitive: 'бегемота' },
  { massKg: 1400, one: 'автомобиль', few: 'автомобиля', many: 'автомобилей', genitive: 'автомобиля' },
  { massKg: 1100, one: 'жираф', few: 'жирафа', many: 'жирафов', genitive: 'жирафа' },
  { massKg: 900, one: 'бык', few: 'быка', many: 'быков', genitive: 'быка' },
  { massKg: 850, one: 'бизон', few: 'бизона', many: 'бизонов', genitive: 'бизона' },
  { massKg: 800, one: 'зубр', few: 'зубра', many: 'зубров', genitive: 'зубра' },
  { massKg: 700, one: 'буйвол', few: 'буйвола', many: 'буйволов', genitive: 'буйвола' },
  { massKg: 650, one: '«Запорожец»', few: '«Запорожца»', many: '«Запорожцев»', genitive: '«Запорожца»' },
  { massKg: 600, one: 'корова', few: 'коровы', many: 'коров', genitive: 'коровы' },
  { massKg: 550, one: 'верблюд', few: 'верблюда', many: 'верблюдов', genitive: 'верблюда' },
  { massKg: 500, one: 'лошадь', few: 'лошади', many: 'лошадей', genitive: 'лошади' },
  { massKg: 500, one: 'як', few: 'яка', many: 'яков', genitive: 'яка' },
  { massKg: 500, one: 'банкомат', few: 'банкомата', many: 'банкоматов', genitive: 'банкомата' },
  { massKg: 450, one: 'лось', few: 'лося', many: 'лосей', genitive: 'лося' },
  { massKg: 400, one: 'рояль', few: 'рояля', many: 'роялей', genitive: 'рояля' },
  {
    massKg: 400,
    one: 'бильярдный стол',
    few: 'бильярдных стола',
    many: 'бильярдных столов',
    genitive: 'бильярдного стола'
  },
  { massKg: 300, one: 'квадроцикл', few: 'квадроцикла', many: 'квадроциклов', genitive: 'квадроцикла' },
  { massKg: 250, one: 'пианино', few: 'пианино', many: 'пианино', genitive: 'пианино' },
  { massKg: 150, one: 'сумоист', few: 'сумоиста', many: 'сумоистов', genitive: 'сумоиста' },
  { massKg: 130, one: 'свинья', few: 'свиньи', many: 'свиней', genitive: 'свиньи' },
  { massKg: 120, one: 'чугунная ванна', few: 'чугунные ванны', many: 'чугунных ванн', genitive: 'чугунной ванны' },
  { massKg: 100, one: 'наковальня', few: 'наковальни', many: 'наковален', genitive: 'наковальни' },
  { massKg: 70, one: 'холодильник', few: 'холодильника', many: 'холодильников', genitive: 'холодильника' },
  { massKg: 60, one: 'диван', few: 'дивана', many: 'диванов', genitive: 'дивана' },
  { massKg: 60, one: 'чугунный люк', few: 'чугунных люка', many: 'чугунных люков', genitive: 'чугунного люка' },
  { massKg: 50, one: 'мешок цемента', few: 'мешка цемента', many: 'мешков цемента', genitive: 'мешка цемента' },
  { massKg: 50, one: 'мешок картошки', few: 'мешка картошки', many: 'мешков картошки', genitive: 'мешка картошки' }
];
