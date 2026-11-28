/**
 * End-to-End Automated Verification Test Suite for Reception & Front Desk – Application Settings
 *
 * Verifies full database-backed application settings functionality:
 * 1.  Unauthenticated request rejection (401 Unauthorized for GET, PUT, POST /reset)
 * 2.  Receptionist Authentication (JWT Login)
 * 3.  GET /api/v1/reception/settings (Complete 13-category response, metadata, role info)
 * 4.  Category validation (General, HospitalBranch, Workstation, Registration, Appointments,
 *     CheckInOut, Queue, Notifications, Billing, UserPreferences, Security, Branding, SystemInfo)
 * 5.  PUT /api/v1/reception/settings (Update front-desk workstation defaults)
 * 6.  PUT /api/v1/reception/settings (Update patient registration rules & duplicate validations)
 * 7.  PUT /api/v1/reception/settings (Update appointment slot durations & reminder buffers)
 * 8.  PUT /api/v1/reception/settings (Update check-in/out arrival constraints & consultation enforcement)
 * 9.  PUT /api/v1/reception/settings (Update queue prefixes, STAT emergency priority & chime)
 * 10. PUT /api/v1/reception/settings (Update notification triggers & operational subscriptions)
 * 11. PUT /api/v1/reception/settings (Update billing payment methods, receipt templates & discounts)
 * 12. PUT /api/v1/reception/settings (Update user preferences: theme, language, table density)
 * 13. Numeric bounds clamping (refreshInterval clamped to 10-300, maxDiscount clamped to 0-50)
 * 14. RBAC Guardrail: Non-admin attempt to tamper with global hospitalName or branding returns 403 Forbidden
 * 15. POST /api/v1/reception/settings/reset (Revert front-desk workstation settings to system defaults)
 * 16. AuditLog persistence verification (UPDATE_RECEPTION_SETTINGS, RESET_RECEPTION_SETTINGS)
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
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          const duration = Date.now() - t0;
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, data: parsed, duration });
          } catch {
            resolve({ status: res.statusCode, raw: body, duration });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

// ANSI formatting helpers
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;
const cyan = (s) => `\x1b[36m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;

let passedChecks = 0;
let failedChecks = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedChecks++;
    console.log(`  ${green('✔')} ${testName}`);
  } else {
    failedChecks++;
    console.error(`  ${red('✖')} ${testName} ${details ? yellow(`(${details})`) : ''}`);
  }
}

async function runTestSuite() {
  console.log(bold('\n======================================================================'));
  console.log(bold('  HMS E2E VERIFICATION: Reception & Front Desk – Application Settings'));
  console.log(bold('======================================================================\n'));

  let receptionistToken = null;

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 1: Unauthenticated Guardrails
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('--- Test Section 1: Unauthenticated Guardrails (401 Unauthorized) ---'));
  try {
    const unauthGet = await makeRequest('/api/v1/reception/settings', 'GET');
    assert(unauthGet.status === 401, 'GET /settings without token returns 401', `Status: ${unauthGet.status}`);

    const unauthPut = await makeRequest('/api/v1/reception/settings', 'PUT', { workstation: {} });
    assert(unauthPut.status === 401, 'PUT /settings without token returns 401', `Status: ${unauthPut.status}`);

    const unauthReset = await makeRequest('/api/v1/reception/settings/reset', 'POST');
    assert(unauthReset.status === 401, 'POST /settings/reset without token returns 401', `Status: ${unauthReset.status}`);
  } catch (err) {
    assert(false, 'Unauthenticated guardrails threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 2: Receptionist Authentication
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 2: Receptionist Authentication ---'));
  try {
    const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'reception@hms.com',
      password: 'Password123!',
    });

    const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
    if (loginRes.status === 200 && token) {
      receptionistToken = token;
      assert(true, 'Receptionist logged in successfully', `Email: reception@hms.com`);
    } else {
      assert(false, 'Failed to authenticate receptionist for test suite', JSON.stringify(loginRes.data));
      return;
    }
  } catch (err) {
    assert(false, 'Login request failed', err.message);
    return;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 3: GET /settings – Fetch All 13 Categories
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 3: GET /settings – 13 Settings Categories ---'));
  let initialSettings = null;
  try {
    const res = await makeRequest('/api/v1/reception/settings', 'GET', null, receptionistToken);
    assert(res.status === 200, 'GET /settings returns 200 OK', `Status: ${res.status}`);
    assert(res.data?.success === true, 'Response payload has success: true');

    const categories = res.data?.data?.categories;
    assert(Boolean(categories), 'Response includes categories object');

    // Check all 13 categories exist
    const expectedKeys = [
      'general',
      'hospitalBranch',
      'workstation',
      'patientRegistration',
      'appointments',
      'checkInOut',
      'queue',
      'notifications',
      'billing',
      'userPreferences',
      'security',
      'branding',
      'systemInfo',
    ];

    expectedKeys.forEach((key) => {
      assert(Boolean(categories[key]), `Category '${key}' is present in configuration`);
      assert(Boolean(categories[key]?.fields), `Category '${key}' has fields map`);
    });

    // Check metadata
    const metadata = res.data?.data?.metadata;
    assert(Boolean(metadata), 'Metadata object returned with response');
    assert(metadata.branchCode === 'MAIN-01', `Metadata branchCode is MAIN-01 (got: ${metadata.branchCode})`);
    assert(typeof metadata.isAdmin === 'boolean', `Metadata contains boolean isAdmin flag`);

    initialSettings = categories;
  } catch (err) {
    assert(false, 'GET /settings threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 4: PUT /settings – Workstation Operational Defaults
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 4: PUT /settings – Front-Desk Workstation Defaults ---'));
  try {
    const updatePayload = {
      workstation: {
        deskNumber: 'Desk-04 (VIP West Pavilion)',
        defaultDepartment: 'Cardiology',
        defaultDoctor: 'Dr. Sarah Jenkins',
        defaultViewTab: 'appointments',
        autoOpenTokenOnCheckIn: false,
        enableSoundAlerts: true,
        refreshIntervalSeconds: 45,
        tablePageSize: 25,
        searchMinChars: 3,
        allowQuickWalkIn: true,
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', updatePayload, receptionistToken);
    assert(putRes.status === 200, 'PUT /settings returns 200 OK');
    assert(putRes.data?.success === true, 'Update returns success: true');

    const updatedWorkstation = putRes.data?.data?.categories?.workstation?.fields;
    assert(updatedWorkstation?.deskNumber === 'Desk-04 (VIP West Pavilion)', 'Desk number updated to VIP West Pavilion');
    assert(updatedWorkstation?.defaultDepartment === 'Cardiology', 'Default department updated to Cardiology');
    assert(updatedWorkstation?.refreshIntervalSeconds === 45, 'Refresh interval updated to 45s');
    assert(updatedWorkstation?.tablePageSize === 25, 'Table page size updated to 25');
    assert(updatedWorkstation?.searchMinChars === 3, 'Search min chars updated to 3');
    assert(updatedWorkstation?.autoOpenTokenOnCheckIn === false, 'autoOpenTokenOnCheckIn updated to false');
  } catch (err) {
    assert(false, 'Workstation update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 5: PUT /settings – Patient Registration Validation Rules
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 5: PUT /settings – Patient Registration Validation Rules ---'));
  try {
    const regPayload = {
      patientRegistration: {
        requireNationalId: true,
        requireInsurance: true,
        requireEmergencyContact: true,
        requireBloodGroup: true,
        requireAddress: true,
        checkDuplicatePhone: true,
        checkDuplicateNationalId: true,
        enforceConsentConfirmation: true,
        defaultCountryCode: '+44',
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', regPayload, receptionistToken);
    assert(putRes.status === 200, 'PUT patientRegistration returns 200 OK');

    const updatedReg = putRes.data?.data?.categories?.patientRegistration?.fields;
    assert(updatedReg?.requireInsurance === true, 'requireInsurance updated to true');
    assert(updatedReg?.requireBloodGroup === true, 'requireBloodGroup updated to true');
    assert(updatedReg?.checkDuplicatePhone === true, 'checkDuplicatePhone is true');
    assert(updatedReg?.checkDuplicateNationalId === true, 'checkDuplicateNationalId is true');
    assert(updatedReg?.defaultCountryCode === '+44', 'defaultCountryCode updated to +44');
  } catch (err) {
    assert(false, 'Patient registration update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 6: PUT /settings – Appointment Scheduling Configuration
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 6: PUT /settings – Appointment Scheduling Configuration ---'));
  try {
    const aptPayload = {
      appointments: {
        defaultSlotDurationMinutes: 45,
        allowOverbooking: true,
        allowWalkInScheduling: true,
        reminderLeadHours: 48,
        cancellationNoticeHours: 4,
        autoConfirmBooking: true,
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', aptPayload, receptionistToken);
    assert(putRes.status === 200, 'PUT appointments returns 200 OK');

    const updatedApt = putRes.data?.data?.categories?.appointments?.fields;
    assert(updatedApt?.defaultSlotDurationMinutes === 45, 'defaultSlotDurationMinutes updated to 45 mins');
    assert(updatedApt?.allowOverbooking === true, 'allowOverbooking updated to true');
    assert(updatedApt?.reminderLeadHours === 48, 'reminderLeadHours updated to 48 hours');
    assert(updatedApt?.cancellationNoticeHours === 4, 'cancellationNoticeHours updated to 4 hours');
  } catch (err) {
    assert(false, 'Appointment update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 7: PUT /settings – Check-In & Check-Out Rules
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 7: PUT /settings – Check-In & Check-Out Rules ---'));
  try {
    const checkPayload = {
      checkInOut: {
        preventDuplicateCheckIn: true,
        enforceConsultationCompleteBeforeCheckOut: true,
        autoAssignQueueToken: true,
        printBadgeOnCheckIn: true,
        allowEarlyCheckInMinutes: 90,
        allowLateCheckInMinutes: 45,
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', checkPayload, receptionistToken);
    assert(putRes.status === 200, 'PUT checkInOut returns 200 OK');

    const updatedCheck = putRes.data?.data?.categories?.checkInOut?.fields;
    assert(updatedCheck?.preventDuplicateCheckIn === true, 'preventDuplicateCheckIn confirmed true');
    assert(updatedCheck?.enforceConsultationCompleteBeforeCheckOut === true, 'enforceConsultationComplete confirmed true');
    assert(updatedCheck?.printBadgeOnCheckIn === true, 'printBadgeOnCheckIn updated to true');
    assert(updatedCheck?.allowEarlyCheckInMinutes === 90, 'allowEarlyCheckInMinutes updated to 90 mins');
    assert(updatedCheck?.allowLateCheckInMinutes === 45, 'allowLateCheckInMinutes updated to 45 mins');
  } catch (err) {
    assert(false, 'CheckInOut update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 8: PUT /settings – Queue & Token Management Rules
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 8: PUT /settings – Queue & Token Configuration ---'));
  try {
    const queuePayload = {
      queue: {
        tokenPrefix: 'REG-',
        vipTokenPrefix: 'PREM-',
        emergencyTokenPrefix: 'STAT-',
        enableEmergencyPriority: true,
        autoCallNextPatient: true,
        displayWaitTimeEstimate: true,
        audioChimeOnCall: true,
        maxQueueSizePerDoctor: 75,
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', queuePayload, receptionistToken);
    assert(putRes.status === 200, 'PUT queue returns 200 OK');

    const updatedQueue = putRes.data?.data?.categories?.queue?.fields;
    assert(updatedQueue?.tokenPrefix === 'REG-', 'tokenPrefix updated to REG-');
    assert(updatedQueue?.vipTokenPrefix === 'PREM-', 'vipTokenPrefix updated to PREM-');
    assert(updatedQueue?.emergencyTokenPrefix === 'STAT-', 'emergencyTokenPrefix updated to STAT-');
    assert(updatedQueue?.enableEmergencyPriority === true, 'enableEmergencyPriority confirmed true');
    assert(updatedQueue?.autoCallNextPatient === true, 'autoCallNextPatient updated to true');
    assert(updatedQueue?.maxQueueSizePerDoctor === 75, 'maxQueueSizePerDoctor updated to 75');
  } catch (err) {
    assert(false, 'Queue update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 9: PUT /settings – Notification Triggers & Subscriptions
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 9: PUT /settings – Operational Notification Triggers ---'));
  try {
    const notifPayload = {
      notifications: {
        inAppAlerts: true,
        emailNotifications: false,
        smsCriticalAlerts: true,
        pushNotifications: true,
        alertOnPatientArrival: true,
        alertOnDoctorDelay: true,
        alertOnEmergencyAdmission: true,
        alertOnPaymentDue: false,
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', notifPayload, receptionistToken);
    assert(putRes.status === 200, 'PUT notifications returns 200 OK');

    const updatedNotif = putRes.data?.data?.categories?.notifications?.fields;
    assert(updatedNotif?.pushNotifications === true, 'pushNotifications updated to true');
    assert(updatedNotif?.alertOnEmergencyAdmission === true, 'alertOnEmergencyAdmission confirmed true');
    assert(updatedNotif?.alertOnPaymentDue === false, 'alertOnPaymentDue updated to false');
  } catch (err) {
    assert(false, 'Notification update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 10: PUT /settings – Billing Coordination Defaults
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 10: PUT /settings – Billing Coordination Defaults ---'));
  try {
    const billPayload = {
      billing: {
        defaultPaymentMethod: 'Card',
        allowDiscountCoordination: true,
        maxDiscountPercent: 20,
        requireReceiptPrint: true,
        enforceFullPaymentBeforeDischarge: true,
        receiptTemplate: 'Compact Thermal 58mm',
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', billPayload, receptionistToken);
    assert(putRes.status === 200, 'PUT billing returns 200 OK');

    const updatedBilling = putRes.data?.data?.categories?.billing?.fields;
    assert(updatedBilling?.defaultPaymentMethod === 'Card', 'defaultPaymentMethod updated to Card');
    assert(updatedBilling?.allowDiscountCoordination === true, 'allowDiscountCoordination updated to true');
    assert(updatedBilling?.maxDiscountPercent === 20, 'maxDiscountPercent updated to 20%');
    assert(updatedBilling?.receiptTemplate === 'Compact Thermal 58mm', 'receiptTemplate updated to Compact Thermal 58mm');
  } catch (err) {
    assert(false, 'Billing update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 11: PUT /settings – User Preferences Sync
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 11: PUT /settings – User Personal Preferences Sync ---'));
  try {
    const userPayload = {
      userPreferences: {
        theme: 'dark',
        language: 'es',
        tableDensity: 'compact',
        dateFormat: 'YYYY-MM-DD',
        timeFormat: '24h',
      },
    };

    const putRes = await makeRequest('/api/v1/reception/settings', 'PUT', userPayload, receptionistToken);
    assert(putRes.status === 200, 'PUT userPreferences returns 200 OK');

    const updatedPrefs = putRes.data?.data?.categories?.userPreferences?.fields;
    assert(updatedPrefs?.theme === 'dark', 'Theme updated to dark');
    assert(updatedPrefs?.language === 'es', 'Language updated to es');
    assert(updatedPrefs?.tableDensity === 'compact', 'Table density updated to compact');
    assert(updatedPrefs?.dateFormat === 'YYYY-MM-DD', 'Date format updated to YYYY-MM-DD');
    assert(updatedPrefs?.timeFormat === '24h', 'Time format updated to 24h');
  } catch (err) {
    assert(false, 'User preferences update threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 12: Numeric Clamping & Sanitization Guardrails
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 12: Numeric Clamping & Sanitization Guardrails ---'));
  try {
    const clampPayload = {
      workstation: {
        refreshIntervalSeconds: 3, // Below min 10 -> should be clamped to 10
      },
      billing: {
        maxDiscountPercent: 99, // Above max 50 -> should be clamped to 50
      },
    };

    const clampRes = await makeRequest('/api/v1/reception/settings', 'PUT', clampPayload, receptionistToken);
    assert(clampRes.status === 200, 'PUT clamped payload returns 200 OK');

    const ws = clampRes.data?.data?.categories?.workstation?.fields;
    const bill = clampRes.data?.data?.categories?.billing?.fields;
    assert(ws?.refreshIntervalSeconds === 10, 'refreshIntervalSeconds clamped to min 10s', `Got: ${ws?.refreshIntervalSeconds}`);
    assert(bill?.maxDiscountPercent === 50, 'maxDiscountPercent clamped to max 50%', `Got: ${bill?.maxDiscountPercent}`);
  } catch (err) {
    assert(false, 'Clamping test threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 13: RBAC Guardrail – Non-Admin Modifying Protected Hospital Settings
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 13: RBAC Guardrail – Protected Hospital Admin Settings ---'));
  try {
    const maliciousPayload = {
      general: {
        hospitalName: 'Unauthorized Hospital Name Change Override',
        registrationNumber: 'HACKED-REG-000',
      },
    };

    const rbacRes = await makeRequest('/api/v1/reception/settings', 'PUT', maliciousPayload, receptionistToken);
    assert(
      rbacRes.status === 403,
      'Attempt by receptionist to modify global hospitalName returns 403 Forbidden',
      `Status: ${rbacRes.status}`
    );
    assert(
      rbacRes.data?.message?.includes('Permission denied') || rbacRes.data?.message?.includes('not authorized'),
      '403 response contains clear permission denied rationale'
    );

    // Verify hospital name was not changed in backend
    const verifyGet = await makeRequest('/api/v1/reception/settings', 'GET', null, receptionistToken);
    const currName = verifyGet.data?.data?.categories?.general?.fields?.hospitalName;
    assert(currName !== 'Unauthorized Hospital Name Change Override', 'Global hospitalName remains uncompromised');
  } catch (err) {
    assert(false, 'RBAC guardrail test threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 14: POST /settings/reset – Revert to Factory Defaults
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 14: POST /settings/reset – Revert to Factory Defaults ---'));
  try {
    const resetRes = await makeRequest('/api/v1/reception/settings/reset', 'POST', {}, receptionistToken);
    assert(resetRes.status === 200, 'POST /settings/reset returns 200 OK');
    assert(resetRes.data?.success === true, 'Reset returns success: true');

    const resetWs = resetRes.data?.data?.categories?.workstation?.fields;
    const resetQueue = resetRes.data?.data?.categories?.queue?.fields;
    const resetBill = resetRes.data?.data?.categories?.billing?.fields;

    assert(resetWs?.deskNumber === 'Desk-01 (Main Lobby)', 'Desk number reverted to Desk-01 (Main Lobby)');
    assert(resetWs?.defaultDepartment === 'General Medicine', 'Department reverted to General Medicine');
    assert(resetWs?.refreshIntervalSeconds === 30, 'Refresh interval reverted to 30s');
    assert(resetQueue?.tokenPrefix === 'TK-', 'Token prefix reverted to TK-');
    assert(resetBill?.defaultPaymentMethod === 'Cash', 'Payment method reverted to Cash');
  } catch (err) {
    assert(false, 'Settings reset test threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST SECTION 15: AuditLog Persistence Verification
  // ──────────────────────────────────────────────────────────────────────────
  console.log(cyan('\n--- Test Section 15: AuditLog Persistence Verification ---'));
  try {
    const activityRes = await makeRequest('/api/v1/reception/profile/activity', 'GET', null, receptionistToken);
    assert(activityRes.status === 200, 'GET /profile/activity returns 200 OK');

    const logs = activityRes.data?.data?.activity || activityRes.data?.data || [];
    const settingsLogs = logs.filter((l) => l.action?.includes('SETTINGS') || l.module === 'settings');

    assert(settingsLogs.length > 0, `Audit logs capture settings actions (found ${settingsLogs.length} entries)`);
    const hasUpdate = settingsLogs.some((l) => l.action === 'UPDATE_RECEPTION_SETTINGS');
    const hasReset = settingsLogs.some((l) => l.action === 'RESET_RECEPTION_SETTINGS');

    assert(hasUpdate, 'Audit trail contains UPDATE_RECEPTION_SETTINGS event');
    assert(hasReset, 'Audit trail contains RESET_RECEPTION_SETTINGS event');
  } catch (err) {
    assert(false, 'Audit log check threw an error', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ──────────────────────────────────────────────────────────────────────────
  console.log(bold('\n======================================================================'));
  console.log(bold(`  TEST SUITE COMPLETE: ${green(`${passedChecks} Passed`)}, ${failedChecks > 0 ? red(`${failedChecks} Failed`) : '0 Failed'}`));
  console.log(bold('======================================================================\n'));

  if (failedChecks > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error(red('Fatal error running settings E2E test suite:'), err);
  process.exit(1);
});
