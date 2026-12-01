// Additive, idempotent schema migration. Never drops or rewrites data.
// Usage: npm run db:migrate (run after pulling changes, before npm run dev).
import { sequelize } from "../src/utils/database.js";

const columns = [
  ["documents", "folderId", "CHAR(36) BINARY NULL"],
  ["documents", "revision", "INT NOT NULL DEFAULT 1"],
  ["documents", "isDemo", "TINYINT(1) NOT NULL DEFAULT 0"],
];

try {
  await sequelize.authenticate();
  const database = sequelize.config.database;
  for (const [table, column, definition] of columns) {
    const [tables] = await sequelize.query(
      "SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
      { replacements: [database, table] },
    );
    // A missing table is created complete by the next backend start.
    if (!tables.length) continue;
    const [existing] = await sequelize.query(
      "SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?",
      { replacements: [database, table, column] },
    );
    if (existing.length) continue;
    await sequelize.query(
      `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`,
    );
    console.log(`Új oszlop: ${table}.${column}`);
  }
  console.log(`A(z) ${database} adatbázis sémája naprakész.`);
} catch (error) {
  console.error(`A migráció sikertelen: ${error.message}`);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
