const mongoose = require('mongoose');
const http = require('http');
const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const app = require('./app');

let server;
let serverPort;

function makeRequest(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const dataString = body ? JSON.stringify(body) : '';
    const reqHeaders = { ...headers };
    if (body) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(dataString);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: serverPort,
        path: reqPath,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let resData = '';
        res.on('data', (chunk) => {
          resData += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = resData ? JSON.parse(resData) : null;
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, raw: resData });
          } catch (e) {
            resolve({ status: res.statusCode, headers: res.headers, data: null, raw: resData });
          }
        });
      }
    );

    req.on('error', reject);
    if (body) {
      req.write(dataString);
    }
    req.end();
  });
}

async function runDashboardMetricsVerification() {
  console.log('\n=== RUNNING PHARMACY DASHBOARD METRICS VERIFICATION ===\n');
  await connectDB();

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      serverPort = server.address().port;
      console.log(`[INFO] Metrics test server running on port ${serverPort}`);
      resolve();
    });
  });

  try {
    let pharmacistRole = await Role.findOne({ name: 'pharmacist' });
    if (!pharmacistRole) {
      pharmacistRole = await Role.create({
        name: 'pharmacist',
        description: 'Pharmacist with full pharmacy dispensary access',
        permissions: ['pharmacy:read', 'pharmacy:write', 'pharmacy:admin']
      });
    }

    const testEmail = `pharmacist.metrics.${Date.now()}@hms.local`;
    const password = 'Password123!';
    const user = await User.create({
      firstName: 'Chief',
      lastName: 'Pharmacist',
      email: testEmail,
      password: password,
      role: pharmacistRole._id,
      roleName: 'pharmacist',
      approvalStatus: 'approved',
      status: 'active',
      department: 'Pharmacy',
      isActive: true,
      emailVerified: true
    });

    const loginRes = await makeRequest('POST', '/api/v1/auth/login', {
      email: testEmail,
      password: password
    });

    const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token || loginRes.data?.token;
    if (!token) {
      throw new Error('Failed to obtain auth token: ' + JSON.stringify(loginRes.data));
    }
    console.log('[PASS] Authenticated pharmacist user created and logged in.');

    const res = await makeRequest('GET', '/api/v1/pharmacy/dashboard', null, {
      Authorization: `Bearer ${token}`
    });

    if (res.status !== 200) {
      throw new Error(`Expected 200 but got ${res.status}: ${res.raw}`);
    }
    console.log('[PASS] GET /api/v1/pharmacy/dashboard returned 200 OK');

    const data = res.data.data;
    if (!data) {
      throw new Error('Missing data object in response');
    }

    const kpis = data.kpis;
    console.log('\n--- KPI Metrics ---');
    console.log('Total Medicines:', kpis.totalMedicines);
    console.log('Low Stock Medicines:', kpis.lowStockMedicines);
    console.log('Near Expiry Batches (<30d):', kpis.nearExpiryBatches);
    console.log('Expired Batches:', kpis.expiredBatches);
    console.log("Today's Sales (INR):", kpis.todaySales);
    console.log("Today's Dispensing Activity:", kpis.todayDispensing);

    if (typeof kpis.totalMedicines !== 'number') throw new Error('totalMedicines is not a number');
    if (typeof kpis.lowStockMedicines !== 'number') throw new Error('lowStockMedicines is not a number');
    if (typeof kpis.nearExpiryBatches !== 'number') throw new Error('nearExpiryBatches is not a number');
    if (typeof kpis.expiredBatches !== 'number') throw new Error('expiredBatches is not a number');
    if (typeof kpis.todaySales !== 'number') throw new Error('todaySales is not a number');
    if (typeof kpis.todayDispensing !== 'number') throw new Error('todayDispensing is not a number');
    console.log('[PASS] All 6 KPIs exist and have numeric types.');

    const health = data.inventoryHealth;
    console.log('\n--- Inventory Health ---');
    console.log('In Stock:', health.inStockMedicines);
    console.log('Low Stock:', health.lowStockMedicines);
    console.log('Out of Stock:', health.outOfStockMedicines);
    console.log('Total Stock Units:', health.totalStockUnits);
    if (typeof health.inStockMedicines !== 'number' || typeof health.outOfStockMedicines !== 'number') {
      throw new Error('inventoryHealth counts are invalid');
    }
    console.log('[PASS] Inventory Health structure validated.');

    const fin = data.financialSummary;
    console.log('\n--- Financial Summary ---');
    console.log('Currency:', fin.currency);
    console.log("Today's Sales:", fin.todaySales);
    console.log('7-Day Sales:', fin.sevenDaySales);
    console.log('Completed Sales Count:', fin.completedSalesCount);
    console.log('Pending Bills Count:', fin.pendingBillsCount);
    console.log('Purchase Orders Count:', fin.purchaseOrdersCount);
    console.log('Total Purchase Orders Amount:', fin.totalPOAmount);

    if (fin.currency !== 'INR') throw new Error('Expected currency to be INR');
    console.log('[PASS] Financial Summary validated with INR currency.');

    console.log('\n--- Operational Alerts & Activity ---');
    console.log(`Low Stock Alerts count: ${data.lowStockAlerts.length}`);
    console.log(`Expiry Alerts count: ${data.expiryAlerts.length}`);
    console.log(`Recent Activity count: ${data.recentActivity.length}`);

    await User.deleteOne({ _id: user._id });

    console.log('\n============================================================');
    console.log('ALL DASHBOARD METRICS TESTS PASSED SUCCESSFULLY (0 FAILURES)');
    console.log('============================================================\n');

  } finally {
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runDashboardMetricsVerification().catch((err) => {
  console.error('[FAIL] Error:', err);
  process.exit(1);
});
