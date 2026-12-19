import type { Measure } from '../exercises/exerciseMeasures.models.ts';

/** Значение меры в подходе: у вида `time` — целые секунды, пустое — `null`. */
export type SetValue = {
  readonly measure: Measure;
  readonly value: number | null;
};

/** Значение меры в запросе. */
export type SetValueInput = {
  readonly measureId: string;
  readonly value: number | null;
};

/** Подход с повторами и весом — для объёма и текстов подходов. */
export type WeightRepsSet = {
  readonly reps: number;
  readonly weightKg: number;
};

/** Значения подхода в форме: текст поля по `id` меры, пустое — `''`, время — как введено, с сервера — «м:сс». */
export type DraftValues = Readonly<Record<string, string>>;
