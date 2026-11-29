/**
 * Production Readiness Database Cleanup Utility
 * 
 * SAFE, REVIEWABLE, AND AUDITED.
 * 
 * Safety Rules:
 * 1. Default mode is DRY-RUN. No changes made without --confirm=AUTHORIZE_CLEANUP.
 * 2. Never deletes canonical roles, system permissions, or designated super admin.
 * 3. Supports full JSON backup of identified test/demo records with --backup.
 * 
 * Usage:
 *   Dry run inspection:
 *     node server/src/utils/cleanupDemoData.js
 * 
 *   Create backup and review:
 *     node server/src/utils/cleanupDemoData.js --backup
 * 
 *   Execute authorized cleanup with backup:
 *     node server/src/utils/cleanupDemoData.js --backup --confirm=AUTHORIZE_CLEANUP
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('../config/env');

const ARGS = process.argv.slice(2);
const IS_DRY_RUN = !ARGS.includes('--confirm=AUTHORIZE_CLEANUP');
const CREATE_BACKUP = ARGS.includes('--backup');

const PROTECTED_EMAILS = [
  (process.env.SUPER_ADMIN_EMAIL || '').toLowerCase().trim(),
  'devadharshinichitturi95@gmail.com',
].filter(Boolean);

async function runCleanup() {
  console.log('================================================================');
  console.log('         HMS DATABASE PRODUCTION CLEANUP UTILITY');
  console.log('================================================================');
  console.log(`Execution Mode: ${IS_DRY_RUN ? '🔍 DRY RUN (Preview only - no deletions)' : '🚨 LIVE EXECUTION (Authorized)'}`);
  console.log(`Backup Enabled: ${CREATE_BACKUP ? '✅ YES' : '❌ NO'}`);
  console.log('----------------------------------------------------------------\n');

  const mongoUri = env.mongodbUri || 'mongodb://127.0.0.1:27017/hms';
  await mongoose.connect(mongoUri);

  const db = mongoose.connection.db;

  // Define cleanup queries for test/demo data
  const TARGETS = [
    {
      collection: 'users',
      filter: {
        $and: [
          { email: { $nin: PROTECTED_EMAILS } },
          {
            $or: [
              { email: { $regex: /@(hospital\.test|example\.com)$/i } },
              { email: { $regex: /^(testpatient_|direct_test_|test\.patient|test\.doctor|doctor\.test)/i } },
              { email: { $regex: /^nurse_e2e_/i } },
              { email: { $regex: /test/i } },
            ],
          },
        ],
      },
      description: 'E2E test and demo user accounts',
    },
    {
      collection: 'inpatientadmissions',
      filter: {
        $or: [
          { patientName: { $in: ['Eleanor Vance', 'Thomas Anderson', 'Rachel Green', 'James Holden', 'Arthur Dent', 'David Kim', 'Chloe Decker'] } },
          { patientId: { $in: ['HMS-P-1002', 'HMS-P-1004', 'HMS-P-1007', 'HMS-P-1011', 'HMS-P-1015', 'HMS-P-9021', 'HMS-P-4402'] } },
        ],
      },
      description: 'Auto-seeded demo inpatient admissions',
    },
    {
      collection: 'nursecaretasks',
      filter: {
        $or: [
          { title: { $regex: /(Eleanor Vance|Thomas Anderson|Rachel Green|James Holden)/i } },
          { patientName: { $in: ['Eleanor Vance', 'Thomas Anderson', 'Rachel Green', 'James Holden'] } },
        ],
      },
      description: 'Auto-seeded demo nursing care tasks',
    },
    {
      collection: 'nursenotes',
      filter: {
        patientName: { $in: ['Eleanor Vance', 'Thomas Anderson', 'Rachel Green', 'James Holden'] },
      },
      description: 'Auto-seeded demo nursing shift notes',
    },
    {
      collection: 'nursevitals',
      filter: {
        patientName: { $in: ['Eleanor Vance', 'Thomas Anderson', 'Rachel Green', 'James Holden', 'Jane Doe'] },
      },
      description: 'Auto-seeded demo nursing vitals observations',
    },
    {
      collection: 'doctorinstructions',
      filter: {
        patientName: { $in: ['Eleanor Vance', 'Thomas Anderson', 'Rachel Green', 'James Holden'] },
      },
      description: 'Auto-seeded demo doctor instructions',
    },
    {
      collection: 'emergencyalerts',
      filter: {
        patientName: { $in: ['Eleanor Vance', 'Thomas Anderson', 'Rachel Green', 'James Holden'] },
      },
      description: 'Auto-seeded demo emergency call alerts',
    },
    {
      collection: 'surgeries',
      filter: {
        $or: [
          { bookingId: { $regex: /^SURG-2026-10[1-4]$/ } },
          { procedureName: { $in: ['Laparoscopic Cholecystectomy', 'Coronary Artery Bypass Graft (CABG)', 'Total Knee Arthroplasty (TKA)', 'Emergency Exploratory Laparotomy'] } },
        ],
      },
      description: 'Auto-seeded demo surgical bookings for today',
    },
    {
      collection: 'notifications',
      filter: {
        $or: [
          { title: { $in: ['Critical Stock: Insulin Glargine', 'Batch Expiring Soon: Atorvastatin (LIP-4102)', 'New Stat Prescription Order', 'PO-2026-101 Dispatched by Apex Pharma', 'Pharmacy Night Shift Closed'] } },
          { message: { $regex: /(Eleanor Vance|Arthur Dent|T-104)/i } },
        ],
      },
      description: 'Auto-seeded demo operational alerts and notifications',
    },
    {
      collection: 'shifts',
      filter: {
        name: { $regex: /^Test Ward Shift/i },
      },
      description: 'Temporary E2E test shifts',
    },
    {
      collection: 'rosters',
      filter: {
        title: { $regex: /^Nursing Weekly Roster W/i },
      },
      description: 'Temporary E2E test shift rosters',
    },
    {
      collection: 'shiftswaprequests',
      filter: {
        reason: { $regex: /test/i },
      },
      description: 'Temporary E2E test shift swap requests',
    },
  ];

  const backupPayload = {
    createdAt: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    collections: {},
  };

  let totalIdentified = 0;

  for (const target of TARGETS) {
    const col = db.collection(target.collection);
    const count = await col.countDocuments(target.filter);
    totalIdentified += count;

    console.log(`📁 [${target.collection}] — ${target.description}`);
    console.log(`   Matches: ${count} document(s)`);

    if (count > 0 && CREATE_BACKUP) {
      const records = await col.find(target.filter).toArray();
      backupPayload.collections[target.collection] = records;
    }

    if (!IS_DRY_RUN && count > 0) {
      const result = await col.deleteMany(target.filter);
      console.log(`   🗑️ Deleted: ${result.deletedCount} document(s)`);
    }

    console.log('');
  }

  if (CREATE_BACKUP && totalIdentified > 0) {
    const backupDir = path.resolve(__dirname, '../../backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const filename = `hms_demo_cleanup_backup_${Date.now()}.json`;
    const filepath = path.join(backupDir, filename);
    fs.writeFileSync(filepath, JSON.stringify(backupPayload, null, 2), 'utf8');
    console.log(`💾 Backup archive saved successfully: ${filepath}\n`);
  }

  console.log('================================================================');
  if (IS_DRY_RUN) {
    console.log(`TOTAL IDENTIFIED TEST/DEMO RECORDS: ${totalIdentified}`);
    console.log('STATUS: Dry run completed safely. NO data was modified.');
    console.log('To execute cleanup with backup:');
    console.log('  node server/src/utils/cleanupDemoData.js --backup --confirm=AUTHORIZE_CLEANUP');
  } else {
    console.log(`TOTAL CLEANED TEST/DEMO RECORDS: ${totalIdentified}`);
    console.log('STATUS: Authorized cleanup executed successfully.');
  }
  console.log('================================================================\n');

  await mongoose.disconnect();
}

runCleanup().catch((err) => {
  console.error('Cleanup execution failed:', err);
  process.exit(1);
});

