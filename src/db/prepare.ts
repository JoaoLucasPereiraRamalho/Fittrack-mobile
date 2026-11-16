import { openDatabase } from "./database";
import { migrate } from "./migrate";
import { migrations } from "./migrations";

export async function prepareDatabase(): Promise<void> {
  const database = await openDatabase();
  await migrate(database, migrations);
}
