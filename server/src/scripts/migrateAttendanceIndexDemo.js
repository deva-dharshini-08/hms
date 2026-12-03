/**
 * Explicit Attendance Index Migration Script (ISOLATED DEMO DATABASE ONLY)
 *
 * Usage:
 *   Dry-run (default, read-only):
 *     DEMO_MONGODB_URI=mongodb://127.0.0.1:27017/hms_demo node src/scripts/migrateAttendanceIndexDemo.js
 *   Execute (only after dry-run confirms 0 duplicates):
 *     DEMO_MONGODB_URI=mongodb://127.0.0.1:27017/hms_demo node src/scripts/migrateAttendanceIndexDemo.js --execute
 *
 * Safety Guarantees:
 * - Never runs automatically at server startup.
 * - Rejects Atlas URIs (mongodb+srv:// or .mongodb.net).
 * - Rejects any database name other than exact 'hms_demo'.
 * - Never deletes or merges attendance documents automatically.
 */

const mongoose = require('mongoose');

const TARGET_DB_NAME = 'hms_demo';

function validateDemoMigrationTarget(uri, dbName) {
  if (!uri || typeof uri !== 'string') {
    throw new Error('DEMO_MONGODB_URI is required. Refusing to use default or production MONGO_URI.');
  }
  const lower = uri.toLowerCase();
  if (lower.startsWith('mongodb+srv://') || lower.includes('.mongodb.net')) {
    throw new Error('Refused: Atlas connections are strictly prohibited for this demo migration script.');
  }
  if (!lower.startsWith('mongodb://')) {
    throw new Error('Refused: Only local mongodb:// URIs are permitted.');
  }
  const parsedDb = dbName || new URL(uri.replace(/^mongodb:\/\//, 'http://')).pathname.replace(/^\//, '').split('?')[0];
  if (parsedDb !== TARGET_DB_NAME) {
    throw new Error(`Refused: Target database must be exact '${TARGET_DB_NAME}', got '${parsedDb || '(empty)'}'.`);
  }
  return true;
}

async function runMigration() {
  const execute = process.argv.includes('--execute');
  const uri = process.env.DEMO_MONGODB_URI;

  validateDemoMigrationTarget(uri);
  await mongoose.connect(uri);

  try {
    const db = mongoose.connection.db;
    validateDemoMigrationTarget(uri, db.databaseName);

    const collection = db.collection('attendances');
    const existingIndexes = await collection.indexes();
    console.log('Existing indexes:', existingIndexes.map((idx) => ({ name: idx.name, key: idx.key, unique: Boolean(idx.unique) })));

    const duplicates = await collection
      .aggregate([
        {
          $group: {
            _id: { employee: '$employee', dateStr: '$dateStr', shift: '$shift' },
            count: { $sum: 1 },
            ids: { $push: '$_id' },
          },
        },
        { $match: { count: { $gt: 1 } } },
      ])
      .toArray();

    if (duplicates.length > 0) {
      console.error(`Found ${duplicates.length} duplicate { employee, dateStr, shift } groups. Stopping without changes for manual review.`);
      console.error(JSON.stringify(duplicates, null, 2));
      process.exitCode = 1;
      return;
    }

    const hasLegacy = existingIndexes.some((idx) => idx.name === 'employee_1_dateStr_1');
    const hasTarget = existingIndexes.some((idx) => idx.name === 'employee_1_dateStr_1_shift_1' && idx.unique);

    console.log(`Dry-run check passed: 0 duplicate groups. hasLegacy=${hasLegacy}, hasTarget=${hasTarget}`);
    if (!execute) {
      console.log('Dry-run mode complete. No indexes were modified. Re-run with --execute to apply.');
      return;
    }

    if (!hasTarget) {
      await collection.createIndex({ employee: 1, dateStr: 1, shift: 1 }, { unique: true, background: true });
      console.log('Created unique index employee_1_dateStr_1_shift_1.');
    }

    if (hasLegacy) {
      await collection.dropIndex('employee_1_dateStr_1');
      console.log('Dropped legacy index employee_1_dateStr_1.');
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  runMigration().catch((err) => {
    console.error('Migration aborted:', err.message);
    process.exit(1);
  });
}

module.exports = {
  TARGET_DB_NAME,
  validateDemoMigrationTarget,
};
