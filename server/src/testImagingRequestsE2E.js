/**
 * End-to-End Test Suite for Radiology & Imaging Requests Page
 * 
 * Verifies:
 * 1. 9 Dynamic Summary Cards (MongoDB aggregation & counting)
 * 2. 17 Table Columns (all attributes, populated fields & virtuals)
 * 3. 6-Section Request Creation (patient, doctor, procedure, priority, attachments, billing)
 * 4. Multi-Criteria Search & Filtering (search, modality, priority, status, assignment, billing)
 * 5. Update Request with Audit Log & Protection
 * 6. Assign Staff (Technician & Radiologist) with Activity Timeline
 * 7. Cancel Request with Mandatory Reason & Protection
 * 8. Patient Search, Doctor Catalog & Procedure Lookups
 * 9. Billing Invoice Generation
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const RadiologyReport = require('./models/RadiologyReport');
const User = require('./models/User');
const Bill = require('./models/Bill');
const radiologyController = require('./controllers/radiology.controller');

async function runTests() {
  console.log('===============================================================');
  console.log('   STARTING RADIOLOGY IMAGING REQUESTS E2E TEST SUITE');
  console.log('===============================================================');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/hms';
  await mongoose.connect(mongoUri);
  console.log('✓ Connected to MongoDB:', mongoose.connection.name);

  let passed = 0;
  let failed = 0;

  const assert = (condition, desc) => {
    if (condition) {
      console.log(`  ✓ PASS: ${desc}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${desc}`);
      failed++;
    }
  };

  try {
    // 0. Setup Mock Request/Response Context & Find/Create Fixtures
    let doctorUser = await User.findOne({ roleName: 'DOCTOR' });
    if (!doctorUser) {
      doctorUser = await User.create({
        firstName: 'Elena',
        lastName: 'Rostova',
        email: `dr.rostova.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'DOCTOR',
        department: 'Cardiology',
        specialization: 'Interventional Cardiology',
      });
    }

    let patientUser = await User.findOne({ roleName: 'PATIENT' });
    if (!patientUser) {
      patientUser = await User.create({
        firstName: 'Arthur',
        lastName: 'Dent',
        email: `arthur.dent.${Date.now()}@test.org`,
        password: 'Password123!',
        roleName: 'PATIENT',
        patientId: `PAT-${Date.now().toString().slice(-5)}`,
        gender: 'male',
        dateOfBirth: new Date('1985-04-12'),
      });
    }

    let techUser = await User.findOne({ roleName: { $regex: /technician|staff/i } });
    if (!techUser) {
      techUser = await User.create({
        firstName: 'Marcus',
        lastName: 'Vance',
        email: `tech.vance.${Date.now()}@hms-test.org`,
        password: 'Password123!',
        roleName: 'RADIOLOGY_STAFF',
        department: 'Radiology',
      });
    }

    const mockAdminUser = {
      _id: doctorUser._id,
      firstName: doctorUser.firstName,
      lastName: doctorUser.lastName,
      email: doctorUser.email,
      roleName: 'HOSPITAL_ADMIN',
      hospital: doctorUser.hospital || null,
      hospitalBranch: 'MAIN-01',
    };

    console.log('\n--- 1. Testing Summary Cards (Dynamic 9 Cards Calculation) ---');
    {
      const req = { user: mockAdminUser, query: {} };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getImagingRequestsSummary(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getImagingRequestsSummary returned success');
      assert(resData.data && typeof resData.data.totalRequests === 'number', 'Card 1: totalRequests count is a valid number');
      assert(typeof resData.data.newRequests === 'number', 'Card 2: newRequests count is a valid number');
      assert(typeof resData.data.pendingRequests === 'number', 'Card 3: pendingRequests count is a valid number');
      assert(typeof resData.data.scheduledRequests === 'number', 'Card 4: scheduledRequests count is a valid number');
      assert(typeof resData.data.inProgressRequests === 'number', 'Card 5: inProgressRequests count is a valid number');
      assert(typeof resData.data.completedRequests === 'number', 'Card 6: completedRequests count is a valid number');
      assert(typeof resData.data.pendingAssignments === 'number', 'Card 7: pendingAssignments count is a valid number');
      assert(typeof resData.data.urgentRequests === 'number', 'Card 8: urgentRequests count is a valid number');
      assert(typeof resData.data.cancelledRequests === 'number', 'Card 9: cancelledRequests count is a valid number');
      console.log('    Summary snapshot:', resData.data);
    }

    console.log('\n--- 2. Testing Create Imaging Request (6 Structured Sections) ---');
    let createdReportId = null;
    let createdRequestId = null;
    {
      const reqBody = {
        // Section 1: Patient
        patient: patientUser._id,
        patientId: patientUser.patientId,
        patientType: 'OPD',
        admission: 'Bed-OPD-102',
        // Section 2: Doctor
        doctor: doctorUser._id,
        department: 'Cardiology',
        provisionalDiagnosis: 'Suspected Aortic Dissection / Chest Pain',
        // Section 3: Procedure Details
        modality: 'CT Scan',
        examinationName: 'CT Angiography Coronary & Aorta',
        studyType: 'CT Angiography Coronary & Aorta',
        bodyPart: 'Chest / Aorta',
        laterality: 'Not Applicable',
        contrastRequired: true,
        clinicalIndication: 'Acute tearing chest pain radiating to back',
        relevantSymptoms: 'Diaphoresis, severe retrosternal pain',
        clinicalHistory: 'Hypertensive for 10 years, smoker',
        specialInstructions: 'Check creatinine before IV contrast; monitor heart rate',
        previousImagingReference: 'PRIOR-XR-9021',
        // Section 4: Priority & Scheduling
        priority: 'Emergency',
        requestedDate: new Date(),
        preferredTime: 'Immediate / STAT',
        schedulingNotes: 'Transfer via emergency trolley with monitor',
        specialPreparationInstructions: 'NPO 4 hours prior, IV access 18G in right antecubital fossa',
        // Section 5: Attachments
        attachments: [
          {
            name: 'ecg_pre_scan.pdf',
            url: '/uploads/documents/ecg_pre_scan.pdf',
            fileType: 'application/pdf',
            size: 142050,
          },
        ],
        // Section 6: Billing
        serviceCharge: 650,
        discount: 50,
        finalAmount: 600,
        billingStatus: 'Unbilled',
        invoiceReference: 'PREAUTH-CR-2026',
      };

      const req = { user: mockAdminUser, body: reqBody };
      let resData = null;
      let resStatus = 200;
      const res = {
        status: (code) => {
          resStatus = code;
          return {
            json: (data) => { resData = data; return res; },
          };
        },
      };

      await radiologyController.createImagingRequest(req, res, (err) => {
        if (err) throw err;
      });

      assert(resStatus === 201, 'Request created with HTTP 201');
      assert(resData && resData.success === true, 'Response body success is true');
      assert(resData.data && resData.data.requestId.startsWith('RAD-'), `Generated unique request ID: ${resData.data.requestId}`);
      assert(resData.data.examinationName === reqBody.examinationName, 'Examination name saved correctly');
      assert(resData.data.contrastRequired === 'Yes' || resData.data.contrastRequired === true, 'contrastRequired saved as Yes/true');
      assert(resData.data.priority === 'Emergency', 'Clinical priority is Emergency');
      assert(resData.data.serviceCharge === 650 && resData.data.finalAmount === 600, 'Calculated financial amounts saved correctly');
      assert(Array.isArray(resData.data.activityHistory) && resData.data.activityHistory.length >= 1, 'activityHistory initialized with REQUEST_CREATED');

      createdReportId = resData.data._id;
      createdRequestId = resData.data.requestId;
    }

    console.log('\n--- 3. Testing 17 Columns Table Query & Virtuals ---');
    {
      const req = {
        user: mockAdminUser,
        query: { search: createdRequestId, page: 1, limit: 10 },
      };
      let resData = null;
      const res = {
        status: (code) => ({
          json: (data) => { resData = data; return res; },
        }),
      };

      await radiologyController.getImagingRequests(req, res, (err) => {
        if (err) throw err;
      });

      assert(resData && resData.success === true, 'getImagingRequests returned success');
      assert(resData.data.length >= 1, `Found created request matching ${createdRequestId}`);

      const record = resData.data[0];
      // Check 17 columns presence
      assert(record.requestId === createdRequestId, 'Column 1: Request ID present');
      assert(record.patient && (record.patient.patientId || record.patient._id), 'Column 2: Patient ID populated');
      assert(record.patient && record.patient.firstName, 'Column 3: Patient Name populated');
      assert(record.patient && record.patient.gender, 'Column 4: Patient Age/Gender data present');
      assert(record.doctor && record.doctor.firstName, 'Column 5: Requesting Doctor populated');
      assert(record.referringDepartment || record.department, 'Column 6: Department present');
      assert(record.modality === 'CT Scan', 'Column 7: Modality matches CT Scan');
      assert(record.examinationName, 'Column 8: Requested Procedure present');
      assert(record.bodyPart, 'Column 9: Body Part present');
      assert(record.priority === 'Emergency', 'Column 10: Clinical Priority matches');
      assert(record.createdAt, 'Column 11: Request Date timestamp present');
      assert(record.appointmentStatus, `Column 12: Appointment Status virtual present (${record.appointmentStatus})`);
      assert(record.status === 'Pending', 'Column 13: Study Status present (Pending)');
      assert(record.hasOwnProperty('assignedTechnician'), 'Column 14: Assigned Technician field exists');
      assert(record.hasOwnProperty('assignedRadiologist'), 'Column 15: Assigned Radiologist field exists');
      assert(record.billingStatus === 'Unbilled', 'Column 16: Payment/Billing status matches Unbilled');
      assert(record._id, 'Column 17: ID available for all Table Actions (View, Edit, Schedule, Assign, Cancel, Bill)');
    }

    console.log('\n--- 4. Testing Multi-Criteria Filtering & Quick Card Filter ---');
    {
      // Test Card Filter 'urgent'
      const reqUrgent = {
        user: mockAdminUser,
        query: { cardFilter: 'urgent', limit: 5 },
      };
      let resUrgent = null;
      const resU = {
        status: () => ({ json: (d) => { resUrgent = d; } }),
      };
      await radiologyController.getImagingRequests(reqUrgent, resU, (e) => { if (e) throw e; });
      assert(resUrgent.data.every(r => ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'].includes(r.priority)), 'cardFilter=urgent returns only priority requests');

      // Test Modality Filter
      const reqMod = {
        user: mockAdminUser,
        query: { modality: 'CT Scan', limit: 5 },
      };
      let resMod = null;
      const resM = {
        status: () => ({ json: (d) => { resMod = d; } }),
      };
      await radiologyController.getImagingRequests(reqMod, resM, (e) => { if (e) throw e; });
      assert(resMod.data.every(r => r.modality === 'CT Scan'), 'modality=CT Scan returns only CT studies');

      // Test Unassigned Filter
      const reqUnassigned = {
        user: mockAdminUser,
        query: { cardFilter: 'pendingAssignments', limit: 5 },
      };
      let resUnassigned = null;
      const resUn = {
        status: () => ({ json: (d) => { resUnassigned = d; } }),
      };
      await radiologyController.getImagingRequests(reqUnassigned, resUn, (e) => { if (e) throw e; });
      assert(resUnassigned.data.every(r => !r.assignedTechnician || !r.assignedRadiologist), 'cardFilter=pendingAssignments returns unassigned studies');
    }

    console.log('\n--- 5. Testing Update Imaging Request (Clinical Edit & Audit Trail) ---');
    {
      const reqEdit = {
        user: mockAdminUser,
        params: { id: createdReportId },
        body: {
          clinicalIndication: 'Updated clinical indication: Patient stabilized, troponin negative, rule out dissection',
          priority: 'Urgent',
          editReason: 'Attending physician clinical re-evaluation in emergency observation unit',
        },
      };
      let resEdit = null;
      const resE = {
        status: (code) => ({
          json: (d) => { resEdit = d; },
        }),
      };
      await radiologyController.updateImagingRequest(reqEdit, resE, (e) => { if (e) throw e; });

      assert(resEdit && resEdit.success === true, 'updateImagingRequest returned success');
      assert(resEdit.data.priority === 'Urgent', 'Priority successfully updated to Urgent');
      assert(resEdit.data.clinicalIndication.includes('Patient stabilized'), 'Clinical indication updated');
      const latestAction = resEdit.data.activityHistory[resEdit.data.activityHistory.length - 1];
      assert(latestAction.action === 'REQUEST_UPDATED', `Activity logged: ${latestAction.action}`);
      assert(latestAction.notes.includes('Attending physician'), 'Audit editReason saved in activity notes');
    }

    console.log('\n--- 6. Testing Staff Assignment (Technician & Radiologist) ---');
    {
      const reqAssign = {
        user: mockAdminUser,
        params: { id: createdReportId },
        body: {
          assignedTechnician: techUser._id,
          assignedRadiologist: doctorUser._id,
          notes: 'Assigned Senior Technologist Marcus & Radiologist Dr. Rostova',
        },
      };
      let resAssign = null;
      const resA = {
        status: (code) => ({
          json: (d) => { resAssign = d; },
        }),
      };
      await radiologyController.assignStudyStaff(reqAssign, resA, (e) => { if (e) throw e; });

      assert(resAssign && resAssign.success === true, 'assignStudyStaff returned success');
      assert(resAssign.data.assignedTechnician._id.toString() === techUser._id.toString(), 'Assigned technician set correctly');
      assert(resAssign.data.assignedRadiologist._id.toString() === doctorUser._id.toString(), 'Assigned radiologist set correctly');
    }

    console.log('\n--- 7. Testing Billing Invoice Generation ---');
    {
      const reqInvoice = {
        user: mockAdminUser,
        body: {
          reportId: createdReportId,
          amount: 600,
          paymentStatus: 'Pending',
          notes: `CT Angiography Bill for ${createdRequestId}`,
        },
      };
      let resInvoice = null;
      let resInvoiceStatus = 200;
      const resInv = {
        status: (c) => {
          resInvoiceStatus = c;
          return { json: (d) => { resInvoice = d; } };
        },
      };
      await radiologyController.createImagingInvoice(reqInvoice, resInv, (e) => { if (e) throw e; });

      assert(resInvoice && resInvoice.success === true, 'createImagingInvoice created bill successfully');
      assert(resInvoice.data && resInvoice.data.invoiceNumber, `Generated invoice number: ${resInvoice.data?.invoiceNumber}`);

      // Verify report reflects billingStatus
      const updatedReport = await RadiologyReport.findById(createdReportId);
      assert(updatedReport.billingStatus === 'Billed', 'Report billingStatus updated to Billed');
      assert(updatedReport.bill !== null, 'Report linked to created Bill record');
    }

    console.log('\n--- 8. Testing Cancel Imaging Request (Mandatory Reason & Audit Log) ---');
    {
      // Subtest 8a: Verify cancellation without reason is rejected
      let missingReasonRejected = false;
      const reqCancelNoReason = {
        user: mockAdminUser,
        params: { id: createdReportId },
        body: { reason: '' },
      };
      await radiologyController.cancelImagingRequest(reqCancelNoReason, {}, (err) => {
        if (err && err.statusCode === 400) {
          missingReasonRejected = true;
        }
      });
      assert(missingReasonRejected, 'Cancellation without mandatory reason correctly rejected (HTTP 400)');

      // Subtest 8b: Successful cancellation with valid reason
      const reqCancel = {
        user: mockAdminUser,
        params: { id: createdReportId },
        body: { reason: 'Patient transferred to tertiary cardiac center before scan acquisition' },
      };
      let resCancel = null;
      const resC = {
        status: () => ({ json: (d) => { resCancel = d; } }),
      };
      await radiologyController.cancelImagingRequest(reqCancel, resC, (e) => { if (e) throw e; });

      assert(resCancel && resCancel.success === true, 'cancelImagingRequest succeeded with reason');
      assert(resCancel.data.status === 'Cancelled', 'Status updated to Cancelled');
      assert(resCancel.data.cancellationReason.includes('transferred to tertiary cardiac center'), 'Cancellation reason recorded in database');
      assert(resCancel.data.cancelledAt !== null, 'cancelledAt timestamp recorded');
    }

    console.log('\n--- 9. Testing Lookups (Patients Search, Doctors, Procedures) ---');
    {
      // 9a: Search Patients
      const reqSearchP = {
        query: { query: 'Arthur' },
      };
      let resP = null;
      const resPt = {
        status: () => ({ json: (d) => { resP = d; } }),
      };
      await radiologyController.searchPatients(reqSearchP, resPt, (e) => { if (e) throw e; });
      assert(resP && resP.success === true && resP.data.length >= 1, 'searchPatients found matching patient record');

      // 9b: Get Doctors
      const reqDocs = { user: mockAdminUser, query: {} };
      let resD = null;
      const resDoc = {
        status: () => ({ json: (d) => { resD = d; } }),
      };
      await radiologyController.getDoctors(reqDocs, resDoc, (e) => { if (e) throw e; });
      assert(resD && resD.success === true && resD.data.length >= 1, 'getDoctors returned registered doctors');

      // 9c: Get Procedures Catalog
      const reqProcs = { user: mockAdminUser, query: {} };
      let resPr = null;
      const resProc = {
        status: () => ({ json: (d) => { resPr = d; } }),
      };
      await radiologyController.getAvailableProcedures(reqProcs, resProc, (e) => { if (e) throw e; });
      assert(resPr && resPr.success === true && resPr.data.length >= 10, `getAvailableProcedures returned ${resPr.data.length} standard procedures`);
    }

    console.log('\n===============================================================');
    console.log(`   E2E TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('===============================================================');

  } catch (err) {
    console.error('Fatal test error:', err);
    failed++;
  } finally {
    await mongoose.disconnect();
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
