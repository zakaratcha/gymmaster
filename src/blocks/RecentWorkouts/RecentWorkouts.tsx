import { type FC, useCallback, useEffect, useRef } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { useParams } from 'react-router-dom';

import { collectSplitTagOptions } from '../../services/workoutSessions/recentWorkouts.utils';
import type { CompletedWorkoutSessionSummary } from '../../services/workoutSessions/workoutSessions.models';
import { listCompletedWorkoutSessions } from '../../services/workoutSessions/workoutSessions.service';
import { RecentWorkoutsEmpty } from './Empty/RecentWorkouts-Empty';
import { RecentWorkoutsError } from './Error/RecentWorkouts-Error';
import { RecentWorkoutsFilter } from './Filter/RecentWorkouts-Filter';
import { RecentWorkoutsHeader } from './Header/RecentWorkouts-Header';
import { RecentWorkoutsList } from './List/RecentWorkouts-List';
import { RecentWorkoutsLoading } from './Loading/RecentWorkouts-Loading';

import './RecentWorkouts.scss';

const cnRecentWorkouts = cn('RecentWorkouts');

type RecentWorkoutsState = {
  options: readonly string[];
  selectedTag?: string;
  sessions: readonly CompletedWorkoutSessionSummary[];
  loading: boolean;
  error?: string;
  setOptions(value: readonly string[]): void;
  setSelectedTag(value: string | undefined): void;
  setSessions(value: readonly CompletedWorkoutSessionSummary[]): void;
  setLoading(value: boolean): void;
  setError(value: string | undefined): void;
};

export const RecentWorkouts: FC = observer(() => {
  const { id: clientId = '' } = useParams<{ id: string }>();
  const state = useLocalObservable<RecentWorkoutsState>(() => ({
    options: [],
    sessions: [],
    loading: true,
    setOptions(value) {
      this.options = value;
    },
    setSelectedTag(value) {
      this.selectedTag = value;
    },
    setSessions(value) {
      this.sessions = value;
    },
    setLoading(value) {
      this.loading = value;
    },
    setError(value) {
      this.error = value;
    }
  }));

  const loadGeneration = useRef(0);

  const loadSessions = useCallback(
    async (splitTag?: string) => {
      loadGeneration.current += 1;
      const generation = loadGeneration.current;
      state.setLoading(true);
      state.setError(undefined);
      try {
        const sessions = await listCompletedWorkoutSessions(clientId, splitTag);
        if (loadGeneration.current !== generation) {
          return;
        }

        if (splitTag === undefined) {
          state.setOptions(collectSplitTagOptions(sessions));
        }
        state.setSessions(sessions);
      } catch {
        if (loadGeneration.current !== generation) {
          return;
        }

        state.setError('Не удалось загрузить тренировки');
      } finally {
        if (loadGeneration.current === generation) {
          state.setLoading(false);
        }
      }
    },
    [clientId, state]
  );

  useEffect(() => {
    state.setSelectedTag(undefined);
    void loadSessions();
  }, [loadSessions, state]);

  const handleTagChange = useCallback(
    (splitTag: string | undefined) => {
      state.setSelectedTag(splitTag);
      void loadSessions(splitTag);
    },
    [loadSessions, state]
  );

  const handleRetry = useCallback(() => {
    void loadSessions(state.selectedTag);
  }, [loadSessions, state]);

  const loaded = !state.loading && state.error === undefined;

  return (
    <div className={cnRecentWorkouts()}>
      <RecentWorkoutsHeader clientId={clientId} />
      {state.options.length > 0 && (
        <RecentWorkoutsFilter options={state.options} selectedTag={state.selectedTag} onChange={handleTagChange} />
      )}
      {state.loading && <RecentWorkoutsLoading />}
      {!state.loading && state.error !== undefined && <RecentWorkoutsError error={state.error} onRetry={handleRetry} />}
      {loaded && state.sessions.length === 0 && <RecentWorkoutsEmpty splitTag={state.selectedTag} />}
      {loaded && state.sessions.length > 0 && <RecentWorkoutsList clientId={clientId} sessions={state.sessions} />}
    </div>
  );
});
