import { DatabaseService } from '../../../src/server/db/database.service';
import { createTrainersContext } from '../../../src/server/trainers/trainers.context';
import { countScenarioAccounts, deleteAllScenarioAccounts } from '../commands/scenarioAccounts/scenarioAccountsDb';

const DRY_RUN_FLAG = '--dry-run';

function printCount(database: DatabaseService): void {
  const { accounts, rows } = countScenarioAccounts(database);
  process.stdout.write(`Учётки сценария: ${accounts}\n`);
  for (const [table, count] of Object.entries(rows)) {
    process.stdout.write(`${table} ${count}\n`);
  }
}

function run(args: readonly string[], database: DatabaseService): void {
  const unknown = args.filter(arg => arg !== DRY_RUN_FLAG);
  if (unknown.length > 0) {
    throw new Error(
      `Неизвестные аргументы: ${unknown.join(' ')}. Использование: npm run test:cleanup [-- ${DRY_RUN_FLAG}]`
    );
  }

  printCount(database);
  if (args.includes(DRY_RUN_FLAG)) {
    return;
  }

  process.stdout.write(`Удалено учёток сценария: ${deleteAllScenarioAccounts(database)}\n`);
}

try {
  const context = await createTrainersContext();
  try {
    run(process.argv.slice(2), context.get(DatabaseService));
  } finally {
    await context.close();
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
