/**
 * End-to-End Automated Verification Test Suite for Reception & Front Desk – My Profile
 * 
 * Verifies all profile workflows against running MongoDB & Express backend:
 * 1.  Receptionist Authentication (JWT Login)
 * 2.  Unauthenticated request rejection (401 Unauthorized)
 * 3.  GET /api/v1/reception/profile (Full Profile Schema, Professional info, Completion Score)
 * 4.  PUT /api/v1/reception/profile (Personal Details & Address Update)
 * 5.  RBAC Privilege Escalation Guardrail (Attempting role/email modification is ignored/rejected)
 * 6.  Input Validation Guardrails (Empty first name, invalid future DOB, short phone)
 * 7.  POST /api/v1/reception/profile/photo (Profile photo upload with multipart)
 * 8.  DELETE /api/v1/reception/profile/photo (Remove photo & restore default avatar)
 * 9.  POST /api/v1/reception/profile/documents (Upload employee document with category)
 * 10. DELETE /api/v1/reception/profile/documents/:id (Delete employee document)
 * 11. GET /api/v1/reception/profile/work-summary (Duty schedule, hours, leave balances)
 * 12. PUT /api/v1/reception/change-password (Current password validation, length check, change & revert)
 * 13. POST /api/v1/reception/profile/revoke-other-sessions (Session revocation)
 * 14. GET & PUT /api/v1/reception/notifications/preferences (Notification preferences sync)
 * 15. GET /api/v1/reception/profile/activity (Real-time AuditLog timeline verification)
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

function makeMultipartRequest(path, method, boundary, bodyBuffer, token = null) {
  return new Promise((resolve, reject) => {
    const headers = {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': bodyBuffer.length,
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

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
          try {
            const parsed = JSON.parse(body);
            resolve({ status: res.statusCode, data: parsed });
          } catch {
            resolve({ status: res.statusCode, raw: body });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.write(bodyBuffer);
    req.end();
  });
}

let passedTests = 0;
function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function runTest(condition, testName) {
  assert(condition, testName);
  passedTests++;
  console.log(`  ✅ [PASS] ${testName}`);
}

async function runTestSuite() {
  console.log('\n=============================================================');
  console.log('HMS Reception & Front Desk – My Profile E2E Verification');
  console.log('=============================================================\n');

  // 1. Authenticate as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, `Login response status is 200 (took ${loginRes.duration}ms)`);
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token;
  runTest(Boolean(token), 'JWT Token successfully obtained');

  // 2. Unauthenticated request protection (401 Unauthorized)
  console.log('\n2. Security & RBAC Protection:');
  const unauthRes = await makeRequest('/api/v1/reception/profile');
  runTest(unauthRes.status === 401, 'Unauthenticated request correctly returns HTTP 401 Unauthorized');

  // 3. GET /api/v1/reception/profile
  console.log('\n3. Fetching Reception Profile Schema & Work Details:');
  const profileRes = await makeRequest('/api/v1/reception/profile', 'GET', null, token);
  runTest(profileRes.status === 200, 'GET /profile returns 200 OK');
  const profile = profileRes.data?.data?.profile || profileRes.data?.profile;
  runTest(Boolean(profile), 'Profile payload is present');
  runTest(profile.email === 'reception@hms.com', `Profile email is reception@hms.com (${profile?.email})`);
  runTest(profile.roleName === 'RECEPTIONIST', `Role is confirmed as RECEPTIONIST (${profile?.roleName})`);
  runTest(Boolean(profile.employeeId), `Employee ID is populated (${profile?.employeeId})`);
  runTest(profile.hospitalBranch === 'MAIN-01', `Assigned Branch is MAIN-01 (${profile?.hospitalBranch})`);
  runTest(Boolean(profile.designation), `Job designation is present: "${profile?.designation}"`);
  runTest(Boolean(profile.department), `Department is present: "${profile?.department}"`);
  runTest(Boolean(profile.deskLocation), `Desk location station is present: "${profile?.deskLocation}"`);
  runTest(typeof profile.completionPercentage === 'number', `Profile completion score is ${profile?.completionPercentage}%`);
  runTest(Array.isArray(profile.documents), 'Documents is an array');

  // 4. PUT /api/v1/reception/profile (Update permitted personal details)
  console.log('\n4. Updating Permitted Personal & Contact Details:');
  const updatePayload = {
    firstName: 'Marcus',
    middleName: 'Alexander',
    lastName: 'Vance',
    phone: '+18005550102',
    alternatePhone: '+18005550199',
    dateOfBirth: '1990-05-15',
    gender: 'male',
    bloodGroup: 'O+',
    address: {
      street: '450 Mercy Hospital Way',
      line2: 'Staff Suite 12B',
      city: 'Springfield',
      state: 'IL',
      postalCode: '62701',
      country: 'USA',
    },
    emergencyContact: {
      name: 'Sarah Vance',
      relation: 'Spouse',
      phone: '+18005550198',
      alternatePhone: '+18005550197',
    },
    identification: {
      type: 'National ID',
      number: 'NAT-IL-9847291',
    },
  };

  const updateRes = await makeRequest('/api/v1/reception/profile', 'PUT', updatePayload, token);
  runTest(updateRes.status === 200, 'PUT /profile returns 200 OK');
  const updatedData = updateRes.data?.data;
  runTest(updatedData?.firstName === 'Marcus', 'First name updated to Marcus');
  runTest(updatedData?.middleName === 'Alexander', 'Middle name updated to Alexander');
  runTest(updatedData?.lastName === 'Vance', 'Last name updated to Vance');
  runTest(updatedData?.phone === '+18005550102', 'Phone updated');
  runTest(updatedData?.bloodGroup === 'O+', 'Blood group updated to O+');
  runTest(updatedData?.address?.city === 'Springfield', 'Address city updated to Springfield');
  runTest(updatedData?.emergencyContact?.name === 'Sarah Vance', 'Emergency contact name updated');

  // Re-fetch to ensure persistence in MongoDB
  const refetchRes = await makeRequest('/api/v1/reception/profile', 'GET', null, token);
  const refetchedProfile = refetchRes.data?.data?.profile;
  runTest(refetchedProfile?.middleName === 'Alexander', 'Database re-fetch confirms middleName persisted');
  runTest(refetchedProfile?.address?.city === 'Springfield', 'Database re-fetch confirms city persisted');
  runTest(refetchedProfile?.emergencyContact?.name === 'Sarah Vance', 'Database re-fetch confirms emergency contact persisted');

  // 5. RBAC Privilege Escalation Guardrail
  console.log('\n5. RBAC & Privilege Escalation Guardrail:');
  const attackPayload = {
    role: 'SUPER_ADMIN',
    roleName: 'SUPER_ADMIN',
    email: 'attacker@evil.com',
    employeeId: 'ADMIN-999',
    hospitalBranch: 'BRANCH-ROGUE',
    status: 'superuser',
  };
  const attackRes = await makeRequest('/api/v1/reception/profile', 'PUT', attackPayload, token);
  runTest(attackRes.status === 200, 'Request processed without server crash');
  // Re-verify that protected fields were NOT modified
  const postAttackProfile = (await makeRequest('/api/v1/reception/profile', 'GET', null, token)).data?.data?.profile;
  runTest(postAttackProfile.roleName === 'RECEPTIONIST', 'Guardrail: roleName remained RECEPTIONIST (Privilege escalation blocked)');
  runTest(postAttackProfile.email === 'reception@hms.com', 'Guardrail: email remained reception@hms.com');
  runTest(postAttackProfile.hospitalBranch === 'MAIN-01', 'Guardrail: hospitalBranch remained MAIN-01');

  // 6. Input Validation Guardrails
  console.log('\n6. Input Validation Guardrails:');
  const emptyNameRes = await makeRequest('/api/v1/reception/profile', 'PUT', { firstName: '   ' }, token);
  runTest(emptyNameRes.status === 400, 'Empty first name correctly rejected with HTTP 400');

  const futureDobRes = await makeRequest('/api/v1/reception/profile', 'PUT', { dateOfBirth: '2099-01-01' }, token);
  runTest(futureDobRes.status === 400, 'Future date of birth correctly rejected with HTTP 400');

  const invalidPhoneRes = await makeRequest('/api/v1/reception/profile', 'PUT', { phone: '123' }, token);
  runTest(invalidPhoneRes.status === 400, 'Invalid short phone number correctly rejected with HTTP 400');

  // 7. Profile Photo Upload & Deletion
  console.log('\n7. Profile Photo Management:');
  // Construct minimal valid PNG image buffer
  const boundary = '----WebKitFormBoundaryHMSProfileTest' + Math.random().toString(36).substring(2);
  const fakePngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );

  let multipartBody = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="avatar.png"\r\nContent-Type: image/png\r\n\r\n`),
    fakePngBytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  const uploadPhotoRes = await makeMultipartRequest('/api/v1/reception/profile/photo', 'POST', boundary, multipartBody, token);
  runTest(uploadPhotoRes.status === 200, 'POST /profile/photo returns 200 OK');
  const photoUrl = uploadPhotoRes.data?.data?.profileImage;
  runTest(Boolean(photoUrl) && photoUrl.includes('/api/v1/auth/documents/'), `Profile photo URL returned: ${photoUrl}`);

  // Confirm photo was saved on profile
  const photoProfile = (await makeRequest('/api/v1/reception/profile', 'GET', null, token)).data?.data?.profile;
  runTest(photoProfile.profileImage === photoUrl, 'Profile now references uploaded photo URL');

  // Delete profile photo
  const deletePhotoRes = await makeRequest('/api/v1/reception/profile/photo', 'DELETE', null, token);
  runTest(deletePhotoRes.status === 200, 'DELETE /profile/photo returns 200 OK');
  const clearedProfile = (await makeRequest('/api/v1/reception/profile', 'GET', null, token)).data?.data?.profile;
  runTest(clearedProfile.profileImage === '', 'Profile photo cleared, restoring default avatar');

  // 8. Employee Documents Management
  console.log('\n8. Employee Document Cataloging:');
  const docBoundary = '----WebKitFormBoundaryHMSDocTest' + Math.random().toString(36).substring(2);
  const fakePdfBytes = Buffer.from('%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

  const docMultipartBody = Buffer.concat([
    Buffer.from(`--${docBoundary}\r\nContent-Disposition: form-data; name="documentName"\r\n\r\nGovernment National ID Card\r\n`),
    Buffer.from(`--${docBoundary}\r\nContent-Disposition: form-data; name="documentType"\r\n\r\nIdentity Document\r\n`),
    Buffer.from(`--${docBoundary}\r\nContent-Disposition: form-data; name="document"; filename="national_id.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
    fakePdfBytes,
    Buffer.from(`\r\n--${docBoundary}--\r\n`),
  ]);

  const uploadDocRes = await makeMultipartRequest('/api/v1/reception/profile/documents', 'POST', docBoundary, docMultipartBody, token);
  runTest(uploadDocRes.status === 200, 'POST /profile/documents returns 200 OK');
  const uploadedDoc = uploadDocRes.data?.data?.document;
  runTest(uploadedDoc?.documentName === 'Government National ID Card', 'Document title confirmed');
  runTest(uploadedDoc?.documentType === 'Identity Document', 'Document category confirmed');
  runTest(uploadedDoc?.verificationStatus === 'pending', 'Document initialized with verificationStatus: pending');

  // Confirm document is returned in profile query
  const docListProfile = (await makeRequest('/api/v1/reception/profile', 'GET', null, token)).data?.data?.profile;
  const targetDoc = docListProfile.documents.find((d) => d.documentName === 'Government National ID Card');
  runTest(Boolean(targetDoc), 'Uploaded document catalogued in profile documents list');

  // Delete document
  if (targetDoc) {
    const docId = targetDoc.id || targetDoc._id || targetDoc.fileKey;
    const deleteDocRes = await makeRequest(`/api/v1/reception/profile/documents/${docId}`, 'DELETE', null, token);
    runTest(deleteDocRes.status === 200, 'DELETE /profile/documents/:id returns 200 OK');
    const postDelProfile = (await makeRequest('/api/v1/reception/profile', 'GET', null, token)).data?.data?.profile;
    const stillExists = postDelProfile.documents.some((d) => d.documentName === 'Government National ID Card');
    runTest(!stillExists, 'Document successfully removed from profile document inventory');
  }

  // 9. Work Summary & Leaves
  console.log('\n9. Attendance & Work Information Summary:');
  const workRes = await makeRequest('/api/v1/reception/profile/work-summary', 'GET', null, token);
  runTest(workRes.status === 200, 'GET /profile/work-summary returns 200 OK');
  const workData = workRes.data?.data;
  runTest(workData?.dutyDetails?.status === 'Present - On Duty', 'Duty status is Present - On Duty');
  runTest(Boolean(workData?.dutyDetails?.assignedShift), 'Assigned shift is present');
  runTest(typeof workData?.leaveEntitlements?.casualLeave === 'number', 'Casual leave entitlement is present');
  runTest(typeof workData?.leaveEntitlements?.annualLeave === 'number', 'Annual leave entitlement is present');
  runTest(Array.isArray(workData?.recentLeaves), 'Recent leaves is an array');

  // 10. Account Security & Password Change
  console.log('\n10. Account Security & Password Change Workflow:');
  // Wrong current password rejection
  const wrongPwRes = await makeRequest('/api/v1/reception/change-password', 'PUT', {
    currentPassword: 'WrongPassword999!',
    newPassword: 'NewValidPassword123!',
  }, token);
  runTest(wrongPwRes.status === 400, 'Incorrect current password correctly rejected with HTTP 400');

  // Short new password rejection
  const shortPwRes = await makeRequest('/api/v1/reception/change-password', 'PUT', {
    currentPassword: 'Password123!',
    newPassword: 'short',
  }, token);
  runTest(shortPwRes.status === 400, 'Short new password (< 8 chars) correctly rejected with HTTP 400');

  // Valid password change to temporary password
  const changePwRes = await makeRequest('/api/v1/reception/change-password', 'PUT', {
    currentPassword: 'Password123!',
    newPassword: 'NewPassword123!Temp',
  }, token);
  runTest(changePwRes.status === 200, 'Password changed successfully with status 200 OK');

  // Verify login with new temporary password
  const tempLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'NewPassword123!Temp',
  });
  runTest(tempLoginRes.status === 200, 'Login verified with new password');
  const tempToken = tempLoginRes.data?.data?.accessToken || tempLoginRes.data?.data?.token;

  // Restore password back to original Password123!
  const restorePwRes = await makeRequest('/api/v1/reception/change-password', 'PUT', {
    currentPassword: 'NewPassword123!Temp',
    newPassword: 'Password123!',
  }, tempToken);
  runTest(restorePwRes.status === 200, 'Password restored back to original Password123!');

  // Verify login with restored password
  const restoredLoginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  runTest(restoredLoginRes.status === 200, 'Login verified with restored original password');

  // 11. Session Revocation
  console.log('\n11. Session Revocation:');
  const revokeRes = await makeRequest('/api/v1/reception/profile/revoke-other-sessions', 'POST', null, token);
  runTest(revokeRes.status === 200, 'POST /profile/revoke-other-sessions returns 200 OK');

  // 12. Notification Preferences
  console.log('\n12. Notification Preferences Sync:');
  const prefsUpdateRes = await makeRequest('/api/v1/reception/notifications/preferences', 'PUT', {
    preferences: {
      inApp: true,
      email: true,
      sms: false,
      appointments: true,
      queue: true,
      billing: false,
    },
  }, token);
  runTest(prefsUpdateRes.status === 200, 'PUT /notifications/preferences returns 200 OK');
  const profileWithPrefs = (await makeRequest('/api/v1/reception/profile', 'GET', null, token)).data?.data?.profile;
  runTest(profileWithPrefs.preferences?.sms === false, 'Notification preference sms: false synchronized');
  runTest(profileWithPrefs.preferences?.billing === false, 'Notification preference billing: false synchronized');

  // 13. Audit Log & Account Activity
  console.log('\n13. Audit Log & Account Activity:');
  const activityRes = await makeRequest('/api/v1/reception/profile/activity', 'GET', null, token);
  runTest(activityRes.status === 200, 'GET /profile/activity returns 200 OK');
  const activityLogs = activityRes.data?.data?.activity;
  runTest(Array.isArray(activityLogs) && activityLogs.length > 0, `Retrieved ${activityLogs?.length} real audit activity log items`);
  const firstLog = activityLogs[0];
  runTest(Boolean(firstLog.action), `Audit event action present: "${firstLog.action}"`);
  runTest(Boolean(firstLog.description), `Audit description present: "${firstLog.description}"`);
  runTest(Boolean(firstLog.timestamp), 'Audit timestamp present');
  runTest(Boolean(firstLog.ipAddress), 'Audit IP address present');

  console.log('\n=============================================================');
  console.log(`🎉 ALL ${passedTests} E2E TESTS PASSED SUCCESSFULLY!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ TEST SUITE FAILED:', err);
  process.exit(1);
});

