import express, { type Router } from 'express';

import { requireAuth } from '../middleware/requireAuth.ts';
import {
  formatMeasureInUseError,
  formatMeasureRecordedError,
  validateCreateExerciseInput,
  validateUpdateExerciseInput
} from './exerciseMapper.ts';
import {
  createExercise,
  deleteExercise,
  deleteTrainerCustomMeasure,
  getExerciseById,
  listExercises,
  listTrainerCustomMeasures,
  listTrainerCustomTags,
  updateExercise
} from './exercisesService.ts';

import '../auth/authContext.ts';

export const exercisesRouter: Router = express.Router();

exercisesRouter.use(requireAuth);

function parseIncludeArchived(value: unknown): boolean {
  return value === 'true';
}

exercisesRouter.get('/', async (req, res) => {
  const result = await listExercises(req.auth!, parseIncludeArchived(req.query.includeArchived));
  res.json(result);
});

exercisesRouter.post('/', (req, res) => {
  const validation = validateCreateExerciseInput(req.body);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const result = createExercise(req.auth!, validation.value);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  res.status(201).json(result.value);
});

// До `/:id`: иначе `custom-tags` и `custom-measures` считались бы id упражнения.
exercisesRouter.get('/custom-tags', (req, res) => {
  res.json(listTrainerCustomTags(req.auth!));
});

exercisesRouter.get('/custom-measures', (req, res) => {
  res.json(listTrainerCustomMeasures(req.auth!));
});

exercisesRouter.delete('/custom-measures/:id', (req, res) => {
  const deletion = deleteTrainerCustomMeasure(req.auth!, req.params.id);
  if (deletion.result === 'not_found') {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  if (deletion.result === 'recorded') {
    res.status(409).json({ error: formatMeasureRecordedError(deletion.name, deletion.exerciseNames) });
    return;
  }
  if (deletion.result === 'used') {
    res.status(409).json({ error: formatMeasureInUseError(deletion.name, deletion.exercises, deletion.recorded) });
    return;
  }

  res.status(204).end();
});

exercisesRouter.get('/:id', (req, res) => {
  const id = req.params.id;
  if (typeof id !== 'string' || id.length === 0) {
    res.status(400).json({ error: 'Некорректный id' });
    return;
  }

  const result = getExerciseById(req.auth!, id);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});

exercisesRouter.patch('/:id', (req, res) => {
  const id = req.params.id;
  if (typeof id !== 'string' || id.length === 0) {
    res.status(400).json({ error: 'Некорректный id' });
    return;
  }

  const validation = validateUpdateExerciseInput(req.body);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const result = updateExercise(req.auth!, id, validation.value);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  res.json(result.value);
});

exercisesRouter.delete('/:id', (req, res) => {
  const id = req.params.id;
  if (typeof id !== 'string' || id.length === 0) {
    res.status(400).json({ error: 'Некорректный id' });
    return;
  }

  const result = deleteExercise(req.auth!, id);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});
