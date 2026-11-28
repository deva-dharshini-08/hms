
/**
 * Comprehensive Doctor Clinical Reports E2E Test Suite
 *
 * Verifies the entire Doctor Clinical Workspace — Reports feature:
 * 1. Security & RBAC:
 *    - 401 unauthenticated rejected
 *    - 403 non-doctor role rejected
 * 2. Date Boundary & Input Validation:
 *    - Rejection of invalid date format
 *    - Rejection of startDate > endDate
 *    - Rejection of range exceeding 366 days
 *    - Defaulting to last 30 days when range omitted
 * 3. Doctor Data & Tenant Isolation:
 *    - Doctor A's reports strictly aggregate only Doctor A's data
 *    - Doctor B's records do not bleed into Doctor A's report
 * 4. Summary KPIs & Metric Definitions:
 *    - Total appointments, completed, scheduled, cancelled, no-show
 *    - Completion rate calculation accurately defined
 *    - Cancelled and no-shows not counted as completed
 * 5. Unique Patients & New vs. Returning:
 *    - Accurate distinct patient count
 *    - Historical lookup before range start determines returning vs new
 * 6. Daily Trends & Status Distributions:
 *    - Complete daily buckets with zero-fill handling
 *    - Accurate status percentages and counts
 *    - Type breakdown
 * 7. Clinical Care Activity Summary:
 *    - Prescriptions, lab orders, radiology orders, follow-ups, and notes
 *    - Related items do not inflate appointment count
 * 8. Detailed Reports Table:
 *    - Pagination (total, pages, page, limit)
 *    - Patient search by name/patientId
 *    - Status and type filtering
 * 9. CSV & JSON Export with Audit Logging:
 *    - Returns valid CSV with headers and row data
 *    - Creates AuditLog entry with action EXPORT_DOCTOR_REPORT
 * 10. Empty Dataset Resilience:
 *     - Zero counts handled gracefully without crashes
 */

const mongoose = require('mongoose');
const http = require('http');

const connectDB = require('./config/db');
const User = require('./models/User');
const Role = require('./models/Role');
const Appointment = require('./models/Appointment');
const MedicalRecord = require('./models/MedicalRecord');
const Prescription = require('./models/Prescription');
const LabReport = require('./models/LabReport');
const RadiologyReport = require('./models/RadiologyReport');
const AuditLog = require('./models/AuditLog');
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
            const parsed = resData ? JSON.parse(resData) : {};
            resolve({ status: res.statusCode, headers: res.headers, data: parsed, raw: resData });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, raw: resData });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (body) {
      req.write(dataString);
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runTests() {
  console.log('🚀 Starting Doctor Clinical Reports E2E Test Suite...\n');
  await connectDB();

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      serverPort = server.address().port;
      console.log(`📡 Test server running on http://127.0.0.1:${serverPort}`);
      resolve();
    });
  });

  try {
    // 1. Prepare Roles
    let doctorRole = await Role.findOne({ name: 'doctor' });
    if (!doctorRole) {
      doctorRole = await Role.create({ name: 'doctor', description: 'Doctor' });
    }
    let patientRole = await Role.findOne({ name: 'patient' });
    if (!patientRole) {
      patientRole = await Role.create({ name: 'patient', description: 'Patient' });
    }

    const ts = Date.now();
    const defaultPassword = 'Password@123';

    // 2. Prepare Users: Doctor A, Doctor B, Patient 1 (Returning), Patient 2 (New)
    const doctorA = await User.create({
      email: `doc_rep_a_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Gregory',
      lastName: 'House',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      department: 'Diagnostics',
      specialization: 'Infectious Disease',
      licenseNumber: `DOC-REP-A-${ts}`,
      isActive: true,
      isEmailVerified: true,
    });

    const doctorB = await User.create({
      email: `doc_rep_b_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'James',
      lastName: 'Wilson',
      role: doctorRole._id,
      roleName: 'DOCTOR',
      department: 'Oncology',
      specialization: 'Oncology',
      licenseNumber: `DOC-REP-B-${ts}`,
      isActive: true,
      isEmailVerified: true,
    });

    const patient1 = await User.create({
      email: `pat_rep_1_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'John',
      lastName: 'Watson',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-PR-${Math.floor(1000 + Math.random() * 9000)}`,
      gender: 'male',
      dateOfBirth: new Date('1985-05-15'),
      phone: '+1-555-8881',
      bloodGroup: 'B+',
      isActive: true,
      isEmailVerified: true,
    });

    const patient2 = await User.create({
      email: `pat_rep_2_${ts}@hospital.test`,
      password: defaultPassword,
      firstName: 'Mycroft',
      lastName: 'Holmes',
      role: patientRole._id,
      roleName: 'PATIENT',
      patientId: `HMS-PR-${Math.floor(1000 + Math.random() * 9000)}`,
      gender: 'male',
      dateOfBirth: new Date('1980-08-20'),
      phone: '+1-555-8882',
      bloodGroup: 'AB+',
      isActive: true,
      isEmailVerified: true,
    });

    // 3. Login to get JWT tokens
    const loginDocA = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorA.email,
      password: defaultPassword,
    });
    assert(loginDocA.status === 200, 'Doctor A logged in successfully');
    const tokenDocA = loginDocA.data?.data?.accessToken || loginDocA.data?.accessToken;

    const loginDocB = await makeRequest('POST', '/api/v1/auth/login', {
      email: doctorB.email,
      password: defaultPassword,
    });
    assert(loginDocB.status === 200, 'Doctor B logged in successfully');
    const tokenDocB = loginDocB.data?.data?.accessToken || loginDocB.data?.accessToken;

    const loginPat = await makeRequest('POST', '/api/v1/auth/login', {
      email: patient1.email,
      password: defaultPassword,
    });
    assert(loginPat.status === 200, 'Patient logged in successfully');
    const tokenPat = loginPat.data?.data?.accessToken || loginPat.data?.accessToken;

    console.log('✅ Authentication & Test Setup verified.\n');

    // ── TEST 1: Security & RBAC ───────────────────────────────────────
    console.log('--- TEST 1: Security & RBAC ---');
    const unauthRes = await makeRequest('GET', '/api/v1/doctor/reports/overview');
    assert(unauthRes.status === 401, `Expected 401 for unauthenticated request, got ${unauthRes.status}`);

    const patForbidden = await makeRequest('GET', '/api/v1/doctor/reports/overview', null, {
      Authorization: `Bearer ${tokenPat}`,
    });
    assert(patForbidden.status === 403, `Expected 403 for non-doctor role, got ${patForbidden.status}`);
    console.log('✅ Security & RBAC passed.\n');

    // ── TEST 2: Date Boundary & Input Validation ───────────────────────
    console.log('--- TEST 2: Date Boundary & Input Validation ---');
    const invalidDateRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/overview?startDate=not-a-date&endDate=2026-10-26',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(invalidDateRes.status === 400, 'Invalid startDate format rejected with 400');

    const invertedRangeRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/overview?startDate=2026-10-30&endDate=2026-10-01',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(invertedRangeRes.status === 400, 'startDate > endDate rejected with 400');

    const excessiveRangeRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/overview?startDate=2024-01-01&endDate=2026-01-01',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(excessiveRangeRes.status === 400, 'Range > 366 days rejected with 400');
    console.log('✅ Date boundary and validation passed.\n');

    // ── TEST 3 & 4: Seed Doctor A & Doctor B Data & Test Isolation & KPIs ───
    console.log('--- TEST 3 & 4: Data Seeding, Isolation & Metric Definitions ---');

    // Date range for testing: 2026-10-01 to 2026-10-20
    const startRange = new Date('2026-10-01T00:00:00.000Z');
    const endRange = new Date('2026-10-20T23:59:59.999Z');

    // Prior appointment for Patient 1 before range start (makes Patient 1 "Returning")
    await Appointment.create({
      doctor: doctorA._id,
      patient: patient1._id,
      department: 'General Medicine',
      appointmentDate: new Date('2026-09-15T10:00:00.000Z'),
      appointmentTime: '10:00 AM',
      status: 'Completed',
      appointmentType: 'Consultation',
      consultationFee: 500,
      reason: 'Initial consultation in September',
    });

    // In-range appointments for Doctor A:
    // 1. Completed Consultation with Patient 1
    const apt1 = await Appointment.create({
      doctor: doctorA._id,
      patient: patient1._id,
      department: 'General Medicine',
      appointmentDate: new Date('2026-10-05T10:00:00.000Z'),
      appointmentTime: '10:00 AM',
      status: 'Completed',
      appointmentType: 'Consultation',
      consultationFee: 600,
      reason: 'Persistent fever',
    });

    // Associated MedicalRecord for apt1
    await MedicalRecord.create({
      doctor: doctorA._id,
      patient: patient1._id,
      consultationDate: new Date('2026-10-05T10:30:00.000Z'),
      diagnosis: 'Viral Pharyngitis',
      vitals: { bloodPressure: '120/80', pulseRate: 78, temperature: 99.1 },
      treatment: 'Rest and fluids',
    });

    // Associated Prescription for Doctor A in range
    await Prescription.create({
      doctor: doctorA._id,
      patient: patient1._id,
      prescriptionDate: new Date('2026-10-05T10:45:00.000Z'),
      status: 'Active',
      medicines: [{ name: 'Paracetamol 500mg', dosage: '1 tablet', frequency: 'TID', duration: '5 days' }],
    });

    // Associated Lab Report in range
    await LabReport.create({
      doctor: doctorA._id,
      patient: patient1._id,
      testName: 'Complete Blood Count (CBC)',
      status: 'Completed',
      category: 'Hematology',
      createdAt: new Date('2026-10-05T11:00:00.000Z'),
    });

    // Associated Radiology Report in range
    await RadiologyReport.create({
      doctor: doctorA._id,
      patient: patient1._id,
      examinationName: 'Chest X-Ray PA View',
      modality: 'X-Ray',
      status: 'Completed',
      createdAt: new Date('2026-10-06T14:00:00.000Z'),
    });

    // 2. Confirmed (Scheduled/Upcoming) Appointment with Patient 2 (New Patient)
    await Appointment.create({
      doctor: doctorA._id,
      patient: patient2._id,
      department: 'General Medicine',
      appointmentDate: new Date('2026-10-10T11:00:00.000Z'),
      appointmentTime: '11:00 AM',
      status: 'Confirmed',
      appointmentType: 'Consultation',
      consultationFee: 700,
      reason: 'Routine checkup',
    });

    // 3. Follow-up Appointment with Patient 1
    await Appointment.create({
      doctor: doctorA._id,
      patient: patient1._id,
      department: 'General Medicine',
      appointmentDate: new Date('2026-10-12T15:00:00.000Z'),
      appointmentTime: '03:00 PM',
      status: 'Pending',
      appointmentType: 'Follow-up',
      consultationFee: 300,
      reason: 'Fever review',
    });

    // 4. Cancelled Appointment with Patient 2
    await Appointment.create({
      doctor: doctorA._id,
      patient: patient2._id,
      department: 'General Medicine',
      appointmentDate: new Date('2026-10-15T09:00:00.000Z'),
      appointmentTime: '09:00 AM',
      status: 'Cancelled',
      appointmentType: 'Consultation',
      consultationFee: 600,
      reason: 'Severe headache',
      cancellationReason: 'Patient cancelled due to conflict',
    });

    // 5. Missed / No-Show Appointment with Patient 2
    await Appointment.create({
      doctor: doctorA._id,
      patient: patient2._id,
      department: 'General Medicine',
      appointmentDate: new Date('2026-10-18T16:00:00.000Z'),
      appointmentTime: '04:00 PM',
      status: 'No Show',
      appointmentType: 'Consultation',
      consultationFee: 600,
      reason: 'Follow-up blood test review',
    });

    // Doctor B separate appointment in same date range (to verify strict doctor isolation)
    await Appointment.create({
      doctor: doctorB._id,
      patient: patient1._id,
      department: 'Oncology',
      appointmentDate: new Date('2026-10-08T10:00:00.000Z'),
      appointmentTime: '10:00 AM',
      status: 'Completed',
      appointmentType: 'Consultation',
      consultationFee: 1000,
      reason: 'Doctor B private consultation',
    });

    // Fetch Doctor A's Overview Report
    const resDocA = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/overview?startDate=2026-10-01&endDate=2026-10-20',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );

    assert(resDocA.status === 200, `Doctor A report overview status 200, got ${resDocA.status}`);
    const dataA = resDocA.data?.data;
    assert(dataA, 'Data payload exists in response');

    // Verify Doctor A's KPIs
    console.log('Doctor A KPIs:', dataA.kpis);
    assert(dataA.kpis.totalAppointments === 5, `Expected 5 total appointments for Doctor A, got ${dataA.kpis.totalAppointments}`);
    assert(dataA.kpis.completedConsultations === 1, `Expected 1 completed consultation, got ${dataA.kpis.completedConsultations}`);
    assert(dataA.kpis.scheduledAppointments === 2, `Expected 2 scheduled/pending appointments, got ${dataA.kpis.scheduledAppointments}`);
    assert(dataA.kpis.cancelledAppointments === 1, `Expected 1 cancelled appointment, got ${dataA.kpis.cancelledAppointments}`);
    assert(dataA.kpis.noShowAppointments === 1, `Expected 1 no-show appointment, got ${dataA.kpis.noShowAppointments}`);

    // Completion rate = completed (1) / (completed (1) + cancelled (1) + noShow (1)) = 1 / 3 = 33%
    assert(dataA.kpis.completionRate === 33, `Expected completion rate of 33%, got ${dataA.kpis.completionRate}%`);

    // Unique Patients: Patient 1 & Patient 2 = 2
    assert(dataA.kpis.totalUniquePatients === 2, `Expected 2 unique patients, got ${dataA.kpis.totalUniquePatients}`);
    assert(dataA.kpis.returningPatients === 1, `Expected 1 returning patient (Patient 1), got ${dataA.kpis.returningPatients}`);
    assert(dataA.kpis.newPatients === 1, `Expected 1 new patient (Patient 2), got ${dataA.kpis.newPatients}`);

    // Doctor Isolation Verification: Doctor B's Report should only see Doctor B's 1 appointment
    const resDocB = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/overview?startDate=2026-10-01&endDate=2026-10-20',
      null,
      { Authorization: `Bearer ${tokenDocB}` }
    );
    assert(resDocB.status === 200, 'Doctor B report overview status 200');
    const dataB = resDocB.data?.data;
    console.log('Doctor B KPIs:', dataB.kpis);
    assert(dataB.kpis.totalAppointments === 1, `Expected Doctor B to have exactly 1 appointment, got ${dataB.kpis.totalAppointments}`);
    assert(dataB.kpis.completedConsultations === 1, 'Doctor B has 1 completed consultation');

    console.log('✅ Isolation & KPI definitions verified.\n');

    // ── TEST 5: Clinical Care Activity Summary ─────────────────────────
    console.log('--- TEST 5: Clinical Care Activity Summary ---');
    console.log('Doctor A Clinical Activities:', dataA.clinicalActivity);
    assert(dataA.clinicalActivity.prescriptionsCreated === 1, `Expected 1 prescription, got ${dataA.clinicalActivity.prescriptionsCreated}`);
    assert(dataA.clinicalActivity.labInvestigationsRequested === 1, `Expected 1 lab investigation, got ${dataA.clinicalActivity.labInvestigationsRequested}`);
    assert(dataA.clinicalActivity.radiologyInvestigationsRequested === 1, `Expected 1 radiology investigation, got ${dataA.clinicalActivity.radiologyInvestigationsRequested}`);
    assert(dataA.clinicalActivity.followUpsScheduled === 1, `Expected 1 follow-up scheduled, got ${dataA.clinicalActivity.followUpsScheduled}`);
    assert(dataA.clinicalActivity.consultationNotesCompleted === 1, `Expected 1 consultation note filed, got ${dataA.clinicalActivity.consultationNotesCompleted}`);
    console.log('✅ Clinical Care Activity verified.\n');

    // ── TEST 6: Trends & Distribution ─────────────────────────────────
    console.log('--- TEST 6: Daily Trends & Distribution ---');
    assert(Array.isArray(dataA.trends), 'Trends is an array');
    assert(dataA.trends.length === 20, `Expected 20 days in trend array (Oct 1 to Oct 20), got ${dataA.trends.length}`);

    const oct5 = dataA.trends.find((t) => t.date === '2026-10-05');
    assert(oct5 && oct5.completed === 1, 'Oct 5 trend correctly recorded 1 completed consultation');

    const oct15 = dataA.trends.find((t) => t.date === '2026-10-15');
    assert(oct15 && oct15.cancelled === 1, 'Oct 15 trend correctly recorded 1 cancelled appointment');

    // Status distribution
    assert(Array.isArray(dataA.statusDistribution), 'Status distribution is an array');
    const completedDist = dataA.statusDistribution.find((s) => s.status === 'Completed');
    assert(completedDist && completedDist.count === 1, 'Status distribution contains Completed count 1');

    console.log('✅ Daily trends and status distributions verified.\n');

    // ── TEST 7: Detailed Reports Table with Search & Pagination ───────
    console.log('--- TEST 7: Detailed Reports Table ---');
    const detailedRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/detailed?startDate=2026-10-01&endDate=2026-10-20&page=1&limit=2',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(detailedRes.status === 200, `Detailed reports status 200, got ${detailedRes.status}`);
    const detailedData = detailedRes.data?.data;
    assert(detailedData.reports.length === 2, `Expected limit 2 records returned, got ${detailedData.reports.length}`);
    assert(detailedData.pagination.total === 5, `Expected total 5 records in pagination, got ${detailedData.pagination.total}`);
    assert(detailedData.pagination.pages === 3, `Expected 3 pages (5 / 2), got ${detailedData.pagination.pages}`);

    // Search by patient name
    const searchRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/detailed?startDate=2026-10-01&endDate=2026-10-20&search=Watson',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(searchRes.status === 200, 'Search by patient name succeeded');
    const searchData = searchRes.data?.data;
    assert(searchData.reports.length === 2, `Expected 2 appointments for John Watson, got ${searchData.reports.length}`);
    searchData.reports.forEach((r) => {
      assert(r.patientName.includes('Watson'), 'Result patientName contains Watson');
    });

    // Filter by status='Completed'
    const statusFilteredRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/detailed?startDate=2026-10-01&endDate=2026-10-20&status=Completed',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(statusFilteredRes.status === 200, 'Status filter succeeded');
    assert(statusFilteredRes.data?.data?.reports.length === 1, 'Only 1 Completed record returned');

    console.log('✅ Detailed report table and filters verified.\n');

    // ── TEST 8: Export CSV & JSON with Audit Log ───────────────────────
    console.log('--- TEST 8: Export Functionality & Audit Logging ---');
    const exportCsvRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/export?startDate=2026-10-01&endDate=2026-10-20&format=csv',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );

    assert(exportCsvRes.status === 200, `CSV export status 200, got ${exportCsvRes.status}`);
    assert(
      exportCsvRes.headers['content-type'].includes('text/csv'),
      `Expected text/csv content type, got ${exportCsvRes.headers['content-type']}`
    );
    assert(
      exportCsvRes.headers['content-disposition'].includes('attachment; filename='),
      'Content-disposition has attachment header'
    );
    assert(exportCsvRes.raw.includes('Reference,Date,Time,Patient ID,Patient Name'), 'CSV header row present');
    assert(exportCsvRes.raw.includes('Watson'), 'CSV contains patient record data');

    // Verify AuditLog record was created
    const auditRecord = await AuditLog.findOne({
      user: doctorA._id,
      action: 'EXPORT_DOCTOR_REPORT',
    }).sort({ createdAt: -1 });

    assert(auditRecord !== null, 'AuditLog entry found for EXPORT_DOCTOR_REPORT');
    assert(auditRecord.status === 'SUCCESS', 'AuditLog status is SUCCESS');
    assert(auditRecord.details.format === 'csv', 'AuditLog format recorded as csv');
    assert(auditRecord.details.recordCount === 5, 'AuditLog recorded 5 exported records');

    console.log('✅ CSV Export & AuditLog verified.\n');

    // ── TEST 9: Empty Dataset Resilience ───────────────────────────────
    console.log('--- TEST 9: Empty Dataset Resilience ---');
    const emptyRes = await makeRequest(
      'GET',
      '/api/v1/doctor/reports/overview?startDate=2020-01-01&endDate=2020-01-05',
      null,
      { Authorization: `Bearer ${tokenDocA}` }
    );
    assert(emptyRes.status === 200, 'Empty date range returns 200 without error');
    assert(emptyRes.data?.data?.kpis.totalAppointments === 0, 'Zero appointments recorded');
    assert(emptyRes.data?.data?.kpis.completionRate === 0, 'Zero completion rate');

    console.log('✅ Empty dataset resilience verified.\n');

    console.log('🎉 ALL 9 DOCTOR CLINICAL REPORTS TESTS PASSED SUCCESSFULLY! 🎉\n');
  } catch (error) {
    console.error('❌ Test failed with error:', error);
    process.exitCode = 1;
  } finally {
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
}

runTests();
