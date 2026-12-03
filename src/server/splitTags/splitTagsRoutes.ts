import express, { type Request, type Router } from 'express';

import { requireAuth } from '../middleware/requireAuth.ts';
import { validateAddSplitTagInput, validateSplitTagQuery } from './splitTagsMapper.ts';
import { addSplitTag, deleteSplitTag, getSplitTagUsage, listSplitTags, renameSplitTag } from './splitTagsService.ts';

import '../auth/authContext.ts';

export const splitTagsRouter: Router = express.Router({ mergeParams: true });

splitTagsRouter.use(requireAuth);

function readClientId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readParams(req: Request): { readonly clientId?: string } {
  return req.params;
}

splitTagsRouter.get('/', async (req, res) => {
  const clientId = readClientId(readParams(req).clientId);
  if (clientId === undefined) {
    res.status(400).json({ error: 'Некорректный id клиента' });
    return;
  }

  const result = await listSplitTags(req.auth!, clientId);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});

splitTagsRouter.post('/', async (req, res) => {
  const clientId = readClientId(readParams(req).clientId);
  if (clientId === undefined) {
    res.status(400).json({ error: 'Некорректный id клиента' });
    return;
  }

  const validation = validateAddSplitTagInput(req.body);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const result = await addSplitTag(req.auth!, clientId, validation.value);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});

splitTagsRouter.patch('/', async (req, res) => {
  const clientId = readClientId(readParams(req).clientId);
  if (clientId === undefined) {
    res.status(400).json({ error: 'Некорректный id клиента' });
    return;
  }

  const tag = validateSplitTagQuery(req.query.tag);
  if (!tag.ok) {
    res.status(400).json({ error: tag.error });
    return;
  }

  const validation = validateAddSplitTagInput(req.body);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const result = await renameSplitTag(req.auth!, clientId, tag.value, validation.value);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});

splitTagsRouter.delete('/', async (req, res) => {
  const clientId = readClientId(readParams(req).clientId);
  if (clientId === undefined) {
    res.status(400).json({ error: 'Некорректный id клиента' });
    return;
  }

  const tag = validateSplitTagQuery(req.query.tag);
  if (!tag.ok) {
    res.status(400).json({ error: tag.error });
    return;
  }

  const result = await deleteSplitTag(req.auth!, clientId, tag.value);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});

splitTagsRouter.get('/usage', async (req, res) => {
  const clientId = readClientId(readParams(req).clientId);
  if (clientId === undefined) {
    res.status(400).json({ error: 'Некорректный id клиента' });
    return;
  }

  const tag = validateSplitTagQuery(req.query.tag);
  if (!tag.ok) {
    res.status(400).json({ error: tag.error });
    return;
  }

  const result = await getSplitTagUsage(req.auth!, clientId, tag.value);
  if (result === undefined) {
    res.status(404).json({ error: 'not_found' });
    return;
  }

  res.json(result);
});
