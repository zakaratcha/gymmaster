import { action, computed, makeObservable, observable } from 'mobx';

import type { RequestConfig } from '../services/api/api.models';
import type { Measure } from '../services/exercises/exerciseMeasures.models';
import {
  type AutosaveBody,
  type ConfirmedSets,
  type DraftExercise,
  type DraftsChangeMode,
  type DraftSetField,
  type SaveError,
  type SaveStatus,
  WORKOUT_FACT_TYPING_DELAY_MS,
  type WorkoutFactBody
} from '../services/workoutSessions/workoutFact.models';
import {
  alignConfirmedMeasures,
  alignDraftMeasures,
  applySavedIds,
  buildAutosavePayload,
  classifySaveError,
  describeSaveStatus,
  isBlankNewSet,
  normalizeDrafts,
  retryDelay,
  stripBlankNewSets,
  toConfirmedSets,
  toDraftExercises,
  toSessionPayload
} from '../services/workoutSessions/workoutFact.utils';
import type { UpdateWorkoutSessionRequest, WorkoutSession } from '../services/workoutSessions/workoutSessions.models';
import {
  clearWorkoutFactBackup,
  readWorkoutFactBackup,
  saveWorkoutFactBackup,
  updateWorkoutSession
} from '../services/workoutSessions/workoutSessions.service';

export type SaveWorkoutFact = (
  clientId: string,
  sessionId: string,
  payload: UpdateWorkoutSessionRequest,
  config?: RequestConfig
) => Promise<WorkoutSession>;

export type WorkoutFactStoreOptions = {
  readonly clientId: string;
  readonly sessionId: string;
  /** Тренировка с сервера: последнее подтверждённое состояние. */
  readonly session: WorkoutSession;
  /** Несохранённые изменения из копии; без них — факт с сервера. */
  readonly drafts?: DraftExercise[];
  readonly save?: SaveWorkoutFact;
  /** Сервер ответил, что тренировка отменена: стор больше не сохраняет. */
  onCancelled?(): void;
};

type Timer = ReturnType<typeof setTimeout>;

// Отказы 400 и 409: сервер не примет то же тело и при повторе.
function isRejection(error: SaveError): boolean {
  return error.reason === 'rejected' || error.reason === 'completed';
}

/**
 * Факт тренировки в процессе и его автосохранение: по одному запросу в полёте,
 * задержка для ввода, повторы при сбое и копия несохранённого в `sessionStorage`.
 */
export class WorkoutFactStore {
  readonly clientId: string;
  readonly sessionId: string;

  @observable.ref drafts: DraftExercise[];
  @observable sending = false;
  @observable.ref error?: SaveError;

  // Последнее подтверждённое сервером состояние тренировки.
  @observable.ref private confirmedSession: WorkoutSession;

  private readonly save: SaveWorkoutFact;
  private readonly onCancelled?: () => void;
  // Запрещает новые отправки до resume(): идёт завершение или отмена тренировки.
  private stopped = false;
  // Стор больше не работает: ответы идущих запросов игнорируются.
  private finished = false;
  // Изменения во время запроса: после ответа уходит одно сохранение с актуальным телом.
  private queued = false;
  private attempt = 0;
  // Тело, отклонённое сервером ошибкой 400 или 409: без изменений тренера повторно не отправляется.
  private rejectedJson?: string;
  private typingTimer?: Timer;
  private retryTimer?: Timer;
  private request?: Promise<void>;

  constructor({
    clientId,
    sessionId,
    session,
    drafts,
    save = updateWorkoutSession,
    onCancelled
  }: WorkoutFactStoreOptions) {
    this.clientId = clientId;
    this.sessionId = sessionId;
    this.drafts = drafts ?? toDraftExercises(session);
    this.confirmedSession = session;
    this.save = save;
    this.onCancelled = onCancelled;
    makeObservable(this);
    this.syncBackup();
  }

  /** Подтверждённые сервером подходы. */
  @computed
  get confirmed(): ConfirmedSets {
    return toConfirmedSets(this.confirmedSession);
  }

  @computed
  private get confirmedJson(): string {
    return JSON.stringify(toSessionPayload(this.confirmedSession));
  }

  @computed
  get autosave(): AutosaveBody {
    return buildAutosavePayload(this.drafts, this.confirmed);
  }

  /** Есть изменения, ещё не подтверждённые и не отклонённые сервером. */
  @computed
  get pending(): boolean {
    return this.sending || JSON.stringify(this.autosave.payload) !== this.confirmedJson;
  }

  /** Всё, что есть во вкладке, подтверждено сервером: стор можно пересоздать из свежей тренировки. */
  @computed
  get settled(): boolean {
    return (
      !this.pending &&
      this.error === undefined &&
      this.autosave.firstInvalid === undefined &&
      !this.drafts.some(draft => draft.sets.some(set => isBlankNewSet(set)))
    );
  }

  @computed
  get status(): SaveStatus {
    return describeSaveStatus({ error: this.error, firstInvalid: this.autosave.firstInvalid, pending: this.pending });
  }

  get invalidKeys(): Readonly<Record<string, readonly DraftSetField[]>> {
    return this.autosave.invalidKeys;
  }

  @action
  setDrafts(next: DraftExercise[], mode: DraftsChangeMode): void {
    this.drafts = next;
    this.syncBackup();
    if (mode === 'typing') {
      this.clearTypingTimer();
      this.typingTimer = setTimeout(() => {
        this.typingTimer = undefined;
        void this.send();
      }, WORKOUT_FACT_TYPING_DELAY_MS);
      return;
    }

    this.flush();
  }

  /**
   * Приводит черновик и подтверждённую тренировку к мерам свежей тренировки. Если изменился черновик, отказ 400
   * снимается: приведённое тело может совпасть с подтверждённым, и отправлять станет нечего. Верное время принимает вид
   * «м:сс» после этого сравнения: смена одной его записи отказ не снимает.
   */
  @action
  alignMeasures(session: WorkoutSession, catalogMeasures: ReadonlyMap<string, readonly Measure[]>): void {
    const previous = this.drafts;
    this.confirmedSession = alignConfirmedMeasures(this.confirmedSession, session);
    this.drafts = alignDraftMeasures(this.drafts, session, catalogMeasures);
    if (this.drafts !== previous && this.error?.reason === 'rejected' && this.error.reloadable) {
      this.error = undefined;
      this.rejectedJson = undefined;
    }
    this.drafts = normalizeDrafts(this.drafts);
    this.syncBackup();
  }

  /** Отправляет неподтверждённое сразу, не дожидаясь паузы в наборе. */
  flush(): void {
    this.clearTypingTimer();
    void this.send();
  }

  /** «Повторить»: сохранение сразу, счётчик автоповторов сбрасывается. */
  retry(): void {
    this.attempt = 0;
    this.clearRetryTimer();
    this.flush();
  }

  /** Скрытие или закрытие страницы: отправка с `keepalive`, только если запроса в полёте нет. */
  sendOnHide(): void {
    if (this.sending || this.stopped || this.finished) {
      return;
    }

    this.clearTypingTimer();
    void this.send({ keepalive: true });
  }

  /** Останавливает автосохранение и повторы; промис завершается вместе с идущим запросом. */
  async stop(): Promise<void> {
    this.stopped = true;
    this.clearTypingTimer();
    this.clearRetryTimer();
    await this.request;
  }

  resume(): void {
    if (this.finished) {
      return;
    }

    this.stopped = false;
    this.flush();
  }

  /** Сохраняет переданное тело после идущего запроса; ошибку возвращает вызывающему. */
  async saveNow(body: WorkoutFactBody): Promise<void> {
    await this.request;
    this.clearTypingTimer();
    this.clearRetryTimer();
    if (this.finished) {
      return;
    }

    this.setSending(true);
    try {
      const session = await this.save(this.clientId, this.sessionId, body.payload);
      if (!this.finished) {
        this.applySaved(session, body.newSetKeys);
      }
    } finally {
      this.setSending(false);
    }
  }

  /** Стор больше не сохраняет, ответ идущего запроса игнорируется; копия остаётся. */
  shutdown(): void {
    this.finished = true;
    this.clearTypingTimer();
    this.clearRetryTimer();
  }

  /** Как `shutdown`, но копия несохранённого удаляется. */
  dispose(): void {
    this.shutdown();
    clearWorkoutFactBackup(this.sessionId);
  }

  private send(config?: RequestConfig): Promise<void> {
    if (this.finished || this.stopped || this.error?.reason === 'auth') {
      return Promise.resolve();
    }
    if (this.sending) {
      this.queued = true;
      return Promise.resolve();
    }

    const body = this.autosave;
    const json = JSON.stringify(body.payload);
    if (json === this.confirmedJson) {
      this.clearNetworkError();
      return Promise.resolve();
    }
    if (this.isRejected(json)) {
      return Promise.resolve();
    }

    this.queued = false;
    this.clearRetryTimer();
    const request = this.runSave(body, config);
    this.request = request;
    return request;
  }

  private async runSave(body: WorkoutFactBody, config: RequestConfig | undefined): Promise<void> {
    this.setSending(true);
    try {
      const session = await this.save(this.clientId, this.sessionId, body.payload, config);
      if (!this.finished) {
        this.applySaved(session, body.newSetKeys);
      }
    } catch (error) {
      if (!this.finished && !this.stopped) {
        this.applyFailure(classifySaveError(error), body);
      }
    } finally {
      this.setSending(false);
      this.request = undefined;
    }

    if (this.queued) {
      this.queued = false;
      await this.send();
    }
  }

  @action
  private setSending(value: boolean): void {
    this.sending = value;
    if (!value) {
      this.syncBackup();
    }
  }

  @action
  private applySaved(session: WorkoutSession, newSetKeys: WorkoutFactBody['newSetKeys']): void {
    this.confirmedSession = session;
    this.drafts = alignDraftMeasures(applySavedIds(this.drafts, newSetKeys, session), session);
    this.error = undefined;
    this.rejectedJson = undefined;
    this.attempt = 0;
    this.clearRetryTimer();
  }

  @action
  private applyFailure(error: SaveError, body: WorkoutFactBody): void {
    this.error = error;
    if (isRejection(error)) {
      this.rejectedJson = JSON.stringify(body.payload);
    }

    if (error.reason === 'network') {
      this.queued = false;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = undefined;
        void this.send();
      }, retryDelay(this.attempt));
      this.attempt += 1;
      return;
    }

    if (error.reason === 'auth') {
      this.queued = false;
      return;
    }

    if (error.reason === 'cancelled') {
      this.queued = false;
      this.dispose();
      this.onCancelled?.();
    }
  }

  @action
  private clearNetworkError(): void {
    if (this.error?.reason === 'network') {
      this.error = undefined;
      this.attempt = 0;
    }
  }

  private isRejected(json: string): boolean {
    return this.error !== undefined && isRejection(this.error) && json === this.rejectedJson;
  }

  private syncBackup(): void {
    if (this.finished) {
      return;
    }

    if (this.pending || this.autosave.firstInvalid !== undefined) {
      saveWorkoutFactBackup(this.sessionId, { drafts: stripBlankNewSets(this.drafts) });
      return;
    }

    clearWorkoutFactBackup(this.sessionId);
  }

  private clearTypingTimer(): void {
    if (this.typingTimer !== undefined) {
      clearTimeout(this.typingTimer);
      this.typingTimer = undefined;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
  }
}

type PageHideWindow = Pick<Window, 'addEventListener'>;
type PageHideDocument = Pick<Document, 'addEventListener' | 'visibilityState'>;

/** Сторы факта по тренировкам: живут, пока открыта страница, и не зависят от монтирования вкладки. */
export class WorkoutFactStores {
  private readonly stores = new Map<string, WorkoutFactStore>();
  private readonly save: SaveWorkoutFact;

  constructor(save: SaveWorkoutFact = updateWorkoutSession) {
    this.save = save;
  }

  get(sessionId: string): WorkoutFactStore | undefined {
    return this.stores.get(sessionId);
  }

  /** Черновик, в котором всё подтверждено; снимается до запроса тренировки для `open`. */
  getSettledDrafts(sessionId: string): DraftExercise[] | undefined {
    const store = this.stores.get(sessionId);
    return store?.settled === true ? store.drafts : undefined;
  }

  /**
   * Стор для тренировки, только что прочитанной с сервера. Завершённую не подменяют ни стор, ни копия. Если до запроса
   * всё было подтверждено и с тех пор ничего не менялось, стор создаётся заново из ответа. Иначе ответ мог быть прочитан
   * до последнего сохранения: несохранённое и подтверждённое только приводятся к нынешним мерам упражнений, а верно
   * введённое время — к виду «м:сс».
   */
  open(
    session: WorkoutSession,
    catalogMeasures: ReadonlyMap<string, readonly Measure[]>,
    settledDrafts?: DraftExercise[]
  ): WorkoutFactStore | undefined {
    const { id, clientId } = session;
    if (session.status !== 'in_progress') {
      this.dispose(id);
      return undefined;
    }

    const existing = this.stores.get(id);
    if (existing === undefined) {
      const backup = readWorkoutFactBackup(id);
      const drafts =
        backup === null ? undefined : normalizeDrafts(alignDraftMeasures([...backup.drafts], session, catalogMeasures));
      const store = this.create(clientId, id, session, drafts);
      store.flush();
      return store;
    }

    if (existing.settled && existing.drafts === settledDrafts) {
      return this.create(clientId, id, session);
    }

    existing.alignMeasures(session, catalogMeasures);
    existing.flush();
    return existing;
  }

  create(clientId: string, sessionId: string, session: WorkoutSession, drafts?: DraftExercise[]): WorkoutFactStore {
    this.stores.get(sessionId)?.shutdown();
    const store: WorkoutFactStore = new WorkoutFactStore({
      clientId,
      sessionId,
      session,
      drafts,
      save: this.save,
      onCancelled: () => {
        if (this.stores.get(sessionId) === store) {
          this.stores.delete(sessionId);
        }
      }
    });
    this.stores.set(sessionId, store);
    return store;
  }

  /** Стор тренировки останавливается и удаляется вместе с копией несохранённого. */
  dispose(sessionId: string): void {
    this.stores.get(sessionId)?.shutdown();
    this.stores.delete(sessionId);
    clearWorkoutFactBackup(sessionId);
  }

  /** Все сторы останавливаются; копии остаются, чтобы восстановить несохранённое после входа. */
  disposeAll(): void {
    for (const store of this.stores.values()) {
      store.shutdown();
    }
    this.stores.clear();
  }

  sendPendingOnHide(): void {
    for (const store of this.stores.values()) {
      store.sendOnHide();
    }
  }

  listenPageHide(windowTarget: PageHideWindow, documentTarget: PageHideDocument): void {
    windowTarget.addEventListener('pagehide', () => {
      this.sendPendingOnHide();
    });
    documentTarget.addEventListener('visibilitychange', () => {
      if (documentTarget.visibilityState === 'hidden') {
        this.sendPendingOnHide();
      }
    });
  }
}

export const workoutFactStores = new WorkoutFactStores();

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  workoutFactStores.listenPageHide(window, document);
}
