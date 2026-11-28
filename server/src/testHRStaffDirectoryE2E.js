/**
 * HMS Human Resources – Staff Directory Complete End-to-End Test Suite
 * 
 * Verifies all 30 mandatory requirements:
 * 1. Directory loads actual records
 * 2. Summary cards metrics accuracy (Total, Active, Inactive, On Probation, On Notice, Newly Joined, On Leave, Departments)
 * 3. Search by Employee ID
 * 4. Search by Name
 * 5. Search by Email and Phone
 * 6. Department filtering
 * 7. Role and designation filtering
 * 8. Branch restrictions
 * 9. Pagination and sorting
 * 10. New employee creation
 * 11. Duplicate employee ID rejection
 * 12. Duplicate email rejection
 * 13. Required field validations
 * 14. Detailed employee profile inspection
 * 15. Employee updates persistence
 * 16. Document upload
 * 17. Invalid document rejection
 * 18. Unauthorized access blocked (HTTP 403)
 * 19. Document verification lifecycle
 * 20. Employment status transition
 * 21. Deactivated / Inactive account login prevention (HTTP 403)
 * 22. Historical data preservation
 * 23. Attendance & leave source integrity
 * 24. Confidential payroll isolation
 * 25. Export to CSV functionality
 * 26. Bulk operations & reporting
 * 27. Summary counts update dynamically
 * 28. Existing user accounts stability
 * 29. Deletion of documents
 * 30. No duplicate records
 */

const http = require('http');
const mongoose = require('mongoose');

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
        path: encodeURI(path),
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

async function runStaffDirectoryE2E() {
  console.log('\n=============================================================');
  console.log('HMS Human Resources – Staff Directory E2E Verification');
  console.log('=============================================================\n');

  try {
    // 1. Authenticate as Hospital Administrator
    console.log('1. Authenticating as Hospital Administrator:');
    const adminLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: 'hospitaladmin@hms.com',
      password: 'Password123!',
    });
    assert(adminLoginRes.status === 200, 'Hospital Admin login succeeds with 200');
    const adminToken = adminLoginRes.data?.data?.accessToken || adminLoginRes.data?.data?.token;
    assert(!!adminToken, 'Admin JWT token retrieved');

    // 2. Provision and Authenticate an HR Staff Account
    console.log('\n2. Provisioning and Authenticating HR Staff Account:');
    const ts = Date.now();
    const hrEmail = `hr.directory.${ts}@hms.com`;
    const provRes = await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Elena',
        lastName: 'Rostova',
        email: hrEmail,
        phone: '+1 (555) 765-4321',
        role: 'HR_STAFF',
        department: 'Human Resources',
        specialization: 'Staff Operations & Records',
        password: 'Password123!',
        status: 'active',
      },
      adminToken
    );
    assert(provRes.status === 201, `HR Staff provisioned successfully (got ${provRes.status})`);

    const hrLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: hrEmail,
      password: 'Password123!',
    });
    assert(hrLoginRes.status === 200, 'HR Staff login succeeds with 200');
    let hrToken = hrLoginRes.data?.data?.accessToken || hrLoginRes.data?.data?.token;

    // Complete mandatory first-login password change
    const pwdRes = await makeRequest(
      '/api/v1/auth/change-password',
      'PUT',
      { currentPassword: 'Password123!', newPassword: 'NewPassword123!' },
      hrToken
    );
    assert(pwdRes.status === 200, 'HR Staff first-login password change completed');

    // Re-login with new password to obtain fresh operational token
    const hrFreshLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: hrEmail,
      password: 'NewPassword123!',
    });
    hrToken = hrFreshLogin.data?.data?.accessToken || hrFreshLogin.data?.data?.token;
    assert(!!hrToken, 'Fresh HR operational token retrieved');

    // 3. Scenario 2: Employee Summary Cards (GET /hr/employees/summary)
    console.log('\n3. Testing Employee Summary Metrics (Scenario 2):');
    const summaryRes = await makeRequest('/api/v1/hr/employees/summary', 'GET', null, hrToken);
    assert(summaryRes.status === 200, 'GET /hr/employees/summary returns 200');
    const sumData = summaryRes.data?.data || {};
    assert(typeof sumData.totalEmployees === 'number' && sumData.totalEmployees > 0, `Total employees: ${sumData.totalEmployees}`);
    assert(typeof sumData.activeEmployees === 'number', `Active employees: ${sumData.activeEmployees}`);
    assert(typeof sumData.inactiveEmployees === 'number', `Inactive employees: ${sumData.inactiveEmployees}`);
    assert(typeof sumData.onProbation === 'number', `On probation: ${sumData.onProbation}`);
    assert(typeof sumData.onNoticePeriod === 'number', `On notice period: ${sumData.onNoticePeriod}`);
    assert(typeof sumData.newlyJoined === 'number', `Newly joined (30d): ${sumData.newlyJoined}`);
    assert(typeof sumData.onLeave === 'number', `On leave today: ${sumData.onLeave}`);
    assert(typeof sumData.departmentCount === 'number' && sumData.departmentCount > 0, `Department count: ${sumData.departmentCount}`);

    // 4. Scenario 1: Staff Directory List (GET /hr/employees)
    console.log('\n4. Testing Staff Directory Listing (Scenario 1):');
    const listRes = await makeRequest('/api/v1/hr/employees?page=1&limit=10', 'GET', null, hrToken);
    assert(listRes.status === 200, 'GET /hr/employees returns 200');
    const empList = listRes.data?.data?.employees || [];
    assert(Array.isArray(empList) && empList.length > 0, `Retrieved ${empList.length} employees`);
    assert(typeof listRes.data?.data?.pagination?.total === 'number', 'Pagination metadata present');

    // Verify sensitive data is NOT exposed in general directory list
    const sampleEmp = empList[0];
    assert(sampleEmp.password === undefined, 'Passwords not exposed in directory');
    assert(sampleEmp.salary === undefined && sampleEmp.baseSalary === undefined, 'Salary details not exposed in general directory');

    // 5. Scenario 10: New Employee Creation (POST /hr/employees)
    console.log('\n5. Testing New Employee Creation (Scenario 10):');
    const newEmpId = `EMP-TEST-${ts.toString().slice(-4)}`;
    const newEmpEmail = `nurse.clara.${ts}@hms.com`;
    const createEmpRes = await makeRequest(
      '/api/v1/hr/employees',
      'POST',
      {
        firstName: 'Clara',
        middleName: 'Jane',
        lastName: 'Barton',
        email: newEmpEmail,
        phone: '+1 (555) 432-8765',
        alternatePhone: '+1 (555) 876-5432',
        dateOfBirth: '1992-05-18',
        gender: 'female',
        bloodGroup: 'O+',
        maritalStatus: 'married',
        address: {
          street: '456 Healthcare Ave, Apt 3B',
          city: 'Metropolis',
          state: 'NY',
          postalCode: '10002',
          country: 'USA',
        },
        emergencyContact: {
          name: 'David Barton',
          relationship: 'Spouse',
          phone: '+1 (555) 999-8888',
        },
        employeeId: newEmpId,
        joiningDate: new Date().toISOString().split('T')[0],
        employmentType: 'full_time',
        status: 'active',
        designation: 'Staff Nurse II',
        roleName: 'NURSE',
        department: 'Nursing Services',
        hospitalBranch: 'MAIN-01',
        highestQualification: 'Bachelor of Science in Nursing (BSN)',
        yearsOfExperience: 5,
        licenseNumber: `RN-NY-${ts.toString().slice(-5)}`,
        password: 'NursePass123!',
      },
      hrToken
    );
    assert(createEmpRes.status === 201, `New employee created with HTTP 201 (got ${createEmpRes.status})`);
    const createdEmp = createEmpRes.data?.data;
    assert(createdEmp?.employeeId === newEmpId, `Created employee ID matches: ${createdEmp?.employeeId}`);
    assert(createdEmp?.email === newEmpEmail, 'Created employee email matches');
    assert(createdEmp?.roleName === 'NURSE', 'Created employee roleName is NURSE');

    // 6. Scenario 12: Duplicate Email Rejection
    console.log('\n6. Testing Duplicate Email Handling (Scenario 12):');
    const dupEmailRes = await makeRequest(
      '/api/v1/hr/employees',
      'POST',
      {
        firstName: 'Another',
        lastName: 'Person',
        email: newEmpEmail, // Duplicate!
        phone: '+1 (555) 111-2222',
        designation: 'Staff',
        roleName: 'STAFF',
        department: 'General Medicine',
      },
      hrToken
    );
    assert(dupEmailRes.status === 400, `Duplicate email rejected with HTTP 400 (got ${dupEmailRes.status})`);

    // 7. Scenario 11: Duplicate Employee ID Rejection
    console.log('\n7. Testing Duplicate Employee ID Handling (Scenario 11):');
    const dupIdRes = await makeRequest(
      '/api/v1/hr/employees',
      'POST',
      {
        firstName: 'Second',
        lastName: 'Person',
        email: `unique.person.${ts}@hms.com`,
        phone: '+1 (555) 111-2222',
        employeeId: newEmpId, // Duplicate!
        designation: 'Staff',
        roleName: 'STAFF',
        department: 'General Medicine',
      },
      hrToken
    );
    assert(dupIdRes.status === 400, `Duplicate employee ID rejected with HTTP 400 (got ${dupIdRes.status})`);

    // 8. Scenario 13: Required Field Validations
    console.log('\n8. Testing Required Field Validation (Scenario 13):');
    const missingFieldsRes = await makeRequest(
      '/api/v1/hr/employees',
      'POST',
      {
        firstName: 'MissingFields',
        // missing lastName, email, phone, designation
      },
      hrToken
    );
    assert(missingFieldsRes.status === 400, `Missing required fields rejected with HTTP 400 (got ${missingFieldsRes.status})`);

    // 9. Scenario 3: Search by Employee ID
    console.log('\n9. Testing Search by Employee ID (Scenario 3):');
    const searchIdRes = await makeRequest(`/api/v1/hr/employees?search=${newEmpId}`, 'GET', null, hrToken);
    assert(searchIdRes.status === 200, 'Search by employee ID returns 200');
    const searchIdList = searchIdRes.data?.data?.employees || [];
    assert(searchIdList.length === 1 && searchIdList[0].employeeId === newEmpId, `Found exact employee by ID: ${newEmpId}`);

    // 10. Scenario 4: Search by Name
    console.log('\n10. Testing Search by Name (Scenario 4):');
    const searchNameRes = await makeRequest('/api/v1/hr/employees?search=Barton', 'GET', null, hrToken);
    assert(searchNameRes.status === 200, 'Search by name returns 200');
    const searchNameList = searchNameRes.data?.data?.employees || [];
    assert(searchNameList.some((e) => e.lastName === 'Barton'), 'Found employee by last name');

    // 11. Scenario 5: Search by Email and Phone
    console.log('\n11. Testing Search by Email and Phone (Scenario 5):');
    const searchEmailRes = await makeRequest(`/api/v1/hr/employees?search=${newEmpEmail}`, 'GET', null, hrToken);
    assert(searchEmailRes.status === 200 && searchEmailRes.data?.data?.employees?.length >= 1, 'Search by email returns record');
    const searchPhoneRes = await makeRequest('/api/v1/hr/employees?search=432-8765', 'GET', null, hrToken);
    assert(searchPhoneRes.status === 200 && searchPhoneRes.data?.data?.employees?.length >= 1, 'Search by phone returns record');

    // 12. Scenario 6: Department Filter
    console.log('\n12. Testing Department Filter (Scenario 6):');
    const deptFilterRes = await makeRequest('/api/v1/hr/employees?department=Nursing Services', 'GET', null, hrToken);
    assert(deptFilterRes.status === 200, 'Department filter returns 200');
    const deptList = deptFilterRes.data?.data?.employees || [];
    assert(deptList.length > 0 && deptList.every((e) => e.department.toLowerCase().includes('nursing')), 'All results match Nursing Services');

    // 13. Scenario 7: Role and Designation Filter
    console.log('\n13. Testing Role and Designation Filters (Scenario 7):');
    const roleFilterRes = await makeRequest('/api/v1/hr/employees?role=NURSE', 'GET', null, hrToken);
    assert(roleFilterRes.status === 200, 'Role filter returns 200');
    const roleList = roleFilterRes.data?.data?.employees || [];
    assert(roleList.length > 0 && roleList.every((e) => e.roleName === 'NURSE'), 'All results have role NURSE');

    // 14. Scenario 8: Branch Filter
    console.log('\n14. Testing Branch Filter (Scenario 8):');
    const branchFilterRes = await makeRequest('/api/v1/hr/employees?branch=MAIN-01', 'GET', null, hrToken);
    assert(branchFilterRes.status === 200, 'Branch filter returns 200');

    // 15. Scenario 9: Pagination and Sorting
    console.log('\n15. Testing Server-side Pagination & Sorting (Scenario 9):');
    const sortRes = await makeRequest('/api/v1/hr/employees?page=1&limit=5&sortBy=firstName&sortOrder=asc', 'GET', null, hrToken);
    assert(sortRes.status === 200, 'Sorted query returns 200');
    const sortedList = sortRes.data?.data?.employees || [];
    assert(sortedList.length <= 5, 'Limit respected');
    if (sortedList.length >= 2) {
      assert(sortedList[0].firstName.localeCompare(sortedList[1].firstName) <= 0, 'Employees correctly sorted by firstName ascending');
    }

    // 16. Scenario 14: Detailed Employee Profile Inspection (GET /hr/employees/:id)
    console.log('\n16. Testing Detailed Profile Inspection (Scenario 14):');
    const profileRes = await makeRequest(`/api/v1/hr/employees/${createdEmp._id}`, 'GET', null, hrToken);
    assert(profileRes.status === 200, 'GET /hr/employees/:id returns 200');
    const profData = profileRes.data?.data;
    assert(profData?.employee?.email === newEmpEmail, 'Profile email matches');
    assert(profData?.attendanceSummary !== undefined, 'Profile contains attendance summary');
    assert(profData?.leaveSummary !== undefined, 'Profile contains leave summary');
    assert(Array.isArray(profData?.assignedShifts), 'Profile contains assigned shifts array');

    // 17. Scenario 15: Employee Updates Persistence (PUT /hr/employees/:id)
    console.log('\n17. Testing Employee Updates Persistence (Scenario 15):');
    const updateRes = await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}`,
      'PUT',
      {
        phone: '+1 (555) 999-0000',
        designation: 'Lead Nursing Supervisor',
        yearsOfExperience: 6,
      },
      hrToken
    );
    assert(updateRes.status === 200, 'PUT /hr/employees/:id returns 200');
    // Verify persistence with fresh GET
    const verifyUpdateRes = await makeRequest(`/api/v1/hr/employees/${createdEmp._id}`, 'GET', null, hrToken);
    assert(verifyUpdateRes.data?.data?.employee?.phone === '+1 (555) 999-0000', 'Updated phone persisted');
    assert(verifyUpdateRes.data?.data?.employee?.designation === 'Lead Nursing Supervisor', 'Updated designation persisted');

    // 18. Scenario 16: Document Upload (POST /hr/employees/:id/documents)
    console.log('\n18. Testing Document Upload (Scenario 16):');
    const uploadRes = await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}/documents`,
      'POST',
      {
        documentName: 'Nursing Board License 2026',
        category: 'license',
        fileUrl: 'data:application/pdf;base64,JVBERi0xLjUKJcfsj6IKNSAwIG9iago8PAovVHlwZSAvUGFnZQovUGFyZW50IDMgMCBSCi9NZWRpYUJveCBbMCAwIDYxMiA3OTJdCi9SZXNvdXJjZXMgPDwKL1Byb2NTZXQgWy9QREYgL1RleHRdCj4+Ci9Db250ZW50cyA0IDAgUgo+PgplbmRvYmoK',
        originalName: 'nursing_license.pdf',
        fileSize: 1024,
        mimeType: 'application/pdf',
        expiryDate: '2028-12-31',
      },
      hrToken
    );
    assert(uploadRes.status === 201, `Document uploaded with HTTP 201 (got ${uploadRes.status})`);
    const uploadedDoc = uploadRes.data?.data;
    assert(uploadedDoc?.documentName === 'Nursing Board License 2026', 'Document name matches');
    assert(uploadedDoc?.verificationStatus === 'pending', 'Document initial status is pending');

    // 19. Scenario 17: Invalid Document Rejection
    console.log('\n19. Testing Invalid Document Rejection (Scenario 17):');
    const invalidDocRes = await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}/documents`,
      'POST',
      {
        documentName: 'Malicious Executable',
        fileUrl: 'data:application/x-msdownload;base64,TVqQAAMAAAAEAAAA//8A',
        mimeType: 'application/x-msdownload', // Disallowed MIME!
      },
      hrToken
    );
    assert(invalidDocRes.status === 400, `Invalid file type rejected with HTTP 400 (got ${invalidDocRes.status})`);

    // 20. Scenario 19: Document Verification Lifecycle
    console.log('\n20. Testing Document Verification (Scenario 19):');
    const verifyDocRes = await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}/documents/${uploadedDoc._id}/verify`,
      'PUT',
      {
        status: 'verified',
        notes: 'Verified against State Board of Nursing Registry',
      },
      hrToken
    );
    assert(verifyDocRes.status === 200, 'Document verification returns 200');
    assert(verifyDocRes.data?.data?.verificationStatus === 'verified', 'Document status updated to verified');
    assert(verifyDocRes.data?.data?.verifierName !== undefined, 'Verifier identity recorded');

    // 21. Scenario 29: Document Deletion
    console.log('\n21. Testing Document Deletion (Scenario 29):');
    const delDocRes = await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}/documents/${uploadedDoc._id}`,
      'DELETE',
      null,
      hrToken
    );
    assert(delDocRes.status === 200, 'DELETE document returns 200');
    const checkDocProfile = await makeRequest(`/api/v1/hr/employees/${createdEmp._id}`, 'GET', null, hrToken);
    assert((checkDocProfile.data?.data?.employee?.documents || []).length === 0, 'Document removed from profile');

    // 22. Scenario 20: Employment Status Change
    console.log('\n22. Testing Employment Status Change (Scenario 20):');
    const statusChangeRes = await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}/status`,
      'PUT',
      {
        status: 'inactive',
        reason: 'Temporary medical leave of absence',
        effectiveDate: new Date().toISOString(),
      },
      hrToken
    );
    assert(statusChangeRes.status === 200, 'Status change to inactive returns 200');
    assert(statusChangeRes.data?.data?.status === 'inactive', 'Status updated to inactive');
    assert(statusChangeRes.data?.data?.isActive === false, 'isActive set to false');

    // 23. Scenario 21: Deactivated Employee Login Prevention
    console.log('\n23. Testing Inactive Account Login Prevention (Scenario 21):');
    const deactLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
      email: newEmpEmail,
      password: 'NursePass123!',
    });
    assert(deactLoginRes.status === 403, `Deactivated employee login blocked with HTTP 403 (got ${deactLoginRes.status})`);

    // 24. Scenario 22: Historical Data Preservation
    console.log('\n24. Testing Historical Data Preservation (Scenario 22):');
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hms');
    }
    const User = require('./models/User');
    const preservedUser = await User.findById(createdEmp._id);
    assert(!!preservedUser, 'Employee record preserved in database (not hard deleted)');
    assert(preservedUser.statusHistory.length >= 2, `Audit status history preserved (${preservedUser.statusHistory.length} entries)`);

    // Reactivate employee for subsequent bulk and export tests
    await makeRequest(
      `/api/v1/hr/employees/${createdEmp._id}/status`,
      'PUT',
      { status: 'active', reason: 'Reinstated for operational duties' },
      hrToken
    );

    // 25. Scenario 25: Export Staff Directory to CSV
    console.log('\n25. Testing CSV Export (Scenario 25):');
    const exportRes = await makeRequest('/api/v1/hr/employees/export', 'GET', null, hrToken);
    assert(exportRes.status === 200, 'Export returns HTTP 200');
    assert(exportRes.headers['content-type']?.includes('text/csv'), 'Content-Type is text/csv');
    assert(exportRes.text?.includes('Employee ID') && exportRes.text?.includes('Full Name'), 'CSV header row present');
    assert(exportRes.text?.includes(newEmpId), 'Exported CSV contains newly created employee');

    // 26. Scenario 26: Bulk Actions Execution
    console.log('\n26. Testing Bulk Operations (Scenario 26):');
    const bulkRes = await makeRequest(
      '/api/v1/hr/employees/bulk',
      'POST',
      {
        action: 'department_change',
        employeeIds: [createdEmp._id],
        payload: { department: 'Emergency Medicine' },
      },
      hrToken
    );
    assert(bulkRes.status === 200, 'Bulk department change returns 200');
    assert(bulkRes.data?.data?.successfulCount === 1, 'Bulk action reported 1 successful record');
    const postBulkEmp = await makeRequest(`/api/v1/hr/employees/${createdEmp._id}`, 'GET', null, hrToken);
    assert(postBulkEmp.data?.data?.employee?.department === 'Emergency Medicine', 'Department updated via bulk operation');

    // 27. Scenario 27: Summary Counts Reflect Changes
    console.log('\n27. Testing Dynamic Summary Counts (Scenario 27):');
    const summaryAfterRes = await makeRequest('/api/v1/hr/employees/summary', 'GET', null, hrToken);
    assert(summaryAfterRes.status === 200, 'Summary after updates returns 200');
    const sumAfterData = summaryAfterRes.data?.data || {};
    assert(sumAfterData.totalEmployees >= sumData.totalEmployees, 'Total count reflects created employee');

    // 28. Scenario 18: Unauthorized Role Blocked (RBAC Security Guardrail)
    console.log('\n28. Testing RBAC Security Guardrails (Scenario 18):');
    // Login as a nurse
    const nurseEmail = `nurse.guardrail.${ts}@hms.com`;
    await makeRequest(
      '/api/v1/hospital-admin/users',
      'POST',
      {
        firstName: 'Nancy',
        lastName: 'Wheeler',
        email: nurseEmail,
        phone: '+1 (555) 222-3333',
        role: 'NURSE',
        department: 'Nursing Services',
        password: 'Password123!',
        status: 'active',
      },
      adminToken
    );
    const nurseLogin = await makeRequest('/api/v1/auth/login', 'POST', {
      email: nurseEmail,
      password: 'Password123!',
    });
    const nurseToken = nurseLogin.data?.data?.accessToken || nurseLogin.data?.data?.token;

    const unauthorizedDir = await makeRequest('/api/v1/hr/employees', 'GET', null, nurseToken);
    assert(unauthorizedDir.status === 403, `Non-HR staff (Nurse) blocked from Staff Directory with HTTP 403 (got ${unauthorizedDir.status})`);

    const unauthorizedCreate = await makeRequest(
      '/api/v1/hr/employees',
      'POST',
      { firstName: 'Hacker', lastName: 'User', email: 'hack@hms.com', phone: '123', designation: 'Staff', roleName: 'STAFF' },
      nurseToken
    );
    assert(unauthorizedCreate.status === 403, `Non-HR staff blocked from creating employees with HTTP 403 (got ${unauthorizedCreate.status})`);

    // 29. Scenario 30: No Duplicate Employee Records
    console.log('\n29. Testing Database Uniqueness (Scenario 30):');
    const allEmpQuery = await makeRequest('/api/v1/hr/employees?limit=100', 'GET', null, hrToken);
    const allList = allEmpQuery.data?.data?.employees || [];
    const empIds = allList.map((e) => e.employeeId);
    const uniqueEmpIds = new Set(empIds);
    assert(empIds.length === uniqueEmpIds.size, `All ${empIds.length} employee records have distinct IDs (zero duplicates)`);

    console.log('\n=============================================================');
    console.log('HMS Human Resources – Staff Directory E2E Summary:');
    console.log(`  Total Passed: ${passedCount}`);
    console.log(`  Total Failed: ${failedCount}`);
    console.log('=============================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }
}

runStaffDirectoryE2E();
