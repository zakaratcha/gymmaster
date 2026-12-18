import { type Equipment, equipmentOptions, type MuscleGroup, muscleGroups } from './exerciseTags.models.ts';

export function isMuscleGroup(value: string): value is MuscleGroup {
  return muscleGroups.some(group => group.id === value);
}

export function isEquipment(value: string): value is Equipment {
  return equipmentOptions.some(option => option.id === value);
}
