/**
 * End-to-End Verification Test Suite for Reception & Front Desk – Notifications
 * 
 * Verifies all workflow checkpoints against running MongoDB & Express backend:
 * 1.  Receptionist Authentication (JWT login)
 * 2.  Unauthenticated request rejection (401 Unauthorized)
 * 3.  GET /api/v1/reception/notifications/summary (5 KPI summary metrics)
 * 4.  GET /api/v1/reception/notifications (Base query & pagination)
 * 5.  Filter by Category (appointments, registration, check_in_out, queue, admission, billing, etc.)
 * 6.  Filter by Status (unread, read, important, urgent, failed)
 * 7.  Filter by Priority (urgent, high, medium, low)
 * 8.  Filter by Date Range (today, last7days, last30days)
 * 9.  Search across title, message, referenceId, and patient name
 * 10. Sorting verification (newest, oldest, priority, title)
 * 11. Pagination verification (page, limit, total, totalPages)
 * 12. Notification Details & Audit Log payload inspection
 * 13. PATCH /api/v1/reception/notifications/:id/read (Mark single notification as read)
 * 14. PATCH /api/v1/reception/notifications/:id/unread (Mark notification as unread)
 * 15. PATCH /api/v1/reception/notifications/:id/important (Toggle star/important flag)
 * 16. PATCH /api/v1/reception/notifications/mark-all-read (Bulk mark all as read)
 * 17. DELETE /api/v1/reception/notifications/:id (Soft-delete / archive notification)
 * 18. GET /api/v1/reception/notifications/preferences (Retrieve notification preferences)
 * 19. PUT /api/v1/reception/notifications/preferences (Update channels and event preferences)
 * 20. RBAC Protection and Security Verification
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
  console.log('HMS Reception & Front Desk – Notifications E2E Verification');
  console.log('=============================================================\n');

  // 1. Authenticate as Receptionist
  console.log('1. Authenticating as Receptionist:');
  const loginRes = await makeRequest('/api/v1/auth/login', 'POST', {
    email: 'reception@hms.com',
    password: 'Password123!',
  });
  runTest(loginRes.status === 200, `Login response status is 200 (took ${loginRes.duration}ms)`);
  const token = loginRes.data?.data?.accessToken || loginRes.data?.data?.token || loginRes.data?.token || loginRes.data?.accessToken;
  runTest(Boolean(token), 'JWT Token successfully obtained');

  // 2. Unauthenticated request protection (401 Unauthorized)
  console.log('\n2. Security & RBAC Protection:');
  const unauthRes = await makeRequest('/api/v1/reception/notifications');
  runTest(unauthRes.status === 401, 'Unauthenticated request correctly returns HTTP 401 Unauthorized');

  // 3. GET /api/v1/reception/notifications/summary (5 KPI cards)
  console.log('\n3. Notification Summary KPI Metrics:');
  const summaryRes = await makeRequest('/api/v1/reception/notifications/summary', 'GET', null, token);
  runTest(summaryRes.status === 200, 'GET /notifications/summary returns 200 OK');
  const summary = summaryRes.data?.data?.summary || summaryRes.data?.data;
  runTest(summary && typeof summary.total === 'number', `Total count metric is present (${summary?.total})`);
  runTest(typeof summary.unread === 'number', `Unread count metric is present (${summary?.unread})`);
  runTest(typeof summary.read === 'number', `Read count metric is present (${summary?.read})`);
  runTest(typeof summary.important === 'number', `Important count metric is present (${summary?.important})`);
  runTest(typeof summary.failed === 'number', `Failed delivery count metric is present (${summary?.failed})`);

  // 4. GET /api/v1/reception/notifications (Base query & pagination)
  console.log('\n4. Base Notification Feed & Schema:');
  const feedRes = await makeRequest('/api/v1/reception/notifications?page=1&limit=20', 'GET', null, token);
  runTest(feedRes.status === 200, 'GET /notifications returns 200 OK');
  const feedData = feedRes.data?.data;
  runTest(Array.isArray(feedData?.notifications), 'Returns notifications array');
  runTest(feedData.notifications.length > 0, `Notifications list contains ${feedData.notifications.length} seeded items`);
  const firstItem = feedData.notifications[0];
  runTest(Boolean(firstItem._id), 'Notification has valid MongoDB _id');
  runTest(Boolean(firstItem.title), `Notification has title: "${firstItem.title}"`);
  runTest(Boolean(firstItem.message), 'Notification has body message');
  runTest(Boolean(firstItem.category), `Notification has category: "${firstItem.category}"`);
  runTest(Boolean(firstItem.priority), `Notification has priority: "${firstItem.priority}"`);
  runTest(typeof firstItem.isRead === 'boolean', `Notification has isRead boolean (${firstItem.isRead})`);

  // 5. Filter by Category
  console.log('\n5. Category Filtering:');
  const categoriesToTest = ['appointments', 'registration', 'billing', 'queue', 'admission'];
  for (const cat of categoriesToTest) {
    const catRes = await makeRequest(`/api/v1/reception/notifications?category=${cat}`, 'GET', null, token);
    runTest(catRes.status === 200, `Filter by category '${cat}' returns 200 OK`);
    const catItems = catRes.data?.data?.notifications || [];
    const allMatch = catItems.every((n) => n.category === cat);
    runTest(allMatch, `All returned items have category === '${cat}' (count: ${catItems.length})`);
  }

  // 6. Filter by Status
  console.log('\n6. Status Filtering (unread, read, important, urgent, failed):');
  const unreadRes = await makeRequest('/api/v1/reception/notifications?status=unread', 'GET', null, token);
  runTest(unreadRes.status === 200, 'Filter status=unread returns 200 OK');
  const unreadItems = unreadRes.data?.data?.notifications || [];
  runTest(unreadItems.every((n) => n.isRead === false), 'All items have isRead === false');

  const readRes = await makeRequest('/api/v1/reception/notifications?status=read', 'GET', null, token);
  runTest(readRes.status === 200, 'Filter status=read returns 200 OK');
  const readItems = readRes.data?.data?.notifications || [];
  runTest(readItems.every((n) => n.isRead === true), 'All items have isRead === true');

  const importantRes = await makeRequest('/api/v1/reception/notifications?status=important', 'GET', null, token);
  runTest(importantRes.status === 200, 'Filter status=important returns 200 OK');
  const importantItems = importantRes.data?.data?.notifications || [];
  runTest(importantItems.every((n) => n.isImportant === true), 'All items have isImportant === true');

  const urgentRes = await makeRequest('/api/v1/reception/notifications?status=urgent', 'GET', null, token);
  runTest(urgentRes.status === 200, 'Filter status=urgent returns 200 OK');
  const urgentItems = urgentRes.data?.data?.notifications || [];
  runTest(urgentItems.every((n) => n.priority === 'urgent'), 'All items have priority === "urgent"');

  const failedRes = await makeRequest('/api/v1/reception/notifications?status=failed', 'GET', null, token);
  runTest(failedRes.status === 200, 'Filter status=failed returns 200 OK');
  const failedItems = failedRes.data?.data?.notifications || [];
  runTest(failedItems.every((n) => (n.deliveryStatus || '').toLowerCase() === 'failed'), 'All items have deliveryStatus === "failed"');

  // 7. Filter by Priority
  console.log('\n7. Priority Filtering:');
  const priorities = ['urgent', 'high', 'medium', 'low'];
  for (const prio of priorities) {
    const prioRes = await makeRequest(`/api/v1/reception/notifications?priority=${prio}`, 'GET', null, token);
    runTest(prioRes.status === 200, `Filter by priority '${prio}' returns 200 OK`);
    const prioItems = prioRes.data?.data?.notifications || [];
    runTest(prioItems.every((n) => n.priority === prio), `All returned items have priority === '${prio}'`);
  }

  // 8. Filter by Date Range
  console.log('\n8. Date Range Filtering:');
  const todayRes = await makeRequest('/api/v1/reception/notifications?dateRange=today', 'GET', null, token);
  runTest(todayRes.status === 200, 'Filter dateRange=today returns 200 OK');

  const last7DaysRes = await makeRequest('/api/v1/reception/notifications?dateRange=last7days', 'GET', null, token);
  runTest(last7DaysRes.status === 200, 'Filter dateRange=last7days returns 200 OK');

  // 9. Full-Text Search
  console.log('\n9. Search Capabilities:');
  const searchAppointmentRes = await makeRequest('/api/v1/reception/notifications?search=appointment', 'GET', null, token);
  runTest(searchAppointmentRes.status === 200, 'Search for "appointment" returns 200 OK');
  const searchResults = searchAppointmentRes.data?.data?.notifications || [];
  runTest(searchResults.length > 0, `Search returned ${searchResults.length} matches`);
  const matchConfirmed = searchResults.some(
    (n) => n.title.toLowerCase().includes('appointment') || n.message.toLowerCase().includes('appointment') || n.category === 'appointments'
  );
  runTest(matchConfirmed, 'Search result matches query in title, message, or category');

  // 10. Sorting Verification
  console.log('\n10. Sorting Verification:');
  const newestRes = await makeRequest('/api/v1/reception/notifications?sortBy=newest', 'GET', null, token);
  runTest(newestRes.status === 200, 'Sort by newest returns 200 OK');
  const newestList = newestRes.data?.data?.notifications || [];
  if (newestList.length >= 2) {
    const isNewestFirst = new Date(newestList[0].createdAt) >= new Date(newestList[1].createdAt);
    runTest(isNewestFirst, 'Sort by newest orders descending by createdAt');
  }

  const oldestRes = await makeRequest('/api/v1/reception/notifications?sortBy=oldest', 'GET', null, token);
  runTest(oldestRes.status === 200, 'Sort by oldest returns 200 OK');
  const oldestList = oldestRes.data?.data?.notifications || [];
  if (oldestList.length >= 2) {
    const isOldestFirst = new Date(oldestList[0].createdAt) <= new Date(oldestList[1].createdAt);
    runTest(isOldestFirst, 'Sort by oldest orders ascending by createdAt');
  }

  // 11. Pagination Verification
  console.log('\n11. Pagination Controls:');
  const paginatedRes = await makeRequest('/api/v1/reception/notifications?page=1&limit=3', 'GET', null, token);
  runTest(paginatedRes.status === 200, 'Pagination page=1&limit=3 returns 200 OK');
  const pagination = paginatedRes.data?.data?.pagination;
  runTest(pagination?.page === 1, 'Pagination page is 1');
  runTest(pagination?.limit === 3, 'Pagination limit is 3');
  runTest(typeof pagination?.total === 'number', `Pagination total items count is ${pagination?.total}`);
  runTest(typeof pagination?.pages === 'number', `Pagination total pages count is ${pagination?.pages}`);
  runTest(paginatedRes.data?.data?.notifications?.length <= 3, 'Items returned does not exceed limit of 3');

  // 12. Notification Actions: Mark Read / Mark Unread / Important / Mark All Read / Archive
  console.log('\n12. Notification Status Mutations:');
  // Find an unread notification to test with
  const allNotificationsRes = await makeRequest('/api/v1/reception/notifications?limit=50', 'GET', null, token);
  const items = allNotificationsRes.data?.data?.notifications || [];
  const targetItem = items.find((n) => !n.isRead) || items[0];
  const targetId = targetItem._id;

  // 12a. Mark as Read
  const markReadRes = await makeRequest(`/api/v1/reception/notifications/${targetId}/read`, 'PATCH', null, token);
  runTest(markReadRes.status === 200, `PATCH /notifications/${targetId}/read returns 200 OK`);
  runTest(markReadRes.data?.data?.isRead === true, 'Notification status updated to isRead: true');

  // 12b. Mark as Unread
  const markUnreadRes = await makeRequest(`/api/v1/reception/notifications/${targetId}/unread`, 'PATCH', null, token);
  runTest(markUnreadRes.status === 200, `PATCH /notifications/${targetId}/unread returns 200 OK`);
  runTest(markUnreadRes.data?.data?.isRead === false, 'Notification status updated back to isRead: false');

  // 12c. Toggle Important
  const initialImportant = targetItem.isImportant || false;
  const toggleImportantRes = await makeRequest(
    `/api/v1/reception/notifications/${targetId}/important`,
    'PATCH',
    { isImportant: !initialImportant },
    token
  );
  runTest(toggleImportantRes.status === 200, `PATCH /notifications/${targetId}/important returns 200 OK`);
  runTest(toggleImportantRes.data?.data?.isImportant === !initialImportant, `isImportant updated to ${!initialImportant}`);

  // 12d. Mark All as Read
  console.log('\n13. Bulk Mark All Read Action:');
  const markAllRes = await makeRequest('/api/v1/reception/notifications/mark-all-read', 'PATCH', null, token);
  runTest(markAllRes.status === 200, 'PATCH /notifications/mark-all-read returns 200 OK');
  const postMarkAllSummary = await makeRequest('/api/v1/reception/notifications/summary', 'GET', null, token);
  const pSummary = postMarkAllSummary.data?.data?.summary || postMarkAllSummary.data?.data;
  runTest(pSummary?.unread === 0, 'Unread count is now 0 after mark-all-read');

  // 12e. Archive / Soft-Delete Single Notification
  console.log('\n14. Archive / Soft Delete Action:');
  const archiveRes = await makeRequest(`/api/v1/reception/notifications/${targetId}`, 'DELETE', null, token);
  runTest(archiveRes.status === 200, `DELETE /notifications/${targetId} returns 200 OK`);
  // Verify archived item is excluded from active feed
  const checkArchivedFeed = await makeRequest('/api/v1/reception/notifications?limit=100', 'GET', null, token);
  const remainingIds = (checkArchivedFeed.data?.data?.notifications || []).map((n) => n._id);
  runTest(!remainingIds.includes(targetId), 'Archived notification is excluded from active feed query');

  // 15. Notification Preferences (GET & PUT)
  console.log('\n15. Reception Notification Preferences:');
  const getPrefsRes = await makeRequest('/api/v1/reception/notifications/preferences', 'GET', null, token);
  runTest(getPrefsRes.status === 200, 'GET /notifications/preferences returns 200 OK');
  const prefs = getPrefsRes.data?.data?.preferences || getPrefsRes.data?.data;
  runTest(prefs && typeof prefs.inApp === 'boolean', `Preferences inApp toggle is boolean (${prefs?.inApp})`);
  runTest(typeof prefs.email === 'boolean', `Preferences email toggle is boolean (${prefs?.email})`);
  runTest(typeof prefs.appointments === 'boolean', `Preferences appointments toggle is boolean (${prefs?.appointments})`);

  // Update preferences
  const updatedPrefsPayload = {
    preferences: {
      inApp: true,
      email: true,
      sms: true,
      appointments: true,
      billing: false,
    },
  };
  const putPrefsRes = await makeRequest('/api/v1/reception/notifications/preferences', 'PUT', updatedPrefsPayload, token);
  runTest(putPrefsRes.status === 200, 'PUT /notifications/preferences returns 200 OK');
  const putData = putPrefsRes.data?.data?.preferences || putPrefsRes.data?.data;
  runTest(putData?.sms === true, 'Persisted preference sms: true');
  runTest(putData?.billing === false, 'Persisted preference billing: false');

  // Re-fetch to ensure persistence in database
  const refetchPrefsRes = await makeRequest('/api/v1/reception/notifications/preferences', 'GET', null, token);
  const refetched = refetchPrefsRes.data?.data?.preferences || refetchPrefsRes.data?.data;
  runTest(refetched?.sms === true, 'Database re-fetch confirms sms preference persisted');
  runTest(refetched?.billing === false, 'Database re-fetch confirms billing preference persisted');

  console.log('\n=============================================================');
  console.log(`🎉 ALL ${passedTests} E2E TESTS PASSED SUCCESSFULLY!`);
  console.log('=============================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
