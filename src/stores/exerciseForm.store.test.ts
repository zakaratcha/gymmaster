import { isComputedProp, isObservableProp } from 'mobx';
import { describe, expect, it } from 'vitest';

import type { Exercise } from '../services/exercises/exercises.models.ts';
import { ExerciseFormStore } from './exerciseForm.store.ts';

const squat: Exercise = {
  id: '1',
  name: 'Присед',
  notes: 'Пятки вместе',
  used: false,
  muscleGroups: ['quads'],
  equipment: ['free_weight'],
  customTags: ['дом', 'Резинка']
};

const emptyForm = {
  name: '',
  notes: '',
  muscleGroups: [],
  equipment: [],
  customTags: [],
  customTagOptions: [],
  customTagInput: ''
};

function fillForm(store: ExerciseFormStore): void {
  store.reset(squat);
  store.setCustomTagInput('Ёлка');
}

describe('ExerciseFormStore', () => {
  it('новая форма пустая, поля наблюдаемые', () => {
    const store = new ExerciseFormStore();

    expect(store).toMatchObject(emptyForm);
    for (const field of Object.keys(emptyForm)) {
      expect(isObservableProp(store, field)).toBe(true);
    }
    expect(isComputedProp(store, 'tags')).toBe(true);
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
    const { setName, setCustomTagInput, addCustomTag } = store;

    setName('Жим');
    setCustomTagInput('дом');
    addCustomTag();

    expect(store.name).toBe('Жим');
    expect(store.customTags).toEqual(['дом']);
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

    it('у упражнения без заметок заметки пусты', () => {
      const store = new ExerciseFormStore();
      store.setNotes('прежние');

      store.reset({ id: '2', name: 'Жим', used: false, muscleGroups: [], equipment: [], customTags: [] });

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
});
