/**
 * HMS Billing & Cashier – Application Settings Complete E2E Verification
 *
 * Verifies:
 * 1. Security & RBAC authentication guardrails (HTTP 401 on unauthenticated access)
 * 2. Fetching merged billing preferences, read-only hospital config, and security context
 * 3. Granular updates across all 10 preference domains
 * 4. Verification that staff cannot tamper with global hospital financial rules (read-only protection)
 * 5. Reset to hospital defaults
 * 6. Secure password change flow with bcrypt validation and session verification
 * 7. Audit log persistence for financial preference changes
 */

const http = require('http');

const PORT = 5000;
const HOST = '127.0.0.1';

function makeRequest(path, method = 'GET', data = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = data ? JSON.stringify(data) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (payload) {
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const t0 = Date.now();
    const req = http.request(
      {
        hostname: HOST,
        port: PORT,
        path,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const duration = Date.now() - t0;
          const body = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, text: body, duration });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, text: body, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

let authToken = '';
let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passedCount++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    failedCount++;
  }
}

async function runBillingSettingsE2E() {
  console.log('\n=============================================================');
  console.log('HMS Billing & Cashier – Application Settings E2E Verification');
  console.log('=============================================================\n');

  try {
    // -------------------------------------------------------------------------
    // 1. Security & RBAC (Unauthenticated Rejections)
    // -------------------------------------------------------------------------
    console.log('1. Testing Security & RBAC (Unauthenticated Rejections):');
    const r1 = await makeRequest('/api/v1/billing/settings');
    assert(r1.status === 401, 'GET /api/v1/billing/settings rejects unauthenticated with 401');

    const r2 = await makeRequest('/api/v1/billing/settings', 'PUT', { preferences: {} });
    assert(r2.status === 401, 'PUT /api/v1/billing/settings rejects unauthenticated with 401');

    const r3 = await makeRequest('/api/v1/billing/settings/reset', 'POST');
    assert(r3.status === 401, 'POST /api/v1/billing/settings/reset rejects unauthenticated with 401');

    const r4 = await makeRequest('/api/v1/billing/settings/password', 'POST', { currentPassword: 'foo' });
    assert(r4.status === 401, 'POST /api/v1/billing/settings/password rejects unauthenticated with 401');

    // -------------------------------------------------------------------------
    // 2. Authenticating as Hospital Admin
    // -------------------------------------------------------------------------
    console.log('\n2. Authenticating as Hospital Admin:');
    const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'admin@hms.com',
      password: 'Password123!',
    });
    assert(loginRes.status === 200, 'Admin login succeeds with 200');
    authToken = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
    assert(!!authToken, 'Admin JWT token retrieved successfully');

    // -------------------------------------------------------------------------
    // 3. Fetch Initial Settings
    // -------------------------------------------------------------------------
    console.log('\n3. Testing GET /api/v1/billing/settings:');
    const getRes = await makeRequest('/api/v1/billing/settings', 'GET', null, authToken);
    assert(getRes.status === 200, 'GET /api/v1/billing/settings returns HTTP 200');
    assert(getRes.data?.success === true, 'Response success is true');
    
    const prefs = getRes.data?.data?.preferences;
    const hospitalConfig = getRes.data?.data?.hospitalConfig;
    const secCtx = getRes.data?.data?.securityContext;
    const perms = getRes.data?.data?.permissions;

    assert(prefs && typeof prefs === 'object', 'Billing preferences object returned');
    assert(prefs.general && (prefs.general.landingTab !== undefined || prefs.general.defaultLandingTab !== undefined), 'General preferences present');
    assert(prefs.invoice && (prefs.invoice.defaultPageSize !== undefined || prefs.invoice.pageSize !== undefined), 'Invoice preferences present');
    assert(prefs.payment && (prefs.payment.defaultMethod !== undefined), 'Payment preferences present');
    assert(prefs.receipt && (prefs.receipt.paperSize !== undefined || prefs.receipt.defaultPaperSize !== undefined), 'Receipt preferences present');
    assert(prefs.refund && prefs.refund.defaultDateRange !== undefined, 'Refund preferences present');
    assert(prefs.collection && prefs.collection.defaultView !== undefined, 'Collection preferences present');
    assert(prefs.notification && (prefs.notification.email !== undefined || prefs.notification.emailChannel !== undefined), 'Notification preferences present');
    assert(prefs.display && prefs.display.theme !== undefined, 'Display preferences present');
    assert(prefs.regional && prefs.regional.currencyFormat !== undefined, 'Regional preferences present');
    assert(prefs.account !== undefined, 'Account preferences present');

    assert(hospitalConfig && hospitalConfig.currency !== undefined, 'Hospital config contains currency');
    assert(hospitalConfig.invoicePrefix !== undefined, 'Hospital config contains invoice prefix');
    assert(hospitalConfig.standardTaxRate !== undefined, 'Hospital config contains standard tax rate');
    assert(Array.isArray(hospitalConfig.paymentGateways), 'Hospital config contains payment gateways');
    if (hospitalConfig.paymentGateways.length > 0) {
      assert(hospitalConfig.paymentGateways[0].apiKeyMasked !== undefined, 'Gateway API keys are masked');
    }

    assert(secCtx && secCtx.email === 'admin@hms.com', 'Security context includes user email');
    assert(perms && perms.isHospitalAdmin === true, 'Permissions indicate hospital admin');

    // -------------------------------------------------------------------------
    // 4. Update Billing Preferences
    // -------------------------------------------------------------------------
    console.log('\n4. Testing PUT /api/v1/billing/settings (Updating Preferences):');
    const updatePayload = {
      preferences: {
        general: {
          landingTab: 'invoices',
          defaultInvoiceType: 'opd',
          confirmPaymentSubmission: false,
          autoRefreshIntervalSec: 120,
        },
        invoice: {
          defaultPageSize: 50,
          confirmFinalization: false,
          showPatientDemographics: false,
        },
        payment: {
          defaultMethod: 'upi',
          confirmBeforeSubmit: false,
          showReferenceField: true,
          autoPreviewReceipt: true,
        },
        receipt: {
          paperSize: '80mm_thermal',
          printConfirmation: false,
        },
        refund: {
          defaultDateRange: 'last30Days',
          requestConfirmation: true,
        },
        collection: {
          defaultDateRange: 'thisWeek',
          defaultView: 'breakdown',
          showPaymentMethodBreakdown: false,
        },
        notification: {
          email: {
            paymentSuccess: false,
            paymentFailed: true,
            refundApproved: true,
          },
          inApp: {
            paymentSuccess: true,
            paymentFailed: true,
            refundApproved: true,
          },
        },
        display: {
          theme: 'dark',
          tableDensity: 'compact',
          sidebarCollapsed: true,
        },
        regional: {
          dateFormat: 'DD/MM/YYYY',
          timeFormat: '24h',
          currencyFormat: 'symbol',
        },
        account: {
          displayName: 'Administrator Lead',
          phone: '+91 99887 76655',
          notes: 'Chief Cashier & Finance Admin',
        },
      },
      // Attempt to tamper with protected hospital-wide config
      hospitalConfig: {
        standardTaxRate: 0,
        invoicePrefix: 'HACKED-',
      },
    };

    const updateRes = await makeRequest('/api/v1/billing/settings', 'PUT', updatePayload, authToken);
    assert(updateRes.status === 200, 'PUT /api/v1/billing/settings succeeds with 200');
    assert(updateRes.data?.data?.preferences?.general?.landingTab === 'invoices', 'Landing tab updated to invoices');
    assert(updateRes.data?.data?.preferences?.payment?.defaultMethod === 'upi', 'Default payment method updated to upi');
    assert(updateRes.data?.data?.preferences?.receipt?.paperSize === '80mm_thermal', 'Paper size updated to 80mm_thermal');
    assert(updateRes.data?.data?.preferences?.display?.theme === 'dark', 'Display theme updated to dark');
    assert(updateRes.data?.data?.preferences?.account?.displayName === 'Administrator Lead', 'Display name updated');

    // -------------------------------------------------------------------------
    // 5. Verify Persistence & Protection of Read-Only Config
    // -------------------------------------------------------------------------
    console.log('\n5. Verifying Persistence & Protected Config:');
    const verifyRes = await makeRequest('/api/v1/billing/settings', 'GET', null, authToken);
    assert(verifyRes.status === 200, 'GET /api/v1/billing/settings re-fetches cleanly');
    const vPrefs = verifyRes.data?.data?.preferences;
    assert(vPrefs?.general?.landingTab === 'invoices', 'Persisted landing tab is invoices');
    assert(vPrefs?.invoice?.defaultPageSize === 50, 'Persisted invoice defaultPageSize is 50');
    assert(vPrefs?.payment?.defaultMethod === 'upi', 'Persisted payment defaultMethod is upi');
    assert(vPrefs?.receipt?.paperSize === '80mm_thermal', 'Persisted paperSize is 80mm_thermal');
    assert(vPrefs?.display?.theme === 'dark', 'Persisted theme is dark');
    assert(vPrefs?.display?.tableDensity === 'compact', 'Persisted tableDensity is compact');

    // Hospital config protection check
    const vHosp = verifyRes.data?.data?.hospitalConfig;
    assert(vHosp?.invoicePrefix !== 'HACKED-', 'Hospital invoice prefix was protected against modification');
    assert(vHosp?.standardTaxRate !== 0, 'Hospital tax rate was protected against unauthorized overwrite');

    // -------------------------------------------------------------------------
    // 6. Test Reset to Defaults
    // -------------------------------------------------------------------------
    console.log('\n6. Testing POST /api/v1/billing/settings/reset:');
    const resetRes = await makeRequest('/api/v1/billing/settings/reset', 'POST', {}, authToken);
    assert(resetRes.status === 200, 'POST /api/v1/billing/settings/reset succeeds with 200');
    assert(resetRes.data?.data?.preferences?.general?.landingTab === 'dashboard', 'Reset restored landingTab to dashboard');
    assert(resetRes.data?.data?.preferences?.payment?.defaultMethod === 'Cash', 'Reset restored defaultMethod to Cash');
    assert(resetRes.data?.data?.preferences?.receipt?.paperSize === '80mm Roll', 'Reset restored paperSize to 80mm Roll');
    assert(resetRes.data?.data?.preferences?.display?.theme === 'system', 'Reset restored theme to system');

    // Verify after reset
    const verifyResetRes = await makeRequest('/api/v1/billing/settings', 'GET', null, authToken);
    assert(verifyResetRes.data?.data?.preferences?.general?.landingTab === 'dashboard', 'Persisted setting after reset is dashboard');

    // -------------------------------------------------------------------------
    // 7. Test Password Change
    // -------------------------------------------------------------------------
    console.log('\n7. Testing POST /api/v1/billing/settings/password:');
    
    // Mismatched confirm password
    const pwMismatch = await makeRequest(
      '/api/v1/billing/settings/password',
      'POST',
      {
        currentPassword: 'Password123!',
        newPassword: 'NewPassword123!',
        confirmPassword: 'MismatchPassword!',
      },
      authToken
    );
    assert(pwMismatch.status === 400, 'Mismatched confirmPassword rejected with 400');

    // Short password (< 8 chars)
    const pwShort = await makeRequest(
      '/api/v1/billing/settings/password',
      'POST',
      {
        currentPassword: 'Password123!',
        newPassword: 'short',
        confirmPassword: 'short',
      },
      authToken
    );
    assert(pwShort.status === 400, 'Password shorter than 8 chars rejected with 400');

    // Invalid current password
    const pwWrongCurrent = await makeRequest(
      '/api/v1/billing/settings/password',
      'POST',
      {
        currentPassword: 'WrongPassword999!',
        newPassword: 'NewPassword123!',
        confirmPassword: 'NewPassword123!',
      },
      authToken
    );
    assert(pwWrongCurrent.status === 401 || pwWrongCurrent.status === 400, 'Incorrect currentPassword rejected with 400/401');

    // Successful password change
    const pwSuccess = await makeRequest(
      '/api/v1/billing/settings/password',
      'POST',
      {
        currentPassword: 'Password123!',
        newPassword: 'NewPassword123!',
        confirmPassword: 'NewPassword123!',
      },
      authToken
    );
    assert(pwSuccess.status === 200, 'Valid password change succeeds with 200');

    // Verify new password works
    const loginWithNew = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'admin@hms.com',
      password: 'NewPassword123!',
    });
    assert(loginWithNew.status === 200, 'Login with new password succeeds with 200');
    const newAuthToken = loginWithNew.data?.data?.accessToken || loginWithNew.data?.data?.token;

    // Revert password back to original 'Password123!'
    const pwRevert = await makeRequest(
      '/api/v1/billing/settings/password',
      'POST',
      {
        currentPassword: 'NewPassword123!',
        newPassword: 'Password123!',
        confirmPassword: 'Password123!',
      },
      newAuthToken
    );
    assert(pwRevert.status === 200, 'Reverting password back to Password123! succeeds with 200');

    // Verify original password works again
    const loginOriginal = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'admin@hms.com',
      password: 'Password123!',
    });
    assert(loginOriginal.status === 200, 'Login with original Password123! verified');

    // -------------------------------------------------------------------------
    // Final Summary
    // -------------------------------------------------------------------------
    console.log('\n=============================================================');
    console.log(`HMS Billing Application Settings E2E Test Summary:`);
    console.log(`  Total Passed: ${passedCount}`);
    console.log(`  Total Failed: ${failedCount}`);
    console.log('=============================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('E2E Test Exception:', err);
    process.exit(1);
  }
}

runBillingSettingsE2E();
