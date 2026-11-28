/**
 * Comprehensive Verification Suite: Laboratory Diagnostics → Sample Tracking
 * 
 * Verifies end-to-end biological specimen tracking, live dashboard counters,
 * multi-criteria search/filtering, chain-of-custody audit timeline,
 * phlebotomy collection, courier handover, lab intake, quality verification (accept/reject),
 * technician assignment, and RBAC authorization.
 */

const assert = require('assert');

const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function run() {
  console.log('============================================================');
  console.log('LABORATORY DIAGNOSTICS: SAMPLE TRACKING VERIFICATION SUITE');
  console.log('============================================================');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`     Error: ${err.message}`);
      failed++;
    }
  }

  // 1. Authenticate Lab Technician
  console.log('\n--- 1. Authentication & RBAC Authorization ---');
  let labToken = '';
  let patientToken = '';

  await test('Lab Technician authentication succeeds', async () => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lab@hms.com', password: 'LabPassword123!' }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200, `Expected 200 got ${res.status}`);
    assert.ok(body.data.accessToken, 'Access token returned');
    labToken = body.data.accessToken;
  });

  await test('Patient login succeeds (for RBAC negative check)', async () => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'patient@hms.com', password: 'Password123!' }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    patientToken = body.data.accessToken;
  });

  await test('Unauthenticated request to /lab/samples is rejected with 401', async () => {
    const res = await fetch(`${API_BASE}/lab/samples`);
    assert.strictEqual(res.status, 401);
  });

  await test('Unauthorized role (Patient) accessing /lab/samples is rejected with 403', async () => {
    const res = await fetch(`${API_BASE}/lab/samples`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    assert.strictEqual(res.status, 403);
  });

  // 2. Query Samples Ledger & Live Summary
  console.log('\n--- 2. Sample Tracking Worklist & Live Dashboard KPIs ---');
  let initialSummary = null;

  await test('GET /api/v1/lab/samples returns 200 with data and live summary counters', async () => {
    const res = await fetch(`${API_BASE}/lab/samples`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.ok(Array.isArray(body.data), 'data is an array');
    assert.ok(body.summary, 'summary object is returned');
    assert.strictEqual(typeof body.summary.total, 'number');
    assert.strictEqual(typeof body.summary.pendingCollection, 'number');
    assert.strictEqual(typeof body.summary.collected, 'number');
    assert.strictEqual(typeof body.summary.received, 'number');
    assert.strictEqual(typeof body.summary.processing, 'number');
    assert.strictEqual(typeof body.summary.accepted, 'number');
    assert.strictEqual(typeof body.summary.rejected, 'number');
    assert.strictEqual(typeof body.summary.completed, 'number');
    initialSummary = body.summary;
    console.log(`     Summary: Total=${initialSummary.total}, Pending=${initialSummary.pendingCollection}, Collected=${initialSummary.collected}, Received=${initialSummary.received}, Accepted=${initialSummary.accepted}`);
  });

  // 3. Create a fresh Lab Request for end-to-end specimen tracking
  console.log('\n--- 3. Create Fresh Lab Order for End-to-End Specimen Tracking ---');
  let testOrderId = '';
  let testRequestId = '';

  await test('Create fresh test order in laboratory', async () => {
    // Get a patient and doctor
    const patRes = await fetch(`${API_BASE}/lab/patients`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const patBody = await patRes.json();
    const patientId = patBody.data[0]._id;

    const docRes = await fetch(`${API_BASE}/lab/doctors`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const docBody = await docRes.json();
    const doctorId = docBody.data[0]._id;

    const reqRes = await fetch(`${API_BASE}/lab/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        patient: patientId,
        doctor: doctorId,
        department: 'Pathology & Laboratory',
        priority: 'STAT',
        clinicalNotes: 'End-to-end chain of custody tracking test',
        tests: [
          {
            testCode: 'CBC',
            testName: 'Complete Blood Count (CBC)',
            category: 'Hematology',
            price: 45,
          },
        ],
      }),
    });

    const reqBody = await reqRes.json();
    assert.strictEqual(reqRes.status, 201);
    assert.strictEqual(reqBody.success, true);
    const createdReport = Array.isArray(reqBody.data) ? reqBody.data[0] : reqBody.data;
    testOrderId = createdReport._id;
    testRequestId = createdReport.requestId;
    console.log(`     Created order: ${testRequestId} (_id: ${testOrderId})`);
  });

  // 4. Test Single Sample Dossier & Initial Timeline
  console.log('\n--- 4. Single Specimen Dossier & Initial Chain of Custody ---');
  await test('GET /api/v1/lab/samples/:id retrieves sample dossier with synthesized initial timeline', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.requestId, testRequestId);
    assert.ok(Array.isArray(body.data.trackingHistory), 'trackingHistory is an array');
    assert.ok(body.data.trackingHistory.length >= 1, 'Initial milestone recorded');
    assert.strictEqual(body.data.trackingHistory[0].status, 'Sample Pending Collection');
  });

  // 5. Specimen Collection
  console.log('\n--- 5. Phlebotomy Specimen Collection ---');
  let collectedSampleId = '';

  await test('POST /api/v1/lab/samples/collect records specimen collection and assigns unique Sample ID', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/collect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        requestId: testOrderId,
        sampleType: 'Blood (Whole)',
        sampleContainer: 'EDTA Vacutainer (Lavender)',
        sampleCondition: 'Acceptable',
        sampleQuantity: '1 tube (3.5 mL)',
        location: 'OPD Phlebotomy Bay 3',
        collectionNotes: 'Venipuncture right antecubital fossa without complication',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Sample Collected');
    assert.ok(body.data.sampleId.startsWith('SMP-'), 'Sample ID format SMP-YY-XXXXX');
    collectedSampleId = body.data.sampleId;

    // Verify timeline has 2 steps now
    const timeline = body.data.trackingHistory;
    assert.ok(timeline.length >= 2, 'Timeline now has >= 2 steps');
    const collectionStep = timeline.find((t) => t.status === 'Sample Collected');
    assert.ok(collectionStep, 'Sample Collected step present');
    assert.strictEqual(collectionStep.location, 'OPD Phlebotomy Bay 3');
    console.log(`     Specimen collected: ${collectedSampleId}`);
  });

  // 6. Specimen Handover / Transit
  console.log('\n--- 6. Specimen Handover & Courier Dispatch ---');
  await test('PATCH /api/v1/lab/samples/:id/handover logs transit dispatch', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/handover`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        location: 'In Transit to Central Laboratory',
        carrierNotes: 'Cold chain tote box #8, 4°C verified',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Sample Handed Over');
    assert.strictEqual(body.data.currentLocation, 'In Transit to Central Laboratory');

    const handoverStep = body.data.trackingHistory.find((t) => t.status === 'Sample Handed Over');
    assert.ok(handoverStep, 'Handover milestone present in timeline');
  });

  // 7. Central Laboratory Intake Receipt
  console.log('\n--- 7. Central Laboratory Accessioning Intake ---');
  await test('PATCH /api/v1/lab/samples/:id/receive logs accessioning intake', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/receive`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        condition: 'Acceptable',
        notes: 'Specimen received within 25 minutes of collection. Label intact.',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Received');
    assert.strictEqual(body.data.currentLocation, 'Central Laboratory Accessioning Desk');

    const receivedStep = body.data.trackingHistory.find((t) => t.status === 'Sample Received by Laboratory');
    assert.ok(receivedStep, 'Receipt milestone present in timeline');
  });

  // 8. Quality Verification: Accept
  console.log('\n--- 8. Pre-Analytical Quality Verification (Accept / Reject) ---');
  await test('PATCH /api/v1/lab/samples/:id/verify-sample accepts specimen for analytical testing', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/verify-sample`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        action: 'accept',
        condition: 'Acceptable',
        notes: 'Specimen checked for clots and volume. Passed quality criteria.',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Accepted');

    const acceptedStep = body.data.trackingHistory.find((t) => t.status === 'Sample Accepted');
    assert.ok(acceptedStep, 'Accepted milestone logged in timeline');
  });

  // 9. Quality Verification: Reject Validation (Mandatory Reason)
  await test('PATCH /api/v1/lab/samples/:id/verify-sample rejects request if rejection reason is missing', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/verify-sample`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        action: 'reject',
        reason: '', // Missing reason
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 400);
    assert.strictEqual(body.success, false);
    assert.ok(body.message.includes('mandatory'), 'Error mentions mandatory reason');
  });

  // 10. Technician Assignment
  console.log('\n--- 9. Laboratory Technician Assignment ---');
  let technicianId = '';

  await test('GET /api/v1/lab/technicians returns active laboratory technicians', async () => {
    const res = await fetch(`${API_BASE}/lab/technicians`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(body.data.length > 0, 'At least 1 active lab technician found');
    technicianId = body.data[0]._id;
    console.log(`     Assigning to technician: ${body.data[0].firstName} ${body.data[0].lastName} (${technicianId})`);
  });

  await test('POST /api/v1/lab/requests/:id/assign assigns technician and appends tracking event', async () => {
    const res = await fetch(`${API_BASE}/lab/requests/${testOrderId}/assign`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        technicianId,
        notes: 'Process on Hematology Analyzer Cell-Dyn 3700',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.assignedTechnician._id.toString(), technicianId.toString());

    const assignStep = body.data.trackingHistory.find((t) => t.status === 'Sample Assigned for Processing');
    assert.ok(assignStep, 'Technician assigned step in timeline');
  });

  // 11. In-Vitro Processing
  console.log('\n--- 10. In-Vitro Analyzer Processing ---');
  await test('POST /api/v1/lab/processing/start transitions status to Processing and appends timeline', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        id: testOrderId,
        notes: 'Specimen loaded on analyzer rack position A-12',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Processing');

    const procStep = body.data.trackingHistory.find((t) => t.status === 'Sample Processing');
    assert.ok(procStep, 'Sample Processing step in timeline');
  });

  // 12. Search & Filtering Verification
  console.log('\n--- 11. Multi-Field Search & Server-Side Filtering ---');

  await test('Filter samples by Sample ID returns target record', async () => {
    const res = await fetch(`${API_BASE}/lab/samples?search=${collectedSampleId}`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.data.length, 1);
    assert.strictEqual(body.data[0].sampleId, collectedSampleId);
  });

  await test('Filter samples by Request ID returns target record', async () => {
    const res = await fetch(`${API_BASE}/lab/samples?search=${testRequestId}`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.data.length, 1);
    assert.strictEqual(body.data[0].requestId, testRequestId);
  });

  await test('Filter samples by stage=processing includes active test order', async () => {
    const res = await fetch(`${API_BASE}/lab/samples?stage=processing`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    const found = body.data.find((s) => s.sampleId === collectedSampleId);
    assert.ok(found, 'Processing sample found in stage=processing');
  });

  await test('Filter samples by priority=STAT returns records with STAT priority', async () => {
    const res = await fetch(`${API_BASE}/lab/samples?priority=STAT`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(body.data.every((s) => s.priority === 'STAT'), 'All returned samples have STAT priority');
  });

  // 13. Specimen Rejection & Recollection Workflow Test
  console.log('\n--- 12. Specimen Rejection & Recollection Preservation ---');
  await test('Reject specimen with mandatory reason and order recollection', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/verify-sample`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labToken}`,
      },
      body: JSON.stringify({
        action: 'reject',
        reason: 'Severe Gross Hemolysis (unsuitable for photometric analysis)',
        notes: 'Specimen plasma pink-red. Clinician notified for fresh redraw.',
        orderRecollection: true,
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Recollection Required');
    assert.strictEqual(body.data.rejectionReason, 'Severe Gross Hemolysis (unsuitable for photometric analysis)');

    // Ensure rejection event is preserved in the tracking history
    const rejectEvent = body.data.trackingHistory.find((t) => t.status === 'Recollection Required');
    assert.ok(rejectEvent, 'Recollection Required milestone preserved in timeline');
  });

  // 14. Verify timeline preservation on re-fetch
  await test('Re-fetching rejected sample preserves complete historical timeline', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}`, {
      headers: { Authorization: `Bearer ${labToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    const timeline = body.data.trackingHistory;
    console.log(`     Persisted timeline stages count: ${timeline.length}`);
    timeline.forEach((step, idx) => {
      console.log(`       [${idx + 1}] ${step.status} @ ${step.timestamp} (${step.location || 'N/A'})`);
    });
    assert.ok(timeline.length >= 6, 'Full lifecycle of milestones preserved');
  });

  console.log('\n============================================================');
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('============================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test suite execution error:', err);
  process.exit(1);
});
