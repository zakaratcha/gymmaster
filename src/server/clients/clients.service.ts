import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import type { ClientResponse, ClientsListResponse } from '../../services/clients/clients.models.ts';
import { sortByName } from '../../services/util/collation.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { NotFoundError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { clients } from '../db/schema.ts';
import { toPublicClient, type ValidatedCreateClientInput, type ValidatedUpdateClientInput } from './clients.mapper.ts';

@Injectable()
export class ClientsService {
  constructor(private readonly database: DatabaseService) {}

  async findAll(trainer: AuthContext): Promise<ClientsListResponse> {
    const rows = await this.database.db.select().from(clients).where(eq(clients.trainerId, trainer.trainerId));

    return {
      clients: sortByName(rows.map(toPublicClient))
    };
  }

  async create(trainer: AuthContext, input: ValidatedCreateClientInput): Promise<ClientResponse> {
    const now = new Date().toISOString();
    const id = randomUUID();

    // eslint-disable-next-line unicorn/no-unused-array-method-return -- Drizzle insert builder, not Map.values()
    await this.database.db.insert(clients).values({
      id,
      trainerId: trainer.trainerId,
      name: input.name,
      notes: input.notes ?? null,
      bodyWeightKg: input.bodyWeightKg ?? null,
      createdAt: now,
      updatedAt: now
    });

    const rows = await this.database.db
      .select()
      .from(clients)
      .where(and(eq(clients.id, id), eq(clients.trainerId, trainer.trainerId)))
      .limit(1);

    const row = rows[0];
    if (row === undefined) {
      throw new Error('Failed to create client');
    }

    return { client: toPublicClient(row) };
  }

  async findOne(trainer: AuthContext, id: string): Promise<ClientResponse> {
    const rows = await this.database.db
      .select()
      .from(clients)
      .where(and(eq(clients.id, id), eq(clients.trainerId, trainer.trainerId)))
      .limit(1);

    const row = rows[0];
    if (row === undefined) {
      throw new NotFoundError();
    }

    return { client: toPublicClient(row) };
  }

  async update(trainer: AuthContext, id: string, input: ValidatedUpdateClientInput): Promise<ClientResponse> {
    await this.findOne(trainer, id);

    const now = new Date().toISOString();
    const patch: {
      name?: string;
      notes?: string | null;
      bodyWeightKg?: number | null;
      updatedAt: string;
    } = { updatedAt: now };

    if (input.name !== undefined) {
      patch.name = input.name;
    }

    if (input.notes !== undefined) {
      patch.notes = input.notes;
    }

    if (input.bodyWeightKg !== undefined) {
      patch.bodyWeightKg = input.bodyWeightKg;
    }

    await this.database.db
      .update(clients)
      .set(patch)
      .where(and(eq(clients.id, id), eq(clients.trainerId, trainer.trainerId)));

    return await this.findOne(trainer, id);
  }

  async remove(trainer: AuthContext, id: string): Promise<void> {
    const result = await this.database.db
      .delete(clients)
      .where(and(eq(clients.id, id), eq(clients.trainerId, trainer.trainerId)));

    if (result.changes === 0) {
      throw new NotFoundError();
    }
  }
}
