import { isComputedProp, isObservableProp } from 'mobx';
import { describe, expect, it } from 'vitest';

import {
  defaultMeasures,
  type Measure,
  type MeasureKind,
  type ReadyMeasureId,
  readyMeasures
} from '../services/exercises/exerciseMeasures.models.ts';
import type { Exercise } from '../services/exercises/exercises.models.ts';
import { ExerciseFormStore } from './exerciseForm.store.ts';

function ready(id: ReadyMeasureId): Measure {
  const measure = readyMeasures.find(item => item.id === id);
  if (measure === undefined) {
    throw new Error(`Нет готовой меры ${id}`);
  }
  return measure;
}

const amplitude: Measure = { id: 'custom-1', name: 'Амплитуда', unit: 'см', kind: 'decimal' };
const leftReps: Measure = { id: 'custom-2', name: 'Повторы левой', kind: 'integer' };

const squat: Exercise = {
  id: '1',
  name: 'Присед',
  notes: 'Пятки вместе',
  used: false,
  muscleGroups: ['quads'],
  equipment: ['free_weight'],
  customTags: ['дом', 'Резинка'],
  measures: [ready('time'), amplitude]
};

const emptyForm = {
  name: '',
  notes: '',
  muscleGroups: [],
  equipment: [],
  customTags: [],
  customTagOptions: [],
  customTagInput: '',
  measures: defaultMeasures,
  customMeasures: [],
  measureSettingsOpen: false,
  measureEntry: undefined,
  measureEntryError: undefined,
  measureEntryErrorCount: 0,
  measureDeletion: undefined
};

function fillForm(store: ExerciseFormStore): void {
  store.reset(squat);
  store.setCustomTagInput('Ёлка');
  enterMeasure(store, { name: 'Вес' });
  store.addCustomMeasure();
  store.offerCustomMeasures([leftReps]);
  store.askMeasureDeletion(leftReps);
}

/** Открывает поля «Своя мера» и вводит значения; остальные поля — как при открытии. */
function enterMeasure(
  store: ExerciseFormStore,
  { name, unit, kind }: { readonly name?: string; readonly unit?: string; readonly kind?: MeasureKind }
): void {
  store.toggleMeasureEntry();
  if (name !== undefined) {
    store.setMeasureEntryName(name);
  }
  if (unit !== undefined) {
    store.setMeasureEntryUnit(unit);
  }
  if (kind !== undefined) {
    store.setMeasureEntryKind(kind);
  }
}

/** Форма с четырьмя готовыми мерами. */
function createFullForm(): ExerciseFormStore {
  const store = new ExerciseFormStore();
  store.addMeasure(ready('time'));
  store.addMeasure(ready('distance'));
  return store;
}

describe('ExerciseFormStore', () => {
  it('новая форма пустая, поля наблюдаемые', () => {
    const store = new ExerciseFormStore();

    expect(store).toMatchObject(emptyForm);
    for (const field of Object.keys(emptyForm)) {
      expect(isObservableProp(store, field)).toBe(true);
    }
    for (const field of ['tags', 'offeredMeasures', 'deletingMeasure']) {
      expect(isComputedProp(store, field)).toBe(true);
    }
  });

  it('сеттеры меняют свои поля', () => {
    const store = new ExerciseFormStore();

    store.setName('Тяга сумо');
    store.setNotes('С паузой');
    store.setMuscleGroups(['glutes']);
    store.setEquipment(['machine']);
    store.setCustomTags(['дом']);
    store.setCustomTagInput('рез');

    expect(store).toMatchObject({
      name: 'Тяга сумо',
      notes: 'С паузой',
      muscleGroups: ['glutes'],
      equipment: ['machine'],
      customTags: ['дом'],
      customTagOptions: [],
      customTagInput: 'рез'
    });
  });

  it('методы работают без стора слева: их передают обработчиками', () => {
    const store = new ExerciseFormStore();
    const { setName, setCustomTagInput, addCustomTag, toggleMeasureEntry, setMeasureEntryName, addCustomMeasure } =
      store;

    setName('Жим');
    setCustomTagInput('дом');
    addCustomTag();
    toggleMeasureEntry();
    setMeasureEntryName('Подход');
    addCustomMeasure();

    expect(store.name).toBe('Жим');
    expect(store.customTags).toEqual(['дом']);
    expect(store.measures).toEqual([...defaultMeasures, { name: 'Подход', kind: 'integer' }]);
  });

  it('tags собирает все три списка', () => {
    const store = new ExerciseFormStore();
    store.setMuscleGroups(['glutes']);
    store.setEquipment(['none']);
    store.setCustomTags(['дом']);

    expect(store.tags).toEqual({ muscleGroups: ['glutes'], equipment: ['none'], customTags: ['дом'] });
  });

  describe('reset', () => {
    it('без упражнения очищает все поля', () => {
      const store = new ExerciseFormStore();
      fillForm(store);

      store.reset();

      expect(store).toMatchObject(emptyForm);
    });

    it('берёт поля упражнения, предлагает его свои теги и очищает строку ввода', () => {
      const store = new ExerciseFormStore();
      store.offerCustomTags(['Чужой']);
      store.setCustomTagInput('рез');

      store.reset(squat);

      expect(store).toMatchObject({
        name: 'Присед',
        notes: 'Пятки вместе',
        muscleGroups: ['quads'],
        equipment: ['free_weight'],
        customTags: ['дом', 'Резинка'],
        customTagOptions: ['дом', 'Резинка'],
        customTagInput: ''
      });
    });

    it('берёт меры упражнения и оставляет только его свои меры, настройка свёрнута', () => {
      const store = new ExerciseFormStore();
      store.toggleMeasureSettings();
      fillForm(store);

      store.reset(squat);

      expect(store).toMatchObject({
        measures: [ready('time'), amplitude],
        customMeasures: [amplitude],
        measureSettingsOpen: false,
        measureEntry: undefined,
        measureEntryError: undefined,
        measureEntryErrorCount: 0,
        measureDeletion: undefined
      });
    });

    it('у упражнения без заметок заметки пусты', () => {
      const store = new ExerciseFormStore();
      store.setNotes('прежние');

      store.reset({
        id: '2',
        name: 'Жим',
        used: false,
        muscleGroups: [],
        equipment: [],
        customTags: [],
        measures: defaultMeasures
      });

      expect(store.notes).toBe('');
    });
  });

  describe('offerCustomTags', () => {
    it('добавляет теги тренера к предложенным по алфавиту и не меняет выбранные', () => {
      const store = new ExerciseFormStore();
      store.reset(squat);

      store.offerCustomTags(['Ёлка', 'Бассейн']);

      expect(store.customTagOptions).toEqual(['Бассейн', 'дом', 'Ёлка', 'Резинка']);
      expect(store.customTags).toEqual(['дом', 'Резинка']);
    });

    it('написание тега тренера важнее введённого', () => {
      const store = new ExerciseFormStore();
      store.setCustomTagInput('ДОМ');
      store.addCustomTag();

      store.offerCustomTags(['дом']);

      expect(store.customTagOptions).toEqual(['дом']);
    });
  });

  describe('addCustomTag', () => {
    it('новый тег добавляется без крайних пробелов, отмечается и встаёт по алфавиту', () => {
      const store = new ExerciseFormStore();
      store.reset(squat);
      store.setCustomTagInput('  Ёлка ');

      store.addCustomTag();

      expect(store.customTagOptions).toEqual(['дом', 'Ёлка', 'Резинка']);
      expect(store.customTags).toEqual(['дом', 'Резинка', 'Ёлка']);
      expect(store.customTagInput).toBe('');
    });

    it('предложенный тег отмечается в прежнем написании', () => {
      const store = new ExerciseFormStore();
      store.offerCustomTags(['Дом']);
      store.setCustomTagInput(' дОМ ');

      store.addCustomTag();

      expect(store.customTagOptions).toEqual(['Дом']);
      expect(store.customTags).toEqual(['Дом']);
    });

    it('повтор выбранного тега в другом регистре ничего не добавляет', () => {
      const store = new ExerciseFormStore();
      store.reset(squat);
      store.setCustomTagInput('РЕЗИНКА');

      store.addCustomTag();

      expect(store.customTagOptions).toEqual(['дом', 'Резинка']);
      expect(store.customTags).toEqual(['дом', 'Резинка']);
      expect(store.customTagInput).toBe('');
    });

    it.each(['', ' '.repeat(3)])('пустой ввод %j теги не меняет и очищается', input => {
      const store = new ExerciseFormStore();
      store.reset(squat);
      store.setCustomTagInput(input);

      store.addCustomTag();

      expect(store.customTagOptions).toEqual(['дом', 'Резинка']);
      expect(store.customTags).toEqual(['дом', 'Резинка']);
      expect(store.customTagInput).toBe('');
    });

    it('снятый тег остаётся среди предложенных', () => {
      const store = new ExerciseFormStore();
      store.setCustomTagInput('Ёлка');
      store.addCustomTag();

      store.setCustomTags([]);

      expect(store.customTags).toEqual([]);
      expect(store.customTagOptions).toEqual(['Ёлка']);
    });
  });

  describe('выбор мер', () => {
    it('настройка раскрывается и сворачивается', () => {
      const store = new ExerciseFormStore();

      store.toggleMeasureSettings();
      expect(store.measureSettingsOpen).toBe(true);

      store.toggleMeasureSettings();
      expect(store.measureSettingsOpen).toBe(false);
    });

    it('предлагает невыбранные меры: готовые по каталогу, затем свои по алфавиту', () => {
      const store = new ExerciseFormStore();
      expect(store.offeredMeasures).toEqual([ready('time'), ready('distance'), ready('speed')]);

      store.offerCustomMeasures([leftReps, amplitude]);
      expect(store.offeredMeasures).toEqual([ready('time'), ready('distance'), ready('speed'), amplitude, leftReps]);

      store.addMeasure(amplitude);
      expect(store.offeredMeasures).toEqual([ready('time'), ready('distance'), ready('speed'), leftReps]);
    });

    it('добавленная мера встаёт в конец, поднимается выше и возвращается к предложенным', () => {
      const store = new ExerciseFormStore();

      store.addMeasure(ready('time'));
      expect(store.measures).toEqual([ready('weight'), ready('reps'), ready('time')]);

      store.moveMeasureUp(2);
      expect(store.measures).toEqual([ready('weight'), ready('time'), ready('reps')]);

      store.moveMeasureUp(0);
      expect(store.measures).toEqual([ready('weight'), ready('time'), ready('reps')]);

      store.removeMeasure(0);
      expect(store.measures).toEqual([ready('time'), ready('reps')]);
      expect(store.offeredMeasures).toContainEqual(ready('weight'));
    });

    it('последнюю меру убрать нельзя', () => {
      const store = new ExerciseFormStore();
      store.removeMeasure(0);

      store.removeMeasure(0);

      expect(store.measures).toEqual([ready('reps')]);
    });

    it('пятую меру добавить нельзя', () => {
      const store = createFullForm();

      store.addMeasure(ready('speed'));

      expect(store.measures).toEqual([ready('weight'), ready('reps'), ready('time'), ready('distance')]);
    });
  });

  describe('поля «Своя мера»', () => {
    it('открываются пустыми с видом «целое», повторное нажатие убирает их вместе с введённым', () => {
      const store = new ExerciseFormStore();

      store.toggleMeasureEntry();
      expect(store.measureEntry).toEqual({ name: '', unit: '', kind: 'integer' });

      store.setMeasureEntryName('Наклон');
      store.setMeasureEntryUnit('°');
      store.setMeasureEntryKind('decimal');
      expect(store.measureEntry).toEqual({ name: 'Наклон', unit: '°', kind: 'decimal' });

      store.toggleMeasureEntry();
      expect(store.measureEntry).toBeUndefined();

      store.toggleMeasureEntry();
      expect(store.measureEntry).toEqual({ name: '', unit: '', kind: 'integer' });
    });

    it('закрытые поля не меняются', () => {
      const store = new ExerciseFormStore();

      store.setMeasureEntryName('Наклон');

      expect(store.measureEntry).toBeUndefined();
    });

    it('правка полей убирает сообщение, закрытие — тоже', () => {
      const store = new ExerciseFormStore();
      for (const change of [
        () => store.setMeasureEntryName('Наклон'),
        () => store.setMeasureEntryUnit('°'),
        () => store.setMeasureEntryKind('decimal'),
        () => store.toggleMeasureEntry()
      ]) {
        store.reset();
        enterMeasure(store, { name: 'Вес' });
        store.addCustomMeasure();
        expect(store.measureEntryError).toBe('Мера «Вес» уже есть');

        change();
        expect(store.measureEntryError).toBeUndefined();
      }
    });
  });

  describe('addCustomMeasure', () => {
    it('ставит очищенную меру в конец выбранных и убирает поля', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, { name: ' Наклон   тела ', unit: ' ° ', kind: 'decimal' });

      expect(store.addCustomMeasure()).toBe(true);

      expect(store.measures).toEqual([...defaultMeasures, { name: 'Наклон тела', unit: '°', kind: 'decimal' }]);
      expect(store.measureEntry).toBeUndefined();
      expect(store.measureEntryErrorCount).toBe(0);
      expect(store.customMeasures).toEqual([]);
    });

    it('новая мера, убранная из выбранных, исчезает, и её название свободно', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, { name: 'Наклон' });
      store.addCustomMeasure();

      store.removeMeasure(2);

      expect(store.measures).toEqual(defaultMeasures);
      expect(store.offeredMeasures).toEqual([ready('time'), ready('distance'), ready('speed')]);
      enterMeasure(store, { name: 'Наклон' });
      expect(store.addCustomMeasure()).toBe(true);
    });

    it.each([
      [' вЕС ', 'Мера «Вес» уже есть'],
      ['скорость', 'Мера «Скорость» уже есть'],
      ['повторы  ЛЕВОЙ', 'Мера «Повторы левой» уже есть'],
      ['НАКЛОН', 'Мера «Наклон» уже есть'],
      [' ', 'Укажите название меры']
    ])('название «%s» отклоняет: «%s»', (name, error) => {
      const store = new ExerciseFormStore();
      store.offerCustomMeasures([leftReps]);
      enterMeasure(store, { name: 'Наклон' });
      store.addCustomMeasure();
      const measures = store.measures;
      enterMeasure(store, { name, unit: 'шт', kind: 'decimal' });

      expect(store.addCustomMeasure()).toBe(false);

      expect(store.measureEntryError).toBe(error);
      expect(store.measureEntryErrorCount).toBe(1);
      expect(store.measureSettingsOpen).toBe(true);
      expect(store.measureEntry).toEqual({ name, unit: 'шт', kind: 'decimal' });
      expect(store.measures).toBe(measures);
    });

    it('повторный отказ с той же причиной увеличивает счётчик', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, {});

      store.addCustomMeasure();
      store.addCustomMeasure();

      expect(store.measureEntryErrorCount).toBe(2);
    });

    it('при четырёх мерах причина — их число, даже если название неверно', () => {
      const store = createFullForm();
      enterMeasure(store, { name: 'Вес' });

      expect(store.addCustomMeasure()).toBe(false);

      expect(store.measureEntryError).toBe('Не больше 4 мер');
      expect(store.measures).toHaveLength(4);
    });
  });

  describe('commitMeasureEntry', () => {
    it('с закрытыми полями ничего не делает', () => {
      const store = new ExerciseFormStore();

      expect(store.commitMeasureEntry()).toBe(true);
      expect(store.measures).toEqual(defaultMeasures);
    });

    it.each<[string, { readonly name?: string; readonly unit?: string; readonly kind?: MeasureKind }]>([
      ['нетронутые', {}],
      ['из пробелов', { name: ' ', unit: ' ' }],
      ['с одним только видом', { kind: 'decimal' }],
      ['с единицей, скрытой видом «время»', { unit: 'сек', kind: 'time' }]
    ])('пустые поля (%s) пропускает', (_case, entry) => {
      const store = createFullForm();
      enterMeasure(store, entry);

      expect(store.commitMeasureEntry()).toBe(true);

      expect(store.measures).toHaveLength(4);
      expect(store.measureEntryError).toBeUndefined();
    });

    it('добавляет введённую меру', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, { name: 'Удержание', unit: 'сек', kind: 'time' });

      expect(store.commitMeasureEntry()).toBe(true);

      expect(store.measures).toEqual([...defaultMeasures, { name: 'Удержание', kind: 'time' }]);
      expect(store.measureEntry).toBeUndefined();
    });

    it('единица без названия — отказ, свёрнутая настройка раскрывается', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, { unit: 'см' });

      expect(store.commitMeasureEntry()).toBe(false);

      expect(store.measureEntryError).toBe('Укажите название меры');
      expect(store.measureSettingsOpen).toBe(true);
    });

    it('занятое название и пятая мера — отказ', () => {
      const taken = new ExerciseFormStore();
      enterMeasure(taken, { name: 'Повторы' });
      expect(taken.commitMeasureEntry()).toBe(false);
      expect(taken.measureEntryError).toBe('Мера «Повторы» уже есть');

      const full = createFullForm();
      enterMeasure(full, { name: 'Наклон' });
      expect(full.commitMeasureEntry()).toBe(false);
      expect(full.measureEntryError).toBe('Не больше 4 мер');
    });
  });

  describe('offerCustomMeasures', () => {
    it('заменяет известные меры списком сервера, выбранные меры не меняет', () => {
      const store = new ExerciseFormStore();
      store.reset(squat);

      store.offerCustomMeasures([leftReps]);

      expect(store.customMeasures).toEqual([leftReps]);
      expect(store.measures).toEqual([ready('time'), amplitude]);
    });

    it('совпавшая новая мера становится заведённой и не предлагается второй раз', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, { name: 'амплитуда', unit: 'см', kind: 'decimal' });
      store.addCustomMeasure();

      store.offerCustomMeasures([amplitude]);

      expect(store.measures).toEqual([...defaultMeasures, amplitude]);
      expect(store.offeredMeasures).not.toContainEqual(amplitude);
    });

    it('новая мера другого вида остаётся новой, а заведённая предлагается', () => {
      const store = new ExerciseFormStore();
      enterMeasure(store, { name: 'Амплитуда', unit: 'см' });
      store.addCustomMeasure();

      store.offerCustomMeasures([amplitude]);

      expect(store.measures).toEqual([...defaultMeasures, { name: 'Амплитуда', unit: 'см', kind: 'integer' }]);
      expect(store.offeredMeasures).toContainEqual(amplitude);
    });
  });

  describe('удаление своей меры', () => {
    it('подтверждение открывается и отменяется, мера остаётся', () => {
      const store = new ExerciseFormStore();
      store.offerCustomMeasures([amplitude]);

      store.askMeasureDeletion(amplitude);
      expect(store.measureDeletion).toEqual({ measure: amplitude, submitting: false });
      expect(store.deletingMeasure).toBe(false);

      store.cancelMeasureDeletion();
      expect(store.measureDeletion).toBeUndefined();
      expect(store.offeredMeasures).toContainEqual(amplitude);
    });

    it('запрос отмечен, отказ показывает причину и оставляет меру', () => {
      const store = new ExerciseFormStore();
      store.offerCustomMeasures([amplitude]);

      store.startMeasureDeletion(amplitude);
      expect(store.measureDeletion).toEqual({ measure: amplitude, submitting: true });
      expect(store.deletingMeasure).toBe(true);

      store.failMeasureDeletion(amplitude, 'Не удалось удалить меру');
      expect(store.measureDeletion).toEqual({
        measure: amplitude,
        submitting: false,
        error: 'Не удалось удалить меру'
      });
      expect(store.deletingMeasure).toBe(false);
      expect(store.offeredMeasures).toContainEqual(amplitude);
    });

    it('удалённая мера пропадает, её название свободно', () => {
      const store = new ExerciseFormStore();
      store.offerCustomMeasures([amplitude, leftReps]);
      store.startMeasureDeletion(amplitude);

      store.removeCustomMeasure(amplitude.id);

      expect(store.measureDeletion).toBeUndefined();
      expect(store.customMeasures).toEqual([leftReps]);
      enterMeasure(store, { name: 'Амплитуда', kind: 'integer' });
      expect(store.addCustomMeasure()).toBe(true);
    });
  });
});
