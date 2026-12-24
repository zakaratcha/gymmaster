import { type IWorldOptions, World } from '@cucumber/cucumber';

import type { ApiError } from '../../src/services/api/api.models';
import type { AuthResult } from '../../src/services/auth/auth.models';
import type { Client } from '../../src/services/clients/clients.models';
import type { ExerciseHistoryResponse } from '../../src/services/exerciseHistory/exerciseHistory.models';
import type { Measure } from '../../src/services/exercises/exerciseMeasures.models';
import type { DeleteExerciseResponse, Exercise } from '../../src/services/exercises/exercises.models';
import type { PlannedWorkout } from '../../src/services/plans/plans.models';
import type { SplitTagUsageResponse } from '../../src/services/splitTags/splitTags.models';
import type { AdminTrainer, Trainer } from '../../src/services/trainers/trainers.models';
import type {
  ActiveWorkoutSession,
  CompletedWorkoutSessionSummary,
  WorkoutSession
} from '../../src/services/workoutSessions/workoutSessions.models';
import type { RawHttpResponse } from './commands/httpContract/rawRequest';
import type { PreparedRequest } from './commands/httpContract/routeRequests';
import type { LegacySetsDatabase, LegacySetsResponses } from './commands/productionServer/legacySetsDatabase';
import type { AddressProbe, CommandResult, ProductionServer } from './commands/productionServer/productionServer';
import type { RawAuthResponse } from './commands/productionServer/rawAuth';
import type { SetColumnsDatabase } from './commands/productionServer/setColumnsDatabase';

export class ApiWorld extends World {
  adminTrainer?: AdminTrainer;
  adminTrainers?: readonly AdminTrainer[];
  /** Email учёток, созданных шагом подготовки, в порядке создания. */
  preparedTrainerEmails?: readonly string[];
  authResult?: AuthResult;
  /** Статус ответа последней успешной отмены тренировки. */
  cancelStatus?: number;
  /** Результаты входов сценария, получивших ответ 200, по порядку. */
  authResults?: readonly AuthResult[];
  /** Исходы одновременных входов: ответ 200 или отказ API. */
  loginOutcomes?: readonly (AuthResult | ApiError)[];
  /** Исходы одновременных смен пароля: `undefined` — смена прошла. */
  passwordChangeOutcomes?: readonly (ApiError | undefined)[];
  /** Исходная строка записи журнала, найденной последней проверкой. */
  authJournalLine?: string;
  lastError?: ApiError;
  /** Ответ последнего сырого HTTP-запроса. */
  httpResponse?: RawHttpResponse;
  /** Запрос из таблицы маршрутов с подставленными id и телом. */
  preparedRequest?: PreparedRequest;
  /** Сервер, на который созданная учётка вошла сырым запросом. */
  createdAccountBaseUrl?: string;
  /** Cookie сессии созданной учётки строкой `имя=значение`. */
  createdAccountCookie?: string;
  /** Клиент созданной учётки на её сервере. */
  createdAccountClientId?: string;
  /** Тренировка клиента созданной учётки на её сервере. */
  createdAccountSessionId?: string;
  /** Ответ на чтение этой тренировки. */
  createdAccountSessionResponse?: RawHttpResponse;
  /** База прод-сервера, созданная схемой до появления состояний подходов. */
  legacySetsDatabase?: LegacySetsDatabase;
  /** Ответы прод-сервера на чтение тренировок такой базы. */
  legacySetsResponses?: LegacySetsResponses;
  /** База прод-сервера со схемой до значений по мерам: повторы и вес — колонки подхода. */
  setColumnsDatabase?: SetColumnsDatabase;
  /** Прод-точка входа сценария; `After` завершает процесс и удаляет каталог. */
  productionServer?: ProductionServer;
  /** `Set-Cookie` cookie сессии из последнего входа сырым запросом — для выхода. */
  loginSetCookie?: string;
  /** Ответ на последний вход сырым запросом. */
  rawLoginResponse?: RawAuthResponse;
  /** Итог служебной команды, запущенной сценарием. */
  adminCommand?: CommandResult;
  /** `Set-Cookie` cookie сессии из последнего входа или выхода сырым запросом. */
  sessionSetCookie?: string;
  /** Обращения к порту прод-сервера по адресу сетевого интерфейса и по loopback. */
  addressProbes?: { external?: AddressProbe; loopback?: AddressProbe };
  passwordChangeError?: ApiError;
  /** Запрос текущего пользователя в сессии нового входа — отдельно от `trainer` и `lastError` запомненной сессии. */
  latestSessionCurrentUser?: { readonly trainer?: Trainer; readonly error?: ApiError };
  activeWorkoutSessions?: readonly ActiveWorkoutSession[];
  activeWorkoutSession?: WorkoutSession | null;
  archivedExercise?: Exercise;
  client?: Client;
  clients?: readonly Client[];
  completedWorkoutSessions?: readonly CompletedWorkoutSessionSummary[];
  /** Ответ API на последнее удаление упражнения. */
  deleteExerciseResponse?: DeleteExerciseResponse;
  /** Свои теги тренера из последнего ответа со списком. */
  customTags?: readonly string[];
  /** Свои меры тренера из последнего ответа со списком. */
  customMeasures?: readonly Measure[];
  exercise?: Exercise;
  exerciseHistory?: ExerciseHistoryResponse;
  /** Истории упражнений по названию, запрошенные одним шагом. */
  exerciseHistories?: ReadonlyMap<string, ExerciseHistoryResponse>;
  historyFixtures?: readonly {
    readonly sessionId: string;
    readonly exerciseName: string;
    readonly sets: readonly { readonly reps: number; readonly weightKg: number }[];
  }[];
  exercises?: readonly Exercise[];
  firstCompletedAt?: string;
  foreignExercise?: Exercise;
  latestCompletedSession?: WorkoutSession | null;
  plan?: PlannedWorkout;
  plans?: readonly PlannedWorkout[];
  previousWorkoutSession?: WorkoutSession | null;
  secondaryClient?: Client;
  secondaryPlan?: PlannedWorkout;
  secondaryWorkoutSession?: WorkoutSession;
  splitTags?: readonly string[];
  splitTagUsage?: SplitTagUsageResponse;
  trainer?: Trainer;
  trainerClient?: Client;
  trainerWorkoutSession?: WorkoutSession;
  workoutSession?: WorkoutSession;
  workoutSessions?: readonly WorkoutSession[];

  constructor(options: IWorldOptions) {
    super(options);
  }
}
