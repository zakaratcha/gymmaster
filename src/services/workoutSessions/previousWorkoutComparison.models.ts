export type PreviousWorkoutComparisonRow = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly previousText: string;
  readonly currentText: string;
  /** Нет у упражнения, подходы которого объёмом не сравнить: без веса или повторов хотя бы в одной тренировке. */
  readonly volume?: {
    readonly previousKg: number;
    readonly currentKg: number;
  };
};

export type PreviousWorkoutComparison = {
  readonly rows: readonly PreviousWorkoutComparisonRow[];
  readonly previousVolumeKg: number;
  readonly currentVolumeKg: number;
};
