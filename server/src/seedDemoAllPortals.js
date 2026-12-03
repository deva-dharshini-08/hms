/**
 * Isolated Demo Data Seeder for All 12 HMS Portals
 *
 * SAFETY GUARANTEES:
 * 1. Reads ONLY `server/.env.demo` (never `server/.env` or `MONGODB_URI`).
 * 2. Aborts if NODE_ENV === 'production', if URI uses mongodb+srv:// / Atlas,
 *    or if target database name is not strictly `hms_demo`.
 * 3. Every seeded document carries `isDemoData: true` and `demoSeedBatch: 'HMS_DEMO_V1'`.
 * 4. Dry-run is the DEFAULT mode (`--dry-run` or no write flag): validates all documents
 *    and cross-portal references in-memory without connecting to or writing to any DB.
 * 5. Explicit write mode requires `--write` (idempotent upsert for `isDemoData: true` docs;
 *    never overwrites non-demo records and never deletes records automatically).
 * 6. `--reset` deletes ONLY `{ isDemoData: true, demoSeedBatch: 'HMS_DEMO_V1' }`.
 *
 * Usage:
 *   node server/src/seedDemoAllPortals.js --dry-run   (default)
 *   node server/src/seedDemoAllPortals.js --write
 *   node server/src/seedDemoAllPortals.js --reset
 */

const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DEMO_BATCH = 'HMS_DEMO_V1';
const DEMO_DB_NAME = 'hms_demo';
const DEMO_PASSWORD = 'DemoUser@2026!'; // Fictional demo-only credential

// Load ONLY server/.env.demo
const envDemoPath = path.resolve(__dirname, '../.env.demo');
const envResult = dotenv.config({ path: envDemoPath, override: true });
if (envResult.error && require.main === module) {
  console.error(`ABORT: Could not load ${envDemoPath}: ${envResult.error.message}`);
  process.exit(1);
}

// Models
const Role = require('./models/Role');
const { getDateStrInTimezone, zonedWallClockToDate, addDaysToDateStr } = require('./utils/attendanceHelpers');
const User = require('./models/User');
const HospitalSetting = require('./models/HospitalSetting');
const HRSetting = require('./models/HRSetting');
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

function detId(key) {
  const hex = crypto.createHash('sha1').update(`${DEMO_BATCH}:${key}`).digest('hex').slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

function buildDemoDataset(roleMap, hashedPassword) {
  const DEMO_TZ = 'Asia/Kolkata';
  const anchorNow = new Date();
  const todayStr = getDateStrInTimezone(anchorNow, DEMO_TZ);
  const yesterdayStr = addDaysToDateStr(todayStr, -1);
  const twoDaysAgoStr = addDaysToDateStr(todayStr, -2);
  const tomorrowStr = addDaysToDateStr(todayStr, 1);

  const today = zonedWallClockToDate(todayStr, 9 * 60, DEMO_TZ);
  const yesterday = zonedWallClockToDate(yesterdayStr, 9 * 60, DEMO_TZ);
  const twoDaysAgo = zonedWallClockToDate(twoDaysAgoStr, 9 * 60, DEMO_TZ);
  const tomorrow = zonedWallClockToDate(tomorrowStr, 10 * 60, DEMO_TZ);
  const monthStart = zonedWallClockToDate(addDaysToDateStr(todayStr, -30), 0, DEMO_TZ);
  const future180 = zonedWallClockToDate(addDaysToDateStr(todayStr, 180), 0, DEMO_TZ);

  // 1. Hospital & Admin Foundation
  const hospitalId = detId('hospital:main');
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
      holidays: [
        {
          name: 'Foundation Day (Demo)',
          date: twoDaysAgoStr,
          description: 'Hospital Foundation Day Demo Holiday',
          branchCode: 'ALL',
        },
      ],
      status: 'active',
    }),
  ];

  const hrSettings = [
    demoMeta({
      _id: detId('hrSetting:main'),
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      workHoursPerDay: 8,
      lateGracePeriodMinutes: 15,
      halfDayCutoffHours: 4,
      weeklyOffDays: ['Sunday'],
    }),
  ];

  const deptMap = {
    cardiology: detId('dept:cardiology'),
    orthopedics: detId('dept:orthopedics'),
    generalMed: detId('dept:generalMed'),
    diagnostics: detId('dept:diagnostics'),
    nursing: detId('dept:nursing'),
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
      _id: detId('receptionSetting:main'),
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
    superAdmin: detId('user:superadmin'),
    hospitalAdmin: detId('user:hospitalAdmin'),
    doctor1: detId('user:doctor1'),
    doctor2: detId('user:doctor2'),
    nurse1: detId('user:nurse1'),
    nurse2: detId('user:nurse2'),
    receptionist: detId('user:receptionist'),
    pharmacist: detId('user:pharmacist'),
    labTech: detId('user:labTech'),
    radiologyStaff: detId('user:radiologyStaff'),
    billingStaff: detId('user:billingStaff'),
    otStaff: detId('user:otStaff'),
    hrStaff: detId('user:hrStaff'),
    patient1: detId('user:patient1'),
    patient2: detId('user:patient2'),
    patient3: detId('user:patient3'),
    patient4: detId('user:patient4'),
    patient5: detId('user:patient5'),
  };

  const users = [
    demoMeta({ _id: u.superAdmin, firstName: 'Aarav', lastName: 'Mehta', email: 'superadmin@demo.hms.local', password: hashedPassword, role: roleMap.SUPER_ADMIN, roleName: 'SUPER_ADMIN', phone: '+91-90000-0101', gender: 'male', status: 'active', department: 'Administration', employeeId: 'DEMO-EMP-001', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.hospitalAdmin, firstName: 'Kavya', lastName: 'Nair', email: 'admin@demo.hms.local', password: hashedPassword, role: roleMap.HOSPITAL_ADMIN, roleName: 'HOSPITAL_ADMIN', phone: '+91-90000-0102', gender: 'female', status: 'active', department: 'Administration', employeeId: 'DEMO-EMP-002', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.doctor1, firstName: 'Dr. Rohan', lastName: 'Kulkarni', email: 'doctor.cardio@demo.hms.local', password: hashedPassword, role: roleMap.DOCTOR, roleName: 'DOCTOR', phone: '+91-90000-0103', gender: 'male', status: 'active', department: 'Cardiology', specialization: 'Interventional Cardiology', employeeId: 'DEMO-EMP-003', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.doctor2, firstName: 'Dr. Meera', lastName: 'Subramanian', email: 'doctor.ortho@demo.hms.local', password: hashedPassword, role: roleMap.DOCTOR, roleName: 'DOCTOR', phone: '+91-90000-0104', gender: 'female', status: 'active', department: 'Orthopedics', specialization: 'Orthopedic Surgery', employeeId: 'DEMO-EMP-004', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.nurse1, firstName: 'Ananya', lastName: 'Iyer', email: 'nurse.ward3a@demo.hms.local', password: hashedPassword, role: roleMap.NURSE, roleName: 'NURSE', phone: '+91-90000-0105', gender: 'female', status: 'active', department: 'Nursing Services', employeeId: 'DEMO-EMP-005', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.nurse2, firstName: 'Vikram', lastName: 'Das', email: 'nurse.icu@demo.hms.local', password: hashedPassword, role: roleMap.NURSE, roleName: 'NURSE', phone: '+91-90000-0106', gender: 'male', status: 'active', department: 'Nursing Services', employeeId: 'DEMO-EMP-006', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.receptionist, firstName: 'Priya', lastName: 'Menon', email: 'reception@demo.hms.local', password: hashedPassword, role: roleMap.RECEPTIONIST, roleName: 'RECEPTIONIST', phone: '+91-90000-0107', gender: 'female', status: 'active', department: 'Front Desk', employeeId: 'DEMO-EMP-007', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.pharmacist, firstName: 'Siddharth', lastName: 'Rao', email: 'pharmacy@demo.hms.local', password: hashedPassword, role: roleMap.PHARMACIST, roleName: 'PHARMACIST', phone: '+91-90000-0108', gender: 'male', status: 'active', department: 'Pharmacy', employeeId: 'DEMO-EMP-008', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.labTech, firstName: 'Neha', lastName: 'Verma', email: 'lab@demo.hms.local', password: hashedPassword, role: roleMap.LAB_TECH, roleName: 'LAB_TECH', phone: '+91-90000-0109', gender: 'female', status: 'active', department: 'Diagnostics & Imaging', employeeId: 'DEMO-EMP-009', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.radiologyStaff, firstName: 'Karthik', lastName: 'Reddy', email: 'radiology@demo.hms.local', password: hashedPassword, role: roleMap.RADIOLOGY_STAFF, roleName: 'RADIOLOGY_STAFF', phone: '+91-90000-0110', gender: 'male', status: 'active', department: 'Diagnostics & Imaging', employeeId: 'DEMO-EMP-010', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.billingStaff, firstName: 'Deepa', lastName: 'Joshi', email: 'billing@demo.hms.local', password: hashedPassword, role: roleMap.BILLING_STAFF, roleName: 'BILLING_STAFF', phone: '+91-90000-0111', gender: 'female', status: 'active', department: 'Billing & Accounts', employeeId: 'DEMO-EMP-011', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.otStaff, firstName: 'Arjun', lastName: 'Patel', email: 'ot@demo.hms.local', password: hashedPassword, role: roleMap.OT_STAFF, roleName: 'OT_STAFF', phone: '+91-90000-0112', gender: 'male', status: 'active', department: 'Operation Theatre', employeeId: 'DEMO-EMP-012', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.hrStaff, firstName: 'Shruti', lastName: 'Kapoor', email: 'hr@demo.hms.local', password: hashedPassword, role: roleMap.HR_STAFF, roleName: 'HR_STAFF', phone: '+91-90000-0113', gender: 'female', status: 'active', department: 'Human Resources', employeeId: 'DEMO-EMP-013', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO' }),
    demoMeta({ _id: u.patient1, firstName: 'Ramesh', lastName: 'Babu', email: 'patient.ramesh@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, roleName: 'PATIENT', phone: '+91-90000-0201', gender: 'male', bloodGroup: 'O+', patientStatus: 'admitted', status: 'active', patientId: 'DEMO-PAT-001', hospital: hospitalId }),
    demoMeta({ _id: u.patient2, firstName: 'Lakshmi', lastName: 'Devi', email: 'patient.lakshmi@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, roleName: 'PATIENT', phone: '+91-90000-0202', gender: 'female', bloodGroup: 'A+', patientStatus: 'admitted', status: 'active', patientId: 'DEMO-PAT-002', hospital: hospitalId }),
    demoMeta({ _id: u.patient3, firstName: 'Farhan', lastName: 'Khan', email: 'patient.farhan@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, roleName: 'PATIENT', phone: '+91-90000-0203', gender: 'male', bloodGroup: 'B+', patientStatus: 'active', status: 'active', patientId: 'DEMO-PAT-003', hospital: hospitalId }),
    demoMeta({ _id: u.patient4, firstName: 'Sunita', lastName: 'Deshmukh', email: 'patient.sunita@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, roleName: 'PATIENT', phone: '+91-90000-0204', gender: 'female', bloodGroup: 'AB+', patientStatus: 'active', status: 'active', patientId: 'DEMO-PAT-004', hospital: hospitalId }),
    demoMeta({ _id: u.patient5, firstName: 'Meenakshi', lastName: 'Sundaram', email: 'patient.meenakshi@demo.hms.local', password: hashedPassword, role: roleMap.PATIENT, roleName: 'PATIENT', phone: '+91-90000-0205', gender: 'female', bloodGroup: 'O-', patientStatus: 'active', status: 'active', patientId: 'DEMO-PAT-005', hospital: hospitalId }),
  ];

  // 3. Beds & Reception / OPD
  const beds = [
    demoMeta({ _id: detId('bed:301A'), bedNumber: 'DEMO-301-A', room: '301', ward: 'Ward 3A', type: 'Standard', status: 'Occupied', hospitalBranch: 'MAIN-DEMO', dailyRate: 2500 }),
    demoMeta({ _id: detId('bed:302A'), bedNumber: 'DEMO-302-A', room: '302', ward: 'Ward 3A', type: 'Semi-Private', status: 'Occupied', hospitalBranch: 'MAIN-DEMO', dailyRate: 4000 }),
    demoMeta({ _id: detId('bed:303A'), bedNumber: 'DEMO-303-A', room: '303', ward: 'Ward 3A', type: 'Standard', status: 'Available', hospitalBranch: 'MAIN-DEMO', dailyRate: 2500 }),
    demoMeta({ _id: detId('bed:ICU01'), bedNumber: 'DEMO-ICU-01', room: 'ICU-1', ward: 'ICU', type: 'ICU', status: 'Available', hospitalBranch: 'MAIN-DEMO', dailyRate: 8500 }),
  ];

  const apt1Id = detId('apt:1');
  const apt2Id = detId('apt:2');
  const apt3Id = detId('apt:3');
  const apt4Id = detId('apt:4');
  const appointments = [
    demoMeta({ _id: apt1Id, patient: u.patient3, doctor: u.doctor1, department: 'Cardiology', appointmentDate: today, appointmentTime: '10:00 AM', reason: 'Routine cardiac follow-up and ECG review', status: 'Confirmed', checkInStatus: 'Checked In', visitType: 'Follow-up', billingStatus: 'Paid', priority: 'Normal', queueStatus: 'Waiting' }),
    demoMeta({ _id: apt2Id, patient: u.patient4, doctor: u.doctor2, department: 'Orthopedics', appointmentDate: today, appointmentTime: '11:30 AM', reason: 'Right knee pain assessment', status: 'Checked In', checkInStatus: 'Checked In', visitType: 'Consultation', billingStatus: 'Pending', priority: 'Normal', queueStatus: 'In Consultation' }),
    demoMeta({ _id: apt3Id, patient: u.patient1, doctor: u.doctor1, department: 'Cardiology', appointmentDate: yesterday, appointmentTime: '09:30 AM', reason: 'Pre-admission chest discomfort evaluation', status: 'Completed', checkInStatus: 'Checked Out', visitType: 'Emergency', billingStatus: 'Paid', priority: 'Urgent', queueStatus: 'Completed' }),
    demoMeta({ _id: apt4Id, patient: u.patient5, doctor: u.doctor1, department: 'Cardiology', appointmentDate: tomorrow, appointmentTime: '03:00 PM', reason: 'Hypertension screening', status: 'Cancelled', checkInStatus: 'Not Arrived', visitType: 'Consultation', billingStatus: 'Pending', priority: 'Normal', queueStatus: 'Cancelled' }),
  ];

  // 4. Doctor Clinical Records & Prescriptions
  const medicalRecords = [
    demoMeta({ _id: detId('medrec:1'), patient: u.patient1, doctor: u.doctor1, diagnosis: 'Unstable Angina — Under Monitoring (Demo)', symptoms: ['Mild chest tightness', 'Exertional dyspnea'], notes: 'Admitted to Ward 3A for cardiac telemetry and serial troponin monitoring.' }),
    demoMeta({ _id: detId('medrec:2'), patient: u.patient2, doctor: u.doctor2, diagnosis: 'Post-Op Right Total Knee Replacement (Demo)', symptoms: ['Post-surgical knee soreness'], notes: 'Day 1 post-op. Physiotherapy and DVT prophylaxis initiated.' }),
    demoMeta({ _id: detId('medrec:3'), patient: u.patient3, doctor: u.doctor1, diagnosis: 'Essential Hypertension (Demo)', symptoms: ['Occasional headache'], notes: 'Continue lifestyle modifications and antihypertensive therapy.' }),
  ];

  const prescriptions = [
    demoMeta({
      _id: detId('rx:1'),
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
      _id: detId('rx:2'),
      patient: u.patient2,
      doctor: u.doctor2,
      diagnosis: 'Post-Op Analgesia (Demo)',
      status: 'Active',
      medicines: [
        { name: 'Paracetamol 650mg', dosage: '650 mg', frequency: 'TID', duration: '5 days' },
        { name: 'Enoxaparin 40mg SC', dosage: '40 mg', frequency: 'Once daily', duration: '7 days' },
      ],
    }),
    demoMeta({
      _id: detId('rx:3'),
      patient: u.patient3,
      doctor: u.doctor1,
      diagnosis: 'Essential Hypertension (Demo)',
      status: 'Active',
      medicines: [
        { name: 'Amlodipine 5mg', dosage: '5 mg', frequency: 'Once daily', duration: '30 days' },
      ],
    }),
  ];

  // 5. Inpatient & Nursing Station
  const inpatientAdmissions = [
    demoMeta({ _id: detId('adm:1'), admissionId: 'DEMO-ADM-2026-001', patient: u.patient1, patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', gender: 'Male', ward: 'Ward 3A', room: '301', bed: 'DEMO-301-A', admissionType: 'Emergency', admissionSource: 'Emergency', bedAllocationStatus: 'Allocated', status: 'Admitted', priority: 'Urgent', attendingDoctor: u.doctor1, attendingDoctorName: 'Dr. Rohan Kulkarni', department: 'Cardiology', acuity: 'Monitoring', billingStatus: 'Partially Paid' }),
    demoMeta({ _id: detId('adm:2'), admissionId: 'DEMO-ADM-2026-002', patient: u.patient2, patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', gender: 'Female', ward: 'Ward 3A', room: '302', bed: 'DEMO-302-A', admissionType: 'Elective', admissionSource: 'OPD', bedAllocationStatus: 'Allocated', status: 'Admitted', priority: 'Normal', attendingDoctor: u.doctor2, attendingDoctorName: 'Dr. Meera Subramanian', department: 'Orthopedics', acuity: 'Post-Op', billingStatus: 'Pending' }),
  ];

  const nurseVitals = [
    demoMeta({ _id: detId('vital:1'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', bp: '132/84', hr: 78, spo2: 98, temp: '98.4°F', recordedBy: u.nurse1 }),
    demoMeta({ _id: detId('vital:2'), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', bp: '124/78', hr: 74, spo2: 99, temp: '98.6°F', recordedBy: u.nurse1 }),
  ];

  const nurseMedications = [
    demoMeta({ _id: detId('nmed:1'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', drugName: 'Atorvastatin 20mg', dosage: '20 mg', route: 'Oral', frequency: 'OD', dueTime: '09:00 PM', status: 'Due', pharmacyStatus: 'Dispensed' }),
    demoMeta({ _id: detId('nmed:2'), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', drugName: 'Paracetamol 650mg', dosage: '650 mg', route: 'Oral', frequency: 'TID', dueTime: '02:00 PM', status: 'Given', pharmacyStatus: 'Dispensed' }),
  ];

  const nurseNotes = [
    demoMeta({ _id: detId('nnote:1'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', author: u.nurse1, shift: 'Morning Shift', category: 'Routine Care', note: 'Patient comfortable, vitals stable, telemetry sinus rhythm.' }),
    demoMeta({ _id: detId('nnote:2'), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', author: u.nurse1, shift: 'Morning Shift', category: 'Post-Op Assessment', note: 'Surgical dressing clean and dry; neurovascular check intact.' }),
  ];

  const nurseCareTasks = [
    demoMeta({ _id: detId('ntask:1'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', task: '4-hourly ECG and BP monitoring', category: 'Assessment', priority: 'High' }),
    demoMeta({ _id: detId('ntask:2'), patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', task: 'Assist with post-op bedside mobilization', category: 'Mobility', priority: 'Medium' }),
  ];

  const doctorInstructions = [
    demoMeta({ _id: detId('dinst:1'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', doctorName: 'Dr. Rohan Kulkarni', instruction: 'Repeat Troponin-I at 18:00 and keep NPO after midnight if angiogram planned.', priority: 'Urgent', status: 'Acknowledged' }),
  ];

  const nurseFluidLogs = [
    demoMeta({ _id: detId('fluid:1'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', type: 'Intake', category: 'Oral Water', volume: 500, recordedBy: u.nurse1 }),
    demoMeta({ _id: detId('fluid:2'), patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', type: 'Output', category: 'Urine', volume: 420, recordedBy: u.nurse1 }),
  ];

  const shiftHandovers = [
    demoMeta({ _id: detId('handover:1'), handoverCode: 'DEMO-HO-2026-001', nurse: u.nurse1, nurseName: 'Ananya Iyer', shift: 'Morning Shift', status: 'Submitted', ward: 'Ward 3A', summary: '2 demo inpatients stable. Ramesh Babu awaiting evening Troponin.' }),
  ];

  const emergencyAlerts = [
    demoMeta({ _id: detId('alert:1'), alertCode: 'DEMO-ALT-2026-001', room: '301', bed: 'DEMO-301-A', patientName: 'Ramesh Babu', type: 'Bedside Call Light', category: 'Bedside Call Light', urgency: 'Normal', priority: 'Normal', status: 'Active', message: 'Patient requesting water and pillow adjustment (Demo).' }),
  ];

  // 6. Pharmacy & Billing (INR ₹)
  const suppliers = [
    demoMeta({ _id: detId('sup:1'), supplierId: 'DEMO-SUP-001', companyName: 'MedLife Demo Pharma Distributors Pvt Ltd', phone: '+91-90000-0301', email: 'orders@medlifedemo.hms.local', status: 'Active' }),
    demoMeta({ _id: detId('sup:2'), supplierId: 'DEMO-SUP-002', companyName: 'Apex Demo Surgical Supplies', phone: '+91-90000-0302', email: 'sales@apexdemo.hms.local', status: 'Active' }),
  ];

  const purchaseOrders = [
    demoMeta({ _id: detId('po:1'), poNumber: 'DEMO-PO-2026-001', supplierId: 'DEMO-SUP-001', supplierName: 'MedLife Demo Pharma Distributors Pvt Ltd', orderDate: todayStr, subtotal: 45000, grandTotal: 50400, status: 'Ordered' }),
    demoMeta({ _id: detId('po:2'), poNumber: 'DEMO-PO-2026-002', supplierId: 'DEMO-SUP-002', supplierName: 'Apex Demo Surgical Supplies', orderDate: yesterdayStr, subtotal: 25000, grandTotal: 28000, status: 'Received' }),
  ];

  const bills = [
    demoMeta({ _id: detId('bill:1'), invoiceNumber: 'DEMO-INV-2026-001', patient: u.patient1, patientName: 'Ramesh Babu', appointment: apt3Id, billingType: 'IPD', totalAmount: 18500, netAmount: 18500, paidAmount: 10000, invoiceStatus: 'Partially Paid', paymentStatus: 'Partially Paid', currency: 'INR' }),
    demoMeta({ _id: detId('bill:2'), invoiceNumber: 'DEMO-INV-2026-002', patient: u.patient3, patientName: 'Farhan Khan', appointment: apt1Id, billingType: 'OPD', totalAmount: 1200, netAmount: 1200, paidAmount: 1200, invoiceStatus: 'Paid', paymentStatus: 'Paid', currency: 'INR' }),
    demoMeta({ _id: detId('bill:3'), invoiceNumber: 'DEMO-INV-2026-003', patient: u.patient2, patientName: 'Lakshmi Devi', billingType: 'Pharmacy', totalAmount: 3450, netAmount: 3450, paidAmount: 0, invoiceStatus: 'Issued', paymentStatus: 'Pending', currency: 'INR' }),
  ];

  // 7. Laboratory (INR ₹)
  const laboratorySettings = [
    demoMeta({ _id: detId('labSetting:main'), hospital: hospitalId, branchCode: 'MAIN-DEMO', workflow: { defaultPriority: 'Routine' }, sampleTracking: { barcodeFormat: 'CODE128' }, testProcessing: { defaultProcessingPriority: 'Normal' } }),
  ];

  const labTests = [
    demoMeta({ _id: detId('labTest:CBC'), testCode: 'DEMO-LAB-CBC', testName: 'Complete Blood Count (CBC)', sampleType: 'EDTA Whole Blood', testType: 'Panel', price: 450, currency: 'INR' }),
    demoMeta({ _id: detId('labTest:TROP'), testCode: 'DEMO-LAB-TROP', testName: 'High-Sensitivity Troponin-I', sampleType: 'Serum', testType: 'Individual', price: 1400, currency: 'INR' }),
  ];

  const labReports = [
    demoMeta({ _id: detId('labRep:1'), requestId: 'DEMO-LREQ-2026-001', reportNumber: 'DEMO-LRPT-2026-001', patient: u.patient1, doctor: u.doctor1, testName: 'High-Sensitivity Troponin-I', category: 'Biochemistry', priority: 'Urgent', status: 'Verified', billingStatus: 'Paid', reportStatus: 'Published' }),
    demoMeta({ _id: detId('labRep:2'), requestId: 'DEMO-LREQ-2026-002', reportNumber: 'DEMO-LRPT-2026-002', patient: u.patient2, doctor: u.doctor2, testName: 'Complete Blood Count (CBC)', category: 'Hematology', priority: 'Routine', status: 'Processing', billingStatus: 'Pending', reportStatus: 'Eligible' }),
  ];

  // 8. Radiology
  const radiologySettings = [
    demoMeta({ _id: detId('radSetting:main'), hospital: hospitalId, branchCode: 'MAIN-DEMO' }),
  ];

  const radiologyEquipment = [
    demoMeta({ _id: detId('radEq:MRI'), name: 'Demo 1.5T MRI Scanner', modality: 'MRI', status: 'Available' }),
    demoMeta({ _id: detId('radEq:CT'), name: 'Demo 64-Slice CT Scanner', modality: 'CT Scan', status: 'In Use' }),
  ];

  const radReport1Id = detId('radRep:1');
  const radReport2Id = detId('radRep:2');
  const radiologyReports = [
    demoMeta({ _id: radReport1Id, requestId: 'DEMO-RREQ-2026-001', patient: u.patient2, doctor: u.doctor2, examinationName: 'X-Ray Right Knee AP/Lateral', modality: 'X-Ray', patientType: 'IPD', priority: 'Routine', status: 'Verified', billingStatus: 'Billed' }),
    demoMeta({ _id: radReport2Id, requestId: 'DEMO-RREQ-2026-002', patient: u.patient1, doctor: u.doctor1, examinationName: 'Chest X-Ray PA View', modality: 'X-Ray', patientType: 'IPD', priority: 'Urgent', status: 'Report Pending Verification', billingStatus: 'Billed' }),
  ];

  const radiologyAppointments = [
    demoMeta({ _id: detId('radApt:1'), appointmentId: 'DEMO-RAPT-2026-001', request: radReport1Id, patient: u.patient2, modality: 'X-Ray', procedure: 'X-Ray Right Knee AP/Lateral', appointmentDate: today, startTime: '11:00', endTime: '11:30', priority: 'Routine', status: 'Completed', confirmationStatus: 'Confirmed' }),
    demoMeta({ _id: detId('radApt:2'), appointmentId: 'DEMO-RAPT-2026-002', request: radReport2Id, patient: u.patient1, modality: 'X-Ray', procedure: 'Chest X-Ray PA View', appointmentDate: today, startTime: '14:00', endTime: '14:30', priority: 'Urgent', status: 'Confirmed', confirmationStatus: 'Confirmed' }),
  ];

  // 9. HR, Shifts, Attendance & Payroll (INR ₹)
  const shiftMorningId = detId('shift:morning');
  const shiftGeneralId = detId('shift:general');
  const shiftNightId = detId('shift:night');
  const shifts = [
    demoMeta({ _id: shiftMorningId, shiftId: 'DEMO-SHF-MORN', name: 'Morning Shift', code: 'DEMO-MORN', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO', startTime: '07:00 AM', endTime: '03:00 PM', category: 'morning', isOvernight: false, assignedEmployees: [u.nurse1] }),
    demoMeta({ _id: shiftGeneralId, shiftId: 'DEMO-SHF-GEN', name: 'General Shift', code: 'DEMO-GEN', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO', startTime: '09:00 AM', endTime: '05:00 PM', category: 'general', isOvernight: false, assignedEmployees: [u.doctor1, u.receptionist, u.pharmacist, u.labTech, u.billingStaff, u.hrStaff] }),
    demoMeta({ _id: shiftNightId, shiftId: 'DEMO-SHF-NGT', name: 'Night Shift', code: 'DEMO-NGT', hospital: hospitalId, hospitalBranch: 'MAIN-DEMO', startTime: '10:00 PM', endTime: '06:00 AM', category: 'night', isOvernight: true, assignedEmployees: [u.nurse2] }),
  ];

  const shiftAssignments = [
    demoMeta({ _id: detId('sasg:1'), assignmentId: 'DEMO-SASG-001', hospital: hospitalId, department: 'Nursing Services', employee: u.nurse1, shift: shiftMorningId, shiftName: 'Morning Shift', shiftStartTime: '07:00 AM', shiftEndTime: '03:00 PM', date: today, dateStr: todayStr, shiftCategory: 'morning', status: 'confirmed' }),
    demoMeta({ _id: detId('sasg:2'), assignmentId: 'DEMO-SASG-002', hospital: hospitalId, department: 'Cardiology', employee: u.doctor1, shift: shiftGeneralId, shiftName: 'General Shift', shiftStartTime: '09:00 AM', shiftEndTime: '05:00 PM', date: today, dateStr: todayStr, shiftCategory: 'general', status: 'confirmed' }),
    demoMeta({ _id: detId('sasg:3'), assignmentId: 'DEMO-SASG-003', hospital: hospitalId, department: 'Nursing Services', employee: u.nurse2, shift: shiftNightId, shiftName: 'Night Shift', shiftStartTime: '10:00 PM', shiftEndTime: '06:00 AM', date: yesterday, dateStr: yesterdayStr, shiftCategory: 'night', status: 'confirmed' }),
  ];

  const rosters = [
    demoMeta({ _id: detId('roster:1'), rosterId: 'DEMO-ROS-2026-12', title: 'December 2026 Demo Ward 3A Roster', hospital: hospitalId, startDate: today, endDate: zonedWallClockToDate(addDaysToDateStr(todayStr, 6), 18 * 60, DEMO_TZ), periodType: 'weekly', status: 'published' }),
  ];

  const attendances = [
    demoMeta({
      _id: detId('att:nurse1:today'),
      employee: u.nurse1,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Nursing Services',
      date: today,
      dateStr: todayStr,
      shift: shiftMorningId,
      shiftName: 'Morning Shift',
      shiftStartTime: '07:00 AM',
      shiftEndTime: '03:00 PM',
      checkIn: zonedWallClockToDate(todayStr, 7 * 60, DEMO_TZ),
      checkOut: zonedWallClockToDate(todayStr, 15 * 60, DEMO_TZ),
      workingHours: 8,
      status: 'present',
      correctionStatus: 'none',
    }),
    demoMeta({
      _id: detId('att:doctor1:today'),
      employee: u.doctor1,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Cardiology',
      date: today,
      dateStr: todayStr,
      shift: shiftGeneralId,
      shiftName: 'General Shift',
      shiftStartTime: '09:00 AM',
      shiftEndTime: '05:00 PM',
      checkIn: zonedWallClockToDate(todayStr, 9 * 60, DEMO_TZ),
      checkOut: null,
      workingHours: 0,
      status: 'checked_in',
      correctionStatus: 'none',
    }),
    demoMeta({
      _id: detId('att:receptionist:today'),
      employee: u.receptionist,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Front Desk',
      date: today,
      dateStr: todayStr,
      shift: shiftGeneralId,
      shiftName: 'General Shift',
      shiftStartTime: '09:00 AM',
      shiftEndTime: '05:00 PM',
      checkIn: zonedWallClockToDate(todayStr, 9 * 60 + 25, DEMO_TZ),
      checkOut: null,
      lateMinutes: 25,
      status: 'late',
      correctionStatus: 'none',
    }),
    demoMeta({
      _id: detId('att:pharmacist:yesterday'),
      employee: u.pharmacist,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Pharmacy',
      date: yesterday,
      dateStr: yesterdayStr,
      shift: shiftGeneralId,
      shiftName: 'General Shift',
      shiftStartTime: '09:00 AM',
      shiftEndTime: '05:00 PM',
      checkIn: zonedWallClockToDate(yesterdayStr, 9 * 60, DEMO_TZ),
      checkOut: zonedWallClockToDate(yesterdayStr, 12 * 60 + 30, DEMO_TZ),
      workingHours: 3.5,
      earlyDepartureMinutes: 270,
      status: 'half_day',
      correctionStatus: 'none',
    }),
    demoMeta({
      _id: detId('att:labTech:yesterday'),
      employee: u.labTech,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Diagnostics & Imaging',
      date: yesterday,
      dateStr: yesterdayStr,
      shift: null,
      shiftName: 'General Shift',
      checkIn: null,
      checkOut: null,
      status: 'absent',
      correctionStatus: 'none',
    }),
    demoMeta({
      _id: detId('att:nurse2:yesterday'),
      employee: u.nurse2,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Nursing Services',
      date: yesterday,
      dateStr: yesterdayStr,
      shift: shiftNightId,
      shiftName: 'Night Shift',
      shiftStartTime: '10:00 PM',
      shiftEndTime: '06:00 AM',
      isOvernight: true,
      shiftEndDateStr: todayStr,
      checkIn: zonedWallClockToDate(yesterdayStr, 22 * 60, DEMO_TZ),
      checkOut: null,
      status: 'missing_checkout',
      correctionStatus: 'pending',
      correctionRequest: {
        requestedCheckIn: zonedWallClockToDate(yesterdayStr, 22 * 60, DEMO_TZ),
        requestedCheckOut: zonedWallClockToDate(todayStr, 6 * 60, DEMO_TZ),
        requestedStatus: 'present',
        reason: 'Biometric terminal offline during 6 AM handover',
        requestedBy: u.nurse2,
        requestedAt: today,
      },
    }),
    demoMeta({
      _id: detId('att:doctor2:tomorrow'),
      employee: u.doctor2,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Orthopedics',
      date: tomorrow,
      dateStr: tomorrowStr,
      shift: null,
      shiftName: 'General Shift',
      checkIn: null,
      checkOut: null,
      status: 'on_leave',
      correctionStatus: 'none',
    }),
    demoMeta({
      _id: detId('att:billing:holiday'),
      employee: u.billingStaff,
      hospital: hospitalId,
      hospitalBranch: 'MAIN-DEMO',
      department: 'Billing & Accounts',
      date: twoDaysAgo,
      dateStr: twoDaysAgoStr,
      shift: null,
      shiftName: 'General Shift',
      checkIn: null,
      checkOut: null,
      status: 'holiday',
      notes: 'Foundation Day (Demo)',
      correctionStatus: 'none',
    }),
  ];

  const leaves = [
    demoMeta({ _id: detId('leave:1'), leaveId: 'DEMO-LVE-2026-001', doctor: u.doctor2, employee: u.doctor2, leaveType: 'Casual Leave', startDate: tomorrow, endDate: tomorrow, daysCount: 1, reason: 'Family function (Demo)', status: 'Approved', halfDayType: 'None' }),
    demoMeta({ _id: detId('leave:2'), leaveId: 'DEMO-LVE-2026-002', doctor: u.labTech, employee: u.labTech, leaveType: 'Sick Leave', startDate: tomorrow, endDate: tomorrow, daysCount: 1, reason: 'Medical checkup (Demo)', status: 'Pending', halfDayType: 'None' }),
  ];

  const leaveBalances = [
    demoMeta({ _id: detId('lbal:nurse1'), employee: u.nurse1, hospital: hospitalId, year: 2026 }),
    demoMeta({ _id: detId('lbal:doctor1'), employee: u.doctor1, hospital: hospitalId, year: 2026 }),
    demoMeta({ _id: detId('lbal:doctor2'), employee: u.doctor2, hospital: hospitalId, year: 2026 }),
  ];

  const salaryStructures = [
    demoMeta({ _id: detId('sal:doctor1'), employee: u.doctor1, hospital: hospitalId, baseSalary: 180000, currency: 'INR', payFrequency: 'monthly' }),
    demoMeta({ _id: detId('sal:nurse1'), employee: u.nurse1, hospital: hospitalId, baseSalary: 45000, currency: 'INR', payFrequency: 'monthly' }),
    demoMeta({ _id: detId('sal:receptionist'), employee: u.receptionist, hospital: hospitalId, baseSalary: 28000, currency: 'INR', payFrequency: 'monthly' }),
    demoMeta({ _id: detId('sal:pharmacist'), employee: u.pharmacist, hospital: hospitalId, baseSalary: 38000, currency: 'INR', payFrequency: 'monthly' }),
  ];

  const payrollId = detId('payroll:2026-11');
  const payrolls = [
    demoMeta({ _id: payrollId, payrollId: 'DEMO-PAY-2026-11', hospital: hospitalId, period: '2026-11', periodName: 'November 2026 (Demo)', startDate: monthStart, endDate: yesterday, status: 'processed' }),
  ];

  const payslips = [
    demoMeta({ _id: detId('slip:doctor1'), payslipId: 'DEMO-SLP-2026-11-01', payroll: payrollId, employee: u.doctor1, hospital: hospitalId, department: 'Cardiology', period: '2026-11', periodName: 'November 2026 (Demo)', baseSalary: 180000, grossSalary: 210000, netSalary: 189000, currency: 'INR', paymentMethod: 'bank_transfer', paymentStatus: 'paid' }),
    demoMeta({ _id: detId('slip:nurse1'), payslipId: 'DEMO-SLP-2026-11-02', payroll: payrollId, employee: u.nurse1, hospital: hospitalId, department: 'Nursing Services', period: '2026-11', periodName: 'November 2026 (Demo)', baseSalary: 45000, grossSalary: 52000, netSalary: 48500, currency: 'INR', paymentMethod: 'bank_transfer', paymentStatus: 'paid' }),
    demoMeta({ _id: detId('slip:receptionist'), payslipId: 'DEMO-SLP-2026-11-03', payroll: payrollId, employee: u.receptionist, hospital: hospitalId, department: 'Front Desk', period: '2026-11', periodName: 'November 2026 (Demo)', baseSalary: 28000, grossSalary: 31000, netSalary: 28500, currency: 'INR', paymentMethod: 'bank_transfer', paymentStatus: 'paid' }),
    demoMeta({ _id: detId('slip:pharmacist'), payslipId: 'DEMO-SLP-2026-11-04', payroll: payrollId, employee: u.pharmacist, hospital: hospitalId, department: 'Pharmacy', period: '2026-11', periodName: 'November 2026 (Demo)', baseSalary: 38000, grossSalary: 42000, netSalary: 39000, currency: 'INR', paymentMethod: 'bank_transfer', paymentStatus: 'paid' }),
  ];

  // 10. Operation Theatre (OT)
  const otRoom1Id = detId('ot:1');
  const otRoom2Id = detId('ot:2');
  const operationTheatres = [
    demoMeta({ _id: otRoom1Id, theatreId: 'DEMO-OT-01', name: 'OT Suite 1 — Major Cardiac & Ortho (Demo)', hospital: hospitalId, theatreType: 'Major', status: 'reserved', occupancyStatus: 'reserved' }),
    demoMeta({ _id: otRoom2Id, theatreId: 'DEMO-OT-02', name: 'OT Suite 2 — Emergency (Demo)', hospital: hospitalId, theatreType: 'Emergency', status: 'available', occupancyStatus: 'vacant' }),
  ];

  const otEquipment = [
    demoMeta({ _id: detId('oteq:1'), equipmentId: 'DEMO-OTEQ-001', name: 'Anesthesia Workstation Pro (Demo)', hospital: hospitalId, category: 'Anesthesia', status: 'available' }),
  ];

  const otConsumables = [
    demoMeta({ _id: detId('otcon:1'), itemCode: 'DEMO-OTCON-001', itemName: 'Vicryl 2-0 Absorbable Sutures (Demo)', hospital: hospitalId, category: 'Sutures', expiryDate: future180 }),
  ];

  const surgicalTeams = [
    demoMeta({ _id: detId('team:1'), teamCode: 'DEMO-TEAM-01', name: 'Ortho Surgical Team Alpha (Demo)', hospital: hospitalId, department: 'Orthopedics', teamLeader: u.doctor2, teamLeaderName: 'Dr. Meera Subramanian', status: 'active' }),
  ];

  const surgery1Id = detId('surg:1');
  const surgery2Id = detId('surg:2');
  const surgeries = [
    demoMeta({ _id: surgery1Id, bookingId: 'DEMO-SURG-2026-001', patient: u.patient2, patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', hospital: hospitalId, department: 'Orthopedics', procedureName: 'Right Total Knee Replacement (Demo)', operationTheatre: otRoom1Id, theatreName: 'OT Suite 1 — Major Cardiac & Ortho (Demo)', scheduledDate: tomorrow, scheduledDateStr: tomorrowStr, scheduledStartTime: '09:00', scheduledEndTime: '11:30', leadSurgeon: u.doctor2, leadSurgeonName: 'Dr. Meera Subramanian', procedureCategory: 'Elective', priority: 'elective', anesthesiaType: 'Spinal', status: 'scheduled' }),
    demoMeta({ _id: surgery2Id, bookingId: 'DEMO-SURG-2026-002', patient: u.patient1, patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', hospital: hospitalId, department: 'Cardiology', procedureName: 'Diagnostic Coronary Angiogram (Demo)', operationTheatre: otRoom2Id, theatreName: 'OT Suite 2 — Emergency (Demo)', scheduledDate: yesterday, scheduledDateStr: yesterdayStr, scheduledStartTime: '11:00', scheduledEndTime: '12:30', leadSurgeon: u.doctor1, leadSurgeonName: 'Dr. Rohan Kulkarni', procedureCategory: 'Emergency', priority: 'emergency', anesthesiaType: 'Local', status: 'completed' }),
  ];

  const postOpRecoveries = [
    demoMeta({ _id: detId('rec:1'), recoveryId: 'DEMO-REC-2026-001', hospital: hospitalId, patient: u.patient2, patientId: 'DEMO-PAT-002', patientName: 'Lakshmi Devi', surgery: surgery1Id, surgeryBookingId: 'DEMO-SURG-2026-001', procedureName: 'Right Total Knee Replacement (Demo)', leadSurgeon: u.doctor2, leadSurgeonName: 'Dr. Meera Subramanian', recoveryBed: 'DEMO-PACU-01', status: 'admitted' }),
    demoMeta({ _id: detId('rec:2'), recoveryId: 'DEMO-REC-2026-002', hospital: hospitalId, patient: u.patient1, patientId: 'DEMO-PAT-001', patientName: 'Ramesh Babu', surgery: surgery2Id, surgeryBookingId: 'DEMO-SURG-2026-002', procedureName: 'Diagnostic Coronary Angiogram (Demo)', leadSurgeon: u.doctor1, leadSurgeonName: 'Dr. Rohan Kulkarni', recoveryBed: 'DEMO-PACU-02', status: 'under_observation' }),
  ];

  // 11. Notifications & Audit Logs
  const notifications = [
    demoMeta({ _id: detId('notif:1'), recipient: u.nurse1, title: 'New Physician Instruction (Demo)', message: 'Dr. Rohan Kulkarni ordered repeat Troponin-I at 18:00 for Ramesh Babu.', priority: 'high', channel: 'in_app', deliveryStatus: 'Delivered' }),
    demoMeta({ _id: detId('notif:2'), recipient: u.doctor1, title: 'Lab Result Verified (Demo)', message: 'High-Sensitivity Troponin-I for Ramesh Babu is published.', priority: 'medium', channel: 'in_app', deliveryStatus: 'Delivered' }),
  ];

  const auditLogs = [
    demoMeta({ _id: detId('audit:1'), action: 'DEMO_SEED_INITIALIZED', module: 'SYSTEM', user: u.superAdmin, status: 'SUCCESS', details: { batch: DEMO_BATCH, database: DEMO_DB_NAME } }),
  ];

  return [
    { name: 'HospitalSetting', model: HospitalSetting, docs: hospitalSettings, keyField: 'hospitalCode' },
    { name: 'HRSetting', model: HRSetting, docs: hrSettings, keyField: 'hospital' },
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

/**
 * Validate cross-portal references across the generated dataset.
 */
function validateDemoRelationships(collections) {
  const byName = new Map(collections.map((c) => [c.name, c.docs]));
  const hospitalsById = new Map((byName.get('HospitalSetting') || []).map((h) => [h._id.toString(), h]));
  const usersById = new Map((byName.get('User') || []).map((u) => [u._id.toString(), u]));
  const shiftsById = new Map((byName.get('Shift') || []).map((s) => [s._id.toString(), s]));
  const payrollsById = new Map((byName.get('Payroll') || []).map((p) => [p._id.toString(), p]));
  const aptsById = new Map((byName.get('Appointment') || []).map((a) => [a._id.toString(), a]));
  const radReportsById = new Map((byName.get('RadiologyReport') || []).map((r) => [r._id.toString(), r]));
  const surgeriesById = new Map((byName.get('Surgery') || []).map((s) => [s._id.toString(), s]));
  const theatresById = new Map((byName.get('OperationTheatre') || []).map((t) => [t._id.toString(), t]));

  const errors = [];

  for (const hr of byName.get('HRSetting') || []) {
    if (!hospitalsById.has(hr.hospital?.toString())) errors.push(`HRSetting ${hr._id}: missing hospital`);
  }

  for (const dept of byName.get('Department') || []) {
    if (!hospitalsById.has(dept.hospital?.toString())) errors.push(`Department ${dept.code}: missing hospital`);
  }

  for (const sh of byName.get('Shift') || []) {
    if (!hospitalsById.has(sh.hospital?.toString())) errors.push(`Shift ${sh.shiftId}: missing hospital`);
    for (const empId of sh.assignedEmployees || []) {
      const emp = usersById.get(empId?.toString());
      if (!emp || emp.roleName === 'PATIENT') errors.push(`Shift ${sh.shiftId}: invalid assignedEmployee ${empId}`);
    }
  }

  for (const sa of byName.get('ShiftAssignment') || []) {
    const emp = usersById.get(sa.employee?.toString());
    if (!emp || emp.roleName === 'PATIENT') errors.push(`ShiftAssignment ${sa.assignmentId}: invalid employee`);
    if (!shiftsById.has(sa.shift?.toString())) errors.push(`ShiftAssignment ${sa.assignmentId}: missing shift`);
  }

  for (const apt of byName.get('Appointment') || []) {
    const p = usersById.get(apt.patient?.toString());
    const d = usersById.get(apt.doctor?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`Appointment ${apt._id}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`Appointment ${apt._id}: invalid doctor`);
  }

  for (const mr of byName.get('MedicalRecord') || []) {
    const p = usersById.get(mr.patient?.toString());
    const d = usersById.get(mr.doctor?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`MedicalRecord ${mr._id}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`MedicalRecord ${mr._id}: invalid doctor`);
  }

  for (const adm of byName.get('InpatientAdmission') || []) {
    const p = usersById.get(adm.patient?.toString());
    const d = usersById.get(adm.attendingDoctor?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`InpatientAdmission ${adm.admissionId}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`InpatientAdmission ${adm.admissionId}: invalid attendingDoctor`);
  }

  for (const rx of byName.get('Prescription') || []) {
    const p = usersById.get(rx.patient?.toString());
    const d = usersById.get(rx.doctor?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`Prescription ${rx._id}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`Prescription ${rx._id}: invalid doctor`);
  }

  for (const att of byName.get('Attendance') || []) {
    const emp = usersById.get(att.employee?.toString());
    if (!emp || emp.roleName === 'PATIENT') errors.push(`Attendance ${att._id}: invalid staff employee`);
    if (att.shift && !shiftsById.has(att.shift.toString())) errors.push(`Attendance ${att._id}: missing shift`);
    if (att.correctionRequest?.requestedBy && !usersById.has(att.correctionRequest.requestedBy.toString())) {
      errors.push(`Attendance ${att._id}: missing correctionRequest.requestedBy`);
    }
  }

  for (const lv of byName.get('Leave') || []) {
    const emp = usersById.get((lv.employee || lv.doctor)?.toString());
    if (!emp || emp.roleName === 'PATIENT') errors.push(`Leave ${lv.leaveId}: invalid employee/doctor`);
  }

  for (const lb of byName.get('LeaveBalance') || []) {
    const emp = usersById.get(lb.employee?.toString());
    if (!emp || emp.roleName === 'PATIENT') errors.push(`LeaveBalance ${lb._id}: invalid employee`);
  }

  for (const ss of byName.get('SalaryStructure') || []) {
    const emp = usersById.get(ss.employee?.toString());
    if (!emp || emp.roleName === 'PATIENT') errors.push(`SalaryStructure ${ss._id}: invalid employee`);
  }

  for (const slip of byName.get('Payslip') || []) {
    const emp = usersById.get(slip.employee?.toString());
    if (!emp || emp.roleName === 'PATIENT') errors.push(`Payslip ${slip.payslipId}: invalid employee`);
    if (!payrollsById.has(slip.payroll?.toString())) errors.push(`Payslip ${slip.payslipId}: missing payroll`);
  }

  for (const bill of byName.get('Bill') || []) {
    const p = usersById.get(bill.patient?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`Bill ${bill.invoiceNumber}: invalid patient`);
    if (bill.appointment && !aptsById.has(bill.appointment.toString())) {
      errors.push(`Bill ${bill.invoiceNumber}: missing appointment`);
    }
  }

  for (const lr of byName.get('LabReport') || []) {
    const p = usersById.get(lr.patient?.toString());
    const d = usersById.get(lr.doctor?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`LabReport ${lr.requestId}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`LabReport ${lr.requestId}: invalid doctor`);
  }

  for (const rr of byName.get('RadiologyReport') || []) {
    const p = usersById.get(rr.patient?.toString());
    const d = usersById.get(rr.doctor?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`RadiologyReport ${rr.requestId}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`RadiologyReport ${rr.requestId}: invalid doctor`);
  }

  for (const ra of byName.get('RadiologyAppointment') || []) {
    if (!radReportsById.has(ra.request?.toString())) errors.push(`RadiologyAppointment ${ra.appointmentId}: missing order`);
  }

  for (const st of byName.get('SurgicalTeam') || []) {
    const d = usersById.get(st.teamLeader?.toString());
    if (!d || d.roleName !== 'DOCTOR') errors.push(`SurgicalTeam ${st.teamCode}: invalid teamLeader`);
  }

  for (const sg of byName.get('Surgery') || []) {
    const p = usersById.get(sg.patient?.toString());
    const d = usersById.get(sg.leadSurgeon?.toString());
    if (!p || p.roleName !== 'PATIENT') errors.push(`Surgery ${sg.bookingId}: invalid patient`);
    if (!d || d.roleName !== 'DOCTOR') errors.push(`Surgery ${sg.bookingId}: invalid leadSurgeon`);
    if (!theatresById.has(sg.operationTheatre?.toString())) errors.push(`Surgery ${sg.bookingId}: missing theatre`);
  }

  for (const rec of byName.get('PostOpRecovery') || []) {
    if (!surgeriesById.has(rec.surgery?.toString())) errors.push(`PostOpRecovery ${rec.recoveryId}: missing surgery`);
  }

  return errors;
}

async function runDryRun() {
  const { demoUri, dbName, batch } = assertDemoEnvironment();
  console.log('=== DRY-RUN MODE (Zero DB connections, zero writes) ===');
  console.log(`Target URI: ${demoUri}`);
  console.log(`Target DB : ${dbName}`);
  console.log(`Seed Batch: ${batch}`);

  const placeholderRoles = {
    SUPER_ADMIN: detId('role:SUPER_ADMIN'),
    HOSPITAL_ADMIN: detId('role:HOSPITAL_ADMIN'),
    DOCTOR: detId('role:DOCTOR'),
    NURSE: detId('role:NURSE'),
    RECEPTIONIST: detId('role:RECEPTIONIST'),
    PHARMACIST: detId('role:PHARMACIST'),
    LAB_TECH: detId('role:LAB_TECH'),
    RADIOLOGY_STAFF: detId('role:RADIOLOGY_STAFF'),
    BILLING_STAFF: detId('role:BILLING_STAFF'),
    OT_STAFF: detId('role:OT_STAFF'),
    HR_STAFF: detId('role:HR_STAFF'),
    PATIENT: detId('role:PATIENT'),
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

  const relErrors = validateDemoRelationships(collections);
  if (relErrors.length > 0) {
    validationErrors += relErrors.length;
    for (const rErr of relErrors) {
      console.error(`[RELATIONSHIP ERROR] ${rErr}`);
    }
  } else {
    console.log('Cross-portal relationship validation: PASSED (0 errors)');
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
    let role = await Role.findOne({ name }).lean();
    if (!role) {
      role = await Role.create({
        name,
        displayName: name.replace(/_/g, ' '),
        description: `Demo auto-created role for ${name}`,
        isSystemRole: true,
        isActive: true,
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
    SUPER_ADMIN: detId('role:SUPER_ADMIN'), HOSPITAL_ADMIN: detId('role:HOSPITAL_ADMIN'),
    DOCTOR: detId('role:DOCTOR'), NURSE: detId('role:NURSE'), RECEPTIONIST: detId('role:RECEPTIONIST'),
    PHARMACIST: detId('role:PHARMACIST'), LAB_TECH: detId('role:LAB_TECH'), RADIOLOGY_STAFF: detId('role:RADIOLOGY_STAFF'),
    BILLING_STAFF: detId('role:BILLING_STAFF'), OT_STAFF: detId('role:OT_STAFF'), HR_STAFF: detId('role:HR_STAFF'), PATIENT: detId('role:PATIENT'),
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

/**
 * Idempotent upsert seed against isolated hms_demo (or injected mocked collections/models).
 */
async function upsertDemoCollections(collections) {
  let inserted = 0;
  let updated = 0;
  let skippedNonDemo = 0;
  const conflicts = [];

  for (const col of collections) {
    for (const docObj of col.docs) {
      const lookup = col.keyField === '_id'
        ? { _id: docObj._id }
        : { $or: [{ _id: docObj._id }, { [col.keyField]: docObj[col.keyField] }] };

      const existing = await col.model.findOne(lookup).lean();
      if (!existing) {
        await col.model.create(docObj);
        inserted++;
        continue;
      }

      if (existing.isDemoData === true && existing.demoSeedBatch === DEMO_BATCH) {
        const { _id, ...updateFields } = docObj;
        await col.model.updateOne({ _id: existing._id }, { $set: updateFields });
        updated++;
      } else {
        skippedNonDemo++;
        conflicts.push({
          collection: col.name,
          existingId: existing._id?.toString(),
          keyField: col.keyField,
          keyValue: docObj[col.keyField]?.toString(),
        });
      }
    }
  }

  return { inserted, updated, skippedNonDemo, conflicts };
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
  const { inserted, updated, skippedNonDemo } = await upsertDemoCollections(collections);

  console.log(`Seed complete. Inserted: ${inserted}, Updated: ${updated}, Skipped (non-demo): ${skippedNonDemo}`);
  await mongoose.disconnect();
}

async function main() {
  const args = process.argv.slice(2);
  const isWrite = args.includes('--write');
  const isReset = args.includes('--reset');

  if (isReset) {
    await runReset();
  } else if (isWrite) {
    await runSeed();
  } else {
    // Dry-run is the safe default
    await runDryRun();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  DEMO_BATCH,
  DEMO_DB_NAME,
  detId,
  assertDemoEnvironment,
  buildDemoDataset,
  validateDemoRelationships,
  upsertDemoCollections,
  runDryRun,
};
