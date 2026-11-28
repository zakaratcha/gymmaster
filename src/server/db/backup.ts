import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

import { getDbPath } from './config.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

class BackupError extends Error {}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function formatTimestamp(date: Date): string {
  const day = `${pad(date.getFullYear(), 4)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${day}-${time}`;
}

function resolveDestPath(arg: string | undefined): string {
  if (arg !== undefined && arg.length > 0) {
    return path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);
  }
  return path.join(root, 'data', 'backups', `gymmaster-${formatTimestamp(new Date())}.db`);
}

/** Атомарно создаёт пустой файл назначения: существующий файл не открывается на запись. */
function reserveDestFile(destPath: string): void {
  try {
    fs.closeSync(fs.openSync(destPath, 'wx'));
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      throw new BackupError(`Файл уже существует: ${destPath}`);
    }
    throw error;
  }
}

function snapshot(sourcePath: string, destPath: string): void {
  const db = new Database(sourcePath, { fileMustExist: true });
  try {
    db.prepare('VACUUM INTO ?').run(destPath);
  } finally {
    db.close();
  }
}

function backup(destArg: string | undefined): string {
  const sourcePath = getDbPath();
  if (!fs.existsSync(sourcePath)) {
    throw new BackupError(`Исходная БД не найдена: ${sourcePath}`);
  }

  const destPath = resolveDestPath(destArg);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  reserveDestFile(destPath);

  try {
    snapshot(sourcePath, destPath);
  } catch (error) {
    fs.rmSync(destPath, { force: true });
    throw error;
  }

  return destPath;
}

try {
  console.info(backup(process.argv[2]));
} catch (error) {
  console.error(error instanceof BackupError ? error.message : error);
  process.exit(1);
}
