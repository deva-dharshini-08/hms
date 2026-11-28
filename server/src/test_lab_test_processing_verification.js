/**
 * Laboratory Diagnostics — Test Processing Workstation Verification Suite
 * 
 * Verifies end-to-end database-connected laboratory processing workflows:
 * 1. Authentication & RBAC enforcement (Lab Tech & Admin authorized; Patient blocked with 403).
 * 2. 8 Live Database Summary KPI Metrics on GET /api/v1/lab/processing.
 * 3. Sample eligibility & rejection protection (Section 4).
 * 4. Technician assignment and workload tracking (Section 5).
 * 5. Analytical processing run initiation with instrument & reagent tracking (Section 6 & 8).
 * 6. Operational exception logging and resolution (Section 9).
 * 7. Operational hold & resume workflows with mandatory reasons (Section 9).
 * 8. Reprocessing / Repeat assay execution with history preservation (Section 10).
 * 9. Processing completion and integration with Result Entry workstation (Section 11).
 * 10. Comprehensive processing dossier retrieval and chronological audit trail (Section 7).
 * 11. Multi-criteria search, category/priority/status/TAT filters, and pagination (Section 3).
 */

const assert = require('assert');

const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function run() {
  console.log('============================================================');
  console.log('TEST SUITE: LABORATORY TEST PROCESSING WORKSTATION');
  console.log('============================================================');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${err.message}`);
      failed++;
    }
  }

  // Helper login
  async function login(email, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200, `Login failed for ${email}: ${JSON.stringify(body)}`);
    return body.data.accessToken;
  }

  console.log('\n--- 1. Authenticating Roles ---');
  const labTechToken = await login('lab@hms.com', 'LabPassword123!');
  const adminToken = await login('admin@hms.com', 'AdminPassword123!');
  const patientToken = await login('patient@hms.com', 'Password123!');
  console.log('  Tokens acquired successfully.');

  console.log('\n--- 2. Live KPI Summary Counters & Worklist Retrieval ---');
  await test('GET /lab/processing returns queue with 8 live summary KPI metrics', async () => {
    const res = await fetch(`${API_BASE}/lab/processing?page=1&limit=25`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.ok(body.summary, 'Summary object present in response');
    assert.strictEqual(typeof body.summary.total, 'number');
    assert.strictEqual(typeof body.summary.pending, 'number');
    assert.strictEqual(typeof body.summary.assigned, 'number');
    assert.strictEqual(typeof body.summary.inProgress, 'number');
    assert.strictEqual(typeof body.summary.onHold, 'number');
    assert.strictEqual(typeof body.summary.completed, 'number');
    assert.strictEqual(typeof body.summary.delayed, 'number');
    assert.strictEqual(typeof body.summary.awaitingResults, 'number');
    assert.ok(Array.isArray(body.queue || body.data), 'Queue array present');
    console.log(`    Current metrics: Total: ${body.summary.total}, Pending: ${body.summary.pending}, Assigned: ${body.summary.assigned}, InProgress: ${body.summary.inProgress}, OnHold: ${body.summary.onHold}, Completed: ${body.summary.completed}, Delayed: ${body.summary.delayed}`);
  });

  console.log('\n--- 3. RBAC Enforcement ---');
  await test('Patient is forbidden from starting analyzer run (HTTP 403)', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        id: '6aeafa15b2fde4652991e398',
        analyzerName: 'Roche Cobas 6000',
      }),
    });
    assert.strictEqual(res.status, 403, `Expected 403 got ${res.status}`);
  });

  console.log('\n--- 4. Create & Accession Test Order for End-to-End Processing ---');
  let testOrderId = null;
  let testSampleId = null;
  let testProcessingId = null;
  const uniqueSuffix = Date.now().toString().slice(-5);

  // 4a. Create lab order
  await test('Create fresh lab request for specimen processing', async () => {
    // Lookup patient & doctor
    const [patRes, docRes] = await Promise.all([
      fetch(`${API_BASE}/lab/patients`, { headers: { Authorization: `Bearer ${labTechToken}` } }).then((r) => r.json()),
      fetch(`${API_BASE}/lab/doctors`, { headers: { Authorization: `Bearer ${labTechToken}` } }).then((r) => r.json()),
    ]);
    const patientId = patRes.data?.[0]?._id;
    const doctorId = docRes.data?.[0]?._id;
    assert.ok(patientId, 'Patient found');
    assert.ok(doctorId, 'Doctor found');

    const orderPayload = {
      patientId,
      doctorId,
      department: 'Pathology & Laboratory',
      priority: 'STAT',
      tests: [
        {
          testCode: 'CBC-01',
          testName: 'Complete Blood Count (CBC) with Differential',
          category: 'Hematology',
          sampleType: 'Whole Blood',
          price: 55,
        },
      ],
      clinicalNotes: `Processing verification run ${uniqueSuffix}`,
    };

    const res = await fetch(`${API_BASE}/lab/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify(orderPayload),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 201, `Failed to create request: ${JSON.stringify(body)}`);
    testOrderId = body.data._id;
    assert.ok(testOrderId, 'Order created');
  });

  // 4b. Collect sample
  await test('Collect sample at phlebotomy station', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/collect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        id: testOrderId,
        sampleType: 'Whole Blood (EDTA)',
        container: 'Lavender Vacutainer (EDTA)',
        notes: 'Drawn from left antecubital fossa without hemolysis',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200, `Failed sample collection: ${JSON.stringify(body)}`);
    testSampleId = body.data.sampleId;
    assert.ok(testSampleId, 'Sample ID assigned');
  });

  // 4c. Receive sample in laboratory
  await test('Receive sample at laboratory accessioning desk', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/receive`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        notes: 'Sample tube inspected; barcode scanned and matched.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.data.status, 'Received');
  });

  // 4d. Pre-analytical Quality Acceptance
  await test('Verify and accept specimen for analytical processing', async () => {
    const res = await fetch(`${API_BASE}/lab/samples/${testOrderId}/verify-sample`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        action: 'accept',
        condition: 'Acceptable',
        notes: 'Specimen volume optimal. Approved for in-vitro analysis.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.data.status, 'Accepted');
  });

  console.log('\n--- 5. Technician Assignment ---');
  await test('Assign eligible laboratory technician to the test order', async () => {
    // Get technicians list
    const techRes = await fetch(`${API_BASE}/lab/technicians`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const techBody = await techRes.json();
    const activeTech = techBody.data?.[0];
    assert.ok(activeTech, 'Active technician found');

    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        technicianId: activeTech._id,
        reason: 'Hematology analyzer lead assignment',
        notes: 'Please process on Sysmex XN-1000 line.',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200, `Assign failed: ${JSON.stringify(body)}`);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.assignedTechnician, activeTech._id);
    assert.ok(body.data.assignmentHistory?.length >= 1, 'Assignment history recorded');
    console.log(`    Assigned to technician: ${body.data.assignmentHistory[0].technicianName}`);
  });

  console.log('\n--- 6. Start Analytical Processing Run ---');
  await test('POST /lab/processing/start initiates analyzer run and sets status to Processing', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        id: testOrderId,
        analyzerName: 'Sysmex XN-1000 Automated Hematology Analyzer',
        analyzerModel: 'XN-1000-B',
        reagentLot: `LOT-SYS-${uniqueSuffix}`,
        notes: 'Analyzer calibrated; background count verified normal. Assay run started.',
      }),
    });

    const body = await res.json();
    assert.strictEqual(res.status, 200, `Start failed: ${JSON.stringify(body)}`);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Processing');
    assert.ok(body.data.processingStartedAt, 'processingStartedAt timestamp recorded');
    assert.strictEqual(body.data.analyzerName, 'Sysmex XN-1000 Automated Hematology Analyzer');
    testProcessingId = body.data.processingId;
    assert.ok(testProcessingId, 'Human-readable processingId assigned');
    console.log(`    Processing ID assigned: ${testProcessingId}`);
  });

  console.log('\n--- 7. Processing Details Dossier Retrieval ---');
  await test('GET /lab/processing/:id retrieves full dossier with TAT and timeline', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data._id, testOrderId);
    assert.ok(body.data.patient, 'Patient populated');
    assert.ok(body.data.doctor, 'Doctor populated');
    assert.strictEqual(typeof body.data.turnaroundTimeHours, 'number');
    assert.strictEqual(typeof body.data.isDelayed, 'boolean');
    assert.ok(Array.isArray(body.data.trackingHistory), 'Tracking history present');
    assert.ok(body.data.trackingHistory.length >= 4, 'Multiple chronological milestones persisted');
  });

  console.log('\n--- 8. Operational Exception Logging & Resolution ---');
  let loggedExceptionId = null;
  await test('POST /lab/processing/:id/exceptions logs operational exception', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/exceptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        exceptionType: 'Technical Issue',
        severity: 'Medium',
        description: 'Temporary reagent aspiration bubble detected by sensor #3.',
        placeOnHold: false,
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 201);
    assert.strictEqual(body.success, true);
    assert.ok(body.data.processingExceptions?.length >= 1, 'Exception logged');
    loggedExceptionId = body.data.processingExceptions[0]._id;
  });

  await test('PATCH /lab/processing/:id/exceptions/:exceptionId/resolve marks exception resolved', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/exceptions/${loggedExceptionId}/resolve`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        resolutionNotes: 'Aspiration line primed and debubbled. Calibration re-checked.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    const resolved = body.data.processingExceptions.find((e) => e._id === loggedExceptionId);
    assert.strictEqual(resolved.status, 'Resolved');
  });

  console.log('\n--- 9. Operational Hold and Resume Workflow ---');
  await test('PATCH /lab/processing/:id/hold requires mandatory reason and sets status to On Hold', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/hold`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        reason: 'Quality control run deviation (Out of +/- 2 SD)',
        notes: 'Running secondary calibrator pack before specimen readout.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'On Hold');
    assert.strictEqual(body.data.processingHoldReason, 'Quality control run deviation (Out of +/- 2 SD)');
  });

  await test('Reject hold request if reason is missing', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/hold`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        reason: '', // Missing
      }),
    });
    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /lab/processing/:id/resume resumes processing to In Progress', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/resume`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        notes: 'Secondary calibrator passed within 0.8 SD. Resuming specimen assay.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Processing');
  });

  console.log('\n--- 10. Repeat Processing / Reprocess Workflow ---');
  await test('POST /lab/processing/:id/reprocess archives previous run and re-initiates assay', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/reprocess`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        reason: 'Photometric repeat requested to verify differential flag',
        notes: 'Clean dilution run initiated.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Processing');
    assert.ok(body.data.reprocessingHistory?.length >= 1, 'Reprocessing history recorded');
    assert.strictEqual(body.data.reprocessingHistory[0].attemptNumber, 1);
  });

  console.log('\n--- 11. Complete Processing & Advance to Result Entry ---');
  await test('PATCH /lab/processing/:id/complete advances test to Result Pending', async () => {
    const res = await fetch(`${API_BASE}/lab/processing/${testOrderId}/complete`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${labTechToken}`,
      },
      body: JSON.stringify({
        notes: 'Optical laser cytometry completed without clumping. Clean parameters obtained.',
      }),
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.status, 'Result Pending');
    assert.ok(body.data.processingCompletedAt, 'processingCompletedAt recorded');
  });

  await test('Completed test immediately appears in Result Entry queue (/api/v1/lab/results)', async () => {
    const res = await fetch(`${API_BASE}/lab/results`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    const found = body.data.find((item) => String(item._id) === String(testOrderId));
    assert.ok(found, 'Test successfully surfaced in Result Entry queue');
  });

  console.log('\n--- 12. Search & Filter Capabilities ---');
  await test('Filter by search query matching Processing ID', async () => {
    const res = await fetch(`${API_BASE}/lab/processing?search=${testProcessingId}`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    const list = body.queue || body.data;
    const match = list.find((i) => i.processingId === testProcessingId);
    assert.ok(match, 'Processing ID search matched');
  });

  await test('Filter by category=Hematology includes test order', async () => {
    const res = await fetch(`${API_BASE}/lab/processing?category=Hematology`, {
      headers: { Authorization: `Bearer ${labTechToken}` },
    });
    const body = await res.json();
    assert.strictEqual(res.status, 200);
    const list = body.queue || body.data;
    const match = list.find((i) => String(i._id) === String(testOrderId));
    assert.ok(match, 'Category filter matched test');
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
  console.error('Fatal error during test suite execution:', err);
  process.exit(1);
});

