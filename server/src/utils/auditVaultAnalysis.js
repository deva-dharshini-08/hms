const mongoose = require('mongoose');
const env = require('../config/env');
const AuditLog = require('../models/AuditLog');

async function detailedAudit() {
  await mongoose.connect(env.mongodbUri);
  const total = await AuditLog.countDocuments();
  console.log('TOTAL AUDIT LOGS:', total);

  // 1. Test accounts (synthetic domains / patterns)
  const testEmailPatterns = [
    /@hospital\.test/i,
    /@hms\.local/i,
    /@example\.com/i,
    /^test/i,
    /patient\.test/i,
    /nurse_e2e/i,
    /e2e/i
  ];
  const testAccountQuery = {
    $or: testEmailPatterns.map(p => ({ userEmail: p }))
  };
  const testAccountCount = await AuditLog.countDocuments(testAccountQuery);
  console.log('1. Synthetic Test Accounts Count:', testAccountCount);

  // Group synthetic test accounts
  const testAccounts = await AuditLog.aggregate([
    { $match: testAccountQuery },
    { $group: { _id: '$userEmail', count: { $sum: 1 }, sampleAction: { $first: '$action' }, sampleModule: { $first: '$module' } } },
    { $sort: { count: -1 } }
  ]);
  console.log('Top 10 Synthetic Test Accounts:', testAccounts.slice(0, 10));

  // 2. Demo Seeded Accounts
  const demoEmails = [
    'reception@hms.com',
    'doctor@hms.com',
    'hospitaladmin@hms.com',
    'admin@hms.com',
    'nurse@hms.com',
    'pharmacist@hms.com',
    'lab@hms.com',
    'radiologist@hms.com',
    'hr@hms.com',
    'billing@hms.com'
  ];
  const demoSeedQuery = { userEmail: { $in: demoEmails } };
  const demoSeedCount = await AuditLog.countDocuments(demoSeedQuery);
  console.log('2. Demo Seeded User Logs Count:', demoSeedCount);
  const demoBreakdown = await AuditLog.aggregate([
    { $match: demoSeedQuery },
    { $group: { _id: '$userEmail', count: { $sum: 1 }, sampleAction: { $first: '$action' } } },
    { $sort: { count: -1 } }
  ]);
  console.log('Demo Users Breakdown:', demoBreakdown);

  // 3. System actions (userEmail: 'system')
  const systemCount = await AuditLog.countDocuments({ userEmail: 'system' });
  console.log('3. System Logs Count:', systemCount);

  // 4. Real Super Admin / Real Users
  const realAdminCount = await AuditLog.countDocuments({ userEmail: 'devadharshinichitturi95@gmail.com' });
  console.log('4. Real Super Admin (devadharshinichitturi95@gmail.com) Count:', realAdminCount);

  // 5. Remaining accounts
  const otherEmails = await AuditLog.aggregate([
    {
      $match: {
        $and: [
          { userEmail: { $nin: [...demoEmails, 'system', 'devadharshinichitturi95@gmail.com'] } },
          { userEmail: { $not: /@hospital\.test/i } },
          { userEmail: { $not: /@hms\.local/i } },
          { userEmail: { $not: /@example\.com/i } },
          { userEmail: { $not: /^test/i } },
          { userEmail: { $not: /patient\.test/i } },
          { userEmail: { $not: /nurse_e2e/i } },
          { userEmail: { $not: /e2e/i } }
        ]
      }
    },
    { $group: { _id: '$userEmail', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);
  const otherTotal = otherEmails.reduce((a, b) => a + b.count, 0);
  console.log('5. Other Accounts (total ' + otherTotal + '):', otherEmails);

  // Breakdown of actions and modules
  const topModules = await AuditLog.aggregate([
    { $group: { _id: '$module', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);
  console.log('Top Modules:', topModules);

  const topActions = await AuditLog.aggregate([
    { $group: { _id: '$action', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 15 }
  ]);
  console.log('Top 15 Actions:', topActions);

  // Check date ranges of these 6,788 logs
  const oldestLog = await AuditLog.findOne().sort({ createdAt: 1 }).select('createdAt userEmail action');
  const newestLog = await AuditLog.findOne().sort({ createdAt: -1 }).select('createdAt userEmail action');
  console.log('Oldest Log:', oldestLog);
  console.log('Newest Log:', newestLog);

  await mongoose.disconnect();
}

detailedAudit().catch(console.error);

