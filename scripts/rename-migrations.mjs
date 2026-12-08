// Updates the TypeORM "migrations" table of an existing database after the
// third-delivery migrations were renamed from YYYYMMDDHHmmss to 13-digit epoch
// timestamps (TypeORM sorts by the last 13 digits, so the old names ran before
// CreateFullModel on an empty database, e.g. a new Docker container).
//
// Run it once on every database that already applied the old migrations,
// before the next "npm run migration:run". It can be run several times.
//
// Usage: node scripts/rename-migrations.mjs
import mysql from 'mysql2/promise';
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

const RENAMES = [
  ['AddStatusToRegistrations', '20261123120000', '1795510800000'],
  ['AddFinalRoundToPhases', '20261123130000', '1795514400000'],
  ['AddGc10FanPaymentMethodFields', '20261206120000', '1796558400000'],
  ['AddActiveToSeatingZones', '20261206140000', '1796565600000'],
  ['AddGe04TicketSalesAndPayments', '20261206150000', '1796569200000'],
  ['AddEpaycoConfirmationFields', '20261207120000', '1796644800000'],
  ['UpdateSpatialPositionsForTracking', '20261207181000', '1796667000000'],
  ['CreateChatTables', '20261208120000', '1796731200000'],
  ['AddBettingFields', '20261209100000', '1796810400000'],
];

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
});

try {
  let renamed = 0;
  for (const [className, oldStamp, newStamp] of RENAMES) {
    const [result] = await connection.execute(
      'UPDATE migrations SET name = ?, timestamp = ? WHERE name = ?',
      [`${className}${newStamp}`, Number(newStamp), `${className}${oldStamp}`],
    );
    if (result.affectedRows > 0) {
      renamed += result.affectedRows;
      console.log(`renamed ${className}${oldStamp} -> ${className}${newStamp}`);
    }
  }
  console.log(`${renamed} row(s) updated in ${process.env.DB_NAME}.migrations`);
} finally {
  await connection.end();
}
