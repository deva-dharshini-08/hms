/**
 * Isolated Demo Data Seeder for All 12 HMS Portals
 *
 * SAFETY GUARANTEES:
 * 1. Reads ONLY `server/.env.demo` (never `server/.env` or `MONGODB_URI`).
 * 2. Aborts if NODE_ENV === 'production', if URI uses mongodb+srv:// / Atlas,
 *    or if target database name is not strictly `hms_demo`.
 * 3. Every seeded document carries `isDemoData: true` and `demoSeedBatch: 'HMS_DEMO_V1'`.
 * 4. `--dry-run` validates all documents in-memory with Mongoose `validateSync()`
 *    without connecting to or writing to any database.
 * 5. `--reset` deletes ONLY `{ isDemoData: true, demoSeedBatch: 'HMS_DEMO_V1' }`.
 *
 * Usage:
 *   node server/src/seedDemoAllPortals.js --dry-run
 *   node server/src/seedDemoAllPortals.js
 *   node server/src/seedDemoAllPortals.js --reset
 */

const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DEMO_BATCH = 'HMS_DEMO_V1';
const DEMO_DB_NAME = 'hms_demo';
const DEMO_PASSWORD = 'DemoUser@2026!'; // Fictional demo-only credential

// Load ONLY server/.env.demo
const envDemoPath = path.resolve(__dirname, '../.env.demo');
const envResult = dotenv.config({ path: envDemoPath, override: true });
if (envResult.error) {
  console.error(`ABORT: Could not load ${envDemoPath}: ${envResult.error.message}`);
  process.exit(1);
}

// Models
const Role = require('./models/Role');
const User = require('./models/User');
const HospitalSetting = require('./models/HospitalSetting');
const Department = require('./models/Department');
const Bed = require('./models/Bed');
const ReceptionSetting = require('./models/ReceptionSetting');
const Appointment = require('./models/Appointment');
const MedicalRecord = require('./models/MedicalRecord');
const Prescription = require('./models/Prescription');
const InpatientAdmission = require('./models/InpatientAdmission');
const NurseVital = require('./models/NurseVital');
const NurseMedication = require('./models/NurseMedication');
const NurseNote = require('./models/NurseNote');
const NurseCareTask = require('./models/NurseCareTask');
const DoctorInstruction = require('./models/DoctorInstruction');
const NurseFluidLog = require('./models/NurseFluidLog');
const ShiftHandover = require('./models/ShiftHandover');
const EmergencyAlert = require('./models/EmergencyAlert');
const Supplier = require('./models/Supplier');
const PurchaseOrder = require('./models/PurchaseOrder');
const Bill = require('./models/Bill');
const LaboratorySetting = require('./models/LaboratorySetting');
const LabTest = require('./models/LabTest');
const LabReport = require('./models/LabReport');
const RadiologySetting = require('./models/RadiologySetting');
const RadiologyEquipment = require('./models/RadiologyEquipment');
const RadiologyAppointment = require('./models/RadiologyAppointment');
const RadiologyReport = require('./models/RadiologyReport');
const Attendance = require('./models/Attendance');
const Shift = require('./models/Shift');
const ShiftAssignment = require('./models/ShiftAssignment');
const Roster = require('./models/Roster');
const Leave = require('./models/Leave');
const LeaveBalance = require('./models/LeaveBalance');
const SalaryStructure = require('./models/SalaryStructure');
const Payroll = require('./models/Payroll');
const Payslip = require('./models/Payslip');
const OperationTheatre = require('./models/OperationTheatre');
const OTEquipment = require('./models/OTEquipment');
const OTConsumable = require('./models/OTConsumable');
const SurgicalTeam = require('./models/SurgicalTeam');
const Surgery = require('./models/Surgery');
const PostOpRecovery = require('./models/PostOpRecovery');
const Notification = require('./models/Notification');
const AuditLog = require('./models/AuditLog');

function assertDemoEnvironment() {
  const nodeEnv = process.env.NODE_ENV;
  const demoUri = process.env.MONGODB_DEMO_URI;
  const batch = process.env.DEMO_SEED_BATCH || DEMO_BATCH;

  if (nodeEnv === 'production') {
    throw new Error('ABORT: NODE_ENV is production. Demo seeding is forbidden.');
  }
  if (!demoUri) {
    throw new Error('ABORT: MONGODB_DEMO_URI is missing from server/.env.demo.');
  }
  const lowerUri = demoUri.toLowerCase();
  if (lowerUri.startsWith('mongodb+srv://') || lowerUri.includes('mongodb.net') || lowerUri.includes('atlas')) {
    throw new Error('ABORT: MONGODB_DEMO_URI appears to reference MongoDB Atlas/SRV. Only local hms_demo is allowed.');
  }

  let parsedDbName = '';
  try {
    const url = new URL(demoUri);
    parsedDbName = url.pathname.replace(/^\//, '').split('?')[0];
  } catch (err) {
    throw new Error(`ABORT: Invalid MONGODB_DEMO_URI format: ${err.message}`);
  }

  if (parsedDbName !== DEMO_DB_NAME) {
    throw new Error(`ABORT: Target database must be "${DEMO_DB_NAME}", got "${parsedDbName}".`);
  }
  if (batch !== DEMO_BATCH) {
    throw new Error(`ABORT: DEMO_SEED_BATCH must be "${DEMO_BATCH}", got "${batch}".`);
  }

  return { demoUri, dbName: parsedDbName, batch };
}

function demoMeta(extra = {}) {
  return {
    ...extra,
    isDemoData: true,
    demoSeedBatch: DEMO_BATCH,
  };
}

function oid() {
  return new mongoose.Types.ObjectId();
}

function dateOffset(days, hours = 9, minutes = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

function dateStr(d) {
  return d.toISOString().split('T')[0];
}

function buildDemoDataset(roleMap, hashedPassword) {
  const today = dateOffset(0, 9, 0);
  const todayStr = dateStr(today);
  const yesterday = dateOffset(-1, 9, 0);
  const yesterdayStr = dateStr(yesterday);
  const tomorrow = dateOffset(1, 10, 0);
  const tomorrowStr = dateStr(tomorrow);

  // 1. Hospital & Admin Foundation
  const hospitalId = oid();
  const hospitalSettings = [
    demoMeta({
      _id: hospitalId,
      hospitalName: 'Arogya Demo Multi-Specialty Hospital',
      hospitalCode: 'HMS-DEMO-01',
      tagline: 'Demo Healthcare Excellence (Fictional Sandbox)',
      email: 'contact@demo.hms.local',
      phone: '+91-90000-0100',
      website: 'https://demo.hms.local',
      address: {
        street: '100 Demo Health Avenue',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        postalCode: '560001',
      },
      currency: 'INR',
      currencySymbol: '₹',
      timezone: 'Asia/Kolkata',
      status: 'active',
    }),
  ];

  const deptMap = {
    cardiology: oid(),
    orthopedics: oid(),
    generalMed: oid(),
    diagnostics: oid(),
    nursing: oid(),
  };

  const departments = [
    demoMeta({ _id: deptMap.cardiology, hospital: hospitalId, name: 'Cardiology', code: 'DEMO-CARD', description: 'Cardiac care and interventional cardiology' }),
    demoMeta({ _id: deptMap.orthopedics, hospital: hospitalId, name: 'Orthopedics', code: 'DEMO-ORTH', description: 'Bone, joint, and trauma surgery' }),
    demoMeta({ _id: deptMap.generalMed, hospital: hospitalId, name: 'General Medicine', code: 'DEMO-GMED', description: 'Internal medicine and inpatient care' }),
    demoMeta({ _id: deptMap.diagnostics, hospital: hospitalId, name: 'Diagnostics & Imaging', code: 'DEMO-DIAG', description: 'Laboratory and Radiology services' }),
    demoMeta({ _id: deptMap.nursing, hospital: hospitalId, name: 'Nursing Services', code: 'DEMO-NURS', description: 'Inpatient nursing stations' }),
  ];

  const receptionSettings = [
    demoMeta({
      _id: oid(),
      hospital: hospitalId,
      billing: {
        defaultPaymentMethod: 'UPI / QR',
        currency: 'INR',
        currencySymbol: '₹',
      },
    }),
  ];

  // 2. Users across all 12 Portals (clearly fictional)
  const u = {
    superAdmin: oid(),
    hospitalAdmin: oid(),
    doctor1: oid(),
    doctor2: oid(),
    nurse1: oid(),
    nurse2: oid(),
    receptionist: oid(),
    pharmacist: oid(),
    labTech: oid(),
    radiologyStaff: oid(),
    billingStaff: oid(),
    otStaff: oid(),
    hrStaff: oid(),
    patient1: oid(),
    patient2: oid(),
    patient3: oid(),
    patient4: oid(),
  };

  const users = [
    demoMeta({ _id: u.superAdmin, firstName: 'Aarav', lastName: 'Mehta', email: 'superadmin@demo.hms.local', password: hashedPassword, role: roleMap.SUPER_ADMIN, phone: '+91-90000-0101', gender: 'male', status: 'active', department: 'Administration', employeeId: 'DEMO-EMP-001', hospital: hospitalId }),
    demoMeta({ _id: u.hospitalAdmin, firstName: 'Kavya', lastName: 'Nair', email: 'admin@demo.hms.local', password: hashedPassword, role: roleMap.HOSPITAL_ADMIN, phone: '+91-90000-0102', gender: 'female', status: 'active', department: 'Administration', employeeId: 'DEMO-EMP-002', hospital: hospitalId }),
    demoMeta({ _id: u.doctor1, firstName: 'Dr. Rohan', lastName: 'Kulkarni', email: 'doctor.cardio@demo.hms.local', password: hashedPassword, role: roleMap.DOCTOR, phone: '+91-90000-0103', gender: 'male', status: 'active', department: 'Cardiology', specialization: 'Interventional Cardiology', employeeId: 'DEMO-EMP-003', hospital: hospitalId }),
    demoMeta({ _id: u.doctor2, firstName: 'Dr. Meera', lastName: 'Subramanian', email: 'doctor.ortho@demo.hms.local', password: hashedPassword, role: roleMap.DOCTOR, phone: '+91-90000-0104', gender: 'female', status: 'active', department: 'Orthopedics', specialization: 'Orthopedic Surgery', employeeId: 'DEMO-EMP-004', hospital: hospitalId }),
    demoMeta({ _id: u.nurse1, firstName: 'Ananya', lastName: 'Iyer', email: 'nurse.ward3a@demo.hms.local', password: hashedPassword, role: roleMap.NURSE, phone: '+91-90000-0105', gender: 'female', status: 'active', department: 'Nursing Services', employeeId: 'DEMO-EMP-005', hospital: hospitalId }),
    demoMeta({ _id: u.nurse2, firstName: 'Vikram', lastName: 'Das', email: 'nurse.icu@demo.hms.local', password: hashedPassword, role: roleMap.NURSE, phone: '+91-90000-0106', gender: 'male', status: 'active', department: 'Nursing Services', employeeId: 'DEMO-EMP-006', hospital: hospitalId }),
    demoMeta({ _id: u.receptionist, firstName: 'Priya', lastName: 'Menon', email: 'reception@demo.hms.local', password: hashedPassword, role: roleMap.RECEPTIONIST, phone: '+91-90000-0107', gender: 'female', status: 'active', department: 'Front Desk', employeeId: 'DEMO-EMP-007', hospital: hospitalId }),
    demoMeta({ _id: u.pharmacist, firstName: 'Siddharth', lastName: 'Rao', email: 'pharmacy@demo.hms.local', password: hashedPassword, role: roleMap.PHARMACIST, phone: '+91-90000-0108', gender: 'male', status: 'active', department: 'Pharmacy', employeeId: 'DEMO-EMP-008', hospital: hospitalId }),
    demoMeta({ _id: u.labTech, firstName: 'Neha', lastName: 'Verma', email: 'lab@demo.hms.local', password: hashedPassword, role: roleMap.LAB_TECH, phone: '+91-90000-0109', gender: 'female', status: 'active', department: 'Diagnostics & Imaging', employeeId: 'DEMO-EMP-009', hospital: hospitalId }),
    demoMeta({ _id: u.radiologyStaff, firstName: 'Karthik', lastName: 'Reddy', email: 'radiology@demo.hms.local', password: hashedPassword, role: roleMap.RADIOLOGY_STAFF, phone: '+91-90000-0110', gender: 'male', status: 'active', department: 'Diagnostics & Imaging', employeeId: 'DEMO-EMP-010', hospital: hospitalId }),
    demoMeta({ _id: u.billingStaff, firstName: 'Deepa', lastName: 'Joshi', email: 'billing@demo.hms.local', password: hashedPassword, role: roleMap.BILLING_STAFF, phone: '+91-90000-0111', gender: 'female', status: 'active', department: 'Billing & Accounts', employeeId: 'DEMO-EMP-011', hospital: hospitalId }),
    demoMeta({ _id: u.otStaff, firstName: 'Arjun', lastName: 'Patel', email: 'ot@demo.hms.local', password: hashedPassword, role: roleMap.OT_STAFF, phone: '+91-90000-0112', gender: 'male', status: 'active', department: 'Operation Theatre', employeeId: 'DEMO-EMP-012', hospital: hospitalId }),
    demoMeta({ _id: u.hrStaff, firstName: 'Shruti', lastName: 'Kapoor', email: 'hr@demo.hms.local', password: hashedPassword, role: roleMap.HR_STAFF, phone: '+91-90000-0113', gender: 'female', status: 'active', department: 'Human Resources', employeeId: 'DEMO-EMP-013', hospital: hospitalId }),
    demoMeta({ _id: u.patient1, firstName: 'Ramesh', lastName: 'Babu', email: 'patient.ramesh@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, phone: '+91-90000-0201', gender: 'male', bloodGroup: 'O+', patientStatus: 'admitted', status: 'active', patientId: 'DEMO-PAT-001', hospital: hospitalId }),
    demoMeta({ _id: u.patient2, firstName: 'Lakshmi', lastName: 'Devi', email: 'patient.lakshmi@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, phone: '+91-90000-0202', gender: 'female', bloodGroup: 'A+', patientStatus: 'admitted', status: 'active', patientId: 'DEMO-PAT-002', hospital: hospitalId }),
    demoMeta({ _id: u.patient3, firstName: 'Farhan', lastName: 'Khan', email: 'patient.farhan@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, phone: '+91-90000-0203', gender: 'male', bloodGroup: 'B+', patientStatus: 'active', status: 'active', patientId: 'DEMO-PAT-003', hospital: hospitalId }),
    demoMeta({ _id: u.patient4, firstName: 'Sunita', lastName: 'Deshmukh', email: 'patient.sunita@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, phone: '+91-90000-0204', gender: 'female', bloodGroup: 'AB+', patientStatus: 'active', status: 'active', patientId: 'DEMO-PAT-004', hospital: hospitalId }),
  ];

  // 3. Beds & Reception / OPD
  const beds = [
    demoMeta({ _id: oid(), bedNumber: 'DEMO-301-A', room: '301', ward: 'Ward 3A', type: 'Standard', status: 'Occupied', hospitalBranch: 'MAIN-DEMO', dailyRate: 2500 }),
    demoMeta({ _id: oid(), bedNumber: 'DEMO-302-A', room: '302', ward: 'Ward 3A', type: 'Semi-Private', status: 'Occupied', hospitalBranch: 'MAIN-DEMO', dailyRate: 4000 }),
    demoMeta({ _id: oid(), bedNumber: 'DEMO-303-A', room: '303', ward: 'Ward 3A', type: 'Standard', status: 'Available', hospitalBranch: 'MAIN-DEMO', dailyRate: 2500 }),
    demoMeta({ _id: oid(), bedNumber: 'DEMO-ICU-01', room: 'ICU-1', ward: 'ICU', type: 'ICU', status: 'Available', hospitalBranch: 'MAIN-DEMO', dailyRate: 8500 }),
  ];

  const appointments = [
    demoMeta({ _id: oid(), patient: u.patient3, doctor: u.doctor1, department: 'Cardiology', appointmentDate: today, appointmentTime: '10:00 AM', reason: 'Routine cardiac follow-up and ECG review', status: 'Confirmed', checkInStatus: 'Checked In', visitType: 'Follow-up', billingStatus: 'Paid', priority: 'Normal', queueStatus: 'Waiting' }),
    demoMeta({ _id: oid(), patient: u.patient4, doctor: u.doctor2, department: 'Orthopedics', appointmentDate: today, appointmentTime: '11:30 AM', reason: 'Right knee pain assessment', status: 'Checked In', checkInStatus: 'Checked In', visitType: 'Consultation', billingStatus: 'Pending', priority: 'Normal', queueStatus: 'In Consultation' }),
    demoMeta({ _id: oid(), patient: u.patient1, doctor: u.doctor1, department: 'Cardiology', appointmentDate: yesterday, appointmentTime: '09:30 AM', reason: 'Pre-admission chest discomfort evaluation', status: 'Completed', checkInStatus: 'Checked Out', visitType: 'Emergency', billingStatus: 'Paid', priority: 'Urgent', queueStatus: 'Completed' }),
  ];

  // 4. Doctor Clinical Records & Prescriptions
  const medicalRecords = [
    demoMeta({ _id: oid(), patient: u.patient1, doctor: u.doctor1, diagnosis: 'Unstable Angina — Under Monitoring (Demo)', symptoms: ['Mild chest tightness', 'Exertional dyspnea'], notes: 'Admitted to Ward 3A for cardiac telemetry and serial troponin monitoring.' }),
    demoMeta({ _id: oid(), patient: u.patient2, doctor: u.doctor2, diagnosis: 'Post-Op Right Total Knee Replacement (Demo)', symptoms: ['Post-surgical knee soreness'], notes: 'Day 1 post-op. Physiotherapy and DVT prophylaxis initiated.' }),
  ];

  const prescription1Id = oid();
  const prescriptions = [
    demoMeta({
      _id: prescription1Id,
      patient: u.patient1,
      doctor: u.doctor1,
      diagnosis: 'Unstable Angina (Demo)',
      status: 'Active',
      medicines: [
        { name: 'Atorvastatin 20mg', dosage: '20 mg', frequency: 'Once daily at night', duration: '30 days' },
        { name: 'Clopidogrel 75mg', dosage: '75 mg', frequency: 'Once daily', duration: '30 days' },
      ],
    }),
    demoMeta({
      _id: oid(),
      patient: u.patient2,
      doctor: u.doctor2,
      diagnosis: 'Post-Op Analgesia (Demo)',
      status: 'Active',
      medicines: [
        { name: 'Paracetamol 650mg', dosage: '650 mg', frequency: 'TID', duration: '5 days' },
        { name: 'Enoxaparin 40mg SC', dosage: '40 mg', frequency: 'Once daily', duration: '7 days' },
      ],
    }),
  ];

  // 5. Inpatient & Nursing Station
  const inpatientAdmissions = [
    demoMeta({ _id: oid(), admissionId: 'DEMO-ADM-2026-001', patient: u.patient1, patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', gender: 'Male', ward: 'Ward 3A', room: '301', bed: 'DEMO-301-A', admissionType: 'Emergency', admissionSource: 'Emergency', bedAllocationStatus: 'Allocated', status: 'Admitted', priority: 'Urgent', attendingDoctor: u.doctor1, attendingDoctorName: 'Dr. Rohan Kulkarni', department: 'Cardiology', acuity: 'Monitoring', billingStatus: 'Partially Paid' }),
    demoMeta({ _id: oid(), admissionId: 'DEMO-ADM-2026-002', patient: u.patient2, patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', gender: 'Female', ward: 'Ward 3A', room: '302', bed: 'DEMO-302-A', admissionType: 'Elective', admissionSource: 'OPD', bedAllocationStatus: 'Allocated', status: 'Admitted', priority: 'Normal', attendingDoctor: u.doctor2, attendingDoctorName: 'Dr. Meera Subramanian', department: 'Orthopedics', acuity: 'Post-Op', billingStatus: 'Pending' }),
  ];

  const nurseVitals = [
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', bp: '132/84', hr: 78, spo2: 98, temp: '98.4°F', recordedBy: u.nurse1 }),
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', bp: '124/78', hr: 74, spo2: 99, temp: '98.6°F', recordedBy: u.nurse1 }),
  ];

  const nurseMedications = [
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', drugName: 'Atorvastatin 20mg', dosage: '20 mg', route: 'Oral', frequency: 'OD', dueTime: '09:00 PM', status: 'Due', pharmacyStatus: 'Dispensed' }),
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', drugName: 'Paracetamol 650mg', dosage: '650 mg', route: 'Oral', frequency: 'TID', dueTime: '02:00 PM', status: 'Given', pharmacyStatus: 'Dispensed' }),
  ];

  const nurseNotes = [
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', author: u.nurse1, shift: 'Morning Shift', category: 'Routine Care', note: 'Patient comfortable, vitals stable, telemetry sinus rhythm.' }),
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', author: u.nurse1, shift: 'Morning Shift', category: 'Post-Op Assessment', note: 'Surgical dressing clean and dry; neurovascular check intact.' }),
  ];

  const nurseCareTasks = [
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', task: '4-hourly ECG and BP monitoring', category: 'Assessment', priority: 'High' }),
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', task: 'Assist with post-op bedside mobilization', category: 'Mobility', priority: 'Medium' }),
  ];

  const doctorInstructions = [
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', doctorName: 'Dr. Rohan Kulkarni', instruction: 'Repeat Troponin-I at 18:00 and keep NPO after midnight if angiogram planned.', priority: 'Urgent', status: 'Acknowledged' }),
  ];

  const nurseFluidLogs = [
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', type: 'Intake', category: 'Oral Water', volume: 500, recordedBy: u.nurse1 }),
    demoMeta({ _id: oid(), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', type: 'Output', category: 'Urine', volume: 420, recordedBy: u.nurse1 }),
  ];

  const shiftHandovers = [
    demoMeta({ _id: oid(), handoverCode: 'DEMO-HO-2026-001', nurse: u.nurse1, nurseName: 'Ananya Iyer', shift: 'Morning Shift', status: 'Submitted', ward: 'Ward 3A', summary: '2 demo inpatients stable. Ramesh Babu awaiting evening Troponin.' }),
  ];

  const emergencyAlerts = [
    demoMeta({ _id: oid(), alertCode: 'DEMO-ALT-2026-001', room: '301', bed: 'DEMO-301-A', patientName: 'Ramesh Babu', type: 'Bedside Call Light', category: 'Bedside Call Light', urgency: 'Normal', priority: 'Normal', status: 'Active', message: 'Patient requesting water and pillow adjustment (Demo).' }),
  ];

  // 6. Pharmacy & Billing (INR ₹)
  const suppliers = [
    demoMeta({ _id: oid(), supplierId: 'DEMO-SUP-001', companyName: 'MedLife Demo Pharma Distributors Pvt Ltd', phone: '+91-90000-0301', email: 'orders@medlifedemo.hms.local', status: 'Active' }),
  ];

  const purchaseOrders = [
    demoMeta({ _id: oid(), poNumber: 'DEMO-PO-2026-001', supplierId: 'DEMO-SUP-001', supplierName: 'MedLife Demo Pharma Distributors Pvt Ltd', orderDate: todayStr, subtotal: 45000, grandTotal: 50400, status: 'Ordered' }),
  ];

  const bills = [
    demoMeta({ _id: oid(), invoiceNumber: 'DEMO-INV-2026-001', patient: u.patient1, patientName: 'Ramesh Babu', billingType: 'IPD', totalAmount: 18500, netAmount: 18500, paidAmount: 10000, invoiceStatus: 'Partially Paid', paymentStatus: 'Partially Paid', currency: 'INR' }),
    demoMeta({ _id: oid(), invoiceNumber: 'DEMO-INV-2026-002', patient: u.patient3, patientName: 'Farhan Khan', billingType: 'OPD', totalAmount: 1200, netAmount: 1200, paidAmount: 1200, invoiceStatus: 'Paid', paymentStatus: 'Paid', currency: 'INR' }),
    demoMeta({ _id: oid(), invoiceNumber: 'DEMO-INV-2026-003', patient: u.patient2, patientName: 'Lakshmi Devi', billingType: 'Pharmacy', totalAmount: 3450, netAmount: 3450, paidAmount: 0, invoiceStatus: 'Issued', paymentStatus: 'Pending', currency: 'INR' }),
  ];

  // 7. Laboratory (INR ₹)
  const laboratorySettings = [
    demoMeta({ _id: oid(), hospital: hospitalId, branchCode: 'MAIN-DEMO', workflow: { defaultPriority: 'Routine' }, sampleTracking: { barcodeFormat: 'CODE128' }, testProcessing: { defaultProcessingPriority: 'Normal' } }),
  ];

  const labTests = [
    demoMeta({ _id: oid(), testCode: 'DEMO-LAB-CBC', testName: 'Complete Blood Count (CBC)', sampleType: 'EDTA Whole Blood', testType: 'Panel', price: 450, currency: 'INR' }),
    demoMeta({ _id: oid(), testCode: 'DEMO-LAB-TROP', testName: 'High-Sensitivity Troponin-I', sampleType: 'Serum', testType: 'Individual', price: 1400, currency: 'INR' }),
  ];

  const labReports = [
    demoMeta({ _id: oid(), requestId: 'DEMO-LREQ-2026-001', reportNumber: 'DEMO-LRPT-2026-001', patient: u.patient1, doctor: u.doctor1, testName: 'High-Sensitivity Troponin-I', category: 'Biochemistry', priority: 'Urgent', status: 'Verified', billingStatus: 'Paid', reportStatus: 'Published' }),
    demoMeta({ _id: oid(), requestId: 'DEMO-LREQ-2026-002', reportNumber: 'DEMO-LRPT-2026-002', patient: u.patient2, doctor: u.doctor2, testName: 'Complete Blood Count (CBC)', category: 'Hematology', priority: 'Routine', status: 'Processing', billingStatus: 'Pending', reportStatus: 'Eligible' }),
  ];

  // 8. Radiology
  const radiologySettings = [
    demoMeta({ _id: oid(), hospital: hospitalId, branchCode: 'MAIN-DEMO' }),
  ];

  const radiologyEquipment = [
    demoMeta({ _id: oid(), name: 'Demo 1.5T MRI Scanner', modality: 'MRI', status: 'Available' }),
    demoMeta({ _id: oid(), name: 'Demo 64-Slice CT Scanner', modality: 'CT Scan', status: 'In Use' }),
  ];

  const radReport1Id = oid();
  const radiologyReports = [
    demoMeta({ _id: radReport1Id, requestId: 'DEMO-RREQ-2026-001', patient: u.patient2, doctor: u.doctor2, examinationName: 'X-Ray Right Knee AP/Lateral', modality: 'X-Ray', patientType: 'IPD', priority: 'Routine', status: 'Verified', billingStatus: 'Billed' }),
  ];

  const radiologyAppointments = [
    demoMeta({ _id: oid(), appointmentId: 'DEMO-RAPT-2026-001', request: radReport1Id, patient: u.patient2, modality: 'X-Ray', procedure: 'X-Ray Right Knee AP/Lateral', appointmentDate: today, startTime: '11:00', endTime: '11:30', priority: 'Routine', status: 'Completed', confirmationStatus: 'Confirmed' }),
  ];

  // 9. HR & Payroll (INR ₹)
  const shiftMorningId = oid();
  const shifts = [
    demoMeta({ _id: shiftMorningId, shiftId: 'DEMO-SHF-MORN', name: 'Morning Shift', code: 'DEMO-MORN', hospital: hospitalId, startTime: '07:00', endTime: '15:00', category: 'morning' }),
  ];

  const shiftAssignments = [
    demoMeta({ _id: oid(), assignmentId: 'DEMO-SASG-001', hospital: hospitalId, department: 'Nursing Services', employee: u.nurse1, shift: shiftMorningId, shiftName: 'Morning Shift', shiftStartTime: '07:00', shiftEndTime: '15:00', date: today, dateStr: todayStr, shiftCategory: 'morning', status: 'confirmed' }),
  ];

  const rosters = [
    demoMeta({ _id: oid(), rosterId: 'DEMO-ROS-2026-12', title: 'December 2026 Demo Ward 3A Roster', hospital: hospitalId, startDate: today, endDate: dateOffset(6, 18, 0), periodType: 'weekly', status: 'published' }),
  ];

  const attendances = [
    demoMeta({ _id: oid(), employee: u.nurse1, hospital: hospitalId, department: 'Nursing Services', date: today, dateStr: todayStr, status: 'present', correctionStatus: 'none' }),
    demoMeta({ _id: oid(), employee: u.doctor1, hospital: hospitalId, department: 'Cardiology', date: today, dateStr: todayStr, status: 'present', correctionStatus: 'none' }),
  ];

  const leaves = [
    demoMeta({ _id: oid(), leaveId: 'DEMO-LVE-2026-001', doctor: u.doctor2, leaveType: 'Casual Leave', startDate: tomorrow, endDate: tomorrow, daysCount: 1, reason: 'Family function (Demo)', status: 'Approved', halfDayType: 'None' }),
  ];

  const leaveBalances = [
    demoMeta({ _id: oid(), employee: u.nurse1, hospital: hospitalId, year: 2026 }),
    demoMeta({ _id: oid(), employee: u.doctor1, hospital: hospitalId, year: 2026 }),
  ];

  const salaryStructures = [
    demoMeta({ _id: oid(), employee: u.doctor1, hospital: hospitalId, baseSalary: 180000, currency: 'INR', payFrequency: 'monthly' }),
    demoMeta({ _id: oid(), employee: u.nurse1, hospital: hospitalId, baseSalary: 45000, currency: 'INR', payFrequency: 'monthly' }),
  ];

  const payrollId = oid();
  const payrolls = [
    demoMeta({ _id: payrollId, payrollId: 'DEMO-PAY-2026-11', hospital: hospitalId, period: '2026-11', periodName: 'November 2026 (Demo)', startDate: dateOffset(-30, 0, 0), endDate: yesterday, status: 'processed' }),
  ];

  const payslips = [
    demoMeta({ _id: oid(), payslipId: 'DEMO-SLP-2026-11-01', payroll: payrollId, employee: u.doctor1, hospital: hospitalId, department: 'Cardiology', period: '2026-11', periodName: 'November 2026 (Demo)', baseSalary: 180000, grossSalary: 210000, netSalary: 189000, currency: 'INR', paymentMethod: 'bank_transfer', paymentStatus: 'paid' }),
    demoMeta({ _id: oid(), payslipId: 'DEMO-SLP-2026-11-02', payroll: payrollId, employee: u.nurse1, hospital: hospitalId, department: 'Nursing Services', period: '2026-11', periodName: 'November 2026 (Demo)', baseSalary: 45000, grossSalary: 52000, netSalary: 48500, currency: 'INR', paymentMethod: 'bank_transfer', paymentStatus: 'paid' }),
  ];

  // 10. Operation Theatre (OT)
  const otRoom1Id = oid();
  const operationTheatres = [
    demoMeta({ _id: otRoom1Id, theatreId: 'DEMO-OT-01', name: 'OT Suite 1 — Major Cardiac & Ortho (Demo)', hospital: hospitalId, theatreType: 'Major', status: 'reserved', occupancyStatus: 'reserved' }),
    demoMeta({ _id: oid(), theatreId: 'DEMO-OT-02', name: 'OT Suite 2 — Emergency (Demo)', hospital: hospitalId, theatreType: 'Emergency', status: 'available', occupancyStatus: 'vacant' }),
  ];

  const otEquipment = [
    demoMeta({ _id: oid(), equipmentId: 'DEMO-OTEQ-001', name: 'Anesthesia Workstation Pro (Demo)', hospital: hospitalId, category: 'Anesthesia', status: 'available' }),
  ];

  const otConsumables = [
    demoMeta({ _id: oid(), itemCode: 'DEMO-OTCON-001', itemName: 'Vicryl 2-0 Absorbable Sutures (Demo)', hospital: hospitalId, category: 'Sutures', expiryDate: dateOffset(180, 0, 0) }),
  ];

  const surgicalTeams = [
    demoMeta({ _id: oid(), teamCode: 'DEMO-TEAM-01', name: 'Ortho Surgical Team Alpha (Demo)', hospital: hospitalId, department: 'Orthopedics', teamLeader: u.doctor2, teamLeaderName: 'Dr. Meera Subramanian', status: 'active' }),
  ];

  const surgery1Id = oid();
  const surgeries = [
    demoMeta({ _id: surgery1Id, bookingId: 'DEMO-SURG-2026-001', patient: u.patient2, patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', hospital: hospitalId, department: 'Orthopedics', procedureName: 'Right Total Knee Replacement (Demo)', operationTheatre: otRoom1Id, theatreName: 'OT Suite 1 — Major Cardiac & Ortho (Demo)', scheduledDate: tomorrow, scheduledDateStr: tomorrowStr, scheduledStartTime: '09:00', scheduledEndTime: '11:30', leadSurgeon: u.doctor2, leadSurgeonName: 'Dr. Meera Subramanian', procedureCategory: 'Elective', priority: 'elective', anesthesiaType: 'Spinal', status: 'scheduled' }),
  ];

  const postOpRecoveries = [
    demoMeta({ _id: oid(), recoveryId: 'DEMO-REC-2026-001', hospital: hospitalId, patient: u.patient2, patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', surgery: surgery1Id, surgeryBookingId: 'DEMO-SURG-2026-001', procedureName: 'Right Total Knee Replacement (Demo)', leadSurgeon: u.doctor2, leadSurgeonName: 'Dr. Meera Subramanian', recoveryBed: 'DEMO-PACU-01', status: 'admitted' }),
  ];

  // 11. Notifications & Audit Logs
  const notifications = [
    demoMeta({ _id: oid(), recipient: u.nurse1, title: 'New Physician Instruction (Demo)', message: 'Dr. Rohan Kulkarni ordered repeat Troponin-I at 18:00 for Ramesh Babu.', priority: 'high', channel: 'in_app', deliveryStatus: 'Delivered' }),
    demoMeta({ _id: oid(), recipient: u.doctor1, title: 'Lab Result Verified (Demo)', message: 'High-Sensitivity Troponin-I for Ramesh Babu is published.', priority: 'medium', channel: 'in_app', deliveryStatus: 'Delivered' }),
  ];

  const auditLogs = [
    demoMeta({ _id: oid(), action: 'DEMO_SEED_INITIALIZED', module: 'SYSTEM', user: u.superAdmin, status: 'SUCCESS', details: { batch: DEMO_BATCH, database: DEMO_DB_NAME } }),
  ];

  return [
    { name: 'HospitalSetting', model: HospitalSetting, docs: hospitalSettings, keyField: 'hospitalCode' },
    { name: 'Department', model: Department, docs: departments, keyField: 'code' },
    { name: 'ReceptionSetting', model: ReceptionSetting, docs: receptionSettings, keyField: '_id' },
    { name: 'User', model: User, docs: users, keyField: 'email' },
    { name: 'Bed', model: Bed, docs: beds, keyField: 'bedNumber' },
    { name: 'Appointment', model: Appointment, docs: appointments, keyField: '_id' },
    { name: 'MedicalRecord', model: MedicalRecord, docs: medicalRecords, keyField: '_id' },
    { name: 'Prescription', model: Prescription, docs: prescriptions, keyField: '_id' },
    { name: 'InpatientAdmission', model: InpatientAdmission, docs: inpatientAdmissions, keyField: 'admissionId' },
    { name: 'NurseVital', model: NurseVital, docs: nurseVitals, keyField: '_id' },
    { name: 'NurseMedication', model: NurseMedication, docs: nurseMedications, keyField: '_id' },
    { name: 'NurseNote', model: NurseNote, docs: nurseNotes, keyField: '_id' },
    { name: 'NurseCareTask', model: NurseCareTask, docs: nurseCareTasks, keyField: '_id' },
    { name: 'DoctorInstruction', model: DoctorInstruction, docs: doctorInstructions, keyField: '_id' },
    { name: 'NurseFluidLog', model: NurseFluidLog, docs: nurseFluidLogs, keyField: '_id' },
    { name: 'ShiftHandover', model: ShiftHandover, docs: shiftHandovers, keyField: 'handoverCode' },
    { name: 'EmergencyAlert', model: EmergencyAlert, docs: emergencyAlerts, keyField: 'alertCode' },
    { name: 'Supplier', model: Supplier, docs: suppliers, keyField: 'supplierId' },
    { name: 'PurchaseOrder', model: PurchaseOrder, docs: purchaseOrders, keyField: 'poNumber' },
    { name: 'Bill', model: Bill, docs: bills, keyField: 'invoiceNumber' },
    { name: 'LaboratorySetting', model: LaboratorySetting, docs: laboratorySettings, keyField: 'branchCode' },
    { name: 'LabTest', model: LabTest, docs: labTests, keyField: 'testCode' },
    { name: 'LabReport', model: LabReport, docs: labReports, keyField: 'requestId' },
    { name: 'RadiologySetting', model: RadiologySetting, docs: radiologySettings, keyField: 'branchCode' },
    { name: 'RadiologyEquipment', model: RadiologyEquipment, docs: radiologyEquipment, keyField: '_id' },
    { name: 'RadiologyReport', model: RadiologyReport, docs: radiologyReports, keyField: 'requestId' },
    { name: 'RadiologyAppointment', model: RadiologyAppointment, docs: radiologyAppointments, keyField: 'appointmentId' },
    { name: 'Shift', model: Shift, docs: shifts, keyField: 'shiftId' },
    { name: 'ShiftAssignment', model: ShiftAssignment, docs: shiftAssignments, keyField: 'assignmentId' },
    { name: 'Roster', model: Roster, docs: rosters, keyField: 'rosterId' },
    { name: 'Attendance', model: Attendance, docs: attendances, keyField: '_id' },
    { name: 'Leave', model: Leave, docs: leaves, keyField: 'leaveId' },
    { name: 'LeaveBalance', model: LeaveBalance, docs: leaveBalances, keyField: '_id' },
    { name: 'SalaryStructure', model: SalaryStructure, docs: salaryStructures, keyField: '_id' },
    { name: 'Payroll', model: Payroll, docs: payrolls, keyField: 'payrollId' },
    { name: 'Payslip', model: Payslip, docs: payslips, keyField: 'payslipId' },
    { name: 'OperationTheatre', model: OperationTheatre, docs: operationTheatres, keyField: 'theatreId' },
    { name: 'OTEquipment', model: OTEquipment, docs: otEquipment, keyField: 'equipmentId' },
    { name: 'OTConsumable', model: OTConsumable, docs: otConsumables, keyField: 'itemCode' },
    { name: 'SurgicalTeam', model: SurgicalTeam, docs: surgicalTeams, keyField: 'teamCode' },
    { name: 'Surgery', model: Surgery, docs: surgeries, keyField: 'bookingId' },
    { name: 'PostOpRecovery', model: PostOpRecovery, docs: postOpRecoveries, keyField: 'recoveryId' },
    { name: 'Notification', model: Notification, docs: notifications, keyField: '_id' },
    { name: 'AuditLog', model: AuditLog, docs: auditLogs, keyField: '_id' },
  ];
}

async function runDryRun() {
  const { demoUri, dbName, batch } = assertDemoEnvironment();
  console.log('=== DRY-RUN MODE (Zero DB connections, zero writes) ===');
  console.log(`Target URI: ${demoUri}`);
  console.log(`Target DB : ${dbName}`);
  console.log(`Seed Batch: ${batch}`);

  const placeholderRoles = {
    SUPER_ADMIN: oid(),
    HOSPITAL_ADMIN: oid(),
    DOCTOR: oid(),
    NURSE: oid(),
    RECEPTIONIST: oid(),
    PHARMACIST: oid(),
    LAB_TECH: oid(),
    RADIOLOGY_STAFF: oid(),
    BILLING_STAFF: oid(),
    OT_STAFF: oid(),
    HR_STAFF: oid(),
    PATIENT: oid(),
  };

  const hashed = bcrypt.hashSync(DEMO_PASSWORD, 4);
  const collections = buildDemoDataset(placeholderRoles, hashed);

  let totalDocs = 0;
  let validationErrors = 0;

  for (const col of collections) {
    let colErrors = 0;
    for (let i = 0; i < col.docs.length; i++) {
      const docObj = col.docs[i];
      const instance = new col.model(docObj);
      try {
        await instance.validate();
      } catch (err) {
        colErrors++;
        validationErrors++;
        console.error(`[VALIDATION ERROR] ${col.name}[${i}]: ${err.message}`);
      }
      if (instance.isDemoData !== true || instance.demoSeedBatch !== DEMO_BATCH) {
        colErrors++;
        validationErrors++;
        console.error(`[MARKER ERROR] ${col.name}[${i}]: missing isDemoData/demoSeedBatch`);
      }
    }
    totalDocs += col.docs.length;
    console.log(`  - ${col.name.padEnd(22)} : ${String(col.docs.length).padStart(2)} planned docs | ${colErrors === 0 ? 'VALID' : `${colErrors} ERRORS`}`);
  }

  console.log(`\nSummary: ${collections.length} collections, ${totalDocs} total documents, ${validationErrors} validation errors.`);
  if (validationErrors > 0) {
    process.exit(1);
  }
}

async function ensureRolesMap() {
  const roleNames = [
    'SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST',
    'PHARMACIST', 'LAB_TECH', 'RADIOLOGY_STAFF', 'BILLING_STAFF',
    'OT_STAFF', 'HR_STAFF', 'PATIENT',
  ];
  const roleMap = {};
  for (const name of roleNames) {
    let role = await Role.findOne({ name });
    if (!role) {
      role = await Role.create({
        name,
        displayName: name.replace(/_/g, ' '),
        description: `Demo role ${name}`,
        isSystemRole: true,
      });
    }
    roleMap[name] = role._id;
  }
  return roleMap;
}

async function runReset() {
  const { demoUri, dbName, batch } = assertDemoEnvironment();
  await mongoose.connect(demoUri);
  if (mongoose.connection.db.databaseName !== DEMO_DB_NAME) {
    throw new Error(`ABORT: Connected DB is "${mongoose.connection.db.databaseName}", expected "${DEMO_DB_NAME}".`);
  }
  console.log(`=== RESET MODE on ${dbName} (Batch: ${batch}) ===`);

  const filter = { isDemoData: true, demoSeedBatch: DEMO_BATCH };
  const dummyRoles = {
    SUPER_ADMIN: oid(), HOSPITAL_ADMIN: oid(), DOCTOR: oid(), NURSE: oid(),
    RECEPTIONIST: oid(), PHARMACIST: oid(), LAB_TECH: oid(), RADIOLOGY_STAFF: oid(),
    BILLING_STAFF: oid(), OT_STAFF: oid(), HR_STAFF: oid(), PATIENT: oid(),
  };
  const collections = buildDemoDataset(dummyRoles, 'placeholder');
  let totalDeleted = 0;

  for (const col of collections) {
    const res = await col.model.deleteMany(filter);
    totalDeleted += res.deletedCount || 0;
    if (res.deletedCount > 0) {
      console.log(`  - ${col.name.padEnd(22)} : deleted ${res.deletedCount}`);
    }
  }
  console.log(`Reset complete. Total deleted: ${totalDeleted}`);
  await mongoose.disconnect();
}

async function runSeed() {
  const { demoUri, dbName, batch } = assertDemoEnvironment();
  await mongoose.connect(demoUri);
  if (mongoose.connection.db.databaseName !== DEMO_DB_NAME) {
    throw new Error(`ABORT: Connected DB is "${mongoose.connection.db.databaseName}", expected "${DEMO_DB_NAME}".`);
  }
  console.log(`=== SEED MODE on ${dbName} (Batch: ${batch}) ===`);

  const roleMap = await ensureRolesMap();
  const hashed = await bcrypt.hash(DEMO_PASSWORD, 10);
  const collections = buildDemoDataset(roleMap, hashed);

  let inserted = 0;
  let skipped = 0;

  for (const col of collections) {
    for (const docObj of col.docs) {
      const lookup = col.keyField === '_id'
        ? { _id: docObj._id }
        : { [col.keyField]: docObj[col.keyField], demoSeedBatch: DEMO_BATCH };
      const existing = await col.model.findOne(lookup).lean();
      if (existing) {
        skipped++;
        continue;
      }
      await col.model.create(docObj);
      inserted++;
    }
  }

  console.log(`Seed complete. Inserted: ${inserted}, Skipped (already present): ${skipped}`);
  await mongoose.disconnect();
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isReset = args.includes('--reset');

  if (isDryRun) {
    await runDryRun();
  } else if (isReset) {
    await runReset();
  } else {
    await runSeed();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
