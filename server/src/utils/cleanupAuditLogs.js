/**
 * Audit Log Safe Cleanup Utility
 * 
 * DESIGNED WITH MULTIPLE SAFETY GATES:
 * 1. Read-only dry-run by default.
 * 2. Mandatory backup export to server/backups/ BEFORE any deletion.
 * 3. Requires explicit authorization flag --confirm=AUTHORIZE_AUDIT_CLEANUP.
 * 4. Strictly protects real Super Admin accounts, genuine staff, and system logs.
 * 5. Immutable logs are never modified in place; deletions require high-level authorization.
 * 
 * Usage:
 *   node src/utils/cleanupAuditLogs.js --dry-run
 *   node src/utils/cleanupAuditLogs.js --backup
 *   node src/utils/cleanupAuditLogs.js --confirm=AUTHORIZE_AUDIT_CLEANUP --target=test_accounts
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('../config/env');
const AuditLog = require('../models/AuditLog');

// Test email patterns to safely target if authorized
const SYNTHETIC_TEST_PATTERNS = [
  /@hospital\.test$/i,
  /@hms\.local$/i,
  /@example\.com$/i,
  /^nurse_e2e_/i,
  /^patient\.test/i,
  /^doc_fu_a_/i,
  /@test\.com$/i,
];

// Seed demo users that were used in tests (can be targeted separately if requested)
const DEMO_SEEDED_USERS = [
  'reception@hms.com',
  'doctor@hms.com',
  'hospitaladmin@hms.com',
  'admin@hms.com',
  'pharmacist@hms.com',
  'lab@hms.com',
  'nurse@hms.com',
];

// ABSOLUTELY PROTECTED ACCOUNTS - NEVER PURGED UNDER ANY CIRCUMSTANCES
const PROTECTED_ACCOUNTS = [
  'system',
  'devadharshinichitturi95@gmail.com',
  'devadharshinichitturi55@gmail.com',
  'chitturidevadharshini@gmail.com',
];

async function runCleanupPlan() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run') || (!args.some(a => a.startsWith('--confirm=')));
  const shouldBackup = args.includes('--backup');
  const confirmArg = args.find(a => a.startsWith('--confirm='));
  const targetArg = args.find(a => a.startsWith('--target='));
  const target = targetArg ? targetArg.split('=')[1] : 'synthetic_tests';

  console.log('=====================================================');
  console.log('   HMS AUDIT VAULT SAFE PURGE & ARCHIVE UTILITY     ');
  console.log('=====================================================');

  await mongoose.connect(env.mongodbUri || 'mongodb://127.0.0.1:27017/hms');
  console.log(`Connected to database: ${mongoose.connection.name}`);

  const totalLogs = await AuditLog.countDocuments();
  console.log(`Current Total Audit Records in DB: ${totalLogs}`);

  // Build target query
  let targetQuery;
  if (target === 'synthetic_tests') {
    targetQuery = {
      $and: [
        { userEmail: { $nin: PROTECTED_ACCOUNTS } },
        {
          $or: SYNTHETIC_TEST_PATTERNS.map(p => ({ userEmail: p })),
        },
      ],
    };
  } else if (target === 'all_test_and_demo') {
    targetQuery = {
      $and: [
        { userEmail: { $nin: PROTECTED_ACCOUNTS } },
        {
          $or: [
            ...SYNTHETIC_TEST_PATTERNS.map(p => ({ userEmail: p })),
            { userEmail: { $in: DEMO_SEEDED_USERS } },
          ],
        },
      ],
    };
  } else {
    console.error(`Unknown target: ${target}. Supported targets: synthetic_tests, all_test_and_demo`);
    await mongoose.disconnect();
    return;
  }

  const matchingCount = await AuditLog.countDocuments(targetQuery);
  console.log(`Target scope [${target}]: ${matchingCount} records identified for potential archive/cleanup.`);

  // 1. Dry run output
  if (isDryRun) {
    console.log('\n[DRY-RUN MODE] No database modifications were performed.');
    console.log('Safety summary:');
    console.log(`- Identified test records to clean: ${matchingCount}`);
    console.log(`- Genuine records preserved: ${totalLogs - matchingCount}`);
    console.log('\nTo execute with safety backup:');
    console.log('  node src/utils/cleanupAuditLogs.js --backup --confirm=AUTHORIZE_AUDIT_CLEANUP --target=' + target);
    await mongoose.disconnect();
    return;
  }

  // 2. Perform Backup
  if (shouldBackup || confirmArg) {
    const backupDir = path.resolve(__dirname, '../../backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFilePath = path.join(backupDir, `audit_logs_backup_${timestamp}.json`);

    console.log(`\nCreating full backup before any operation to: ${backupFilePath}`);
    const cursor = AuditLog.find(targetQuery).cursor();
    const writeStream = fs.createWriteStream(backupFilePath, { flags: 'w' });
    writeStream.write('[\n');

    let isFirst = true;
    let exportedCount = 0;
    for await (const doc of cursor) {
      if (!isFirst) writeStream.write(',\n');
      writeStream.write(JSON.stringify(doc));
      isFirst = false;
      exportedCount++;
    }
    writeStream.write('\n]\n');
    writeStream.end();
    console.log(`✅ Backup successfully saved with ${exportedCount} records.`);
  }

  // 3. Check for exact confirmation token
  if (confirmArg !== '--confirm=AUTHORIZE_AUDIT_CLEANUP') {
    console.error('\n❌ Authorization failed: Missing or invalid confirmation token.');
    console.error('Expected: --confirm=AUTHORIZE_AUDIT_CLEANUP');
    await mongoose.disconnect();
    return;
  }

  // 4. Authorized execution
  console.log(`\n⚠️ AUTHORIZATION VERIFIED: Deleting ${matchingCount} test-generated records...`);
  const deleteResult = await AuditLog.deleteMany(targetQuery);
  console.log(`✅ Purged ${deleteResult.deletedCount} test-generated audit records.`);

  const remainingCount = await AuditLog.countDocuments();
  console.log(`Remaining pristine audit records in collection: ${remainingCount}`);

  await mongoose.disconnect();
}

if (require.main === module) {
  runCleanupPlan().catch(console.error);
}

module.exports = { runCleanupPlan };

