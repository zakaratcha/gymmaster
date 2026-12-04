import { PLAN_REST_SECONDS_MAX, PLAN_REST_SECONDS_MIN, type PlanRestInputResult } from './plans.models.ts';

const SECONDS_PER_MINUTE = 60;

/** Поле «Отдых»: пусто — без отдыха, «90» — секунды, «1:30» — минуты и секунды; итог от 1 с до 60:00. */
export function parsePlanRestInput(text: string): PlanRestInputResult {
  const value = text.trim();
  if (value.length === 0) {
    return { ok: true, value: null };
  }

  let seconds: number;
  if (/^\d+$/.test(value)) {
    seconds = Number(value);
  } else {
    const match = /^(\d+):([0-5]\d)$/.exec(value);
    if (match === null) {
      return { ok: false };
    }

    seconds = Number(match[1]) * SECONDS_PER_MINUTE + Number(match[2]);
  }

  if (seconds < PLAN_REST_SECONDS_MIN || seconds > PLAN_REST_SECONDS_MAX) {
    return { ok: false };
  }

  return { ok: true, value: seconds };
}

/** Отдых в строке плана: «отдых 90 с». */
export function formatPlanRestText(seconds: number): string {
  return `отдых ${seconds} с`;
}
