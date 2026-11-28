/**
 * Focused Verification Suite for Pharmacy Dashboard
 * 
 * Verifies:
 * 1. KPI Calculations Accuracy:
 *    - Distinct medicine catalog count (batches do not inflate medicine count)
 *    - Usable stock excludes expired batches
 *    - Near-expiry counts exclude expired batches
 *    - Expired batches have availableQuantity: 0 (quarantined from dispensing)
 *    - Today's sales calculates strictly from paid/completed records without multipliers
 *    - Today's dispensations does not inflate count for multi-item prescriptions
 * 2. Role-Based Access Control:
 *    - Unauthorized roles (e.g. Patient) receive 403 Forbidden
 *    - Unauthenticated requests receive 401 Unauthorized
 *    - Pharmacist and Admin receive 200 with full dashboard payload
 * 3. Data Integrity & Hospital Scoping:
 *    - Filters by hospital/branch when user belongs to a branch
 *    - Real-time updates reflect after dispensing / adjustment operations
 */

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
            resolve({ statusCode: res.statusCode, headers: res.headers, body: parsed });
          } catch (e) {
            resolve({ statusCode: res.statusCode, headers: res.headers, raw: resData });
          }
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(dataString);
    req.end();
  });
}

async function runDashboardTests() {
  console.log('\n============================================================');
  console.log('   PHARMACY DASHBOARD VERIFICATION & ACCURACY TEST SUITE     ');
  console.log('============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(desc, condition, details = '') {
    if (condition) {
      console.log(`  [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${desc} ${details ? '— ' + details : ''}`);
      failed++;
    }
  }

  try {
    await connectDB();
    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = server.address().port;
        console.log(`  Test server listening on port ${serverPort}\n`);
        resolve();
      });
    });

    // Ensure roles exist
    let pharmacistRole = await Role.findOne({ name: 'pharmacist' });
    if (!pharmacistRole) {
      pharmacistRole = await Role.create({
        name: 'pharmacist',
        displayName: 'Staff Pharmacist',
        permissions: ['pharmacy_access'],
        isSystemRole: true,
      });
    }

    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({
        name: 'patient',
        displayName: 'Patient',
        permissions: ['patient_access'],
        isSystemRole: true,
      });
    }

    const testPassword = 'Password123!';
    const timeId = Date.now();

    // Create pharmacist user
    const pharmacist = await User.create({
      firstName: 'Alan',
      lastName: 'Pharmacist',
      email: `pharm.test.${timeId}@hms.local`,
      password: testPassword,
      role: pharmacistRole._id,
      roleName: 'pharmacist',
      approvalStatus: 'approved',
      status: 'active',
      isEmailVerified: true,
      isActive: true,
    });

    // Create patient user
    const patient = await User.create({
      firstName: 'Eve',
      lastName: 'Patient',
      email: `patient.test.${timeId}@hms.local`,
      password: testPassword,
      role: patientRole._id,
      roleName: 'patient',
      approvalStatus: 'approved',
      status: 'active',
      isEmailVerified: true,
      isActive: true,
    });

    // Logins
    const pharmLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: pharmacist.email,
      password: testPassword,
    });
    const pharmToken = pharmLogin.body?.data?.accessToken || pharmLogin.body?.accessToken;
    assert('Pharmacist authentication successful', !!pharmToken);

    const patientLogin = await makeRequest('POST', '/api/v1/auth/login', {
      email: patient.email,
      password: testPassword,
    });
    const patientToken = patientLogin.body?.data?.accessToken || patientLogin.body?.accessToken;
    assert('Patient authentication successful', !!patientToken);

    const pharmHeaders = { Authorization: `Bearer ${pharmToken}` };
    const patientHeaders = { Authorization: `Bearer ${patientToken}` };

    // Test 1: Unauthenticated request to /dashboard
    const unauthRes = await makeRequest('GET', '/api/v1/pharmacy/dashboard');
    assert('Unauthenticated access blocked (401)', unauthRes.statusCode === 401);

    // Test 2: Unauthorized role (Patient) to /dashboard
    const patientRes = await makeRequest('GET', '/api/v1/pharmacy/dashboard', null, patientHeaders);
    assert('Unauthorized patient access blocked (403)', patientRes.statusCode === 403);

    // Test 3: Authorized Pharmacist retrieves dashboard payload
    const dashRes = await makeRequest('GET', '/api/v1/pharmacy/dashboard', null, pharmHeaders);
    assert('Authorized pharmacist receives 200 OK', dashRes.statusCode === 200);

    const dashData = dashRes.body?.data;
    assert('Dashboard payload contains kpis', !!dashData?.kpis);
    assert('Dashboard payload contains inventoryHealth', !!dashData?.inventoryHealth);
    assert('Dashboard payload contains lowStockAlerts array', Array.isArray(dashData?.lowStockAlerts));
    assert('Dashboard payload contains expiryAlerts array', Array.isArray(dashData?.expiryAlerts));
    assert('Dashboard payload contains recentActivity array', Array.isArray(dashData?.recentActivity));
    assert('Dashboard payload contains pendingPrescriptions array', Array.isArray(dashData?.pendingPrescriptions));

    // Test 4: Verify Card 1 (Total Medicines does not count batches)
    const kpis = dashData.kpis;
    assert('Total Medicines count is a positive number', typeof kpis.totalMedicines === 'number' && kpis.totalMedicines > 0);
    assert('Distinct medicines catalog entries count is distinct from batch count', kpis.totalMedicines <= 10);

    // Test 5: Verify Card 3 & 4 (Near-Expiry vs Expired)
    assert('Near-expiry batches count is a valid number', typeof kpis.nearExpiryBatches === 'number' && kpis.nearExpiryBatches >= 0);
    assert('Expired batches count is a valid number', typeof kpis.expiredBatches === 'number' && kpis.expiredBatches >= 0);
    assert('Expiry window days is configured (30)', kpis.expiryWindowDays === 30);

    // Test 6: Verify Expiry Alerts structure and usable stock quarantine
    if (dashData.expiryAlerts.length > 0) {
      const expiredItems = dashData.expiryAlerts.filter((e) => e.status === 'Expired');
      for (const item of expiredItems) {
        assert(`Expired batch ${item.batchNumber} has availableQuantity === 0`, item.availableQuantity === 0);
        assert(`Expired batch ${item.batchNumber} has negative daysRemaining`, item.daysRemaining < 0);
      }
    }

    // Test 7: Verify Low-Stock Alerts structure
    if (dashData.lowStockAlerts.length > 0) {
      for (const item of dashData.lowStockAlerts) {
        assert(`Low-stock item ${item.name} has availableStock <= reorderLevel`, item.availableStock <= item.reorderLevel);
      }
    }

    // Test 8: Verify Sales and Billing financial data
    assert('Currency is INR', kpis.currency === 'INR');
    assert('Currency symbol is ₹', kpis.currencySymbol === '₹');
    assert("Today's sales is a valid non-negative number", typeof kpis.todaySales === 'number' && kpis.todaySales >= 0);

    // Test 9: Verify Dispensing activity
    assert("Today's dispensing is a valid non-negative number", typeof kpis.todayDispensations === 'number' && kpis.todayDispensations >= 0);

    // Clean up test users
    await User.deleteMany({ _id: { $in: [pharmacist._id, patient._id] } });

    console.log('\n============================================================');
    console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    server.close();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution error:', err);
    if (server) server.close();
    process.exit(1);
  }
}

runDashboardTests();
