import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { asc, eq, ne } from 'drizzle-orm';

import type { AdminTrainerResponse, AdminTrainersResponse } from '../../services/trainers/trainers.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { hashPassword } from '../auth/password.ts';
import { ConflictError, NotFoundError, ValidationError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { sessions, type TrainerRow, trainers } from '../db/schema.ts';
import { ExerciseSeedService } from '../exercises/exerciseSeed.service.ts';
import {
  normalizeEmail,
  toAdminTrainer,
  type ValidatedCreateTrainerInput,
  type ValidatedResetTrainerPasswordInput,
  type ValidatedUpdateTrainerStatusInput
} from './trainers.mapper.ts';

export const TRAINER_EMAIL_CONFLICT_ERROR = 'Учётка с таким email уже существует';
export const SELF_TRAINER_ERROR = 'Нельзя изменить собственную учётку';

export type CreateTrainerAccountOptions = {
  readonly platformAdmin: boolean;
};

function isEmailUniqueError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const code: unknown = Reflect.get(error, 'code');
  return code === 'SQLITE_CONSTRAINT_UNIQUE' && error.message.includes('trainers.email');
}

@Injectable()
export class TrainersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly exerciseSeedService: ExerciseSeedService
  ) {}

  async findAll(trainer: AuthContext): Promise<AdminTrainersResponse> {
    const rows = await this.database.db
      .select()
      .from(trainers)
      .where(ne(trainers.id, trainer.trainerId))
      .orderBy(asc(trainers.email), asc(trainers.id));

    return { trainers: rows.map(row => toAdminTrainer(row)) };
  }

  async isEmailTaken(email: string): Promise<boolean> {
    const rows = await this.database.db
      .select({ id: trainers.id })
      .from(trainers)
      .where(eq(trainers.email, email))
      .limit(1);
    return rows.length > 0;
  }

  async create(
    input: ValidatedCreateTrainerInput,
    options: CreateTrainerAccountOptions
  ): Promise<AdminTrainerResponse> {
    if (await this.isEmailTaken(input.email)) {
      throw new ConflictError(TRAINER_EMAIL_CONFLICT_ERROR);
    }

    const passwordHash = await hashPassword(input.password);
    const id = randomUUID();
    const now = new Date().toISOString();

    try {
      this.database.sqlite.transaction(() => {
        const trainerInsert = this.database.db
          .insert(trainers)
          .values({
            id,
            email: input.email,
            password: passwordHash,
            status: 'active',
            admin: options.platformAdmin ? 1 : 0,
            createdAt: now,
            updatedAt: now
          })
          .run();
        if (trainerInsert.changes === 0) {
          throw new Error('Failed to create trainer');
        }

        this.exerciseSeedService.add(id, now);
      })();
    } catch (error) {
      if (isEmailUniqueError(error)) {
        throw new ConflictError(TRAINER_EMAIL_CONFLICT_ERROR);
      }

      throw error;
    }

    return { trainer: { id, email: input.email, status: 'active' } };
  }

  /**
   * Выдаёт или снимает роль platform_admin по email; сессии не трогает — роль читается на каждый запрос.
   * Возвращает, изменилась ли роль.
   */
  async setPlatformAdmin(email: string, platformAdmin: boolean): Promise<boolean> {
    const db = this.database.db;
    const normalized = normalizeEmail(email);
    const rows = await db
      .select({ id: trainers.id, admin: trainers.admin })
      .from(trainers)
      .where(eq(trainers.email, normalized))
      .limit(1);
    const row = rows[0];
    if (row === undefined) {
      throw new NotFoundError();
    }

    const admin = platformAdmin ? 1 : 0;
    if (row.admin === admin) {
      return false;
    }

    await db.update(trainers).set({ admin, updatedAt: new Date().toISOString() }).where(eq(trainers.id, row.id));
    return true;
  }

  async updateStatus(
    trainer: AuthContext,
    id: string,
    input: ValidatedUpdateTrainerStatusInput
  ): Promise<AdminTrainerResponse> {
    this.rejectOwnAccount(trainer, id);

    const row = await this.findRow(id);
    if (row === undefined) {
      throw new NotFoundError();
    }

    const db = this.database.db;
    const now = new Date().toISOString();
    this.database.sqlite.transaction(() => {
      db.update(trainers).set({ status: input.status, updatedAt: now }).where(eq(trainers.id, id)).run();
      if (input.status === 'blocked') {
        db.delete(sessions).where(eq(sessions.trainerId, id)).run();
      }
    })();

    return { trainer: { id: row.id, email: row.email, status: input.status } };
  }

  async resetPassword(trainer: AuthContext, id: string, input: ValidatedResetTrainerPasswordInput): Promise<void> {
    this.rejectOwnAccount(trainer, id);

    const row = await this.findRow(id);
    if (row === undefined) {
      throw new NotFoundError();
    }

    const passwordHash = await hashPassword(input.password);
    const db = this.database.db;
    const now = new Date().toISOString();
    this.database.sqlite.transaction(() => {
      db.update(trainers).set({ password: passwordHash, updatedAt: now }).where(eq(trainers.id, id)).run();
      db.delete(sessions).where(eq(sessions.trainerId, id)).run();
    })();
  }

  private async findRow(id: string): Promise<TrainerRow | undefined> {
    const rows = await this.database.db.select().from(trainers).where(eq(trainers.id, id)).limit(1);
    return rows[0];
  }

  private rejectOwnAccount(trainer: AuthContext, id: string): void {
    if (id === trainer.trainerId) {
      throw new ValidationError(SELF_TRAINER_ERROR);
    }
  }
}
