/**
 * Radiology & Imaging Controller
 * 
 * Central controller for all radiology operations:
 * - Real-time operational KPIs & dashboard analytics
 * - Imaging request workflow management
 * - Scheduling with conflict detection
 * - Patient preparation checklists
 * - Imaging queue management
 * - Study processing (start/complete)
 * - Report entry with draft/submission workflow
 * - Report verification with correction workflow
 * - Critical/abnormal findings with notification integration
 * - Patient imaging directory & history
 * - Equipment availability management
 * - Role-scoped notifications & audit trails
 */

const mongoose = require('mongoose');
const RadiologyReport = require('../models/RadiologyReport');
const RadiologyAppointment = require('../models/RadiologyAppointment');
const RadiologyEquipment = require('../models/RadiologyEquipment');
const RadiologySetting = require('../models/RadiologySetting');
const Department = require('../models/Department');
const Leave = require('../models/Leave');
const User = require('../models/User');
const Bill = require('../models/Bill');
const HospitalSetting = require('../models/HospitalSetting');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { toAvatarDataUri } = require('../utils/imageUploadHelper');

// ── Helpers ──────────────────────────────────────────────────────

const recordAudit = async (req, action, resourceId, details = {}, status = 'SUCCESS') => {
  try {
    await AuditLog.create({
      user: req.user?._id || null,
      userEmail: req.user?.email || 'system',
      userRole: req.user?.roleName || req.user?.role?.name || 'RADIOLOGY_STAFF',
      action,
      module: 'radiology',
      resourceId: resourceId?.toString() || null,
      details,
      ipAddress: req.ip || '',
      userAgent: (req.get ? req.get('user-agent') : req.headers?.['user-agent']) || '',
      status,
    });
  } catch (err) {
    logger.warn('Failed to record radiology audit log:', err.message);
  }
};

// Valid status transitions
const VALID_TRANSITIONS = {
  'Draft': ['Pending', 'Submitted', 'Cancelled'],
  'Submitted': ['Pending', 'Accepted', 'Scheduled', 'Rejected', 'Cancelled'],
  'Pending': ['Accepted', 'Scheduled', 'Ready for Imaging', 'In Progress', 'Rejected', 'Cancelled'],
  'Accepted': ['Scheduled', 'Patient Ready', 'Ready for Imaging', 'In Queue', 'Checked In', 'In Progress', 'Cancelled', 'Rejected'],
  'Scheduled': ['Patient Ready', 'Ready for Imaging', 'In Queue', 'Checked In', 'In Progress', 'On Hold', 'Cancelled', 'Scheduled'],
  'Patient Ready': ['Ready for Imaging', 'In Queue', 'Checked In', 'In Progress', 'On Hold', 'Cancelled', 'Scheduled'],
  'Ready for Imaging': ['Patient Ready', 'In Queue', 'Checked In', 'In Progress', 'On Hold', 'Cancelled', 'Scheduled'],
  'In Queue': ['Checked In', 'In Progress', 'On Hold', 'Cancelled', 'Patient Ready', 'Ready for Imaging'],
  'Checked In': ['In Queue', 'In Progress', 'On Hold', 'Cancelled', 'Patient Ready', 'Ready for Imaging'],
  'In Progress': ['Images Acquired', 'Quality Check Pending', 'Completed', 'In Queue', 'Checked In', 'On Hold', 'Cancelled'],
  'Images Acquired': ['Quality Check Pending', 'Completed', 'In Progress', 'On Hold', 'Cancelled'],
  'Quality Check Pending': ['Completed', 'Images Acquired', 'In Progress', 'On Hold', 'Cancelled'],
  'Completed': ['Report Draft', 'Draft', 'Pending Verification', 'Report Pending Verification', 'Completed'],
  'On Hold': ['Scheduled', 'Patient Ready', 'Ready for Imaging', 'In Queue', 'Checked In', 'In Progress', 'Images Acquired', 'Quality Check Pending', 'Cancelled'],
  'Report Draft': ['Report Pending Verification', 'Pending Verification', 'Completed', 'Report Draft', 'Draft'],
  'Draft': ['Report Pending Verification', 'Pending Verification', 'Completed', 'Draft', 'Report Draft'],
  'Report Pending Verification': ['Under Review', 'Verified', 'Ready for Release', 'Returned for Correction', 'Returned', 'Report Draft', 'Draft', 'Report Pending Verification'],
  'Pending Verification': ['Under Review', 'Verified', 'Ready for Release', 'Returned for Correction', 'Returned', 'Report Draft', 'Draft', 'Pending Verification'],
  'Under Review': ['Verified', 'Ready for Release', 'Returned for Correction', 'Returned', 'Report Draft', 'Draft', 'Report Pending Verification'],
  'Returned for Correction': ['Report Draft', 'Draft', 'Pending Verification', 'Report Pending Verification'],
  'Returned': ['Report Draft', 'Draft', 'Pending Verification', 'Report Pending Verification'],
  'Ready for Release': ['Released', 'Verified', 'Ready for Release'],
  'Verified': ['Ready for Release', 'Released', 'Amended', 'Report Draft', 'Report Pending Verification', 'Verified'],
  'Released': ['Amended', 'Report Pending Verification', 'Pending Verification', 'Released'],
  'Amended': ['Report Pending Verification', 'Pending Verification', 'Verified', 'Released'],
  'Cancelled': [],
  'Rejected': [],
};

const isValidTransition = (currentStatus, newStatus) => {
  const allowed = VALID_TRANSITIONS[currentStatus];
  if (!allowed) return false;
  return allowed.includes(newStatus);
};

// Helper to safely compose queries with multi-tenant $or scoping
const buildQuery = (base, specific = {}) => {
  const query = { ...base, ...specific };
  if (base && base.$or && specific && specific.$or) {
    query.$and = [{ $or: base.$or }, { $or: specific.$or }];
    delete query.$or;
  }
  return query;
};

// ─────────────────────────────────────────────────────────────────
// 1. GET /api/v1/radiology/dashboard
// ─────────────────────────────────────────────────────────────────
exports.getDashboardMetrics = async (req, res, next) => {
  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const {
      startDate,
      endDate,
      datePreset = 'all',
      modality,
    } = req.query;

    // Multi-tenant hospital and branch scoping
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode || 'MAIN-01';

    let hospitalInfo = {
      hospitalName: 'Hospital Medical Center',
      branchCode: branchCode || 'MAIN-01',
      branchName: 'Main Medical Campus',
    };

    if (hospitalId) {
      try {
        const hosp = await HospitalSetting.findById(hospitalId).select('hospitalName branches').lean();
        if (hosp) {
          hospitalInfo.hospitalName = hosp.hospitalName || hospitalInfo.hospitalName;
          const bMatch = (hosp.branches || []).find((b) => b.code === branchCode || b.isMain);
          if (bMatch) {
            hospitalInfo.branchName = bMatch.name || hospitalInfo.branchName;
            hospitalInfo.branchCode = bMatch.code || hospitalInfo.branchCode;
          }
        }
      } catch (err) {
        logger.warn('Could not fetch hospital setting for dashboard context:', err.message);
      }
    }

    // Base scoping condition for multi-tenant isolation
    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (modality && modality !== 'all') {
      baseFilter.modality = modality;
    }

    // Date range filter
    let dateRangeQuery = {};
    if (datePreset === 'today') {
      dateRangeQuery = { createdAt: { $gte: todayStart, $lte: todayEnd } };
    } else if (datePreset === 'yesterday') {
      const yStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
      const yEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
      dateRangeQuery = { createdAt: { $gte: yStart, $lte: yEnd } };
    } else if (datePreset === 'week') {
      const wStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      dateRangeQuery = { createdAt: { $gte: wStart, $lte: now } };
    } else if (datePreset === 'month') {
      const mStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      dateRangeQuery = { createdAt: { $gte: mStart, $lte: now } };
    } else if (startDate || endDate) {
      dateRangeQuery.createdAt = {};
      if (startDate) dateRangeQuery.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const customEnd = new Date(endDate);
        customEnd.setHours(23, 59, 59, 999);
        dateRangeQuery.createdAt.$lte = customEnd;
      }
    }

    // Delayed studies query definition:
    // 1. Scheduled in the past but never started
    // 2. Acquisition in progress for > 2 hours
    // 3. Completed > 24 hours ago but not yet verified
    const delayedQuery = buildQuery(baseFilter, {
      $or: [
        { status: 'Scheduled', scheduledDate: { $lt: todayStart } },
        { status: 'In Progress', studyStartedAt: { $lt: twoHoursAgo } },
        { status: 'Completed', studyCompletedAt: { $lt: twentyFourHoursAgo } },
      ],
    });

    // Parallel Database Aggregations for 12 Summary Cards & Workflow Lists
    const [
      totalRequests,
      pendingRequests,
      scheduledAppointments,
      todaysScheduled,
      awaitingAssignment,
      studiesInProgress,
      completedStudies,
      reportsPendingVerification,
      verifiedReports,
      criticalFindingsCount,
      criticalOrPriority,
      delayedStudiesCount,
      completedToday,
      equipmentOperational,
      todaysScheduleList,
      queueList,
      pendingReportsList,
      criticalAlerts,
      priorityStudiesList,
      delayedStudiesList,
      recentRequestsList,
      recentAudits,
      recentNotifications,
      availableEquipmentList,
    ] = await Promise.all([
      // 1. Total Requests in range
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery }),
      // 2. Pending Requests
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Pending', 'Accepted'] } }),
      // 3. Scheduled Appointments
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Scheduled' }),
      // Today's Scheduled
      RadiologyReport.countDocuments({
        ...baseFilter,
        scheduledDate: { $gte: todayStart, $lte: todayEnd },
        status: { $nin: ['Cancelled', 'Rejected'] },
      }),
      // 4. Studies Awaiting Assignment
      RadiologyReport.countDocuments(
        buildQuery(baseFilter, {
          status: { $in: ['Pending', 'Accepted', 'Scheduled', 'Patient Ready', 'In Queue'] },
          $or: [{ assignedStaff: null }, { assignedStaff: { $exists: false } }],
        })
      ),
      // 5. Studies In Progress
      RadiologyReport.countDocuments({ ...baseFilter, status: 'In Progress' }),
      // 6. Completed Studies (Acquisition finished, awaiting report)
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: { $in: ['Completed', 'Report Draft'] } }),
      // 7. Reports Awaiting Verification
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Report Pending Verification' }),
      // 8. Verified Reports
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: 'Verified' }),
      // Critical Findings unacknowledged
      RadiologyReport.countDocuments({ ...baseFilter, isCritical: true, criticalAcknowledged: { $ne: true } }),
      // 10. Critical or Priority Studies
      RadiologyReport.countDocuments(
        buildQuery({ ...baseFilter, ...dateRangeQuery }, {
          $or: [{ isCritical: true }, { priority: { $in: ['STAT', 'Urgent'] } }],
        })
      ),
      // 11. Delayed Studies
      RadiologyReport.countDocuments(delayedQuery),
      // Completed today
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Verified', 'Completed'] },
        updatedAt: { $gte: todayStart },
      }),
      // Equipment Operational
      RadiologyEquipment.countDocuments({
        ...(hospitalId ? { hospital: hospitalId } : {}),
        status: { $in: ['Available', 'operational'] },
      }),
      // Today's schedule list (up to 20)
      RadiologyReport.find({
        ...baseFilter,
        scheduledDate: { $gte: todayStart, $lte: todayEnd },
        status: { $nin: ['Cancelled', 'Rejected'] },
      })
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department')
        .populate('assignedStaff', 'firstName lastName roleName')
        .populate('equipment', 'name room')
        .sort({ scheduledTime: 1 })
        .limit(20)
        .lean(),
      // Active queue (up to 20)
      RadiologyReport.find({ ...baseFilter, status: { $in: ['Patient Ready', 'In Queue', 'In Progress'] } })
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department')
        .populate('equipment', 'name room')
        .sort({ priority: -1, queueEnteredAt: 1 })
        .limit(20)
        .lean(),
      // Pending verification reports list (up to 20)
      RadiologyReport.find({ ...baseFilter, status: 'Report Pending Verification' })
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department')
        .populate('reportSubmittedBy', 'firstName lastName roleName')
        .sort({ reportSubmittedAt: -1, updatedAt: -1 })
        .limit(20)
        .lean(),
      // Critical alerts list
      RadiologyReport.find({ ...baseFilter, isCritical: true, criticalAcknowledged: { $ne: true } })
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department phone')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      // Priority studies list
      RadiologyReport.find(
        buildQuery({ ...baseFilter, ...dateRangeQuery }, {
          $or: [{ priority: { $in: ['STAT', 'Urgent'] } }, { isCritical: true }],
        })
      )
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      // Delayed studies list
      RadiologyReport.find(delayedQuery)
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department')
        .populate('assignedStaff', 'firstName lastName')
        .populate('equipment', 'name room')
        .sort({ scheduledDate: 1, createdAt: 1 })
        .limit(15)
        .lean(),
      // Recent requests list
      RadiologyReport.find({ ...baseFilter, ...dateRangeQuery })
        .populate('patient', 'firstName lastName patientId phone')
        .populate('doctor', 'firstName lastName department')
        .populate('assignedStaff', 'firstName lastName')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      // Recent activity
      AuditLog.find({ module: 'radiology' })
        .populate('user', 'firstName lastName email roleName')
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      // Recent notifications
      Notification.find({
        $or: [{ type: 'radiology' }, { module: 'radiology' }],
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      // Equipment List
      RadiologyEquipment.find(
        hospitalId ? { hospital: hospitalId } : {}
      ).lean(),
    ]);

    // ── Billing Integration (from Bill model) ───────────────────
    const billFilter = { 'items.category': 'Radiology' };
    if (hospitalId) {
      billFilter.hospital = hospitalId;
    }
    if (dateRangeQuery.createdAt) {
      billFilter.billDate = dateRangeQuery.createdAt;
    }

    const bills = await Bill.find(billFilter)
      .populate('patient', 'firstName lastName patientId phone')
      .sort({ billDate: -1 })
      .lean();

    let totalBilled = 0;
    let totalPaid = 0;
    let pendingImagingPayments = 0;
    let pendingInvoicesCount = 0;
    let paidInvoicesCount = 0;

    bills.forEach((b) => {
      const radItems = (b.items || []).filter((i) => i.category === 'Radiology');
      const radItemsTotal = radItems.reduce((acc, i) => acc + (Number(i.total) || 0), 0);
      const net = Number(b.netAmount) || radItemsTotal;
      const paid = Number(b.paidAmount) || 0;
      totalBilled += net;
      totalPaid += paid;
      const bal = net - paid;
      if (bal > 0) {
        pendingImagingPayments += bal;
        pendingInvoicesCount++;
      } else {
        paidInvoicesCount++;
      }
    });

    const recentInvoices = bills.slice(0, 10).map((b) => ({
      _id: b._id,
      invoiceNumber: b.invoiceNumber,
      patientName: b.patient ? `${b.patient.firstName || ''} ${b.patient.lastName || ''}`.trim() : (b.patientName || 'Patient'),
      patientId: b.patient?.patientId || b.patientId || 'N/A',
      totalAmount: b.netAmount || b.totalAmount || 0,
      paidAmount: b.paidAmount || 0,
      pendingAmount: Math.max(0, (b.netAmount || b.totalAmount || 0) - (b.paidAmount || 0)),
      paymentStatus: b.paymentStatus || 'Pending',
      billDate: b.billDate || b.createdAt,
    }));

    // ── Decorate Delayed Studies with Explicit Clinical Reason ───
    delayedStudiesList.forEach((d) => {
      if (d.status === 'Scheduled' && d.scheduledDate && new Date(d.scheduledDate) < todayStart) {
        d.delayReason = 'Missed Scheduled Appointment Slot';
        d.delaySeverity = 'high';
      } else if (d.status === 'In Progress' && d.studyStartedAt && new Date(d.studyStartedAt) < twoHoursAgo) {
        d.delayReason = 'Scan Acquisition Exceeding 2 Hours';
        d.delaySeverity = 'high';
      } else if (d.status === 'Completed' && d.studyCompletedAt && new Date(d.studyCompletedAt) < twentyFourHoursAgo) {
        d.delayReason = 'Reporting Turnaround Time Exceeding 24 Hours';
        d.delaySeverity = 'medium';
      } else {
        d.delayReason = 'Protocol / Scheduling Delay';
        d.delaySeverity = 'low';
      }
    });

    // ── Appointment Conflict / Double Booking Detection ─────────
    const slotMap = new Map();
    todaysScheduleList.forEach((apt) => {
      if (apt.scheduledDate && apt.scheduledTime) {
        const dayStr = new Date(apt.scheduledDate).toISOString().slice(0, 10);
        const resourceId = apt.room || apt.equipment?._id?.toString() || apt.equipment?.room || 'MAIN';
        const key = `${dayStr}_${apt.scheduledTime}_${resourceId}`;
        if (slotMap.has(key)) {
          apt.hasConflict = true;
          slotMap.get(key).hasConflict = true;
        } else {
          slotMap.set(key, apt);
          apt.hasConflict = false;
        }
      }
    });

    // ── Imaging Modality Overview Breakdown ──────────────────────
    const standardModalities = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan'];
    const modalityOverview = await Promise.all(
      standardModalities.map(async (mod) => {
        const modFilter = { ...baseFilter, modality: mod };
        const [modTotal, modPending, modScheduled, modInProgress, modCompleted, modVerified, activeEquip] = await Promise.all([
          RadiologyReport.countDocuments({ ...modFilter, ...dateRangeQuery }),
          RadiologyReport.countDocuments({ ...modFilter, status: { $in: ['Pending', 'Accepted'] } }),
          RadiologyReport.countDocuments({ ...modFilter, status: 'Scheduled' }),
          RadiologyReport.countDocuments({ ...modFilter, status: { $in: ['Patient Ready', 'In Queue', 'In Progress'] } }),
          RadiologyReport.countDocuments({ ...modFilter, status: { $in: ['Completed', 'Report Draft', 'Report Pending Verification'] } }),
          RadiologyReport.countDocuments({ ...modFilter, status: 'Verified' }),
          RadiologyEquipment.countDocuments({
            ...(hospitalId ? { hospital: hospitalId } : {}),
            modality: mod,
            status: { $in: ['Available', 'operational'] },
          }),
        ]);
        return {
          modality: mod,
          total: modTotal,
          pending: modPending,
          scheduled: modScheduled,
          inProgress: modInProgress,
          completed: modCompleted,
          verified: modVerified,
          activeEquipment: activeEquip,
        };
      })
    );

    // ── Study Lifecycle Stage Distribution (10 Stages) ───────────
    const [
      stagePending,
      stageScheduled,
      stagePatientReady,
      stageInQueue,
      stageInProgress,
      stageCompleted,
      stageReportDraft,
      stagePendingVerify,
      stageVerified,
      stageCancelled,
    ] = await Promise.all([
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: { $in: ['Pending', 'Accepted'] } }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Scheduled' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Patient Ready' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'In Queue' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'In Progress' }),
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: 'Completed' }),
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: 'Report Draft' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Report Pending Verification' }),
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: 'Verified' }),
      RadiologyReport.countDocuments({ ...baseFilter, ...dateRangeQuery, status: { $in: ['Cancelled', 'Rejected'] } }),
    ]);

    const activePipelineTotal = Math.max(
      1,
      stagePending + stageScheduled + stagePatientReady + stageInQueue + stageInProgress + stageCompleted + stageReportDraft + stagePendingVerify + stageVerified
    );

    const studyTracking = {
      stages: [
        { id: 'awaitingScheduling', name: 'Awaiting Scheduling', count: stagePending, pct: Math.round((stagePending / activePipelineTotal) * 100), targetTab: 'requests' },
        { id: 'scheduled', name: 'Scheduled', count: stageScheduled, pct: Math.round((stageScheduled / activePipelineTotal) * 100), targetTab: 'scheduling' },
        { id: 'patientArrival', name: 'Patient Arrival & Prep', count: stagePatientReady, pct: Math.round((stagePatientReady / activePipelineTotal) * 100), targetTab: 'study-tracking' },
        { id: 'inQueue', name: 'In Modality Queue', count: stageInQueue, pct: Math.round((stageInQueue / activePipelineTotal) * 100), targetTab: 'study-tracking' },
        { id: 'inProgress', name: 'Active Acquisition', count: stageInProgress, pct: Math.round((stageInProgress / activePipelineTotal) * 100), targetTab: 'study-tracking' },
        { id: 'acquisitionCompleted', name: 'Acquisition Completed', count: stageCompleted, pct: Math.round((stageCompleted / activePipelineTotal) * 100), targetTab: 'reports-verification' },
        { id: 'reportDraft', name: 'Report Draft', count: stageReportDraft, pct: Math.round((stageReportDraft / activePipelineTotal) * 100), targetTab: 'reports-verification' },
        { id: 'awaitingVerification', name: 'Awaiting Verification', count: stagePendingVerify, pct: Math.round((stagePendingVerify / activePipelineTotal) * 100), targetTab: 'reports-verification' },
        { id: 'verified', name: 'Verified & Released', count: stageVerified, pct: Math.round((stageVerified / activePipelineTotal) * 100), targetTab: 'records' },
        { id: 'cancelled', name: 'Cancelled / Rejected', count: stageCancelled, pct: 0, targetTab: 'requests' },
      ],
      totalActive: activePipelineTotal,
    };

    // ── Radiologist & Technician Workload Aggregation ────────────
    const staffQuery = {
      $and: [
        {
          $or: [
            { roleName: { $regex: /radiolog/i } },
            { department: { $regex: /radiolog|imaging/i } },
          ],
        },
      ],
      isActive: true,
    };
    if (hospitalId) {
      staffQuery.$and.push({
        hospital: hospitalId,
      });
    }

    const radStaffUsers = await User.find(staffQuery)
      .select('firstName lastName roleName department specialization email phone')
      .limit(15)
      .lean();

    const staffWorkload = await Promise.all(
      radStaffUsers.map(async (st) => {
        const [assigned, pending, inProg, comp] = await Promise.all([
          RadiologyReport.countDocuments(buildQuery(baseFilter, { assignedStaff: st._id })),
          RadiologyReport.countDocuments(
            buildQuery(baseFilter, {
              assignedStaff: st._id,
              status: { $in: ['Accepted', 'Scheduled', 'Patient Ready', 'In Queue'] },
            })
          ),
          RadiologyReport.countDocuments(buildQuery(baseFilter, { assignedStaff: st._id, status: 'In Progress' })),
          RadiologyReport.countDocuments(
            buildQuery(baseFilter, {
              $or: [{ assignedStaff: st._id }, { performedBy: st._id }, { reportSubmittedBy: st._id }, { verifiedBy: st._id }],
              status: { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified'] },
            })
          ),
        ]);

        return {
          staffId: st._id,
          name: `${st.firstName || ''} ${st.lastName || ''}`.trim() || 'Staff Specialist',
          role: st.roleName || 'Radiology Staff',
          department: st.department || 'Radiology',
          specialization: st.specialization || 'Diagnostic Imaging',
          assignedStudies: assigned,
          pendingStudies: pending,
          inProgressStudies: inProg,
          completedStudies: comp,
        };
      })
    );

    // ── Department Referrals Aggregation (Department Workload) ───
    const departmentReferrals = await RadiologyReport.aggregate([
      { $match: { ...baseFilter, ...dateRangeQuery } },
      { $group: { _id: '$department', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 },
    ]);

    // ── Requests Over Time (Daily Trend over past 7 days) ────────
    const trendDays = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      const dEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      trendDays.push({
        label: d.toLocaleDateString([], { weekday: 'short', month: 'numeric', day: 'numeric' }),
        start: dStart,
        end: dEnd,
      });
    }

    const requestsTrend = await Promise.all(
      trendDays.map(async (td) => {
        const c = await RadiologyReport.countDocuments({
          ...baseFilter,
          createdAt: { $gte: td.start, $lte: td.end },
        });
        return {
          date: td.label,
          requests: c,
        };
      })
    );

    // ── Summary Cards (Requirement 3: 12 Exact Operational Cards) ──
    const summaryCards = [
      {
        id: 'totalRequests',
        title: 'Total Imaging Requests',
        value: totalRequests,
        subtext: 'Referral orders in selected period',
        icon: 'ClipboardList',
        color: '#0891b2',
        targetTab: 'requests',
      },
      {
        id: 'pendingRequests',
        title: 'Pending Requests',
        value: pendingRequests,
        subtext: 'Awaiting scheduling & acceptance',
        icon: 'Clock',
        color: '#6366f1',
        targetTab: 'requests',
      },
      {
        id: 'scheduledAppointments',
        title: 'Scheduled Imaging Appointments',
        value: scheduledAppointments,
        subtext: `${todaysScheduled} scheduled for today`,
        icon: 'Calendar',
        color: '#0284c7',
        targetTab: 'scheduling',
      },
      {
        id: 'awaitingAssignment',
        title: 'Studies Awaiting Assignment',
        value: awaitingAssignment,
        subtext: 'Unassigned technologist/radiologist',
        icon: 'UserCheck',
        color: '#f59e0b',
        targetTab: 'study-tracking',
      },
      {
        id: 'studiesInProgress',
        title: 'Studies In Progress',
        value: studiesInProgress,
        subtext: 'Active scanning / acquisition',
        icon: 'Activity',
        color: '#a855f7',
        targetTab: 'study-tracking',
      },
      {
        id: 'completedStudies',
        title: 'Completed Studies',
        value: completedStudies,
        subtext: 'Acquired, awaiting report entry',
        icon: 'CheckCircle2',
        color: '#10b981',
        targetTab: 'reports-verification',
      },
      {
        id: 'reportsPendingVerification',
        title: 'Reports Awaiting Verification',
        value: reportsPendingVerification,
        subtext: 'Drafted, awaiting senior sign-off',
        icon: 'FileText',
        color: '#ec4899',
        targetTab: 'reports-verification',
      },
      {
        id: 'verifiedReports',
        title: 'Verified Reports',
        value: verifiedReports,
        subtext: 'Signed diagnostic interpretations',
        icon: 'FileCheck',
        color: '#059669',
        targetTab: 'records',
      },
      {
        id: 'releasedReports',
        title: 'Reports Awaiting Publication / Released',
        value: verifiedReports,
        subtext: 'Released to doctors and patients',
        icon: 'Share2',
        color: '#0891b2',
        targetTab: 'records',
      },
      {
        id: 'criticalOrPriority',
        title: 'Critical or Priority Studies',
        value: criticalOrPriority,
        subtext: `${criticalFindingsCount} unacknowledged critical findings`,
        icon: 'AlertTriangle',
        color: '#ef4444',
        targetTab: 'reports-verification',
      },
      {
        id: 'delayedStudies',
        title: 'Delayed Studies',
        value: delayedStudiesCount,
        subtext: 'Missed schedule or TAT exceeded',
        icon: 'AlertCircle',
        color: '#d97706',
        targetTab: 'study-tracking',
      },
      {
        id: 'pendingImagingPayments',
        title: 'Pending Imaging Payments',
        value: `$${Math.round(pendingImagingPayments).toLocaleString()}`,
        rawValue: pendingImagingPayments,
        subtext: `${pendingInvoicesCount} invoices with pending balance`,
        icon: 'CreditCard',
        color: '#e11d48',
        targetTab: 'billing-reports',
      },
    ];

    // Response with complete backward-compatibility and expanded structure
    res.status(200).json({
      success: true,
      data: {
        hospitalContext: hospitalInfo,
        dateRange: {
          preset: datePreset,
          startDate: startDate || null,
          endDate: endDate || null,
        },
        kpis: {
          totalRequests,
          pendingRequests,
          todaysScheduled,
          scheduledAppointments,
          awaitingAssignment,
          patientsWaiting: queueList.length,
          studiesInProgress,
          completedStudies,
          reportsPending: completedStudies,
          reportsPendingVerification,
          verifiedReports,
          releasedReports: verifiedReports,
          criticalFindings: criticalFindingsCount,
          criticalOrPriority,
          delayedStudies: delayedStudiesCount,
          pendingImagingPayments,
          completedToday,
          equipmentOperational,
        },
        summaryCards,
        modalityOverview,
        studyTracking,
        reportingPipeline: {
          awaitingCreation: completedStudies,
          draftReports: stageReportDraft,
          pendingVerification: reportsPendingVerification,
          verifiedReports,
          returnedForCorrection: 0,
        },
        appointments: {
          todaysList: todaysScheduleList,
          totalToday: todaysScheduled,
          totalScheduled: scheduledAppointments,
        },
        recentRequests: recentRequestsList,
        staffWorkload,
        priorityAndDelayed: {
          criticalAlerts,
          priorityStudies: priorityStudiesList,
          delayedStudies: delayedStudiesList,
          delayedCount: delayedStudiesCount,
          criticalCount: criticalFindingsCount,
        },
        billingOverview: {
          totalBilled,
          totalPaid,
          pendingBalance: pendingImagingPayments,
          invoicesCount: bills.length,
          pendingInvoicesCount,
          paidInvoicesCount,
          recentInvoices,
        },
        analytics: {
          requestsTrend,
          modalityDistribution: modalityOverview.map((m) => ({ modality: m.modality, count: m.total })),
          statusDistribution: studyTracking.stages.map((s) => ({ name: s.name, count: s.count })),
          departmentReferrals: departmentReferrals.map((d) => ({ department: d._id || 'General', count: d.count })),
          billingSummary: {
            totalBilled,
            totalPaid,
            pendingBalance: pendingImagingPayments,
          },
        },
        recentActivity: recentAudits,
        notifications: recentNotifications,
        // Legacy backward compatibility
        todaysScheduleList,
        queueList,
        pendingReportsList,
        criticalAlerts,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 2. Imaging Requests
// ─────────────────────────────────────────────────────────────────
exports.getImagingRequests = async (req, res, next) => {
  try {
    const {
      search, status, modality, department, priority, doctor,
      branch, billingStatus, assignment, cardFilter,
      startDate, endDate, page = 1, limit = 25, sort = '-createdAt',
      myRequestsOnly,
    } = req.query;

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();

    // Base scope for hospital & user role
    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (userRole === 'PATIENT') {
      baseFilter.patient = req.user._id;
    } else if (userRole === 'DOCTOR' && myRequestsOnly === 'true') {
      baseFilter.doctor = req.user._id;
    }

    // ── Compute dynamic 9 summary KPI counts for base scope ──
    const [
      totalRequests,
      newRequests,
      pendingRequests,
      scheduledRequests,
      inProgressRequests,
      completedRequests,
      pendingAssignments,
      urgentRequests,
      cancelledRequests,
    ] = await Promise.all([
      RadiologyReport.countDocuments(baseFilter),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Draft', 'Submitted', 'Pending'] } }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Pending' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Scheduled' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['In Progress', 'In Queue', 'Patient Ready'] } }),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'] } }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $nin: ['Cancelled', 'Rejected', 'Verified', 'Released'] },
        $or: [
          { assignedTechnician: null },
          { assignedRadiologist: null },
          { assignedStaff: null },
          { assignedTechnician: { $exists: false } },
          { assignedRadiologist: { $exists: false } },
        ],
      }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        priority: { $in: ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'] },
        status: { $nin: ['Cancelled', 'Rejected'] },
      }),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Cancelled', 'Rejected'] } }),
    ]);

    const summary = {
      totalRequests,
      newRequests,
      pendingRequests,
      scheduledRequests,
      inProgressRequests,
      completedRequests,
      pendingAssignments,
      urgentRequests,
      cancelledRequests,
    };

    // ── Build filtered query for records table ──
    const filter = { ...baseFilter };

    // Apply quick card filter if present
    if (cardFilter) {
      if (cardFilter === 'new') {
        filter.status = { $in: ['Draft', 'Submitted', 'Pending'] };
      } else if (cardFilter === 'pending') {
        filter.status = 'Pending';
      } else if (cardFilter === 'scheduled') {
        filter.status = 'Scheduled';
      } else if (cardFilter === 'inProgress') {
        filter.status = { $in: ['In Progress', 'In Queue', 'Patient Ready'] };
      } else if (cardFilter === 'completed') {
        filter.status = { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'] };
      } else if (cardFilter === 'pendingAssignments' || cardFilter === 'unassigned') {
        filter.status = { $nin: ['Cancelled', 'Rejected', 'Verified', 'Released'] };
        filter.$or = [
          { assignedTechnician: null },
          { assignedRadiologist: null },
          { assignedStaff: null },
          { assignedTechnician: { $exists: false } },
          { assignedRadiologist: { $exists: false } },
        ];
      } else if (cardFilter === 'urgent') {
        filter.priority = { $in: ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'] };
        filter.status = { $nin: ['Cancelled', 'Rejected'] };
      } else if (cardFilter === 'cancelled') {
        filter.status = { $in: ['Cancelled', 'Rejected'] };
      }
    }

    if (status && status !== 'all') {
      if (status.includes(',')) {
        filter.status = { $in: status.split(',').map(s => s.trim()) };
      } else {
        filter.status = status;
      }
    }
    if (modality && modality !== 'all') filter.modality = modality;
    if (department && department !== 'all') filter.department = { $regex: department, $options: 'i' };
    if (priority && priority !== 'all') filter.priority = { $regex: `^${priority}$`, $options: 'i' };
    if (doctor) filter.doctor = doctor;
    if (branch && branch !== 'all') {
      filter.$or = [
        { hospitalBranch: branch },
        { hospitalBranch: { $regex: branch, $options: 'i' } },
      ];
    }
    if (billingStatus && billingStatus !== 'all') filter.billingStatus = billingStatus;

    if (assignment === 'unassigned') {
      const unassignedConditions = [
        { assignedTechnician: null },
        { assignedRadiologist: null },
        { assignedStaff: null },
        { assignedTechnician: { $exists: false } },
        { assignedRadiologist: { $exists: false } },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: unassignedConditions }];
        delete filter.$or;
      } else {
        filter.$or = unassignedConditions;
      }
    } else if (assignment === 'assigned') {
      filter.assignedTechnician = { $exists: true, $ne: null };
    }

    if (startDate || endDate) {
      filter.createdAt = filter.createdAt || {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    if (search && search.trim()) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      const searchOr = [
        { requestId: searchRegex },
        { accessionNumber: searchRegex },
        { examinationName: searchRegex },
        { studyType: searchRegex },
        { patientName: searchRegex },
        { bodyPart: searchRegex },
        { clinicalIndication: searchRegex },
        { provisionalDiagnosis: searchRegex },
        { department: searchRegex },
      ];
      if (filter.$and) {
        filter.$and.push({ $or: searchOr });
      } else if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
        delete filter.$or;
      } else {
        filter.$or = searchOr;
      }
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [requests, total] = await Promise.all([
      RadiologyReport.find(filter)
        .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth bloodGroup')
        .populate('doctor', 'firstName lastName specialization department email phone')
        .populate('assignedStaff', 'firstName lastName roleName')
        .populate('assignedTechnician', 'firstName lastName roleName email phone')
        .populate('assignedRadiologist', 'firstName lastName roleName email phone')
        .populate('bill', 'invoiceNumber totalAmount paymentStatus paidAmount balanceAmount')
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      RadiologyReport.countDocuments(filter),
    ]);

    // Ensure appointmentStatus virtual is always populated on lean documents
    requests.forEach((r) => {
      if (!r.appointmentStatus) {
        if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'].includes(r.status)) {
          r.appointmentStatus = 'Completed';
        } else if (['Cancelled', 'Rejected'].includes(r.status)) {
          r.appointmentStatus = 'Cancelled';
        } else if (r.status === 'Scheduled' || r.scheduledDate) {
          r.appointmentStatus = 'Scheduled';
        } else {
          r.appointmentStatus = 'Not Scheduled';
        }
      }
    });

    res.status(200).json({
      success: true,
      data: requests,
      summary,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getImagingRequestsSummary = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();

    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (userRole === 'PATIENT') {
      baseFilter.patient = req.user._id;
    } else if (userRole === 'DOCTOR' && req.query.myRequestsOnly === 'true') {
      baseFilter.doctor = req.user._id;
    }

    const [
      totalRequests,
      newRequests,
      pendingRequests,
      scheduledRequests,
      inProgressRequests,
      completedRequests,
      pendingAssignments,
      urgentRequests,
      cancelledRequests,
    ] = await Promise.all([
      RadiologyReport.countDocuments(baseFilter),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Draft', 'Submitted', 'Pending'] } }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Pending' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Scheduled' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['In Progress', 'In Queue', 'Patient Ready'] } }),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'] } }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $nin: ['Cancelled', 'Rejected', 'Verified', 'Released'] },
        $or: [
          { assignedTechnician: null },
          { assignedRadiologist: null },
          { assignedStaff: null },
          { assignedTechnician: { $exists: false } },
          { assignedRadiologist: { $exists: false } },
        ],
      }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        priority: { $in: ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'] },
        status: { $nin: ['Cancelled', 'Rejected'] },
      }),
      RadiologyReport.countDocuments({ ...baseFilter, status: { $in: ['Cancelled', 'Rejected'] } }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalRequests,
        newRequests,
        pendingRequests,
        scheduledRequests,
        inProgressRequests,
        completedRequests,
        pendingAssignments,
        urgentRequests,
        cancelledRequests,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getImagingRequestById = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id)
      .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth bloodGroup')
      .populate('doctor', 'firstName lastName specialization department email phone')
      .populate('assignedStaff', 'firstName lastName email roleName phone')
      .populate('assignedTechnician', 'firstName lastName email roleName phone')
      .populate('assignedRadiologist', 'firstName lastName email roleName phone')
      .populate('performedBy', 'firstName lastName email')
      .populate('reportSubmittedBy', 'firstName lastName email')
      .populate('verifiedBy', 'firstName lastName email')
      .populate('returnedBy', 'firstName lastName email')
      .populate('cancelledBy', 'firstName lastName email')
      .populate('criticalAcknowledgedBy', 'firstName lastName email')
      .populate('equipment', 'name modality room status')
      .populate('bill', 'invoiceNumber totalAmount paymentStatus paidAmount balanceAmount createdAt')
      .populate('activityHistory.changedBy', 'firstName lastName roleName email')
      .lean();

    if (!report) {
      return next(new ApiError(404, 'Imaging request not found'));
    }

    if (!report.appointmentStatus) {
      if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'].includes(report.status)) {
        report.appointmentStatus = 'Completed';
      } else if (['Cancelled', 'Rejected'].includes(report.status)) {
        report.appointmentStatus = 'Cancelled';
      } else if (report.status === 'Scheduled' || report.scheduledDate) {
        report.appointmentStatus = 'Scheduled';
      } else {
        report.appointmentStatus = 'Not Scheduled';
      }
    }

    res.status(200).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

exports.updateRequestStatus = async (req, res, next) => {
  try {
    const { status, notes, reason } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) {
      return next(new ApiError(404, 'Imaging request not found'));
    }

    if (!isValidTransition(report.status, status)) {
      return next(new ApiError(400, `Invalid status transition from "${report.status}" to "${status}"`));
    }

    const prevStatus = report.status;
    report.status = status;

    if (status === 'Rejected' && reason) {
      report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + `Rejected: ${reason}`;
    }
    if (status === 'Cancelled' && reason) {
      report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + `Cancelled: ${reason}`;
      report.cancelledAt = new Date();
      report.cancelledBy = req.user?._id;
      report.cancellationReason = reason;
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status,
      action: `STATUS_CHANGE_TO_${status.toUpperCase()}`,
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: notes || reason || `Status changed from ${prevStatus} to ${status}`,
      reason: reason || undefined,
    });

    await report.save();
    await recordAudit(req, 'UPDATE_REQUEST_STATUS', report._id, { from: prevStatus, to: status, notes, reason });

    // Create notification for status changes
    try {
      if (['Accepted', 'Rejected', 'Cancelled'].includes(status)) {
        await Notification.create({
          recipient: report.doctor,
          title: `Imaging Request ${status}`,
          message: `Request ${report.requestId} for ${report.examinationName} has been ${status.toLowerCase()}.`,
          type: 'radiology',
          relatedId: report._id,
        });
      }
    } catch (notifErr) {
      logger.warn('Failed to create radiology notification:', notifErr.message);
    }

    res.status(200).json({ success: true, message: `Request ${status.toLowerCase()} successfully`, data: report });
  } catch (err) {
    next(err);
  }
};

exports.createImagingRequest = async (req, res, next) => {
  try {
    const {
      // Section 1: Patient
      patient,
      patientId,
      patientType = 'OPD',
      admission,
      // Section 2: Requesting Doctor
      doctor,
      department = 'Radiology',
      referringDepartment,
      provisionalDiagnosis,
      // Section 3: Procedure
      examinationName,
      studyType,
      modality = 'X-Ray',
      bodyPart = '',
      laterality = 'Not Applicable',
      contrastRequired = false,
      clinicalIndication = '',
      relevantSymptoms = '',
      clinicalHistory = '',
      specialInstructions = '',
      previousImagingReference = '',
      // Section 4: Priority & Scheduling
      priority = 'Routine',
      requestedDate,
      preferredTime = '',
      schedulingNotes = '',
      specialPreparationInstructions = '',
      // Section 5: Attachments
      attachments = [],
      // Section 6: Billing
      serviceCharge = 0,
      discount = 0,
      finalAmount = 0,
      billingStatus = 'Unbilled',
      invoiceReference = '',
    } = req.body;

    if (!examinationName || !examinationName.trim()) {
      return next(new ApiError(400, 'Examination name is required'));
    }

    // Resolve patient
    let patientDoc = null;
    if (patient) {
      patientDoc = await User.findById(patient);
    } else if (patientId) {
      patientDoc = await User.findOne({
        $or: [{ patientId }, { _id: mongoose.isValidObjectId(patientId) ? patientId : null }].filter(Boolean),
      });
    }

    if (!patientDoc) {
      // Default to demo/active patient if found
      patientDoc = await User.findOne({ roleName: 'PATIENT' });
      if (!patientDoc) {
        return next(new ApiError(400, 'A valid patient is required to create an imaging request'));
      }
    }

    // Resolve doctor
    let doctorDoc = null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();
    if (userRole === 'DOCTOR') {
      doctorDoc = req.user;
    } else if (doctor) {
      doctorDoc = await User.findById(doctor);
    }

    if (!doctorDoc) {
      doctorDoc = (await User.findOne({ roleName: 'DOCTOR' })) || req.user;
    }

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode || 'MAIN-01';

    const count = await RadiologyReport.countDocuments();
    const requestId = `RAD-${new Date().getFullYear()}-${1000 + count + 1}`;

    const calculatedCharge = Number(serviceCharge) || 0;
    const calculatedDiscount = Number(discount) || 0;
    const calculatedFinal = finalAmount !== undefined && finalAmount !== null
      ? Number(finalAmount)
      : Math.max(0, calculatedCharge - calculatedDiscount);

    const newRequest = await RadiologyReport.create({
      requestId,
      patient: patientDoc._id,
      patientName: `${patientDoc.firstName || ''} ${patientDoc.lastName || ''}`.trim(),
      doctor: doctorDoc._id,
      doctorName: `${doctorDoc.firstName || ''} ${doctorDoc.lastName || ''}`.trim(),
      department: (referringDepartment || department || 'Radiology').trim(),
      referringDepartment: (referringDepartment || department || 'Radiology').trim(),
      patientType,
      admission: mongoose.isValidObjectId(admission) ? admission : undefined,
      bedReference: !mongoose.isValidObjectId(admission) && admission ? String(admission).trim() : '',
      provisionalDiagnosis: (provisionalDiagnosis || '').trim(),
      examinationName: examinationName.trim(),
      studyType: (studyType || examinationName).trim(),
      modality,
      bodyPart: (bodyPart || '').trim(),
      laterality,
      contrastRequired: (contrastRequired === true || contrastRequired === 'true' || contrastRequired === 'Yes') ? 'Yes' : 'No',
      clinicalIndication: (clinicalIndication || '').trim(),
      relevantSymptoms: (relevantSymptoms || '').trim(),
      clinicalHistory: (clinicalHistory || '').trim(),
      specialInstructions: (specialInstructions || '').trim(),
      previousImagingReference: (previousImagingReference || '').trim(),
      priority: priority || 'Routine',
      requestedDate: requestedDate ? new Date(requestedDate) : undefined,
      preferredTime: (preferredTime || '').trim(),
      schedulingNotes: (schedulingNotes || '').trim(),
      specialPreparationInstructions: (specialPreparationInstructions || '').trim(),
      attachments: Array.isArray(attachments) ? attachments : [],
      serviceCharge: calculatedCharge,
      discount: calculatedDiscount,
      finalAmount: calculatedFinal,
      billingStatus: billingStatus || 'Unbilled',
      invoiceReference: (invoiceReference || '').trim(),
      status: 'Pending',
      hospital: hospitalId,
      hospitalBranch: branchCode,
      activityHistory: [
        {
          status: 'Pending',
          action: 'REQUEST_CREATED',
          changedBy: req.user?._id,
          changedAt: new Date(),
          notes: `Imaging referral created by ${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
        },
      ],
    });

    await recordAudit(req, 'CREATE_IMAGING_REQUEST', newRequest._id, {
      requestId,
      examinationName,
      modality,
      priority,
      patient: patientDoc._id,
      doctor: doctorDoc._id,
      finalAmount: calculatedFinal,
    });

    try {
      await Notification.create({
        recipient: doctorDoc._id,
        title: 'New Imaging Request Created',
        message: `Imaging referral ${requestId} for ${examinationName} has been recorded.`,
        type: 'radiology',
        link: '/dashboard/radiology?tab=requests',
        hospital: hospitalId,
      });
    } catch (nErr) {
      logger.warn('Failed to dispatch notification for new imaging request:', nErr.message);
    }

    const populated = await RadiologyReport.findById(newRequest._id)
      .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth bloodGroup')
      .populate('doctor', 'firstName lastName specialization department email phone')
      .populate('assignedStaff', 'firstName lastName roleName')
      .populate('assignedTechnician', 'firstName lastName roleName')
      .populate('assignedRadiologist', 'firstName lastName roleName')
      .populate('bill', 'invoiceNumber totalAmount paymentStatus paidAmount balanceAmount')
      .lean();

    return res.status(201).json({
      success: true,
      message: 'Imaging request created successfully',
      data: populated,
    });
  } catch (err) {
    next(err);
  }
};

exports.updateImagingRequest = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id);
    if (!report) {
      return next(new ApiError(404, 'Imaging request not found'));
    }

    // Protection: completed/verified/released studies cannot have clinical requests mutated freely
    if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'].includes(report.status)) {
      return next(new ApiError(400, `Cannot modify request details because study is already "${report.status}"`));
    }

    const {
      examinationName,
      studyType,
      modality,
      bodyPart,
      laterality,
      contrastRequired,
      clinicalIndication,
      relevantSymptoms,
      clinicalHistory,
      provisionalDiagnosis,
      specialInstructions,
      previousImagingReference,
      patientType,
      admission,
      referringDepartment,
      department,
      priority,
      requestedDate,
      preferredTime,
      schedulingNotes,
      specialPreparationInstructions,
      serviceCharge,
      discount,
      finalAmount,
      billingStatus,
      invoiceReference,
      attachments,
      editReason,
    } = req.body;

    if (examinationName) report.examinationName = examinationName.trim();
    if (studyType) report.studyType = studyType.trim();
    if (modality) report.modality = modality;
    if (bodyPart !== undefined) report.bodyPart = bodyPart.trim();
    if (laterality !== undefined) report.laterality = laterality;
    if (contrastRequired !== undefined) {
      report.contrastRequired = (contrastRequired === true || contrastRequired === 'true' || contrastRequired === 'Yes') ? 'Yes' : 'No';
    }
    if (clinicalIndication !== undefined) report.clinicalIndication = clinicalIndication.trim();
    if (relevantSymptoms !== undefined) report.relevantSymptoms = relevantSymptoms.trim();
    if (clinicalHistory !== undefined) report.clinicalHistory = clinicalHistory.trim();
    if (provisionalDiagnosis !== undefined) report.provisionalDiagnosis = provisionalDiagnosis.trim();
    if (specialInstructions !== undefined) report.specialInstructions = specialInstructions.trim();
    if (previousImagingReference !== undefined) report.previousImagingReference = previousImagingReference.trim();
    if (patientType !== undefined) report.patientType = patientType;
    if (admission !== undefined) {
      if (mongoose.isValidObjectId(admission)) {
        report.admission = admission;
      } else if (admission) {
        report.bedReference = String(admission).trim();
      }
    }
    if (referringDepartment !== undefined) {
      report.referringDepartment = referringDepartment.trim();
      report.department = referringDepartment.trim();
    } else if (department !== undefined) {
      report.department = department.trim();
    }
    if (priority) report.priority = priority;
    if (requestedDate !== undefined) report.requestedDate = requestedDate ? new Date(requestedDate) : undefined;
    if (preferredTime !== undefined) report.preferredTime = preferredTime.trim();
    if (schedulingNotes !== undefined) report.schedulingNotes = schedulingNotes.trim();
    if (specialPreparationInstructions !== undefined) report.specialPreparationInstructions = specialPreparationInstructions.trim();
    if (serviceCharge !== undefined) report.serviceCharge = Number(serviceCharge) || 0;
    if (discount !== undefined) report.discount = Number(discount) || 0;
    if (finalAmount !== undefined) report.finalAmount = Number(finalAmount) || 0;
    if (billingStatus !== undefined) report.billingStatus = billingStatus;
    if (invoiceReference !== undefined) report.invoiceReference = invoiceReference.trim();
    if (Array.isArray(attachments)) report.attachments = attachments;

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: report.status,
      action: 'REQUEST_UPDATED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: editReason || `Updated by ${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
    });

    await report.save();
    await recordAudit(req, 'UPDATE_IMAGING_REQUEST', report._id, {
      requestId: report.requestId,
      editReason,
      changes: req.body,
    });

    const updated = await RadiologyReport.findById(report._id)
      .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth bloodGroup')
      .populate('doctor', 'firstName lastName specialization department email phone')
      .populate('assignedStaff', 'firstName lastName roleName')
      .populate('assignedTechnician', 'firstName lastName roleName')
      .populate('assignedRadiologist', 'firstName lastName roleName')
      .populate('bill', 'invoiceNumber totalAmount paymentStatus paidAmount balanceAmount')
      .populate('activityHistory.changedBy', 'firstName lastName roleName email')
      .lean();

    res.status(200).json({
      success: true,
      message: 'Imaging request updated successfully',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};

exports.cancelImagingRequest = async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return next(new ApiError(400, 'A cancellation reason is required'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) {
      return next(new ApiError(404, 'Imaging request not found'));
    }

    if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'].includes(report.status)) {
      return next(new ApiError(400, `Cannot cancel request because study is already "${report.status}"`));
    }

    const prevStatus = report.status;
    report.status = 'Cancelled';
    report.cancelledAt = new Date();
    report.cancelledBy = req.user?._id;
    report.cancellationReason = reason.trim();
    report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + `Cancelled: ${reason.trim()}`;

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'Cancelled',
      action: 'REQUEST_CANCELLED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      reason: reason.trim(),
      notes: `Cancelled by ${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}: ${reason.trim()}`.trim(),
    });

    await report.save();
    await recordAudit(req, 'CANCEL_IMAGING_REQUEST', report._id, {
      requestId: report.requestId,
      from: prevStatus,
      reason: reason.trim(),
    });

    try {
      if (report.doctor) {
        await Notification.create({
          recipient: report.doctor,
          title: 'Imaging Request Cancelled',
          message: `Imaging Request ${report.requestId} for ${report.examinationName} was cancelled: ${reason.trim()}`,
          type: 'radiology',
          relatedId: report._id,
        });
      }
    } catch (notifErr) {
      logger.warn('Failed to dispatch cancellation notification:', notifErr.message);
    }

    res.status(200).json({
      success: true,
      message: 'Imaging request cancelled successfully',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

exports.searchPatients = async (req, res, next) => {
  try {
    const { query = '', limit = 15 } = req.query;
    const filter = {
      $or: [
        { roleName: 'PATIENT' },
        { patientId: { $exists: true, $ne: null } },
      ],
    };

    if (query && query.trim()) {
      const q = query.trim();
      const regex = { $regex: q, $options: 'i' };
      filter.$and = [
        {
          $or: [
            { firstName: regex },
            { lastName: regex },
            { patientId: regex },
            { phone: regex },
            { email: regex },
          ],
        },
      ];
    }

    const patients = await User.find(filter)
      .select('firstName lastName patientId email phone dateOfBirth gender bloodGroup')
      .limit(parseInt(limit))
      .lean();

    res.status(200).json({ success: true, data: patients });
  } catch (err) {
    next(err);
  }
};

exports.getDoctors = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const filter = {
      $or: [
        { roleName: 'DOCTOR' },
        { 'role.name': 'DOCTOR' },
        { department: { $regex: /doctor|medicine|surgery|pediatric|ortho|cardio|neuro|ent|opht/i } },
        { specialization: { $exists: true, $ne: '' } },
      ],
    };

    if (hospitalId) {
      filter.hospital = hospitalId;
    }

    const doctors = await User.find(filter)
      .select('firstName lastName email phone specialization department')
      .sort({ firstName: 1 })
      .lean();

    res.status(200).json({ success: true, data: doctors });
  } catch (err) {
    next(err);
  }
};

exports.getAvailableProcedures = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;

    // Base standard catalog covering all common modalities
    const standardCatalog = [
      // X-Ray
      { code: 'XR-CHEST-PA', name: 'Chest X-Ray PA View', modality: 'X-Ray', bodyPart: 'Chest', charge: 45, category: 'Radiology', contrastTypical: false },
      { code: 'XR-CHEST-APLAT', name: 'Chest X-Ray AP & Lateral', modality: 'X-Ray', bodyPart: 'Chest', charge: 65, category: 'Radiology', contrastTypical: false },
      { code: 'XR-LUMBAR-APLAT', name: 'Lumbar Spine X-Ray AP & Lat', modality: 'X-Ray', bodyPart: 'Lumbar Spine', charge: 70, category: 'Radiology', contrastTypical: false },
      { code: 'XR-CERVICAL-APLAT', name: 'Cervical Spine AP & Lat', modality: 'X-Ray', bodyPart: 'Cervical Spine', charge: 70, category: 'Radiology', contrastTypical: false },
      { code: 'XR-KNEE-BILAT', name: 'Bilateral Knee X-Ray Standing AP/Lat', modality: 'X-Ray', bodyPart: 'Knee', charge: 80, category: 'Radiology', contrastTypical: false },
      { code: 'XR-PELVIS-AP', name: 'Pelvis AP View', modality: 'X-Ray', bodyPart: 'Pelvis', charge: 55, category: 'Radiology', contrastTypical: false },
      { code: 'XR-ABDOMEN-ERECT', name: 'Abdomen Erect / Supine', modality: 'X-Ray', bodyPart: 'Abdomen', charge: 60, category: 'Radiology', contrastTypical: false },
      { code: 'XR-SHOULDER-AP', name: 'Shoulder Joint AP/Axillary', modality: 'X-Ray', bodyPart: 'Shoulder', charge: 55, category: 'Radiology', contrastTypical: false },
      
      // CT Scan
      { code: 'CT-BRAIN-NC', name: 'CT Brain / Head Non-Contrast', modality: 'CT Scan', bodyPart: 'Head / Brain', charge: 220, category: 'Radiology', contrastTypical: false },
      { code: 'CT-CHEST-CONTRAST', name: 'CT Chest with IV Contrast', modality: 'CT Scan', bodyPart: 'Chest', charge: 350, category: 'Radiology', contrastTypical: true },
      { code: 'CT-ABDPEL-CONTRAST', name: 'CT Abdomen & Pelvis with Contrast', modality: 'CT Scan', bodyPart: 'Abdomen & Pelvis', charge: 420, category: 'Radiology', contrastTypical: true },
      { code: 'CT-HRCT-CHEST', name: 'HRCT Chest (High Resolution)', modality: 'CT Scan', bodyPart: 'Chest', charge: 300, category: 'Radiology', contrastTypical: false },
      { code: 'CT-ANGIO-CORONARY', name: 'CT Coronary Angiography', modality: 'CT Scan', bodyPart: 'Heart / Coronary', charge: 650, category: 'Radiology', contrastTypical: true },
      { code: 'CT-PNS-CORONAL', name: 'CT Paranasal Sinuses (PNS) Coronal', modality: 'CT Scan', bodyPart: 'Face / PNS', charge: 240, category: 'Radiology', contrastTypical: false },
      { code: 'CT-CERVICAL-SPINE', name: 'CT Cervical Spine 3D Reformat', modality: 'CT Scan', bodyPart: 'Cervical Spine', charge: 280, category: 'Radiology', contrastTypical: false },

      // MRI
      { code: 'MRI-BRAIN-CONTRAST', name: 'MRI Brain with & without Contrast', modality: 'MRI', bodyPart: 'Brain', charge: 550, category: 'Radiology', contrastTypical: true },
      { code: 'MRI-LUMBAR-SPINE', name: 'MRI Lumbar Spine Routine', modality: 'MRI', bodyPart: 'Lumbar Spine', charge: 450, category: 'Radiology', contrastTypical: false },
      { code: 'MRI-CERVICAL-SPINE', name: 'MRI Cervical Spine', modality: 'MRI', bodyPart: 'Cervical Spine', charge: 450, category: 'Radiology', contrastTypical: false },
      { code: 'MRI-KNEE-JOINT', name: 'MRI Knee Joint with Cartilage Mapping', modality: 'MRI', bodyPart: 'Knee', charge: 480, category: 'Radiology', contrastTypical: false },
      { code: 'MRI-SHOULDER-JOINT', name: 'MRI Shoulder Arthrogram / Joint', modality: 'MRI', bodyPart: 'Shoulder', charge: 490, category: 'Radiology', contrastTypical: false },
      { code: 'MRI-PELVIS-PROSTATE', name: 'Multiparametric MRI Prostate (mpMRI)', modality: 'MRI', bodyPart: 'Pelvis / Prostate', charge: 620, category: 'Radiology', contrastTypical: true },
      { code: 'MRI-MRCP-BILIARY', name: 'MRCP (Biliary & Pancreatic Ducts)', modality: 'MRI', bodyPart: 'Biliary System', charge: 520, category: 'Radiology', contrastTypical: false },

      // Ultrasound
      { code: 'US-ABDPEL-WHOLE', name: 'Ultrasound Whole Abdomen & Pelvis', modality: 'Ultrasound', bodyPart: 'Whole Abdomen', charge: 110, category: 'Radiology', contrastTypical: false },
      { code: 'US-KUB-PROSTATE', name: 'Ultrasound KUB with Post-Void Residual', modality: 'Ultrasound', bodyPart: 'KUB & Prostate', charge: 95, category: 'Radiology', contrastTypical: false },
      { code: 'US-OBSTETRIC-ANOMALY', name: 'USG Obstetric Level II Anomaly Scan', modality: 'Ultrasound', bodyPart: 'Obstetric / Fetal', charge: 160, category: 'Radiology', contrastTypical: false },
      { code: 'US-THYROID-NECK', name: 'Ultrasound Thyroid & Cervical Lymph Nodes', modality: 'Ultrasound', bodyPart: 'Neck / Thyroid', charge: 120, category: 'Radiology', contrastTypical: false },
      { code: 'US-DOPPLER-LE-VENOUS', name: 'Venous Doppler Lower Extremity Bilateral', modality: 'Ultrasound', bodyPart: 'Lower Limbs', charge: 180, category: 'Radiology', contrastTypical: false },
      { code: 'US-CAROTID-DOPPLER', name: 'Carotid & Vertebral Doppler Duplex', modality: 'Ultrasound', bodyPart: 'Neck / Carotid', charge: 190, category: 'Radiology', contrastTypical: false },
      { code: 'US-BREAST-BILAT', name: 'Targeted High-Resolution Breast Ultrasound', modality: 'Ultrasound', bodyPart: 'Breast', charge: 130, category: 'Radiology', contrastTypical: false },

      // Mammography
      { code: 'MG-BILAT-DIGITAL', name: 'Bilateral Digital Screening Mammography', modality: 'Mammography', bodyPart: 'Bilateral Breasts', charge: 160, category: 'Radiology', contrastTypical: false },
      { code: 'MG-TOMOSYNTHESIS-3D', name: '3D Breast Tomosynthesis + CAD', modality: 'Mammography', bodyPart: 'Bilateral Breasts', charge: 240, category: 'Radiology', contrastTypical: false },

      // Fluoroscopy
      { code: 'FL-BARIUM-SWALLOW', name: 'Barium Swallow / Esophagogram', modality: 'Fluoroscopy', bodyPart: 'Esophagus / GI', charge: 175, category: 'Radiology', contrastTypical: true },
      { code: 'FL-HSG-TUBAL', name: 'Hysterosalpingography (HSG)', modality: 'Fluoroscopy', bodyPart: 'Female Pelvis', charge: 220, category: 'Radiology', contrastTypical: true },
      { code: 'FL-IVP-UROGRAM', name: 'Intravenous Pyelogram (IVP)', modality: 'Fluoroscopy', bodyPart: 'Urinary Tract', charge: 195, category: 'Radiology', contrastTypical: true },

      // PET-CT
      { code: 'PET-WHOLEBODY-FDG', name: 'Whole Body 18F-FDG PET-CT Oncology Scan', modality: 'PET-CT', bodyPart: 'Whole Body', charge: 950, category: 'Radiology', contrastTypical: true },
      { code: 'PET-PSMA-PROSTATE', name: '68Ga-PSMA PET-CT Prostate Imaging', modality: 'PET-CT', bodyPart: 'Whole Body', charge: 1100, category: 'Radiology', contrastTypical: true },
    ];

    let configuredServices = [];
    if (hospitalId) {
      try {
        const hospital = await HospitalSetting.findById(hospitalId).select('services').lean();
        if (hospital?.services?.length) {
          configuredServices = hospital.services
            .filter((s) => s.isActive && (s.category?.toLowerCase() === 'radiology' || s.department?.toLowerCase().includes('radiolog')))
            .map((s) => ({
              code: s.code,
              name: s.name,
              modality: standardCatalog.find((p) => p.code === s.code)?.modality || 'X-Ray',
              bodyPart: standardCatalog.find((p) => p.code === s.code)?.bodyPart || 'General',
              charge: s.charge,
              category: s.category || 'Radiology',
              contrastTypical: standardCatalog.find((p) => p.code === s.code)?.contrastTypical || false,
            }));
        }
      } catch (err) {
        logger.warn('Could not read hospital services for procedure catalog:', err.message);
      }
    }

    // Merge: hospital configured items override defaults if duplicate codes exist
    const catalogMap = new Map();
    standardCatalog.forEach((item) => catalogMap.set(item.code, item));
    configuredServices.forEach((item) => catalogMap.set(item.code, item));

    const finalCatalog = Array.from(catalogMap.values());
    res.status(200).json({ success: true, data: finalCatalog });
  } catch (err) {
    next(err);
  }
};

exports.uploadImagingAttachment = async (req, res, next) => {
  try {
    if (!req.file) {
      return next(new ApiError(400, 'No file uploaded or file rejected by security validation'));
    }

    const fileUrl = `/uploads/documents/${req.file.filename}`;
    res.status(200).json({
      success: true,
      data: {
        name: req.file.originalname,
        filename: req.file.filename,
        url: fileUrl,
        fileType: req.file.mimetype,
        size: req.file.size,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 3. Appointments & Scheduling
// ─────────────────────────────────────────────────────────────────

// Helpers for scheduling duration & slot computations
const getDurationMinutes = (modality) => {
  const mod = (modality || '').toLowerCase();
  if (mod.includes('x-ray') || mod.includes('xray')) return 15;
  if (mod.includes('ultrasound') || mod.includes('us')) return 20;
  if (mod.includes('mammography')) return 25;
  if (mod.includes('ct')) return 30;
  if (mod.includes('fluoroscopy')) return 30;
  if (mod.includes('mri')) return 45;
  if (mod.includes('pet')) return 60;
  return 30;
};

const addMinutesToTime = (timeStr, minutes) => {
  if (!timeStr) return '';
  const isPM = /pm/i.test(timeStr);
  const isAM = /am/i.test(timeStr);
  const clean = timeStr.replace(/am|pm/i, '').trim();
  const [hStr, mStr] = clean.split(':');
  let h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  if (isPM && h < 12) h += 12;
  if (isAM && h === 12) h = 0;
  const total = h * 60 + m + minutes;
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
};

// 3.1 Get 10 Dynamic Summary KPI Cards for Appointments
exports.getAppointmentsSummary = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();

    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (userRole === 'PATIENT') {
      baseFilter.patient = req.user._id;
    } else if (userRole === 'DOCTOR' && req.query.myAppointmentsOnly === 'true') {
      baseFilter.doctor = req.user._id;
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      totalAppointments,
      todayAppointments,
      upcomingAppointments,
      pendingConfirmation,
      confirmedAppointments,
      rescheduledAppointments,
      waitingList,
      cancelledAppointments,
      completedAppointments,
      urgentAppointments,
    ] = await Promise.all([
      RadiologyAppointment.countDocuments(baseFilter),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        appointmentDate: { $gte: todayStart, $lte: todayEnd },
        status: { $nin: ['Cancelled'] },
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        appointmentDate: { $gt: todayEnd },
        status: { $in: ['Pending Confirmation', 'Confirmed'] },
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        $or: [{ status: 'Pending Confirmation' }, { confirmationStatus: 'Pending' }],
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        status: 'Confirmed',
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        $or: [{ status: 'Rescheduled' }, { rescheduledFrom: { $exists: true, $ne: null } }],
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        $or: [{ status: 'Waiting List' }, { isWaitingList: true }],
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        status: 'Cancelled',
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        status: 'Completed',
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        priority: { $in: ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'] },
        status: { $nin: ['Cancelled'] },
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalAppointments,
        todayAppointments,
        upcomingAppointments,
        pendingConfirmation,
        confirmedAppointments,
        rescheduledAppointments,
        waitingList,
        cancelledAppointments,
        completedAppointments,
        urgentAppointments,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 3.2 Get Appointments List with 19 Columns, Multi-Criteria Filters & Pagination
exports.getAppointments = async (req, res, next) => {
  try {
    const {
      search,
      cardFilter,
      modality,
      procedure,
      status,
      confirmationStatus,
      priority,
      technician,
      radiologist,
      room,
      equipment,
      branch,
      date,
      startDate,
      endDate,
      view, // 'day', 'week', 'month' for calendar
      page = 1,
      limit = 25,
      sort = 'appointmentDate,startTime',
    } = req.query;

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();

    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (userRole === 'PATIENT') {
      baseFilter.patient = req.user._id;
    } else if (userRole === 'DOCTOR' && req.query.myAppointmentsOnly === 'true') {
      baseFilter.doctor = req.user._id;
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Compute dynamic 10 summary cards within base scope
    const [
      totalAppointments,
      todayAppointments,
      upcomingAppointments,
      pendingConfirmation,
      confirmedAppointments,
      rescheduledAppointments,
      waitingList,
      cancelledAppointments,
      completedAppointments,
      urgentAppointments,
    ] = await Promise.all([
      RadiologyAppointment.countDocuments(baseFilter),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        appointmentDate: { $gte: todayStart, $lte: todayEnd },
        status: { $nin: ['Cancelled'] },
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        appointmentDate: { $gt: todayEnd },
        status: { $in: ['Pending Confirmation', 'Confirmed'] },
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        $or: [{ status: 'Pending Confirmation' }, { confirmationStatus: 'Pending' }],
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        status: 'Confirmed',
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        $or: [{ status: 'Rescheduled' }, { rescheduledFrom: { $exists: true, $ne: null } }],
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        $or: [{ status: 'Waiting List' }, { isWaitingList: true }],
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        status: 'Cancelled',
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        status: 'Completed',
      }),
      RadiologyAppointment.countDocuments({
        ...baseFilter,
        priority: { $in: ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'] },
        status: { $nin: ['Cancelled'] },
      }),
    ]);

    const summary = {
      totalAppointments,
      todayAppointments,
      upcomingAppointments,
      pendingConfirmation,
      confirmedAppointments,
      rescheduledAppointments,
      waitingList,
      cancelledAppointments,
      completedAppointments,
      urgentAppointments,
    };

    // Filter building
    const filter = { ...baseFilter };

    // Apply summary card quick filter
    if (cardFilter) {
      if (cardFilter === 'today') {
        filter.appointmentDate = { $gte: todayStart, $lte: todayEnd };
        filter.status = { $nin: ['Cancelled'] };
      } else if (cardFilter === 'upcoming') {
        filter.appointmentDate = { $gt: todayEnd };
        filter.status = { $in: ['Pending Confirmation', 'Confirmed'] };
      } else if (cardFilter === 'pendingConfirmation') {
        filter.$or = [{ status: 'Pending Confirmation' }, { confirmationStatus: 'Pending' }];
      } else if (cardFilter === 'confirmed') {
        filter.status = 'Confirmed';
      } else if (cardFilter === 'rescheduled') {
        filter.$or = [{ status: 'Rescheduled' }, { rescheduledFrom: { $exists: true, $ne: null } }];
      } else if (cardFilter === 'waitingList') {
        filter.$or = [{ status: 'Waiting List' }, { isWaitingList: true }];
      } else if (cardFilter === 'cancelled') {
        filter.status = 'Cancelled';
      } else if (cardFilter === 'completed') {
        filter.status = 'Completed';
      } else if (cardFilter === 'urgent') {
        filter.priority = { $in: ['Urgent', 'urgent', 'STAT', 'stat', 'Emergency', 'emergency'] };
        filter.status = { $nin: ['Cancelled'] };
      }
    }

    if (modality && modality !== 'all') filter.modality = modality;
    if (procedure) filter.procedure = { $regex: procedure, $options: 'i' };
    if (status && status !== 'all') filter.status = status;
    if (confirmationStatus && confirmationStatus !== 'all') filter.confirmationStatus = confirmationStatus;
    if (priority && priority !== 'all') filter.priority = { $regex: `^${priority}$`, $options: 'i' };
    if (technician) filter.assignedTechnician = technician;
    if (radiologist) filter.assignedRadiologist = radiologist;
    if (room && room !== 'all') filter.room = { $regex: room, $options: 'i' };
    if (equipment) filter.equipment = equipment;
    if (branch && branch !== 'all') filter.hospitalBranch = branch;

    if (date) {
      const d = new Date(date);
      d.setHours(0, 0, 0, 0);
      filter.appointmentDate = { $gte: d, $lt: new Date(d.getTime() + 86400000) };
    } else if (startDate || endDate) {
      filter.appointmentDate = filter.appointmentDate || {};
      if (startDate) {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        filter.appointmentDate.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filter.appointmentDate.$lte = e;
      }
    }

    if (search && search.trim()) {
      const sRegex = { $regex: search.trim(), $options: 'i' };
      const searchConditions = [
        { appointmentId: sRegex },
        { requestId: sRegex },
        { patientName: sRegex },
        { patientId: sRegex },
        { procedure: sRegex },
        { bodyPart: sRegex },
        { room: sRegex },
        { doctorName: sRegex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    // Determine sort object
    let sortObj = { appointmentDate: 1, startTime: 1 };
    if (sort) {
      if (sort === '-createdAt') sortObj = { createdAt: -1 };
      else if (sort === 'createdAt') sortObj = { createdAt: 1 };
      else if (sort === '-appointmentDate') sortObj = { appointmentDate: -1, startTime: -1 };
      else if (sort === 'appointmentDate') sortObj = { appointmentDate: 1, startTime: 1 };
      else if (sort === 'patientName') sortObj = { patientName: 1 };
      else if (sort === '-priority') sortObj = { priority: -1 };
      else if (sort.includes(',')) {
        const parts = sort.split(',');
        sortObj = {};
        parts.forEach((p) => {
          const trimmed = p.trim();
          if (trimmed.startsWith('-')) sortObj[trimmed.substring(1)] = -1;
          else sortObj[trimmed] = 1;
        });
      }
    }

    const effectiveLimit = view ? 500 : parseInt(limit);
    const skip = (parseInt(page) - 1) * effectiveLimit;

    const [appointments, total] = await Promise.all([
      RadiologyAppointment.find(filter)
        .populate('request', 'requestId examinationName studyType modality priority status clinicalIndication contrastRequired laterality')
        .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth')
        .populate('doctor', 'firstName lastName specialization department')
        .populate('assignedTechnician', 'firstName lastName roleName email phone')
        .populate('assignedRadiologist', 'firstName lastName roleName email phone')
        .populate('equipment', 'name modality room status')
        .populate('history.changedBy', 'firstName lastName roleName')
        .sort(sortObj)
        .skip(skip)
        .limit(effectiveLimit)
        .lean(),
      RadiologyAppointment.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: appointments,
      summary,
      pagination: {
        total,
        page: parseInt(page),
        limit: effectiveLimit,
        pages: Math.ceil(total / effectiveLimit) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 3.3 Availability Management Engine: Slots, Holidays, Leave & Operating Hours
exports.getAvailableSlots = async (req, res, next) => {
  try {
    const {
      date,
      modality = 'X-Ray',
      procedure = '',
      duration,
      room,
      equipmentId,
      technicianId,
      radiologistId,
    } = req.query;

    if (!date) {
      return next(new ApiError(400, 'A target appointment date is required'));
    }

    const targetDate = new Date(date);
    if (isNaN(targetDate.getTime())) {
      return next(new ApiError(400, 'Invalid date format'));
    }

    const dayStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const now = new Date();
    const isToday = now.toDateString() === targetDate.toDateString();
    const isPast = dayEnd < now && !isToday;

    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = daysOfWeek[targetDate.getDay()];

    let openTimeMinutes = 8 * 60; // 08:00 AM default
    let closeTimeMinutes = 20 * 60; // 08:00 PM default
    let isClosed = false;
    let closedReason = '';
    let isHoliday = false;
    let holidayName = '';

    // Check HospitalSetting configuration
    if (hospitalId) {
      try {
        const hospital = await HospitalSetting.findById(hospitalId).lean();
        if (hospital?.holidays?.length) {
          const dateStr = targetDate.toISOString().slice(0, 10);
          const hMatch = hospital.holidays.find((h) => h.date === dateStr);
          if (hMatch) {
            isHoliday = true;
            holidayName = hMatch.name;
            isClosed = true;
            closedReason = `Hospital Holiday: ${hMatch.name}`;
          }
        }

        if (hospital?.operatingHours?.length && !isClosed) {
          const op = hospital.operatingHours.find((h) => h.day?.toLowerCase() === dayName.toLowerCase());
          if (op) {
            if (op.isClosed) {
              isClosed = true;
              closedReason = `Radiology department is closed on ${dayName}s`;
            } else {
              if (op.openTime) {
                const [hStr, mStr] = op.openTime.replace(/am|pm/i, '').trim().split(':');
                let h = parseInt(hStr, 10);
                if (/pm/i.test(op.openTime) && h < 12) h += 12;
                if (/am/i.test(op.openTime) && h === 12) h = 0;
                openTimeMinutes = h * 60 + (parseInt(mStr, 10) || 0);
              }
              if (op.closeTime) {
                const [hStr, mStr] = op.closeTime.replace(/am|pm/i, '').trim().split(':');
                let h = parseInt(hStr, 10);
                if (/pm/i.test(op.closeTime) && h < 12) h += 12;
                if (/am/i.test(op.closeTime) && h === 12) h = 0;
                closeTimeMinutes = h * 60 + (parseInt(mStr, 10) || 0);
              }
            }
          }
        }
      } catch (hErr) {
        logger.warn('Could not read hospital settings for slot availability:', hErr.message);
      }
    }

    const slotDuration = parseInt(duration, 10) || getDurationMinutes(modality);

    // If day is closed, return immediate feedback
    if (isClosed || isPast) {
      return res.status(200).json({
        success: true,
        data: {
          date: targetDate.toISOString().slice(0, 10),
          dayName,
          isClosed: true,
          reason: isPast ? 'Past date cannot be booked' : closedReason,
          isHoliday,
          holidayName,
          duration: slotDuration,
          slots: [],
        },
      });
    }

    // Retrieve staff on leave for this date
    const leaves = await Leave.find({
      status: 'Approved',
      startDate: { $lte: dayEnd },
      endDate: { $gte: dayStart },
    }).select('doctor leaveType').lean();
    const staffOnLeaveSet = new Set(leaves.map((l) => l.doctor?.toString()));

    // Retrieve existing active bookings on this date
    const existingBookings = await RadiologyAppointment.find({
      appointmentDate: { $gte: dayStart, $lte: dayEnd },
      status: { $nin: ['Cancelled', 'No Show', 'Rescheduled'] },
    })
      .select('startTime endTime room equipment assignedTechnician assignedRadiologist appointmentId modality')
      .lean();

    // Check equipment maintenance status
    let equipmentInMaintenance = false;
    if (equipmentId) {
      const eqDoc = await RadiologyEquipment.findById(equipmentId).select('status name').lean();
      if (eqDoc && (eqDoc.status === 'Maintenance' || eqDoc.status === 'Out of Service')) {
        equipmentInMaintenance = true;
      }
    }

    // Generate discrete time intervals
    const slots = [];
    for (let timeMin = openTimeMinutes; timeMin + slotDuration <= closeTimeMinutes; timeMin += slotDuration) {
      const h = Math.floor(timeMin / 60);
      const m = timeMin % 60;
      const slotTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const endH = Math.floor((timeMin + slotDuration) / 60);
      const endM = (timeMin + slotDuration) % 60;
      const slotEndStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

      let available = true;
      let reason = null;

      // 1. Check if slot has already passed today
      if (isToday) {
        const currentMin = now.getHours() * 60 + now.getMinutes();
        if (timeMin <= currentMin + 10) {
          available = false;
          reason = 'Time slot has passed';
        }
      }

      // 2. Check room conflict
      if (available && room) {
        const roomConflict = existingBookings.find(
          (b) => b.startTime === slotTimeStr && b.room?.toLowerCase() === room.toLowerCase()
        );
        if (roomConflict) {
          available = false;
          reason = `Room "${room}" booked for ${roomConflict.modality}`;
        }
      }

      // 3. Check equipment conflict
      if (available && equipmentId) {
        if (equipmentInMaintenance) {
          available = false;
          reason = 'Selected machine is in maintenance';
        } else {
          const eqConflict = existingBookings.find(
            (b) => b.startTime === slotTimeStr && b.equipment?.toString() === equipmentId
          );
          if (eqConflict) {
            available = false;
            reason = 'Machine booked at this slot';
          }
        }
      }

      // 4. Check staff availability and leave
      if (available && technicianId) {
        if (staffOnLeaveSet.has(technicianId)) {
          available = false;
          reason = 'Assigned technician is on approved leave';
        } else {
          const techConflict = existingBookings.find(
            (b) => b.startTime === slotTimeStr && b.assignedTechnician?.toString() === technicianId
          );
          if (techConflict) {
            available = false;
            reason = 'Technician is booked for another study';
          }
        }
      }

      if (available && radiologistId) {
        if (staffOnLeaveSet.has(radiologistId)) {
          available = false;
          reason = 'Assigned radiologist is on approved leave';
        } else {
          const radConflict = existingBookings.find(
            (b) => b.startTime === slotTimeStr && b.assignedRadiologist?.toString() === radiologistId
          );
          if (radConflict) {
            available = false;
            reason = 'Radiologist is booked for another study';
          }
        }
      }

      const bookedCountAtSlot = existingBookings.filter((b) => b.startTime === slotTimeStr).length;

      slots.push({
        time: slotTimeStr,
        endTime: slotEndStr,
        available,
        reason,
        bookedCount: bookedCountAtSlot,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        date: targetDate.toISOString().slice(0, 10),
        dayName,
        isClosed: false,
        isHoliday: false,
        operatingHours: {
          open: `${String(Math.floor(openTimeMinutes / 60)).padStart(2, '0')}:${String(openTimeMinutes % 60).padStart(2, '0')}`,
          close: `${String(Math.floor(closeTimeMinutes / 60)).padStart(2, '0')}:${String(closeTimeMinutes % 60).padStart(2, '0')}`,
        },
        duration: slotDuration,
        totalSlots: slots.length,
        availableSlotsCount: slots.filter((s) => s.available).length,
        slots,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 3.4 Book Imaging Appointment (Linked to Imaging Request with Resource Conflicts)
exports.bookAppointment = async (req, res, next) => {
  try {
    const {
      requestId,
      reportId,
      appointmentDate,
      startTime,
      endTime,
      duration,
      room = 'Imaging Suite 1',
      equipment,
      equipmentId,
      assignedTechnician,
      assignedRadiologist,
      schedulingNotes = '',
      preparationInstructions = '',
      priority,
    } = req.body;

    const targetReqId = requestId || reportId;
    if (!targetReqId) {
      return next(new ApiError(400, 'A valid imaging request reference is required to schedule an appointment'));
    }
    if (!appointmentDate || !startTime) {
      return next(new ApiError(400, 'Appointment date and start time are required'));
    }

    // Resolve RadiologyReport
    let report = null;
    if (mongoose.isValidObjectId(targetReqId)) {
      report = await RadiologyReport.findById(targetReqId);
    }
    if (!report) {
      report = await RadiologyReport.findOne({ requestId: targetReqId });
    }
    if (!report) {
      return next(new ApiError(404, 'Imaging referral request not found in hospital system'));
    }

    // Prevent scheduling completed, cancelled, or verified studies
    if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released', 'Cancelled', 'Rejected'].includes(report.status)) {
      return next(new ApiError(400, `Cannot schedule an appointment for study with status "${report.status}"`));
    }

    // Prevent duplicate active appointment for the same request
    const existingActiveAppt = await RadiologyAppointment.findOne({
      request: report._id,
      status: { $in: ['Pending Confirmation', 'Confirmed', 'Checked In', 'In Progress'] },
    });
    if (existingActiveAppt) {
      return next(
        new ApiError(
          409,
          `An active appointment (${existingActiveAppt.appointmentId}) is already booked for this request. Please reschedule or cancel the existing appointment.`
        )
      );
    }

    const apptDate = new Date(appointmentDate);
    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);
    if (apptDate < todayMidnight) {
      return next(new ApiError(400, 'Cannot book an appointment for a past date'));
    }

    const hospitalId = req.user?.hospital || req.user?.hospitalId || report.hospital || null;
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode || report.hospitalBranch || 'MAIN-01';

    // Verify operating hours and holidays from HospitalSetting
    if (hospitalId) {
      const hospital = await HospitalSetting.findById(hospitalId).lean();
      if (hospital?.holidays?.length) {
        const dateStr = apptDate.toISOString().slice(0, 10);
        const isHoliday = hospital.holidays.find((h) => h.date === dateStr);
        if (isHoliday) {
          return next(new ApiError(400, `Hospital is closed on ${dateStr} due to holiday: ${isHoliday.name}`));
        }
      }
      if (hospital?.operatingHours?.length) {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const dayName = days[apptDate.getDay()];
        const dayHours = hospital.operatingHours.find((h) => h.day?.toLowerCase() === dayName.toLowerCase());
        if (dayHours?.isClosed) {
          return next(new ApiError(400, `The radiology department is closed on ${dayName}s`));
        }
      }
    }

    const dayStart = new Date(apptDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(apptDate);
    dayEnd.setHours(23, 59, 59, 999);

    const effectiveRoom = (room || 'Imaging Suite 1').trim();
    const effectiveEquip = equipment || equipmentId || null;

    // 1. Room Double-Booking Check
    const roomConflict = await RadiologyAppointment.findOne({
      appointmentDate: { $gte: dayStart, $lte: dayEnd },
      startTime,
      room: effectiveRoom,
      status: { $nin: ['Cancelled', 'No Show', 'Rescheduled'] },
    });
    if (roomConflict) {
      return next(new ApiError(409, `Room "${effectiveRoom}" is already booked at ${startTime} on this date`));
    }

    // 2. Equipment Availability & Conflict Check
    let equipmentName = '';
    if (effectiveEquip) {
      const eqDoc = await RadiologyEquipment.findById(effectiveEquip);
      if (eqDoc) {
        equipmentName = eqDoc.name;
        if (eqDoc.status === 'Maintenance' || eqDoc.status === 'Out of Service') {
          return next(new ApiError(400, `Equipment "${eqDoc.name}" is currently ${eqDoc.status}`));
        }
      }
      const eqConflict = await RadiologyAppointment.findOne({
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        startTime,
        equipment: effectiveEquip,
        status: { $nin: ['Cancelled', 'No Show', 'Rescheduled'] },
      });
      if (eqConflict) {
        return next(new ApiError(409, `Equipment "${equipmentName || 'Machine'}" is already booked at ${startTime} on this date`));
      }
    }

    // 3. Staff Leaves & Overlapping Booking Check
    const staffToCheck = [assignedTechnician, assignedRadiologist].filter(Boolean);
    if (staffToCheck.length > 0) {
      const staffOnLeave = await Leave.findOne({
        doctor: { $in: staffToCheck },
        status: 'Approved',
        startDate: { $lte: dayEnd },
        endDate: { $gte: dayStart },
      }).populate('doctor', 'firstName lastName');

      if (staffOnLeave) {
        const staffName = staffOnLeave.doctor ? `${staffOnLeave.doctor.firstName} ${staffOnLeave.doctor.lastName}` : 'Selected staff';
        return next(new ApiError(409, `${staffName} is on approved leave (${staffOnLeave.leaveType}) on this date`));
      }
    }

    if (assignedTechnician) {
      const techConflict = await RadiologyAppointment.findOne({
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        startTime,
        assignedTechnician,
        status: { $nin: ['Cancelled', 'No Show', 'Rescheduled'] },
      });
      if (techConflict) {
        return next(new ApiError(409, `The assigned technician is already booked for an imaging study at ${startTime}`));
      }
    }

    if (assignedRadiologist) {
      const radConflict = await RadiologyAppointment.findOne({
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        startTime,
        assignedRadiologist,
        status: { $nin: ['Cancelled', 'No Show', 'Rescheduled'] },
      });
      if (radConflict) {
        return next(new ApiError(409, `The assigned radiologist is already booked for an imaging study at ${startTime}`));
      }
    }

    const durationMinutes = parseInt(duration, 10) || getDurationMinutes(report.modality);
    const calculatedEndTime = endTime || addMinutesToTime(startTime, durationMinutes);

    const count = await RadiologyAppointment.countDocuments();
    const appointmentId = `APT-RAD-${new Date().getFullYear()}-${1000 + count + 1}`;

    const newAppointment = await RadiologyAppointment.create({
      appointmentId,
      request: report._id,
      requestId: report.requestId,
      patient: report.patient,
      patientId: report.patientId,
      patientName: report.patientName,
      doctor: report.doctor,
      doctorName: report.doctorName,
      hospital: hospitalId,
      hospitalBranch: branchCode,
      modality: report.modality,
      procedure: report.examinationName || report.studyType,
      bodyPart: report.bodyPart || 'General',
      priority: priority || report.priority || 'Routine',
      appointmentDate: apptDate,
      startTime,
      endTime: calculatedEndTime,
      duration: durationMinutes,
      room: effectiveRoom,
      equipment: effectiveEquip,
      equipmentName,
      assignedTechnician: assignedTechnician || null,
      assignedRadiologist: assignedRadiologist || null,
      status: 'Confirmed',
      confirmationStatus: 'Confirmed',
      confirmedBy: req.user?._id,
      confirmedAt: new Date(),
      schedulingNotes: schedulingNotes.trim(),
      preparationInstructions: preparationInstructions.trim() || report.specialPreparationInstructions || '',
      history: [
        {
          action: 'APPOINTMENT_BOOKED',
          status: 'Confirmed',
          changedBy: req.user?._id,
          changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
          timestamp: new Date(),
          notes: `Appointment scheduled for ${apptDate.toLocaleDateString()} at ${startTime} in ${effectiveRoom}`,
        },
      ],
    });

    // Synchronize linked RadiologyReport
    report.scheduledDate = apptDate;
    report.scheduledTime = startTime;
    report.scheduledRoom = effectiveRoom;
    report.room = effectiveRoom;
    if (effectiveEquip) report.equipment = effectiveEquip;
    if (assignedTechnician) {
      report.assignedTechnician = assignedTechnician;
      report.assignedStaff = assignedTechnician;
    }
    if (assignedRadiologist) report.assignedRadiologist = assignedRadiologist;
    report.status = 'Scheduled';
    report.appointmentStatus = 'Scheduled';

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'Scheduled',
      action: 'APPOINTMENT_SCHEDULED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: `Appointment booked (${appointmentId}) for ${apptDate.toLocaleDateString()} at ${startTime}`,
    });
    await report.save();

    await recordAudit(req, 'BOOK_RADIOLOGY_APPOINTMENT', newAppointment._id, {
      appointmentId,
      requestId: report.requestId,
      date: apptDate,
      startTime,
      room: effectiveRoom,
    });

    // Dispatch in-app notification to patient and doctor
    try {
      await Notification.create({
        recipient: report.patient,
        title: 'Imaging Appointment Confirmed',
        message: `Your ${report.modality} (${report.examinationName}) is scheduled for ${apptDate.toLocaleDateString()} at ${startTime} in ${effectiveRoom}.`,
        type: 'radiology',
        relatedId: newAppointment._id,
      });
      if (report.doctor && String(report.doctor) !== String(req.user?._id)) {
        await Notification.create({
          recipient: report.doctor,
          title: 'Patient Imaging Appointment Booked',
          message: `Referral ${report.requestId} (${report.patientName}) scheduled for ${apptDate.toLocaleDateString()} at ${startTime}.`,
          type: 'radiology',
          relatedId: newAppointment._id,
        });
      }
    } catch (nErr) {
      logger.warn('Failed to dispatch appointment notification:', nErr.message);
    }

    const populated = await RadiologyAppointment.findById(newAppointment._id)
      .populate('request', 'requestId examinationName studyType modality priority status')
      .populate('patient', 'firstName lastName patientId phone email gender')
      .populate('doctor', 'firstName lastName specialization department')
      .populate('assignedTechnician', 'firstName lastName roleName email phone')
      .populate('assignedRadiologist', 'firstName lastName roleName email phone')
      .populate('equipment', 'name modality room status')
      .lean();

    res.status(201).json({
      success: true,
      message: 'Imaging appointment booked successfully',
      data: populated,
    });
  } catch (err) {
    next(err);
  }
};

// Backward-compatible handlers for legacy /schedules endpoint
exports.createSchedule = async (req, res, next) => {
  try {
    const {
      reportId,
      requestId,
      scheduledDate,
      scheduledTime,
      scheduledRoom,
      room,
      assignedStaff,
      equipment,
      preparationInstructions,
    } = req.body;

    const targetId = reportId || requestId;
    if (!targetId) {
      return next(new ApiError(400, 'Report / request reference is required'));
    }

    let report = null;
    if (mongoose.isValidObjectId(targetId)) {
      report = await RadiologyReport.findById(targetId);
    }
    if (!report) {
      report = await RadiologyReport.findOne({ requestId: targetId });
    }
    if (!report) {
      return next(new ApiError(404, 'Imaging request not found'));
    }

    let apptDate = scheduledDate ? new Date(scheduledDate) : null;
    let timeStr = '09:00';
    if (scheduledTime) {
      if (typeof scheduledTime === 'string' && scheduledTime.includes('T')) {
        const parsed = new Date(scheduledTime);
        if (!isNaN(parsed.getTime())) {
          if (!apptDate) apptDate = parsed;
          timeStr = `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
        }
      } else {
        timeStr = scheduledTime;
      }
    }
    if (!apptDate) apptDate = new Date();

    const effectiveRoom = (room || scheduledRoom || 'Suite CT-1').trim();
    const durationMinutes = getDurationMinutes(report.modality);
    const calculatedEndTime = addMinutesToTime(timeStr, durationMinutes);

    // Create or update RadiologyAppointment record
    const count = await RadiologyAppointment.countDocuments();
    const appointmentId = `APT-RAD-${new Date().getFullYear()}-${1000 + count + 1}`;

    const newAppointment = await RadiologyAppointment.create({
      appointmentId,
      request: report._id,
      requestId: report.requestId,
      patient: report.patient,
      patientId: report.patientId,
      patientName: report.patientName,
      doctor: report.doctor,
      doctorName: report.doctorName,
      hospital: report.hospital,
      hospitalBranch: report.hospitalBranch || 'MAIN-01',
      modality: report.modality,
      procedure: report.examinationName || report.studyType,
      bodyPart: report.bodyPart || 'General',
      priority: report.priority || 'Routine',
      appointmentDate: apptDate,
      startTime: timeStr,
      endTime: calculatedEndTime,
      duration: durationMinutes,
      room: effectiveRoom,
      equipment: equipment || null,
      assignedTechnician: assignedStaff || null,
      status: 'Confirmed',
      confirmationStatus: 'Confirmed',
      confirmedBy: req.user?._id,
      confirmedAt: new Date(),
      preparationInstructions: preparationInstructions || '',
      history: [
        {
          action: 'APPOINTMENT_BOOKED',
          status: 'Confirmed',
          changedBy: req.user?._id,
          changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
          timestamp: new Date(),
          notes: `Appointment scheduled via schedule API for ${apptDate.toLocaleDateString()} at ${timeStr}`,
        },
      ],
    });

    report.scheduledDate = apptDate;
    report.scheduledTime = timeStr;
    report.scheduledRoom = effectiveRoom;
    report.room = effectiveRoom;
    if (equipment) report.equipment = equipment;
    if (assignedStaff) {
      report.assignedStaff = assignedStaff;
      report.assignedTechnician = assignedStaff;
    }
    report.status = 'Scheduled';
    report.appointmentStatus = 'Scheduled';
    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'Scheduled',
      action: 'APPOINTMENT_SCHEDULED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: `Appointment scheduled: ${appointmentId}`,
    });
    await report.save();

    await recordAudit(req, 'CREATE_SCHEDULE', report._id, { appointmentId, room: effectiveRoom, scheduledTime: timeStr });

    res.status(200).json({
      success: true,
      message: 'Appointment scheduled successfully',
      data: report,
      appointment: newAppointment,
    });
  } catch (err) {
    next(err);
  }
};
exports.getSchedules = exports.getAppointments;

// 3.5 Get Single Appointment Details with Full Audit History
exports.getAppointmentById = async (req, res, next) => {
  try {
    const appointment = await RadiologyAppointment.findById(req.params.id)
      .populate('request')
      .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth bloodGroup')
      .populate('doctor', 'firstName lastName specialization department email phone')
      .populate('assignedTechnician', 'firstName lastName roleName email phone')
      .populate('assignedRadiologist', 'firstName lastName roleName email phone')
      .populate('equipment', 'name modality room status manufacturer model')
      .populate('history.changedBy', 'firstName lastName roleName email')
      .lean();

    if (!appointment) {
      return next(new ApiError(404, 'Imaging appointment not found'));
    }

    res.status(200).json({ success: true, data: appointment });
  } catch (err) {
    next(err);
  }
};

// 3.6 Confirm Appointment
exports.confirmAppointment = async (req, res, next) => {
  try {
    const appointment = await RadiologyAppointment.findById(req.params.id);
    if (!appointment) return next(new ApiError(404, 'Appointment not found'));

    appointment.status = 'Confirmed';
    appointment.confirmationStatus = 'Confirmed';
    appointment.confirmedBy = req.user?._id;
    appointment.confirmedAt = new Date();

    appointment.history.push({
      action: 'APPOINTMENT_CONFIRMED',
      status: 'Confirmed',
      changedBy: req.user?._id,
      changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
      timestamp: new Date(),
      notes: req.body.notes || 'Appointment confirmed by radiology desk',
    });

    await appointment.save();
    await recordAudit(req, 'CONFIRM_APPOINTMENT', appointment._id, { appointmentId: appointment.appointmentId });

    res.status(200).json({ success: true, message: 'Appointment confirmed successfully', data: appointment });
  } catch (err) {
    next(err);
  }
};

// 3.7 Check In Patient
exports.checkInAppointment = async (req, res, next) => {
  try {
    const appointment = await RadiologyAppointment.findById(req.params.id);
    if (!appointment) return next(new ApiError(404, 'Appointment not found'));

    appointment.status = 'Checked In';
    appointment.checkInTime = new Date();

    appointment.history.push({
      action: 'PATIENT_CHECKED_IN',
      status: 'Checked In',
      changedBy: req.user?._id,
      changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
      timestamp: new Date(),
      notes: req.body.notes || 'Patient arrived and checked in for scan',
    });

    await appointment.save();

    // Synchronize linked RadiologyReport status to Patient Ready
    await RadiologyReport.findByIdAndUpdate(appointment.request, {
      status: 'Patient Ready',
      $push: {
        activityHistory: {
          status: 'Patient Ready',
          action: 'PATIENT_ARRIVED',
          changedBy: req.user?._id,
          changedAt: new Date(),
          notes: 'Patient checked in at reception desk',
        },
      },
    });

    await recordAudit(req, 'CHECK_IN_APPOINTMENT', appointment._id, { appointmentId: appointment.appointmentId });

    res.status(200).json({ success: true, message: 'Patient checked in successfully', data: appointment });
  } catch (err) {
    next(err);
  }
};

// 3.8 Reschedule Appointment with Mandatory Reason & Lineage Preservation
exports.rescheduleAppointment = async (req, res, next) => {
  try {
    const {
      newDate,
      newTime,
      newEndTime,
      newRoom,
      room,
      newEquipment,
      newTechnician,
      newRadiologist,
      reason,
    } = req.body;

    if (!reason || !reason.trim()) {
      return next(new ApiError(400, 'A clinical or operational rescheduling reason is mandatory'));
    }
    if (!newDate || !newTime) {
      return next(new ApiError(400, 'New appointment date and time are required'));
    }

    let appointment = await RadiologyAppointment.findById(req.params.id);
    if (!appointment) {
      appointment = await RadiologyAppointment.findOne({ request: req.params.id });
    }
    if (!appointment) {
      return next(new ApiError(404, 'Imaging appointment not found'));
    }

    if (appointment.status === 'Completed') {
      return next(new ApiError(400, 'Cannot reschedule an appointment that has already been completed'));
    }

    const apptDate = new Date(newDate);
    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);
    if (apptDate < todayMidnight) {
      return next(new ApiError(400, 'Cannot reschedule an appointment to a past date'));
    }

    const dayStart = new Date(apptDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(apptDate);
    dayEnd.setHours(23, 59, 59, 999);

    const effectiveRoom = (newRoom || room || appointment.room).trim();

    // Check room conflicts for new slot
    const roomConflict = await RadiologyAppointment.findOne({
      _id: { $ne: appointment._id },
      appointmentDate: { $gte: dayStart, $lte: dayEnd },
      startTime: newTime,
      room: effectiveRoom,
      status: { $nin: ['Cancelled', 'No Show', 'Rescheduled'] },
    });
    if (roomConflict) {
      return next(new ApiError(409, `Room "${effectiveRoom}" is already booked at ${newTime} on this date`));
    }

    // Preserve previous details in history
    const prevDate = appointment.appointmentDate;
    const prevTime = appointment.startTime;
    const prevRoom = appointment.room;

    appointment.appointmentDate = apptDate;
    appointment.startTime = newTime;
    appointment.endTime = newEndTime || addMinutesToTime(newTime, appointment.duration || 30);
    appointment.room = effectiveRoom;
    if (newEquipment) appointment.equipment = newEquipment;
    if (newTechnician) appointment.assignedTechnician = newTechnician;
    if (newRadiologist) appointment.assignedRadiologist = newRadiologist;
    appointment.status = 'Confirmed';
    appointment.rescheduleReason = reason.trim();
    appointment.rescheduledBy = req.user?._id;
    appointment.rescheduledAt = new Date();

    appointment.history.push({
      action: 'APPOINTMENT_RESCHEDULED',
      status: 'Confirmed',
      changedBy: req.user?._id,
      changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
      timestamp: new Date(),
      reason: reason.trim(),
      notes: `Rescheduled from ${prevDate?.toLocaleDateString()} ${prevTime} (${prevRoom}) to ${apptDate.toLocaleDateString()} ${newTime} (${effectiveRoom}). Reason: ${reason.trim()}`,
    });

    await appointment.save();

    // Update linked RadiologyReport
    await RadiologyReport.findByIdAndUpdate(appointment.request, {
      scheduledDate: apptDate,
      scheduledTime: newTime,
      scheduledRoom: effectiveRoom,
      room: effectiveRoom,
      status: 'Scheduled',
      $push: {
        activityHistory: {
          status: 'Scheduled',
          action: 'APPOINTMENT_RESCHEDULED',
          changedBy: req.user?._id,
          changedAt: new Date(),
          notes: `Rescheduled to ${apptDate.toLocaleDateString()} at ${newTime}: ${reason.trim()}`,
        },
      },
    });

    await recordAudit(req, 'RESCHEDULE_APPOINTMENT', appointment._id, {
      appointmentId: appointment.appointmentId,
      newDate: apptDate,
      newTime,
      reason: reason.trim(),
    });

    try {
      await Notification.create({
        recipient: appointment.patient,
        title: 'Imaging Appointment Rescheduled',
        message: `Your ${appointment.modality} study has been rescheduled to ${apptDate.toLocaleDateString()} at ${newTime}.`,
        type: 'radiology',
        relatedId: appointment._id,
      });
    } catch (nErr) {
      // non-blocking
    }

    const updated = await RadiologyAppointment.findById(appointment._id)
      .populate('patient', 'firstName lastName patientId')
      .populate('doctor', 'firstName lastName')
      .populate('assignedTechnician', 'firstName lastName roleName')
      .populate('assignedRadiologist', 'firstName lastName roleName')
      .lean();

    res.status(200).json({ success: true, message: 'Appointment rescheduled successfully', data: updated });
  } catch (err) {
    next(err);
  }
};

exports.updateSchedule = async (req, res, next) => {
  try {
    const id = req.params.id;
    let report = await RadiologyReport.findById(id);
    let appointment = null;
    if (report) {
      appointment = await RadiologyAppointment.findOne({ request: report._id, status: { $ne: 'Cancelled' } });
    } else {
      appointment = await RadiologyAppointment.findById(id);
      if (appointment) {
        report = await RadiologyReport.findById(appointment.request);
      }
    }

    if (!report && !appointment) {
      return next(new ApiError(404, 'Schedule / study record not found'));
    }

    const { scheduledDate, scheduledTime, room, scheduledRoom, rescheduleReason, reason, assignedStaff } = req.body;
    let newDate = scheduledDate ? new Date(scheduledDate) : null;
    let newTime = null;
    if (scheduledTime) {
      if (typeof scheduledTime === 'string' && scheduledTime.includes('T')) {
        const parsed = new Date(scheduledTime);
        if (!isNaN(parsed.getTime())) {
          if (!newDate) newDate = parsed;
          newTime = `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
        }
      } else {
        newTime = scheduledTime;
      }
    }

    const effectiveRoom = (room || scheduledRoom || (report ? report.scheduledRoom : '') || (appointment ? appointment.room : '')).trim();
    const effectiveReason = (rescheduleReason || reason || 'Schedule updated').trim();

    if (report) {
      if (newDate) report.scheduledDate = newDate;
      if (newTime) report.scheduledTime = newTime;
      if (effectiveRoom) {
        report.scheduledRoom = effectiveRoom;
        report.room = effectiveRoom;
      }
      if (assignedStaff) {
        report.assignedStaff = assignedStaff;
        report.assignedTechnician = assignedStaff;
      }
      report.status = 'Scheduled';
      if (!report.activityHistory) report.activityHistory = [];
      report.activityHistory.push({
        status: 'Scheduled',
        action: 'SCHEDULE_UPDATED',
        changedBy: req.user?._id,
        changedAt: new Date(),
        notes: `Rescheduled to ${effectiveRoom} at ${newTime || report.scheduledTime}: ${effectiveReason}`,
      });
      await report.save();
    }

    if (appointment) {
      if (newDate) appointment.appointmentDate = newDate;
      if (newTime) appointment.startTime = newTime;
      if (effectiveRoom) appointment.room = effectiveRoom;
      appointment.rescheduleReason = effectiveReason;
      appointment.history.push({
        action: 'APPOINTMENT_RESCHEDULED',
        status: appointment.status,
        changedBy: req.user?._id,
        changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
        timestamp: new Date(),
        notes: `Updated to ${effectiveRoom}: ${effectiveReason}`,
      });
      await appointment.save();
    }

    res.status(200).json({
      success: true,
      message: 'Schedule updated successfully',
      data: report || appointment,
    });
  } catch (err) {
    next(err);
  }
};

// 3.9 Cancel Appointment (Mandatory Reason, Slot Release & Preservation in History)
exports.cancelAppointment = async (req, res, next) => {
  try {
    const { reason, cancellationReason } = req.body;
    const finalReason = (reason || cancellationReason || '').trim();

    if (!finalReason) {
      return next(new ApiError(400, 'A cancellation reason is required'));
    }

    let appointment = await RadiologyAppointment.findById(req.params.id);
    if (!appointment) {
      appointment = await RadiologyAppointment.findOne({ request: req.params.id });
    }
    if (!appointment) {
      return next(new ApiError(404, 'Imaging appointment not found'));
    }

    if (appointment.status === 'Completed') {
      return next(new ApiError(400, 'Cannot cancel an appointment that is already completed'));
    }

    const prevStatus = appointment.status;
    appointment.status = 'Cancelled';
    appointment.cancellationReason = finalReason;
    appointment.cancelledBy = req.user?._id;
    appointment.cancelledAt = new Date();

    appointment.history.push({
      action: 'APPOINTMENT_CANCELLED',
      status: 'Cancelled',
      changedBy: req.user?._id,
      changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
      timestamp: new Date(),
      reason: finalReason,
      notes: `Appointment cancelled by staff: ${finalReason}`,
    });

    await appointment.save();

    // Release slot & reset request back to Pending so it can be re-scheduled
    await RadiologyReport.findByIdAndUpdate(appointment.request, {
      status: 'Pending',
      scheduledDate: null,
      scheduledTime: '',
      scheduledRoom: '',
      $push: {
        activityHistory: {
          status: 'Pending',
          action: 'APPOINTMENT_CANCELLED',
          changedBy: req.user?._id,
          changedAt: new Date(),
          notes: `Appointment slot released: ${finalReason}`,
        },
      },
    });

    await recordAudit(req, 'CANCEL_APPOINTMENT', appointment._id, {
      appointmentId: appointment.appointmentId,
      from: prevStatus,
      reason: finalReason,
    });

    try {
      await Notification.create({
        recipient: appointment.patient,
        title: 'Imaging Appointment Cancelled',
        message: `Your appointment for ${appointment.procedure} was cancelled: ${finalReason}`,
        type: 'radiology',
        relatedId: appointment._id,
      });
    } catch (nErr) {
      // non-blocking
    }

    res.status(200).json({ success: true, message: 'Appointment cancelled and slot released', data: appointment });
  } catch (err) {
    next(err);
  }
};

// 3.10 Waiting List Management
exports.getWaitingList = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const filter = {
      $or: [{ status: 'Waiting List' }, { isWaitingList: true }],
    };
    if (hospitalId) filter.hospital = hospitalId;

    const waitingEntries = await RadiologyAppointment.find(filter)
      .populate('request', 'requestId examinationName studyType modality priority status clinicalIndication')
      .populate('patient', 'firstName lastName patientId phone email')
      .populate('doctor', 'firstName lastName specialization department')
      .sort({ createdAt: 1 })
      .lean();

    res.status(200).json({ success: true, data: waitingEntries });
  } catch (err) {
    next(err);
  }
};

exports.addToWaitingList = async (req, res, next) => {
  try {
    const {
      requestId,
      reportId,
      preferredDate,
      preferredTimeWindow,
      waitingListNotes,
      priority,
    } = req.body;

    const targetReqId = requestId || reportId;
    if (!targetReqId) return next(new ApiError(400, 'Imaging request reference is required'));

    let report = null;
    if (mongoose.isValidObjectId(targetReqId)) {
      report = await RadiologyReport.findById(targetReqId);
    }
    if (!report) {
      report = await RadiologyReport.findOne({ requestId: targetReqId });
    }
    if (!report) return next(new ApiError(404, 'Imaging referral request not found'));

    const count = await RadiologyAppointment.countDocuments();
    const appointmentId = `APT-WAIT-${new Date().getFullYear()}-${1000 + count + 1}`;

    const waitingEntry = await RadiologyAppointment.create({
      appointmentId,
      request: report._id,
      requestId: report.requestId,
      patient: report.patient,
      patientId: report.patientId,
      patientName: report.patientName,
      doctor: report.doctor,
      doctorName: report.doctorName,
      hospital: report.hospital,
      hospitalBranch: report.hospitalBranch || 'MAIN-01',
      modality: report.modality,
      procedure: report.examinationName || report.studyType,
      bodyPart: report.bodyPart || 'General',
      priority: priority || report.priority || 'Routine',
      appointmentDate: preferredDate ? new Date(preferredDate) : new Date(),
      startTime: 'Flexible',
      endTime: 'Flexible',
      duration: getDurationMinutes(report.modality),
      status: 'Waiting List',
      confirmationStatus: 'Pending',
      isWaitingList: true,
      preferredDate: preferredDate ? new Date(preferredDate) : null,
      preferredTimeWindow: preferredTimeWindow || 'Any Slot',
      waitingListNotes: waitingListNotes || '',
      history: [
        {
          action: 'ADDED_TO_WAITING_LIST',
          status: 'Waiting List',
          changedBy: req.user?._id,
          changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
          timestamp: new Date(),
          notes: `Added to waiting list for ${report.modality} (${report.examinationName})`,
        },
      ],
    });

    await RadiologyReport.findByIdAndUpdate(report._id, {
      appointmentStatus: 'Waiting List',
      $push: {
        activityHistory: {
          status: report.status,
          action: 'WAITING_LIST_JOINED',
          changedBy: req.user?._id,
          changedAt: new Date(),
          notes: 'Referral placed on modality waiting list for next cancellation or opening slot',
        },
      },
    });

    await recordAudit(req, 'ADD_TO_WAITING_LIST', waitingEntry._id, {
      appointmentId,
      requestId: report.requestId,
    });

    res.status(201).json({ success: true, message: 'Request placed on waiting list', data: waitingEntry });
  } catch (err) {
    next(err);
  }
};

exports.offerWaitingListSlot = async (req, res, next) => {
  try {
    const { appointmentDate, startTime, endTime, room, assignedTechnician, assignedRadiologist } = req.body;
    const entry = await RadiologyAppointment.findById(req.params.id);
    if (!entry) return next(new ApiError(404, 'Waiting list entry not found'));

    if (!appointmentDate || !startTime) {
      return next(new ApiError(400, 'Appointment date and start time are required to book slot'));
    }

    const apptDate = new Date(appointmentDate);
    const duration = entry.duration || 30;
    const calculatedEnd = endTime || addMinutesToTime(startTime, duration);

    entry.appointmentDate = apptDate;
    entry.startTime = startTime;
    entry.endTime = calculatedEnd;
    entry.room = room || 'Imaging Suite 1';
    if (assignedTechnician) entry.assignedTechnician = assignedTechnician;
    if (assignedRadiologist) entry.assignedRadiologist = assignedRadiologist;
    entry.status = 'Confirmed';
    entry.confirmationStatus = 'Confirmed';
    entry.isWaitingList = false;

    entry.history.push({
      action: 'WAITING_LIST_SLOT_ASSIGNED',
      status: 'Confirmed',
      changedBy: req.user?._id,
      changedByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
      timestamp: new Date(),
      notes: `Slot offered and booked from waiting list for ${apptDate.toLocaleDateString()} at ${startTime}`,
    });

    await entry.save();

    await RadiologyReport.findByIdAndUpdate(entry.request, {
      scheduledDate: apptDate,
      scheduledTime: startTime,
      scheduledRoom: entry.room,
      room: entry.room,
      status: 'Scheduled',
      appointmentStatus: 'Scheduled',
      $push: {
        activityHistory: {
          status: 'Scheduled',
          action: 'APPOINTMENT_SCHEDULED_FROM_WAITLIST',
          changedBy: req.user?._id,
          changedAt: new Date(),
          notes: `Offered available opening slot: ${apptDate.toLocaleDateString()} at ${startTime}`,
        },
      },
    });

    res.status(200).json({ success: true, message: 'Slot confirmed from waiting list', data: entry });
  } catch (err) {
    next(err);
  }
};

// 3.11 Send Appointment Reminder
exports.sendAppointmentReminder = async (req, res, next) => {
  try {
    const appointment = await RadiologyAppointment.findById(req.params.id);
    if (!appointment) return next(new ApiError(404, 'Appointment not found'));

    appointment.reminderSent = true;
    appointment.reminderSentAt = new Date();
    appointment.reminders.push({
      channel: req.body.channel || 'in-app',
      sentAt: new Date(),
      status: 'DELIVERED',
      recipient: appointment.patientId || 'patient',
    });

    await appointment.save();

    try {
      await Notification.create({
        recipient: appointment.patient,
        title: 'Upcoming Imaging Appointment Reminder',
        message: `Reminder: Your ${appointment.modality} appointment is on ${appointment.appointmentDate?.toLocaleDateString()} at ${appointment.startTime} (${appointment.room}).`,
        type: 'radiology',
        relatedId: appointment._id,
      });
    } catch (nErr) {
      // non-blocking
    }

    res.status(200).json({ success: true, message: 'Appointment reminder dispatched', data: appointment });
  } catch (err) {
    next(err);
  }
};

// 3.12 Scheduling Analytics
exports.getSchedulingAnalytics = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const baseFilter = {};
    if (hospitalId) baseFilter.hospital = hospitalId;

    const now = new Date();
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

    // Trend: past 14 days
    const trendAggregation = await RadiologyAppointment.aggregate([
      {
        $match: {
          ...baseFilter,
          appointmentDate: { $gte: fourteenDaysAgo, $lte: now },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$appointmentDate' } },
          count: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // Modality breakdown
    const modalities = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'Fluoroscopy', 'PET-CT'];
    const modalityDistribution = await Promise.all(
      modalities.map(async (mod) => {
        const count = await RadiologyAppointment.countDocuments({
          ...baseFilter,
          modality: mod,
        });
        return { modality: mod, count };
      })
    );

    // Status breakdown
    const statuses = [
      'Confirmed',
      'Pending Confirmation',
      'Checked In',
      'In Progress',
      'Completed',
      'Rescheduled',
      'Cancelled',
      'No Show',
      'Waiting List',
    ];
    const statusDistribution = await Promise.all(
      statuses.map(async (st) => {
        const count = await RadiologyAppointment.countDocuments({
          ...baseFilter,
          status: st,
        });
        return { status: st, count };
      })
    );

    const total = await RadiologyAppointment.countDocuments(baseFilter);
    const cancelled = await RadiologyAppointment.countDocuments({ ...baseFilter, status: 'Cancelled' });
    const noShow = await RadiologyAppointment.countDocuments({ ...baseFilter, status: 'No Show' });
    const waiting = await RadiologyAppointment.countDocuments({
      ...baseFilter,
      $or: [{ status: 'Waiting List' }, { isWaitingList: true }],
    });

    res.status(200).json({
      success: true,
      data: {
        totalAppointments: total,
        cancellationRate: total > 0 ? Math.round((cancelled / total) * 100) : 0,
        noShowRate: total > 0 ? Math.round((noShow / total) * 100) : 0,
        waitingListCount: waiting,
        dailyTrend: trendAggregation.map((t) => ({ date: t._id, count: t.count, completed: t.completed, cancelled: t.cancelled })),
        modalityDistribution,
        statusDistribution,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 4. Patient Preparation
// ─────────────────────────────────────────────────────────────────
exports.getPreparations = async (req, res, next) => {
  try {
    const preparations = await RadiologyReport.find({
      status: { $in: ['Scheduled', 'Patient Ready'] },
    })
      .populate('patient', 'firstName lastName patientId gender dateOfBirth')
      .populate('doctor', 'firstName lastName')
      .populate('assignedStaff', 'firstName lastName')
      .sort({ scheduledDate: 1, scheduledTime: 1 })
      .lean();

    res.status(200).json({ success: true, data: preparations });
  } catch (err) {
    next(err);
  }
};

exports.updatePreparation = async (req, res, next) => {
  try {
    const { preparationStatus, preparationCompleted, preparationNotes, consentObtained, patientVerified, checklist } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Imaging request not found'));

    if (preparationStatus !== undefined) report.preparationStatus = preparationStatus;
    if (preparationCompleted !== undefined) report.preparationCompleted = preparationCompleted;
    if (preparationNotes !== undefined) report.preparationNotes = preparationNotes;
    if (consentObtained !== undefined) report.consentObtained = consentObtained;
    if (patientVerified !== undefined) report.patientVerified = patientVerified;
    if (checklist !== undefined) report.checklist = checklist;

    // If preparation is 'Ready' or preparationCompleted is true, transition status to 'Patient Ready'
    if ((preparationStatus === 'Ready' || preparationCompleted === true) && isValidTransition(report.status, 'Patient Ready')) {
      report.status = 'Patient Ready';
    }

    await report.save();
    await recordAudit(req, 'UPDATE_PREPARATION', report._id, { preparationStatus, preparationCompleted, consentObtained, patientVerified });

    res.status(200).json({ success: true, message: 'Preparation updated', data: report });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 5. Imaging Queue
// ─────────────────────────────────────────────────────────────────
exports.getQueue = async (req, res, next) => {
  try {
    const queue = await RadiologyReport.find({
      status: { $in: ['Patient Ready', 'In Queue', 'In Progress'] },
    })
      .populate('patient', 'firstName lastName patientId')
      .populate('assignedStaff', 'firstName lastName')
      .sort({ priority: -1, queueEnteredAt: 1 })
      .lean();

    // Add waiting time calculation
    const now = new Date();
    const enriched = queue.map((item, idx) => ({
      ...item,
      queuePosition: idx + 1,
      waitingMinutes: item.queueEnteredAt ? Math.floor((now - new Date(item.queueEnteredAt)) / 60000) : 0,
    }));

    res.status(200).json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
};

exports.updateQueueStatus = async (req, res, next) => {
  try {
    const { action } = req.body; // 'start', 'hold', 'complete'
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Queue item not found'));

    switch (action) {
      case 'enter':
        if (!isValidTransition(report.status, 'In Queue')) {
          return next(new ApiError(400, `Cannot enter queue from status "${report.status}"`));
        }
        report.status = 'In Queue';
        report.queueEnteredAt = new Date();
        break;
      case 'start':
        if (!isValidTransition(report.status, 'In Progress')) {
          return next(new ApiError(400, `Cannot start from status "${report.status}"`));
        }
        report.status = 'In Progress';
        report.queueStartedAt = new Date();
        report.studyStartedAt = new Date();
        report.performedBy = req.user._id;
        break;
      case 'hold':
        // Hold puts back to In Queue
        if (report.status !== 'In Progress') {
          return next(new ApiError(400, 'Can only hold a study that is In Progress'));
        }
        report.status = 'In Queue';
        break;
      case 'complete':
        if (report.status !== 'In Progress') {
          return next(new ApiError(400, 'Can only complete a study that is In Progress'));
        }
        report.status = 'Completed';
        report.queueCompletedAt = new Date();
        report.studyCompletedAt = new Date();
        break;
      default:
        return next(new ApiError(400, 'Invalid queue action. Use: enter, start, hold, complete'));
    }

    await report.save();
    await recordAudit(req, `QUEUE_${action.toUpperCase()}`, report._id, { action });

    res.status(200).json({ success: true, message: `Queue action "${action}" completed`, data: report });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 6. Study Processing & Tracking Worklist
// ─────────────────────────────────────────────────────────────────

// 6.1 Get 10 Dynamic Summary KPI Cards for Study Tracking
exports.getStudiesSummary = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();

    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (userRole === 'PATIENT') {
      baseFilter.patient = req.user._id;
    } else if (userRole === 'DOCTOR' && req.query.myStudiesOnly === 'true') {
      baseFilter.doctor = req.user._id;
    } else if (req.query.myAssignedOnly === 'true') {
      baseFilter.$or = [
        { assignedTechnician: req.user._id },
        { assignedRadiologist: req.user._id },
        { assignedStaff: req.user._id },
      ];
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      totalStudies,
      scheduledStudies,
      readyForImaging,
      checkedIn,
      inProgress,
      imagesAcquired,
      qualityCheckPending,
      completedStudies,
      onHoldCount,
      delayedCount,
      cancelledStudies,
    ] = await Promise.all([
      // Total tracking pipeline studies (non-draft)
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: {
          $in: [
            'Scheduled',
            'Ready for Imaging',
            'Patient Ready',
            'Checked In',
            'In Queue',
            'In Progress',
            'Images Acquired',
            'Quality Check Pending',
            'Completed',
            'On Hold',
            'Cancelled',
            'Report Draft',
            'Report Pending Verification',
            'Verified',
            'Released',
          ],
        },
      }),
      // Scheduled
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Scheduled' }),
      // Ready for Imaging
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Ready for Imaging', 'Patient Ready'] },
      }),
      // Checked In / In Queue
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Checked In', 'In Queue'] },
      }),
      // In Progress
      RadiologyReport.countDocuments({ ...baseFilter, status: 'In Progress' }),
      // Images Acquired
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Images Acquired' }),
      // Quality Check Pending
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Quality Check Pending' }),
      // Completed (includes completed acquisitions and reporting stages)
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'] },
      }),
      // Explicit On Hold
      RadiologyReport.countDocuments({
        ...baseFilter,
        $or: [{ status: 'On Hold' }, { onHold: true }],
      }),
      // Delayed Studies query (missed scheduled, >2hr acquisition, >24hr unverified)
      RadiologyReport.countDocuments({
        ...baseFilter,
        $or: [
          { status: 'Scheduled', scheduledDate: { $lt: todayStart } },
          { status: 'In Progress', studyStartedAt: { $lt: twoHoursAgo } },
          { status: 'Completed', studyCompletedAt: { $lt: twentyFourHoursAgo } },
          { isDelayed: true },
        ],
      }),
      // Cancelled
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Cancelled', 'Rejected'] },
      }),
    ]);

    // On Hold / Delayed combined card
    const onHoldOrDelayed = Math.max(onHoldCount, delayedCount, 0);

    res.status(200).json({
      success: true,
      data: {
        totalStudies,
        scheduledStudies,
        readyForImaging,
        checkedIn,
        inProgress,
        imagesAcquired,
        qualityCheckPending,
        completedStudies,
        onHoldOrDelayed,
        cancelledStudies,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 6.2 Get Studies Worklist with Search, Multi-Criteria Filters, Pagination & Delay Analysis
exports.getStudies = async (req, res, next) => {
  try {
    const {
      search,
      cardFilter,
      stageFilter,
      modality,
      procedure,
      priority,
      status,
      technician,
      radiologist,
      branch,
      date,
      startDate,
      endDate,
      myAssignedOnly,
      urgentOnly,
      onHoldOnly,
      delayedOnly,
      page = 1,
      limit = 25,
      sort = '-updatedAt',
    } = req.query;

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const userRole = (req.user?.roleName || req.user?.role?.name || '').toUpperCase();

    const baseFilter = {};
    if (hospitalId) {
      baseFilter.hospital = hospitalId;
    }
    if (userRole === 'PATIENT') {
      baseFilter.patient = req.user._id;
    } else if (userRole === 'DOCTOR' && req.query.myStudiesOnly === 'true') {
      baseFilter.doctor = req.user._id;
    } else if (myAssignedOnly === 'true') {
      baseFilter.$or = [
        { assignedTechnician: req.user._id },
        { assignedRadiologist: req.user._id },
        { assignedStaff: req.user._id },
      ];
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Compute dynamic 10 summary cards
    const [
      totalStudies,
      scheduledStudies,
      readyForImaging,
      checkedIn,
      inProgress,
      imagesAcquired,
      qualityCheckPending,
      completedStudies,
      onHoldCount,
      delayedCount,
      cancelledStudies,
    ] = await Promise.all([
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: {
          $in: [
            'Scheduled',
            'Ready for Imaging',
            'Patient Ready',
            'Checked In',
            'In Queue',
            'In Progress',
            'Images Acquired',
            'Quality Check Pending',
            'Completed',
            'On Hold',
            'Cancelled',
            'Report Draft',
            'Report Pending Verification',
            'Verified',
            'Released',
          ],
        },
      }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Scheduled' }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Ready for Imaging', 'Patient Ready'] },
      }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Checked In', 'In Queue'] },
      }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'In Progress' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Images Acquired' }),
      RadiologyReport.countDocuments({ ...baseFilter, status: 'Quality Check Pending' }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'] },
      }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        $or: [{ status: 'On Hold' }, { onHold: true }],
      }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        $or: [
          { status: 'Scheduled', scheduledDate: { $lt: todayStart } },
          { status: 'In Progress', studyStartedAt: { $lt: twoHoursAgo } },
          { status: 'Completed', studyCompletedAt: { $lt: twentyFourHoursAgo } },
          { isDelayed: true },
        ],
      }),
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Cancelled', 'Rejected'] },
      }),
    ]);

    const summary = {
      totalStudies,
      scheduledStudies,
      readyForImaging,
      checkedIn,
      inProgress,
      imagesAcquired,
      qualityCheckPending,
      completedStudies,
      onHoldOrDelayed: Math.max(onHoldCount, delayedCount, 0),
      cancelledStudies,
    };

    // Filter building
    const filter = { ...baseFilter };

    // Default: if no specific status or cardFilter is specified, show tracking worklist studies
    if (!status && !cardFilter && !stageFilter) {
      filter.status = {
        $in: [
          'Scheduled',
          'Ready for Imaging',
          'Patient Ready',
          'Checked In',
          'In Queue',
          'In Progress',
          'Images Acquired',
          'Quality Check Pending',
          'Completed',
          'On Hold',
        ],
      };
    }

    // Apply quick summary card filter
    if (cardFilter) {
      if (cardFilter === 'scheduled') {
        filter.status = 'Scheduled';
      } else if (cardFilter === 'ready') {
        filter.status = { $in: ['Ready for Imaging', 'Patient Ready'] };
      } else if (cardFilter === 'checkedIn') {
        filter.status = { $in: ['Checked In', 'In Queue'] };
      } else if (cardFilter === 'inProgress') {
        filter.status = 'In Progress';
      } else if (cardFilter === 'imagesAcquired') {
        filter.status = 'Images Acquired';
      } else if (cardFilter === 'qualityCheck') {
        filter.status = 'Quality Check Pending';
      } else if (cardFilter === 'completed') {
        filter.status = { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'] };
      } else if (cardFilter === 'onHoldOrDelayed') {
        filter.$or = [
          { status: 'On Hold' },
          { onHold: true },
          { status: 'Scheduled', scheduledDate: { $lt: todayStart } },
          { status: 'In Progress', studyStartedAt: { $lt: twoHoursAgo } },
          { status: 'Completed', studyCompletedAt: { $lt: twentyFourHoursAgo } },
          { isDelayed: true },
        ];
      } else if (cardFilter === 'cancelled') {
        filter.status = { $in: ['Cancelled', 'Rejected'] };
      }
    }

    // Apply legacy stage filter for UI tab switching
    if (stageFilter && stageFilter !== 'all') {
      if (stageFilter === 'waiting') {
        filter.status = { $in: ['Scheduled', 'Ready for Imaging', 'Patient Ready', 'Checked In', 'In Queue', 'Pending'] };
      } else if (stageFilter === 'in_progress') {
        filter.status = { $in: ['In Progress', 'Images Acquired', 'Quality Check Pending', 'Scanning'] };
      } else if (stageFilter === 'completed') {
        filter.status = { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Verified'] };
      } else if (stageFilter === 'on_hold') {
        filter.$or = [{ status: 'On Hold' }, { onHold: true }];
      }
    }

    // Specific filters
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (modality && modality !== 'all') {
      filter.modality = modality;
    }
    if (procedure) {
      filter.examinationName = { $regex: procedure, $options: 'i' };
    }
    if (priority && priority !== 'all') {
      filter.priority = { $regex: `^${priority}$`, $options: 'i' };
    }
    if (technician && technician !== 'all') {
      filter.assignedTechnician = technician;
    }
    if (radiologist && radiologist !== 'all') {
      filter.assignedRadiologist = radiologist;
    }
    if (branch && branch !== 'all') {
      filter.hospitalBranch = branch;
    }
    if (urgentOnly === 'true') {
      filter.priority = { $in: ['STAT', 'Urgent', 'Emergency', 'urgent', 'emergency', 'stat'] };
    }
    if (onHoldOnly === 'true') {
      filter.$or = [{ status: 'On Hold' }, { onHold: true }];
    }

    if (date) {
      const d = new Date(date);
      d.setHours(0, 0, 0, 0);
      filter.scheduledDate = { $gte: d, $lt: new Date(d.getTime() + 86400000) };
    } else if (startDate || endDate) {
      filter.scheduledDate = filter.scheduledDate || {};
      if (startDate) {
        const s = new Date(startDate);
        s.setHours(0, 0, 0, 0);
        filter.scheduledDate.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filter.scheduledDate.$lte = e;
      }
    }

    // Text search condition
    if (search && search.trim()) {
      const sRegex = { $regex: search.trim(), $options: 'i' };
      const searchConditions = [
        { requestId: sRegex },
        { studyId: sRegex },
        { accessionNumber: sRegex },
        { patientName: sRegex },
        { patientId: sRegex },
        { examinationName: sRegex },
        { studyType: sRegex },
        { bodyPart: sRegex },
        { room: sRegex },
        { doctorName: sRegex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    // Sorting
    let sortObj = { updatedAt: -1 };
    if (sort) {
      if (sort === '-createdAt') sortObj = { createdAt: -1 };
      else if (sort === 'createdAt') sortObj = { createdAt: 1 };
      else if (sort === '-scheduledDate') sortObj = { scheduledDate: -1, scheduledTime: -1 };
      else if (sort === 'scheduledDate') sortObj = { scheduledDate: 1, scheduledTime: 1 };
      else if (sort === 'patientName') sortObj = { patientName: 1 };
      else if (sort === '-priority') sortObj = { priority: -1 };
      else if (sort === 'status') sortObj = { status: 1 };
    }

    const effectiveLimit = parseInt(limit, 10) || 25;
    const skip = (Math.max(1, parseInt(page, 10)) - 1) * effectiveLimit;

    const [studies, total] = await Promise.all([
      RadiologyReport.find(filter)
        .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth bloodGroup')
        .populate('doctor', 'firstName lastName specialization department phone email')
        .populate('assignedTechnician', 'firstName lastName roleName email phone')
        .populate('assignedRadiologist', 'firstName lastName roleName email phone')
        .populate('assignedStaff', 'firstName lastName roleName email phone')
        .populate('performedBy', 'firstName lastName roleName')
        .populate('equipment', 'name modality room status model manufacturer')
        .populate('appointment', 'appointmentId appointmentDate startTime endTime room status checkInTime')
        .populate('activityHistory.changedBy', 'firstName lastName roleName')
        .sort(sortObj)
        .skip(skip)
        .limit(effectiveLimit)
        .lean(),
      RadiologyReport.countDocuments(filter),
    ]);

    // Decorate each study with dynamic delay analysis & delayReason
    const decoratedStudies = studies.map((s) => {
      let isDelayed = s.isDelayed || false;
      let delayReason = s.delayReason || '';
      let delaySeverity = s.delaySeverity || '';

      if (s.status === 'Scheduled' && s.scheduledDate && new Date(s.scheduledDate) < todayStart) {
        isDelayed = true;
        delayReason = 'Missed Scheduled Appointment Slot';
        delaySeverity = 'high';
      } else if (s.status === 'In Progress' && s.studyStartedAt && new Date(s.studyStartedAt) < twoHoursAgo) {
        isDelayed = true;
        delayReason = 'Scan Acquisition Exceeding 2 Hours';
        delaySeverity = 'high';
      } else if (s.status === 'Completed' && s.studyCompletedAt && new Date(s.studyCompletedAt) < twentyFourHoursAgo && !s.verifiedAt) {
        isDelayed = true;
        delayReason = 'Reporting Turnaround Time Exceeding 24 Hours';
        delaySeverity = 'medium';
      } else if (s.onHold || s.status === 'On Hold') {
        isDelayed = true;
        delayReason = s.holdReason ? `On Hold: ${s.holdReason}` : 'Study Placed On Hold';
        delaySeverity = 'medium';
      }

      return {
        ...s,
        isDelayed,
        delayReason,
        delaySeverity,
      };
    });

    res.status(200).json({
      success: true,
      data: decoratedStudies,
      summary,
      pagination: {
        total,
        page: parseInt(page, 10),
        limit: effectiveLimit,
        pages: Math.ceil(total / effectiveLimit) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 6.3 Get Single Study Details By ID with Full Populate & Timeline
exports.getStudyById = async (req, res, next) => {
  try {
    const id = req.params.id;
    let study = null;
    if (mongoose.isValidObjectId(id)) {
      study = await RadiologyReport.findById(id)
        .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth bloodGroup address')
        .populate('doctor', 'firstName lastName specialization department email phone')
        .populate('assignedTechnician', 'firstName lastName roleName email phone')
        .populate('assignedRadiologist', 'firstName lastName roleName email phone')
        .populate('assignedStaff', 'firstName lastName roleName email phone')
        .populate('performedBy', 'firstName lastName roleName email phone')
        .populate('equipment', 'name modality room status model manufacturer lastMaintenanceDate')
        .populate('appointment')
        .populate('activityHistory.changedBy', 'firstName lastName roleName')
        .populate('studyNotesList.author', 'firstName lastName roleName')
        .populate('holdHistory.heldBy', 'firstName lastName roleName')
        .populate('holdHistory.resumedBy', 'firstName lastName roleName')
        .lean();
    }
    if (!study) {
      study = await RadiologyReport.findOne({ $or: [{ studyId: id }, { requestId: id }, { accessionNumber: id }] })
        .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth bloodGroup address')
        .populate('doctor', 'firstName lastName specialization department email phone')
        .populate('assignedTechnician', 'firstName lastName roleName email phone')
        .populate('assignedRadiologist', 'firstName lastName roleName email phone')
        .populate('assignedStaff', 'firstName lastName roleName email phone')
        .populate('performedBy', 'firstName lastName roleName email phone')
        .populate('equipment', 'name modality room status model manufacturer lastMaintenanceDate')
        .populate('appointment')
        .populate('activityHistory.changedBy', 'firstName lastName roleName')
        .lean();
    }

    if (!study) {
      return next(new ApiError(404, 'Imaging study not found'));
    }

    // Dynamic delay check
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    if (study.status === 'Scheduled' && study.scheduledDate && new Date(study.scheduledDate) < todayStart) {
      study.isDelayed = true;
      study.delayReason = 'Missed Scheduled Appointment Slot';
      study.delaySeverity = 'high';
    } else if (study.status === 'In Progress' && study.studyStartedAt && new Date(study.studyStartedAt) < twoHoursAgo) {
      study.isDelayed = true;
      study.delayReason = 'Scan Acquisition Exceeding 2 Hours';
      study.delaySeverity = 'high';
    } else if (study.status === 'Completed' && study.studyCompletedAt && new Date(study.studyCompletedAt) < twentyFourHoursAgo && !study.verifiedAt) {
      study.isDelayed = true;
      study.delayReason = 'Reporting Turnaround Time Exceeding 24 Hours';
      study.delaySeverity = 'medium';
    }

    res.status(200).json({ success: true, data: study });
  } catch (err) {
    next(err);
  }
};

// 6.4 Update Study Status with Transition Validation
exports.updateStudyStatus = async (req, res, next) => {
  try {
    const { status, reason, notes } = req.body;
    if (!status) {
      return next(new ApiError(400, 'Target study status is required'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    // Prevent changing cancelled study
    if (report.status === 'Cancelled' || report.status === 'Rejected') {
      return next(new ApiError(400, `Cannot update status of a cancelled or rejected study`));
    }

    if (!isValidTransition(report.status, status)) {
      return next(new ApiError(400, `Invalid status transition from "${report.status}" to "${status}"`));
    }

    // Require reason for cancellation or hold
    if ((status === 'Cancelled' || status === 'Rejected') && (!reason || !reason.trim())) {
      return next(new ApiError(400, 'A cancellation reason is required'));
    }
    if (status === 'On Hold' && (!reason || !reason.trim())) {
      return next(new ApiError(400, 'A reason is mandatory when placing a study on hold'));
    }

    const prevStatus = report.status;
    report.status = status;

    if (status === 'Cancelled') {
      report.cancelledAt = new Date();
      report.cancelledBy = req.user?._id;
      report.cancellationReason = reason.trim();
    } else if (status === 'On Hold') {
      report.onHold = true;
      report.holdReason = reason.trim();
      report.holdStartedAt = new Date();
      report.holdBy = req.user?._id;
      report.statusBeforeHold = prevStatus;
      if (!report.holdHistory) report.holdHistory = [];
      report.holdHistory.push({
        heldAt: new Date(),
        heldBy: req.user?._id,
        heldByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
        reason: reason.trim(),
      });
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status,
      action: 'STATUS_UPDATED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: notes || `Status changed from ${prevStatus} to ${status}`,
      reason: reason || '',
    });

    await report.save();
    await recordAudit(req, 'UPDATE_STUDY_STATUS', report._id, { from: prevStatus, to: status, reason });

    res.status(200).json({ success: true, message: `Status updated to ${status}`, data: report });
  } catch (err) {
    next(err);
  }
};

// 6.5 Start Study Acquisition Console
exports.startStudy = async (req, res, next) => {
  try {
    const {
      equipmentId,
      equipment,
      doseInfo,
      radiationDose,
      contrastBatch,
      contrastVolume,
      contrastDetails,
      notes,
      technicianNotes,
    } = req.body;

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    if (!isValidTransition(report.status, 'In Progress')) {
      return next(new ApiError(400, `Cannot start study from status "${report.status}"`));
    }

    report.status = 'In Progress';
    report.studyStartedAt = new Date();
    report.performedBy = req.user?._id;
    if (equipmentId || equipment) {
      report.equipment = equipmentId || equipment;
    }
    if (doseInfo || radiationDose) {
      report.radiationDose = doseInfo || radiationDose;
    }
    if (contrastBatch) report.contrastBatch = contrastBatch;
    if (contrastVolume) report.contrastVolume = contrastVolume;
    if (contrastDetails && !contrastBatch) report.contrastBatch = contrastDetails;

    const combinedNotes = notes || technicianNotes;
    if (combinedNotes) {
      report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + combinedNotes;
      if (technicianNotes) report.technicianNotes = technicianNotes;
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'In Progress',
      action: 'ACQUISITION_STARTED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: combinedNotes || 'Scanner acquisition initiated',
    });

    await report.save();
    await recordAudit(req, 'START_STUDY', report._id, {
      equipment: report.equipment,
      radiationDose: report.radiationDose,
      startedAt: report.studyStartedAt,
    });

    res.status(200).json({ success: true, message: 'Study acquisition started', data: report });
  } catch (err) {
    next(err);
  }
};

// 6.6 Mark Images Acquired (Raw Series & DICOM Count Logged)
exports.markImagesAcquired = async (req, res, next) => {
  try {
    const { seriesCount, imagesCount, accessionNumber, technicianNotes, notes } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    if (!['In Progress', 'Scheduled', 'Ready for Imaging', 'Checked In'].includes(report.status)) {
      return next(new ApiError(400, `Cannot mark images acquired from status "${report.status}"`));
    }

    report.status = 'Images Acquired';
    if (seriesCount) report.seriesCount = parseInt(seriesCount, 10) || 1;
    if (imagesCount) report.imagesCount = parseInt(imagesCount, 10) || 1;
    if (accessionNumber) report.accessionNumber = accessionNumber.trim();
    if (technicianNotes || notes) {
      report.technicianNotes = technicianNotes || notes;
      report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + (technicianNotes || notes);
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'Images Acquired',
      action: 'IMAGES_ACQUIRED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: `Captured ${report.imagesCount || 0} images across ${report.seriesCount || 0} series. Accession: ${report.accessionNumber || 'N/A'}`,
    });

    await report.save();
    await recordAudit(req, 'IMAGES_ACQUIRED', report._id, {
      accessionNumber: report.accessionNumber,
      seriesCount: report.seriesCount,
      imagesCount: report.imagesCount,
    });

    res.status(200).json({ success: true, message: 'Images acquired successfully', data: report });
  } catch (err) {
    next(err);
  }
};

// 6.7 Quality Check Verification
exports.updateQualityCheck = async (req, res, next) => {
  try {
    const { qualityCheckStatus, notes, qualityCheckNotes, transitionToCompleted } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    const qcStatus = qualityCheckStatus || 'Passed';
    report.qualityCheckStatus = qcStatus;
    report.qualityCheckedBy = req.user?._id;
    report.qualityCheckedAt = new Date();
    if (notes || qualityCheckNotes) {
      report.qualityCheckNotes = notes || qualityCheckNotes;
    }

    // If QC passed and auto-transition requested, advance to Completed
    if (qcStatus === 'Passed') {
      if (transitionToCompleted || report.status === 'Images Acquired') {
        report.status = 'Completed';
        report.studyCompletedAt = new Date();
      } else {
        report.status = 'Quality Check Pending';
      }
    } else if (qcStatus === 'Failed') {
      // Repeat scan required: move back to In Progress
      report.status = 'In Progress';
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: report.status,
      action: 'QUALITY_CHECK',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: `QC Result: ${qcStatus}. ${notes || qualityCheckNotes || ''}`,
    });

    await report.save();
    await recordAudit(req, 'QUALITY_CHECK', report._id, {
      qualityCheckStatus: qcStatus,
      newStatus: report.status,
    });

    res.status(200).json({ success: true, message: `Quality check updated: ${qcStatus}`, data: report });
  } catch (err) {
    next(err);
  }
};

// 6.8 Complete Study (Ready for Radiologist Interpretation & Report Draft)
exports.completeStudy = async (req, res, next) => {
  try {
    const { notes, technicianNotes, accessionNumber, seriesCount, imagesCount } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released', 'Cancelled'].includes(report.status)) {
      return next(new ApiError(400, `Study is already in status "${report.status}"`));
    }

    report.status = 'Completed';
    report.studyCompletedAt = new Date();
    report.queueCompletedAt = new Date();
    if (notes || technicianNotes) {
      report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + (notes || technicianNotes);
      if (technicianNotes) report.technicianNotes = technicianNotes;
    }
    if (accessionNumber) report.accessionNumber = accessionNumber.trim();
    if (seriesCount) report.seriesCount = parseInt(seriesCount, 10) || report.seriesCount || 1;
    if (imagesCount) report.imagesCount = parseInt(imagesCount, 10) || report.imagesCount || 1;

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'Completed',
      action: 'STUDY_COMPLETED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: technicianNotes || notes || 'Study acquisition completed and marked ready for radiologist reporting',
    });

    await report.save();
    await recordAudit(req, 'COMPLETE_STUDY', report._id, {
      accessionNumber: report.accessionNumber,
      seriesCount: report.seriesCount,
      imagesCount: report.imagesCount,
    });

    // Notify reading radiologist
    const notifyTarget = report.assignedRadiologist || report.assignedStaff;
    if (notifyTarget) {
      try {
        await Notification.create({
          recipient: notifyTarget,
          title: 'Imaging Study Completed – Report Needed',
          message: `Study ${report.requestId} (${report.examinationName}) is complete and ready for report draft.`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (notifErr) {
        logger.warn('Failed to dispatch study completed notification:', notifErr.message);
      }
    }

    res.status(200).json({ success: true, message: 'Study completed successfully', data: report });
  } catch (err) {
    next(err);
  }
};

// 6.9 Put Study On Hold (Mandatory Reason & Hold History)
exports.holdStudy = async (req, res, next) => {
  try {
    const { reason, notes } = req.body;
    const holdReason = (reason || notes || '').trim();

    if (!holdReason) {
      return next(new ApiError(400, 'A clinical or operational hold reason is mandatory'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    if (report.status === 'Cancelled' || report.status === 'Released') {
      return next(new ApiError(400, `Cannot put a ${report.status} study on hold`));
    }

    const prevStatus = report.status;
    report.onHold = true;
    report.holdReason = holdReason;
    report.holdStartedAt = new Date();
    report.holdBy = req.user?._id;
    report.statusBeforeHold = prevStatus;
    report.status = 'On Hold';

    if (!report.holdHistory) report.holdHistory = [];
    report.holdHistory.push({
      heldAt: new Date(),
      heldBy: req.user?._id,
      heldByName: `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim(),
      reason: holdReason,
    });

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: 'On Hold',
      action: 'STUDY_ON_HOLD',
      changedBy: req.user?._id,
      changedAt: new Date(),
      reason: holdReason,
      notes: `Placed on hold from status "${prevStatus}": ${holdReason}`,
    });

    await report.save();
    await recordAudit(req, 'HOLD_STUDY', report._id, { from: prevStatus, reason: holdReason });

    res.status(200).json({ success: true, message: 'Study placed on hold', data: report });
  } catch (err) {
    next(err);
  }
};

// 6.10 Resume Study from On Hold
exports.resumeStudy = async (req, res, next) => {
  try {
    const { notes } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    if (!report.onHold && report.status !== 'On Hold') {
      return next(new ApiError(400, 'Study is not currently on hold'));
    }

    const resumeStatus = report.statusBeforeHold || 'In Progress';
    report.onHold = false;
    report.status = resumeStatus;

    // Update latest holdHistory entry
    if (report.holdHistory?.length > 0) {
      const lastHold = report.holdHistory[report.holdHistory.length - 1];
      lastHold.resumedAt = new Date();
      lastHold.resumedBy = req.user?._id;
      lastHold.resumedByName = `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim();
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: resumeStatus,
      action: 'STUDY_RESUMED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: notes || `Resumed study to status "${resumeStatus}"`,
    });

    await report.save();
    await recordAudit(req, 'RESUME_STUDY', report._id, { resumedTo: resumeStatus });

    res.status(200).json({ success: true, message: `Study resumed to "${resumeStatus}"`, data: report });
  } catch (err) {
    next(err);
  }
};

// 6.11 Add Structured Study Operational Note
exports.addStudyNote = async (req, res, next) => {
  try {
    const { note, category = 'General' } = req.body;
    if (!note || !note.trim()) {
      return next(new ApiError(400, 'Note text is required'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    const authorName = `${req.user?.firstName || 'Staff'} ${req.user?.lastName || ''}`.trim();
    const authorRole = req.user?.roleName || req.user?.role?.name || 'RADIOLOGY_STAFF';

    if (!report.studyNotesList) report.studyNotesList = [];
    report.studyNotesList.push({
      note: note.trim(),
      author: req.user?._id,
      authorName,
      authorRole,
      category,
      createdAt: new Date(),
    });

    report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + `[${category}] ${authorName}: ${note.trim()}`;

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: report.status,
      action: 'NOTE_ADDED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: `[${category}] ${note.trim()}`,
    });

    await report.save();
    await recordAudit(req, 'ADD_STUDY_NOTE', report._id, { category, note: note.trim() });

    res.status(200).json({ success: true, message: 'Study note added', data: report });
  } catch (err) {
    next(err);
  }
};

// 6.12 Upload Secure Study Attachment
exports.uploadStudyAttachment = async (req, res, next) => {
  try {
    if (!req.file) {
      return next(new ApiError(400, 'No file uploaded or file rejected by security check'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    const fileUrl = `/uploads/documents/${req.file.filename}`;
    const newAttachment = {
      name: req.file.originalname,
      url: fileUrl,
      fileType: req.file.mimetype,
      size: req.file.size,
      uploadedAt: new Date(),
    };

    if (!report.attachments) report.attachments = [];
    report.attachments.push(newAttachment);

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: report.status,
      action: 'ATTACHMENT_UPLOADED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: `Uploaded attachment: ${req.file.originalname}`,
    });

    await report.save();
    await recordAudit(req, 'UPLOAD_STUDY_ATTACHMENT', report._id, {
      filename: req.file.filename,
      size: req.file.size,
    });

    res.status(200).json({
      success: true,
      message: 'Attachment uploaded successfully',
      data: {
        attachment: newAttachment,
        report,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 7. Diagnostic Reporting & Verification Workstation
// ─────────────────────────────────────────────────────────────────

/**
 * 10 Database-Driven Summary KPI Cards for Reports & Verification Dashboard
 */
exports.getReportsSummary = async (req, res, next) => {
  try {
    const baseFilter = {};
    const hospitalId = req.user?.hospital || req.user?.hospitalId;
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode;
    if (hospitalId) baseFilter.hospital = hospitalId;
    if (branchCode && branchCode !== 'all') baseFilter.hospitalBranch = branchCode;

    const [
      totalReports,
      pendingDraft,
      draftReports,
      pendingVerification,
      underReview,
      verifiedReports,
      readyForRelease,
      releasedReports,
      rejectedReturned,
      criticalFindings,
    ] = await Promise.all([
      // 1. Total Imaging Reports
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: {
          $in: [
            'Completed',
            'Report Draft',
            'Draft',
            'Pending Verification',
            'Report Pending Verification',
            'Under Review',
            'Verified',
            'Ready for Release',
            'Released',
            'Returned for Correction',
            'Returned',
            'Amended',
          ],
        },
      }),
      // 2. Pending Draft (Completed acquisition awaiting report drafting)
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: 'Completed',
        $or: [
          { findings: { $in: ['', null] } },
          { reportDraft: { $in: ['', null] } },
        ],
      }),
      // 3. Draft Reports
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Draft', 'Report Draft'] },
      }),
      // 4. Pending Verification
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Pending Verification', 'Report Pending Verification'] },
      }),
      // 5. Under Review
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: 'Under Review',
      }),
      // 6. Verified Reports
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: 'Verified',
      }),
      // 7. Ready for Release (Verified but not yet released to EMR/Patient)
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Ready for Release', 'Verified'] },
        isReleased: { $ne: true },
      }),
      // 8. Released Reports
      RadiologyReport.countDocuments({
        ...baseFilter,
        isReleased: true,
      }),
      // 9. Rejected / Returned Reports
      RadiologyReport.countDocuments({
        ...baseFilter,
        status: { $in: ['Returned for Correction', 'Returned', 'Rejected'] },
      }),
      // 10. Critical / Urgent Findings
      RadiologyReport.countDocuments({
        ...baseFilter,
        isCritical: true,
      }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalReports,
        pendingDraft,
        draftReports,
        pendingVerification,
        underReview,
        verifiedReports,
        readyForRelease,
        releasedReports,
        rejectedReturned,
        criticalFindings,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Studies completed awaiting report creation
 */
exports.getReportsPending = async (req, res, next) => {
  try {
    const filter = {
      status: { $in: ['Completed', 'Report Draft', 'Draft', 'Returned for Correction', 'Returned'] },
    };
    const hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (hospitalId) filter.hospital = hospitalId;

    const reports = await RadiologyReport.find(filter)
      .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth')
      .populate('doctor', 'firstName lastName department')
      .populate('performedBy', 'firstName lastName')
      .populate('assignedRadiologist', 'firstName lastName')
      .populate('reportingRadiologist', 'firstName lastName')
      .sort({ updatedAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

/**
 * Report Verification Queue
 */
exports.getVerificationQueue = async (req, res, next) => {
  try {
    const filter = {
      status: { $in: ['Report Pending Verification', 'Pending Verification', 'Under Review'] },
    };
    const hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (hospitalId) filter.hospital = hospitalId;

    const reports = await RadiologyReport.find(filter)
      .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth')
      .populate('doctor', 'firstName lastName department')
      .populate('reportSubmittedBy', 'firstName lastName')
      .populate('reportingRadiologist', 'firstName lastName')
      .sort({ reportSubmittedAt: 1, updatedAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
};

/**
 * Get Single Report By ID with complete details
 */
exports.getReportById = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id)
      .populate('patient', 'firstName lastName patientId email phone gender dateOfBirth bloodGroup address')
      .populate('doctor', 'firstName lastName email phone department specialization')
      .populate('equipment', 'name modality room status model')
      .populate('assignedRadiologist', 'firstName lastName email')
      .populate('assignedTechnician', 'firstName lastName email')
      .populate('reportingRadiologist', 'firstName lastName email')
      .populate('reportSubmittedBy', 'firstName lastName email')
      .populate('verifiedBy', 'firstName lastName email')
      .populate('releasedBy', 'firstName lastName email')
      .populate('returnedBy', 'firstName lastName email')
      .populate('criticalAcknowledgedBy', 'firstName lastName email')
      .populate('amendments.amendedBy', 'firstName lastName email')
      .populate('appointment');

    if (!report) return next(new ApiError(404, 'Radiology report not found'));

    res.status(200).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
};

/**
 * Create or Update Report Draft / Submit for Verification
 */
exports.submitReportEntry = async (req, res, next) => {
  try {
    const {
      findings,
      impression,
      technique,
      comparison,
      recommendations,
      reportDraft,
      comments,
      isDraft,
      isCritical,
      criticalSeverity,
      criticalCategory,
      criticalNotes,
      criticalPhysicianNotes,
      internalNotes,
    } = req.body;

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Report not found'));

    const allowedStatuses = [
      'Completed',
      'Report Draft',
      'Draft',
      'Returned for Correction',
      'Returned',
      'Under Review',
      'Report Pending Verification',
      'Pending Verification',
    ];
    if (!allowedStatuses.includes(report.status)) {
      return next(new ApiError(400, `Cannot enter report for study with status "${report.status}"`));
    }

    if (!isDraft) {
      if (!findings || !findings.trim()) {
        return next(new ApiError(400, 'Findings are required for report submission'));
      }
      if (!impression || !impression.trim()) {
        return next(new ApiError(400, 'Impression is required for report submission'));
      }
    }

    if (technique !== undefined) report.technique = technique.trim();
    if (comparison !== undefined) report.comparison = comparison.trim();
    if (findings !== undefined) report.findings = findings.trim();
    if (impression !== undefined) report.impression = impression.trim();
    if (recommendations !== undefined) report.recommendations = recommendations.trim();
    if (reportDraft !== undefined || comments !== undefined) report.reportDraft = reportDraft || comments || '';
    if (internalNotes !== undefined) report.internalNotes = internalNotes.trim();

    // Critical Findings handling
    if (isCritical !== undefined) {
      report.isCritical = !!isCritical;
      if (report.isCritical) {
        report.criticalSeverity = criticalSeverity || 'Abnormal';
        report.criticalCategory = criticalCategory || '';
        report.criticalNotes = criticalNotes || criticalPhysicianNotes || '';
        report.criticalPhysicianNotes = criticalPhysicianNotes || '';
        if (!report.criticalNotified) {
          report.criticalNotified = true;
          report.criticalNotifiedAt = new Date();
          // Dispatch high-priority STAT notification to ordering doctor
          if (report.doctor) {
            try {
              await Notification.create({
                recipient: report.doctor,
                title: 'CRITICAL / STAT RADIOLOGY ALERT',
                message: `STAT Finding on ${report.examinationName || 'Imaging'} for Patient ${report.patientName || report.patientId || 'Patient'}. Severity: ${report.criticalSeverity}. Notes: ${report.criticalNotes}`,
                type: 'radiology',
                priority: 'urgent',
                relatedId: report._id,
              });
            } catch (notifErr) {
              logger.warn('Critical finding notification error:', notifErr.message);
            }
          }
        }
      }
    }

    report.reportingRadiologist = req.user._id;
    const authorName = req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Radiologist';
    report.reportingRadiologistName = authorName;
    report.reportSubmittedBy = req.user._id;

    if (isDraft) {
      report.status = 'Report Draft';
    } else {
      report.status = 'Report Pending Verification';
      report.reportSubmittedAt = new Date();
    }

    await report.save();
    await recordAudit(req, isDraft ? 'SAVE_REPORT_DRAFT' : 'SUBMIT_REPORT', report._id, {
      isDraft,
      isCritical: report.isCritical,
      author: authorName,
    });

    if (!isDraft) {
      try {
        const reviewerId = report.assignedRadiologist || report.assignedStaff || req.user._id;
        await Notification.create({
          recipient: reviewerId,
          title: 'Report Pending Verification',
          message: `Report for ${report.requestId} (${report.examinationName}) has been submitted for review.`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (e) {}
    }

    res.status(200).json({
      success: true,
      message: isDraft ? 'Draft saved' : 'Report submitted for verification',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Start reviewing report in verification workstation
 */
exports.startReportReview = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Report not found'));

    if (!['Report Pending Verification', 'Pending Verification'].includes(report.status)) {
      return next(new ApiError(400, 'Report must be pending verification to start review'));
    }

    report.status = 'Under Review';
    await report.save();
    await recordAudit(req, 'START_REPORT_REVIEW', report._id, { reviewer: req.user.email });

    res.status(200).json({
      success: true,
      message: 'Report moved to Under Review',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Verify & Electronically Sign Diagnostic Report
 */
exports.verifyReport = async (req, res, next) => {
  try {
    const { verificationNotes, signOffNotes } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Report not found'));

    const pendingStatuses = ['Report Pending Verification', 'Pending Verification', 'Under Review'];
    if (!pendingStatuses.includes(report.status)) {
      return next(new ApiError(400, `Report must be pending verification or under review (current: ${report.status})`));
    }

    if (!report.findings || !report.findings.trim() || !report.impression || !report.impression.trim()) {
      return next(new ApiError(400, 'Report cannot be verified without diagnostic findings and impression'));
    }

    const reviewerName = req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Radiologist Reviewer';

    report.status = 'Verified';
    report.verifiedAt = new Date();
    report.verifiedBy = req.user._id;
    report.verifiedByName = reviewerName;
    report.verificationNotes = verificationNotes || signOffNotes || 'Electronically reviewed and verified by attending radiologist.';

    await report.save();
    await recordAudit(req, 'VERIFY_REPORT', report._id, {
      verifiedBy: req.user.email,
      reviewerName,
    });

    if (report.doctor) {
      try {
        await Notification.create({
          recipient: report.doctor,
          title: 'Radiology Report Verified',
          message: `Report for ${report.examinationName} (${report.requestId}) has been verified and is ready for release.`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (e) {}
    }

    res.status(200).json({
      success: true,
      message: 'Report verified successfully',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Return Report for Correction with mandatory reason
 */
exports.returnReport = async (req, res, next) => {
  try {
    const { returnReason } = req.body;

    if (!returnReason || !returnReason.trim()) {
      return next(new ApiError(400, 'Return reason is required'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Report not found'));

    const returnableStatuses = ['Report Pending Verification', 'Pending Verification', 'Under Review'];
    if (!returnableStatuses.includes(report.status)) {
      return next(new ApiError(400, 'Report must be pending verification or under review to return'));
    }

    const reviewerName = req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Reviewer';

    report.status = 'Returned for Correction';
    report.returnedAt = new Date();
    report.returnedBy = req.user._id;
    report.returnedByName = reviewerName;
    report.returnReason = returnReason.trim();

    await report.save();
    await recordAudit(req, 'RETURN_REPORT', report._id, { returnReason: returnReason.trim() });

    const recipient = report.reportSubmittedBy || report.reportingRadiologist || report.assignedRadiologist;
    if (recipient) {
      try {
        await Notification.create({
          recipient,
          title: 'Report Returned for Correction',
          message: `Report for ${report.requestId} (${report.examinationName}) returned for correction: ${returnReason}`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (e) {}
    }

    res.status(200).json({
      success: true,
      message: 'Report returned for correction',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Release Verified Diagnostic Report to EMR and Patient Portal
 */
exports.releaseReport = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Radiology report not found'));

    if (report.status !== 'Verified' && !report.verifiedAt) {
      return next(new ApiError(400, 'Only verified reports can be released to doctors and patients'));
    }

    const releaserName = req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Staff';

    report.status = 'Released';
    report.isReleased = true;
    report.releasedAt = new Date();
    report.releasedBy = req.user._id;
    report.releasedByName = releaserName;

    await report.save();
    await recordAudit(req, 'RELEASE_REPORT', report._id, { releasedBy: req.user._id, releaserName });

    if (report.doctor) {
      try {
        await Notification.create({
          recipient: report.doctor,
          title: 'Radiology Report Released',
          message: `Verified report for ${report.requestId} (${report.examinationName}) has been released to EMR.`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (e) {}
    }

    if (report.patient) {
      try {
        await Notification.create({
          recipient: report.patient,
          title: 'Your Imaging Report is Ready',
          message: `Your ${report.modality} report for ${report.examinationName} has been finalized and released.`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (e) {}
    }

    res.status(200).json({
      success: true,
      message: 'Report released successfully to patient and doctor',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Post-Release Clinical Amendment with Full Historical Version Tracking
 */
exports.amendReport = async (req, res, next) => {
  try {
    const {
      findings,
      impression,
      technique,
      comparison,
      recommendations,
      amendmentReason,
    } = req.body;

    if (!amendmentReason || !amendmentReason.trim()) {
      return next(new ApiError(400, 'Amendment reason is required'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Radiology report not found'));

    if (!report.verifiedAt && report.status !== 'Verified' && report.status !== 'Released') {
      return next(new ApiError(400, 'Only verified or released reports can be amended. Use draft edit for unverified reports.'));
    }

    const amendAuthor = req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Staff';

    // Archive current version into amendments array
    report.amendments.push({
      version: report.version || 1,
      amendedAt: new Date(),
      amendedBy: req.user._id,
      amendedByName: amendAuthor,
      previousFindings: report.findings || '',
      previousImpression: report.impression || '',
      previousTechnique: report.technique || '',
      previousComparison: report.comparison || '',
      previousRecommendations: report.recommendations || '',
      amendmentReason: amendmentReason.trim(),
    });

    report.version = (report.version || 1) + 1;

    if (technique !== undefined) report.technique = technique.trim();
    if (comparison !== undefined) report.comparison = comparison.trim();
    if (findings !== undefined) report.findings = findings.trim();
    if (impression !== undefined) report.impression = impression.trim();
    if (recommendations !== undefined) report.recommendations = recommendations.trim();

    // Reset status to pending verification so amendment gets verified
    report.status = 'Report Pending Verification';
    report.isReleased = false;

    await report.save();
    await recordAudit(req, 'AMEND_REPORT', report._id, {
      amendmentReason: amendmentReason.trim(),
      newVersion: report.version,
    });

    res.status(200).json({
      success: true,
      message: 'Report amended and sent for re-verification',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Critical / Abnormal Findings List
 */
exports.getCriticalFindings = async (req, res, next) => {
  try {
    const filter = { isCritical: true };
    const hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (hospitalId) filter.hospital = hospitalId;

    const findings = await RadiologyReport.find(filter)
      .populate('patient', 'firstName lastName patientId')
      .populate('doctor', 'firstName lastName')
      .populate('criticalAcknowledgedBy', 'firstName lastName')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: findings });
  } catch (err) {
    next(err);
  }
};

/**
 * Acknowledge Critical Finding
 */
exports.acknowledgeCritical = async (req, res, next) => {
  try {
    const { notes, acknowledgedBy, communicationChannel } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Finding not found'));
    if (!report.isCritical) return next(new ApiError(400, 'This is not a critical finding'));

    const ackName = acknowledgedBy || req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Attending Physician';

    report.criticalAcknowledged = true;
    report.criticalAcknowledgedAt = new Date();
    report.criticalAcknowledgedBy = req.user._id;
    report.criticalAcknowledgedByName = ackName;
    if (notes) report.criticalNotes = notes;
    if (communicationChannel) report.criticalAcknowledgmentNotes = `Acknowledged via ${communicationChannel}. Notes: ${notes || ''}`;

    await report.save();
    await recordAudit(req, 'ACKNOWLEDGE_CRITICAL', report._id, { notes, acknowledgedBy: ackName });

    res.status(200).json({
      success: true,
      message: 'Critical finding acknowledged',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Add Document & Image Attachment to Report
 */
exports.addReportAttachment = async (req, res, next) => {
  try {
    const { name, url, fileType, size } = req.body;

    if (!url || !url.trim()) {
      return next(new ApiError(400, 'Attachment URL/path is required'));
    }

    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Radiology study not found'));

    report.attachments.push({
      name: name || `Attachment-${Date.now()}`,
      url: url.trim(),
      fileType: fileType || 'image/jpeg',
      size: Number(size) || 0,
      uploadedAt: new Date(),
    });

    await report.save();
    await recordAudit(req, 'ADD_REPORT_ATTACHMENT', report._id, { name, fileType });

    res.status(200).json({ success: true, message: 'Attachment added successfully', data: report });
  } catch (err) {
    next(err);
  }
};

/**
 * Upload Report Attachment via Multer
 */
exports.uploadReportAttachment = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id);
    if (!report) return next(new ApiError(404, 'Radiology report not found'));

    if (!req.file) {
      return next(new ApiError(400, 'No file uploaded'));
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const newAttachment = {
      name: req.file.originalname || `Report-Attachment-${Date.now()}`,
      url: fileUrl,
      fileType: req.file.mimetype || 'application/octet-stream',
      size: req.file.size || 0,
      uploadedAt: new Date(),
    };

    report.attachments.push(newAttachment);
    await report.save();
    await recordAudit(req, 'UPLOAD_REPORT_ATTACHMENT', report._id, { filename: req.file.filename });

    res.status(200).json({
      success: true,
      message: 'Report attachment uploaded successfully',
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Structured Print and PDF Data Generation
 */
exports.getReportPrintData = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id)
      .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup address')
      .populate('doctor', 'firstName lastName email department specialization')
      .populate('equipment', 'name modality room')
      .populate('reportingRadiologist', 'firstName lastName email')
      .populate('verifiedBy', 'firstName lastName email')
      .populate('releasedBy', 'firstName lastName email');

    if (!report) return next(new ApiError(404, 'Radiology report not found'));

    const HospitalSetting = require('../models/HospitalSetting');
    let hospitalInfo = {
      hospitalName: 'Hospital Management System',
      tagline: 'Excellence in Diagnostic Imaging',
      address: 'Medical Center Drive, Suite 100',
      contactPhone: '+1 (800) 555-0199',
      logoUrl: '',
    };
    if (report.hospital) {
      try {
        const hSetting = await HospitalSetting.findById(report.hospital).lean();
        if (hSetting) {
          hospitalInfo = {
            hospitalName: hSetting.hospitalName || hospitalInfo.hospitalName,
            tagline: hSetting.tagline || hospitalInfo.tagline,
            address: hSetting.address || hospitalInfo.address,
            contactPhone: hSetting.emergencyContact || hospitalInfo.contactPhone,
            logoUrl: hSetting.logoUrl || '',
          };
        }
      } catch (e) {}
    }

    const printData = {
      hospital: hospitalInfo,
      report: {
        reportId: report.reportId || report.requestId,
        requestId: report.requestId,
        studyId: report.studyId,
        accessionNumber: report.accessionNumber,
        examinationName: report.examinationName,
        modality: report.modality,
        bodyPart: report.bodyPart,
        examinationDate: report.examinationDate,
        clinicalIndication: report.clinicalIndication,
        technique: report.technique,
        comparison: report.comparison,
        findings: report.findings,
        impression: report.impression,
        recommendations: report.recommendations,
        version: report.version || 1,
        status: report.status,
        isCritical: report.isCritical,
        criticalSeverity: report.criticalSeverity,
        reportingRadiologist: report.reportingRadiologistName || report.radiologist || 'Radiology Staff',
        verifiedBy: report.verifiedByName || (report.verifiedBy ? `${report.verifiedBy.firstName || ''} ${report.verifiedBy.lastName || ''}`.trim() : ''),
        verifiedAt: report.verifiedAt,
        releasedBy: report.releasedByName || (report.releasedBy ? `${report.releasedBy.firstName || ''} ${report.releasedBy.lastName || ''}`.trim() : ''),
        releasedAt: report.releasedAt,
        isReleased: report.isReleased,
        watermark: report.isReleased ? 'FINAL DIAGNOSTIC REPORT' : 'UNRELEASED / DRAFT - NOT FOR CLINICAL ACTION',
      },
      patient: {
        name: report.patientName || (report.patient ? `${report.patient.firstName || ''} ${report.patient.lastName || ''}`.trim() : 'Patient'),
        patientId: report.patientId || report.patient?.patientId || 'N/A',
        gender: report.patient?.gender || 'N/A',
        dob: report.patient?.dateOfBirth,
        phone: report.patient?.phone || '',
        address: report.patient?.address || '',
      },
      referringDoctor: {
        name: report.doctorName || (report.doctor ? `Dr. ${report.doctor.firstName || ''} ${report.doctor.lastName || ''}`.trim() : 'Ordering Physician'),
        department: report.doctor?.department || report.department || 'Clinical Medicine',
      },
    };

    res.status(200).json({ success: true, data: printData });
  } catch (err) {
    next(err);
  }
};

/**
 * 18-Column Comprehensive Imaging Reports Worklist with Multi-Criteria Filters & Pagination
 */
exports.getImagingReports = async (req, res, next) => {
  try {
    const {
      search,
      status,
      cardFilter,
      modality,
      procedure,
      radiologistId,
      branch,
      priority,
      startDate,
      endDate,
      page = 1,
      limit = 25,
      sort = '-updatedAt',
    } = req.query;

    const filter = {};
    const hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (hospitalId) filter.hospital = hospitalId;

    if (branch && branch !== 'all') {
      filter.hospitalBranch = branch;
    }

    // Apply quick card filters
    if (cardFilter) {
      switch (cardFilter) {
        case 'pending_draft':
        case 'pendingDraft':
          filter.status = 'Completed';
          break;
        case 'draft':
        case 'draftReports':
          filter.status = { $in: ['Draft', 'Report Draft'] };
          break;
        case 'pending_verification':
        case 'pendingVerification':
          filter.status = { $in: ['Pending Verification', 'Report Pending Verification'] };
          break;
        case 'under_review':
        case 'underReview':
          filter.status = 'Under Review';
          break;
        case 'verified':
        case 'verifiedReports':
          filter.status = 'Verified';
          break;
        case 'ready_for_release':
        case 'readyForRelease':
          filter.status = { $in: ['Ready for Release', 'Verified'] };
          filter.isReleased = { $ne: true };
          break;
        case 'released':
        case 'releasedReports':
          filter.isReleased = true;
          break;
        case 'returned':
        case 'rejectedReturned':
          filter.status = { $in: ['Returned for Correction', 'Returned', 'Rejected'] };
          break;
        case 'critical':
        case 'criticalFindings':
          filter.isCritical = true;
          break;
        case 'amended':
        case 'amendedReports':
          filter['amendments.0'] = { $exists: true };
          break;
        default:
          break;
      }
    } else if (status && status !== 'all') {
      filter.status = status;
    } else {
      // Default report workstation includes completed studies and all reporting stages
      filter.status = {
        $in: [
          'Completed',
          'Report Draft',
          'Draft',
          'Pending Verification',
          'Report Pending Verification',
          'Under Review',
          'Verified',
          'Ready for Release',
          'Released',
          'Returned for Correction',
          'Returned',
          'Amended',
        ],
      };
    }

    if (modality && modality !== 'all') filter.modality = modality;
    if (priority && priority !== 'all') filter.priority = new RegExp(`^${priority}$`, 'i');
    if (procedure) filter.examinationName = { $regex: procedure, $options: 'i' };

    if (radiologistId && radiologistId !== 'all') {
      filter.$or = [
        { assignedRadiologist: radiologistId },
        { reportingRadiologist: radiologistId },
        { reportSubmittedBy: radiologistId },
      ];
    }

    if (startDate || endDate) {
      filter.updatedAt = {};
      if (startDate) filter.updatedAt.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filter.updatedAt.$lte = e;
      }
    }

    if (search && search.trim()) {
      const q = search.trim();
      const searchRegex = { $regex: q, $options: 'i' };
      const searchOr = [
        { requestId: searchRegex },
        { studyId: searchRegex },
        { reportId: searchRegex },
        { accessionNumber: searchRegex },
        { examinationName: searchRegex },
        { patientName: searchRegex },
        { patientId: searchRegex },
        { findings: searchRegex },
        { impression: searchRegex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
        delete filter.$or;
      } else {
        filter.$or = searchOr;
      }
    }

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 25;
    const skip = (pageNum - 1) * limitNum;

    // Fetch reports and counts in parallel
    const [reports, total, summaryCounts] = await Promise.all([
      RadiologyReport.find(filter)
        .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup')
        .populate('doctor', 'firstName lastName department specialization')
        .populate('assignedRadiologist', 'firstName lastName')
        .populate('reportingRadiologist', 'firstName lastName')
        .populate('reportSubmittedBy', 'firstName lastName')
        .populate('verifiedBy', 'firstName lastName')
        .populate('releasedBy', 'firstName lastName')
        .populate('returnedBy', 'firstName lastName')
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      RadiologyReport.countDocuments(filter),
      // Summary counts for dashboard sync
      (async () => {
        const base = hospitalId ? { hospital: hospitalId } : {};
        const [
          totalReports,
          pendingDraft,
          draftReports,
          pendingVerification,
          underReview,
          verifiedReports,
          readyForRelease,
          releasedReports,
          rejectedReturned,
          criticalFindings,
        ] = await Promise.all([
          RadiologyReport.countDocuments({
            ...base,
            status: {
              $in: [
                'Completed',
                'Report Draft',
                'Draft',
                'Pending Verification',
                'Report Pending Verification',
                'Under Review',
                'Verified',
                'Ready for Release',
                'Released',
                'Returned for Correction',
                'Returned',
                'Amended',
              ],
            },
          }),
          RadiologyReport.countDocuments({
            ...base,
            status: 'Completed',
            $or: [{ findings: { $in: ['', null] } }, { reportDraft: { $in: ['', null] } }],
          }),
          RadiologyReport.countDocuments({ ...base, status: { $in: ['Draft', 'Report Draft'] } }),
          RadiologyReport.countDocuments({
            ...base,
            status: { $in: ['Pending Verification', 'Report Pending Verification'] },
          }),
          RadiologyReport.countDocuments({ ...base, status: 'Under Review' }),
          RadiologyReport.countDocuments({ ...base, status: 'Verified' }),
          RadiologyReport.countDocuments({
            ...base,
            status: { $in: ['Ready for Release', 'Verified'] },
            isReleased: { $ne: true },
          }),
          RadiologyReport.countDocuments({ ...base, isReleased: true }),
          RadiologyReport.countDocuments({
            ...base,
            status: { $in: ['Returned for Correction', 'Returned', 'Rejected'] },
          }),
          RadiologyReport.countDocuments({ ...base, isCritical: true }),
        ]);
        return {
          totalReports,
          pendingDraft,
          draftReports,
          pendingVerification,
          underReview,
          verifiedReports,
          readyForRelease,
          releasedReports,
          rejectedReturned,
          criticalFindings,
        };
      })(),
    ]);

    // Decorate reports with readable IDs and names
    const decoratedReports = reports.map((r) => {
      const p = r.patient;
      const d = r.doctor;
      const patName = r.patientName || (p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() : 'Patient');
      const patId = r.patientId || p?.patientId || 'N/A';
      const docName = r.doctorName || (d ? `Dr. ${d.firstName || ''} ${d.lastName || ''}`.trim() : 'Doctor');
      const repRadName = r.reportingRadiologistName || (r.reportingRadiologist ? `${r.reportingRadiologist.firstName || ''} ${r.reportingRadiologist.lastName || ''}`.trim() : (r.radiologist || ''));
      const verByName = r.verifiedByName || (r.verifiedBy ? `${r.verifiedBy.firstName || ''} ${r.verifiedBy.lastName || ''}`.trim() : '');
      const relByName = r.releasedByName || (r.releasedBy ? `${r.releasedBy.firstName || ''} ${r.releasedBy.lastName || ''}`.trim() : '');

      return {
        ...r,
        reportId: r.reportId || `REP-${r.requestId || r._id}`,
        patientName: patName,
        patientId: patId,
        doctorName: docName,
        reportingRadiologistName: repRadName,
        verifiedByName: verByName,
        releasedByName: relByName,
      };
    });

    res.status(200).json({
      success: true,
      data: decoratedReports,
      summary: summaryCounts,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.createImagingInvoice = async (req, res, next) => {
  try {
    const {
      reportId,
      amount,
      serviceCode,
      items,
      discount = 0,
      discountReason = '',
      discountApprovedBy = '',
      tax = 0,
      paymentStatus = 'Pending',
      paymentMethod = 'Cash',
      dueDate,
      notes = '',
    } = req.body;

    if (!reportId) {
      return next(new ApiError(400, 'Report / Study ID is required for billing'));
    }

    let report = null;
    if (mongoose.Types.ObjectId.isValid(reportId)) {
      report = await RadiologyReport.findById(reportId)
        .populate('patient', 'firstName lastName patientId phone email')
        .populate('doctor', 'firstName lastName')
        .populate('appointment');
    }
    if (!report) {
      report = await RadiologyReport.findOne({
        $or: [{ requestId: reportId }, { studyId: reportId }, { accessionNumber: reportId }],
      })
        .populate('patient', 'firstName lastName patientId phone email')
        .populate('doctor', 'firstName lastName')
        .populate('appointment');
    }

    if (!report) {
      return next(new ApiError(404, 'Radiology study or request not found'));
    }

    // Prevent duplicate billing for the same study
    const existingBill = await Bill.findOne({
      $or: [
        { report: report._id },
        { radiologyRequestId: report.requestId },
        { 'items.description': new RegExp(report.requestId || report._id.toString(), 'i') },
        { notes: new RegExp(report.requestId || report._id.toString(), 'i') },
      ],
      paymentStatus: { $ne: 'Cancelled' },
    });

    if (existingBill) {
      if (!report.bill) {
        report.bill = existingBill._id;
        report.billingStatus = existingBill.paymentStatus === 'Paid' ? 'Paid' : 'Billed';
        await report.save();
      }
      return res.status(200).json({
        success: true,
        message: 'Invoice already exists for this imaging study',
        data: existingBill,
        alreadyBilled: true,
      });
    }

    const hospitalId = report.hospital || req.user?.hospital || req.user?.hospitalId || null;
    const hospital = hospitalId
      ? await HospitalSetting.findById(hospitalId)
      : await HospitalSetting.findOne();

    // Look up configured service price from HospitalSetting
    let configuredPrice = 0;
    let serviceName = report.examinationName || 'Diagnostic Imaging Study';
    let serviceCodeMatched = serviceCode || 'RAD-GEN';

    if (hospital?.services?.length) {
      const match = hospital.services.find(
        (s) =>
          s.category === 'Radiology' &&
          s.isActive !== false &&
          ((serviceCode && s.code?.toLowerCase() === serviceCode.toLowerCase()) ||
            (report.examinationName && s.name?.toLowerCase().includes(report.examinationName.toLowerCase())) ||
            (report.examinationName && report.examinationName.toLowerCase().includes(s.name?.toLowerCase())))
      );
      if (match) {
        configuredPrice = match.charge;
        serviceName = match.name;
        serviceCodeMatched = match.code;
      }
    }

    let lineItems = [];
    if (Array.isArray(items) && items.length > 0) {
      lineItems = items.map((it) => {
        const uPrice = Number(it.unitPrice || it.totalPrice || 0);
        const qty = Number(it.quantity || 1);
        return {
          description: it.description || serviceName,
          category: 'Radiology',
          unitPrice: uPrice,
          quantity: qty,
          total: it.totalPrice ? Number(it.totalPrice) : uPrice * qty,
        };
      });
    } else {
      const unitPrice = Number(amount) || configuredPrice || 150;
      lineItems = [
        {
          description: `${report.examinationName || serviceName} (${report.modality || 'Imaging'}) - Ref: ${report.requestId || report._id}`,
          category: 'Radiology',
          quantity: 1,
          unitPrice,
          total: unitPrice,
        },
      ];
    }

    const subtotal = lineItems.reduce((acc, it) => acc + (Number(it.total) || 0), 0);
    const discountAmt = Math.min(subtotal, Math.max(0, Number(discount) || 0));
    const taxAmt = Math.max(0, Number(tax) || 0);
    const netAmount = Math.max(0, Number((subtotal - discountAmt + taxAmt).toFixed(2)));
    const isPaid = paymentStatus === 'Paid';
    const invoiceNumber = `INV-RAD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newBill = await Bill.create({
      patient: report.patient?._id,
      patientName: report.patient
        ? `${report.patient.firstName || ''} ${report.patient.lastName || ''}`.trim()
        : report.patientName || 'Patient',
      patientId: report.patient?.patientId || report.patientId || 'P-RAD',
      patientPhone: report.patient?.phone || '',
      report: report._id,
      radiologyRequestId: report.requestId || '',
      studyId: report.studyId || report.accessionNumber || '',
      appointmentId: report.appointment?.appointmentId || '',
      modality: report.modality || 'Imaging',
      procedureName: report.examinationName || serviceName,
      branchCode: report.hospitalBranch || 'MAIN-01',
      invoiceNumber,
      billDate: new Date(),
      dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 7 * 24 * 3600 * 1000),
      items: lineItems,
      totalAmount: subtotal,
      discount: discountAmt,
      discountReason: discountReason || '',
      discountApprovedBy:
        discountApprovedBy ||
        (discountAmt > 0 ? req.user?.fullName || req.user?.email || 'Authorized Staff' : ''),
      tax: taxAmt,
      netAmount,
      paidAmount: isPaid ? netAmount : 0,
      paymentStatus: isPaid ? 'Paid' : paymentStatus || 'Pending',
      invoiceStatus: isPaid ? 'Paid' : 'Issued',
      notes: notes || `Radiology invoice for examination ${report.requestId || report.examinationName}`,
      hospital: hospitalId,
      createdBy: req.user?.fullName || req.user?.email || 'Radiology Staff',
      paymentHistory: isPaid
        ? [
            {
              amount: netAmount,
              paymentMethod: paymentMethod || 'Cash',
              transactionId: `TXN-RAD-${Date.now()}`,
              receiptNumber: `RCPT-RAD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
              recordedBy: req.user?.fullName || req.user?.email || 'Radiology Staff',
              paidAt: new Date(),
              notes: 'Initial payment upon invoice issuance',
            },
          ]
        : [],
    });

    report.bill = newBill._id;
    report.billingStatus = isPaid ? 'Paid' : 'Billed';
    report.invoiceReference = newBill.invoiceNumber;
    report.serviceCharge = newBill.totalAmount;
    report.discount = newBill.discount;
    report.finalAmount = newBill.netAmount;
    await report.save();

    await recordAudit(req, 'CREATE_IMAGING_INVOICE', newBill._id, {
      invoiceNumber,
      reportId: report._id,
      amount: netAmount,
      paymentStatus: newBill.paymentStatus,
    });

    return res.status(201).json({
      success: true,
      message: 'Imaging invoice created successfully',
      data: newBill,
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 11. Patients
// ─────────────────────────────────────────────────────────────────
exports.getPatients = async (req, res, next) => {
  try {
    const { search, page = 1, limit = 25 } = req.query;

    // Find patients who have radiology records
    const patientIds = await RadiologyReport.distinct('patient');

    const filter = {
      _id: { $in: patientIds },
    };

    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      filter.$or = [
        { firstName: searchRegex },
        { lastName: searchRegex },
        { patientId: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [patients, total] = await Promise.all([
      User.find(filter)
        .select('firstName lastName patientId email phone gender dateOfBirth bloodGroup')
        .sort({ firstName: 1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      User.countDocuments(filter),
    ]);

    // Get study counts per patient
    const enriched = await Promise.all(
      patients.map(async (p) => {
        const studyCount = await RadiologyReport.countDocuments({ patient: p._id });
        return { ...p, studyCount };
      })
    );

    res.status(200).json({
      success: true,
      data: enriched,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) },
    });
  } catch (err) {
    next(err);
  }
};

exports.getPatientImagingHistory = async (req, res, next) => {
  try {
    const patientId = req.params.id;

    const patient = await User.findById(patientId)
      .select('firstName lastName patientId email phone gender dateOfBirth bloodGroup')
      .lean();

    if (!patient) return next(new ApiError(404, 'Patient not found'));

    const reports = await RadiologyReport.find({ patient: patientId })
      .populate('doctor', 'firstName lastName')
      .populate('verifiedBy', 'firstName lastName')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: { patient, reports } });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 12. Equipment
// ─────────────────────────────────────────────────────────────────
exports.getEquipment = async (req, res, next) => {
  try {
    const { modality, status } = req.query;
    const filter = {};
    if (modality) filter.modality = modality;
    if (status) filter.status = status;

    const equipment = await RadiologyEquipment.find(filter)
      .sort({ name: 1 })
      .lean();

    res.status(200).json({ success: true, data: equipment });
  } catch (err) {
    next(err);
  }
};

exports.updateEquipment = async (req, res, next) => {
  try {
    const { status, notes, lastMaintenanceDate, nextMaintenanceDate } = req.body;
    const equipment = await RadiologyEquipment.findById(req.params.id);

    if (!equipment) return next(new ApiError(404, 'Equipment not found'));

    const prevStatus = equipment.status;
    if (status) equipment.status = status;
    if (notes !== undefined) equipment.notes = notes;
    if (lastMaintenanceDate) equipment.lastMaintenanceDate = lastMaintenanceDate;
    if (nextMaintenanceDate) equipment.nextMaintenanceDate = nextMaintenanceDate;

    await equipment.save();
    await recordAudit(req, 'UPDATE_EQUIPMENT', equipment._id, { from: prevStatus, to: status });

    res.status(200).json({ success: true, message: 'Equipment updated', data: equipment });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 13. Notifications
// ─────────────────────────────────────────────────────────────────
exports.getNotifications = async (req, res, next) => {
  try {
    const notifications = await Notification.find({
      recipient: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    res.status(200).json({
      success: true,
      data: notifications,
      meta: { unreadCount },
    });
  } catch (err) {
    next(err);
  }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) return next(new ApiError(404, 'Notification not found'));

    res.status(200).json({ success: true, data: notification });
  } catch (err) {
    next(err);
  }
};

exports.markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 14. Profile & Security
// ─────────────────────────────────────────────────────────────────

exports.getProfile = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    const user = await User.findById(userId)
      .select('-password -passwordResetToken -passwordResetExpires')
      .populate('hospital', 'hospitalName hospitalCode address contactPhone contactEmail branches')
      .populate('role', 'name displayName description isSystemRole')
      .lean();

    if (!user) return next(new ApiError(404, 'User profile not found'));

    // Resolve hospital display details
    const hospitalObj = user.hospital || {};
    const hospitalDisplayName = hospitalObj.hospitalName || 'Central Care Diagnostic Center';
    const hospitalBranch = user.hospitalBranch || user.branchCode || 'MAIN-01';

    // Calculate profile completion score
    let totalPoints = 0;
    let earnedPoints = 0;
    const checks = [
      { weight: 20, valid: Boolean(user.firstName && user.lastName) },
      { weight: 20, valid: Boolean(user.email) },
      { weight: 15, valid: Boolean(user.phone) },
      { weight: 15, valid: Boolean(user.dateOfBirth) },
      { weight: 10, valid: Boolean(user.gender && user.gender !== 'prefer_not_to_say') },
      { weight: 10, valid: Boolean(user.address?.city || user.address?.street) },
      { weight: 10, valid: Boolean(user.emergencyContact?.name && user.emergencyContact?.phone) },
    ];
    checks.forEach((c) => {
      totalPoints += c.weight;
      if (c.valid) earnedPoints += c.weight;
    });
    const completionScore = Math.min(100, Math.round((earnedPoints / totalPoints) * 100));

    // Resolve designation, specialization, employeeId
    const employeeId = user.employeeId || `RAD-${user._id.toString().slice(-4).toUpperCase()}`;
    const designation = user.designation || (user.specialization ? `Staff Specialist - ${user.specialization}` : 'Radiology Staff');
    const department = user.department || 'Radiology & Imaging';
    const specialization = user.specialization || 'General Diagnostic Imaging';
    const qualification = user.qualification || 'B.Sc. Medical Imaging Technology / DMRD';

    // Session & client context
    const userAgent = req.get('user-agent') || 'Browser Session';
    let browserName = 'Chrome / Modern Browser';
    if (userAgent.includes('Firefox')) browserName = 'Mozilla Firefox';
    else if (userAgent.includes('Edg/')) browserName = 'Microsoft Edge';
    else if (userAgent.includes('Safari/') && !userAgent.includes('Chrome')) browserName = 'Apple Safari';

    const clientIp = req.ip || req.connection?.remoteAddress || '127.0.0.1';

    const profileData = {
      id: user._id,
      _id: user._id,
      personal: {
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Radiology Staff',
        email: user.email || '',
        phone: user.phone || '',
        alternatePhone: user.alternatePhone || '',
        dateOfBirth: user.dateOfBirth ? (user.dateOfBirth.toISOString ? user.dateOfBirth.toISOString().split('T')[0] : user.dateOfBirth) : null,
        gender: user.gender || 'prefer_not_to_say',
        bloodGroup: user.bloodGroup || 'Unknown',
        profileImage: user.profileImage || '',
        address: user.address || { street: '', city: '', state: '', postalCode: '', country: '' },
        emergencyContact: user.emergencyContact || { name: '', relation: '', phone: '' },
      },
      professional: {
        employeeId,
        designation,
        role: user.roleName || (user.role?.name ? String(user.role.name).toUpperCase() : 'RADIOLOGY_STAFF'),
        roleDisplayName: user.role?.displayName || user.roleName || 'Radiology Staff',
        department,
        specialization,
        qualification,
        institution: user.institution || '',
        licenseNumber: user.licenseNumber || '',
        yearsOfExperience: user.yearsOfExperience || 0,
        employmentStatus: 'Active Staff Member',
      },
      hospitalAssignment: {
        hospitalId: hospitalObj._id || user.hospitalId || null,
        hospitalName: hospitalDisplayName,
        hospitalBranch,
        branchCode: user.branchCode || 'MAIN-01',
        status: user.status || 'active',
        isActive: Boolean(user.isActive !== false),
        isEmailVerified: Boolean(user.isEmailVerified),
        createdAt: user.createdAt,
        lastLogin: user.lastLogin || new Date(),
      },
      preferences: {
        theme: user.preferences?.theme || 'system',
        dateFormat: user.preferences?.dateFormat || 'DD/MM/YYYY',
        timeFormat: user.preferences?.timeFormat || '12h',
        notifications: {
          criticalFindings: true, // Clinical safety policy: mandatory
          studyAssignments: user.preferences?.notifications?.studyAssignments !== false,
          reportVerification: user.preferences?.notifications?.reportVerification !== false,
          emailAlerts: user.preferences?.notifications?.email !== false,
          smsAlerts: user.preferences?.notifications?.sms === true,
          inAppAlerts: user.preferences?.notifications?.inApp !== false,
        },
      },
      completionScore,
      security: {
        mfaEnabled: false,
        lastPasswordChange: user.updatedAt || user.createdAt,
        accountStatus: user.isActive !== false ? 'Active & Compliant' : 'Inactive',
        activeSessionsCount: Array.isArray(user.refreshTokens) ? Math.max(1, user.refreshTokens.length) : 1,
      },
      session: {
        currentDevice: browserName,
        currentIp: clientIp,
        loginTime: user.lastLogin || user.updatedAt || new Date(),
        status: 'Active',
      },
    };

    return res.status(200).json({ success: true, data: profileData });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    const user = await User.findById(userId);
    if (!user) return next(new ApiError(404, 'User not found'));

    // Strict RBAC: Prevent self-modification of restricted administrative fields
    const restrictedFields = ['role', 'roleName', 'hospital', 'hospitalId', 'hospitalBranch', 'branchCode', 'department', 'employeeId', 'permissions', 'status', 'isActive'];
    for (const field of restrictedFields) {
      if (req.body[field] !== undefined && String(req.body[field]) !== String(user[field])) {
        return next(new ApiError(403, `Unauthorized field modification: ${field} can only be managed by Hospital Administrators`));
      }
    }

    const {
      firstName,
      lastName,
      phone,
      alternatePhone,
      dateOfBirth,
      gender,
      bloodGroup,
      address,
      emergencyContact,
      qualification,
      institution,
      yearsOfExperience,
      licenseNumber,
      profileImage,
    } = req.body;

    // Field-level validations
    if (firstName !== undefined) {
      if (!firstName || !firstName.trim()) return next(new ApiError(400, 'First name is required and cannot be empty'));
      user.firstName = firstName.trim();
    }
    if (lastName !== undefined) {
      if (!lastName || !lastName.trim()) return next(new ApiError(400, 'Last name is required and cannot be empty'));
      user.lastName = lastName.trim();
    }

    if (phone !== undefined) {
      const cleanPhone = String(phone).trim();
      if (cleanPhone && !/^\+?[0-9\s\-()]{7,20}$/.test(cleanPhone)) {
        return next(new ApiError(400, 'Please enter a valid phone number format'));
      }
      user.phone = cleanPhone;
    }

    if (alternatePhone !== undefined) {
      user.alternatePhone = String(alternatePhone).trim();
    }

    if (dateOfBirth !== undefined) {
      if (dateOfBirth) {
        const d = new Date(dateOfBirth);
        if (isNaN(d.getTime())) return next(new ApiError(400, 'Invalid date of birth provided'));
        user.dateOfBirth = d;
      } else {
        user.dateOfBirth = null;
      }
    }

    if (gender !== undefined) {
      const validGenders = ['male', 'female', 'other', 'prefer_not_to_say'];
      const cleanGender = String(gender).toLowerCase();
      if (!validGenders.includes(cleanGender)) {
        return next(new ApiError(400, `Gender must be one of: ${validGenders.join(', ')}`));
      }
      user.gender = cleanGender;
    }

    if (bloodGroup !== undefined) {
      const validBlood = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];
      if (!validBlood.includes(bloodGroup)) {
        return next(new ApiError(400, `Blood group must be one of: ${validBlood.join(', ')}`));
      }
      user.bloodGroup = bloodGroup;
    }

    if (address && typeof address === 'object') {
      user.address = {
        street: address.street !== undefined ? String(address.street).trim() : user.address?.street || '',
        city: address.city !== undefined ? String(address.city).trim() : user.address?.city || '',
        state: address.state !== undefined ? String(address.state).trim() : user.address?.state || '',
        postalCode: address.postalCode !== undefined ? String(address.postalCode).trim() : user.address?.postalCode || '',
        country: address.country !== undefined ? String(address.country).trim() : user.address?.country || '',
      };
    }

    if (emergencyContact && typeof emergencyContact === 'object') {
      user.emergencyContact = {
        name: emergencyContact.name !== undefined ? String(emergencyContact.name).trim() : user.emergencyContact?.name || '',
        relation: emergencyContact.relation !== undefined ? String(emergencyContact.relation).trim() : user.emergencyContact?.relation || '',
        phone: emergencyContact.phone !== undefined ? String(emergencyContact.phone).trim() : user.emergencyContact?.phone || '',
      };
    }

    if (qualification !== undefined) user.qualification = String(qualification).trim();
    if (institution !== undefined) user.institution = String(institution).trim();
    if (yearsOfExperience !== undefined) user.yearsOfExperience = Math.max(0, parseInt(yearsOfExperience) || 0);
    if (licenseNumber !== undefined) user.licenseNumber = String(licenseNumber).trim();
    if (profileImage !== undefined) user.profileImage = String(profileImage).trim();

    await user.save();

    await recordAudit(req, 'UPDATE_PROFILE', user._id, {
      updatedFields: Object.keys(req.body).filter((k) => req.body[k] !== undefined),
    });

    return res.status(200).json({
      success: true,
      message: 'Profile details updated successfully',
      data: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName} ${user.lastName}`,
        phone: user.phone,
        email: user.email,
        dateOfBirth: user.dateOfBirth,
        gender: user.gender,
        bloodGroup: user.bloodGroup,
        address: user.address,
        emergencyContact: user.emergencyContact,
        profileImage: user.profileImage,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return next(new ApiError(400, 'Current password and new password are required'));
    }

    if (confirmPassword && newPassword !== confirmPassword) {
      return next(new ApiError(400, 'New password and confirmation password do not match'));
    }

    if (newPassword.length < 8) {
      return next(new ApiError(400, 'New password must be at least 8 characters in length'));
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) return next(new ApiError(404, 'User account not found'));

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return next(new ApiError(401, 'Current password is incorrect'));
    }

    if (currentPassword === newPassword) {
      return next(new ApiError(400, 'New password must be different from your current password'));
    }

    user.password = newPassword;
    await user.save();

    await recordAudit(req, 'CHANGE_PASSWORD', user._id, {
      action: 'PASSWORD_RESET_SELF',
    });

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully. Your account authentication credentials have been updated.',
    });
  } catch (err) {
    next(err);
  }
};

exports.uploadProfilePhoto = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    if (!req.file) {
      return next(new ApiError(400, 'No image file was provided for upload'));
    }

    const user = await User.findById(userId);
    if (!user) return next(new ApiError(404, 'User not found'));

    user.profileImage = await toAvatarDataUri(req.file);
    await user.save();

    await recordAudit(req, 'UPDATE_PROFILE_PHOTO', user._id, {
      filename: req.file.filename,
      size: req.file.size,
    });

    return res.status(200).json({
      success: true,
      message: 'Profile photo updated successfully',
      data: { profileImage: user.profileImage },
    });
  } catch (err) {
    next(err);
  }
};

exports.deleteProfilePhoto = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    const user = await User.findById(userId);
    if (!user) return next(new ApiError(404, 'User not found'));

    user.profileImage = '';
    await user.save();

    await recordAudit(req, 'REMOVE_PROFILE_PHOTO', user._id, {});

    return res.status(200).json({
      success: true,
      message: 'Profile photo removed. Default avatar restored.',
      data: { profileImage: '' },
    });
  } catch (err) {
    next(err);
  }
};

exports.updatePreferences = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    const user = await User.findById(userId);
    if (!user) return next(new ApiError(404, 'User not found'));

    const { theme, dateFormat, timeFormat, notifications = {} } = req.body;

    user.preferences = user.preferences || {};
    if (theme) user.preferences.theme = theme;
    if (dateFormat) user.preferences.dateFormat = dateFormat;
    if (timeFormat) user.preferences.timeFormat = timeFormat;

    user.preferences.notifications = {
      ...(user.preferences.notifications || {}),
      criticalFindings: true, // Mandatory clinical policy
      studyAssignments: notifications.studyAssignments !== undefined ? Boolean(notifications.studyAssignments) : user.preferences.notifications?.studyAssignments !== false,
      reportVerification: notifications.reportVerification !== undefined ? Boolean(notifications.reportVerification) : user.preferences.notifications?.reportVerification !== false,
      emailAlerts: notifications.emailAlerts !== undefined ? Boolean(notifications.emailAlerts) : user.preferences.notifications?.emailAlerts !== false,
      smsAlerts: notifications.smsAlerts !== undefined ? Boolean(notifications.smsAlerts) : Boolean(user.preferences.notifications?.smsAlerts),
      inAppAlerts: notifications.inAppAlerts !== undefined ? Boolean(notifications.inAppAlerts) : user.preferences.notifications?.inAppAlerts !== false,
    };

    user.markModified('preferences');
    await user.save();

    await recordAudit(req, 'UPDATE_NOTIFICATION_PREFERENCES', user._id, {
      preferences: user.preferences,
    });

    return res.status(200).json({
      success: true,
      message: 'Notification and system preferences saved successfully',
      data: user.preferences,
    });
  } catch (err) {
    next(err);
  }
};

exports.revokeOtherSessions = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    const user = await User.findById(userId);
    if (!user) return next(new ApiError(404, 'User not found'));

    // Retain only the most recent session or clear tokens
    user.refreshTokens = [];
    await user.save();

    await recordAudit(req, 'REVOKE_OTHER_SESSIONS', user._id, {});

    return res.status(200).json({
      success: true,
      message: 'All other active sessions have been revoked. Current session remains active.',
    });
  } catch (err) {
    next(err);
  }
};

exports.getProfileActivity = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    if (!userId) return next(new ApiError(401, 'Authentication required'));

    const logs = await AuditLog.find({
      $or: [{ user: userId }, { resourceId: userId.toString() }],
    })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    const activity = logs.map((l) => ({
      id: l._id,
      action: l.action,
      title: l.action.replace(/_/g, ' '),
      timestamp: l.createdAt || l.timestamp,
      details: l.details || {},
      status: l.status || 'SUCCESS',
      ip: l.ipAddress || '127.0.0.1',
    }));

    return res.status(200).json({ success: true, data: activity });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 15. Study Staff Assignment & Reassignment
// ─────────────────────────────────────────────────────────────────
exports.assignStudyStaff = async (req, res, next) => {
  try {
    const { assignedTechnician, assignedRadiologist, technicianId, radiologistId, notes } = req.body;
    const report = await RadiologyReport.findById(req.params.id);

    if (!report) return next(new ApiError(404, 'Imaging study not found'));

    const effectiveTech = assignedTechnician || technicianId || null;
    const effectiveRad = assignedRadiologist || radiologistId || null;

    if (effectiveTech) {
      report.assignedTechnician = effectiveTech;
      report.assignedStaff = effectiveTech;
    }
    if (effectiveRad) {
      report.assignedRadiologist = effectiveRad;
    }
    if (notes) {
      report.studyNotes = (report.studyNotes ? report.studyNotes + '\n' : '') + `Staff Assignment: ${notes}`;
    }

    if (!report.activityHistory) report.activityHistory = [];
    report.activityHistory.push({
      status: report.status,
      action: 'STAFF_ASSIGNED',
      changedBy: req.user?._id,
      changedAt: new Date(),
      notes: notes || 'Updated assigned technician and/or radiologist',
    });

    await report.save();
    await recordAudit(req, 'ASSIGN_STUDY_STAFF', report._id, {
      assignedTechnician: report.assignedTechnician,
      assignedRadiologist: report.assignedRadiologist,
    });

    // Notify assigned technician and radiologist
    const recipients = [report.assignedTechnician, report.assignedRadiologist].filter(Boolean);
    for (const recipientId of recipients) {
      try {
        await Notification.create({
          recipient: recipientId,
          title: 'Study Assigned to You',
          message: `You have been assigned to ${report.modality} study ${report.requestId} (${report.examinationName}).`,
          type: 'radiology',
          relatedId: report._id,
        });
      } catch (e) {
        // notification non-blocking
      }
    }

    const updated = await RadiologyReport.findById(report._id)
      .populate('patient', 'firstName lastName patientId phone')
      .populate('doctor', 'firstName lastName department')
      .populate('assignedTechnician', 'firstName lastName roleName')
      .populate('assignedRadiologist', 'firstName lastName roleName')
      .populate('assignedStaff', 'firstName lastName roleName')
      .lean();

    res.status(200).json({ success: true, message: 'Staff assigned successfully', data: updated });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 19. Imaging Billing Services, Invoices, Payments, Refunds & Analytics
// ─────────────────────────────────────────────────────────────────

// Helper: Ensure standard default radiology services exist in hospital configuration
const ensureDefaultRadiologyServices = async (hospital) => {
  if (!hospital) return;
  const hasRad = hospital.services?.some((s) => s.category === 'Radiology');
  if (!hasRad) {
    if (!hospital.services) hospital.services = [];
    hospital.services.push(
      { code: 'RAD-XRAY-CHEST', name: 'Chest X-Ray Digital (PA/Lateral)', category: 'Radiology', charge: 65, isActive: true, description: 'Dual view thoracic digital radiography' },
      { code: 'RAD-CT-BRAIN', name: 'Brain CT Scan Without Contrast', category: 'Radiology', charge: 220, isActive: true, description: 'High-resolution non-contrast neuroaxial computed tomography' },
      { code: 'RAD-CT-CHEST', name: 'Chest CT Angiography With Contrast', category: 'Radiology', charge: 350, isActive: true, description: 'Thoracic vascular imaging with IV non-ionic contrast' },
      { code: 'RAD-MRI-BRAIN', name: 'Brain MRI With / Without Contrast', category: 'Radiology', charge: 450, isActive: true, description: 'Multiplanar neuro magnetic resonance imaging' },
      { code: 'RAD-MRI-SPINE', name: 'Lumbar Spine MRI', category: 'Radiology', charge: 420, isActive: true, description: 'Multi-echo magnetic resonance imaging of lumbar column' },
      { code: 'RAD-US-ABD', name: 'Abdominal & Pelvic Ultrasound', category: 'Radiology', charge: 120, isActive: true, description: 'Complete transabdominal diagnostic ultrasonography' },
      { code: 'RAD-MAMMO-DIG', name: 'Bilateral Diagnostic Digital Mammography', category: 'Radiology', charge: 160, isActive: true, description: 'Bilateral full-field digital breast imaging' },
      { code: 'RAD-PET-WHOLE', name: 'Whole Body PET-CT Oncology Scan', category: 'Radiology', charge: 850, isActive: true, description: 'FDG positron emission tomography with anatomical CT fusion' }
    );
    await hospital.save();
  }
};

// 19a. Retrieve Configured Imaging Services & Charges
exports.getConfiguredServices = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    let hospital = hospitalId ? await HospitalSetting.findById(hospitalId) : await HospitalSetting.findOne();

    if (!hospital) {
      hospital = await HospitalSetting.create({
        hospitalName: 'HMS Medical Center',
        currency: 'USD',
        currencySymbol: '$',
      });
    }

    await ensureDefaultRadiologyServices(hospital);

    const { search, modality } = req.query;
    let services = (hospital.services || []).filter((s) => s.category === 'Radiology' && s.isActive !== false);

    if (search) {
      const q = search.toLowerCase();
      services = services.filter((s) => s.name?.toLowerCase().includes(q) || s.code?.toLowerCase().includes(q));
    }

    if (modality && modality !== 'all') {
      const m = modality.toLowerCase();
      services = services.filter(
        (s) =>
          s.name?.toLowerCase().includes(m) ||
          s.code?.toLowerCase().includes(m) ||
          (s.description && s.description.toLowerCase().includes(m))
      );
    }

    return res.status(200).json({
      success: true,
      data: services,
      currency: hospital.currency || 'USD',
      currencySymbol: hospital.currencySymbol || '$',
    });
  } catch (err) {
    next(err);
  }
};

// Helper: Calculate 11 Summary KPI Cards from Bills
const computeBillingKPIs = (bills) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  let totalBilled = 0;
  let totalPaid = 0;
  let totalRefundAmount = 0;
  let todayRevenue = 0;
  let thisMonthRevenue = 0;
  let totalInvoices = 0;
  let paidInvoices = 0;
  let partiallyPaidInvoices = 0;
  let unpaidInvoices = 0;
  let overdueInvoices = 0;
  let pendingPayments = 0;
  let refundsCount = 0;
  let outstandingAmount = 0;

  const modalityTotals = {
    'X-Ray': { billed: 0, collected: 0, count: 0 },
    'CT Scan': { billed: 0, collected: 0, count: 0 },
    'MRI': { billed: 0, collected: 0, count: 0 },
    'Ultrasound': { billed: 0, collected: 0, count: 0 },
    'Mammography': { billed: 0, collected: 0, count: 0 },
    'PET Scan': { billed: 0, collected: 0, count: 0 },
    'Other': { billed: 0, collected: 0, count: 0 },
  };

  bills.forEach((b) => {
    if (b.paymentStatus === 'Cancelled') return;

    totalInvoices++;
    const net = Number(b.netAmount) || 0;
    const paid = Number(b.paidAmount) || 0;
    const ref = Number(b.refundAmount) || 0;
    const bal = Math.max(0, Number((net - paid + ref).toFixed(2)));

    totalBilled += net;
    totalPaid += paid;
    totalRefundAmount += ref;
    outstandingAmount += bal;

    if (ref > 0) refundsCount++;

    if (b.paymentStatus === 'Paid') {
      paidInvoices++;
    } else if (b.paymentStatus === 'Partially Paid') {
      partiallyPaidInvoices++;
    } else if (['Unpaid', 'Pending'].includes(b.paymentStatus)) {
      if (paid === 0) unpaidInvoices++;
      pendingPayments++;
    }

    if (b.dueDate && new Date(b.dueDate) < now && bal > 0) {
      overdueInvoices++;
    }

    // Process payments inside paymentHistory for date breakdowns
    if (Array.isArray(b.paymentHistory) && b.paymentHistory.length > 0) {
      b.paymentHistory.forEach((p) => {
        const pDate = new Date(p.paidAt || b.createdAt);
        const pAmt = Number(p.amount) || 0;
        if (pDate >= startOfToday) todayRevenue += pAmt;
        if (pDate >= startOfMonth) thisMonthRevenue += pAmt;
      });
    } else if (paid > 0) {
      const bDate = new Date(b.billDate || b.createdAt);
      if (bDate >= startOfToday) todayRevenue += paid;
      if (bDate >= startOfMonth) thisMonthRevenue += paid;
    }

    // Modality distribution
    const desc = ((b.items && b.items[0]?.description) || b.modality || b.notes || '').toLowerCase();
    let mod = 'Other';
    if (desc.includes('mri')) mod = 'MRI';
    else if (desc.includes('ct') || desc.includes('computed')) mod = 'CT Scan';
    else if (desc.includes('x-ray') || desc.includes('xray')) mod = 'X-Ray';
    else if (desc.includes('ultra') || desc.includes('us ') || desc.includes('ultrasound')) mod = 'Ultrasound';
    else if (desc.includes('mammo')) mod = 'Mammography';
    else if (desc.includes('pet')) mod = 'PET Scan';

    modalityTotals[mod].billed += net;
    modalityTotals[mod].collected += paid;
    modalityTotals[mod].count += 1;
  });

  const totalRevenue = Math.max(0, Number((totalPaid - totalRefundAmount).toFixed(2)));
  const collectionRate = totalBilled > 0 ? Math.min(100, Math.round((totalPaid / totalBilled) * 100)) : 100;

  return {
    totalRevenue,
    todayRevenue: Number(todayRevenue.toFixed(2)),
    thisMonthRevenue: Number(thisMonthRevenue.toFixed(2)),
    totalInvoices,
    paidInvoices,
    partiallyPaidInvoices,
    unpaidInvoices,
    overdueInvoices,
    pendingPayments,
    refundsCount,
    totalRefundAmount: Number(totalRefundAmount.toFixed(2)),
    outstandingAmount: Number(outstandingAmount.toFixed(2)),
    totalBilled: Number(totalBilled.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    pendingBalance: Number(outstandingAmount.toFixed(2)),
    invoicesCount: totalInvoices,
    collectionRate,
    modalityRevenue: modalityTotals,
    modalityTotals,
  };
};

// 19b. Imaging Billing Summary (11 Dynamic Cards)
exports.getBillingSummary = async (req, res, next) => {
  try {
    const { branch, startDate, endDate } = req.query;
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const billFilter = { 'items.category': 'Radiology' };

    if (hospitalId) billFilter.hospital = hospitalId;
    if (branch && branch !== 'all') billFilter.branchCode = branch;

    if (startDate || endDate) {
      billFilter.billDate = {};
      if (startDate) billFilter.billDate.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        billFilter.billDate.$lte = e;
      }
    }

    const bills = await Bill.find(billFilter).lean();
    const summary = computeBillingKPIs(bills);

    return res.status(200).json({
      success: true,
      data: summary,
      summary,
    });
  } catch (err) {
    next(err);
  }
};

// 19c. Imaging Financial Reports & Analytics
exports.getBillingAnalytics = async (req, res, next) => {
  try {
    const { branch, range = 'month', startDate, endDate } = req.query;
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const billFilter = { 'items.category': 'Radiology' };

    if (hospitalId) billFilter.hospital = hospitalId;
    if (branch && branch !== 'all') billFilter.branchCode = branch;

    if (startDate || endDate) {
      billFilter.billDate = {};
      if (startDate) billFilter.billDate.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        billFilter.billDate.$lte = e;
      }
    }

    const bills = await Bill.find(billFilter).lean();
    const kpis = computeBillingKPIs(bills);

    // 1. Daily Revenue (last 14 days)
    const dailyMap = {};
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap[key] = { date: key, billed: 0, collected: 0, count: 0 };
    }

    bills.forEach((b) => {
      if (b.paymentStatus === 'Cancelled') return;
      const bKey = (b.billDate ? new Date(b.billDate) : new Date(b.createdAt)).toISOString().slice(0, 10);
      if (dailyMap[bKey]) {
        dailyMap[bKey].billed += Number(b.netAmount) || 0;
        dailyMap[bKey].count += 1;
      }
      if (Array.isArray(b.paymentHistory)) {
        b.paymentHistory.forEach((p) => {
          const pKey = new Date(p.paidAt || b.createdAt).toISOString().slice(0, 10);
          if (dailyMap[pKey]) dailyMap[pKey].collected += Number(p.amount) || 0;
        });
      }
    });

    const dailyTrends = Object.values(dailyMap);

    // 2. Top Procedures breakdown
    const procedureMap = {};
    bills.forEach((b) => {
      if (b.paymentStatus === 'Cancelled') return;
      const proc = b.procedureName || b.items?.[0]?.description || 'Diagnostic Imaging';
      if (!procedureMap[proc]) procedureMap[proc] = { procedure: proc, volume: 0, revenue: 0 };
      procedureMap[proc].volume += 1;
      procedureMap[proc].revenue += Number(b.paidAmount) || 0;
    });
    const procedureBreakdown = Object.values(procedureMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    // 3. Payment Methods Distribution
    const paymentMethods = { Cash: 0, Card: 0, UPI: 0, 'Bank Transfer': 0, 'Online Gateway': 0, Insurance: 0 };
    bills.forEach((b) => {
      if (Array.isArray(b.paymentHistory)) {
        b.paymentHistory.forEach((p) => {
          const meth = p.paymentMethod || 'Cash';
          if (paymentMethods[meth] !== undefined) paymentMethods[meth] += Number(p.amount) || 0;
          else paymentMethods['Cash'] += Number(p.amount) || 0;
        });
      }
    });

    // 4. Ageing Analysis of Outstanding Balances
    const ageing = {
      current: { label: 'Not Yet Due', amount: 0, count: 0 },
      days1_30: { label: '1 - 30 Days Overdue', amount: 0, count: 0 },
      days31_60: { label: '31 - 60 Days Overdue', amount: 0, count: 0 },
      days61_90: { label: '61 - 90 Days Overdue', amount: 0, count: 0 },
      days90Plus: { label: '90+ Days Overdue', amount: 0, count: 0 },
    };

    bills.forEach((b) => {
      if (b.paymentStatus === 'Cancelled') return;
      const outstanding = Math.max(0, Number(((b.netAmount || 0) - (b.paidAmount || 0) + (b.refundAmount || 0)).toFixed(2)));
      if (outstanding <= 0) return;

      const dueDate = b.dueDate ? new Date(b.dueDate) : new Date(b.createdAt);
      const diffDays = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 3600 * 24));

      if (diffDays <= 0) {
        ageing.current.amount += outstanding;
        ageing.current.count++;
      } else if (diffDays <= 30) {
        ageing.days1_30.amount += outstanding;
        ageing.days1_30.count++;
      } else if (diffDays <= 60) {
        ageing.days31_60.amount += outstanding;
        ageing.days31_60.count++;
      } else if (diffDays <= 90) {
        ageing.days61_90.amount += outstanding;
        ageing.days61_90.count++;
      } else {
        ageing.days90Plus.amount += outstanding;
        ageing.days90Plus.count++;
      }
    });

    // 5. Branch Comparison
    const branchMap = {};
    bills.forEach((b) => {
      if (b.paymentStatus === 'Cancelled') return;
      const br = b.branchCode || 'MAIN-01';
      if (!branchMap[br]) branchMap[br] = { branch: br, billed: 0, collected: 0, outstanding: 0, count: 0 };
      const net = Number(b.netAmount) || 0;
      const paid = Number(b.paidAmount) || 0;
      const ref = Number(b.refundAmount) || 0;
      branchMap[br].billed += net;
      branchMap[br].collected += paid;
      branchMap[br].outstanding += Math.max(0, net - paid + ref);
      branchMap[br].count++;
    });

    return res.status(200).json({
      success: true,
      data: {
        kpis,
        dailyTrends,
        procedureBreakdown,
        paymentMethods,
        ageingAnalysis: Object.values(ageing),
        branchComparison: Object.values(branchMap),
      },
    });
  } catch (err) {
    next(err);
  }
};

// 19d. Imaging Billing Invoices Worklist (19+ Columns with Full Filters)
exports.getBillingInvoices = async (req, res, next) => {
  try {
    const {
      search,
      paymentStatus,
      invoiceStatus,
      modality,
      procedure,
      branch,
      cardFilter,
      paymentMethod,
      outstanding,
      refunded,
      startDate,
      endDate,
      sortBy = 'createdAt',
      order = 'desc',
      page = 1,
      limit = 20,
    } = req.query;

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const filter = { 'items.category': 'Radiology' };

    if (hospitalId) filter.hospital = hospitalId;
    if (branch && branch !== 'all') filter.branchCode = branch;
    if (invoiceStatus && invoiceStatus !== 'all') filter.invoiceStatus = invoiceStatus;

    if (paymentStatus && paymentStatus !== 'all') {
      if (paymentStatus === 'Overdue') {
        filter.dueDate = { $lt: new Date() };
        filter.paymentStatus = { $nin: ['Paid', 'Cancelled'] };
        filter.paidAmount = { $lt: '$netAmount' };
      } else {
        filter.paymentStatus = paymentStatus;
      }
    }

    if (modality && modality !== 'all') {
      const modRegex = new RegExp(modality, 'i');
      filter.$or = [
        { modality: modRegex },
        { 'items.description': modRegex },
      ];
    }

    if (procedure && procedure !== 'all') {
      filter.procedureName = new RegExp(procedure, 'i');
    }

    if (paymentMethod && paymentMethod !== 'all') {
      filter['paymentHistory.paymentMethod'] = paymentMethod;
    }

    if (outstanding === 'true') {
      filter.paymentStatus = { $nin: ['Paid', 'Cancelled'] };
    }

    if (refunded === 'true') {
      filter.refundAmount = { $gt: 0 };
    }

    // Quick Card Filter Handling
    const now = new Date();
    if (cardFilter) {
      if (cardFilter === 'revenue') {
        filter.paidAmount = { $gt: 0 };
        filter.paymentStatus = { $ne: 'Cancelled' };
      } else if (cardFilter === 'todayRevenue') {
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        filter['paymentHistory.paidAt'] = { $gte: startOfToday };
      } else if (cardFilter === 'thisMonthRevenue') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        filter['paymentHistory.paidAt'] = { $gte: startOfMonth };
      } else if (cardFilter === 'paid') {
        filter.paymentStatus = 'Paid';
      } else if (cardFilter === 'partiallyPaid') {
        filter.paymentStatus = 'Partially Paid';
      } else if (cardFilter === 'unpaid') {
        filter.paymentStatus = { $in: ['Unpaid', 'Pending'] };
        filter.paidAmount = { $lte: 0 };
      } else if (cardFilter === 'overdue') {
        filter.dueDate = { $lt: now };
        filter.paymentStatus = { $nin: ['Paid', 'Cancelled'] };
      } else if (cardFilter === 'pending') {
        filter.paymentStatus = { $in: ['Pending', 'Unpaid'] };
      } else if (cardFilter === 'refunds') {
        filter.refundAmount = { $gt: 0 };
      } else if (cardFilter === 'outstanding') {
        filter.paymentStatus = { $nin: ['Paid', 'Cancelled'] };
      }
    }

    if (startDate || endDate) {
      filter.billDate = {};
      if (startDate) filter.billDate.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filter.billDate.$lte = e;
      }
    }

    if (search && search.trim()) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      const searchConditions = [
        { invoiceNumber: searchRegex },
        { patientName: searchRegex },
        { patientId: searchRegex },
        { radiologyRequestId: searchRegex },
        { studyId: searchRegex },
        { procedureName: searchRegex },
        { 'items.description': searchRegex },
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.max(1, parseInt(limit) || 20);
    const skip = (pageNum - 1) * limitNum;

    const sortOptions = {};
    sortOptions[sortBy] = order === 'asc' ? 1 : -1;

    const [invoices, total, allBills] = await Promise.all([
      Bill.find(filter)
        .populate('patient', 'firstName lastName patientId phone email')
        .populate('report', 'requestId studyId examinationName modality priority')
        .sort(sortOptions)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Bill.countDocuments(filter),
      Bill.find(hospitalId ? { 'items.category': 'Radiology', hospital: hospitalId } : { 'items.category': 'Radiology' }).lean(),
    ]);

    const summary = computeBillingKPIs(allBills);

    // Decorate returned invoice objects
    const decorated = invoices.map((b) => {
      const net = Number(b.netAmount) || 0;
      const paid = Number(b.paidAmount) || 0;
      const ref = Number(b.refundAmount) || 0;
      const bal = Math.max(0, Number((net - paid + ref).toFixed(2)));
      const isOverdue = Boolean(b.dueDate && new Date(b.dueDate) < now && bal > 0 && b.paymentStatus !== 'Cancelled');
      const daysOverdue = isOverdue ? Math.max(0, Math.floor((now.getTime() - new Date(b.dueDate).getTime()) / (1000 * 3600 * 24))) : 0;

      const desc = ((b.items && b.items[0]?.description) || b.modality || '').toLowerCase();
      let resolvedMod = b.modality || 'Radiology';
      if (!b.modality) {
        if (desc.includes('mri')) resolvedMod = 'MRI';
        else if (desc.includes('ct')) resolvedMod = 'CT Scan';
        else if (desc.includes('x-ray') || desc.includes('xray')) resolvedMod = 'X-Ray';
        else if (desc.includes('ultra')) resolvedMod = 'Ultrasound';
        else if (desc.includes('mammo')) resolvedMod = 'Mammography';
        else if (desc.includes('pet')) resolvedMod = 'PET Scan';
      }

      return {
        _id: b._id,
        id: b._id,
        invoiceNumber: b.invoiceNumber,
        invoiceId: b.invoiceNumber,
        patientId: b.patient?.patientId || b.patientId || 'HMS-P-GEN',
        patientName: b.patient ? `${b.patient.firstName || ''} ${b.patient.lastName || ''}`.trim() : (b.patientName || 'Patient'),
        patientPhone: b.patient?.phone || b.patientPhone || '',
        radiologyRequestId: b.radiologyRequestId || b.report?.requestId || '',
        requestId: b.radiologyRequestId || b.report?.requestId || '',
        studyId: b.studyId || b.report?.studyId || '',
        appointmentId: b.appointmentId || '',
        modality: resolvedMod,
        procedureName: b.procedureName || b.items?.[0]?.description || 'Diagnostic Imaging',
        branchCode: b.branchCode || 'MAIN-01',
        branch: b.branchCode || 'MAIN-01',
        billDate: b.billDate || b.createdAt,
        invoiceDate: b.billDate || b.createdAt,
        dueDate: b.dueDate,
        totalAmount: b.totalAmount || 0,
        discount: b.discount || 0,
        discountReason: b.discountReason || '',
        discountApprovedBy: b.discountApprovedBy || '',
        tax: b.tax || 0,
        netAmount: net,
        paidAmount: paid,
        refundAmount: ref,
        outstandingAmount: bal,
        pendingAmount: bal,
        paymentStatus: b.paymentStatus,
        invoiceStatus: b.invoiceStatus || (b.paymentStatus === 'Paid' ? 'Paid' : 'Issued'),
        isOverdue,
        daysOverdue,
        items: b.items || [],
        paymentHistory: b.paymentHistory || [],
        refundHistory: b.refundHistory || [],
        reminders: b.reminders || [],
        notes: b.notes || '',
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      };
    });

    return res.status(200).json({
      success: true,
      data: decorated,
      summary,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 19e. Single Invoice Details Drawer
exports.getBillingInvoiceById = async (req, res, next) => {
  try {
    const { id } = req.params;
    let bill = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      bill = await Bill.findById(id)
        .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth address')
        .populate({
          path: 'report',
          populate: [
            { path: 'doctor', select: 'firstName lastName specialization' },
            { path: 'appointment' },
            { path: 'equipment' },
          ],
        });
    }

    if (!bill) {
      bill = await Bill.findOne({ invoiceNumber: id })
        .populate('patient', 'firstName lastName patientId phone email gender dateOfBirth address')
        .populate({
          path: 'report',
          populate: [
            { path: 'doctor', select: 'firstName lastName specialization' },
            { path: 'appointment' },
            { path: 'equipment' },
          ],
        });
    }

    if (!bill) {
      return next(new ApiError(404, `Invoice "${id}" not found`));
    }

    // Patient access validation (patient can only view their own bill)
    if (req.user?.roleName === 'PATIENT' && bill.patient?._id && bill.patient._id.toString() !== req.user._id.toString()) {
      return next(new ApiError(403, 'Access denied. You can only view your own billing records.'));
    }

    const auditLogs = await AuditLog.find({
      $or: [{ resourceId: bill._id.toString() }, { targetId: bill._id }],
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: {
        ...bill.toObject(),
        auditLogs,
      },
    });
  } catch (err) {
    next(err);
  }
};

// 19f. Printable Official Diagnostic Invoice Data
exports.getBillingInvoicePrint = async (req, res, next) => {
  try {
    const { id } = req.params;
    const bill = await Bill.findById(id).populate('patient').populate('report');
    if (!bill) return next(new ApiError(404, 'Invoice not found'));

    const hospital = (bill.hospital ? await HospitalSetting.findById(bill.hospital) : null) || (await HospitalSetting.findOne());

    const net = Number(bill.netAmount) || 0;
    const paid = Number(bill.paidAmount) || 0;
    const ref = Number(bill.refundAmount) || 0;
    const balance = Math.max(0, net - paid + ref);
    const isOverdue = Boolean(bill.dueDate && new Date(bill.dueDate) < new Date() && balance > 0 && bill.paymentStatus !== 'Cancelled');

    let watermark = 'UNPAID';
    if (bill.paymentStatus === 'Paid') watermark = 'PAID IN FULL';
    else if (bill.paymentStatus === 'Cancelled') watermark = 'CANCELLED';
    else if (bill.paymentStatus === 'Refunded') watermark = 'REFUNDED';
    else if (isOverdue) watermark = 'OVERDUE';

    return res.status(200).json({
      success: true,
      data: {
        hospital: {
          name: hospital?.hospitalName || 'HMS Medical Center',
          tagline: hospital?.tagline || 'Advanced Clinical Diagnostic Excellence',
          address: hospital?.address || { street: '100 Healthcare Blvd', city: 'Metropolis', state: 'NY', country: 'USA' },
          phone: hospital?.contactPhone || '+1 (800) 555-0199',
          email: hospital?.contactEmail || 'billing@hms-hospital.org',
          taxId: hospital?.taxId || 'TAX-HMS-99201',
          currency: hospital?.currency || 'USD',
          currencySymbol: hospital?.currencySymbol || '$',
          logoUrl: hospital?.branding?.logoUrl || '',
        },
        invoice: {
          invoiceNumber: bill.invoiceNumber,
          billDate: bill.billDate || bill.createdAt,
          dueDate: bill.dueDate,
          paymentStatus: bill.paymentStatus,
          invoiceStatus: bill.invoiceStatus || 'Issued',
          watermark,
          subtotal: bill.totalAmount,
          discount: bill.discount,
          tax: bill.tax,
          netAmount: net,
          paidAmount: paid,
          refundAmount: ref,
          balanceDue: balance,
          items: bill.items,
          notes: bill.notes,
        },
        patient: {
          name: bill.patientName || (bill.patient ? `${bill.patient.firstName || ''} ${bill.patient.lastName || ''}`.trim() : 'Patient'),
          patientId: bill.patientId || bill.patient?.patientId || 'HMS-P-GEN',
          phone: bill.patientPhone || bill.patient?.phone || 'N/A',
          email: bill.patient?.email || 'N/A',
        },
        imaging: {
          requestId: bill.radiologyRequestId || bill.report?.requestId || 'N/A',
          studyId: bill.studyId || bill.report?.studyId || 'N/A',
          modality: bill.modality || bill.report?.modality || 'Radiology',
          procedureName: bill.procedureName || bill.report?.examinationName || 'Diagnostic Examination',
        },
        paymentHistory: bill.paymentHistory || [],
        receipts: (bill.paymentHistory || []).map((p) => ({
          receiptNumber: p.receiptNumber,
          amount: p.amount,
          method: p.paymentMethod,
          paidAt: p.paidAt,
          recordedBy: p.recordedBy,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
};

// 19g. Printable Official Payment Receipt Data
exports.getBillingReceiptPrint = async (req, res, next) => {
  try {
    const { id, receiptId } = req.params;
    const bill = await Bill.findById(id).populate('patient').populate('report');
    if (!bill) return next(new ApiError(404, 'Invoice not found'));

    const receipt = (bill.paymentHistory || []).find(
      (p) => p._id?.toString() === receiptId || p.receiptNumber === receiptId || p.transactionId === receiptId
    );

    if (!receipt) {
      return next(new ApiError(404, `Payment receipt "${receiptId}" not found for this invoice`));
    }

    const hospital = (bill.hospital ? await HospitalSetting.findById(bill.hospital) : null) || (await HospitalSetting.findOne());
    const remainingBalance = Math.max(0, (bill.netAmount || 0) - (bill.paidAmount || 0) + (bill.refundAmount || 0));

    return res.status(200).json({
      success: true,
      data: {
        hospital: {
          name: hospital?.hospitalName || 'HMS Medical Center',
          address: hospital?.address || { street: '100 Healthcare Blvd', city: 'Metropolis', state: 'NY', country: 'USA' },
          phone: hospital?.contactPhone || '+1 (800) 555-0199',
          taxId: hospital?.taxId || 'TAX-HMS-99201',
          currencySymbol: hospital?.currencySymbol || '$',
        },
        receipt: {
          receiptNumber: receipt.receiptNumber,
          transactionId: receipt.transactionId,
          amount: receipt.amount,
          paymentMethod: receipt.paymentMethod,
          paidAt: receipt.paidAt,
          recordedBy: receipt.recordedBy,
          notes: receipt.notes || 'Payment successfully processed',
        },
        invoice: {
          invoiceNumber: bill.invoiceNumber,
          netAmount: bill.netAmount,
          totalPaid: bill.paidAmount,
          remainingBalance,
          paymentStatus: bill.paymentStatus,
        },
        patient: {
          name: bill.patientName || (bill.patient ? `${bill.patient.firstName || ''} ${bill.patient.lastName || ''}`.trim() : 'Patient'),
          patientId: bill.patientId || bill.patient?.patientId || 'HMS-P-GEN',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// 19h. Record Payment for Imaging Invoice (Enforces Non-Overpayment & Status Sync)
exports.recordBillingPayment = async (req, res, next) => {
  try {
    const { invoiceId, billId, paymentAmount, amount: bodyAmt, paymentMethod = 'Cash', transactionId, referenceNumber, notes } = req.body;
    const targetBillId = invoiceId || billId;

    if (!targetBillId) return next(new ApiError(400, 'Invoice / Bill ID is required'));
    const amount = Number(paymentAmount || bodyAmt);
    if (!amount || amount <= 0) return next(new ApiError(400, 'Valid payment amount greater than zero is required'));

    let bill = null;
    if (mongoose.Types.ObjectId.isValid(targetBillId)) {
      bill = await Bill.findById(targetBillId);
    }
    if (!bill) {
      bill = await Bill.findOne({ invoiceNumber: targetBillId });
    }
    if (!bill) return next(new ApiError(404, 'Invoice not found'));

    if (bill.paymentStatus === 'Cancelled') {
      return next(new ApiError(400, 'Cannot collect payment on a cancelled invoice'));
    }

    const currentOutstanding = Math.max(0, Number(((bill.netAmount || 0) - (bill.paidAmount || 0) + (bill.refundAmount || 0)).toFixed(2)));
    if (amount > currentOutstanding + 0.01) {
      return next(new ApiError(400, `Payment amount ($${amount.toFixed(2)}) exceeds remaining outstanding balance ($${currentOutstanding.toFixed(2)})`));
    }

    const currentPaid = Number(bill.paidAmount) || 0;
    const newPaid = Number((currentPaid + amount).toFixed(2));
    bill.paidAmount = newPaid;

    if (newPaid >= Number(bill.netAmount)) {
      bill.paymentStatus = 'Paid';
      bill.invoiceStatus = 'Paid';
    } else {
      bill.paymentStatus = 'Partially Paid';
      bill.invoiceStatus = 'Partially Paid';
    }

    const receiptNumber = `RCPT-RAD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const staffName = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Radiology Billing Staff';

    if (!bill.paymentHistory) bill.paymentHistory = [];
    const paymentRecord = {
      amount,
      paymentMethod,
      transactionId: transactionId || referenceNumber || `TXN-RAD-${Date.now()}`,
      receiptNumber,
      recordedBy: staffName,
      paidAt: new Date(),
      notes: notes || 'Radiology payment recorded',
    };
    bill.paymentHistory.push(paymentRecord);

    await bill.save();

    // Sync status back to linked RadiologyReport
    await RadiologyReport.updateMany(
      { bill: bill._id },
      { billingStatus: bill.paymentStatus }
    );

    await recordAudit(req, 'RECORD_IMAGING_PAYMENT', bill._id, {
      amount,
      paymentMethod,
      receiptNumber,
      paymentStatus: bill.paymentStatus,
    });

    return res.status(200).json({
      success: true,
      message: 'Payment recorded successfully and posted to ledger',
      data: bill,
      receipt: paymentRecord,
    });
  } catch (err) {
    next(err);
  }
};

// 19i. Process Refund for Imaging Invoice (Enforces Strict Paid-Eligible Bounds)
exports.processBillingRefund = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, reason, paymentMethod = 'Cash', notes = '' } = req.body;

    if (!reason || !reason.trim()) {
      return next(new ApiError(400, 'Valid clinical/administrative reason for refund is required'));
    }

    const refAmount = parseFloat(amount);
    if (!refAmount || refAmount <= 0) {
      return next(new ApiError(400, 'Refund amount must be greater than zero'));
    }

    let bill = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      bill = await Bill.findById(id);
    }
    if (!bill) {
      bill = await Bill.findOne({ invoiceNumber: id });
    }
    if (!bill) return next(new ApiError(404, `Invoice "${id}" not found`));

    if (bill.paymentStatus === 'Cancelled') {
      return next(new ApiError(400, 'Cannot refund a cancelled invoice'));
    }

    const paidSoFar = Number(bill.paidAmount) || 0;
    const refundedSoFar = Number(bill.refundAmount) || 0;
    const eligibleRefund = Math.max(0, Number((paidSoFar - refundedSoFar).toFixed(2)));

    if (refAmount > eligibleRefund + 0.01) {
      return next(
        new ApiError(400, `Refund amount ($${refAmount.toFixed(2)}) exceeds eligible paid amount ($${eligibleRefund.toFixed(2)})`)
      );
    }

    const refundId = `REF-RAD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const staffName = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Radiology Billing Manager';

    bill.refundAmount = Number((refundedSoFar + refAmount).toFixed(2));
    if (bill.refundAmount >= bill.paidAmount) {
      bill.paymentStatus = 'Refunded';
      bill.invoiceStatus = 'Refunded';
    } else {
      bill.paymentStatus = 'Partially Refunded';
      bill.invoiceStatus = 'Partially Refunded';
    }

    if (!bill.refundHistory) bill.refundHistory = [];
    const refundRecord = {
      refundId,
      amount: refAmount,
      paymentMethod,
      reason,
      refundedAt: new Date(),
      processedBy: staffName,
      notes,
    };
    bill.refundHistory.unshift(refundRecord);

    await bill.save();

    // Sync status to linked report
    await RadiologyReport.updateMany(
      { bill: bill._id },
      { billingStatus: bill.paymentStatus }
    );

    await recordAudit(req, 'PROCESS_IMAGING_REFUND', bill._id, {
      refundId,
      amount: refAmount,
      reason,
      paymentStatus: bill.paymentStatus,
    });

    return res.status(200).json({
      success: true,
      message: 'Refund processed successfully and recorded in audit log',
      data: bill,
      refund: refundRecord,
    });
  } catch (err) {
    next(err);
  }
};

// 19j. Apply Authorized Discount to Imaging Invoice
exports.applyBillingDiscount = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { discountAmount, discountType = 'fixed', reason, notes = '' } = req.body;

    if (!reason || !reason.trim()) {
      return next(new ApiError(400, 'Mandatory clinical or administrative reason required for discount'));
    }

    const dVal = parseFloat(discountAmount);
    if (isNaN(dVal) || dVal <= 0) {
      return next(new ApiError(400, 'Valid discount amount greater than zero is required'));
    }

    let bill = null;
    if (mongoose.Types.ObjectId.isValid(id)) bill = await Bill.findById(id);
    if (!bill) bill = await Bill.findOne({ invoiceNumber: id });
    if (!bill) return next(new ApiError(404, 'Invoice not found'));

    if (bill.paymentStatus === 'Cancelled') {
      return next(new ApiError(400, 'Cannot apply discount to a cancelled invoice'));
    }

    let calculatedDiscount = 0;
    if (discountType === 'percentage') {
      calculatedDiscount = Number(((bill.totalAmount * dVal) / 100).toFixed(2));
    } else {
      calculatedDiscount = Number(dVal.toFixed(2));
    }

    if (calculatedDiscount > bill.totalAmount) {
      return next(new ApiError(400, 'Discount amount cannot exceed total gross bill amount'));
    }

    const staffName = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Authorized Admin';
    bill.discount = calculatedDiscount;
    bill.discountReason = reason;
    bill.discountApprovedBy = staffName;

    const netAmount = Math.max(0, Number((bill.totalAmount - calculatedDiscount + (bill.tax || 0)).toFixed(2)));
    bill.netAmount = netAmount;

    if (bill.paidAmount >= netAmount && netAmount > 0) {
      bill.paymentStatus = 'Paid';
      bill.invoiceStatus = 'Paid';
    }

    await bill.save();

    await RadiologyReport.updateMany(
      { bill: bill._id },
      { discount: calculatedDiscount, finalAmount: netAmount }
    );

    await recordAudit(req, 'APPLY_IMAGING_DISCOUNT', bill._id, {
      discountAmount: calculatedDiscount,
      discountType,
      reason,
      netAmount,
    });

    return res.status(200).json({
      success: true,
      message: 'Discount applied successfully',
      data: bill,
    });
  } catch (err) {
    next(err);
  }
};

// 19k. Cancel / Void Imaging Invoice
exports.cancelBillingInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { cancellationReason } = req.body;

    if (!cancellationReason || !cancellationReason.trim()) {
      return next(new ApiError(400, 'Mandatory cancellation reason is required'));
    }

    let bill = null;
    if (mongoose.Types.ObjectId.isValid(id)) bill = await Bill.findById(id);
    if (!bill) bill = await Bill.findOne({ invoiceNumber: id });
    if (!bill) return next(new ApiError(404, 'Invoice not found'));

    if (bill.paymentStatus === 'Cancelled') {
      return next(new ApiError(400, 'Invoice is already cancelled'));
    }

    // Check if unrefunded payments exist
    const paidSoFar = Number(bill.paidAmount) || 0;
    const refundedSoFar = Number(bill.refundAmount) || 0;
    if (paidSoFar > refundedSoFar) {
      return next(
        new ApiError(
          400,
          `Cannot cancel invoice with unrefunded collections ($${(paidSoFar - refundedSoFar).toFixed(2)}). Please process a refund first.`
        )
      );
    }

    const staffName = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Billing Administrator';
    bill.paymentStatus = 'Cancelled';
    bill.invoiceStatus = 'Cancelled';
    bill.cancellationReason = cancellationReason;
    bill.cancelledAt = new Date();
    bill.cancelledBy = staffName;

    await bill.save();

    // Reset report billingStatus to Unbilled
    await RadiologyReport.updateMany(
      { bill: bill._id },
      { billingStatus: 'Unbilled' }
    );

    await recordAudit(req, 'CANCEL_IMAGING_INVOICE', bill._id, {
      cancellationReason,
      invoiceNumber: bill.invoiceNumber,
    });

    return res.status(200).json({
      success: true,
      message: 'Invoice cancelled successfully',
      data: bill,
    });
  } catch (err) {
    next(err);
  }
};

// 19l. Send Payment Reminder Notification
exports.sendPaymentReminder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { channel = 'Email', notes = '' } = req.body;

    let bill = null;
    if (mongoose.Types.ObjectId.isValid(id)) bill = await Bill.findById(id);
    if (!bill) bill = await Bill.findOne({ invoiceNumber: id });
    if (!bill) return next(new ApiError(404, 'Invoice not found'));

    const outstanding = Math.max(0, Number(((bill.netAmount || 0) - (bill.paidAmount || 0) + (bill.refundAmount || 0)).toFixed(2)));
    if (outstanding <= 0) {
      return next(new ApiError(400, 'Invoice has no outstanding balance to remind'));
    }

    if (bill.patient) {
      await Notification.create({
        recipient: bill.patient,
        type: 'billing',
        title: `Payment Reminder: Invoice ${bill.invoiceNumber}`,
        message: `An outstanding balance of $${outstanding.toFixed(2)} is due for your ${bill.procedureName || 'Diagnostic Imaging'} procedure.`,
        hospital: bill.hospital,
      });
    }

    if (!bill.reminders) bill.reminders = [];
    const reminder = {
      sentAt: new Date(),
      sentBy: req.user?.email || 'Billing Department',
      channel,
      notes,
    };
    bill.reminders.push(reminder);
    await bill.save();

    await recordAudit(req, 'SEND_PAYMENT_REMINDER', bill._id, {
      invoiceNumber: bill.invoiceNumber,
      channel,
      outstanding,
    });

    return res.status(200).json({
      success: true,
      message: 'Payment reminder sent successfully',
      data: reminder,
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 22. Longitudinal Imaging Records Directory & Dashboard Summary
// ─────────────────────────────────────────────────────────────────

const computeImagingRecordsKPIs = (reports = []) => {
  const patientSet = new Set();
  let totalStudies = 0;
  let xrayRecords = 0;
  let ctRecords = 0;
  let mriRecords = 0;
  let ultrasoundRecords = 0;
  let otherRecords = 0;
  let reportsAvailable = 0;
  let pendingReports = 0;
  let releasedReports = 0;
  let withAttachments = 0;

  reports.forEach((r) => {
    const patKey = r.patient?._id ? r.patient._id.toString() : (r.patient ? r.patient.toString() : (r.patientId || ''));
    if (patKey) patientSet.add(patKey);

    if (r.studyId || ['Scheduled', 'Patient Ready', 'In Progress', 'Images Acquired', 'Quality Check', 'Completed', 'Report Draft', 'Report Pending Verification', 'Under Review', 'Verified', 'Released'].includes(r.status)) {
      totalStudies++;
    }

    const mod = (r.modality || '').toLowerCase();
    if (mod.includes('x-ray') || mod.includes('xray') || mod.includes('cr') || mod.includes('dr')) {
      xrayRecords++;
    } else if (mod.includes('ct') || mod.includes('computed tomography')) {
      ctRecords++;
    } else if (mod.includes('mri') || mod.includes('magnetic resonance')) {
      mriRecords++;
    } else if (mod.includes('ultrasound') || mod.includes('us') || mod.includes('sonograph')) {
      ultrasoundRecords++;
    } else {
      otherRecords++;
    }

    const hasReport = ['Report Draft', 'Report Pending Verification', 'Under Review', 'Verified', 'Released'].includes(r.status) || Boolean(r.findings && r.findings.trim());
    if (hasReport) reportsAvailable++;

    if (['Completed', 'Report Draft', 'Report Pending Verification', 'Under Review', 'Returned for Correction'].includes(r.status)) {
      pendingReports++;
    }

    if (r.isReleased || r.status === 'Released') {
      releasedReports++;
    }

    if (Array.isArray(r.attachments) && r.attachments.length > 0) {
      withAttachments++;
    }
  });

  return {
    totalRecords: reports.length,
    totalPatients: patientSet.size,
    totalStudies,
    xrayRecords,
    ctRecords,
    mriRecords,
    ultrasoundRecords,
    otherRecords,
    reportsAvailable,
    pendingReports,
    releasedReports,
    withAttachments,
  };
};

exports.getImagingRecordsSummary = async (req, res, next) => {
  try {
    const { startDate, endDate, datePreset, modality, branch } = req.query;
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;

    const filter = {};
    if (hospitalId) filter.hospital = hospitalId;
    if (branch && branch !== 'all') filter.hospitalBranch = branch;
    if (modality && modality !== 'all') filter.modality = modality;

    // RBAC: Patient isolation
    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      filter.$and = filter.$and || [];
      filter.$and.push(
        { $or: [{ patient: req.user._id }, { patientId: req.user.patientId }] },
        { $or: [{ isReleased: true }, { status: 'Released' }] }
      );
    }

    // Date range
    const now = new Date();
    if (datePreset === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      filter.createdAt = { $gte: start, $lte: end };
    } else if (datePreset === 'week') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      filter.createdAt = { $gte: start, $lte: now };
    } else if (datePreset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      filter.createdAt = { $gte: start, $lte: now };
    } else if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = e;
      }
    }

    const allReports = await RadiologyReport.find(filter)
      .select('patient patientId modality status isReleased findings attachments studyId')
      .lean();

    const summary = computeImagingRecordsKPIs(allReports);

    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    next(err);
  }
};

exports.getImagingRecords = async (req, res, next) => {
  try {
    const {
      search,
      modality,
      procedure,
      studyStatus,
      reportStatus,
      radiologist,
      doctor,
      branch,
      hasAttachments,
      cardFilter,
      startDate,
      endDate,
      datePreset,
      sortBy = 'createdAt',
      order = 'desc',
      page = 1,
      limit = 20,
    } = req.query;

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    const filter = {};
    if (hospitalId) filter.hospital = hospitalId;
    if (branch && branch !== 'all') filter.hospitalBranch = branch;
    if (modality && modality !== 'all') filter.modality = modality;
    if (procedure && procedure !== 'all') filter.examinationName = { $regex: procedure, $options: 'i' };
    if (doctor && doctor !== 'all') filter.doctor = doctor;
    if (radiologist && radiologist !== 'all') {
      filter.$or = [{ assignedRadiologist: radiologist }, { verifiedBy: radiologist }];
    }

    if (studyStatus && studyStatus !== 'all') {
      filter.status = studyStatus;
    }

    if (reportStatus && reportStatus !== 'all') {
      if (reportStatus === 'Released') {
        filter.$or = [{ isReleased: true }, { status: 'Released' }];
      } else if (reportStatus === 'Unreleased') {
        filter.isReleased = false;
        filter.status = { $ne: 'Released' };
      } else {
        filter.status = reportStatus;
      }
    }

    if (hasAttachments === 'with') {
      filter['attachments.0'] = { $exists: true };
    } else if (hasAttachments === 'without') {
      filter.attachments = { $size: 0 };
    }

    // RBAC: Patient isolation
    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      filter.$and = filter.$and || [];
      filter.$and.push(
        { $or: [{ patient: req.user._id }, { patientId: req.user.patientId }] },
        { $or: [{ isReleased: true }, { status: 'Released' }] }
      );
    }

    // Card Quick Filter
    if (cardFilter) {
      if (cardFilter === 'totalStudies') {
        filter.$or = [
          { studyId: { $exists: true, $ne: '' } },
          { status: { $in: ['Scheduled', 'Patient Ready', 'In Progress', 'Images Acquired', 'Quality Check', 'Completed', 'Report Draft', 'Report Pending Verification', 'Under Review', 'Verified', 'Released'] } },
        ];
      } else if (cardFilter === 'xrayRecords') {
        filter.modality = { $regex: /x-ray|xray|cr|dr/i };
      } else if (cardFilter === 'ctRecords') {
        filter.modality = { $regex: /^ct\b|computed tomography/i };
      } else if (cardFilter === 'mriRecords') {
        filter.modality = { $regex: /^mri\b|magnetic resonance/i };
      } else if (cardFilter === 'ultrasoundRecords') {
        filter.modality = { $regex: /ultrasound|us\b|sonograph/i };
      } else if (cardFilter === 'otherRecords') {
        filter.modality = { $not: /x-ray|xray|cr|dr|^ct\b|computed tomography|^mri\b|magnetic resonance|ultrasound|us\b|sonograph/i };
      } else if (cardFilter === 'reportsAvailable') {
        filter.$or = [
          { status: { $in: ['Report Draft', 'Report Pending Verification', 'Under Review', 'Verified', 'Released'] } },
          { findings: { $exists: true, $ne: '' } },
        ];
      } else if (cardFilter === 'pendingReports') {
        filter.status = { $in: ['Completed', 'Report Draft', 'Report Pending Verification', 'Under Review', 'Returned for Correction'] };
      } else if (cardFilter === 'releasedReports') {
        filter.$or = [{ isReleased: true }, { status: 'Released' }];
      } else if (cardFilter === 'withAttachments') {
        filter['attachments.0'] = { $exists: true };
      }
    }

    // Date range
    const now = new Date();
    if (datePreset === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      filter.createdAt = { $gte: start, $lte: end };
    } else if (datePreset === 'week') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      filter.createdAt = { $gte: start, $lte: now };
    } else if (datePreset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      filter.createdAt = { $gte: start, $lte: now };
    } else if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = e;
      }
    }

    if (search && search.trim()) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      const searchConditions = [
        { requestId: searchRegex },
        { studyId: searchRegex },
        { accessionNumber: searchRegex },
        { reportId: searchRegex },
        { examinationName: searchRegex },
        { patientName: searchRegex },
        { patientId: searchRegex },
        { bodyPart: searchRegex },
      ];
      if (filter.$or) {
        filter.$and = filter.$and || [];
        filter.$and.push({ $or: searchConditions });
      } else {
        filter.$or = searchConditions;
      }
    }

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.max(1, parseInt(limit) || 20);
    const skip = (pageNum - 1) * limitNum;

    const sortOptions = {};
    sortOptions[sortBy] = order === 'asc' ? 1 : -1;

    const baseTenantFilter = hospitalId ? { hospital: hospitalId } : {};
    if (userRole === 'PATIENT') {
      baseTenantFilter.$and = [
        { $or: [{ patient: req.user._id }, { patientId: req.user.patientId }] },
        { $or: [{ isReleased: true }, { status: 'Released' }] },
      ];
    }

    const [records, total, allTenantReports] = await Promise.all([
      RadiologyReport.find(filter)
        .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup email')
        .populate('doctor', 'firstName lastName department specialization email phone')
        .populate('assignedTechnician', 'firstName lastName')
        .populate('assignedRadiologist', 'firstName lastName')
        .populate('verifiedBy', 'firstName lastName')
        .populate('appointment')
        .populate('bill', 'invoiceNumber paymentStatus netAmount paidAmount')
        .sort(sortOptions)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      RadiologyReport.countDocuments(filter),
      RadiologyReport.find(baseTenantFilter)
        .select('patient patientId modality status isReleased findings attachments studyId')
        .lean(),
    ]);

    const summary = computeImagingRecordsKPIs(allTenantReports);

    // Decorate 19 worklist columns
    const decorated = records.map((r) => {
      const patientFullName = r.patientName || (r.patient?.firstName ? `${r.patient.firstName} ${r.patient.lastName || ''}`.trim() : 'Patient');
      const patientIdDisplay = r.patientId || r.patient?.patientId || 'N/A';
      const doctorFullName = r.doctorName || (r.doctor?.firstName ? `Dr. ${r.doctor.firstName} ${r.doctor.lastName || ''}`.trim() : 'Attending Physician');
      const radiologistName = r.assignedRadiologist?.firstName
        ? `Dr. ${r.assignedRadiologist.firstName} ${r.assignedRadiologist.lastName || ''}`.trim()
        : (r.verifiedBy?.firstName ? `Dr. ${r.verifiedBy.firstName} ${r.verifiedBy.lastName || ''}`.trim() : 'Unassigned');

      const isReleased = Boolean(r.isReleased || r.status === 'Released');
      const reportStatusDisplay = ['Report Draft', 'Report Pending Verification', 'Under Review', 'Verified', 'Released', 'Returned for Correction'].includes(r.status)
        ? r.status
        : (r.findings ? 'Report Draft' : 'Pending Interpretation');

      const attachmentsCount = (r.attachments || []).length;

      return {
        _id: r._id,
        id: r._id,
        recordId: r.reportId || r._id,
        patientId: patientIdDisplay,
        patientName: patientFullName,
        studyId: r.studyId || r.accessionNumber || 'N/A',
        accessionNumber: r.accessionNumber || r.studyId || 'N/A',
        requestId: r.requestId || 'N/A',
        appointmentId: r.appointmentId || r.appointment?.appointmentId || 'N/A',
        modality: r.modality || 'General',
        procedureName: r.examinationName || 'Diagnostic Imaging',
        bodyPart: r.bodyPart || 'Not specified',
        studyDate: r.studyDate || r.scheduledDate || r.createdAt,
        referringDoctor: doctorFullName,
        assignedRadiologist: radiologistName,
        studyStatus: r.status,
        reportStatus: reportStatusDisplay,
        reportReleaseStatus: isReleased ? 'Released' : 'Unreleased',
        isReleased,
        attachmentAvailability: attachmentsCount > 0 ? `${attachmentsCount} file${attachmentsCount > 1 ? 's' : ''}` : 'No attachments',
        attachmentCount: attachmentsCount,
        branch: r.hospitalBranch || r.branchCode || 'Main Campus',
        priority: r.priority || 'Routine',
        isCritical: Boolean(r.isCritical),
        version: r.version || 1,
        amendmentsCount: (r.amendments || []).length,
        attachments: r.attachments || [],
        createdAt: r.createdAt,
        updatedAt: r.updatedAt || r.createdAt,
      };
    });

    return res.status(200).json({
      success: true,
      data: decorated,
      summary,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 23. Single Imaging Record Details with Full Population & IDOR Guard
// ─────────────────────────────────────────────────────────────────
exports.getImagingRecordById = async (req, res, next) => {
  try {
    const record = await RadiologyReport.findById(req.params.id)
      .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup address email')
      .populate('doctor', 'firstName lastName department specialization email phone')
      .populate('assignedTechnician', 'firstName lastName email phone')
      .populate('assignedRadiologist', 'firstName lastName email phone')
      .populate('performedBy', 'firstName lastName')
      .populate('reportSubmittedBy', 'firstName lastName')
      .populate('verifiedBy', 'firstName lastName')
      .populate('releasedBy', 'firstName lastName')
      .populate('returnedBy', 'firstName lastName')
      .populate('criticalAcknowledgedBy', 'firstName lastName')
      .populate('bill')
      .populate('equipment', 'name modality room status')
      .populate('appointment')
      .lean();

    if (!record) return next(new ApiError(404, 'Imaging record not found'));

    // RBAC: Patient isolation & IDOR Guard
    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      const reqUserId = req.user?._id?.toString();
      const reqPatId = req.user?.patientId;
      const recPatientUserId = record.patient?._id?.toString() || (record.patient ? record.patient.toString() : '');
      const recPatientId = record.patientId || record.patient?.patientId;

      const isOwner = (reqUserId && recPatientUserId === reqUserId) || (reqPatId && recPatientId === reqPatId);
      if (!isOwner) {
        return next(new ApiError(403, 'Access denied: You are not authorized to view another patient imaging record'));
      }

      // Patient view restriction: Only released reports
      if (!record.isReleased && record.status !== 'Released') {
        record.findings = 'The diagnostic report for this study is currently undergoing verification by the interpreting radiologist. It will become viewable once officially released.';
        record.impression = 'Pending official release';
        record.recommendations = 'Please contact your referring physician or radiology department for details.';
      }
    }

    return res.status(200).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 23b. Record Activity & Audit Event Timeline
// ─────────────────────────────────────────────────────────────────
exports.getRecordTimeline = async (req, res, next) => {
  try {
    const record = await RadiologyReport.findById(req.params.id)
      .populate('patient', 'firstName lastName patientId')
      .populate('doctor', 'firstName lastName')
      .populate('assignedTechnician', 'firstName lastName')
      .populate('assignedRadiologist', 'firstName lastName')
      .populate('verifiedBy', 'firstName lastName')
      .populate('releasedBy', 'firstName lastName')
      .lean();

    if (!record) return next(new ApiError(404, 'Imaging record not found'));

    const timeline = [];

    // 1. Request Created
    if (record.createdAt) {
      timeline.push({
        event: 'REQUEST_CREATED',
        title: 'Imaging Request Initiated',
        description: `Order placed for ${record.examinationName || 'Procedure'} (${record.modality}) with priority ${record.priority || 'Routine'}`,
        timestamp: record.createdAt,
        user: record.doctor ? `Dr. ${record.doctor.firstName} ${record.doctor.lastName || ''}`.trim() : (record.doctorName || 'Ordering Doctor'),
        badge: 'Order Created',
        icon: 'ClipboardList',
      });
    }

    // 2. Scheduled Slot
    if (record.scheduledDate) {
      timeline.push({
        event: 'APPOINTMENT_SCHEDULED',
        title: 'Appointment Scheduled',
        description: `Scheduled for ${new Date(record.scheduledDate).toLocaleDateString()} at ${record.scheduledTime || 'TBD'} in ${record.scheduledRoom || 'Radiology Suite'}`,
        timestamp: record.scheduledDate,
        user: 'Scheduling Desk',
        badge: 'Scheduled',
        icon: 'Calendar',
      });
    }

    // 3. Scan Started / Checked In
    if (record.studyStartedAt) {
      timeline.push({
        event: 'STUDY_STARTED',
        title: 'Patient Checked In & Scan Started',
        description: `Patient positioned and scan acquisition commenced for ${record.examinationName}`,
        timestamp: record.studyStartedAt,
        user: record.performedBy ? `${record.performedBy.firstName} ${record.performedBy.lastName || ''}`.trim() : 'Technologist',
        badge: 'In Progress',
        icon: 'Play',
      });
    }

    // 4. Study Completed
    if (record.studyCompletedAt) {
      timeline.push({
        event: 'STUDY_COMPLETED',
        title: 'Scan Acquisition Completed',
        description: `Imaging acquisition finalized. Accession ${record.accessionNumber || 'N/A'} registered with ${record.imageCount || 'DICOM'} images`,
        timestamp: record.studyCompletedAt,
        user: record.assignedTechnician ? `${record.assignedTechnician.firstName} ${record.assignedTechnician.lastName || ''}`.trim() : 'Technologist',
        badge: 'Completed',
        icon: 'CheckCircle2',
      });
    }

    // 5. Report Drafted
    if (record.reportSubmittedAt) {
      timeline.push({
        event: 'REPORT_DRAFTED',
        title: 'Diagnostic Interpretation Submitted',
        description: `Preliminary radiological interpretation drafted and forwarded for clinical verification`,
        timestamp: record.reportSubmittedAt,
        user: record.reportSubmittedBy ? `${record.reportSubmittedBy.firstName} ${record.reportSubmittedBy.lastName || ''}`.trim() : 'Reporting Radiologist',
        badge: 'Drafted',
        icon: 'FileText',
      });
    }

    // 6. Report Verified
    if (record.verifiedAt) {
      timeline.push({
        event: 'REPORT_VERIFIED',
        title: 'Diagnostic Sign-off & Verification',
        description: `Report verified and electronically signed with clinical impression`,
        timestamp: record.verifiedAt,
        user: record.verifiedBy ? `Dr. ${record.verifiedBy.firstName} ${record.verifiedBy.lastName || ''}`.trim() : 'Interpreting Radiologist',
        badge: 'Verified',
        icon: 'ShieldCheck',
      });
    }

    // 7. Report Released
    if (record.releasedAt) {
      timeline.push({
        event: 'REPORT_RELEASED',
        title: 'Report Released to EMR & Patient Portal',
        description: `Verified diagnostic findings published and made accessible across electronic health records`,
        timestamp: record.releasedAt,
        user: record.releasedBy ? `${record.releasedBy.firstName} ${record.releasedBy.lastName || ''}`.trim() : 'Authorized Staff',
        badge: 'Released',
        icon: 'Eye',
      });
    }

    // 8. Amendments
    if (Array.isArray(record.amendments)) {
      record.amendments.forEach((am, idx) => {
        timeline.push({
          event: 'REPORT_AMENDED',
          title: `Diagnostic Amendment (v${am.version || idx + 2})`,
          description: `Clinical update: ${am.amendmentReason || 'Clinical addendum appended'}`,
          timestamp: am.amendedAt || new Date(),
          user: am.amendedByName || 'Attending Radiologist',
          badge: 'Amended',
          icon: 'RotateCcw',
        });
      });
    }

    // 9. Attachments
    if (Array.isArray(record.attachments)) {
      record.attachments.forEach((att) => {
        timeline.push({
          event: 'ATTACHMENT_ADDED',
          title: `Document Uploaded: ${att.name || 'Attachment'}`,
          description: `Category: ${att.category || 'General'} (${att.size ? `${(att.size / 1024).toFixed(0)} KB` : 'file'})`,
          timestamp: att.uploadedAt || record.updatedAt,
          user: att.uploadedBy || 'Radiology Staff',
          badge: 'Attachment',
          icon: 'Paperclip',
        });
      });
    }

    // 10. Audit Log Events
    try {
      const auditLogs = await AuditLog.find({ resourceId: record._id.toString() })
        .sort({ timestamp: -1 })
        .limit(20)
        .lean();

      auditLogs.forEach((log) => {
        if (!timeline.some((t) => t.event === log.action)) {
          timeline.push({
            event: log.action,
            title: log.action.replace(/_/g, ' '),
            description: log.details?.notes || log.details?.reason || 'System operation executed',
            timestamp: log.timestamp || log.createdAt,
            user: log.userEmail || 'System',
            badge: 'Audit Event',
            icon: 'Activity',
          });
        }
      });
    } catch (_) {}

    // Sort chronologically (newest first)
    timeline.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return res.status(200).json({ success: true, data: timeline });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 23c. Patient Longitudinal Imaging History & IDOR Protection
// ─────────────────────────────────────────────────────────────────
exports.getPatientImagingHistory = async (req, res, next) => {
  try {
    const patientIdentifier = req.params.id;

    // RBAC: IDOR check for patients
    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      const reqUserId = req.user?._id?.toString();
      const reqPatId = req.user?.patientId;
      if (patientIdentifier !== reqUserId && patientIdentifier !== reqPatId) {
        return next(new ApiError(403, 'Access denied: You may only view your own imaging history'));
      }
    }

    let patientUser = null;
    if (mongoose.Types.ObjectId.isValid(patientIdentifier)) {
      patientUser = await User.findById(patientIdentifier)
        .select('firstName lastName patientId email phone gender dateOfBirth bloodGroup address hospital')
        .lean();
    }
    if (!patientUser) {
      patientUser = await User.findOne({ patientId: patientIdentifier })
        .select('firstName lastName patientId email phone gender dateOfBirth bloodGroup address hospital')
        .lean();
    }

    const query = {
      $or: [
        { patient: patientUser ? patientUser._id : (mongoose.Types.ObjectId.isValid(patientIdentifier) ? patientIdentifier : null) },
        { patientId: patientUser?.patientId || patientIdentifier },
      ].filter((q) => Object.values(q)[0] !== null),
    };

    if (userRole === 'PATIENT') {
      query.$and = [{ $or: [{ isReleased: true }, { status: 'Released' }] }];
    }

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    if (hospitalId) query.hospital = hospitalId;

    const reports = await RadiologyReport.find(query)
      .populate('doctor', 'firstName lastName department specialization')
      .populate('assignedRadiologist', 'firstName lastName')
      .populate('assignedTechnician', 'firstName lastName')
      .populate('verifiedBy', 'firstName lastName')
      .populate('equipment', 'name modality room')
      .populate('bill', 'invoiceNumber paymentStatus netAmount')
      .sort({ studyDate: -1, createdAt: -1 })
      .lean();

    const distinctModalities = [...new Set(reports.map((r) => r.modality).filter(Boolean))];
    const verifiedReports = reports.filter((r) => ['Verified', 'Released'].includes(r.status)).length;
    const releasedReports = reports.filter((r) => r.isReleased || r.status === 'Released').length;

    const patientProfile = patientUser || {
      _id: patientIdentifier,
      patientId: reports[0]?.patientId || patientIdentifier,
      firstName: reports[0]?.patientName?.split(' ')[0] || 'Patient',
      lastName: reports[0]?.patientName?.split(' ').slice(1).join(' ') || '',
      gender: reports[0]?.patientGender || 'Unspecified',
      dateOfBirth: reports[0]?.patientDob || null,
      phone: reports[0]?.patientPhone || '',
    };

    const summary = {
      totalStudies: reports.length,
      distinctModalities,
      verifiedReports,
      releasedReports,
      latestStudyDate: reports[0]?.studyDate || reports[0]?.createdAt || null,
    };

    return res.status(200).json({
      success: true,
      data: {
        patient: patientProfile,
        records: reports,
        reports,
        history: reports,
        summary,
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 23d. Secure Imaging Attachment Management (Upload, List, Delete)
// ─────────────────────────────────────────────────────────────────
exports.uploadRecordAttachmentFile = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { category = 'Clinical Image', name: customName } = req.body;

    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      return next(new ApiError(403, 'Patients cannot upload documents directly to clinical radiology records'));
    }

    const report = await RadiologyReport.findById(id);
    if (!report) return next(new ApiError(404, 'Imaging record not found'));

    if (!req.file) {
      return next(new ApiError(400, 'No file was uploaded or file format is unsupported'));
    }

    const uploaderName = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Staff';
    const attachmentObj = {
      name: customName || req.file.originalname || req.file.filename,
      url: `/api/v1/auth/documents/${req.file.filename}`,
      fileType: req.file.mimetype || 'image/jpeg',
      size: req.file.size || 0,
      category,
      uploadedBy: uploaderName,
      uploadedById: req.user?._id || null,
      uploadedAt: new Date(),
    };

    if (!report.attachments) report.attachments = [];
    report.attachments.push(attachmentObj);

    await report.save();

    await recordAudit(req, 'UPLOAD_IMAGING_ATTACHMENT', report._id, {
      attachmentName: attachmentObj.name,
      fileType: attachmentObj.fileType,
      size: attachmentObj.size,
      category,
    });

    return res.status(201).json({
      success: true,
      message: 'Attachment successfully uploaded and attached to imaging record',
      data: report.attachments,
    });
  } catch (err) {
    next(err);
  }
};

exports.addRecordAttachment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, url, fileType = 'image/jpeg', size = 0, category = 'General' } = req.body;

    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      return next(new ApiError(403, 'Patients cannot add attachments to clinical records'));
    }

    if (!name || !url) {
      return next(new ApiError(400, 'Attachment name and URL reference are required'));
    }

    const report = await RadiologyReport.findById(id);
    if (!report) return next(new ApiError(404, 'Imaging record not found'));

    const uploaderName = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Staff';
    const attachmentObj = {
      name,
      url,
      fileType,
      size: Number(size) || 0,
      category,
      uploadedBy: uploaderName,
      uploadedById: req.user?._id || null,
      uploadedAt: new Date(),
    };

    if (!report.attachments) report.attachments = [];
    report.attachments.push(attachmentObj);

    await report.save();

    await recordAudit(req, 'ADD_IMAGING_ATTACHMENT', report._id, {
      attachmentName: name,
      category,
      url,
    });

    return res.status(201).json({
      success: true,
      message: 'Attachment reference saved successfully',
      data: report.attachments,
    });
  } catch (err) {
    next(err);
  }
};

exports.deleteRecordAttachment = async (req, res, next) => {
  try {
    const { id, attachmentId } = req.params;

    const userRole = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toUpperCase();
    if (userRole === 'PATIENT') {
      return next(new ApiError(403, 'Patients cannot remove clinical attachments'));
    }

    const report = await RadiologyReport.findById(id);
    if (!report) return next(new ApiError(404, 'Imaging record not found'));

    const initialLen = report.attachments.length;
    report.attachments = report.attachments.filter((a) => a._id?.toString() !== attachmentId?.toString());

    if (report.attachments.length === initialLen) {
      return next(new ApiError(404, 'Attachment not found on this record'));
    }

    await report.save();

    await recordAudit(req, 'DELETE_IMAGING_ATTACHMENT', report._id, {
      attachmentId,
    });

    return res.status(200).json({
      success: true,
      message: 'Attachment removed successfully',
      data: report.attachments,
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 23e. Printable Record Diagnostic Sheet & Patient History
// ─────────────────────────────────────────────────────────────────
exports.getImagingRecordPrint = async (req, res, next) => {
  try {
    const report = await RadiologyReport.findById(req.params.id)
      .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup address')
      .populate('doctor', 'firstName lastName department specialization')
      .populate('assignedRadiologist', 'firstName lastName')
      .populate('verifiedBy', 'firstName lastName')
      .populate('releasedBy', 'firstName lastName')
      .populate('equipment', 'name modality room')
      .lean();

    if (!report) return next(new ApiError(404, 'Imaging record not found'));

    // Hospital Branding
    let hospital = null;
    if (report.hospital) {
      hospital = await HospitalSetting.findById(report.hospital).lean();
    }
    if (!hospital) {
      hospital = await HospitalSetting.findOne({}).lean();
    }

    const isReleased = Boolean(report.isReleased || report.status === 'Released');
    const isVerified = Boolean(report.status === 'Verified' || isReleased);
    const watermark = isReleased
      ? 'OFFICIAL RELEASED REPORT'
      : (isVerified ? 'VERIFIED REPORT' : 'PRELIMINARY — NOT FINAL');

    const printData = {
      hospital: {
        name: hospital?.hospitalName || 'Metropolitan General Hospital',
        branch: report.hospitalBranch || 'Central Diagnostic Center',
        address: hospital?.address || '100 Medical Center Parkway',
        phone: hospital?.contactPhone || '+1 (555) 019-2834',
        email: hospital?.contactEmail || 'radiology@hospital.org',
      },
      patient: {
        fullName: report.patientName || (report.patient ? `${report.patient.firstName || ''} ${report.patient.lastName || ''}`.trim() : 'Patient'),
        patientId: report.patientId || report.patient?.patientId || 'HMS-PAT-001',
        gender: report.patient?.gender || 'N/A',
        age: report.patient?.dateOfBirth ? Math.floor((new Date() - new Date(report.patient.dateOfBirth)) / (365.25 * 24 * 60 * 60 * 1000)) : 'N/A',
        bloodGroup: report.patient?.bloodGroup || 'N/A',
        phone: report.patient?.phone || 'N/A',
      },
      study: {
        recordId: report.reportId || report._id,
        studyId: report.studyId || report.accessionNumber || 'N/A',
        requestId: report.requestId || 'N/A',
        accessionNumber: report.accessionNumber || 'N/A',
        modality: report.modality,
        procedureName: report.examinationName,
        bodyPart: report.bodyPart,
        clinicalIndication: report.clinicalIndication || 'None provided',
        contrastRequired: report.contrastRequired ? 'Yes' : 'No',
        studyDate: report.studyDate || report.createdAt,
        equipment: report.equipment?.name || 'Standard System',
      },
      report: {
        findings: report.findings || 'No formal findings recorded.',
        impression: report.impression || 'Pending interpretation.',
        recommendations: report.recommendations || 'None.',
        technique: report.technique || 'Standard protocol.',
        radiationDose: report.radiationDose || 'Within diagnostic limits',
        version: report.version || 1,
        status: report.status,
        verifiedAt: report.verifiedAt,
        verifiedBy: report.verifiedBy ? `Dr. ${report.verifiedBy.firstName} ${report.verifiedBy.lastName || ''}`.trim() : null,
        releasedAt: report.releasedAt,
        releasedBy: report.releasedBy ? `${report.releasedBy.firstName} ${report.releasedBy.lastName || ''}`.trim() : null,
      },
      watermark,
      amendments: report.amendments || [],
    };

    return res.status(200).json({ success: true, data: printData });
  } catch (err) {
    next(err);
  }
};

exports.getPatientHistoryPrint = async (req, res, next) => {
  try {
    const patientIdentifier = req.params.id;

    let patientUser = null;
    if (mongoose.Types.ObjectId.isValid(patientIdentifier)) {
      patientUser = await User.findById(patientIdentifier).lean();
    }
    if (!patientUser) {
      patientUser = await User.findOne({ patientId: patientIdentifier }).lean();
    }

    const query = {
      $or: [
        { patient: patientUser ? patientUser._id : (mongoose.Types.ObjectId.isValid(patientIdentifier) ? patientIdentifier : null) },
        { patientId: patientUser?.patientId || patientIdentifier },
      ].filter((q) => Object.values(q)[0] !== null),
    };

    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    if (hospitalId) query.hospital = hospitalId;

    const reports = await RadiologyReport.find(query)
      .populate('doctor', 'firstName lastName')
      .populate('verifiedBy', 'firstName lastName')
      .sort({ studyDate: -1, createdAt: -1 })
      .lean();

    let hospital = null;
    if (hospitalId) hospital = await HospitalSetting.findById(hospitalId).lean();
    if (!hospital) hospital = await HospitalSetting.findOne({}).lean();

    return res.status(200).json({
      success: true,
      data: {
        hospital: {
          name: hospital?.hospitalName || 'Metropolitan General Hospital',
          phone: hospital?.contactPhone || '+1 (555) 019-2834',
        },
        patient: {
          fullName: patientUser ? `${patientUser.firstName} ${patientUser.lastName || ''}`.trim() : (reports[0]?.patientName || 'Patient'),
          patientId: patientUser?.patientId || reports[0]?.patientId || patientIdentifier,
          gender: patientUser?.gender || 'N/A',
          dob: patientUser?.dateOfBirth,
        },
        studies: reports.map((r) => ({
          date: r.studyDate || r.createdAt,
          modality: r.modality,
          procedure: r.examinationName,
          accession: r.accessionNumber || r.studyId,
          doctor: r.doctor ? `Dr. ${r.doctor.firstName} ${r.doctor.lastName || ''}`.trim() : r.doctorName,
          status: r.status,
          isReleased: Boolean(r.isReleased || r.status === 'Released'),
          findingsSummary: r.impression || r.findings || 'Report pending',
        })),
      },
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 24. Active Radiology Staff for Assignments
// ─────────────────────────────────────────────────────────────────
exports.getRadiologyStaff = async (req, res, next) => {
  try {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;

    const query = {
      $and: [
        {
          $or: [
            { roleName: { $regex: /radiolog|technician|imaging/i } },
            { department: { $regex: /radiolog|imaging/i } },
          ],
        },
      ],
      isActive: true,
    };

    if (hospitalId) {
      query.$and.push({ hospital: hospitalId });
    }

    const staff = await User.find(query)
      .select('firstName lastName roleName department specialization email phone')
      .sort({ firstName: 1 })
      .lean();

    res.status(200).json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────────────────────────────
// 25. Radiology & Imaging Application Settings
// ─────────────────────────────────────────────────────────────────

exports.getRadiologySettings = async (req, res, next) => {
  try {
    let hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (!hospitalId) {
      const anyHosp = await HospitalSetting.findOne();
      hospitalId = anyHosp?._id;
    }
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode || 'MAIN-01';

    let settings = await RadiologySetting.findOne({ hospital: hospitalId, branchCode });
    if (!settings) {
      settings = await RadiologySetting.create({
        hospital: hospitalId,
        branchCode,
        updatedBy: req.user?._id || null,
        updatedByEmail: req.user?.email || 'admin@hospital.org',
      });
    }

    const hospitalDoc = await HospitalSetting.findById(hospitalId).select('hospitalName hospitalCode address contactPhone contactEmail timezone branches').lean();
    const departmentDoc = await Department.findOne({
      $or: [
        { departmentName: { $regex: /radiolog|imaging/i } },
        { name: { $regex: /radiolog|imaging/i } },
      ],
      ...(hospitalId ? { hospital: hospitalId } : {}),
    }).lean();

    // Probe live connected subsystems
    const [requestsCount, appointmentsCount, equipmentCount, staffCount, billsCount, reportsCount] = await Promise.all([
      RadiologyReport.countDocuments({ hospital: hospitalId }).catch(() => 0),
      RadiologyAppointment.countDocuments({ hospital: hospitalId }).catch(() => 0),
      RadiologyEquipment.countDocuments({ hospital: hospitalId }).catch(() => 0),
      User.countDocuments({
        hospital: hospitalId,
        $or: [
          { roleName: { $regex: /radiolog|technician/i } },
          { department: { $regex: /radiolog|imaging/i } },
        ],
        isActive: true,
      }).catch(() => 0),
      Bill.countDocuments({ hospital: hospitalId, 'items.category': { $regex: /radiolog/i } }).catch(() => 0),
      RadiologyReport.countDocuments({ hospital: hospitalId, status: { $in: ['Verified', 'Released'] } }).catch(() => 0),
    ]);

    const systemStatus = {
      overallHealth: 'Optimal',
      subsystems: {
        imagingRequests: { connected: true, activeRecords: requestsCount },
        appointmentsScheduling: { connected: true, activeRecords: appointmentsCount },
        equipmentTracking: { connected: true, activeUnits: equipmentCount },
        staffRegistry: { connected: true, activePersonnel: staffCount },
        globalBilling: { connected: true, activeInvoices: billsCount },
        verifiedReports: { connected: true, activeReports: reportsCount },
        auditLogging: { connected: true, active: true },
        notificationDispatcher: { connected: true, active: true },
      },
    };

    const roleKey = (req.user?.roleName || req.user?.role?.name || '').toLowerCase();
    const canEditSettings = ['super_admin', 'hospital_admin', 'admin', 'radiology_supervisor', 'radiologist_in_charge', 'radiologist'].includes(roleKey);

    return res.status(200).json({
      success: true,
      data: {
        settings,
        hospital: hospitalDoc || { hospitalName: 'Central Care Diagnostic Center', branchCode },
        department: departmentDoc || { name: 'Radiology & Imaging', branchCode },
        systemStatus,
        permissions: {
          canEditSettings,
          userRole: req.user?.roleName || req.user?.role?.name || 'RADIOLOGY_STAFF',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.updateRadiologySettings = async (req, res, next) => {
  try {
    const roleKey = (req.user?.roleName || req.user?.role?.name || '').toLowerCase();
    const canEditSettings = ['super_admin', 'hospital_admin', 'admin', 'radiology_supervisor', 'radiologist_in_charge', 'radiologist'].includes(roleKey);

    if (!canEditSettings) {
      return next(
        new ApiError(
          403,
          'Unauthorized: Modifying radiology operational configuration requires Hospital Administrator or Radiologist privileges.'
        )
      );
    }

    let hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (!hospitalId) {
      const anyHosp = await HospitalSetting.findOne();
      hospitalId = anyHosp?._id;
    }
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode || 'MAIN-01';

    let setting = await RadiologySetting.findOne({ hospital: hospitalId, branchCode });
    if (!setting) {
      setting = new RadiologySetting({ hospital: hospitalId, branchCode });
    }

    const {
      general,
      workflow,
      modalities,
      scheduling,
      staffAssignment,
      reporting,
      notifications,
      billing,
      recordsManagement,
      security,
    } = req.body;

    const modifiedCategories = [];

    // General
    if (general && typeof general === 'object') {
      if (general.portalName) setting.general.portalName = String(general.portalName).trim();
      if (general.departmentName) setting.general.departmentName = String(general.departmentName).trim();
      if (general.contactEmail) setting.general.contactEmail = String(general.contactEmail).trim();
      if (general.contactPhone) setting.general.contactPhone = String(general.contactPhone).trim();
      if (general.location) setting.general.location = String(general.location).trim();
      if (general.accreditation) setting.general.accreditation = String(general.accreditation).trim();
      if (Array.isArray(general.workingDays)) setting.general.workingDays = general.workingDays;
      if (general.openingTime) setting.general.openingTime = String(general.openingTime).trim();
      if (general.closingTime) setting.general.closingTime = String(general.closingTime).trim();
      if (general.statCoverage24x7 !== undefined) setting.general.statCoverage24x7 = Boolean(general.statCoverage24x7);
      if (general.timezone) setting.general.timezone = String(general.timezone).trim();
      if (general.dateFormat) setting.general.dateFormat = String(general.dateFormat).trim();
      if (general.timeFormat) setting.general.timeFormat = String(general.timeFormat).trim();
      if (general.defaultCalendarView) setting.general.defaultCalendarView = String(general.defaultCalendarView).trim();
      if (general.defaultPageSize) setting.general.defaultPageSize = Math.max(5, parseInt(general.defaultPageSize) || 25);
      modifiedCategories.push('general');
    }

    // Workflow
    if (workflow && typeof workflow === 'object') {
      if (workflow.defaultPriority && ['Routine', 'Urgent', 'Stat'].includes(workflow.defaultPriority)) {
        setting.workflow.defaultPriority = workflow.defaultPriority;
      }
      if (Array.isArray(workflow.allowedPriorities) && workflow.allowedPriorities.length > 0) {
        setting.workflow.allowedPriorities = workflow.allowedPriorities;
      }
      if (workflow.requestPrefix) setting.workflow.requestPrefix = String(workflow.requestPrefix).trim().toUpperCase();
      if (workflow.accessionPrefix) setting.workflow.accessionPrefix = String(workflow.accessionPrefix).trim().toUpperCase();
      if (workflow.requireClinicalHistory !== undefined) setting.workflow.requireClinicalHistory = Boolean(workflow.requireClinicalHistory);
      if (workflow.requirePreparationCheck !== undefined) setting.workflow.requirePreparationCheck = Boolean(workflow.requirePreparationCheck);
      if (workflow.requireQualityCheck !== undefined) setting.workflow.requireQualityCheck = Boolean(workflow.requireQualityCheck);
      if (workflow.allowTechnicianComplete !== undefined) setting.workflow.allowTechnicianComplete = Boolean(workflow.allowTechnicianComplete);
      if (workflow.requireHoldReason !== undefined) setting.workflow.requireHoldReason = Boolean(workflow.requireHoldReason);
      if (workflow.requireCancelReason !== undefined) setting.workflow.requireCancelReason = Boolean(workflow.requireCancelReason);
      if (workflow.autoHoldDelayMinutes !== undefined) setting.workflow.autoHoldDelayMinutes = Math.max(15, parseInt(workflow.autoHoldDelayMinutes) || 120);
      modifiedCategories.push('workflow');
    }

    // Modalities
    if (modalities && typeof modalities === 'object') {
      ['xray', 'ct', 'mri', 'ultrasound', 'mammography', 'petCt', 'fluoroscopy'].forEach((mKey) => {
        if (modalities[mKey] && typeof modalities[mKey] === 'object') {
          if (!setting.modalities[mKey]) setting.modalities[mKey] = {};
          if (modalities[mKey].enabled !== undefined) setting.modalities[mKey].enabled = Boolean(modalities[mKey].enabled);
          if (modalities[mKey].defaultDuration !== undefined) setting.modalities[mKey].defaultDuration = Math.max(5, parseInt(modalities[mKey].defaultDuration) || 15);
          if (modalities[mKey].contrastSupported !== undefined) setting.modalities[mKey].contrastSupported = Boolean(modalities[mKey].contrastSupported);
          if (modalities[mKey].prepNotes !== undefined) setting.modalities[mKey].prepNotes = String(modalities[mKey].prepNotes).trim();
        }
      });
      modifiedCategories.push('modalities');
    }

    // Scheduling
    if (scheduling && typeof scheduling === 'object') {
      if (scheduling.defaultDurationMinutes !== undefined) setting.scheduling.defaultDurationMinutes = Math.max(10, parseInt(scheduling.defaultDurationMinutes) || 30);
      if (scheduling.slotIntervalMinutes !== undefined) setting.scheduling.slotIntervalMinutes = Math.max(5, parseInt(scheduling.slotIntervalMinutes) || 15);
      if (scheduling.minAdvanceBookingHours !== undefined) setting.scheduling.minAdvanceBookingHours = Math.max(0, parseInt(scheduling.minAdvanceBookingHours) || 2);
      if (scheduling.maxAdvanceBookingDays !== undefined) setting.scheduling.maxAdvanceBookingDays = Math.max(1, parseInt(scheduling.maxAdvanceBookingDays) || 90);
      if (scheduling.bookingCutoffHours !== undefined) setting.scheduling.bookingCutoffHours = Math.max(0, parseInt(scheduling.bookingCutoffHours) || 1);
      if (scheduling.allowPatientReschedule !== undefined) setting.scheduling.allowPatientReschedule = Boolean(scheduling.allowPatientReschedule);
      if (scheduling.minRescheduleNoticeHours !== undefined) setting.scheduling.minRescheduleNoticeHours = Math.max(1, parseInt(scheduling.minRescheduleNoticeHours) || 4);
      if (scheduling.requireCancellationReason !== undefined) setting.scheduling.requireCancellationReason = Boolean(scheduling.requireCancellationReason);
      if (scheduling.enableWaitingList !== undefined) setting.scheduling.enableWaitingList = Boolean(scheduling.enableWaitingList);
      if (scheduling.waitingListAutoOfferHours !== undefined) setting.scheduling.waitingListAutoOfferHours = Math.max(1, parseInt(scheduling.waitingListAutoOfferHours) || 24);
      if (scheduling.preventDoubleBooking !== undefined) setting.scheduling.preventDoubleBooking = Boolean(scheduling.preventDoubleBooking);
      if (scheduling.enforceHolidayRestrictions !== undefined) setting.scheduling.enforceHolidayRestrictions = Boolean(scheduling.enforceHolidayRestrictions);
      if (scheduling.enforceStaffLeaveRestrictions !== undefined) setting.scheduling.enforceStaffLeaveRestrictions = Boolean(scheduling.enforceStaffLeaveRestrictions);
      modifiedCategories.push('scheduling');
    }

    // Staff Assignment
    if (staffAssignment && typeof staffAssignment === 'object') {
      if (staffAssignment.autoAssignmentEnabled !== undefined) setting.staffAssignment.autoAssignmentEnabled = Boolean(staffAssignment.autoAssignmentEnabled);
      if (staffAssignment.assignmentMode && ['Workload_Balanced', 'Modality_Specialist', 'Manual_Only'].includes(staffAssignment.assignmentMode)) {
        setting.staffAssignment.assignmentMode = staffAssignment.assignmentMode;
      }
      if (Array.isArray(staffAssignment.eligibleRoles)) setting.staffAssignment.eligibleRoles = staffAssignment.eligibleRoles;
      if (staffAssignment.enforceBranchStaffOnly !== undefined) setting.staffAssignment.enforceBranchStaffOnly = Boolean(staffAssignment.enforceBranchStaffOnly);
      if (staffAssignment.validateStaffAvailability !== undefined) setting.staffAssignment.validateStaffAvailability = Boolean(staffAssignment.validateStaffAvailability);
      if (staffAssignment.allowCrossModalityAssignment !== undefined) setting.staffAssignment.allowCrossModalityAssignment = Boolean(staffAssignment.allowCrossModalityAssignment);
      if (Array.isArray(staffAssignment.reassignmentRoles)) setting.staffAssignment.reassignmentRoles = staffAssignment.reassignmentRoles;
      modifiedCategories.push('staffAssignment');
    }

    // Reporting
    if (reporting && typeof reporting === 'object') {
      if (reporting.defaultTemplate) setting.reporting.defaultTemplate = String(reporting.defaultTemplate).trim();
      if (Array.isArray(reporting.requiredSections)) setting.reporting.requiredSections = reporting.requiredSections;
      if (reporting.requireConsultantVerification !== undefined) setting.reporting.requireConsultantVerification = Boolean(reporting.requireConsultantVerification);
      if (reporting.preventSelfVerification !== undefined) setting.reporting.preventSelfVerification = Boolean(reporting.preventSelfVerification);
      if (reporting.allowAmendments !== undefined) setting.reporting.allowAmendments = Boolean(reporting.allowAmendments);
      if (reporting.requireAmendmentReason !== undefined) setting.reporting.requireAmendmentReason = Boolean(reporting.requireAmendmentReason);
      if (reporting.autoReleaseToPatientPortal !== undefined) setting.reporting.autoReleaseToPatientPortal = Boolean(reporting.autoReleaseToPatientPortal);
      setting.reporting.criticalAlertImmediateNotify = true; // mandatory
      if (reporting.criticalAcknowledgmentTimeoutMinutes !== undefined) setting.reporting.criticalAcknowledgmentTimeoutMinutes = Math.max(15, parseInt(reporting.criticalAcknowledgmentTimeoutMinutes) || 60);
      if (reporting.reportHeaderTitle) setting.reporting.reportHeaderTitle = String(reporting.reportHeaderTitle).trim();
      if (reporting.reportSubHeader) setting.reporting.reportSubHeader = String(reporting.reportSubHeader).trim();
      if (reporting.reportFooterDisclaimer) setting.reporting.reportFooterDisclaimer = String(reporting.reportFooterDisclaimer).trim();
      modifiedCategories.push('reporting');
    }

    // Notifications
    if (notifications && typeof notifications === 'object') {
      if (notifications.notifyOnNewRequest !== undefined) setting.notifications.notifyOnNewRequest = Boolean(notifications.notifyOnNewRequest);
      if (notifications.notifyOnAppointmentBooked !== undefined) setting.notifications.notifyOnAppointmentBooked = Boolean(notifications.notifyOnAppointmentBooked);
      if (notifications.notifyOnAppointmentRescheduled !== undefined) setting.notifications.notifyOnAppointmentRescheduled = Boolean(notifications.notifyOnAppointmentRescheduled);
      if (notifications.notifyOnAppointmentCancelled !== undefined) setting.notifications.notifyOnAppointmentCancelled = Boolean(notifications.notifyOnAppointmentCancelled);
      if (notifications.notifyOnStudyReady !== undefined) setting.notifications.notifyOnStudyReady = Boolean(notifications.notifyOnStudyReady);
      if (notifications.notifyOnReportReady !== undefined) setting.notifications.notifyOnReportReady = Boolean(notifications.notifyOnReportReady);
      if (notifications.notifyOnReportReleased !== undefined) setting.notifications.notifyOnReportReleased = Boolean(notifications.notifyOnReportReleased);
      setting.notifications.notifyOnCriticalFindings = true; // Mandatory clinical safety policy
      if (notifications.notifyOnBillingGenerated !== undefined) setting.notifications.notifyOnBillingGenerated = Boolean(notifications.notifyOnBillingGenerated);
      if (notifications.reminderLeadHours !== undefined) setting.notifications.reminderLeadHours = Math.max(1, parseInt(notifications.reminderLeadHours) || 24);
      if (notifications.channels && typeof notifications.channels === 'object') {
        if (notifications.channels.inApp !== undefined) setting.notifications.channels.inApp = Boolean(notifications.channels.inApp);
        if (notifications.channels.email !== undefined) setting.notifications.channels.email = Boolean(notifications.channels.email);
        if (notifications.channels.sms !== undefined) setting.notifications.channels.sms = Boolean(notifications.channels.sms);
      }
      modifiedCategories.push('notifications');
    }

    // Billing
    if (billing && typeof billing === 'object') {
      if (billing.billingTrigger && ['On_Request_Creation', 'On_Study_Completion', 'On_Report_Release', 'Manual'].includes(billing.billingTrigger)) {
        setting.billing.billingTrigger = billing.billingTrigger;
      }
      if (billing.defaultCategory) setting.billing.defaultCategory = String(billing.defaultCategory).trim();
      if (billing.requirePaymentBeforeRelease !== undefined) setting.billing.requirePaymentBeforeRelease = Boolean(billing.requirePaymentBeforeRelease);
      if (billing.allowDiscountOnInvoices !== undefined) setting.billing.allowDiscountOnInvoices = Boolean(billing.allowDiscountOnInvoices);
      if (billing.maxDiscountPercent !== undefined) setting.billing.maxDiscountPercent = Math.min(100, Math.max(0, parseInt(billing.maxDiscountPercent) || 20));
      if (billing.taxRatePercent !== undefined) setting.billing.taxRatePercent = Math.min(50, Math.max(0, parseFloat(billing.taxRatePercent) || 5));
      if (billing.autoSendPaymentReminders !== undefined) setting.billing.autoSendPaymentReminders = Boolean(billing.autoSendPaymentReminders);
      if (billing.paymentReminderDays !== undefined) setting.billing.paymentReminderDays = Math.max(1, parseInt(billing.paymentReminderDays) || 7);
      if (billing.requireRefundSupervisorApproval !== undefined) setting.billing.requireRefundSupervisorApproval = Boolean(billing.requireRefundSupervisorApproval);
      modifiedCategories.push('billing');
    }

    // Records Management
    if (recordsManagement && typeof recordsManagement === 'object') {
      if (Array.isArray(recordsManagement.permittedFileExtensions)) setting.recordsManagement.permittedFileExtensions = recordsManagement.permittedFileExtensions;
      if (recordsManagement.maxUploadSizeBytes !== undefined) setting.recordsManagement.maxUploadSizeBytes = Math.max(1048576, parseInt(recordsManagement.maxUploadSizeBytes) || 26214400);
      if (recordsManagement.allowPatientDownload !== undefined) setting.recordsManagement.allowPatientDownload = Boolean(recordsManagement.allowPatientDownload);
      if (recordsManagement.allowDoctorDownload !== undefined) setting.recordsManagement.allowDoctorDownload = Boolean(recordsManagement.allowDoctorDownload);
      if (recordsManagement.retentionYearsAdult !== undefined) setting.recordsManagement.retentionYearsAdult = Math.max(1, parseInt(recordsManagement.retentionYearsAdult) || 7);
      if (recordsManagement.retentionYearsPediatric !== undefined) setting.recordsManagement.retentionYearsPediatric = Math.max(1, parseInt(recordsManagement.retentionYearsPediatric) || 10);
      if (recordsManagement.storageVolumeType) setting.recordsManagement.storageVolumeType = String(recordsManagement.storageVolumeType).trim();
      modifiedCategories.push('recordsManagement');
    }

    // Security
    if (security && typeof security === 'object') {
      if (security.enforceStrictRBAC !== undefined) setting.security.enforceStrictRBAC = Boolean(security.enforceStrictRBAC);
      if (security.auditAllConfigurationChanges !== undefined) setting.security.auditAllConfigurationChanges = Boolean(security.auditAllConfigurationChanges);
      if (security.requireAdminForModalityToggle !== undefined) setting.security.requireAdminForModalityToggle = Boolean(security.requireAdminForModalityToggle);
      if (security.maskConfidentialIdentifiers !== undefined) setting.security.maskConfidentialIdentifiers = Boolean(security.maskConfidentialIdentifiers);
      modifiedCategories.push('security');
    }

    setting.updatedBy = req.user?._id || null;
    setting.updatedByEmail = req.user?.email || 'admin@hospital.org';

    await setting.save();

    await recordAudit(req, 'RADIOLOGY_SETTINGS_UPDATED', setting._id, {
      branchCode,
      modifiedCategories,
      updatedBy: req.user?.email,
    });

    return res.status(200).json({
      success: true,
      message: 'Radiology operational settings saved successfully',
      data: setting,
    });
  } catch (err) {
    next(err);
  }
};

exports.resetRadiologySettings = async (req, res, next) => {
  try {
    const roleKey = (req.user?.roleName || req.user?.role?.name || '').toLowerCase();
    const canEditSettings = ['super_admin', 'hospital_admin', 'admin'].includes(roleKey);

    if (!canEditSettings) {
      return next(new ApiError(403, 'Unauthorized: Resetting operational settings requires Super Admin or Hospital Admin role.'));
    }

    let hospitalId = req.user?.hospital || req.user?.hospitalId;
    if (!hospitalId) {
      const anyHosp = await HospitalSetting.findOne();
      hospitalId = anyHosp?._id;
    }
    const branchCode = req.user?.hospitalBranch || req.user?.branchCode || 'MAIN-01';

    await RadiologySetting.deleteOne({ hospital: hospitalId, branchCode });

    const newDefaultSettings = await RadiologySetting.create({
      hospital: hospitalId,
      branchCode,
      updatedBy: req.user?._id || null,
      updatedByEmail: req.user?.email || 'admin@hospital.org',
    });

    await recordAudit(req, 'RADIOLOGY_SETTINGS_RESET', newDefaultSettings._id, {
      branchCode,
      resetBy: req.user?.email,
    });

    return exports.getRadiologySettings(req, res, next);
  } catch (err) {
    next(err);
  }
};

exports.getRadiologySettingsHistory = async (req, res, next) => {
  try {
    let hospitalId = req.user?.hospital || req.user?.hospitalId;
    const history = await AuditLog.find({
      $or: [
        { action: { $in: ['RADIOLOGY_SETTINGS_UPDATED', 'RADIOLOGY_SETTINGS_RESET'] } },
        { module: 'radiology', action: { $regex: /SETTING/i } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    const formattedHistory = history.map((log) => ({
      id: log._id,
      action: log.action,
      title: log.action.replace(/_/g, ' '),
      timestamp: log.createdAt || log.timestamp,
      userEmail: log.userEmail || 'system',
      ip: log.ipAddress || '127.0.0.1',
      details: log.details || {},
    }));

    return res.status(200).json({ success: true, data: formattedHistory });
  } catch (err) {
    next(err);
  }
};
