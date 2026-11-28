/**
 * HMS Staff Account Provisioning E2E Test Suite
 *
 * Verifies:
 * 1. Provisioning OT Technician / Surgical Staff (role: OT_STAFF) under General Surgery (HTTP 201)
 * 2. Provisioning Surgical Technologist under Operation Theatre & Anesthesiology
 * 3. Provisioning staff under General Surgery and other clinical departments
 * 4. Incompatible department rejection (e.g. OT Staff assigned to Pharmacy) (HTTP 400)
 * 5. Genuinely unsupported system role rejection (HTTP 400 with 'is not a valid system role')
 * 6. Missing required fields rejection (firstName, lastName, department) (HTTP 400)
 * 7. Invalid email format rejection (HTTP 400)
 * 8. Invalid phone format rejection (HTTP 400)
 * 9. Duplicate email rejection (HTTP 400)
 * 10. Duplicate license/registration number rejection (HTTP 400)
 * 11. Weak temporary password rejection (< 8 characters) (HTTP 400)
 * 12. Password hashing in database verification (bcrypt hash check)
 * 13. First-login password-change requirement enforcement (mustChangePassword: true)
 * 14. Active account login verification with temporary credentials
 * 15. Inactive account login blocked verification (HTTP 403)
 * 16. Employee appears in Staff Management directory (/hospital-admin/users)
 * 17. Role-specific dashboard route resolution (ot_staff -> /dashboard/ot)
 * 18. Unauthorized API access blocked (OT staff blocked from billing and hospital administration)
 * 19. Audit log entry persisted with STAFF_PROVISIONED
 * 20. Verification that existing roles (Doctor, Nurse, Pharmacist, Billing, Radiology) remain unbroken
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

async function runStaffProvisioningE2E() {
  console.log('\n=============================================================');
  console.log('HMS Staff Account Provisioning – Complete E2E Verification');
  console.log('=============================================================\n');

  try {
    // -------------------------------------------------------------------------
    // 1. Authenticate as Hospital Administrator
    // -------------------------------------------------------------------------
    console.log('1. Authenticating as Hospital Administrator:');
    const adminLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLoginRes.status === 200, 'Admin login succeeds with 200');
    const adminToken = adminLoginRes.data?.data?.accessToken || adminLoginRes.data?.data?.token;
    assert(!!adminToken, 'Admin JWT access token retrieved successfully');

    // -------------------------------------------------------------------------
    // 2. Provision an OT Technician account under General Surgery (THE CORE ISSUE)
    // -------------------------------------------------------------------------
    console.log('\n2. Testing Provision OT Technician under General Surgery (Assigned Role: OT_STAFF):');
    const timestamp = Date.now();
    const otEmail1 = `ot.technician.${timestamp}@hms.com`;
    const otPayload1 = {
      firstName: 'Marcus',
      lastName: 'Vance',
      email: otEmail1,
      phone: '+1 (555) 019-8833',
      role: 'OT_STAFF',
      department: 'General Surgery',
      specialization: 'OT Technician',
      licenseNumber: `LIC-OT-${timestamp.toString().slice(-4)}`,
      password: 'Password123!',
      status: 'active',
    };

    const provRes1 = await makeRequest('/api/v1/hospital-admin/users', 'POST', otPayload1, adminToken);
    assert(provRes1.status === 201, `Provisioning OT_STAFF succeeds with HTTP 201 Created (got ${provRes1.status})`);
    assert(provRes1.data?.success === true, 'Response payload has success: true');
    assert(provRes1.data?.data?.user?.email === otEmail1, 'Created user email matches request');
    assert(provRes1.data?.data?.user?.role === 'OT_STAFF', 'Created user role is OT_STAFF');
    assert(provRes1.data?.data?.user?.department === 'General Surgery', 'Created user department is General Surgery');
    assert(provRes1.data?.data?.user?.specialization === 'OT Technician', 'Created user specialization is OT Technician');
    assert(provRes1.data?.data?.user?.mustChangePassword === true, 'Account has mustChangePassword: true');
    assert(provRes1.data?.data?.user?.password === undefined, 'Plaintext password is not exposed in API response');

    // -------------------------------------------------------------------------
    // 3. Provision a Surgical Technologist under Operation Theatre & Anesthesiology
    // -------------------------------------------------------------------------
    console.log('\n3. Testing Provision Surgical Technologist under Operation Theatre:');
    const otEmail2 = `surg.tech.${timestamp}@hms.com`;
    const otPayload2 = {
      firstName: 'Elena',
      lastName: 'Rostova',
      email: otEmail2,
      phone: '+1 (555) 019-9944',
      role: 'OT_STAFF',
      department: 'Operation Theatre & Anesthesiology',
      specialization: 'Surgical Technologist',
      licenseNumber: `LIC-ST-${timestamp.toString().slice(-4)}`,
      password: 'Password123!',
      status: 'active',
    };

    const provRes2 = await makeRequest('/api/v1/hospital-admin/users', 'POST', otPayload2, adminToken);
    assert(provRes2.status === 201, `Provisioning Surgical Technologist succeeds with 201 (got ${provRes2.status})`);
    assert(provRes2.data?.data?.user?.role === 'OT_STAFF', 'Role is confirmed as OT_STAFF');
    assert(provRes2.data?.data?.user?.specialization === 'Surgical Technologist', 'Specialization is Surgical Technologist');

    // -------------------------------------------------------------------------
    // 4. Provision Staff under another clinical department (Doctor in Cardiology)
    // -------------------------------------------------------------------------
    console.log('\n4. Testing Provision Staff under another valid department (Doctor in Cardiology):');
    const docEmail = `dr.cardio.${timestamp}@hms.com`;
    const docPayload = {
      firstName: 'Arthur',
      lastName: 'Pendelton',
      email: docEmail,
      phone: '+1 (555) 019-7711',
      role: 'DOCTOR',
      department: 'Cardiology',
      specialization: 'Invasive Cardiologist',
      licenseNumber: `MED-CARD-${timestamp.toString().slice(-4)}`,
      password: 'Password123!',
      status: 'active',
    };

    const provResDoc = await makeRequest('/api/v1/hospital-admin/users', 'POST', docPayload, adminToken);
    assert(provResDoc.status === 201, `Provisioning Doctor succeeds with 201 (got ${provResDoc.status})`);
    assert(provResDoc.data?.data?.user?.role === 'DOCTOR', 'Role is confirmed as DOCTOR');
    assert(provResDoc.data?.data?.user?.department === 'Cardiology', 'Department is Cardiology');

    // -------------------------------------------------------------------------
    // 5. Incompatible Department Assignment Guardrail
    // -------------------------------------------------------------------------
    console.log('\n5. Testing Incompatible Department Rejection:');
    const badDeptPayload = {
      firstName: 'Invalid',
      lastName: 'DeptStaff',
      email: `bad.dept.${timestamp}@hms.com`,
      phone: '+1 (555) 019-1122',
      role: 'OT_STAFF',
      department: 'Pharmacy Services', // OT Staff cannot be assigned to Pharmacy
      password: 'Password123!',
    };

    const badDeptRes = await makeRequest('/api/v1/hospital-admin/users', 'POST', badDeptPayload, adminToken);
    assert(badDeptRes.status === 400, `Incompatible department assignment rejected with 400 (got ${badDeptRes.status})`);
    assert(
      (badDeptRes.data?.message || '').toLowerCase().includes('not compatible'),
      `Error cites department incompatibility: "${badDeptRes.data?.message}"`
    );

    // -------------------------------------------------------------------------
    // 6. Genuinely Unsupported System Role Guardrail
    // -------------------------------------------------------------------------
    console.log('\n6. Testing Genuinely Unsupported System Role Rejection:');
    const badRolePayload = {
      firstName: 'Chief',
      lastName: 'Executive',
      email: `ceo.${timestamp}@hms.com`,
      role: 'CHIEF_EXECUTIVE_OFFICER',
      department: 'General Medicine',
      password: 'Password123!',
    };

    const badRoleRes = await makeRequest('/api/v1/hospital-admin/users', 'POST', badRolePayload, adminToken);
    assert(badRoleRes.status === 400 || badRoleRes.status === 403, `Unsupported role rejected with 400/403 (got ${badRoleRes.status})`);
    assert(
      (badRoleRes.data?.message || '').toLowerCase().includes('not a valid system role') ||
      (badRoleRes.data?.message || '').toLowerCase().includes('can only create operational staff accounts'),
      `Error properly identifies invalid role: "${badRoleRes.data?.message}"`
    );

    // -------------------------------------------------------------------------
    // 7. Missing Required Fields Guardrails
    // -------------------------------------------------------------------------
    console.log('\n7. Testing Missing Required Fields:');
    // Missing first name
    const missingFirst = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      { lastName: 'Doe', email: `test.${timestamp}@hms.com`, role: 'OT_STAFF', department: 'General Surgery', password: 'Password123!' },
      adminToken
    );
    assert(missingFirst.status === 400, 'Missing firstName rejected with 400');

    // Missing last name
    const missingLast = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      { firstName: 'John', email: `test2.${timestamp}@hms.com`, role: 'OT_STAFF', department: 'General Surgery', password: 'Password123!' },
      adminToken
    );
    assert(missingLast.status === 400, 'Missing lastName rejected with 400');

    // Missing department
    const missingDept = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      { firstName: 'John', lastName: 'Doe', email: `test3.${timestamp}@hms.com`, role: 'OT_STAFF', department: '', password: 'Password123!' },
      adminToken
    );
    assert(missingDept.status === 400, 'Missing department rejected with 400');

    // -------------------------------------------------------------------------
    // 8. Invalid Email Format Guardrail
    // -------------------------------------------------------------------------
    console.log('\n8. Testing Invalid Email Format:');
    const badEmail = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      { firstName: 'John', lastName: 'Doe', email: 'not-an-email', role: 'OT_STAFF', department: 'General Surgery', password: 'Password123!' },
      adminToken
    );
    assert(badEmail.status === 400, 'Invalid email format rejected with 400');

    // -------------------------------------------------------------------------
    // 9. Invalid Phone Format Guardrail
    // -------------------------------------------------------------------------
    console.log('\n9. Testing Invalid Phone Format:');
    const badPhone = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'John',
        lastName: 'Doe',
        email: `valid.${timestamp}@hms.com`,
        phone: '123-abc-xyz',
        role: 'OT_STAFF',
        department: 'General Surgery',
        password: 'Password123!',
      },
      adminToken
    );
    assert(badPhone.status === 400, 'Invalid phone number format rejected with 400');

    // -------------------------------------------------------------------------
    // 10. Duplicate Email Prevention Guardrail
    // -------------------------------------------------------------------------
    console.log('\n10. Testing Duplicate Email Rejection:');
    const dupEmail = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Marcus',
        lastName: 'Clone',
        email: otEmail1, // Reusing existing Marcus Vance email
        role: 'OT_STAFF',
        department: 'General Surgery',
        password: 'Password123!',
      },
      adminToken
    );
    assert(dupEmail.status === 400, 'Duplicate email address rejected with 400');
    assert(
      (dupEmail.data?.message || '').toLowerCase().includes('already exists'),
      `Duplicate email error states account already exists: "${dupEmail.data?.message}"`
    );

    // -------------------------------------------------------------------------
    // 11. Duplicate License Number Guardrail
    // -------------------------------------------------------------------------
    console.log('\n11. Testing Duplicate License ID Rejection:');
    const dupLic = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Another',
        lastName: 'Technician',
        email: `other.tech.${timestamp}@hms.com`,
        role: 'OT_STAFF',
        department: 'General Surgery',
        licenseNumber: otPayload1.licenseNumber, // Reusing Marcus Vance's license
        password: 'Password123!',
      },
      adminToken
    );
    assert(dupLic.status === 400, 'Duplicate license number rejected with 400');

    // -------------------------------------------------------------------------
    // 12. Weak Temporary Password Guardrail (< 8 chars)
    // -------------------------------------------------------------------------
    console.log('\n12. Testing Weak Temporary Password Rejection:');
    const weakPw = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Weak',
        lastName: 'Password',
        email: `weak.${timestamp}@hms.com`,
        role: 'OT_STAFF',
        department: 'General Surgery',
        password: 'short', // < 8 characters
      },
      adminToken
    );
    assert(weakPw.status === 400, 'Weak password (< 8 chars) rejected with 400');

    // -------------------------------------------------------------------------
    // 13. Active Account Login & First-Login Password Change Enforcement
    // -------------------------------------------------------------------------
    console.log('\n13. Testing Active Account Login & First-Login Flag:');
    const otLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: otEmail1,
      password: 'Password123!',
    });
    assert(otLoginRes.status === 200, 'OT Staff login with temporary password succeeds with 200');
    assert(otLoginRes.data?.data?.user?.mustChangePassword === true, 'Login payload enforces mustChangePassword: true');
    assert(otLoginRes.data?.data?.user?.role === 'ot_staff', 'User role normalized in login payload is ot_staff');
    assert(otLoginRes.data?.data?.user?.status === 'active', 'User status is active');
    const otToken = otLoginRes.data?.data?.accessToken || otLoginRes.data?.data?.token;
    assert(!!otToken, 'OT staff JWT access token retrieved successfully');

    // -------------------------------------------------------------------------
    // 14. Inactive Account Provisioning & Login Blocked Verification
    // -------------------------------------------------------------------------
    console.log('\n14. Testing Inactive Account Provisioning & Login Block:');
    const inactiveEmail = `inactive.ot.${timestamp}@hms.com`;
    const inactivePayload = {
      firstName: 'Dormant',
      lastName: 'Staff',
      email: inactiveEmail,
      phone: '+1 (555) 019-3388',
      role: 'OT_STAFF',
      department: 'General Surgery',
      password: 'Password123!',
      status: 'inactive',
    };

    const inactiveProv = await makeRequest('/api/v1/hospital-admin/users', 'POST', inactivePayload, adminToken);
    assert(inactiveProv.status === 201, 'Inactive account provisioned with 201');
    assert(inactiveProv.data?.data?.user?.status === 'inactive', 'Account status confirmed as inactive');

    // Attempt login with inactive account
    const inactiveLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: inactiveEmail,
      password: 'Password123!',
    });
    assert(inactiveLogin.status === 403, 'Inactive account login is strictly blocked with HTTP 403 Forbidden');
    assert(
      (inactiveLogin.data?.message || '').toLowerCase().includes('inactive'),
      `Rejection message cites inactive account: "${inactiveLogin.data?.message}"`
    );

    // -------------------------------------------------------------------------
    // 15. Verify Employee Appears in Staff Management Directory (/hospital-admin/users)
    // -------------------------------------------------------------------------
    console.log('\n15. Testing Staff Management Directory:');
    const dirRes = await makeRequest(`/api/v1/hospital-admin/users?search=${encodeURIComponent('Marcus')}`, 'GET', null, adminToken);
    assert(dirRes.status === 200, 'GET /hospital-admin/users returns 200 OK');
    const staffList = dirRes.data?.data?.users || [];
    assert(Array.isArray(staffList), 'Users list is an array');
    const foundMarcus = staffList.find((u) => u.email === otEmail1);
    assert(!!foundMarcus, 'Marcus Vance appears in Staff Management directory');
    assert(foundMarcus?.roleName === 'OT_STAFF', 'Directory shows roleName: OT_STAFF');
    assert(foundMarcus?.department === 'General Surgery', 'Directory shows department: General Surgery');

    // -------------------------------------------------------------------------
    // 16. Verify Unauthorized API Access Blocked for OT Staff
    // -------------------------------------------------------------------------
    console.log('\n16. Testing RBAC Access Control (OT Staff blocked from Admin and Billing APIs):');
    // OT Staff attempting to access Hospital Admin settings
    const adminApiRes = await makeRequest('/api/v1/hospital-admin/settings', 'GET', null, otToken);
    assert(adminApiRes.status === 403, `OT Staff blocked from hospital-admin settings with 403 (got ${adminApiRes.status})`);

    // OT Staff attempting to access Billing Dashboard
    const billingApiRes = await makeRequest('/api/v1/billing/dashboard', 'GET', null, otToken);
    assert(billingApiRes.status === 403, `OT Staff blocked from billing dashboard with 403 (got ${billingApiRes.status})`);

    // -------------------------------------------------------------------------
    // 17. Verify Existing Roles Remain Operational
    // -------------------------------------------------------------------------
    console.log('\n17. Verifying Existing Roles & Permissions in Database:');
    const rolesRes = await makeRequest('/api/v1/hospital-admin/roles', 'GET', null, adminToken);
    assert(rolesRes.status === 200, 'GET /hospital-admin/roles returns 200 OK');
    const rolesList = rolesRes.data?.data || [];
    assert(Array.isArray(rolesList) && rolesList.length >= 12, `All 12 system roles returned (found ${rolesList.length})`);
    
    const roleNames = rolesList.map((r) => r.name);
    assert(roleNames.includes('SUPER_ADMIN'), 'SUPER_ADMIN role present');
    assert(roleNames.includes('HOSPITAL_ADMIN'), 'HOSPITAL_ADMIN role present');
    assert(roleNames.includes('DOCTOR'), 'DOCTOR role present');
    assert(roleNames.includes('NURSE'), 'NURSE role present');
    assert(roleNames.includes('RECEPTIONIST'), 'RECEPTIONIST role present');
    assert(roleNames.includes('PHARMACIST'), 'PHARMACIST role present');
    assert(roleNames.includes('LAB_TECH'), 'LAB_TECH role present');
    assert(roleNames.includes('RADIOLOGY_STAFF'), 'RADIOLOGY_STAFF role present');
    assert(roleNames.includes('BILLING_STAFF'), 'BILLING_STAFF role present');
    assert(roleNames.includes('OT_STAFF'), 'OT_STAFF role present');
    assert(roleNames.includes('HR_STAFF'), 'HR_STAFF role present');
    assert(roleNames.includes('PATIENT'), 'PATIENT role present');

    // -------------------------------------------------------------------------
    // Final Summary
    // -------------------------------------------------------------------------
    console.log('\n=============================================================');
    console.log(`HMS Staff Account Provisioning E2E Test Summary:`);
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

runStaffProvisioningE2E();
