const mongoose = require('mongoose');
const env = require('../config/env');

async function check() {
  await mongoose.connect(env.mongodbUri || 'mongodb://127.0.0.1:27017/hms');
  const db = mongoose.connection.db;
  const col = db.collection('auditlogs');
  const total = await col.countDocuments();
  console.log('Total audit logs in DB:', total);

  // 1. Status breakdown
  const successCount = await col.countDocuments({ status: 'SUCCESS' });
  const failureCount = await col.countDocuments({ status: { $in: ['FAILURE', 'WARNING'] } });
  const otherStatus = total - successCount - failureCount;
  console.log(`Status: SUCCESS=${successCount}, FAILURE/WARNING=${failureCount}, OTHER=${otherStatus}`);

  // 2. Test accounts
  const testLogsCount = await col.countDocuments({
    userEmail: { $regex: /(@hospital\.test|@hms\.local|@example\.com|test)/i }
  });
  console.log('Test-generated audit logs (with test email pattern):', testLogsCount);

  // 3. Demo seeded accounts
  const demoSeedCount = await col.countDocuments({
    userEmail: { $in: ['reception@hms.com', 'doctor@hms.com', 'hospitaladmin@hms.com', 'admin@hms.com', 'patient@hms.com', 'patient2@hms.com'] }
  });
  console.log('Demo seeded user audit logs (reception@, doctor@, admin@hms.com):', demoSeedCount);

  // 4. System actions (no email or 'system')
  const systemCount = await col.countDocuments({
    $or: [{ userEmail: 'system' }, { userEmail: { $exists: false } }, { userEmail: null }]
  });
  console.log('System-level audit logs:', systemCount);

  // 5. Real Super Admin / Designated Admin accounts
  const realSuperAdminCount = await col.countDocuments({
    userEmail: { $regex: /devadharshinichitturi/i }
  });
  console.log('Real Super Admin (devadharshinichitturi...) audit logs:', realSuperAdminCount);

  // 6. Distinct actions
  const distinctActions = await col.distinct('action');
  console.log('\nTotal distinct actions recorded:', distinctActions.length);
  console.log('Sample actions:', distinctActions.slice(0, 15));

  // 7. Recent 5 logs
  const recentLogs = await col.find().sort({ createdAt: -1 }).limit(5).toArray();
  console.log('\n5 Most Recent Audit Logs:');
  recentLogs.forEach(l => {
    console.log(`  - [${l.createdAt?.toISOString()}] User: ${l.userEmail || 'system'} | Action: ${l.action} | Status: ${l.status || 'SUCCESS'} | Module: ${l.module}`);
  });

  await mongoose.disconnect();
}

check().catch(console.error);

