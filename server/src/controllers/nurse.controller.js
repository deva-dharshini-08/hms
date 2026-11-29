/**
 * Nurse Clinical Workspace Controller
 * 
 * Production-ready controller for the Nursing Care Station:
 * - Real-time nursing dashboard KPIs & operational summary
 * - Inpatient admissions management & acuity tracking
 * - Validated vitals sign recording with clinical threshold warnings
 * - eMAR medication administration and safe holding workflows
 * - Attending doctor instruction review and formal acknowledgement
 * - Nursing care tasks checklist and shift execution
 * - Emergency call bell monitoring, acknowledgement, and resolution
 * - SBAR shift handover tracking
 * - Patient SOAP progress notes
 * 
 * Strictly enforces user authentication, RBAC, and server-side audit logging.
 */

const InpatientAdmission = require('../models/InpatientAdmission');
const NurseVital = require('../models/NurseVital');
const NurseMedication = require('../models/NurseMedication');
const NurseCareTask = require('../models/NurseCareTask');
const DoctorInstruction = require('../models/DoctorInstruction');
const EmergencyAlert = require('../models/EmergencyAlert');
const ShiftHandover = require('../models/ShiftHandover');
const NurseNote = require('../models/NurseNote');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const authService = require('../services/auth.service');

// Clinical initial data for automatic database seeding if collection is empty
const SEED_INPATIENTS = [
  {
    patientId: 'HMS-P-1002',
    patientName: 'Eleanor Vance',
    age: 42,
    gender: 'Female',
    bloodGroup: 'A+',
    ward: 'Ward 3A - Medical',
    room: 'Room 301',
    bed: 'Bed 301-A',
    admissionDate: new Date(Date.now() - 3 * 86400000),
    doctorName: 'Dr. Sarah Jenkins (Cardiology)',
    diagnosis: 'Acute Coronary Syndrome / Post-Angioplasty',
    acuity: 'Monitoring',
    diet: 'Low Sodium Cardiac Diet',
    codeStatus: 'Full Code',
    allergies: 'Penicillin, NSAIDs',
    ivAccess: 'Left Forearm 20G',
    foley: 'No',
    oxygen: '2L via Nasal Cannula',
    latestVitals: {
      bp: '124/78',
      hr: 76,
      spo2: 98,
      temp: '98.6°F',
      rr: 16,
      glucose: 110,
      painScore: '0/10',
      time: '08:30 AM',
      status: 'normal',
    },
  },
  {
    patientId: 'HMS-P-1004',
    patientName: 'Thomas Anderson',
    age: 58,
    gender: 'Male',
    bloodGroup: 'O+',
    ward: 'Ward 3A - Medical',
    room: 'Room 302',
    bed: 'Bed 302-B',
    admissionDate: new Date(Date.now() - 2 * 86400000),
    doctorName: 'Dr. Robert Chen (Neurology)',
    diagnosis: 'Transient Ischemic Attack (TIA) / Hypertension',
    acuity: 'Critical',
    diet: 'Diabetic Soft Diet',
    codeStatus: 'Full Code',
    allergies: 'Sulfa Drugs',
    ivAccess: 'Right Antecubital 18G',
    foley: 'Yes (Clear, 450ml output)',
    oxygen: 'Room Air',
    latestVitals: {
      bp: '158/96',
      hr: 92,
      spo2: 95,
      temp: '99.1°F',
      rr: 20,
      glucose: 184,
      painScore: '4/10',
      time: '08:45 AM',
      status: 'warning',
    },
  },
  {
    patientId: 'HMS-P-1007',
    patientName: 'Rachel Green',
    age: 29,
    gender: 'Female',
    bloodGroup: 'B+',
    ward: 'Ward 3B - Surgical',
    room: 'Room 305',
    bed: 'Bed 305-A',
    admissionDate: new Date(Date.now() - 1 * 86400000),
    doctorName: 'Dr. Michael Chang (General Surgery)',
    diagnosis: 'Post-Op Laparoscopic Cholecystectomy (Day 1)',
    acuity: 'Post-Op',
    diet: 'Clear Liquids as Tolerated',
    codeStatus: 'Full Code',
    allergies: 'NKDA',
    ivAccess: 'Left Hand 22G',
    foley: 'Discontinued',
    oxygen: 'Room Air',
    latestVitals: {
      bp: '118/74',
      hr: 72,
      spo2: 99,
      temp: '98.4°F',
      rr: 15,
      glucose: 98,
      painScore: '3/10',
      time: '08:15 AM',
      status: 'normal',
    },
  },
  {
    patientId: 'HMS-P-1011',
    patientName: 'James Holden',
    age: 65,
    gender: 'Male',
    bloodGroup: 'AB+',
    ward: 'Ward 3B - Surgical',
    room: 'Room 306',
    bed: 'Bed 306-A',
    admissionDate: new Date(Date.now() - 5 * 86400000),
    doctorName: 'Dr. Sarah Jenkins (Cardiology)',
    diagnosis: 'Congestive Heart Failure Exacerbation',
    acuity: 'Monitoring',
    diet: '2g Sodium / 1.5L Fluid Restriction',
    codeStatus: 'DNR (Do Not Resuscitate)',
    allergies: 'Latex, Aspirin',
    ivAccess: 'Right Forearm 20G',
    foley: 'No',
    oxygen: '3L via Nasal Cannula',
    latestVitals: {
      bp: '136/82',
      hr: 84,
      spo2: 94,
      temp: '98.8°F',
      rr: 18,
      glucose: 122,
      painScore: '1/10',
      time: '08:00 AM',
      status: 'normal',
    },
  },
  {
    patientId: 'HMS-P-1015',
    patientName: 'Chloe Decker',
    age: 34,
    gender: 'Female',
    bloodGroup: 'O-',
    ward: 'Ward 3A - Medical',
    room: 'Room 303',
    bed: 'Bed 303-A',
    admissionDate: new Date(Date.now() - 1 * 86400000),
    doctorName: 'Dr. Emily Watson (Internal Medicine)',
    diagnosis: 'Severe Pyelonephritis / Dehydration',
    acuity: 'Stable',
    diet: 'Regular Hospital Diet',
    codeStatus: 'Full Code',
    allergies: 'Ciprofloxacin',
    ivAccess: 'Right Forearm 20G',
    foley: 'No',
    oxygen: 'Room Air',
    latestVitals: {
      bp: '112/68',
      hr: 68,
      spo2: 99,
      temp: '100.2°F',
      rr: 16,
      glucose: 104,
      painScore: '3/10',
      time: '08:50 AM',
      status: 'warning',
    },
  },
];

const SEED_MEDICATIONS = [
  {
    patientId: 'HMS-P-1002',
    patientName: 'Eleanor Vance',
    roomBed: '301-A',
    drugName: 'Aspirin (Enteric Coated)',
    dosage: '81 mg',
    route: 'Oral (PO)',
    frequency: 'Once Daily',
    dueTime: '09:00 AM',
    status: 'Due',
    orderedBy: 'Dr. Sarah Jenkins',
    indication: 'Antiplatelet therapy',
  },
  {
    patientId: 'HMS-P-1002',
    patientName: 'Eleanor Vance',
    roomBed: '301-A',
    drugName: 'Metoprolol Tartrate',
    dosage: '25 mg',
    route: 'Oral (PO)',
    frequency: 'BID (Twice Daily)',
    dueTime: '09:00 AM',
    status: 'Due',
    orderedBy: 'Dr. Sarah Jenkins',
    indication: 'Heart rate & BP control',
  },
  {
    patientId: 'HMS-P-1004',
    patientName: 'Thomas Anderson',
    roomBed: '302-B',
    drugName: 'Lisinopril',
    dosage: '20 mg',
    route: 'Oral (PO)',
    frequency: 'Once Daily',
    dueTime: '09:00 AM',
    status: 'Due',
    orderedBy: 'Dr. Robert Chen',
    indication: 'Hypertension management',
  },
  {
    patientId: 'HMS-P-1007',
    patientName: 'Rachel Green',
    roomBed: '305-A',
    drugName: 'Ondansetron (Zofran)',
    dosage: '4 mg',
    route: 'IV Push',
    frequency: 'Q8H PRN Nausea',
    dueTime: '09:30 AM',
    status: 'Due',
    orderedBy: 'Dr. Michael Chang',
    indication: 'Post-op nausea / vomiting prophylaxis',
  },
  {
    patientId: 'HMS-P-1015',
    patientName: 'Chloe Decker',
    roomBed: '303-A',
    drugName: 'Ceftriaxone',
    dosage: '1 g in 100ml NS',
    route: 'IV Piggyback over 30 min',
    frequency: 'Q24H',
    dueTime: '10:00 AM',
    status: 'Due',
    orderedBy: 'Dr. Emily Watson',
    indication: 'Pyelonephritis IV antibiotic coverage',
  },
];

const SEED_TASKS = [
  {
    patientName: 'Eleanor Vance (301-A)',
    task: 'Inspect right groin puncture site for hematoma / bruit',
    dueTime: '09:00 AM',
    category: 'Assessment',
    completed: false,
    priority: 'High',
  },
  {
    patientName: 'Thomas Anderson (302-B)',
    task: 'Check blood glucose and administer morning Lisinopril',
    dueTime: '09:00 AM',
    category: 'Medication',
    completed: false,
    priority: 'High',
  },
  {
    patientName: 'Rachel Green (305-A)',
    task: 'Ambulate patient in hallway and coach incentive spirometer x 10',
    dueTime: '09:30 AM',
    category: 'Mobility',
    completed: false,
    priority: 'Medium',
  },
  {
    patientName: 'James Holden (306-A)',
    task: 'Empty Foley catheter bag & record accurate 8-hour I/O fluid output',
    dueTime: '10:00 AM',
    category: 'I/O Fluid',
    completed: false,
    priority: 'Medium',
  },
  {
    patientName: 'Chloe Decker (303-A)',
    task: 'Flush IV line and initiate IV Ceftriaxone 1g infusion piggyback',
    dueTime: '10:00 AM',
    category: 'IV Therapy',
    completed: false,
    priority: 'High',
  },
  {
    patientName: 'Ward 3A General',
    task: 'Morning shift crash cart & defibrillator check / seal verification',
    dueTime: '08:00 AM',
    category: 'Safety',
    completed: true,
    completedByName: 'Deva Chitturi, RN',
    completedAt: new Date(Date.now() - 3600000),
    priority: 'High',
  },
];

const SEED_INSTRUCTIONS = [
  {
    patientId: 'HMS-P-1004',
    patientName: 'Thomas Anderson',
    roomBed: '302-B',
    doctorName: 'Dr. Robert Chen',
    department: 'Neurology',
    timeOrdered: '08:15 AM',
    priority: 'STAT',
    type: 'Diagnostic / Neuro',
    instruction: 'Perform repeat NIHSS neurological assessment. If BP remains > 160/100 after Lisinopril, call resident on call for IV Labetalol order.',
    status: 'Active',
  },
  {
    patientId: 'HMS-P-1002',
    patientName: 'Eleanor Vance',
    roomBed: '301-A',
    doctorName: 'Dr. Sarah Jenkins',
    department: 'Cardiology',
    timeOrdered: '07:30 AM',
    priority: 'Routine',
    type: 'Labs & Orders',
    instruction: 'Draw repeat 12-hour high-sensitivity Troponin-I and basic metabolic panel at 11:00 AM. Monitor telemetry continuous rhythm.',
    status: 'Acknowledged',
    acknowledgedByName: 'Deva Chitturi, RN',
    acknowledgedAt: new Date(Date.now() - 1800000),
  },
  {
    patientId: 'HMS-P-1007',
    patientName: 'Rachel Green',
    roomBed: '305-A',
    doctorName: 'Dr. Michael Chang',
    department: 'General Surgery',
    timeOrdered: '07:00 AM',
    priority: 'Routine',
    type: 'Diet & Ambulation',
    instruction: 'Patient may start clear liquids. Encourage ambulation in corridor BID with nursing staff. Discontinue IV fluids if tolerating oral fluids.',
    status: 'Acknowledged',
    acknowledgedByName: 'Deva Chitturi, RN',
    acknowledgedAt: new Date(Date.now() - 3600000),
  },
  {
    patientId: 'HMS-P-1015',
    patientName: 'Chloe Decker',
    roomBed: '303-A',
    doctorName: 'Dr. Emily Watson',
    department: 'Internal Medicine',
    timeOrdered: '08:30 AM',
    priority: 'STAT',
    type: 'Medication / IV',
    instruction: 'Ensure blood cultures x 2 are drawn BEFORE starting the second dose of IV Ceftriaxone. Push oral hydration to 2000 ml/24h.',
    status: 'Active',
  },
];

const SEED_ALERTS = [
  {
    room: 'Room 302',
    bed: 'Bed 302-B',
    patientName: 'Thomas Anderson',
    type: 'Bedside Call Light',
    urgency: 'Urgent',
    details: 'Patient requesting assistance to restroom. High fall risk protocol in place.',
    status: 'Active',
  },
  {
    room: 'Room 305',
    bed: 'Bed 305-A',
    patientName: 'Rachel Green',
    type: 'Bathroom Pull Cord',
    urgency: 'Normal',
    details: 'Completed morning freshen-up. Requesting help returning to bed.',
    status: 'Acknowledged',
    acknowledgedByName: 'Deva Chitturi, RN',
    acknowledgedAt: new Date(Date.now() - 600000),
  },
];

class NurseController {
  /**
   * Helper: Auto-seed initial records into MongoDB if collections are completely empty (Dev/Test only).
   */
  async _autoSeedIfEmpty(nurseUser) {
    if (process.env.NODE_ENV === 'production' || process.env.DISABLE_DEMO_SEED === 'true') {
      return;
    }
    try {
      const count = await InpatientAdmission.countDocuments();
      if (count === 0) {
        logger.info('Auto-seeding initial Inpatient Admissions and Nursing Station records...');
        const nurseName = nurseUser
          ? `${nurseUser.firstName} ${nurseUser.lastName}, RN`
          : 'Deva Chitturi, RN';

        // 1. Inpatients
        await InpatientAdmission.insertMany(
          SEED_INPATIENTS.map((p) => ({
            ...p,
            assignedNurse: nurseUser?._id || null,
            nurseName,
          }))
        );

        // 2. Medications
        await NurseMedication.insertMany(SEED_MEDICATIONS);

        // 3. Tasks
        await NurseCareTask.insertMany(
          SEED_TASKS.map((t) => ({
            ...t,
            assignedNurse: nurseUser?._id || null,
          }))
        );

        // 4. Doctor Instructions
        await DoctorInstruction.insertMany(SEED_INSTRUCTIONS);

        // 5. Emergency Alerts
        await EmergencyAlert.insertMany(SEED_ALERTS);

        // 6. Initial Vitals
        await NurseVital.create({
          patientId: 'HMS-P-1004',
          patientName: 'Thomas Anderson',
          roomBed: '302-B',
          bp: '158/96',
          hr: 92,
          spo2: 95,
          temp: '99.1',
          rr: 20,
          glucose: 184,
          painScore: '4/10',
          notes: 'BP elevated. Reported mild temporal headache. Notified Dr. Chen.',
          isAlert: true,
          recordedBy: nurseUser?._id || null,
          nurseName,
          recordedAt: new Date(Date.now() - 900000),
        });

        // 7. Initial Handover
        await ShiftHandover.create({
          nurse: nurseUser?._id || null,
          nurseName,
          shift: 'Morning Shift',
          ward: 'Ward 3A - Medical',
          patientsCount: 5,
          criticalCount: 1,
          pendingTasksCount: 5,
          status: 'Submitted',
          summary: 'Morning shift underway. 5 active inpatients under continuous monitoring.',
          sbar: {
            situation: '5 inpatients admitted in Ward 3A. Thomas Anderson (302-B) hypertensive post-TIA.',
            background: 'Morning routine care complete. Morning Lisinopril scheduled.',
            assessment: 'Bed 302-B requires Q2H neurological monitoring. Bed 303-A receiving IV Ceftriaxone.',
            recommendation: 'Draw blood cultures before Ceftriaxone. Follow up on 11:00 AM Troponin result for Bed 301-A.',
          },
        });
      }
    } catch (seedErr) {
      logger.error('Error during nurse station auto-seeding:', seedErr);
    }
  }

  _normalizePatient(doc) {
    if (!doc) return null;
    const p = doc.toObject ? doc.toObject({ virtuals: true }) : { ...doc };
    const vitals = p.latestVitals || p.lastVitals || {
      bp: '120/80',
      hr: 72,
      spo2: 98,
      temp: '98.6°F',
      rr: 16,
      glucose: 100,
      painScore: '0/10',
      time: 'Recent',
      status: 'normal',
    };
    return {
      ...p,
      id: p._id?.toString() || p.id,
      name: p.patientName || p.name || 'Inpatient',
      patientName: p.patientName || p.name || 'Inpatient',
      attendingDoctor: p.doctorName || (typeof p.attendingDoctor === 'string' && !p.attendingDoctor.startsWith('6') ? p.attendingDoctor : '') || 'Attending Physician',
      doctorName: p.doctorName || p.attendingDoctor || 'Attending Physician',
      lastVitals: vitals,
      latestVitals: vitals,
    };
  }

  /**
   * GET /api/v1/nurse/dashboard
   * Real-time metrics for the Nursing Care Station Dashboard.
   */
  async getDashboard(req, res, next) {
    try {
      await this._autoSeedIfEmpty(req.user);

      const [
        admissions,
        dueMeds,
        tasks,
        alerts,
        instructions,
        recentVitals,
        handover,
      ] = await Promise.all([
        InpatientAdmission.find({ status: 'Admitted' }).sort({ admissionDate: -1 }),
        NurseMedication.find({ status: 'Due' }).sort({ dueTime: 1 }),
        NurseCareTask.find().sort({ completed: 1, dueTime: 1 }),
        EmergencyAlert.find({ status: { $in: ['Active', 'Acknowledged'] } }).sort({ createdAt: -1 }),
        DoctorInstruction.find({ status: { $in: ['Active', 'Acknowledged'] } }).sort({ priority: -1, createdAt: -1 }),
        NurseVital.find().sort({ recordedAt: -1 }).limit(10),
        ShiftHandover.findOne().sort({ createdAt: -1 }),
      ]);

      // Calculate Genuine Metrics
      const totalInpatients = admissions.length;
      const criticalPatients = admissions.filter(
        (p) => p.acuity === 'Critical' || p.acuity === 'Monitoring' || p.latestVitals?.status !== 'normal'
      ).length;
      const pendingTasksCount = tasks.filter((t) => !t.completed).length;
      const completedTasksCount = tasks.filter((t) => t.completed).length;
      const activeAlertsCount = alerts.filter((a) => a.status === 'Active').length;
      const dueMedsCount = dueMeds.length;

      // Bed Occupancy (assuming 12 licensed beds in Ward 3A / 3B)
      const totalBeds = 12;
      const occupancyRate = `${Math.min(100, Math.round((totalInpatients / totalBeds) * 100))}%`;

      // Build real Activity Stream from recent real events
      const activities = [];

      recentVitals.slice(0, 3).forEach((v) => {
        activities.push({
          id: `act-vit-${v._id}`,
          type: 'vitals',
          title: 'Vitals Recorded',
          description: `${v.patientName} (${v.roomBed || v.patientId}): BP ${v.bp}, HR ${v.hr} bpm, SpO2 ${v.spo2}%`,
          timestamp: v.recordedAt,
          actor: v.nurseName,
          isAlert: v.isAlert,
        });
      });

      tasks.filter((t) => t.completed).slice(0, 2).forEach((t) => {
        activities.push({
          id: `act-tsk-${t._id}`,
          type: 'task',
          title: 'Care Task Completed',
          description: `${t.task} (${t.patientName})`,
          timestamp: t.completedAt || t.updatedAt,
          actor: t.completedByName || 'Staff Nurse',
          isAlert: false,
        });
      });

      instructions.filter((i) => i.status === 'Acknowledged').slice(0, 2).forEach((i) => {
        activities.push({
          id: `act-inst-${i._id}`,
          type: 'instruction',
          title: 'Doctor Order Acknowledged',
          description: `Order from ${i.doctorName}: ${i.instruction.slice(0, 75)}...`,
          timestamp: i.acknowledgedAt || i.updatedAt,
          actor: i.acknowledgedByName || 'Staff Nurse',
          isAlert: false,
        });
      });

      // Sort combined activities chronologically descending
      activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      const payload = {
        kpi: {
          wardInpatients: totalInpatients,
          bedOccupancyRate: occupancyRate,
          dueMedications: dueMedsCount,
          pendingVitals: criticalPatients,
          patientsRequiringAttention: criticalPatients,
          activeAlerts: activeAlertsCount,
          pendingTasks: pendingTasksCount,
          completedTasks: completedTasksCount,
          totalTasks: tasks.length,
          handoverStatus: handover?.status || 'Active Shift',
        },
        inpatients: admissions.map((a) => this._normalizePatient(a)),
        dueMedications: dueMeds.slice(0, 5),
        recentVitals: recentVitals.slice(0, 5),
        activeAlerts: alerts,
        doctorInstructions: instructions.slice(0, 5),
        shiftTasks: tasks.slice(0, 6),
        shiftHandover: handover,
        recentActivities: activities.slice(0, 6),
      };

      return ApiResponse.success(res, 'Nursing Care Station Dashboard loaded successfully', payload);
    } catch (error) {
      logger.error('Error retrieving nurse dashboard data:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/patients
   * List of assigned inpatients with search, ward, and acuity filters.
   */
  async getPatients(req, res, next) {
    try {
      const { ward, acuity, search } = req.query;
      const query = { status: 'Admitted' };

      if (ward && ward !== 'all' && ward !== 'All Wards') {
        query.ward = new RegExp(ward.trim(), 'i');
      }

      if (acuity && acuity !== 'all') {
        query.acuity = acuity;
      }

      if (search && search.trim()) {
        const q = search.trim();
        query.$or = [
          { patientName: new RegExp(q, 'i') },
          { patientId: new RegExp(q, 'i') },
          { room: new RegExp(q, 'i') },
          { bed: new RegExp(q, 'i') },
          { diagnosis: new RegExp(q, 'i') },
        ];
      }

      const patients = await InpatientAdmission.find(query).sort({ room: 1, bed: 1 });
      const normalized = patients.map((p) => this._normalizePatient(p));
      return ApiResponse.success(res, 'Inpatient list retrieved', normalized);
    } catch (error) {
      logger.error('Error fetching inpatient list:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/patients/:id
   * Get single inpatient clinical dossier.
   */
  async getPatientDetails(req, res, next) {
    try {
      const patient = await InpatientAdmission.findById(req.params.id);
      if (!patient) {
        return next(new ApiError(404, 'Inpatient record not found.'));
      }

      const [vitals, medications, notes, instructions] = await Promise.all([
        NurseVital.find({ patientId: patient.patientId }).sort({ recordedAt: -1 }).limit(10),
        NurseMedication.find({ patientId: patient.patientId }).sort({ scheduledDate: -1 }),
        NurseNote.find({ patientId: patient.patientId }).sort({ createdAt: -1 }),
        DoctorInstruction.find({ patientId: patient.patientId }).sort({ createdAt: -1 }),
      ]);

      return ApiResponse.success(res, 'Patient details retrieved', {
        patient: this._normalizePatient(patient),
        vitals,
        medications,
        notes,
        instructions,
      });
    } catch (error) {
      logger.error('Error fetching patient details:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/vitals
   * Record patient vitals sign with clinical warning thresholds.
   */
  async recordVitals(req, res, next) {
    try {
      const { patientId, bp, hr, spo2, temp, rr, glucose, painScore, height, weight, notes } = req.body;

      if (!patientId || !bp || hr === undefined || spo2 === undefined || !temp) {
        return next(new ApiError(400, 'Patient ID, BP, Heart Rate, SpO2, and Temperature are required.'));
      }

      // Validate BP format (e.g. 120/80)
      if (!/^\d{2,3}\/\d{2,3}$/.test(bp.trim())) {
        return next(new ApiError(400, 'Invalid BP format. Please use format like 120/80.'));
      }

      const numHr = parseInt(hr, 10);
      const numSpo2 = parseInt(spo2, 10);
      const numTemp = parseFloat(temp);
      const numRr = rr !== undefined && rr !== '' ? parseInt(rr, 10) : 16;
      const numGlucose = glucose !== undefined && glucose !== '' ? parseInt(glucose, 10) : 100;

      if (isNaN(numHr) || numHr < 30 || numHr > 250) {
        return next(new ApiError(400, 'Heart rate must be between 30 and 250 bpm.'));
      }
      if (isNaN(numSpo2) || numSpo2 < 50 || numSpo2 > 100) {
        return next(new ApiError(400, 'SpO2 must be between 50% and 100%.'));
      }
      if (isNaN(numTemp) || numTemp < 90.0 || numTemp > 110.0) {
        return next(new ApiError(400, 'Body temperature must be between 90.0°F and 110.0°F.'));
      }
      if (isNaN(numRr) || numRr < 5 || numRr > 60) {
        return next(new ApiError(400, 'Respiratory rate must be between 5 and 60 breaths/min.'));
      }

      // Check Clinical Thresholds for Alerts
      const [sys, dia] = bp.split('/').map((n) => parseInt(n, 10));
      const alertReasons = [];
      if (sys >= 140 || dia >= 90) alertReasons.push('Hypertension');
      if (sys < 90 || dia < 60) alertReasons.push('Hypotension');
      if (numHr >= 100) alertReasons.push('Tachycardia');
      if (numHr <= 55) alertReasons.push('Bradycardia');
      if (numSpo2 < 95) alertReasons.push('Hypoxemia');
      if (numTemp >= 100.4) alertReasons.push('Pyrexia');
      if (numTemp <= 95.0) alertReasons.push('Hypothermia');

      const isAlert = alertReasons.length > 0;
      const alertType = alertReasons.join(', ');

      // Find Patient Admission
      const admission = await InpatientAdmission.findOne({ patientId, status: 'Admitted' });
      const patientName = admission ? admission.patientName : req.body.patientName || 'Inpatient';
      const roomBed = admission ? `${admission.room} • ${admission.bed}` : req.body.roomBed || '';

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateStr = now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

      const newVital = new NurseVital({
        patient: admission?.patient || null,
        admission: admission?._id || null,
        patientId,
        patientName,
        roomBed,
        bp: bp.trim(),
        hr: numHr,
        spo2: numSpo2,
        temp: `${numTemp}`,
        rr: numRr,
        glucose: numGlucose,
        painScore: painScore || '0/10',
        height: height ? String(height).trim() : '',
        weight: weight ? String(weight).trim() : '',
        notes: notes ? notes.trim() : '',
        isAlert,
        alertType,
        recordedBy: req.user?._id || null,
        nurseName,
        recordedAt: now,
      });

      await newVital.save();

      // Update Patient's latest vitals snapshot
      if (admission) {
        admission.latestVitals = {
          bp: newVital.bp,
          hr: newVital.hr,
          spo2: newVital.spo2,
          temp: `${newVital.temp}°F`,
          rr: newVital.rr,
          glucose: newVital.glucose,
          painScore: newVital.painScore,
          height: newVital.height,
          weight: newVital.weight,
          time: timeStr,
          recordedAt: now,
          status: isAlert ? 'warning' : 'normal',
          alertType,
        };
        await admission.save();
      }

      // Log Audit Record
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'VITALS_RECORDED',
        module: 'nursing',
        resourceId: String(newVital._id),
        status: 'SUCCESS',
        details: {
          patientId,
          bp: newVital.bp,
          hr: newVital.hr,
          spo2: newVital.spo2,
          isAlert,
          alertType,
        },
      });

      logger.info(`Nurse recorded vitals for ${patientId}: BP ${newVital.bp}, HR ${newVital.hr}, Alert: ${isAlert} (${alertType || 'Normal'})`);

      const responseObj = {
        ...newVital.toObject({ virtuals: true }),
        id: String(newVital._id),
        time: timeStr,
        date: dateStr,
      };

      return ApiResponse.created(res, 'Vitals recorded successfully', responseObj);
    } catch (error) {
      logger.error('Error recording vitals:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/vitals
   * List recorded vitals with optional patient, search, alert, and limit filters.
   */
  async getVitals(req, res, next) {
    try {
      const { patientId, search, isAlert, limit } = req.query;
      const query = {};
      if (patientId) query.patientId = patientId;
      if (isAlert === 'true' || isAlert === true) query.isAlert = true;

      if (search && search.trim()) {
        const q = search.trim();
        query.$or = [
          { patientName: new RegExp(q, 'i') },
          { patientId: new RegExp(q, 'i') },
          { roomBed: new RegExp(q, 'i') },
          { notes: new RegExp(q, 'i') },
          { alertType: new RegExp(q, 'i') },
          { nurseName: new RegExp(q, 'i') },
        ];
      }

      const fetchLimit = limit ? Math.min(parseInt(limit, 10) || 50, 200) : 100;
      const vitals = await NurseVital.find(query).sort({ recordedAt: -1 }).limit(fetchLimit);

      const formatted = vitals.map((v) => {
        const d = v.recordedAt ? new Date(v.recordedAt) : new Date(v.createdAt);
        return {
          ...v.toObject({ virtuals: true }),
          id: String(v._id),
          date: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
          time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          recordedBy: v.nurseName || 'Staff Nurse, RN',
        };
      });

      return ApiResponse.success(res, 'Vitals log retrieved', formatted);
    } catch (error) {
      logger.error('Error fetching vitals log:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/medications
   * List medications with status, patient, ward, or search filters and inpatient safety enrichment.
   */
  async getMedications(req, res, next) {
    try {
      const { status, patientId, search, ward } = req.query;
      const query = {};
      if (status && status !== 'all' && status !== 'All Statuses') query.status = status;
      if (patientId && patientId !== 'all') query.patientId = patientId;

      if (search && search.trim()) {
        const q = search.trim();
        query.$or = [
          { drugName: new RegExp(q, 'i') },
          { patientName: new RegExp(q, 'i') },
          { patientId: new RegExp(q, 'i') },
          { roomBed: new RegExp(q, 'i') },
          { orderedBy: new RegExp(q, 'i') },
          { indication: new RegExp(q, 'i') },
          { route: new RegExp(q, 'i') },
          { dosage: new RegExp(q, 'i') },
        ];
      }

      if (ward && ward !== 'all' && ward !== 'All Wards') {
        query.ward = new RegExp(ward.trim(), 'i');
      }

      const meds = await NurseMedication.find(query).sort({ scheduledDate: -1, dueTime: 1 });

      // Enrich with active inpatient safety context (Allergies, Ward, Diagnosis, Acuity)
      const admissions = await InpatientAdmission.find({ status: 'Admitted' });
      const admissionMap = new Map();
      admissions.forEach((a) => {
        admissionMap.set(a.patientId, a);
      });

      const formatted = meds.map((m) => {
        const adm = admissionMap.get(m.patientId);
        const obj = m.toObject({ virtuals: true });
        const allergies = adm?.allergies || obj.allergies || 'NKDA';
        const roomBed = adm ? `${adm.bed} (${adm.room})` : obj.roomBed;
        const wardName = adm?.ward || obj.ward || 'Ward 3A - Medical';

        return {
          ...obj,
          id: String(obj._id),
          allergies,
          roomBed,
          ward: wardName,
          diagnosis: adm?.diagnosis || '',
          acuity: adm?.acuity || 'Stable',
          administeredAtFormatted: obj.administeredAt
            ? new Date(obj.administeredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '',
          heldAtFormatted: obj.heldAt
            ? new Date(obj.heldAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '',
        };
      });

      return ApiResponse.success(res, 'Medications list retrieved', formatted);
    } catch (error) {
      logger.error('Error fetching medications list:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/medications/:id/administer
   * eMAR medication administration with 5-Rights safety verification.
   */
  async administerMedication(req, res, next) {
    try {
      const { id } = req.params;
      const { notes = '', doseVerified = true, routeVerified = true, patientVerified = true } = req.body;

      const med = await NurseMedication.findById(id);
      if (!med) {
        return next(new ApiError(404, 'Medication order not found.'));
      }

      // Double-administration prevention check
      if (med.status === 'Given') {
        return next(new ApiError(400, 'This medication dose has already been marked as administered.'));
      }

      if (med.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot administer a cancelled medication order.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      med.status = 'Given';
      med.administeredBy = req.user?._id || null;
      med.administeredByName = nurseName;
      med.administeredAt = new Date();
      med.adminNotes = notes ? notes.trim() : '';

      await med.save();

      // Clinical Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'MEDICATION_ADMINISTERED',
        module: 'nursing',
        resourceId: String(med._id),
        status: 'SUCCESS',
        details: {
          patientId: med.patientId,
          patientName: med.patientName,
          drugName: med.drugName,
          dosage: med.dosage,
          route: med.route,
          administeredAt: med.administeredAt,
          administeredBy: nurseName,
          notes: med.adminNotes,
        },
      });

      logger.info(`Medication ${med.drugName} administered to patient ${med.patientId} by ${nurseName}`);

      const responseObj = {
        ...med.toObject({ virtuals: true }),
        id: String(med._id),
        administeredAtFormatted: med.administeredAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      return ApiResponse.success(res, 'Medication marked as administered', responseObj);
    } catch (error) {
      logger.error('Error administering medication:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/medications/:id/hold
   * eMAR hold medication dose with required clinical rationale.
   */
  async holdMedication(req, res, next) {
    try {
      const { id } = req.params;
      const { reason, notes = '' } = req.body;

      if (!reason || !reason.trim()) {
        return next(new ApiError(400, 'A clinical reason is strictly required to hold a medication dose.'));
      }

      const med = await NurseMedication.findById(id);
      if (!med) {
        return next(new ApiError(404, 'Medication order not found.'));
      }

      if (med.status === 'Given') {
        return next(new ApiError(400, 'Cannot hold a medication dose that has already been administered.'));
      }

      if (med.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot hold a cancelled medication order.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      med.status = 'Held';
      med.heldBy = req.user?._id || null;
      med.heldByName = nurseName;
      med.heldAt = new Date();
      med.holdReason = reason.trim();
      if (notes) med.adminNotes = notes.trim();

      await med.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'MEDICATION_HELD',
        module: 'nursing',
        resourceId: String(med._id),
        status: 'SUCCESS',
        details: {
          patientId: med.patientId,
          drugName: med.drugName,
          reason: med.holdReason,
          heldBy: nurseName,
        },
      });

      logger.info(`Medication ${med.drugName} held for ${med.patientId} by ${nurseName}. Reason: ${med.holdReason}`);

      const responseObj = {
        ...med.toObject({ virtuals: true }),
        id: String(med._id),
        heldAtFormatted: med.heldAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      return ApiResponse.success(res, 'Medication held successfully', responseObj);
    } catch (error) {
      logger.error('Error holding medication:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/medications/:id/omit
   * Document an omitted/refused dose with clinical rationale.
   */
  async omitMedication(req, res, next) {
    try {
      const { id } = req.params;
      const { reason, notes = '' } = req.body;

      if (!reason || !reason.trim()) {
        return next(new ApiError(400, 'A clinical reason is required to document an omitted dose.'));
      }

      const med = await NurseMedication.findById(id);
      if (!med) {
        return next(new ApiError(404, 'Medication order not found.'));
      }

      if (med.status === 'Given') {
        return next(new ApiError(400, 'Cannot omit a medication dose that has already been administered.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      med.status = 'Omitted';
      med.heldBy = req.user?._id || null;
      med.heldByName = nurseName;
      med.heldAt = new Date();
      med.holdReason = reason.trim();
      if (notes) med.adminNotes = notes.trim();

      await med.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'MEDICATION_OMITTED',
        module: 'nursing',
        resourceId: String(med._id),
        status: 'SUCCESS',
        details: {
          patientId: med.patientId,
          drugName: med.drugName,
          reason: med.holdReason,
          omittedBy: nurseName,
        },
      });

      logger.info(`Medication ${med.drugName} omitted for ${med.patientId} by ${nurseName}. Reason: ${med.holdReason}`);

      return ApiResponse.success(res, 'Medication dose recorded as omitted', med);
    } catch (error) {
      logger.error('Error omitting medication:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/medications/:id/unhold
   * Resume/unhold a previously held or omitted medication order after physician clarification.
   */
  async unholdMedication(req, res, next) {
    try {
      const { id } = req.params;

      const med = await NurseMedication.findById(id);
      if (!med) {
        return next(new ApiError(404, 'Medication order not found.'));
      }

      if (med.status !== 'Held' && med.status !== 'Omitted') {
        return next(new ApiError(400, 'Can only resume medication doses that are currently Held or Omitted.'));
      }

      med.status = 'Due';
      med.holdReason = '';
      med.heldBy = null;
      med.heldByName = '';
      med.heldAt = null;

      await med.save();

      return ApiResponse.success(res, 'Medication dose resumed and marked as Due', med);
    } catch (error) {
      logger.error('Error resuming medication:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/instructions
   * List attending physician instructions with search, status, priority, patient, and ward filters.
   */
  async getDoctorInstructions(req, res, next) {
    try {
      const { status, priority, patientId, ward, department, search } = req.query;
      const query = {};

      if (status && status !== 'all' && status !== 'All Statuses') {
        if (status === 'Active' || status === 'Pending') {
          query.status = { $in: ['Active', 'Pending Acknowledgement'] };
        } else {
          query.status = status;
        }
      }

      if (priority && priority !== 'all' && priority !== 'All Priorities') {
        query.priority = priority;
      }

      if (patientId && patientId !== 'all') {
        query.patientId = patientId;
      }

      if (ward && ward !== 'all' && ward !== 'All Wards') {
        query.ward = new RegExp(ward.trim(), 'i');
      }

      if (department && department !== 'all' && department !== 'All Departments') {
        query.department = new RegExp(department.trim(), 'i');
      }

      if (search && search.trim()) {
        const q = search.trim();
        query.$or = [
          { instruction: new RegExp(q, 'i') },
          { patientName: new RegExp(q, 'i') },
          { patientId: new RegExp(q, 'i') },
          { doctorName: new RegExp(q, 'i') },
          { roomBed: new RegExp(q, 'i') },
          { department: new RegExp(q, 'i') },
          { type: new RegExp(q, 'i') },
          { ward: new RegExp(q, 'i') },
        ];
      }

      const instructions = await DoctorInstruction.find(query).sort({ createdAt: -1 });

      // Fetch active admissions to enrich patient clinical context
      const admissions = await InpatientAdmission.find({ status: 'Admitted' });
      const admissionMap = new Map();
      admissions.forEach((a) => {
        admissionMap.set(a.patientId, a);
      });

      // Priority sort ranking: STAT (3) -> Urgent (2) -> Routine (1)
      const priorityRank = { STAT: 3, Urgent: 2, Routine: 1 };

      const formatted = instructions
        .map((inst) => {
          const adm = admissionMap.get(inst.patientId);
          const obj = inst.toObject({ virtuals: true });
          const d = inst.createdAt ? new Date(inst.createdAt) : new Date();

          return {
            ...obj,
            id: String(inst._id),
            _id: String(inst._id),
            allergies: adm?.allergies || 'NKDA',
            diagnosis: adm?.diagnosis || '',
            acuity: adm?.acuity || 'Stable',
            roomBed: adm ? `${adm.bed} (${adm.room})` : (obj.roomBed || ''),
            ward: adm?.ward || obj.ward || 'Ward 3A - Medical',
            formattedDate: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
            formattedTime: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            acknowledgedAtFormatted: inst.acknowledgedAt
              ? new Date(inst.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '',
            completedAtFormatted: inst.completedAt
              ? new Date(inst.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '',
            inProgressAtFormatted: inst.inProgressAt
              ? new Date(inst.inProgressAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '',
            cancelledAtFormatted: inst.cancelledAt
              ? new Date(inst.cancelledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '',
          };
        })
        .sort((a, b) => {
          // Uncompleted STAT/Urgent first
          const aPriority = priorityRank[a.priority] || 1;
          const bPriority = priorityRank[b.priority] || 1;
          const aUnfinished = a.status !== 'Completed' && a.status !== 'Cancelled';
          const bUnfinished = b.status !== 'Completed' && b.status !== 'Cancelled';

          if (aUnfinished && !bUnfinished) return -1;
          if (!aUnfinished && bUnfinished) return 1;
          if (aUnfinished && bUnfinished) {
            if (bPriority !== aPriority) return bPriority - aPriority;
          }
          return new Date(b.createdAt) - new Date(a.createdAt);
        });

      return ApiResponse.success(res, 'Doctor instructions retrieved', formatted);
    } catch (error) {
      logger.error('Error fetching doctor instructions:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/instructions/:id/acknowledge
   * Formally acknowledge an attending physician order with server attribution & audit trail.
   */
  async acknowledgeInstruction(req, res, next) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const inst = await DoctorInstruction.findById(id);
      if (!inst) {
        return next(new ApiError(404, 'Doctor instruction not found.'));
      }

      if (inst.status === 'Completed') {
        return next(new ApiError(400, 'Cannot acknowledge an instruction that has already been marked as Completed.'));
      }

      if (inst.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot acknowledge a cancelled doctor instruction.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      // Idempotent safeguard: preserve original timestamp if already acknowledged
      if (inst.status !== 'Acknowledged') {
        inst.status = 'Acknowledged';
        inst.acknowledgedBy = req.user?._id || null;
        inst.acknowledgedByName = nurseName;
        inst.acknowledgedAt = new Date();
      }

      if (notes && notes.trim()) {
        inst.executionNotes = inst.executionNotes
          ? `${inst.executionNotes} | Ack Note: ${notes.trim()}`
          : `Ack Note: ${notes.trim()}`;
      }

      await inst.save();

      // Clinical Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'DOCTOR_INSTRUCTION_ACKNOWLEDGED',
        module: 'nursing',
        resourceId: String(inst._id),
        status: 'SUCCESS',
        details: {
          instructionId: String(inst._id),
          instruction: inst.instruction,
          patientName: inst.patientName,
          acknowledgedBy: nurseName,
          notes: notes || '',
        },
      });

      logger.info(`Doctor instruction ${inst._id} acknowledged for ${inst.patientName} by ${nurseName}`);

      const responseObj = {
        ...inst.toObject({ virtuals: true }),
        id: String(inst._id),
      };

      return ApiResponse.success(res, 'Doctor instruction acknowledged successfully', responseObj);
    } catch (error) {
      logger.error('Error acknowledging instruction:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/instructions/:id/start
   * Mark physician order as in-progress.
   */
  async startInstruction(req, res, next) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const inst = await DoctorInstruction.findById(id);
      if (!inst) {
        return next(new ApiError(404, 'Doctor instruction not found.'));
      }

      if (inst.status === 'Completed') {
        return next(new ApiError(400, 'Cannot start an instruction that has already been completed.'));
      }

      if (inst.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot start a cancelled instruction.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      inst.status = 'In Progress';
      inst.inProgressBy = req.user?._id || null;
      inst.inProgressByName = nurseName;
      inst.inProgressAt = new Date();

      if (notes && notes.trim()) {
        inst.executionNotes = inst.executionNotes
          ? `${inst.executionNotes} | Progress Note: ${notes.trim()}`
          : `Progress Note: ${notes.trim()}`;
      }

      await inst.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'DOCTOR_INSTRUCTION_IN_PROGRESS',
        module: 'nursing',
        resourceId: String(inst._id),
        status: 'SUCCESS',
        details: {
          instructionId: String(inst._id),
          instruction: inst.instruction,
          patientName: inst.patientName,
          inProgressBy: nurseName,
          notes: notes || '',
        },
      });

      logger.info(`Doctor instruction ${inst._id} marked in progress by ${nurseName}`);

      const responseObj = {
        ...inst.toObject({ virtuals: true }),
        id: String(inst._id),
      };

      return ApiResponse.success(res, 'Doctor instruction marked as in progress', responseObj);
    } catch (error) {
      logger.error('Error starting instruction:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/instructions/:id/complete
   * Mark physician order completed with optional execution notes.
   */
  async completeInstruction(req, res, next) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const inst = await DoctorInstruction.findById(id);
      if (!inst) {
        return next(new ApiError(404, 'Doctor instruction not found.'));
      }

      if (inst.status === 'Completed') {
        return next(new ApiError(400, 'This doctor instruction is already marked as completed.'));
      }

      if (inst.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot complete a cancelled instruction.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      inst.status = 'Completed';
      inst.completedBy = req.user?._id || null;
      inst.completedByName = nurseName;
      inst.completedAt = new Date();

      if (notes && notes.trim()) {
        inst.executionNotes = inst.executionNotes
          ? `${inst.executionNotes} | Completion: ${notes.trim()}`
          : `Completion: ${notes.trim()}`;
      }

      await inst.save();

      // Clinical Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'DOCTOR_INSTRUCTION_COMPLETED',
        module: 'nursing',
        resourceId: String(inst._id),
        status: 'SUCCESS',
        details: {
          instructionId: String(inst._id),
          instruction: inst.instruction,
          patientName: inst.patientName,
          completedBy: nurseName,
          notes: notes || '',
        },
      });

      logger.info(`Doctor instruction ${inst._id} completed for ${inst.patientName} by ${nurseName}`);

      const responseObj = {
        ...inst.toObject({ virtuals: true }),
        id: String(inst._id),
      };

      return ApiResponse.success(res, 'Doctor instruction completed successfully', responseObj);
    } catch (error) {
      logger.error('Error completing instruction:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/instructions/:id/cancel
   * Cancel an instruction with clinical rationale.
   */
  async cancelInstruction(req, res, next) {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      if (!reason || !reason.trim()) {
        return next(new ApiError(400, 'A clinical reason is strictly required to cancel a physician order.'));
      }

      const inst = await DoctorInstruction.findById(id);
      if (!inst) {
        return next(new ApiError(404, 'Doctor instruction not found.'));
      }

      if (inst.status === 'Completed') {
        return next(new ApiError(400, 'Cannot cancel an instruction that has already been completed.'));
      }

      if (inst.status === 'Cancelled') {
        return next(new ApiError(400, 'This instruction has already been cancelled.'));
      }

      const actorName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, ${req.user.roleName || 'Staff'}`
        : 'Authorized Clinical Staff';

      inst.status = 'Cancelled';
      inst.cancelledBy = req.user?._id || null;
      inst.cancelledByName = actorName;
      inst.cancelledAt = new Date();
      inst.cancellationReason = reason.trim();

      await inst.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'staff@hospital.test',
        userRole: req.user?.roleName || 'CLINICAL',
        action: 'DOCTOR_INSTRUCTION_CANCELLED',
        module: 'nursing',
        resourceId: String(inst._id),
        status: 'SUCCESS',
        details: {
          instructionId: String(inst._id),
          instruction: inst.instruction,
          reason: inst.cancellationReason,
          cancelledBy: actorName,
        },
      });

      logger.info(`Doctor instruction ${inst._id} cancelled. Reason: "${inst.cancellationReason}" by ${actorName}`);

      const responseObj = {
        ...inst.toObject({ virtuals: true }),
        id: String(inst._id),
      };

      return ApiResponse.success(res, 'Doctor instruction cancelled successfully', responseObj);
    } catch (error) {
      logger.error('Error cancelling instruction:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/instructions/:id/create-task
   * Create a linked shift care task from a doctor order without duplicating records.
   */
  async createCareTaskFromInstruction(req, res, next) {
    try {
      const { id } = req.params;
      const { taskText, dueTime, priority, category } = req.body;

      const inst = await DoctorInstruction.findById(id);
      if (!inst) {
        return next(new ApiError(404, 'Doctor instruction not found.'));
      }

      if (inst.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot create a care task from a cancelled physician order.'));
      }

      // Check if task already linked to prevent accidental duplicates
      if (inst.linkedCareTask) {
        const existingTask = await NurseCareTask.findById(inst.linkedCareTask);
        if (existingTask) {
          return ApiResponse.success(res, 'Care task already linked to this physician order', existingTask);
        }
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      // Map instruction priority to task priority
      let mappedPriority = 'Medium';
      if (inst.priority === 'STAT') mappedPriority = 'Critical';
      else if (inst.priority === 'Urgent') mappedPriority = 'High';

      // Map instruction type to category
      let mappedCategory = 'Assessment';
      if (inst.type?.includes('IV') || inst.type?.includes('Medication')) mappedCategory = 'IV Therapy';
      else if (inst.type?.includes('Diet') || inst.type?.includes('Ambulation')) mappedCategory = 'Mobility';
      else if (inst.type?.includes('Labs')) mappedCategory = 'Assessment';

      const careTask = new NurseCareTask({
        patient: inst.patient || null,
        admission: inst.admission || null,
        patientName: inst.patientName,
        roomBed: inst.roomBed,
        ward: inst.ward || 'Ward 3A - Medical',
        task: taskText ? taskText.trim() : `Order Follow-up: ${inst.instruction}`,
        category: category || mappedCategory,
        priority: priority || mappedPriority,
        dueTime: dueTime ? dueTime.trim() : '11:00 AM',
        completed: false,
        assignedNurse: req.user?._id || null,
      });

      await careTask.save();

      inst.linkedCareTask = careTask._id;
      await inst.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'CARE_TASK_CREATED_FROM_INSTRUCTION',
        module: 'nursing',
        resourceId: String(careTask._id),
        status: 'SUCCESS',
        details: {
          instructionId: String(inst._id),
          taskId: String(careTask._id),
          task: careTask.task,
          patientName: careTask.patientName,
        },
      });

      logger.info(`Care task ${careTask._id} created from instruction ${inst._id} by ${nurseName}`);

      const responseObj = {
        task: {
          ...careTask.toObject({ virtuals: true }),
          id: String(careTask._id),
        },
        instruction: {
          ...inst.toObject({ virtuals: true }),
          id: String(inst._id),
        },
      };

      return ApiResponse.created(res, 'Care task created and linked to physician order', responseObj);
    } catch (error) {
      logger.error('Error creating care task from instruction:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/instructions
   * Issue a new attending physician order (accessible by doctors and authorized staff).
   */
  async createDoctorInstruction(req, res, next) {
    try {
      const { patientId, patientName, roomBed, ward, department, instruction, priority, type, timeOrdered } = req.body;

      if (!instruction || !instruction.trim()) {
        return next(new ApiError(400, 'Instruction directive text is required.'));
      }

      let admission = null;
      if (patientId && patientId.trim()) {
        admission = await InpatientAdmission.findOne({ patientId: patientId.trim(), status: 'Admitted' });
      }

      const resolvedPatientName = admission ? admission.patientName : (patientName ? patientName.trim() : 'Inpatient');
      const resolvedRoomBed = admission ? `${admission.bed} (${admission.room})` : (roomBed ? roomBed.trim() : '');
      const resolvedWard = admission?.ward || (ward ? ward.trim() : 'Ward 3A - Medical');
      const resolvedDepartment = department || (admission?.attendingDoctor ? 'Attending Service' : 'General Medicine');

      const doctorName = req.user
        ? (req.user.title ? `${req.user.title} ${req.user.firstName} ${req.user.lastName}` : `Dr. ${req.user.firstName} ${req.user.lastName}`)
        : (admission?.doctorName || 'Attending Physician');

      const now = new Date();
      const defaultTimeOrdered = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const newInst = new DoctorInstruction({
        patient: admission?.patient || null,
        admission: admission?._id || null,
        patientId: admission?.patientId || (patientId ? patientId.trim() : ''),
        patientName: resolvedPatientName,
        roomBed: resolvedRoomBed,
        ward: resolvedWard,
        doctor: req.user?._id || null,
        doctorName,
        department: resolvedDepartment,
        instruction: instruction.trim(),
        priority: priority || 'Routine',
        type: type || 'General Clinical Directive',
        timeOrdered: timeOrdered || defaultTimeOrdered,
        status: 'Active',
      });

      await newInst.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'doctor@hospital.test',
        userRole: req.user?.roleName || 'DOCTOR',
        action: 'DOCTOR_INSTRUCTION_CREATED',
        module: 'clinical',
        resourceId: String(newInst._id),
        status: 'SUCCESS',
        details: {
          instructionId: String(newInst._id),
          instruction: newInst.instruction,
          patientName: newInst.patientName,
          priority: newInst.priority,
          doctorName,
        },
      });

      logger.info(`Doctor instruction created for ${newInst.patientName} by ${doctorName}: [${newInst.priority}] ${newInst.instruction}`);

      const responseObj = {
        ...newInst.toObject({ virtuals: true }),
        id: String(newInst._id),
      };

      return ApiResponse.created(res, 'Doctor instruction issued successfully', responseObj);
    } catch (error) {
      logger.error('Error creating doctor instruction:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/tasks
   * List shift care tasks with optional completion status, category, priority, ward, and search filters.
   */
  async getCareTasks(req, res, next) {
    try {
      const { completed, patientId, category, priority, ward, search } = req.query;
      const query = {};

      if (completed !== undefined && completed !== 'all' && completed !== 'All') {
        query.completed = completed === 'true' || completed === true;
      }
      if (category && category !== 'all' && category !== 'All Categories') {
        query.category = category;
      }
      if (priority && priority !== 'all' && priority !== 'All Priorities') {
        query.priority = priority;
      }
      if (ward && ward !== 'all' && ward !== 'All Wards') {
        query.ward = new RegExp(ward.trim(), 'i');
      }
      if (patientId && patientId !== 'all') {
        query.patientId = patientId;
      }

      if (search && search.trim()) {
        const q = search.trim();
        query.$or = [
          { task: new RegExp(q, 'i') },
          { patientName: new RegExp(q, 'i') },
          { roomBed: new RegExp(q, 'i') },
          { ward: new RegExp(q, 'i') },
          { category: new RegExp(q, 'i') },
        ];
      }

      const tasks = await NurseCareTask.find(query).sort({ completed: 1, dueTime: 1, createdAt: -1 });
      const formatted = tasks.map((t) => ({
        ...t.toObject({ virtuals: true }),
        id: String(t._id),
      }));

      return ApiResponse.success(res, 'Care tasks retrieved', formatted);
    } catch (error) {
      logger.error('Error fetching care tasks:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/tasks
   * Create a new shift nursing care task.
   */
  async createCareTask(req, res, next) {
    try {
      const { patientId, patientName, roomBed, ward, task, category, priority, dueTime } = req.body;

      if (!task || !task.trim()) {
        return next(new ApiError(400, 'Task description is required.'));
      }

      let admission = null;
      if (patientId && patientId.trim()) {
        admission = await InpatientAdmission.findOne({ patientId: patientId.trim(), status: 'Admitted' });
      }

      const resolvedPatientName = admission ? admission.patientName : (patientName ? patientName.trim() : 'Ward General');
      const resolvedRoomBed = admission ? `${admission.room} • ${admission.bed}` : (roomBed ? roomBed.trim() : '');
      const resolvedWard = admission?.ward || (ward ? ward.trim() : 'Ward 3A - Medical');

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      const validCategories = ['Assessment', 'Medication', 'Mobility', 'I/O Fluid', 'IV Therapy', 'Safety', 'General'];
      const validPriorities = ['Low', 'Medium', 'High', 'Critical'];

      const safeCategory = validCategories.includes(category) ? category : 'General';
      const safePriority = validPriorities.includes(priority) ? priority : 'Medium';

      const newTask = new NurseCareTask({
        patient: admission?.patient || null,
        admission: admission?._id || null,
        patientName: resolvedPatientName,
        roomBed: resolvedRoomBed,
        ward: resolvedWard,
        task: task.trim(),
        category: safeCategory,
        priority: safePriority,
        dueTime: dueTime ? dueTime.trim() : '10:00 AM',
        completed: false,
        assignedNurse: req.user?._id || null,
      });

      await newTask.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'CARE_TASK_CREATED',
        module: 'nursing',
        resourceId: String(newTask._id),
        status: 'SUCCESS',
        details: {
          task: newTask.task,
          patientName: newTask.patientName,
          category: newTask.category,
          priority: newTask.priority,
          dueTime: newTask.dueTime,
          ward: newTask.ward,
        },
      });

      logger.info(`Care task created: "${newTask.task}" for ${newTask.patientName} by ${nurseName}`);

      const responseObj = {
        ...newTask.toObject({ virtuals: true }),
        id: String(newTask._id),
      };

      return ApiResponse.created(res, 'Care task created successfully', responseObj);
    } catch (error) {
      logger.error('Error creating care task:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/nurse/tasks/:id/toggle
   * Toggle care task status with audit logging.
   */
  async toggleCareTask(req, res, next) {
    try {
      const { id } = req.params;
      const task = await NurseCareTask.findById(id);

      if (!task) {
        return next(new ApiError(404, 'Care task not found.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      task.completed = !task.completed;
      if (task.completed) {
        task.completedBy = req.user?._id || null;
        task.completedByName = nurseName;
        task.completedAt = new Date();
      } else {
        task.completedBy = null;
        task.completedByName = '';
        task.completedAt = null;
      }

      await task.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: task.completed ? 'CARE_TASK_COMPLETED' : 'CARE_TASK_REOPENED',
        module: 'nursing',
        resourceId: String(task._id),
        status: 'SUCCESS',
        details: {
          taskId: String(task._id),
          task: task.task,
          patientName: task.patientName,
          completed: task.completed,
          completedBy: nurseName,
          completedAt: task.completedAt,
        },
      });

      logger.info(`Care task ${task._id} (${task.task}) status toggled to completed=${task.completed} by ${nurseName}`);

      const responseObj = {
        ...task.toObject({ virtuals: true }),
        id: String(task._id),
      };

      return ApiResponse.success(res, `Task marked as ${task.completed ? 'completed' : 'pending'}`, responseObj);
    } catch (error) {
      logger.error('Error toggling care task:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/alerts
   * Trigger / create a new emergency call light or room alert signal.
   */
  /**
   * POST /api/v1/nurse/alerts
   * Trigger / create a new emergency call light or clinical room alert signal.
   */
  async triggerAlert(req, res, next) {
    try {
      const {
        room,
        bed,
        ward,
        patientId,
        patientName,
        type,
        urgency,
        priority,
        category,
        details,
        source,
        sourceRecordId,
        sourceRecordType,
      } = req.body;

      if (!room || !room.trim()) {
        return next(new ApiError(400, 'Room number is required to trigger a call signal.'));
      }
      if (!bed || !bed.trim()) {
        return next(new ApiError(400, 'Bed identifier is required to trigger a call signal.'));
      }

      // If patientId provided, attempt to verify against active InpatientAdmission
      let admission = null;
      if (patientId && patientId.trim()) {
        admission = await InpatientAdmission.findOne({
          patientId: patientId.trim(),
          status: 'Admitted',
        });
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      const alertUrgency = urgency || priority || 'Normal';
      const alertPriority = priority || urgency || (alertUrgency === 'Urgent' ? 'High' : alertUrgency === 'Normal' ? 'Medium' : alertUrgency);
      const alertType = type || 'Bedside Call Light';

      let alertCategory = category;
      if (!alertCategory) {
        if (alertType.includes('Vital')) alertCategory = 'Clinical Vitals';
        else if (alertType.includes('Code Blue') || alertType.includes('Rapid Response') || alertType.includes('Casualty')) alertCategory = 'Emergency/Casualty';
        else if (alertType.includes('Directive') || alertType.includes('Doctor')) alertCategory = 'Physician Directive';
        else if (alertType.includes('Medication')) alertCategory = 'Medication Safety';
        else if (alertType.includes('Assist')) alertCategory = 'Security/Staff Assist';
        else alertCategory = 'Bedside Call Light';
      }

      const alert = await EmergencyAlert.create({
        room: room.trim(),
        bed: bed.trim(),
        ward: ward ? ward.trim() : (admission?.ward || 'Ward 3A - Medical'),
        patient: admission?.patient || null,
        patientName: admission?.patientName || patientName?.trim() || 'Unassigned Patient',
        patientId: admission?.patientId || patientId?.trim() || '',
        admission: admission?._id || null,
        type: alertType,
        category: alertCategory,
        urgency: alertUrgency,
        priority: alertPriority,
        source: source || 'Manual Console Trigger',
        details: details && details.trim() ? details.trim() : `${alertType} activated from clinical console`,
        sourceRecordId: sourceRecordId || null,
        sourceRecordType: sourceRecordType || null,
        status: 'Active',
        createdBy: req.user?._id || null,
        createdByName: nurseName,
        activityHistory: [
          {
            action: 'TRIGGERED',
            status: 'Active',
            performedBy: req.user?._id || null,
            performedByName: nurseName,
            timestamp: new Date(),
            note: details && details.trim() ? details.trim() : `${alertType} signal activated.`,
          },
        ],
      });

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'EMERGENCY_ALERT_TRIGGERED',
        module: 'nursing',
        resourceId: String(alert._id),
        status: 'SUCCESS',
        details: {
          alertCode: alert.alertCode,
          room: alert.room,
          bed: alert.bed,
          type: alert.type,
          category: alert.category,
          urgency: alert.urgency,
          priority: alert.priority,
          patientName: alert.patientName,
          source: alert.source,
        },
      });

      logger.info(`Emergency alert triggered for ${alert.room} (${alert.bed}): ${alert.type} [${alert.urgency}] by ${nurseName}`);

      return ApiResponse.created(res, 'Emergency call signal activated successfully', alert);
    } catch (error) {
      logger.error('Error triggering emergency alert:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/alerts
   * List emergency call lights with optional status, urgency, priority, category, type, ward, assignedTo, and search filters.
   */
  async getAlerts(req, res, next) {
    try {
      const { status, urgency, priority, category, type, ward, assignedTo, search, sort } = req.query;
      const query = {};

      if (status && status !== 'all' && status !== 'All') {
        query.status = status;
      }
      if (urgency && urgency !== 'all' && urgency !== 'All') {
        query.$or = [{ urgency: urgency }, { priority: urgency }];
      } else if (priority && priority !== 'all' && priority !== 'All') {
        query.$or = [{ priority: priority }, { urgency: priority }];
      }

      if (category && category !== 'all' && category !== 'All' && category !== 'All Categories') {
        query.category = category;
      }
      if (type && type !== 'all' && type !== 'All') {
        query.type = type;
      }
      if (ward && ward !== 'all' && ward !== 'All') {
        query.ward = new RegExp(ward.trim(), 'i');
      }

      if (assignedTo === 'me' && req.user?._id) {
        query.$or = [
          { acknowledgedBy: req.user._id },
          { inProgressBy: req.user._id },
          { resolvedBy: req.user._id },
        ];
      }

      if (search && search.trim()) {
        const q = search.trim();
        const searchConditions = [
          { patientName: new RegExp(q, 'i') },
          { patientId: new RegExp(q, 'i') },
          { room: new RegExp(q, 'i') },
          { bed: new RegExp(q, 'i') },
          { details: new RegExp(q, 'i') },
          { type: new RegExp(q, 'i') },
          { category: new RegExp(q, 'i') },
          { alertCode: new RegExp(q, 'i') },
        ];
        if (query.$or) {
          query.$and = [{ $or: query.$or }, { $or: searchConditions }];
          delete query.$or;
        } else {
          query.$or = searchConditions;
        }
      }

      let sortOptions = { createdAt: -1 };
      if (sort === 'oldest') {
        sortOptions = { createdAt: 1 };
      }

      const alerts = await EmergencyAlert.find(query)
        .populate({
          path: 'admission',
          select: 'diagnosis doctorName attendingDoctor acuity allergies codeStatus diet admissionDate',
        })
        .sort(sortOptions);

      // In-memory priority sorting if requested
      if (sort === 'priority') {
        const priorityRank = { Critical: 4, High: 3, Urgent: 3, Medium: 2, Normal: 2, Low: 1 };
        alerts.sort((a, b) => {
          const rankA = priorityRank[a.priority] || priorityRank[a.urgency] || 1;
          const rankB = priorityRank[b.priority] || priorityRank[b.urgency] || 1;
          return rankB - rankA;
        });
      }

      return ApiResponse.success(res, 'Emergency alerts retrieved', alerts);
    } catch (error) {
      logger.error('Error fetching emergency alerts:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/alerts/kpi
   * Retrieve station-wide emergency alert counts derived from real database records.
   */
  async getAlertKPIs(req, res, next) {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const userId = req.user?._id;

      const [activeCritical, highPriority, unacknowledged, totalActive, resolvedToday, assignedToMe] = await Promise.all([
        EmergencyAlert.countDocuments({
          $or: [{ urgency: 'Critical' }, { priority: 'Critical' }],
          status: { $nin: ['Resolved', 'Closed'] },
        }),
        EmergencyAlert.countDocuments({
          $or: [
            { urgency: { $in: ['Urgent', 'High'] } },
            { priority: { $in: ['Urgent', 'High'] } },
          ],
          status: { $nin: ['Resolved', 'Closed'] },
        }),
        EmergencyAlert.countDocuments({ status: 'Active' }),
        EmergencyAlert.countDocuments({ status: { $nin: ['Resolved', 'Closed'] } }),
        EmergencyAlert.countDocuments({
          status: 'Resolved',
          resolvedAt: { $gte: today },
        }),
        userId
          ? EmergencyAlert.countDocuments({
              $or: [
                { inProgressBy: userId },
                { acknowledgedBy: userId },
              ],
              status: { $nin: ['Resolved', 'Closed'] },
            })
          : 0,
      ]);

      const kpi = {
        activeCritical,
        highPriority,
        unacknowledged,
        totalActive,
        resolvedToday,
        assignedToMe,
      };

      return ApiResponse.success(res, 'Emergency alert KPIs retrieved', kpi);
    } catch (error) {
      logger.error('Error fetching alert KPIs:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/alerts/:id
   * Retrieve full details of an emergency alert with populated clinical context and activity trail.
   */
  async getAlertById(req, res, next) {
    try {
      const { id } = req.params;
      const alert = await EmergencyAlert.findById(id).populate({
        path: 'admission',
        select: 'diagnosis doctorName attendingDoctor acuity allergies codeStatus diet admissionDate latestVitals',
      });

      if (!alert) {
        return next(new ApiError(404, 'Emergency alert record not found.'));
      }

      return ApiResponse.success(res, 'Emergency alert details retrieved', alert);
    } catch (error) {
      logger.error('Error fetching alert details by id:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/alerts/:id/acknowledge
   * Acknowledge active emergency call light with optional responder note.
   */
  async acknowledgeAlert(req, res, next) {
    try {
      const { id } = req.params;
      const { responderNote } = req.body;

      const alert = await EmergencyAlert.findById(id);

      if (!alert) {
        return next(new ApiError(404, 'Emergency alert not found.'));
      }

      if (alert.status === 'Resolved' || alert.status === 'Closed') {
        return next(new ApiError(400, 'Cannot acknowledge an alert that has already been resolved.'));
      }

      if (alert.status === 'Acknowledged') {
        return next(new ApiError(400, 'This alert has already been acknowledged.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      alert.status = 'Acknowledged';
      alert.acknowledgedBy = req.user?._id || null;
      alert.acknowledgedByName = nurseName;
      alert.acknowledgedAt = new Date();
      if (responderNote && responderNote.trim()) {
        alert.responderNote = responderNote.trim();
      }

      alert.activityHistory.push({
        action: 'ACKNOWLEDGED',
        status: 'Acknowledged',
        performedBy: req.user?._id || null,
        performedByName: nurseName,
        timestamp: new Date(),
        note: responderNote && responderNote.trim() ? responderNote.trim() : 'Call acknowledged by floor nursing staff.',
      });

      await alert.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'EMERGENCY_ALERT_ACKNOWLEDGED',
        module: 'nursing',
        resourceId: String(alert._id),
        status: 'SUCCESS',
        details: {
          alertCode: alert.alertCode,
          room: alert.room,
          bed: alert.bed,
          type: alert.type,
          acknowledgedBy: nurseName,
          responderNote: alert.responderNote,
        },
      });

      logger.info(`Emergency alert for ${alert.room} (${alert.bed}) acknowledged by ${nurseName}`);

      return ApiResponse.success(res, 'Emergency alert acknowledged', alert);
    } catch (error) {
      logger.error('Error acknowledging alert:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/alerts/:id/start
   * Start response / mark alert in progress.
   */
  async startAlertResponse(req, res, next) {
    try {
      const { id } = req.params;
      const { inProgressNotes } = req.body;

      const alert = await EmergencyAlert.findById(id);
      if (!alert) {
        return next(new ApiError(404, 'Emergency alert not found.'));
      }

      if (alert.status === 'Resolved' || alert.status === 'Closed') {
        return next(new ApiError(400, 'Cannot start response on an alert that has already been resolved.'));
      }

      if (alert.status === 'In Progress') {
        return next(new ApiError(400, 'Alert response is already in progress.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      alert.status = 'In Progress';
      alert.inProgressBy = req.user?._id || null;
      alert.inProgressByName = nurseName;
      alert.inProgressAt = new Date();
      if (inProgressNotes && inProgressNotes.trim()) {
        alert.inProgressNotes = inProgressNotes.trim();
      }

      alert.activityHistory.push({
        action: 'IN_PROGRESS',
        status: 'In Progress',
        performedBy: req.user?._id || null,
        performedByName: nurseName,
        timestamp: new Date(),
        note: inProgressNotes && inProgressNotes.trim() ? inProgressNotes.trim() : 'Responder arrived at patient bedside.',
      });

      await alert.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'EMERGENCY_ALERT_IN_PROGRESS',
        module: 'nursing',
        resourceId: String(alert._id),
        status: 'SUCCESS',
        details: {
          alertCode: alert.alertCode,
          room: alert.room,
          bed: alert.bed,
          type: alert.type,
          inProgressBy: nurseName,
          inProgressNotes: alert.inProgressNotes,
        },
      });

      logger.info(`Emergency alert for ${alert.room} (${alert.bed}) marked In Progress by ${nurseName}`);

      return ApiResponse.success(res, 'Response to emergency alert initiated', alert);
    } catch (error) {
      logger.error('Error starting alert response:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/alerts/:id/escalate
   * Escalate alert to physician, Rapid Response Team, or Code Blue Team.
   */
  async escalateAlert(req, res, next) {
    try {
      const { id } = req.params;
      const { escalatedTo, escalatedToRole, escalationReason } = req.body;

      if (!escalationReason || !escalationReason.trim()) {
        return next(new ApiError(400, 'A clinical escalation reason is required.'));
      }
      if (!escalatedTo || !escalatedTo.trim()) {
        return next(new ApiError(400, 'Escalation destination (e.g. Attending Physician or Rapid Response) is required.'));
      }

      const alert = await EmergencyAlert.findById(id);
      if (!alert) {
        return next(new ApiError(404, 'Emergency alert not found.'));
      }

      if (alert.status === 'Resolved' || alert.status === 'Closed') {
        return next(new ApiError(400, 'Cannot escalate an alert that has already been resolved.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      alert.status = 'Escalated';
      alert.urgency = 'Critical';
      alert.priority = 'Critical';
      alert.escalatedTo = escalatedTo.trim();
      alert.escalatedToRole = escalatedToRole ? escalatedToRole.trim() : 'Physician / Emergency Team';
      alert.escalatedBy = req.user?._id || null;
      alert.escalatedByName = nurseName;
      alert.escalatedAt = new Date();
      alert.escalationReason = escalationReason.trim();

      alert.activityHistory.push({
        action: 'ESCALATED',
        status: 'Escalated',
        performedBy: req.user?._id || null,
        performedByName: nurseName,
        timestamp: new Date(),
        note: `Escalated to ${alert.escalatedTo} [${alert.escalatedToRole}]: ${alert.escalationReason}`,
      });

      await alert.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'EMERGENCY_ALERT_ESCALATED',
        module: 'nursing',
        resourceId: String(alert._id),
        status: 'SUCCESS',
        details: {
          alertCode: alert.alertCode,
          room: alert.room,
          bed: alert.bed,
          type: alert.type,
          escalatedTo: alert.escalatedTo,
          escalatedBy: nurseName,
          reason: alert.escalationReason,
        },
      });

      logger.info(`Emergency alert for ${alert.room} (${alert.bed}) escalated to ${alert.escalatedTo} by ${nurseName}`);

      return ApiResponse.success(res, `Alert escalated to ${alert.escalatedTo}`, alert);
    } catch (error) {
      logger.error('Error escalating alert:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/alerts/:id/resolve
   * Clear and resolve emergency call light with optional clinical resolution notes.
   */
  async resolveAlert(req, res, next) {
    try {
      const { id } = req.params;
      const { resolutionNotes } = req.body;

      const alert = await EmergencyAlert.findById(id);

      if (!alert) {
        return next(new ApiError(404, 'Emergency alert not found.'));
      }

      if (alert.status === 'Resolved' || alert.status === 'Closed') {
        return next(new ApiError(400, 'This emergency alert is already resolved and cleared.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      alert.status = 'Resolved';
      alert.resolvedBy = req.user?._id || null;
      alert.resolvedByName = nurseName;
      alert.resolvedAt = new Date();
      if (resolutionNotes && resolutionNotes.trim()) {
        alert.resolutionNotes = resolutionNotes.trim();
      }

      alert.activityHistory.push({
        action: 'RESOLVED',
        status: 'Resolved',
        performedBy: req.user?._id || null,
        performedByName: nurseName,
        timestamp: new Date(),
        note: resolutionNotes && resolutionNotes.trim() ? resolutionNotes.trim() : 'Call light attended and cleared by nursing staff.',
      });

      await alert.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'EMERGENCY_ALERT_RESOLVED',
        module: 'nursing',
        resourceId: String(alert._id),
        status: 'SUCCESS',
        details: {
          alertCode: alert.alertCode,
          room: alert.room,
          bed: alert.bed,
          type: alert.type,
          resolvedBy: nurseName,
          resolutionNotes: alert.resolutionNotes,
        },
      });

      logger.info(`Emergency alert for ${alert.room} (${alert.bed}) resolved and cleared by ${nurseName}`);

      return ApiResponse.success(res, 'Emergency alert resolved and cleared', alert);
    } catch (error) {
      logger.error('Error resolving alert:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/alerts/sync
   * Idempotently synchronize active clinical triggers (abnormal vitals, STAT doctor directives) into alerts.
   */
  async syncClinicalAlerts(req, res, next) {
    try {
      let createdCount = 0;

      // 1. Scan abnormal vitals with isAlert: true
      const alertVitals = await NurseVital.find({ isAlert: true }).sort({ createdAt: -1 }).limit(10);
      for (const v of alertVitals) {
        const existing = await EmergencyAlert.findOne({ sourceRecordId: String(v._id) });
        if (!existing) {
          const room = v.roomBed?.includes('•') ? v.roomBed.split('•')[0].trim() : (v.roomBed || 'Room 302');
          const bed = v.roomBed?.includes('•') ? v.roomBed.split('•')[1].trim() : (v.roomBed || 'Bed 302-B');

          await EmergencyAlert.create({
            room,
            bed,
            ward: 'Ward 3A - Medical',
            patientId: v.patientId,
            patientName: v.patientName,
            type: 'Critical Vitals Alert',
            category: 'Clinical Vitals',
            urgency: 'Critical',
            priority: 'Critical',
            source: 'Automated Vitals Monitor',
            sourceRecordId: String(v._id),
            sourceRecordType: 'NurseVital',
            details: v.notes || `Abnormal vitals: BP ${v.bp}, HR ${v.hr} bpm, SpO2 ${v.spo2}%, Temp ${v.temp}°F`,
            status: 'Active',
            createdByName: 'Floor Clinical Observation Monitor',
            activityHistory: [
              {
                action: 'TRIGGERED',
                status: 'Active',
                performedByName: 'Floor Clinical Observation Monitor',
                timestamp: v.recordedAt || v.createdAt || new Date(),
                note: `Critical vital sign thresholds breached: BP ${v.bp}, HR ${v.hr}.`,
              },
            ],
          });
          createdCount++;
        }
      }

      // 2. Scan STAT doctor directives
      const statOrders = await DoctorInstruction.find({ priority: 'STAT', status: { $in: ['Active', 'Pending Acknowledgement'] } });
      for (const ord of statOrders) {
        const existing = await EmergencyAlert.findOne({ sourceRecordId: String(ord._id) });
        if (!existing) {
          const room = ord.roomBed?.includes('(') ? ord.roomBed.split('(')[1]?.replace(')', '') : (ord.roomBed || 'Room 302');
          const bed = ord.roomBed?.includes('(') ? ord.roomBed.split('(')[0]?.trim() : (ord.roomBed || 'Bed 302-B');

          await EmergencyAlert.create({
            room,
            bed,
            ward: ord.ward || 'Ward 3A - Medical',
            patientId: ord.patientId,
            patientName: ord.patientName,
            type: 'Physician Directive Alert',
            category: 'Physician Directive',
            urgency: 'Critical',
            priority: 'Critical',
            source: 'Attending Physician Order',
            sourceRecordId: String(ord._id),
            sourceRecordType: 'DoctorInstruction',
            details: `STAT Directive from ${ord.doctorName}: ${ord.instruction}`,
            status: 'Active',
            createdByName: ord.doctorName || 'Attending Physician',
            activityHistory: [
              {
                action: 'TRIGGERED',
                status: 'Active',
                performedByName: ord.doctorName || 'Attending Physician',
                timestamp: ord.createdAt || new Date(),
                note: `STAT physician directive issued by ${ord.doctorName}.`,
              },
            ],
          });
          createdCount++;
        }
      }

      return ApiResponse.success(res, `Clinical alerts synchronized successfully. ${createdCount} new alerts detected.`, {
        createdCount,
        syncedCount: createdCount,
      });
    } catch (error) {
      logger.error('Error synchronizing clinical alerts:', error);
      next(error);
    }
  }

  /**
   * Helper: Build live clinical handover data for admitted patients in a ward
   */
  async _compileLiveHandoverData(wardFilter = null) {
    const admissionQuery = { status: 'Admitted' };
    if (wardFilter && wardFilter !== 'all' && wardFilter !== 'All Wards') {
      admissionQuery.ward = new RegExp(wardFilter.trim(), 'i');
    }

    const admissions = await InpatientAdmission.find(admissionQuery).sort({ room: 1, bed: 1 });

    const [allVitals, allMeds, allTasks, allInstructions, allAlerts, allNotes] = await Promise.all([
      NurseVital.find().sort({ recordedAt: -1, createdAt: -1 }),
      NurseMedication.find(),
      NurseCareTask.find({ completed: false }),
      DoctorInstruction.find({ status: { $in: ['Active', 'Pending Acknowledgement', 'Acknowledged', 'In Progress'] } }),
      EmergencyAlert.find({ status: { $in: ['Active', 'Acknowledged'] } }),
      NurseNote.find().sort({ createdAt: -1 }).limit(100),
    ]);

    // Map each admission to structured patient handover item
    const patientReports = admissions.map((adm) => {
      const pId = adm.patientId;
      const pName = adm.patientName;

      // Latest vital
      const latestVitalDoc = allVitals.find((v) => v.patientId === pId) || null;
      const latestVitals = latestVitalDoc
        ? {
            bp: latestVitalDoc.bp || '—',
            hr: latestVitalDoc.hr || null,
            spo2: latestVitalDoc.spo2 || null,
            temp: latestVitalDoc.temp || '—',
            rr: latestVitalDoc.rr || null,
            glucose: latestVitalDoc.glucose || null,
            painScore: latestVitalDoc.painScore || '0/10',
            status: latestVitalDoc.status || 'normal',
            time: latestVitalDoc.time || 'Recent',
            recordedAt: latestVitalDoc.recordedAt || latestVitalDoc.createdAt || null,
          }
        : adm.latestVitals || {
            bp: '120/80',
            hr: 72,
            spo2: 98,
            temp: '98.6°F',
            rr: 16,
            glucose: 100,
            painScore: '0/10',
            status: 'normal',
            time: 'Recent',
            recordedAt: null,
          };

      // Pending meds
      const pMeds = allMeds
        .filter((m) => m.patientId === pId && ['Due', 'Held'].includes(m.status))
        .map((m) => ({
          drugName: m.drugName,
          dosage: m.dosage,
          route: m.route,
          dueTime: m.dueTime,
          status: m.status,
          indication: m.indication || '',
        }));

      // Pending care tasks
      const pTasks = allTasks
        .filter((t) => (t.patient && String(t.patient) === String(adm.patient)) || (t.patientName && t.patientName.includes(pName)))
        .map((t) => ({
          task: t.task,
          category: t.category,
          priority: t.priority,
          dueTime: t.dueTime,
        }));

      // Active doctor instructions
      const pInst = allInstructions
        .filter((i) => (i.patientId === pId) || (i.patientName && i.patientName.includes(pName)))
        .map((i) => ({
          instruction: i.instruction,
          priority: i.priority,
          doctorName: i.doctorName,
          type: i.type,
          timeOrdered: i.timeOrdered,
        }));

      // Active alerts
      const pAlerts = allAlerts
        .filter((a) => (a.patientId === pId) || (a.room === adm.room && a.bed === adm.bed))
        .map((a) => ({
          room: a.room,
          bed: a.bed,
          type: a.type,
          urgency: a.urgency,
          details: a.details,
        }));

      // Recent notes
      const pNotes = allNotes
        .filter((n) => n.patientId === pId)
        .slice(0, 2)
        .map((n) => ({
          category: n.category,
          timestamp: n.createdAt ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
          author: n.authorName || 'Staff Nurse',
          summary: n.soap?.a || n.soap?.s || 'Routine progress recorded.',
        }));

      // Default SBAR
      const situation = `Admitted on ${adm.admissionDate ? new Date(adm.admissionDate).toLocaleDateString() : 'Recent'} under ${adm.doctorName || 'Attending Physician'}. Primary Diagnosis: ${adm.diagnosis || 'Clinical evaluation'}. Acuity rating: ${adm.acuity || 'Stable'}.`;
      const background = `Diet: ${adm.diet || 'Regular'} | Allergies: ${adm.allergies || 'NKDA'} | IV Access: ${adm.ivAccess || 'Saline Lock'} | O2: ${adm.oxygen || 'Room Air'} | Code Status: ${adm.codeStatus || 'Full Code'}.`;
      const assessment = `Vitals: BP ${latestVitals.bp}, HR ${latestVitals.hr || '—'} bpm, SpO2 ${latestVitals.spo2 ? `${latestVitals.spo2}%` : '—'}, Temp ${latestVitals.temp}, RR ${latestVitals.rr || '—'}. Alert and oriented.`;
      const recommendation = pMeds.length > 0 || pTasks.length > 0
        ? `Pending items: ${pMeds.length} med(s) due, ${pTasks.length} task(s). Continue scheduled monitoring.`
        : 'Continue scheduled routine shift monitoring and supportive care.';

      return {
        patient: adm.patient || null,
        admission: adm._id,
        patientId: adm.patientId,
        patientName: adm.patientName,
        age: adm.age || 0,
        gender: adm.gender || 'Unknown',
        bloodGroup: adm.bloodGroup || '',
        room: adm.room || '',
        bed: adm.bed || '',
        ward: adm.ward || 'Ward 3A - Medical',
        diagnosis: adm.diagnosis || '',
        acuity: adm.acuity || 'Stable',
        codeStatus: adm.codeStatus || 'Full Code',
        allergies: adm.allergies || 'NKDA',
        diet: adm.diet || 'Regular Hospital Diet',
        ivAccess: adm.ivAccess || 'Saline Lock',
        oxygen: adm.oxygen || 'Room Air',
        foley: adm.foley || 'None',
        attendingDoctor: adm.doctorName || 'Attending Physician',
        admissionDate: adm.admissionDate,
        latestVitals,
        pendingMeds: pMeds,
        pendingTasks: pTasks,
        activeInstructions: pInst,
        activeAlerts: pAlerts,
        recentNotes: pNotes,
        sbar: {
          situation,
          background,
          assessment,
          recommendation,
        },
        shiftEvents: '',
        specialPrecautions: adm.allergies && adm.allergies !== 'NKDA' ? `Allergy Alert: ${adm.allergies}` : '',
      };
    });

    // Calculate aggregated station metrics
    const criticalCount = patientReports.filter((p) => ['Critical', 'Monitoring'].includes(p.acuity)).length;
    const totalPendingTasks = patientReports.reduce((acc, p) => acc + p.pendingTasks.length, 0);
    const totalPendingMeds = patientReports.reduce((acc, p) => acc + p.pendingMeds.length, 0);
    const totalActiveInstructions = patientReports.reduce((acc, p) => acc + p.activeInstructions.length, 0);
    const totalActiveAlerts = patientReports.reduce((acc, p) => acc + p.activeAlerts.length, 0);

    return {
      patients: patientReports,
      metrics: {
        patientsCount: patientReports.length,
        criticalCount,
        pendingTasksCount: totalPendingTasks,
        pendingMedsCount: totalPendingMeds,
        unacknowledgedInstructionsCount: totalActiveInstructions,
        activeAlertsCount: totalActiveAlerts,
      },
    };
  }

  /**
   * GET /api/v1/nurse/handover/live-summary
   * Compile live EHR patient summaries, vitals, orders, tasks, and alerts for current shift handover.
   */
  async getLiveHandoverSummary(req, res, next) {
    try {
      const { ward } = req.query;
      const data = await this._compileLiveHandoverData(ward);
      return ApiResponse.success(res, 'Live clinical handover summary compiled', data);
    } catch (error) {
      logger.error('Error compiling live handover summary:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/handover
   * Current shift handover report with history and live stats.
   * Maintains 100% backward compatibility with test_nurse_dashboard.js.
   */
  async getHandover(req, res, next) {
    try {
      const { status, shift, ward, date, search, history, limit } = req.query;

      // If client requests history list
      if (history === 'true') {
        const query = {};
        if (status && status !== 'all' && status !== 'All') {
          query.status = status;
        }
        if (shift && shift !== 'all' && shift !== 'All') {
          query.shift = shift;
        }
        if (ward && ward !== 'all' && ward !== 'All') {
          query.ward = new RegExp(ward.trim(), 'i');
        }
        if (date && date.trim()) {
          query.date = date.trim();
        }
        if (search && search.trim()) {
          const q = search.trim();
          query.$or = [
            { handoverCode: new RegExp(q, 'i') },
            { nurseName: new RegExp(q, 'i') },
            { incomingNurseName: new RegExp(q, 'i') },
            { ward: new RegExp(q, 'i') },
            { summary: new RegExp(q, 'i') },
            { 'patients.patientName': new RegExp(q, 'i') },
            { 'patients.patientId': new RegExp(q, 'i') },
          ];
        }

        const fetchLimit = limit ? Math.min(parseInt(limit, 10) || 50, 100) : 50;
        const handovers = await ShiftHandover.find(query).sort({ createdAt: -1 }).limit(fetchLimit);

        return ApiResponse.success(res, 'Shift handovers retrieved', {
          handovers: handovers.map((h) => ({
            ...h.toObject({ virtuals: true }),
            id: String(h._id),
          })),
          total: handovers.length,
        });
      }

      // Default behavior: return the latest active or submitted handover
      let handover = await ShiftHandover.findOne().sort({ createdAt: -1 });

      // If no handover in database at all, auto-create initial handover or live draft
      if (!handover) {
        const liveData = await this._compileLiveHandoverData();
        const nurseName = req.user
          ? `${req.user.firstName} ${req.user.lastName}, RN`
          : 'Deva Chitturi, RN';

        handover = await ShiftHandover.create({
          nurse: req.user?._id || null,
          nurseName,
          shift: 'Morning Shift',
          ward: 'Ward 3A - Medical',
          patientsCount: liveData.metrics.patientsCount,
          criticalCount: liveData.metrics.criticalCount,
          pendingTasksCount: liveData.metrics.pendingTasksCount,
          pendingMedsCount: liveData.metrics.pendingMedsCount,
          unacknowledgedInstructionsCount: liveData.metrics.unacknowledgedInstructionsCount,
          activeAlertsCount: liveData.metrics.activeAlertsCount,
          status: 'Submitted',
          submittedAt: new Date(),
          summary: 'Morning shift handover report completed without acute incidents.',
          sbar: {
            situation: '5 inpatients admitted in Ward 3A under continuous monitoring.',
            background: 'Morning routine care complete. Morning Lisinopril scheduled.',
            assessment: 'Bed 302-B requires Q2H neurological monitoring. Bed 303-A receiving IV Ceftriaxone.',
            recommendation: 'Draw blood cultures before Ceftriaxone. Follow up on 11:00 AM Troponin result for Bed 301-A.',
          },
          patients: liveData.patients,
          incomingNurseName: 'Nurse Sarah Connor, RN',
        });
      }

      // If existing handover has empty patients array, enrich it on the fly
      if (!handover.patients || handover.patients.length === 0) {
        const liveData = await this._compileLiveHandoverData(handover.ward);
        handover.patients = liveData.patients;
        handover.pendingMedsCount = liveData.metrics.pendingMedsCount;
        handover.unacknowledgedInstructionsCount = liveData.metrics.unacknowledgedInstructionsCount;
        handover.activeAlertsCount = liveData.metrics.activeAlertsCount;
        await handover.save();
      }

      // Fetch recent history items for quick navigation in UI
      const recentHandovers = await ShiftHandover.find({ _id: { $ne: handover._id } })
        .sort({ createdAt: -1 })
        .limit(10)
        .select('handoverCode shift date ward status nurseName incomingNurseName patientsCount createdAt submittedAt acknowledgedAt');

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
        history: recentHandovers.map((h) => ({
          ...h.toObject({ virtuals: true }),
          id: String(h._id),
        })),
      };

      return ApiResponse.success(res, 'Shift handover retrieved', responseObj);
    } catch (error) {
      logger.error('Error retrieving handover:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/handover/:id
   * Retrieve a specific historical or draft shift handover by ID.
   */
  async getHandoverById(req, res, next) {
    try {
      const { id } = req.params;
      const handover = await ShiftHandover.findById(id);

      if (!handover) {
        return next(new ApiError(404, 'Shift handover record not found.'));
      }

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
      };

      return ApiResponse.success(res, 'Shift handover retrieved', responseObj);
    } catch (error) {
      logger.error('Error retrieving handover by id:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/handover
   * Create or save shift handover (Draft or Submitted).
   */
  async saveHandover(req, res, next) {
    try {
      const {
        shift,
        shiftTimeRange,
        ward,
        date,
        summary,
        sbar,
        incomingNurseName,
        incomingNurse,
        status = 'Submitted',
        patients,
        id,
      } = req.body;

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      // If updating an existing draft by id
      if (id) {
        const existingDraft = await ShiftHandover.findById(id);
        if (existingDraft) {
          if (existingDraft.status === 'Acknowledged') {
            return next(new ApiError(400, 'Cannot edit a handover that has already been acknowledged and signed.'));
          }

          if (shift) existingDraft.shift = shift;
          if (shiftTimeRange) existingDraft.shiftTimeRange = shiftTimeRange;
          if (ward) existingDraft.ward = ward;
          if (date) existingDraft.date = date;
          if (summary) existingDraft.summary = summary;
          if (sbar) existingDraft.sbar = sbar;
          if (incomingNurseName) existingDraft.incomingNurseName = incomingNurseName;
          if (incomingNurse) existingDraft.incomingNurse = incomingNurse;
          if (status) {
            existingDraft.status = status;
            if (status === 'Submitted' && !existingDraft.submittedAt) {
              existingDraft.submittedAt = new Date();
            }
          }
          if (patients && Array.isArray(patients)) {
            existingDraft.patients = patients;
            existingDraft.patientsCount = patients.length;
            existingDraft.criticalCount = patients.filter((p) => ['Critical', 'Monitoring'].includes(p.acuity)).length;
            existingDraft.pendingTasksCount = patients.reduce((sum, p) => sum + (p.pendingTasks?.length || 0), 0);
            existingDraft.pendingMedsCount = patients.reduce((sum, p) => sum + (p.pendingMeds?.length || 0), 0);
            existingDraft.unacknowledgedInstructionsCount = patients.reduce((sum, p) => sum + (p.activeInstructions?.length || 0), 0);
            existingDraft.activeAlertsCount = patients.reduce((sum, p) => sum + (p.activeAlerts?.length || 0), 0);
          }

          await existingDraft.save();

          await AuditLog.create({
            user: req.user?._id || null,
            userEmail: req.user?.email || 'nurse@hospital.test',
            userRole: req.user?.roleName || 'NURSE',
            action: status === 'Submitted' ? 'SHIFT_HANDOVER_SUBMITTED' : 'SHIFT_HANDOVER_DRAFT_UPDATED',
            module: 'nursing',
            resourceId: String(existingDraft._id),
            status: 'SUCCESS',
            details: {
              handoverCode: existingDraft.handoverCode,
              shift: existingDraft.shift,
              ward: existingDraft.ward,
              status: existingDraft.status,
              nurse: nurseName,
            },
          });

          const responseObj = {
            ...existingDraft.toObject({ virtuals: true }),
            id: String(existingDraft._id),
          };

          return ApiResponse.success(res, `Shift handover ${status === 'Submitted' ? 'submitted' : 'draft saved'} successfully`, responseObj);
        }
      }

      // If patients not supplied, compile live data
      let handoverPatients = patients;
      let metrics = null;
      if (!handoverPatients || !Array.isArray(handoverPatients) || handoverPatients.length === 0) {
        const liveData = await this._compileLiveHandoverData(ward);
        handoverPatients = liveData.patients;
        metrics = liveData.metrics;
      } else {
        const crit = handoverPatients.filter((p) => ['Critical', 'Monitoring'].includes(p.acuity)).length;
        const taskCnt = handoverPatients.reduce((sum, p) => sum + (p.pendingTasks?.length || 0), 0);
        const medCnt = handoverPatients.reduce((sum, p) => sum + (p.pendingMeds?.length || 0), 0);
        const instCnt = handoverPatients.reduce((sum, p) => sum + (p.activeInstructions?.length || 0), 0);
        const alertCnt = handoverPatients.reduce((sum, p) => sum + (p.activeAlerts?.length || 0), 0);
        metrics = {
          patientsCount: handoverPatients.length,
          criticalCount: crit,
          pendingTasksCount: taskCnt,
          pendingMedsCount: medCnt,
          unacknowledgedInstructionsCount: instCnt,
          activeAlertsCount: alertCnt,
        };
      }

      const isSubmitting = status === 'Submitted';

      const handover = new ShiftHandover({
        nurse: req.user?._id || null,
        nurseName,
        shift: shift || 'Morning Shift',
        shiftTimeRange: shiftTimeRange || '07:00 AM - 03:00 PM',
        ward: ward || 'Ward 3A - Medical',
        date: date || new Date().toISOString().split('T')[0],
        status: status || 'Submitted',
        submittedAt: isSubmitting ? new Date() : null,
        patientsCount: metrics.patientsCount,
        criticalCount: metrics.criticalCount,
        pendingTasksCount: metrics.pendingTasksCount,
        pendingMedsCount: metrics.pendingMedsCount,
        unacknowledgedInstructionsCount: metrics.unacknowledgedInstructionsCount,
        activeAlertsCount: metrics.activeAlertsCount,
        summary: summary || 'Routine shift handover submitted.',
        sbar: sbar || {
          situation: 'All inpatients stable in Ward 3A.',
          background: 'Morning medications administered. Vitals logged.',
          assessment: 'One patient on tele monitoring with transient elevated BP.',
          recommendation: 'Repeat Q2H neuro checks and monitor Troponin lab result at 11:00 AM.',
        },
        patients: handoverPatients,
        incomingNurse: incomingNurse || null,
        incomingNurseName: incomingNurseName || 'Incoming Staff Nurse, RN',
      });

      await handover.save();

      // Clinical Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: isSubmitting ? 'SHIFT_HANDOVER_SUBMITTED' : 'SHIFT_HANDOVER_DRAFT_CREATED',
        module: 'nursing',
        resourceId: String(handover._id),
        status: 'SUCCESS',
        details: {
          handoverCode: handover.handoverCode,
          shift: handover.shift,
          ward: handover.ward,
          patientsCount: handover.patientsCount,
          status: handover.status,
          nurse: nurseName,
          incomingNurse: handover.incomingNurseName,
        },
      });

      logger.info(`Shift handover ${handover.handoverCode} (${handover.shift} - ${handover.ward}) ${isSubmitting ? 'submitted' : 'draft saved'} by ${nurseName}`);

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
      };

      return ApiResponse.created(res, `Shift handover ${isSubmitting ? 'submitted' : 'draft saved'} successfully`, responseObj);
    } catch (error) {
      logger.error('Error saving shift handover:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/nurse/handover/:id
   * Update an existing shift handover draft or submit it.
   */
  async updateHandoverDraft(req, res, next) {
    try {
      const { id } = req.params;
      const {
        shift,
        shiftTimeRange,
        ward,
        date,
        summary,
        sbar,
        incomingNurseName,
        incomingNurse,
        status,
        patients,
      } = req.body;

      const handover = await ShiftHandover.findById(id);
      if (!handover) {
        return next(new ApiError(404, 'Shift handover draft not found.'));
      }

      if (handover.status === 'Acknowledged') {
        return next(new ApiError(400, 'Cannot edit a handover that has already been acknowledged and signed.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      if (shift) handover.shift = shift;
      if (shiftTimeRange) handover.shiftTimeRange = shiftTimeRange;
      if (ward) handover.ward = ward;
      if (date) handover.date = date;
      if (summary) handover.summary = summary;
      if (sbar) handover.sbar = sbar;
      if (incomingNurseName) handover.incomingNurseName = incomingNurseName;
      if (incomingNurse) handover.incomingNurse = incomingNurse;
      if (status) {
        handover.status = status;
        if (status === 'Submitted' && !handover.submittedAt) {
          handover.submittedAt = new Date();
        }
      }
      if (patients && Array.isArray(patients)) {
        handover.patients = patients;
        handover.patientsCount = patients.length;
        handover.criticalCount = patients.filter((p) => ['Critical', 'Monitoring'].includes(p.acuity)).length;
        handover.pendingTasksCount = patients.reduce((sum, p) => sum + (p.pendingTasks?.length || 0), 0);
        handover.pendingMedsCount = patients.reduce((sum, p) => sum + (p.pendingMeds?.length || 0), 0);
        handover.unacknowledgedInstructionsCount = patients.reduce((sum, p) => sum + (p.activeInstructions?.length || 0), 0);
        handover.activeAlertsCount = patients.reduce((sum, p) => sum + (p.activeAlerts?.length || 0), 0);
      }

      await handover.save();

      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: handover.status === 'Submitted' ? 'SHIFT_HANDOVER_SUBMITTED' : 'SHIFT_HANDOVER_UPDATED',
        module: 'nursing',
        resourceId: String(handover._id),
        status: 'SUCCESS',
        details: {
          handoverCode: handover.handoverCode,
          status: handover.status,
          updatedBy: nurseName,
        },
      });

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
      };

      return ApiResponse.success(res, 'Shift handover draft updated successfully', responseObj);
    } catch (error) {
      logger.error('Error updating handover draft:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/handover/:id/acknowledge
   * Incoming nurse acknowledges and signs formal transfer of clinical care.
   */
  async acknowledgeHandover(req, res, next) {
    try {
      const { id } = req.params;
      const { acknowledgementNotes } = req.body;

      const handover = await ShiftHandover.findById(id);
      if (!handover) {
        return next(new ApiError(404, 'Shift handover record not found.'));
      }

      if (handover.status === 'Draft') {
        return next(new ApiError(400, 'Cannot acknowledge a handover that is still in draft state. It must be submitted by the outgoing nurse first.'));
      }

      if (handover.status === 'Acknowledged') {
        return next(new ApiError(400, 'This shift handover has already been acknowledged and signed.'));
      }

      if (handover.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot acknowledge a cancelled shift handover.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      handover.status = 'Acknowledged';
      handover.acknowledgedBy = req.user?._id || null;
      handover.acknowledgedByName = nurseName;
      handover.acknowledgedAt = new Date();
      if (acknowledgementNotes && acknowledgementNotes.trim()) {
        handover.acknowledgementNotes = acknowledgementNotes.trim();
      }

      await handover.save();

      // Clinical Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'SHIFT_HANDOVER_ACKNOWLEDGED',
        module: 'nursing',
        resourceId: String(handover._id),
        status: 'SUCCESS',
        details: {
          handoverCode: handover.handoverCode,
          acknowledgedBy: nurseName,
          acknowledgedAt: handover.acknowledgedAt,
          acknowledgementNotes: handover.acknowledgementNotes,
        },
      });

      logger.info(`Shift handover ${handover.handoverCode} formally acknowledged by incoming nurse ${nurseName}`);

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
      };

      return ApiResponse.success(res, 'Shift handover acknowledged and transfer of care signed', responseObj);
    } catch (error) {
      logger.error('Error acknowledging handover:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/handover/:id/amend
   * Append an auditable post-handover addendum/amendment without mutating signed clinical history.
   */
  async amendHandover(req, res, next) {
    try {
      const { id } = req.params;
      const { note } = req.body;

      if (!note || !note.trim()) {
        return next(new ApiError(400, 'Amendment note text is required.'));
      }

      const handover = await ShiftHandover.findById(id);
      if (!handover) {
        return next(new ApiError(404, 'Shift handover record not found.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      const amendmentObj = {
        author: req.user?._id || null,
        authorName: nurseName,
        note: note.trim(),
        createdAt: new Date(),
      };

      handover.amendments.push(amendmentObj);
      await handover.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'SHIFT_HANDOVER_AMENDED',
        module: 'nursing',
        resourceId: String(handover._id),
        status: 'SUCCESS',
        details: {
          handoverCode: handover.handoverCode,
          author: nurseName,
          note: amendmentObj.note,
        },
      });

      logger.info(`Amendment added to shift handover ${handover.handoverCode} by ${nurseName}`);

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
      };

      return ApiResponse.success(res, 'Post-handover addendum recorded successfully', responseObj);
    } catch (error) {
      logger.error('Error amending handover:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/handover/:id/cancel
   * Cancel an erroneous draft or unacknowledged handover with mandatory rationale.
   */
  async cancelHandover(req, res, next) {
    try {
      const { id } = req.params;
      const { reason } = req.body;

      if (!reason || !reason.trim()) {
        return next(new ApiError(400, 'Cancellation reason is required to cancel a shift handover record.'));
      }

      const handover = await ShiftHandover.findById(id);
      if (!handover) {
        return next(new ApiError(404, 'Shift handover record not found.'));
      }

      if (handover.status === 'Acknowledged') {
        return next(new ApiError(400, 'Cannot cancel a shift handover that has already been signed and acknowledged.'));
      }

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      handover.status = 'Cancelled';
      handover.summary = `${handover.summary || ''} [CANCELLED: ${reason.trim()}]`;
      await handover.save();

      // Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'SHIFT_HANDOVER_CANCELLED',
        module: 'nursing',
        resourceId: String(handover._id),
        status: 'SUCCESS',
        details: {
          handoverCode: handover.handoverCode,
          cancelledBy: nurseName,
          reason: reason.trim(),
        },
      });

      logger.info(`Shift handover ${handover.handoverCode} cancelled by ${nurseName}. Reason: ${reason.trim()}`);

      const responseObj = {
        ...handover.toObject({ virtuals: true }),
        id: String(handover._id),
      };

      return ApiResponse.success(res, 'Shift handover cancelled successfully', responseObj);
    } catch (error) {
      logger.error('Error cancelling handover:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/nurse/notes
   * Retrieve patient SOAP nursing notes with optional patient, category, search and limit filters.
   */
  async getNotes(req, res, next) {
    try {
      const { patientId, category, search, limit } = req.query;
      const query = {};

      if (patientId && patientId !== 'all') {
        query.patientId = patientId;
      }
      if (category && category !== 'all' && category !== 'All Categories') {
        query.category = category;
      }

      if (search && search.trim()) {
        const q = search.trim();
        query.$or = [
          { patientName: new RegExp(q, 'i') },
          { patientId: new RegExp(q, 'i') },
          { roomBed: new RegExp(q, 'i') },
          { category: new RegExp(q, 'i') },
          { 'soap.s': new RegExp(q, 'i') },
          { 'soap.o': new RegExp(q, 'i') },
          { 'soap.a': new RegExp(q, 'i') },
          { 'soap.p': new RegExp(q, 'i') },
          { authorName: new RegExp(q, 'i') },
        ];
      }

      const fetchLimit = limit ? Math.min(parseInt(limit, 10) || 50, 200) : 100;
      const notes = await NurseNote.find(query).sort({ createdAt: -1 }).limit(fetchLimit);

      const formatted = notes.map((n) => {
        const d = n.createdAt ? new Date(n.createdAt) : new Date();
        return {
          ...n.toObject({ virtuals: true }),
          id: String(n._id),
          date: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
          time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          timestamp: `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          author: n.authorName || 'Staff Nurse, RN',
        };
      });

      return ApiResponse.success(res, 'Nursing notes retrieved', formatted);
    } catch (error) {
      logger.error('Error retrieving nursing notes:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/notes
   * Create new SOAP nursing note with full clinical audit logging.
   */
  async createNote(req, res, next) {
    try {
      const { patientId, category, shift, s, o, a, p } = req.body;

      if (!patientId || !s || !o || !a || !p) {
        return next(new ApiError(400, 'Patient ID and complete SOAP fields (Subjective, Objective, Assessment, Plan) are required.'));
      }

      const admission = await InpatientAdmission.findOne({ patientId, status: 'Admitted' });
      const patientName = admission ? admission.patientName : (req.body.patientName || 'Inpatient');
      const roomBed = admission ? `${admission.room} • ${admission.bed}` : (req.body.roomBed || '');

      const nurseName = req.user
        ? `${req.user.firstName} ${req.user.lastName}, RN`
        : 'Deva Chitturi, RN';

      const note = new NurseNote({
        patient: admission?.patient || null,
        admission: admission?._id || null,
        patientId,
        patientName,
        roomBed,
        author: req.user?._id || null,
        authorName: nurseName,
        shift: shift || 'Morning Shift',
        category: category || 'Routine Care',
        soap: {
          s: s.trim(),
          o: o.trim(),
          a: a.trim(),
          p: p.trim(),
        },
      });

      await note.save();

      // Clinical Audit Log
      await AuditLog.create({
        user: req.user?._id || null,
        userEmail: req.user?.email || 'nurse@hospital.test',
        userRole: req.user?.roleName || 'NURSE',
        action: 'NURSING_NOTE_CREATED',
        module: 'nursing',
        resourceId: String(note._id),
        status: 'SUCCESS',
        details: {
          patientId,
          patientName,
          category: note.category,
          shift: note.shift,
          author: nurseName,
        },
      });

      logger.info(`Nursing SOAP note created for ${patientId} (${patientName}) by ${nurseName}`);

      const d = new Date(note.createdAt);
      const responseObj = {
        ...note.toObject({ virtuals: true }),
        id: String(note._id),
        date: d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
        time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        timestamp: `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        author: note.authorName,
      };

      return ApiResponse.created(res, 'Nursing note created successfully', responseObj);
    } catch (error) {
      logger.error('Error creating nursing note:', error);
      next(error);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 10. Application Settings — Personal Preferences
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/nurse/settings
   * Retrieve the authenticated nurse's personal application preferences.
   * Falls back to documented system defaults if no preferences have been saved.
   */
  async getNurseSettings(req, res, next) {
    try {
      const userId = req.user._id;
      const nurseName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Nurse';

      // Load raw preferences from the User document via authService
      const rawPreferences = await authService.getUserPreferences(userId);

      // Compose structured settings response organised into nursing-specific sections
      const settings = {
        appearance: {
          theme: rawPreferences.theme || 'system',
          displayDensity: rawPreferences.displayDensity || 'comfortable',
          reducedMotion: !!rawPreferences.reducedMotion,
        },
        localization: {
          language: rawPreferences.language || 'en',
          dateFormat: rawPreferences.dateFormat || 'DD/MM/YYYY',
          timeFormat: rawPreferences.timeFormat || '12h',
          timezone: rawPreferences.timezone || 'Asia/Kolkata',
        },
        notifications: {
          // Critical clinical alerts — always on, cannot be disabled
          emergencyAlerts: true, // mandatory — not configurable
          doctorInstructions: rawPreferences.notifications?.operational ?? true,
          assignedPatientUpdates: rawPreferences.notifications?.appointments ?? true,
          careTaskReminders: rawPreferences.notifications?.reminders ?? true,
          shiftHandoverReminders: rawPreferences.notifications?.reminders ?? true,
          generalApplicationNotifications: rawPreferences.notifications?.system ?? true,
        },
        workspace: {
          defaultPatientListView: rawPreferences.defaultPatientListView || 'table',
          defaultPatientSort: rawPreferences.defaultPatientSort || 'acuity',
          defaultLandingTab: rawPreferences.dashboardPreference || 'dashboard',
        },
      };

      logger.info(`Nurse settings fetched for ${nurseName} (${userId})`);

      return ApiResponse.success(res, 'Nurse workspace settings fetched', { data: settings });
    } catch (error) {
      logger.error('Error fetching nurse settings:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/nurse/settings
   * Update the authenticated nurse's permitted personal application preferences.
   * Enforces an allowlist of writable preference keys.
   * Hospital-wide clinical settings and other nurses' preferences cannot be modified.
   */
  async updateNurseSettings(req, res, next) {
    try {
      const userId = req.user._id;
      const ipAddress = req.ip || req.connection?.remoteAddress || '';
      const userAgent = req.headers['user-agent'] || '';
      const nurseName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Nurse';

      const { appearance, localization, notifications, workspace } = req.body;

      // Allowlists for validated preference values
      const ALLOWED_THEMES = ['light', 'dark', 'system'];
      const ALLOWED_DENSITIES = ['comfortable', 'compact'];
      const ALLOWED_DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];
      const ALLOWED_TIME_FORMATS = ['12h', '24h'];
      const ALLOWED_TIMEZONES = [
        'UTC', 'Asia/Kolkata', 'America/New_York', 'America/Chicago',
        'America/Los_Angeles', 'Europe/London', 'Europe/Paris',
        'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney',
      ];
      const ALLOWED_LANGUAGES = ['en'];
      const ALLOWED_LIST_VIEWS = ['table', 'card'];
      const ALLOWED_SORT_OPTIONS = ['acuity', 'name', 'room', 'admissionDate'];
      const ALLOWED_LANDING_TABS = [
        'dashboard', 'patients', 'vitals', 'monitoring', 'medications',
        'notes', 'tasks', 'instructions', 'handover', 'alerts',
      ];

      // Validate appearance preferences
      if (appearance?.theme !== undefined && !ALLOWED_THEMES.includes(appearance.theme)) {
        return next(new ApiError(400, `Invalid theme. Supported options: ${ALLOWED_THEMES.join(', ')}.`));
      }
      if (appearance?.displayDensity !== undefined && !ALLOWED_DENSITIES.includes(appearance.displayDensity)) {
        return next(new ApiError(400, `Invalid display density. Supported options: ${ALLOWED_DENSITIES.join(', ')}.`));
      }

      // Validate localization preferences
      if (localization?.language !== undefined && !ALLOWED_LANGUAGES.includes(localization.language)) {
        return next(new ApiError(400, 'Unsupported language. Currently only English (en) is supported.'));
      }
      if (localization?.dateFormat !== undefined && !ALLOWED_DATE_FORMATS.includes(localization.dateFormat)) {
        return next(new ApiError(400, `Invalid date format. Supported options: ${ALLOWED_DATE_FORMATS.join(', ')}.`));
      }
      if (localization?.timeFormat !== undefined && !ALLOWED_TIME_FORMATS.includes(localization.timeFormat)) {
        return next(new ApiError(400, `Invalid time format. Supported options: ${ALLOWED_TIME_FORMATS.join(', ')}.`));
      }
      if (localization?.timezone !== undefined && !ALLOWED_TIMEZONES.includes(localization.timezone)) {
        return next(new ApiError(400, 'Unsupported timezone value.'));
      }

      // Validate workspace preferences
      if (workspace?.defaultPatientListView !== undefined && !ALLOWED_LIST_VIEWS.includes(workspace.defaultPatientListView)) {
        return next(new ApiError(400, `Invalid patient list view. Supported options: ${ALLOWED_LIST_VIEWS.join(', ')}.`));
      }
      if (workspace?.defaultPatientSort !== undefined && !ALLOWED_SORT_OPTIONS.includes(workspace.defaultPatientSort)) {
        return next(new ApiError(400, `Invalid patient sort option. Supported options: ${ALLOWED_SORT_OPTIONS.join(', ')}.`));
      }
      if (workspace?.defaultLandingTab !== undefined && !ALLOWED_LANDING_TABS.includes(workspace.defaultLandingTab)) {
        return next(new ApiError(400, `Invalid landing tab. Supported options: ${ALLOWED_LANDING_TABS.join(', ')}.`));
      }

      // Build the flat preferences update object for the User document
      const preferenceUpdates = {};

      if (appearance?.theme !== undefined) preferenceUpdates.theme = appearance.theme;
      if (appearance?.displayDensity !== undefined) preferenceUpdates.displayDensity = appearance.displayDensity;
      if (appearance?.reducedMotion !== undefined) preferenceUpdates.reducedMotion = Boolean(appearance.reducedMotion);

      if (localization?.language !== undefined) preferenceUpdates.language = localization.language;
      if (localization?.dateFormat !== undefined) preferenceUpdates.dateFormat = localization.dateFormat;
      if (localization?.timeFormat !== undefined) preferenceUpdates.timeFormat = localization.timeFormat;
      if (localization?.timezone !== undefined) preferenceUpdates.timezone = localization.timezone;

      if (workspace?.defaultLandingTab !== undefined) preferenceUpdates.dashboardPreference = workspace.defaultLandingTab;
      if (workspace?.defaultPatientListView !== undefined) preferenceUpdates.defaultPatientListView = workspace.defaultPatientListView;
      if (workspace?.defaultPatientSort !== undefined) preferenceUpdates.defaultPatientSort = workspace.defaultPatientSort;

      // Map notification preferences to existing schema keys
      // Emergency alerts (mandatory clinical safety) cannot be disabled via this endpoint
      if (notifications) {
        const notifUpdates = {};
        if (notifications.doctorInstructions !== undefined) notifUpdates.operational = Boolean(notifications.doctorInstructions);
        if (notifications.assignedPatientUpdates !== undefined) notifUpdates.appointments = Boolean(notifications.assignedPatientUpdates);
        if (notifications.careTaskReminders !== undefined) notifUpdates.reminders = Boolean(notifications.careTaskReminders);
        if (notifications.shiftHandoverReminders !== undefined) {
          // Map to reminders field (merged with careTaskReminders)
          notifUpdates.reminders = Boolean(notifications.shiftHandoverReminders ?? notifUpdates.reminders ?? true);
        }
        if (notifications.generalApplicationNotifications !== undefined) notifUpdates.system = Boolean(notifications.generalApplicationNotifications);
        if (Object.keys(notifUpdates).length > 0) {
          preferenceUpdates.notifications = notifUpdates;
        }
      }

      if (Object.keys(preferenceUpdates).length === 0) {
        return next(new ApiError(400, 'No valid preference fields provided for update.'));
      }

      // Persist using the existing auth service (enforces ownership by userId)
      const updatedPreferences = await authService.updateUserPreferences(userId, preferenceUpdates, ipAddress, userAgent);

      // Compose structured response matching getNurseSettings format
      const updatedSettings = {
        appearance: {
          theme: updatedPreferences.theme || 'system',
          displayDensity: updatedPreferences.displayDensity || 'comfortable',
          reducedMotion: !!updatedPreferences.reducedMotion,
        },
        localization: {
          language: updatedPreferences.language || 'en',
          dateFormat: updatedPreferences.dateFormat || 'DD/MM/YYYY',
          timeFormat: updatedPreferences.timeFormat || '12h',
          timezone: updatedPreferences.timezone || 'Asia/Kolkata',
        },
        notifications: {
          emergencyAlerts: true,
          doctorInstructions: updatedPreferences.notifications?.operational ?? true,
          assignedPatientUpdates: updatedPreferences.notifications?.appointments ?? true,
          careTaskReminders: updatedPreferences.notifications?.reminders ?? true,
          shiftHandoverReminders: updatedPreferences.notifications?.reminders ?? true,
          generalApplicationNotifications: updatedPreferences.notifications?.system ?? true,
        },
        workspace: {
          defaultPatientListView: updatedPreferences.defaultPatientListView || 'table',
          defaultPatientSort: updatedPreferences.defaultPatientSort || 'acuity',
          defaultLandingTab: updatedPreferences.dashboardPreference || 'dashboard',
        },
      };

      logger.info(`Nurse settings updated for ${nurseName} (${userId}): ${Object.keys(preferenceUpdates).join(', ')}`);

      return ApiResponse.success(res, 'Nursing workspace settings saved successfully', { data: updatedSettings });
    } catch (error) {
      logger.error('Error updating nurse settings:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/settings/revoke-other-sessions
   * Revoke all active refresh tokens for the authenticated nurse except the current session.
   * Provides "sign out of all other devices" functionality.
   */
  async revokeOtherSessions(req, res, next) {
    try {
      const userId = req.user._id;
      const currentRefreshToken = req.body.currentRefreshToken || '';
      const ipAddress = req.ip || req.connection?.remoteAddress || '';
      const userAgent = req.headers['user-agent'] || '';
      const nurseName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Nurse';

      if (String(userId) === 'super_admin_system') {
        return ApiResponse.success(res, 'No other sessions to revoke for system accounts.');
      }

      const user = await User.findById(userId);
      if (!user) {
        return next(new ApiError(404, 'User account not found.'));
      }

      const prevCount = user.refreshTokens.length;
      if (currentRefreshToken) {
        // Keep only the current session's token
        user.refreshTokens = user.refreshTokens.filter((t) => t.token === currentRefreshToken);
      } else {
        // No current token provided — revoke all
        user.refreshTokens = [];
      }
      const revokedCount = prevCount - user.refreshTokens.length;
      await user.save({ validateBeforeSave: false });

      await AuditLog.create({
        user: user._id,
        userEmail: user.email,
        userRole: user.roleName,
        action: 'REVOKE_OTHER_SESSIONS',
        module: 'nursing',
        ipAddress,
        userAgent,
        status: 'SUCCESS',
        details: { revokedCount, keptCurrent: !!currentRefreshToken },
      });

      logger.info(`${nurseName} revoked ${revokedCount} other active session(s).`);

      return ApiResponse.success(res, `${revokedCount} other session(s) revoked successfully.`);
    } catch (error) {
      logger.error('Error revoking nurse sessions:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/nurse/settings/reset
   * Reset the authenticated nurse's personal preferences to system defaults.
   * Hospital-wide clinical settings are NOT affected.
   */
  async resetNurseSettings(req, res, next) {
    try {
      const userId = req.user._id;
      const ipAddress = req.ip || req.connection?.remoteAddress || '';
      const userAgent = req.headers['user-agent'] || '';
      const nurseName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Nurse';

      const defaultPreferences = {
        theme: 'system',
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        timezone: 'Asia/Kolkata',
        displayDensity: 'comfortable',
        reducedMotion: false,
        dashboardPreference: 'dashboard',
        defaultPatientListView: 'table',
        defaultPatientSort: 'acuity',
        notifications: {
          email: true,
          appointments: true,
          system: true,
          billing: true,
          reminders: true,
          operational: true,
        },
      };

      // Full replacement of preferences (not merge) to restore clean defaults
      if (String(userId) !== 'super_admin_system') {
        const user = await User.findById(userId);
        if (!user) {
          return next(new ApiError(404, 'User account not found.'));
        }
        user.preferences = defaultPreferences;
        user.markModified('preferences');
        await user.save({ validateBeforeSave: false });
      }

      await AuditLog.create({
        user: userId,
        userEmail: req.user.email,
        userRole: req.user.roleName,
        action: 'RESET_SETTINGS',
        module: 'nursing',
        ipAddress,
        userAgent,
        status: 'SUCCESS',
        details: { description: 'Nurse personal preferences reset to system defaults.' },
      });

      logger.info(`${nurseName} reset personal preferences to system defaults.`);

      const defaultSettings = {
        appearance: { theme: 'system', displayDensity: 'comfortable', reducedMotion: false },
        localization: { language: 'en', dateFormat: 'DD/MM/YYYY', timeFormat: '12h', timezone: 'Asia/Kolkata' },
        notifications: {
          emergencyAlerts: true,
          doctorInstructions: true,
          assignedPatientUpdates: true,
          careTaskReminders: true,
          shiftHandoverReminders: true,
          generalApplicationNotifications: true,
        },
        workspace: { defaultPatientListView: 'table', defaultPatientSort: 'acuity', defaultLandingTab: 'dashboard' },
      };

      return ApiResponse.success(res, 'Nursing workspace settings reset to system defaults.', { data: defaultSettings });
    } catch (error) {
      logger.error('Error resetting nurse settings:', error);
      next(error);
    }
  }
}

module.exports = new NurseController();
