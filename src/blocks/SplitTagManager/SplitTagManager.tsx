import { type FC, type SyntheticEvent, useCallback, useEffect, useRef } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import type { SplitTagUsageResponse } from '../../services/splitTags/splitTags.models';
import { deleteSplitTag, getSplitTagUsage, renameSplitTag } from '../../services/splitTags/splitTags.service';
import { DialogActions } from '../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../Dialog/Content/Dialog-Content';
import { Dialog } from '../Dialog/Dialog';
import { DialogTitle } from '../Dialog/Title/Dialog-Title';
import { SplitTagManagerClose } from './Close/SplitTagManager-Close';
import { SplitTagManagerDeleteConfirm } from './DeleteConfirm/SplitTagManager-DeleteConfirm';
import { SplitTagManagerEmpty } from './Empty/SplitTagManager-Empty';
import { SplitTagManagerRenameForm } from './RenameForm/SplitTagManager-RenameForm';
import { SplitTagManagerRow } from './Row/SplitTagManager-Row';

const cnSplitTagManager = cn('SplitTagManager');

export type SplitTagManagerProps = {
  readonly clientId: string;
  readonly tags: readonly string[];
  onClose(): void;
  onRenamed(): void;
  onTagsChange(tags: readonly string[]): void;
};

type SplitTagManagerMode = 'list' | 'rename' | 'delete';

type SplitTagManagerState = {
  mode: SplitTagManagerMode;
  tag: string;
  draft: string;
  renameError?: string;
  deleteError?: string;
  usage?: SplitTagUsageResponse;
  usageError?: string;
  busy: boolean;
  openRename(tag: string): void;
  openDelete(tag: string): void;
  showList(): void;
  setDraft(value: string): void;
  setRenameError(value: string | undefined): void;
  setDeleteError(value: string | undefined): void;
  setUsage(value: SplitTagUsageResponse | undefined): void;
  setUsageError(value: string | undefined): void;
  setBusy(value: boolean): void;
};

export const SplitTagManager: FC<SplitTagManagerProps> = observer(
  ({ clientId, tags, onClose, onRenamed, onTagsChange }) => {
    const usageGenerationRef = useRef(0);

    const state = useLocalObservable<SplitTagManagerState>(() => ({
      mode: 'list',
      tag: '',
      draft: '',
      busy: false,
      openRename(tag) {
        this.mode = 'rename';
        this.tag = tag;
        this.draft = tag;
        this.renameError = undefined;
      },
      openDelete(tag) {
        this.mode = 'delete';
        this.tag = tag;
        this.deleteError = undefined;
        this.usage = undefined;
        this.usageError = undefined;
      },
      showList() {
        this.mode = 'list';
      },
      setDraft(value) {
        this.draft = value;
      },
      setRenameError(value) {
        this.renameError = value;
      },
      setDeleteError(value) {
        this.deleteError = value;
      },
      setUsage(value) {
        this.usage = value;
      },
      setUsageError(value) {
        this.usageError = value;
      },
      setBusy(value) {
        this.busy = value;
      }
    }));

    useEffect(
      () => () => {
        usageGenerationRef.current += 1;
      },
      []
    );

    const loadUsage = useCallback(
      async (tag: string) => {
        usageGenerationRef.current += 1;
        const generation = usageGenerationRef.current;
        state.setUsage(undefined);
        state.setUsageError(undefined);
        try {
          const usage = await getSplitTagUsage(clientId, tag);
          if (usageGenerationRef.current === generation) {
            state.setUsage(usage);
          }
        } catch {
          if (usageGenerationRef.current === generation) {
            state.setUsageError('Не удалось загрузить использование тега');
          }
        }
      },
      [clientId, state]
    );

    const handleCancel = useCallback(() => {
      if (!state.busy) {
        onClose();
      }
    }, [onClose, state]);

    const handleShowList = useCallback(() => {
      usageGenerationRef.current += 1;
      state.showList();
    }, [state]);

    const handleRenameOpen = useCallback(
      (tag: string) => {
        state.openRename(tag);
      },
      [state]
    );

    const handleDeleteOpen = useCallback(
      (tag: string) => {
        state.openDelete(tag);
        void loadUsage(tag);
      },
      [loadUsage, state]
    );

    const handleUsageRetry = useCallback(() => {
      void loadUsage(state.tag);
    }, [loadUsage, state]);

    const handleRenameSubmit = useCallback(
      async (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (state.busy) {
          return;
        }

        const newTag = state.draft.trim();
        if (newTag.length === 0) {
          state.setRenameError('Укажите тег');
          return;
        }

        state.setRenameError(undefined);
        state.setBusy(true);
        try {
          onTagsChange(await renameSplitTag(clientId, state.tag, newTag));
          onRenamed();
          state.showList();
        } catch {
          state.setRenameError('Не удалось переименовать тег');
        } finally {
          state.setBusy(false);
        }
      },
      [clientId, onRenamed, onTagsChange, state]
    );

    const handleDeleteConfirm = useCallback(async () => {
      if (state.busy || state.usage === undefined) {
        return;
      }

      state.setDeleteError(undefined);
      state.setBusy(true);
      try {
        onTagsChange(await deleteSplitTag(clientId, state.tag));
        state.showList();
      } catch {
        state.setDeleteError('Не удалось удалить тег');
      } finally {
        state.setBusy(false);
      }
    }, [clientId, onTagsChange, state]);

    return (
      <Dialog
        ariaLabel='Управление тегами'
        className={cnSplitTagManager()}
        closable
        closeDisabled={state.busy}
        onCancel={handleCancel}
      >
        {state.mode === 'list' && (
          <>
            <DialogTitle>Управление тегами</DialogTitle>
            <DialogContent>
              {tags.length === 0 && <SplitTagManagerEmpty />}
              {tags.map(tag => (
                <SplitTagManagerRow
                  disabled={state.busy}
                  key={tag}
                  tag={tag}
                  onDelete={handleDeleteOpen}
                  onRename={handleRenameOpen}
                />
              ))}
            </DialogContent>
            <DialogActions>
              <SplitTagManagerClose disabled={state.busy} onClick={handleCancel} />
            </DialogActions>
          </>
        )}
        {state.mode === 'rename' && (
          <>
            <DialogTitle>Переименовать тег «{state.tag}»</DialogTitle>
            <SplitTagManagerRenameForm
              error={state.renameError}
              submitting={state.busy}
              value={state.draft}
              onCancel={handleShowList}
              onChange={state.setDraft}
              onSubmit={handleRenameSubmit}
            />
          </>
        )}
        {state.mode === 'delete' && (
          <>
            <DialogTitle>Удалить тег «{state.tag}»?</DialogTitle>
            <SplitTagManagerDeleteConfirm
              deleting={state.busy}
              error={state.deleteError}
              tag={state.tag}
              usage={state.usage}
              usageError={state.usageError}
              onCancel={handleShowList}
              onConfirm={handleDeleteConfirm}
              onUsageRetry={handleUsageRetry}
            />
          </>
        )}
      </Dialog>
    );
  }
);
