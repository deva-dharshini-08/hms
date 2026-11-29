/**
 * Operation Theatre (OT) Service
 * 
 * Provides centralized database queries, aggregations, conflict detection engines,
 * lifecycle state machines, pre-op checklist validations, and live operational
 * tracking for the HMS Operation Theatre module.
 */

const mongoose = require('mongoose');
const OperationTheatre = require('../models/OperationTheatre');
const Surgery = require('../models/Surgery');
const SurgicalTeam = require('../models/SurgicalTeam');
const Department = require('../models/Department');
const OTEquipment = require('../models/OTEquipment');
const OTConsumable = require('../models/OTConsumable');
const OTSetting = require('../models/OTSetting');
const User = require('../models/User');
const Leave = require('../models/Leave');
const ShiftAssignment = require('../models/ShiftAssignment');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const InpatientAdmission = require('../models/InpatientAdmission');
const PostOpRecovery = require('../models/PostOpRecovery');
const Bed = require('../models/Bed');
const NurseVital = require('../models/NurseVital');
const NurseNote = require('../models/NurseNote');
const NurseMedication = require('../models/NurseMedication');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const match = timeStr.trim().match(/(\d+):?(\d+)?\s*(AM|PM)?/i);
  if (!match) return 0;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2] || '0', 10);
  const meridiem = (match[3] || '').toUpperCase();
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

function checkTimeOverlap(startA, endA, startB, endB) {
  const sA = parseTimeToMinutes(startA);
  const eA = parseTimeToMinutes(endA);
  const sB = parseTimeToMinutes(startB);
  const eB = parseTimeToMinutes(endB);
  return Math.max(sA, sB) < Math.min(eA, eB);
}

class OTService {
  /**
   * Helper: Resolve hospital and branch scope filter
   */
  _buildScopeFilter(ctx, query = {}) {
    const filter = {};
    if (ctx.hospitalId) {
      filter.hospital = ctx.hospitalId;
    }
    if (ctx.userBranch && !ctx.isAdmin && ctx.userRole !== 'SUPER_ADMIN') {
      filter.hospitalBranch = ctx.userBranch;
    } else if (query.branch && query.branch !== 'all') {
      filter.hospitalBranch = query.branch;
    }
    return filter;
  }

  /**
   * Helper: Today's date string YYYY-MM-DD in UTC / hospital timezone
   */
  _getTodayStr() {
    return new Date().toISOString().split('T')[0];
  }

  /**
   * 1. Top Summary KPI Metrics & Operational Indicators
   */
  async getDashboardSummary(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = query.date || this._getTodayStr();

    // 1. Operation Theatres counts
    const totalTheatres = await OperationTheatre.countDocuments({ ...scopeFilter, isActive: true });
    const availableTheatres = await OperationTheatre.countDocuments({ ...scopeFilter, isActive: true, status: 'available' });
    const occupiedTheatres = await OperationTheatre.countDocuments({ ...scopeFilter, isActive: true, status: 'occupied' });
    const maintenanceTheatres = await OperationTheatre.countDocuments({
      ...scopeFilter,
      isActive: true,
      status: { $in: ['maintenance', 'out_of_service'] },
    });
    const reservedTheatres = await OperationTheatre.countDocuments({ ...scopeFilter, isActive: true, status: 'reserved' });
    const cleaningTheatres = await OperationTheatre.countDocuments({ ...scopeFilter, isActive: true, status: 'cleaning' });

    // 2. Surgeries Today counts
    const todaySurgeries = await Surgery.find({ ...scopeFilter, scheduledDateStr: todayStr }).lean();
    const scheduledToday = todaySurgeries.filter((s) => !['cancelled', 'postponed'].includes(s.status)).length;
    const inProgress = todaySurgeries.filter((s) => ['procedure_started', 'in_progress'].includes(s.status)).length;
    const completedToday = todaySurgeries.filter((s) => ['completed', 'recovery', 'closed'].includes(s.status)).length;
    const cancelledPostponed = todaySurgeries.filter((s) => ['cancelled', 'postponed'].includes(s.status)).length;

    // 3. Operational Indicators
    // Pending Pre-Op Checklists
    const pendingChecklists = todaySurgeries.filter(
      (s) => !['completed', 'cancelled', 'postponed', 'closed'].includes(s.status) &&
             s.preOpChecklist?.overallReadiness !== 'ready'
    ).length;

    // Cases awaiting Post-Op Documentation
    const awaitingDocumentation = todaySurgeries.filter(
      (s) => ['completed', 'recovery'].includes(s.status) && s.postOpNotes?.isComplete !== true
    ).length;

    // Equipment Alerts (maintenance or calibration due)
    const equipmentAlerts = await OTEquipment.countDocuments({
      ...scopeFilter,
      isActive: true,
      status: { $in: ['maintenance', 'calibration_due', 'faulty'] },
    });

    // Consumables Alerts (low stock or expired)
    const consumableAlerts = await OTConsumable.countDocuments({
      ...scopeFilter,
      $or: [{ isLowStock: true }, { isExpired: true }],
    });

    // Upcoming Surgeries (next 7 days)
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const nextWeekStr = nextWeek.toISOString().split('T')[0];
    const upcomingSurgeries = await Surgery.countDocuments({
      ...scopeFilter,
      scheduledDateStr: { $gt: todayStr, $lte: nextWeekStr },
      status: { $nin: ['cancelled', 'postponed'] },
    });

    return {
      todayStr,
      totalTheatres,
      availableTheatres,
      occupiedTheatres,
      maintenanceTheatres,
      reservedTheatres,
      cleaningTheatres,
      scheduledToday,
      surgeriesScheduledToday: scheduledToday,
      inProgressToday: inProgress,
      surgeriesInProgress: inProgress,
      completedToday,
      completedSurgeriesToday: completedToday,
      cancelledToday: cancelledPostponed,
      cancelledPostponedToday: cancelledPostponed,
      upcomingSurgeries,
      pendingPreOpChecklists: pendingChecklists,
      pendingChecklists,
      awaitingDocumentation,
      equipmentAlerts,
      consumableAlerts,
      metrics: {
        totalTheatres,
        availableTheatres,
        occupiedTheatres,
        maintenanceTheatres,
        reservedTheatres,
        cleaningTheatres,
        surgeriesScheduledToday: scheduledToday,
        surgeriesInProgress: inProgress,
        completedSurgeriesToday: completedToday,
        cancelledPostponedToday: cancelledPostponed,
        upcomingSurgeries,
        pendingChecklists,
        awaitingDocumentation,
        equipmentAlerts,
        consumableAlerts,
      },
    };
  }

  /**
   * 2. Today's Surgery Schedule
   */
  async getTodaySchedule(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const targetDate = query.date || this._getTodayStr();

    const surgeryFilter = {
      ...scopeFilter,
      scheduledDateStr: targetDate,
    };

    if (query.status && query.status !== 'all') {
      surgeryFilter.status = query.status;
    }
    if (query.theatre && query.theatre !== 'all') {
      surgeryFilter.theatreCode = query.theatre;
    }
    if (query.priority && query.priority !== 'all') {
      surgeryFilter.priority = query.priority;
    }

    const surgeries = await Surgery.find(surgeryFilter)
      .populate('patient', 'firstName lastName phone email')
      .populate('leadSurgeon', 'firstName lastName department designation')
      .populate('anesthetist', 'firstName lastName')
      .populate('operationTheatre', 'name theatreId roomNumber status')
      .sort({ scheduledStartTime: 1 })
      .lean();

    return surgeries.map((s) => ({
      _id: s._id,
      bookingId: s.bookingId,
      patientId: s.patientId,
      patientName: s.patientName,
      patientAge: s.patientAge,
      patientGender: s.patientGender,
      admissionId: s.admissionId || 'OPD-Surg',
      procedureName: s.procedureName,
      procedureCategory: s.procedureCategory,
      priority: s.priority,
      theatreId: s.theatreCode,
      theatreName: s.theatreName,
      scheduledDate: s.scheduledDateStr,
      scheduledStartTime: s.scheduledStartTime,
      scheduledEndTime: s.scheduledEndTime,
      expectedDurationMinutes: s.expectedDurationMinutes,
      actualStartTime: s.actualStartTime,
      actualEndTime: s.actualEndTime,
      leadSurgeonName: s.leadSurgeonName,
      anesthetistName: s.anesthetistName || 'Pending Assignment',
      surgicalTeam: {
        assistantSurgeonName: s.assistantSurgeonName || 'None',
        scrubNurseName: s.scrubNurseName || 'Pending',
        circulatingNurseName: s.circulatingNurseName || 'Pending',
        otTechnicianName: s.otTechnicianName || 'Pending',
      },
      anesthesiaType: s.anesthesiaType,
      status: s.status,
      readinessStatus: s.preOpChecklist?.overallReadiness || 'incomplete',
      postOpDocumentationStatus: s.postOpNotes?.isComplete ? 'Complete' : 'Pending',
      notes: s.notes,
    }));
  }

  /**
   * 3. OT Availability & Occupancy Status Cards
   */
  async getTheatresAvailability(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = query.date || this._getTodayStr();

    const filter = { ...scopeFilter, isActive: true };

    const search = (query.search || query.q || '').trim();
    if (search) {
      const reg = new RegExp(search, 'i');
      filter.$or = [{ name: reg }, { theatreId: reg }, { roomNumber: reg }, { department: reg }];
    }

    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }

    if (query.occupancyStatus && query.occupancyStatus !== 'all') {
      filter.occupancyStatus = query.occupancyStatus;
    }

    if (query.department && query.department !== 'all') {
      filter.department = query.department;
    }

    if (query.branch && query.branch !== 'all') {
      filter.hospitalBranch = query.branch;
    }

    if (query.theatreType && query.theatreType !== 'all') {
      filter.theatreType = query.theatreType;
    }

    if (query.cleaningStatus && query.cleaningStatus !== 'all') {
      filter['cleaningDetails.status'] = query.cleaningStatus;
    }

    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(query.limit, 10) || 25));
    const isPaginated = query.paginated === 'true' || Boolean(query.page);

    const total = await OperationTheatre.countDocuments(filter);
    const pages = Math.ceil(total / limit) || 1;

    let queryBuilder = OperationTheatre.find(filter).sort({ theatreId: 1 });
    if (isPaginated && query.page) {
      queryBuilder = queryBuilder.skip((page - 1) * limit).limit(limit);
    }
    const theatres = await queryBuilder.lean();

    // Enrich each theatre with today's scheduled cases, equipment readiness, and next surgery
    const enriched = await Promise.all(
      theatres.map(async (t) => {
        const todayCases = await Surgery.find({
          operationTheatre: t._id,
          scheduledDateStr: todayStr,
          status: { $nin: ['cancelled', 'postponed'] },
        })
          .sort({ scheduledStartTime: 1 })
          .select('bookingId patientId patientName procedureName scheduledStartTime scheduledEndTime status actualStartTime')
          .lean();

        const currentActive = todayCases.find((s) => ['procedure_started', 'in_progress'].includes(s.status));
        const upcomingCases = todayCases.filter((s) => ['scheduled', 'confirmed', 'ready_for_ot'].includes(s.status));
        const nextCase = upcomingCases[0] || null;

        const equipmentCount = await OTEquipment.countDocuments({ operationTheatre: t._id, isActive: true });
        const faultyEqCount = await OTEquipment.countDocuments({
          operationTheatre: t._id,
          isActive: true,
          status: { $in: ['maintenance', 'faulty', 'calibration_due'] },
        });
        const equipmentReadiness = faultyEqCount > 0 ? 'issues_flagged' : (equipmentCount > 0 ? 'operational' : 'none_assigned');

        let calculatedOccupancy = t.occupancyStatus || 'vacant';
        if (currentActive || t.status === 'occupied') {
          calculatedOccupancy = 'occupied';
        } else if (upcomingCases.length > 0 || t.status === 'reserved') {
          calculatedOccupancy = 'reserved';
        }

        return {
          _id: t._id,
          theatreId: t.theatreId,
          theatreCode: t.theatreId,
          name: t.name,
          theatreType: t.theatreType || 'Major',
          floor: t.floor || '2nd Floor, Surgical Block',
          roomNumber: t.roomNumber || t.theatreId,
          department: t.department || 'General Surgery',
          branch: t.hospitalBranch || 'MAIN-01',
          hospitalBranch: t.hospitalBranch || 'MAIN-01',
          status: t.status, // available, reserved, occupied, cleaning, maintenance, out_of_service, pending_inspection
          occupancyStatus: calculatedOccupancy,
          capabilities: t.capabilities || [],
          turnaroundTimeMinutes: t.turnaroundTimeMinutes || 30,
          currentOccupancy: currentActive
            ? {
                surgeryBookingId: currentActive.bookingId,
                patientName: currentActive.patientName,
                patientId: currentActive.patientId,
                procedureName: currentActive.procedureName,
                startTime: currentActive.actualStartTime || currentActive.scheduledStartTime,
              }
            : (t.currentOccupancy?.surgery ? t.currentOccupancy : null),
          nextScheduledSurgery: nextCase
            ? {
                surgeryBookingId: nextCase.bookingId,
                patientName: nextCase.patientName,
                procedureName: nextCase.procedureName,
                scheduledTime: nextCase.scheduledStartTime,
              }
            : null,
          todayTotalBookings: todayCases.length,
          cleaningDetails: t.cleaningDetails || { status: 'completed' },
          safetyInspection: t.safetyInspection || { status: 'passed' },
          equipmentReadiness,
          equipmentCount,
          faultyEquipmentCount: faultyEqCount,
          lastCleanedAt: t.lastCleanedAt,
          nextScheduledMaintenance: t.nextScheduledMaintenance,
          maintenanceNotes: t.maintenanceNotes || '',
          maintenanceHistory: (t.maintenanceHistory || []).slice(-5),
          statusHistory: (t.statusHistory || []).slice(-5),
          updatedAt: t.updatedAt,
        };
      })
    );

    if (query.paginated === 'true') {
      return { theatres: enriched, total, page, pages };
    }

    // Default: return enriched array with pagination metadata attached for full compatibility
    enriched.total = total;
    enriched.page = page;
    enriched.pages = pages;
    return enriched;
  }

  /**
   * 4. Live Operation Tracking & Active Procedures
   */
  async getLiveOperationTracking(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = this._getTodayStr();

    const activeSurgeries = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: todayStr,
      status: { $in: ['procedure_started', 'in_progress', 'patient_transferred'] },
    })
      .populate('patient', 'firstName lastName gender age patientId mrn')
      .populate('operationTheatre', 'name theatreId roomNumber')
      .populate('leadSurgeon', 'firstName lastName')
      .sort({ actualStartTime: 1 })
      .lean();

    return activeSurgeries.map((s) => {
      const start = s.actualStartTime ? new Date(s.actualStartTime).getTime() : Date.now();
      const elapsedMinutes = Math.max(0, Math.round((Date.now() - start) / 60000));

      return {
        _id: s._id,
        bookingId: s.bookingId,
        patient: s.patient || { firstName: s.patientName?.split(' ')[0] || 'Patient', lastName: s.patientName?.split(' ').slice(1).join(' ') || '', gender: s.patientGender || 'Unknown', age: s.patientAge },
        patientName: s.patientName || `${s.patient?.firstName || ''} ${s.patient?.lastName || ''}`.trim(),
        patientId: s.patientId,
        patientAge: s.patientAge,
        patientGender: s.patientGender,
        procedureName: s.procedureName,
        priority: s.priority || 'elective',
        theatreId: s.theatreCode || s.operationTheatre?.theatreId,
        theatreName: s.theatreName || s.operationTheatre?.name,
        operationTheatre: s.operationTheatre || { name: s.theatreName || 'OT Suite' },
        leadSurgeon: s.leadSurgeon || { lastName: s.leadSurgeonName?.split(' ').pop() || 'Surgeon' },
        leadSurgeonName: s.leadSurgeonName,
        anesthetistName: s.anesthetistName || 'Assigned',
        anesthesiaType: s.anesthesiaType,
        status: s.status,
        actualStartTime: s.actualStartTime,
        elapsedMinutes,
        expectedDurationMinutes: s.expectedDurationMinutes || 90,
        estimatedDurationMinutes: s.expectedDurationMinutes || 90,
        isDelayed: elapsedMinutes > (s.expectedDurationMinutes || 90),
        lastUpdated: s.updatedAt,
      };
    });
  }

  /**
   * 5. Surgical Team & Staff Availability Overview
   */
  async getSurgicalTeamsOverview(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = query.date || this._getTodayStr();

    const surgeries = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: todayStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    const teams = [];

    for (const s of surgeries) {
      const conflicts = [];

      // Check Surgeon approved leave on surgery date
      const surgeonLeave = await Leave.findOne({
        doctor: s.leadSurgeon,
        status: { $in: ['approved', 'Approved'] },
        startDate: { $lte: new Date(todayStr + 'T23:59:59.999Z') },
        endDate: { $gte: new Date(todayStr + 'T00:00:00.000Z') },
      }).lean();

      if (surgeonLeave) {
        conflicts.push(`Surgeon ${s.leadSurgeonName} is on approved leave (${surgeonLeave.leaveType})`);
      }

      // Check Anesthetist leave
      if (s.anesthetist) {
        const anesthLeave = await Leave.findOne({
          doctor: s.anesthetist,
          status: { $in: ['approved', 'Approved'] },
          startDate: { $lte: new Date(todayStr + 'T23:59:59.999Z') },
          endDate: { $gte: new Date(todayStr + 'T00:00:00.000Z') },
        }).lean();
        if (anesthLeave) {
          conflicts.push(`Anesthetist ${s.anesthetistName} is on approved leave (${anesthLeave.leaveType})`);
        }
      }

      // Check overlapping surgery booking for same surgeon
      const surgeonOverlap = await Surgery.findOne({
        _id: { $ne: s._id },
        leadSurgeon: s.leadSurgeon,
        scheduledDateStr: todayStr,
        status: { $nin: ['cancelled', 'postponed'] },
      }).lean();

      if (surgeonOverlap && checkTimeOverlap(s.scheduledStartTime, s.scheduledEndTime, surgeonOverlap.scheduledStartTime, surgeonOverlap.scheduledEndTime)) {
        conflicts.push(`Surgeon ${s.leadSurgeonName} has overlapping surgery ${surgeonOverlap.bookingId} (${surgeonOverlap.scheduledStartTime}-${surgeonOverlap.scheduledEndTime})`);
      }

      // Missing team members check
      const missingStaff = [];
      if (!s.anesthetistName || s.anesthetistName === 'Pending Assignment') missingStaff.push('Anesthetist');
      if (!s.scrubNurseName || s.scrubNurseName === 'Pending') missingStaff.push('Scrub Nurse');
      if (!s.otTechnicianName || s.otTechnicianName === 'Pending') missingStaff.push('OT Technician');

      teams.push({
        surgeryBookingId: s.bookingId,
        procedureName: s.procedureName,
        theatreCode: s.theatreCode,
        scheduledTime: `${s.scheduledStartTime} - ${s.scheduledEndTime}`,
        leadSurgeon: s.leadSurgeonName,
        assistantSurgeon: s.assistantSurgeonName || 'None',
        anesthetist: s.anesthetistName || 'Unassigned',
        scrubNurse: s.scrubNurseName || 'Unassigned',
        circulatingNurse: s.circulatingNurseName || 'Unassigned',
        otTechnician: s.otTechnicianName || 'Unassigned',
        conflicts,
        hasConflict: conflicts.length > 0,
        missingStaff,
        isTeamComplete: missingStaff.length === 0,
      });
    }

    return teams;
  }

  /**
   * 6. Pre-operative Readiness Checklist Overview
   */
  async getPreOpReadinessOverview(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = query.date || this._getTodayStr();

    const surgeries = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: todayStr,
      status: { $nin: ['cancelled', 'postponed'] },
    })
      .select('bookingId patientId patientName procedureName scheduledStartTime theatreCode preOpChecklist status')
      .sort({ scheduledStartTime: 1 })
      .lean();

    const formatted = surgeries.map((s) => {
      const chk = s.preOpChecklist || {};

      // Items calculation
      const patientDocsItems = [
        chk.patientIdentityConfirmed?.isComplete,
        chk.procedureAndSiteConfirmed?.isComplete,
        chk.surgicalConsentSigned?.isComplete,
        chk.anesthesiaConsentSigned?.isComplete,
        chk.allergiesReviewed?.isComplete,
        chk.clinicalDocumentationReady?.isComplete,
      ];
      const patientDocsDone = patientDocsItems.filter(Boolean).length;

      const clinicalPrepItems = [
        chk.preOpAssessmentComplete?.isComplete,
        chk.investigationsAvailable?.isComplete,
        chk.anesthesiaAssessmentClear?.isComplete,
        chk.bloodCrossmatchDone?.isComplete,
      ];
      const clinicalPrepDone = clinicalPrepItems.filter(Boolean).length;

      const operationalItems = [
        chk.theatrePrepared?.isComplete,
        chk.equipmentVerified?.isComplete,
        chk.consumablesReserved?.isComplete,
        chk.surgicalTeamAssembled?.isComplete,
      ];
      const operationalDone = operationalItems.filter(Boolean).length;

      const totalItems = patientDocsItems.length + clinicalPrepItems.length + operationalItems.length;
      const completedItems = patientDocsDone + clinicalPrepDone + operationalDone;
      const completionPercentage = Math.round((completedItems / totalItems) * 100);

      return {
        _id: s._id,
        bookingId: s.bookingId,
        patientId: s.patientId,
        patientName: s.patientName,
        procedureName: s.procedureName,
        theatreCode: s.theatreCode,
        scheduledStartTime: s.scheduledStartTime,
        status: s.status,
        overallReadiness: chk.overallReadiness || (completionPercentage === 100 ? 'ready' : 'incomplete'),
        completionPercentage,
        patientDocs: { done: patientDocsDone, total: patientDocsItems.length },
        clinicalPrep: { done: clinicalPrepDone, total: clinicalPrepItems.length },
        operationalPrep: { done: operationalDone, total: operationalItems.length },
        consentSigned: Boolean(chk.surgicalConsentSigned?.isComplete && chk.anesthesiaConsentSigned?.isComplete),
        lastCheckedAt: chk.lastCheckedAt,
        checkedBy: chk.checkedBy || 'Clinical Staff',
      };
    });

    const readyCount = formatted.filter((s) => s.overallReadiness === 'ready').length;
    const incompleteCount = formatted.filter((s) => s.overallReadiness === 'incomplete').length;
    const blockedCount = formatted.filter((s) => s.overallReadiness === 'blocked').length;
    const readinessPercentage = formatted.length > 0 ? Math.round((readyCount / formatted.length) * 100) : 100;

    return {
      checklists: formatted,
      surgeries: formatted,
      readyCount,
      incompleteCount,
      blockedCount,
      readinessPercentage,
    };
  }

  /**
   * 7. Equipment and Consumables Status Overview & Alerts
   */
  async getEquipmentAndConsumablesOverview(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);

    // Fetch Equipment
    const equipmentList = await OTEquipment.find({ ...scopeFilter, isActive: true })
      .sort({ category: 1, name: 1 })
      .lean();

    // Fetch Consumables
    const consumablesList = await OTConsumable.find(scopeFilter)
      .sort({ isLowStock: -1, itemName: 1 })
      .lean();

    const lowStockItems = consumablesList.filter((c) => c.isLowStock || c.availableQuantity <= c.minimumThreshold);
    const expiredItems = consumablesList.filter((c) => c.isExpired || new Date(c.expiryDate) <= new Date());
    const maintenanceEquipment = equipmentList.filter((e) => ['maintenance', 'calibration_due', 'faulty'].includes(e.status));

    return {
      equipment: equipmentList.map((e) => ({
        _id: e._id,
        equipmentId: e.equipmentId,
        name: e.name,
        category: e.category,
        theatreName: e.theatreName,
        status: e.status,
        lastServiceDate: e.lastServiceDate,
        nextMaintenanceDate: e.nextMaintenanceDate,
        notes: e.notes,
      })),
      consumables: consumablesList.map((c) => ({
        _id: c._id,
        itemCode: c.itemCode,
        itemName: c.itemName,
        category: c.category,
        availableQuantity: c.availableQuantity,
        reservedQuantity: c.reservedQuantity,
        minimumThreshold: c.minimumThreshold,
        unit: c.unit,
        expiryDate: c.expiryDate,
        isLowStock: c.availableQuantity <= c.minimumThreshold,
        isExpired: new Date(c.expiryDate) <= new Date(),
      })),
      lowStockCount: lowStockItems.length,
      alerts: {
        equipmentUnderMaintenanceCount: maintenanceEquipment.length,
        lowStockConsumablesCount: lowStockItems.length,
        expiredConsumablesCount: expiredItems.length,
        criticalAlerts: [
          ...maintenanceEquipment.map((e) => `Equipment '${e.name}' is ${e.status.replace('_', ' ')} (${e.theatreName})`),
          ...lowStockItems.map((c) => `Low Stock: '${c.itemName}' (${c.availableQuantity} ${c.unit} remaining, min ${c.minimumThreshold})`),
          ...expiredItems.map((c) => `Expired Stock: '${c.itemName}' batch expired on ${new Date(c.expiryDate).toISOString().split('T')[0]}`),
        ],
      },
    };
  }

  /**
   * 8. Upcoming Surgeries & Real-time Scheduling Alerts
   */
  async getUpcomingSurgeriesAndAlerts(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = this._getTodayStr();

    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const nextWeekStr = nextWeek.toISOString().split('T')[0];

    const upcoming = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: { $gte: todayStr, $lte: nextWeekStr },
      status: { $nin: ['completed', 'closed', 'cancelled'] },
    })
      .populate('leadSurgeon', 'firstName lastName')
      .populate('operationTheatre', 'theatreId name')
      .sort({ scheduledDateStr: 1, scheduledStartTime: 1 })
      .lean();

    const alerts = [];

    // Check OT Booking Overlaps
    for (let i = 0; i < upcoming.length; i++) {
      for (let j = i + 1; j < upcoming.length; j++) {
        const a = upcoming[i];
        const b = upcoming[j];
        if (a.scheduledDateStr === b.scheduledDateStr && String(a.operationTheatre?._id || a.operationTheatre) === String(b.operationTheatre?._id || b.operationTheatre)) {
          if (checkTimeOverlap(a.scheduledStartTime, a.scheduledEndTime, b.scheduledStartTime, b.scheduledEndTime)) {
            alerts.push({
              type: 'OT_OVERLAP',
              severity: 'critical',
              message: `Overlapping booking in ${a.theatreCode} on ${a.scheduledDateStr}: ${a.bookingId} (${a.scheduledStartTime}) overlaps with ${b.bookingId} (${b.scheduledStartTime})`,
              affectedBookingId: b.bookingId,
            });
          }
        }
      }
    }

    // Check Missing Anesthetist / Surgeon
    upcoming.forEach((s) => {
      if (!s.anesthetistName || s.anesthetistName === 'Pending Assignment') {
        alerts.push({
          type: 'MISSING_ANESTHETIST',
          severity: 'warning',
          message: `Surgery ${s.bookingId} (${s.procedureName}) on ${s.scheduledDateStr} has no anesthetist assigned`,
          affectedBookingId: s.bookingId,
        });
      }
      if (s.scheduledDateStr === todayStr && s.preOpChecklist?.overallReadiness !== 'ready') {
        alerts.push({
          type: 'INCOMPLETE_CHECKLIST',
          severity: 'warning',
          message: `Pre-operative checklist incomplete for today's procedure ${s.bookingId} (${s.patientName})`,
          affectedBookingId: s.bookingId,
        });
      }
    });

    const upcomingList = upcoming.map((s) => ({
      _id: s._id,
      bookingId: s.bookingId,
      patientName: s.patientName,
      procedureName: s.procedureName,
      theatreCode: s.theatreCode,
      scheduledDate: s.scheduledDateStr,
      scheduledStartTime: s.scheduledStartTime,
      scheduledEndTime: s.scheduledEndTime,
      leadSurgeonName: s.leadSurgeonName,
      priority: s.priority,
      status: s.status,
      readiness: s.preOpChecklist?.overallReadiness || 'incomplete',
    }));

    return {
      upcomingCount: upcoming.length,
      upcomingSurgeries: upcomingList,
      surgeries: upcomingList,
      alerts,
    };
  }

  /**
   * 9. Procedure and Post-operative Follow-up Overview
   */
  async getProcedureAndPostOpOverview(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = query.date || this._getTodayStr();

    // Active procedures
    const active = await Surgery.find({
      ...scopeFilter,
      status: { $in: ['procedure_started', 'in_progress', 'patient_transferred'] },
    }).lean();

    // Completed today
    const completed = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: todayStr,
      status: { $in: ['completed', 'recovery', 'closed'] },
    }).lean();

    const completedList = completed.map((c) => ({
      bookingId: c.bookingId,
      patientName: c.patientName,
      procedureName: c.procedureName,
      theatreCode: c.theatreCode,
      leadSurgeonName: c.leadSurgeonName,
      actualStartTime: c.actualStartTime,
      actualEndTime: c.actualEndTime,
      actualDurationMinutes: c.actualDurationMinutes || c.expectedDurationMinutes,
      postOpDocumentationStatus: c.postOpNotes?.isComplete ? 'Complete' : 'Pending Documentation',
      bloodLossMl: c.postOpNotes?.bloodLossMl || 0,
      complications: c.postOpNotes?.complications || 'None reported',
    }));

    return {
      activeProcedures: active.map((a) => ({
        bookingId: a.bookingId,
        patientName: a.patientName,
        procedureName: a.procedureName,
        theatreCode: a.theatreCode,
        leadSurgeonName: a.leadSurgeonName,
        actualStartTime: a.actualStartTime,
        status: a.status,
      })),
      completedProcedures: completedList,
      completedSurgeries: completedList,
      pendingDocumentationCount: completed.filter((c) => c.postOpNotes?.isComplete !== true).length,
    };
  }

  /**
   * 10. Operational Analytics & Utilization Breakdown
   */
  async getAnalyticsAndReports(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = this._getTodayStr();

    const allSurgeries = await Surgery.find(scopeFilter).lean();

    const totalSurgeries = allSurgeries.length;
    const completedSurgeries = allSurgeries.filter((s) => ['completed', 'recovery', 'closed'].includes(s.status)).length;
    const cancelledSurgeries = allSurgeries.filter((s) => s.status === 'cancelled').length;
    const postponedSurgeries = allSurgeries.filter((s) => s.status === 'postponed').length;

    // Breakdown by procedure type
    const procedureMap = {};
    allSurgeries.forEach((s) => {
      const p = s.procedureName || 'General Procedure';
      procedureMap[p] = (procedureMap[p] || 0) + 1;
    });

    // Breakdown by OT
    const theatreMap = {};
    allSurgeries.forEach((s) => {
      const t = s.theatreCode || 'OT-01';
      theatreMap[t] = (theatreMap[t] || 0) + 1;
    });

    // OT Utilization Calculation (Actual procedure duration vs operating capacity)
    // 12 hours operating window = 720 minutes per OT per day
    const completedWithDuration = allSurgeries.filter((s) => s.actualDurationMinutes || s.actualStartTime);
    const totalOccupiedMinutes = completedWithDuration.reduce((acc, s) => acc + (s.actualDurationMinutes || s.expectedDurationMinutes || 120), 0);
    const activeTheatresCount = await OperationTheatre.countDocuments({ ...scopeFilter, isActive: true }) || 1;
    const availableOperatingMinutes = activeTheatresCount * 720 * 30; // standard 30 day window
    const utilizationRate = Math.min(100, parseFloat(((totalOccupiedMinutes / Math.max(1, availableOperatingMinutes)) * 100).toFixed(1)));

    return {
      totalSurgeries,
      completedSurgeries,
      cancelledSurgeries,
      postponedSurgeries,
      otUtilizationPercentage: utilizationRate,
      summary: {
        totalSurgeries,
        completedSurgeries,
        cancelledSurgeries,
        postponedSurgeries,
        utilizationRate: `${utilizationRate}%`,
      },
      bySpecialty: Object.entries(procedureMap).map(([specialty, count]) => ({ specialty, count })),
      byProcedure: Object.entries(procedureMap).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8),
      byTheatre: Object.entries(theatreMap).map(([theatre, count]) => ({ theatre, count })),
    };
  }

  /**
   * Action 1: Book New Surgery
   */
  async bookSurgery(ctx, data) {
    const {
      patientId,
      patientName,
      patientAge,
      patientGender,
      admissionId,
      department = 'General Surgery',
      procedureName,
      procedureCategory = 'Elective',
      priority = 'elective',
      operationTheatreId,
      scheduledDate,
      scheduledStartTime,
      scheduledEndTime,
      expectedDurationMinutes = 120,
      leadSurgeonId,
      anesthetistId,
      scrubNurseName,
      circulatingNurseName,
      otTechnicianName,
      anesthesiaType = 'General',
      notes,
    } = data;

    if (!procedureName || !scheduledDate || !scheduledStartTime || !scheduledEndTime) {
      throw new ApiError(400, 'Procedure name, scheduled date, start time, and end time are required.');
    }

    // Resolve Patient
    let patient = null;
    if (patientId) {
      patient = await User.findOne({
        $or: [{ patientId }, { _id: mongoose.isValidObjectId(patientId) ? patientId : null }],
      });
    }
    if (!patient && data.patientUserId) {
      patient = await User.findById(data.patientUserId);
    }
    if (!patient) {
      // Find any patient or default to system patient
      patient = await User.findOne({ roleName: 'PATIENT' });
    }
    if (!patient) {
      throw new ApiError(404, 'Patient record not found. Please provide a valid patient reference.');
    }

    // Resolve Operation Theatre
    const resolvedTheatreId = operationTheatreId || data.operationTheatre;
    let theatre = null;
    if (resolvedTheatreId) {
      theatre = await OperationTheatre.findOne({
        $or: [
          { _id: mongoose.isValidObjectId(resolvedTheatreId) ? resolvedTheatreId : null },
          { theatreId: resolvedTheatreId, ...(ctx?.hospital ? { hospital: ctx.hospital } : {}) },
        ],
      });
    }
    if (!theatre) {
      theatre = await OperationTheatre.findOne({
        status: 'available',
        isActive: true,
        ...(ctx?.hospital ? { hospital: ctx.hospital } : {}),
      });
    }
    if (!theatre) {
      throw new ApiError(404, 'No available operation theatre found. Please specify a valid theatre.');
    }

    // Resolve Lead Surgeon
    let surgeon = null;
    if (leadSurgeonId) {
      surgeon = await User.findOne({
        $or: [{ _id: mongoose.isValidObjectId(leadSurgeonId) ? leadSurgeonId : null }, { employeeId: leadSurgeonId }],
      });
    }
    if (!surgeon) {
      surgeon = await User.findOne({ roleName: 'DOCTOR' });
    }
    if (!surgeon) {
      throw new ApiError(404, 'Lead surgeon not found.');
    }

    // Resolve Anesthetist
    let anesthetist = null;
    if (anesthetistId) {
      anesthetist = await User.findOne({
        $or: [{ _id: mongoose.isValidObjectId(anesthetistId) ? anesthetistId : null }, { employeeId: anesthetistId }],
      });
    }

    // Resolve Assistant Surgeon
    let assistantSurgeon = null;
    if (data.assistantSurgeonId) {
      assistantSurgeon = await User.findOne({
        $or: [{ _id: mongoose.isValidObjectId(data.assistantSurgeonId) ? data.assistantSurgeonId : null }, { employeeId: data.assistantSurgeonId }],
      });
    }

    // Resolve Staff
    let scrubNurse = null;
    if (data.scrubNurseId) {
      scrubNurse = await User.findOne({
        $or: [{ _id: mongoose.isValidObjectId(data.scrubNurseId) ? data.scrubNurseId : null }, { employeeId: data.scrubNurseId }],
      });
    }

    const scheduledDateObj = new Date(scheduledDate);
    const scheduledDateStr = scheduledDateObj.toISOString().split('T')[0];

    // Validate Time Sequence
    const sMin = parseTimeToMinutes(scheduledStartTime);
    const eMin = parseTimeToMinutes(scheduledEndTime);
    if (eMin <= sMin) {
      throw new ApiError(400, 'Scheduled end time must be later than scheduled start time.');
    }

    // CONFLICT CHECK 1: Overlapping Surgery in same OT
    const existingOTSurgeries = await Surgery.find({
      operationTheatre: theatre._id,
      scheduledDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    for (const ex of existingOTSurgeries) {
      if (checkTimeOverlap(scheduledStartTime, scheduledEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
        throw new ApiError(409, `Overlapping booking conflict: ${theatre.name} is already booked for ${ex.bookingId} (${ex.scheduledStartTime}-${ex.scheduledEndTime}).`);
      }
    }

    // CONFLICT CHECK 2: Surgeon overlapping surgery
    const existingSurgeonSurgeries = await Surgery.find({
      leadSurgeon: surgeon._id,
      scheduledDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    for (const ex of existingSurgeonSurgeries) {
      if (checkTimeOverlap(scheduledStartTime, scheduledEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
        throw new ApiError(409, `Staff conflict: Surgeon ${surgeon.firstName} ${surgeon.lastName} is already scheduled in ${ex.bookingId} (${ex.scheduledStartTime}-${ex.scheduledEndTime}).`);
      }
    }

    // CONFLICT CHECK 3: Surgeon on Approved Leave
    const surgeonOnLeave = await Leave.findOne({
      doctor: surgeon._id,
      status: { $in: ['approved', 'Approved'] },
      startDate: { $lte: new Date(scheduledDateStr + 'T23:59:59.999Z') },
      endDate: { $gte: new Date(scheduledDateStr + 'T00:00:00.000Z') },
    });
    if (surgeonOnLeave) {
      throw new ApiError(409, `Staff conflict: Surgeon ${surgeon.firstName} ${surgeon.lastName} is on approved leave (${surgeonOnLeave.leaveType}) on ${scheduledDateStr}.`);
    }

    // CONFLICT CHECK 4: Anesthetist overlapping surgery & leave
    if (anesthetist) {
      const existingAnesthSurgeries = await Surgery.find({
        anesthetist: anesthetist._id,
        scheduledDateStr,
        status: { $nin: ['cancelled', 'postponed'] },
      }).lean();

      for (const ex of existingAnesthSurgeries) {
        if (checkTimeOverlap(scheduledStartTime, scheduledEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
          throw new ApiError(409, `Staff conflict: Anesthetist ${anesthetist.firstName} ${anesthetist.lastName} is already scheduled in ${ex.bookingId} (${ex.scheduledStartTime}-${ex.scheduledEndTime}).`);
        }
      }

      const anesthOnLeave = await Leave.findOne({
        doctor: anesthetist._id,
        status: { $in: ['approved', 'Approved'] },
        startDate: { $lte: new Date(scheduledDateStr + 'T23:59:59.999Z') },
        endDate: { $gte: new Date(scheduledDateStr + 'T00:00:00.000Z') },
      });
      if (anesthOnLeave) {
        throw new ApiError(409, `Staff conflict: Anesthetist ${anesthetist.firstName} ${anesthetist.lastName} is on approved leave (${anesthOnLeave.leaveType}) on ${scheduledDateStr}.`);
      }
    }

    // CONFLICT CHECK 5: Patient overlapping surgery
    const existingPatientSurgeries = await Surgery.find({
      patient: patient._id,
      scheduledDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    for (const ex of existingPatientSurgeries) {
      if (checkTimeOverlap(scheduledStartTime, scheduledEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
        throw new ApiError(409, `Patient conflict: Patient already has a scheduled procedure ${ex.bookingId} (${ex.procedureName}) at overlapping time (${ex.scheduledStartTime}-${ex.scheduledEndTime}).`);
      }
    }

    // Generate Unique Booking ID safely
    const latestSurgery = await Surgery.findOne({ hospital: theatre.hospital, bookingId: /^SURG-\d{4}-\d+$/ })
      .sort({ createdAt: -1 })
      .lean();
    let nextNum = 101;
    if (latestSurgery?.bookingId) {
      const match = latestSurgery.bookingId.match(/SURG-\d{4}-(\d+)/);
      if (match) {
        nextNum = parseInt(match[1], 10) + 1;
      }
    }
    const currentYear = new Date().getFullYear();
    let bookingId = `SURG-${currentYear}-${String(nextNum).padStart(3, '0')}`;
    while (await Surgery.exists({ hospital: theatre.hospital, bookingId })) {
      nextNum++;
      bookingId = `SURG-${currentYear}-${String(nextNum).padStart(3, '0')}`;
    }

    const newSurgery = await Surgery.create({
      bookingId,
      patient: patient._id,
      patientId: patient.patientId || patient.employeeId || 'P-100',
      patientName: patientName || `${patient.firstName} ${patient.lastName}`.trim(),
      patientAge: patientAge || patient.age || 45,
      patientGender: patientGender || patient.gender || 'Other',
      admission: admissionId && mongoose.isValidObjectId(admissionId) ? admissionId : null,
      admissionId: admissionId || '',
      hospital: theatre.hospital,
      hospitalBranch: theatre.hospitalBranch,
      department,
      procedureName,
      procedureCategory,
      priority,
      operationTheatre: theatre._id,
      theatreName: theatre.name,
      theatreCode: theatre.theatreId,
      scheduledDate: scheduledDateObj,
      scheduledDateStr,
      scheduledStartTime,
      scheduledEndTime,
      expectedDurationMinutes: Number(expectedDurationMinutes) || (eMin - sMin > 0 ? eMin - sMin : 120),
      leadSurgeon: surgeon._id,
      leadSurgeonName: `${surgeon.firstName} ${surgeon.lastName}`.trim(),
      assistantSurgeon: assistantSurgeon ? assistantSurgeon._id : null,
      assistantSurgeonName: assistantSurgeon ? `${assistantSurgeon.firstName} ${assistantSurgeon.lastName}`.trim() : (data.assistantSurgeonName || ''),
      anesthetist: anesthetist ? anesthetist._id : null,
      anesthetistName: anesthetist ? `${anesthetist.firstName} ${anesthetist.lastName}`.trim() : (data.anesthetistName || 'Pending Assignment'),
      scrubNurse: scrubNurse ? scrubNurse._id : null,
      scrubNurseName: scrubNurse ? `${scrubNurse.firstName} ${scrubNurse.lastName}`.trim() : (scrubNurseName || ''),
      circulatingNurseName: circulatingNurseName || '',
      otTechnicianName: otTechnicianName || '',
      anesthesiaType,
      equipmentRequired: Array.isArray(data.equipmentRequired) ? data.equipmentRequired : [],
      status: 'scheduled',
      statusHistory: [
        {
          status: 'scheduled',
          changedAt: new Date(),
          changedBy: ctx.user?._id,
          changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
          notes: 'Surgery booked',
        },
      ],
      bookedBy: ctx.user?._id,
      notes: notes || '',
    });

    // In-app Notifications for clinical team
    Notification.create({
      recipient: surgeon._id,
      recipientName: `${surgeon.firstName} ${surgeon.lastName}`,
      recipientRole: 'Doctor',
      title: 'New Surgery Scheduled',
      message: `You have been scheduled as lead surgeon for ${procedureName} in ${theatre.name} on ${scheduledDateStr} (${scheduledStartTime} - ${scheduledEndTime}).`,
      category: 'ot',
      module: 'ot',
      priority: priority === 'emergency' ? 'urgent' : 'medium',
    }).catch(() => {});

    if (anesthetist) {
      Notification.create({
        recipient: anesthetist._id,
        recipientName: `${anesthetist.firstName} ${anesthetist.lastName}`,
        recipientRole: 'Doctor',
        title: 'Surgery Anesthesia Assignment',
        message: `You have been assigned as anesthetist for ${procedureName} in ${theatre.name} on ${scheduledDateStr} (${scheduledStartTime} - ${scheduledEndTime}).`,
        category: 'ot',
        module: 'ot',
        priority: priority === 'emergency' ? 'urgent' : 'medium',
      }).catch(() => {});
    }

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'BOOK_SURGERY',
      module: 'ot',
      resourceId: String(newSurgery._id),
      status: 'SUCCESS',
      details: { bookingId, procedureName, theatreCode: theatre.theatreId, scheduledDateStr },
    });

    await newSurgery.populate([
      { path: 'operationTheatre', select: 'theatreId name floor roomNumber status' },
      { path: 'leadSurgeon', select: 'firstName lastName specialization' },
      { path: 'patient', select: 'firstName lastName mrn patientId gender age' },
    ]);

    return newSurgery;
  }

  /**
   * Action 2: Update Surgery Status (Lifecycle Transitions)
   */
  async updateSurgeryStatus(ctx, surgeryId, data) {
    const { status: targetStatus, reason, notes } = data;

    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, 'Surgery booking not found.');
    }

    const prevStatus = surgery.status;

    // Safety rules & Invalid transition checks
    if (['cancelled', 'closed'].includes(prevStatus)) {
      throw new ApiError(400, `Cannot modify status of a surgery that is already '${prevStatus}'.`);
    }

    if (targetStatus === 'completed' && !['procedure_started', 'in_progress', 'patient_transferred'].includes(prevStatus)) {
      throw new ApiError(400, 'Cannot complete a procedure before it has been formally started.');
    }

    const cancelReason = reason || data.cancellationReason || data.postponementReason || 'Administrative cancellation';
    if (['cancelled', 'postponed'].includes(targetStatus) && !cancelReason) {
      throw new ApiError(400, `A valid reason is required to mark a surgery as ${targetStatus}.`);
    }

    // Apply Transition
    surgery.status = targetStatus;

    if (['procedure_started', 'in_progress'].includes(targetStatus)) {
      if (!surgery.actualStartTime) {
        surgery.actualStartTime = new Date();
      }
      // Update Operation Theatre occupancy
      await OperationTheatre.findByIdAndUpdate(surgery.operationTheatre, {
        status: 'occupied',
        currentOccupancy: {
          surgery: surgery._id,
          surgeryBookingId: surgery.bookingId,
          patientId: surgery.patientId,
          patientName: surgery.patientName,
          procedureName: surgery.procedureName,
          surgeonName: surgery.leadSurgeonName,
          startTime: surgery.actualStartTime,
        },
      });
    }

    if (targetStatus === 'completed') {
      surgery.actualEndTime = new Date();
      if (surgery.actualStartTime) {
        surgery.actualDurationMinutes = Math.round((surgery.actualEndTime.getTime() - surgery.actualStartTime.getTime()) / 60000);
      } else {
        surgery.actualDurationMinutes = surgery.expectedDurationMinutes;
      }
      // Transition OT to cleaning
      await OperationTheatre.findByIdAndUpdate(surgery.operationTheatre, {
        status: 'cleaning',
        lastCleanedAt: new Date(),
        currentOccupancy: {
          surgery: null,
          surgeryBookingId: '',
          patientId: '',
          patientName: '',
          procedureName: '',
          surgeonName: '',
          startTime: null,
        },
      });
    }

    if (['cancelled', 'postponed'].includes(targetStatus)) {
      if (targetStatus === 'cancelled') surgery.cancellationReason = cancelReason;
      if (targetStatus === 'postponed') surgery.postponementReason = cancelReason;

      // Free theatre if it was occupied by this surgery
      const ot = await OperationTheatre.findById(surgery.operationTheatre);
      if (ot && String(ot.currentOccupancy?.surgery) === String(surgery._id)) {
        ot.status = 'available';
        ot.currentOccupancy = {};
        await ot.save();
      }
    }

    surgery.statusHistory.push({
      status: targetStatus,
      previousStatus: prevStatus,
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      notes: notes || cancelReason || '',
    });

    await surgery.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'UPDATE_SURGERY_STATUS',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, from: prevStatus, to: targetStatus, reason },
    });

    return surgery;
  }

  /**
   * Action 3: Pre-operative Readiness Checklist Item Verification
   */
  async updatePreOpChecklist(ctx, surgeryId, data) {
    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, 'Surgery booking not found.');
    }

    const verifierName = `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim();

    if (!surgery.preOpChecklist) {
      surgery.preOpChecklist = {};
    }

    const fieldMap = {
      patientIdentificationVerified: 'patientIdentityConfirmed',
      patientIdentityConfirmed: 'patientIdentityConfirmed',
      surgicalSiteMarked: 'procedureAndSiteConfirmed',
      procedureAndSiteConfirmed: 'procedureAndSiteConfirmed',
      surgicalConsentSigned: 'surgicalConsentSigned',
      consentFormSigned: 'surgicalConsentSigned',
      anesthesiaConsentSigned: 'anesthesiaConsentSigned',
      allergiesReviewed: 'allergiesReviewed',
      clinicalDocumentationReady: 'clinicalDocumentationReady',
      npoStatusVerified: 'preOpAssessmentComplete',
      fastingVerified: 'preOpAssessmentComplete',
      preOpAssessmentComplete: 'preOpAssessmentComplete',
      investigationsAvailable: 'investigationsAvailable',
      preAnesthesiaEvaluationComplete: 'anesthesiaAssessmentClear',
      anesthesiaAssessmentClear: 'anesthesiaAssessmentClear',
      anesthesiaCleared: 'anesthesiaAssessmentClear',
      bloodArranged: 'bloodCrossmatchDone',
      bloodCrossmatched: 'bloodCrossmatchDone',
      bloodCrossmatchDone: 'bloodCrossmatchDone',
      theatrePrepared: 'theatrePrepared',
      pacuBedReserved: 'theatrePrepared',
      implantsInstrumentsAvailable: 'equipmentVerified',
      equipmentVerified: 'equipmentVerified',
      antibioticProphylaxisGiven: 'consumablesReserved',
      preOpAntibioticsGiven: 'consumablesReserved',
      consumablesReserved: 'consumablesReserved',
      whoChecklistSigned: 'surgicalTeamAssembled',
      whoChecklistStage1: 'surgicalTeamAssembled',
      surgicalTeamAssembled: 'surgicalTeamAssembled',
    };

    const itemsSource = data.preOpChecklist || data.checklistItems || data;
    Object.keys(itemsSource).forEach((key) => {
      const canonicalKey = fieldMap[key] || key;
      const val = typeof itemsSource[key] === 'object' && itemsSource[key] !== null ? itemsSource[key].isComplete : Boolean(itemsSource[key]);
      surgery.preOpChecklist[canonicalKey] = {
        isComplete: val,
        verifiedBy: verifierName,
        verifiedAt: new Date(),
      };
    });

    const allKeys = [
      'patientIdentityConfirmed',
      'procedureAndSiteConfirmed',
      'surgicalConsentSigned',
      'anesthesiaConsentSigned',
      'allergiesReviewed',
      'clinicalDocumentationReady',
      'preOpAssessmentComplete',
      'investigationsAvailable',
      'anesthesiaAssessmentClear',
      'bloodCrossmatchDone',
      'theatrePrepared',
      'equipmentVerified',
      'consumablesReserved',
      'surgicalTeamAssembled',
    ];
    const completedCount = allKeys.filter((k) => surgery.preOpChecklist[k]?.isComplete).length;
    const completionPercentage = Math.round((completedCount / allKeys.length) * 100);
    surgery.preOpChecklist.completionPercentage = completionPercentage;
    surgery.preOpChecklist.readinessScore = completionPercentage;

    const isReady = completionPercentage >= 70 && surgery.preOpChecklist.surgicalConsentSigned?.isComplete;
    surgery.preOpChecklist.overallReadiness = isReady ? 'ready' : 'incomplete';
    surgery.preOpChecklist.overallStatus = isReady ? 'ready' : 'incomplete';
    surgery.preOpChecklist.isFullyCleared = isReady;
    surgery.preOpChecklist.lastCheckedAt = new Date();
    surgery.preOpChecklist.checkedBy = verifierName;

    await surgery.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'UPDATE_PREOP_CHECKLIST',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, completionPercentage, overallStatus: surgery.preOpChecklist.overallStatus },
    });

    return surgery;
  }

  /**
   * Action 4: Save Post-Operative Notes
   */
  async savePostOpNotes(ctx, surgeryId, data) {
    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, 'Surgery booking not found.');
    }

    const {
      surgeonNotes = '',
      findings = '',
      procedureDetails = '',
      anesthesiaNotes = '',
      recoveryNotes = '',
      pacuInstructions = '',
      specimensCollected = [],
      specimensRemoved = '',
      implantDetails = '',
      bloodLossMl = 0,
      complications = 'None reported',
    } = data;

    const recorderName = `${ctx.user?.firstName || 'Dr.'} ${ctx.user?.lastName || 'Surgeon'}`.trim();

    surgery.postOpNotes = {
      surgeonNotes: surgeonNotes || procedureDetails || findings,
      findings: findings || surgeonNotes,
      procedureDetails: procedureDetails || surgeonNotes,
      anesthesiaNotes,
      recoveryNotes: recoveryNotes || pacuInstructions,
      pacuInstructions: pacuInstructions || recoveryNotes,
      specimensCollected: Array.isArray(specimensCollected) ? specimensCollected : [specimensRemoved].filter(Boolean),
      specimensRemoved: specimensRemoved || (Array.isArray(specimensCollected) ? specimensCollected.join(', ') : ''),
      implantDetails,
      bloodLossMl: Number(bloodLossMl) || 0,
      complications,
      isComplete: true,
      recordedBy: ctx.user?._id,
      recordedByName: recorderName,
      completedAt: new Date(),
    };

    await surgery.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'SAVE_POSTOP_NOTES',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, recordedByName: recorderName },
    });

    return surgery;
  }

  /**
   * Action 4b: Get Summary Statistics for Scheduled Surgeries (8 Persisted Metrics)
   */
  async getSurgeriesStats(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = this._getTodayStr();

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    const baseFilter = { ...scopeFilter };

    const [
      totalScheduled,
      todaySurgeries,
      upcomingSurgeries,
      inProgress,
      completed,
      rescheduled,
      cancelledPostponed,
      pendingPreOpClearance,
    ] = await Promise.all([
      // 1. Total scheduled surgeries (active non-cancelled)
      Surgery.countDocuments({
        ...baseFilter,
        status: { $nin: ['cancelled', 'closed'] },
      }),
      // 2. Today's surgeries
      Surgery.countDocuments({
        ...baseFilter,
        scheduledDateStr: todayStr,
        status: { $nin: ['cancelled'] },
      }),
      // 3. Upcoming surgeries (scheduled in future)
      Surgery.countDocuments({
        ...baseFilter,
        scheduledDateStr: { $gt: todayStr },
        status: { $in: ['scheduled', 'confirmed', 'pre_op_preparation', 'pre_op_ready'] },
      }),
      // 4. Surgeries in progress
      Surgery.countDocuments({
        ...baseFilter,
        status: { $in: ['procedure_started', 'in_progress', 'patient_in_theatre', 'anesthesia_induced'] },
      }),
      // 5. Completed surgeries
      Surgery.countDocuments({
        ...baseFilter,
        status: { $in: ['completed', 'recovery', 'pacu_recovery', 'closed'] },
      }),
      // 6. Rescheduled surgeries
      Surgery.countDocuments({
        ...baseFilter,
        $or: [
          { status: 'rescheduled' },
          { 'rescheduledHistory.0': { $exists: true } },
          { rescheduledToDate: { $ne: null } },
        ],
      }),
      // 7. Cancelled / Postponed
      Surgery.countDocuments({
        ...baseFilter,
        status: { $in: ['cancelled', 'postponed'] },
      }),
      // 8. Pending Pre-operative Clearance
      Surgery.countDocuments({
        ...baseFilter,
        'preOpChecklist.overallReadiness': { $ne: 'ready' },
        status: { $in: ['scheduled', 'confirmed', 'pre_op_preparation'] },
      }),
    ]);

    return {
      totalScheduled,
      todaySurgeries,
      upcomingSurgeries,
      inProgress,
      completed,
      rescheduled,
      cancelledPostponed,
      pendingPreOpClearance,
    };
  }

  /**
   * Action 4c: Get Surgeries List with Search, Multi-Filter, Sorting & Pagination
   */
  async getSurgeries(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const filter = { ...scopeFilter };

    // 1. Global Search across multiple fields
    const searchQuery = (query.search || query.q || '').trim();
    if (searchQuery) {
      const sRegex = new RegExp(searchQuery, 'i');
      filter.$or = [
        { bookingId: sRegex },
        { patientName: sRegex },
        { patientId: sRegex },
        { procedureName: sRegex },
        { theatreCode: sRegex },
        { theatreName: sRegex },
        { leadSurgeonName: sRegex },
        { department: sRegex },
      ];
    }

    // 2. Date Range Filter
    const todayStr = this._getTodayStr();
    if (query.date) {
      filter.scheduledDateStr = query.date;
    } else if (query.dateRange === 'today') {
      filter.scheduledDateStr = todayStr;
    } else if (query.dateRange === 'tomorrow') {
      const tmrw = new Date();
      tmrw.setDate(tmrw.getDate() + 1);
      filter.scheduledDateStr = tmrw.toISOString().split('T')[0];
    } else if (query.dateRange === 'this_week') {
      const now = new Date();
      const firstDay = new Date(now.setDate(now.getDate() - now.getDay()));
      const lastDay = new Date(now.setDate(now.getDate() - now.getDay() + 6));
      filter.scheduledDateStr = {
        $gte: firstDay.toISOString().split('T')[0],
        $lte: lastDay.toISOString().split('T')[0],
      };
    } else if (query.dateRange === 'custom' || query.startDate || query.endDate) {
      const dFilter = {};
      if (query.startDate) dFilter.$gte = query.startDate;
      if (query.endDate) dFilter.$lte = query.endDate;
      if (Object.keys(dFilter).length > 0) filter.scheduledDateStr = dFilter;
    }

    // 3. Status Filter
    if (query.status && query.status !== 'all') {
      if (query.status === 'in_progress') {
        filter.status = { $in: ['procedure_started', 'in_progress', 'patient_in_theatre', 'anesthesia_induced'] };
      } else if (query.status === 'completed') {
        filter.status = { $in: ['completed', 'recovery', 'pacu_recovery', 'closed'] };
      } else if (query.status === 'cancelled_postponed') {
        filter.status = { $in: ['cancelled', 'postponed'] };
      } else if (query.status === 'rescheduled') {
        filter.$or = [
          { status: 'rescheduled' },
          { 'rescheduledHistory.0': { $exists: true } },
          { rescheduledToDate: { $ne: null } },
        ];
      } else {
        filter.status = query.status;
      }
    }

    // 4. OT / Operating Suite Filter
    if (query.theatreId && query.theatreId !== 'all') {
      if (mongoose.isValidObjectId(query.theatreId)) {
        filter.operationTheatre = query.theatreId;
      } else {
        const foundOT = await OperationTheatre.findOne({ theatreId: query.theatreId });
        if (foundOT) filter.operationTheatre = foundOT._id;
      }
    }

    // 5. Department / Specialty Filter
    if (query.department && query.department !== 'all') {
      filter.department = new RegExp(`^${query.department}$`, 'i');
    }
    if (query.specialty && query.specialty !== 'all') {
      filter.specialty = new RegExp(`^${query.specialty}$`, 'i');
    }

    // 6. Surgeon Filter
    if (query.surgeonId && query.surgeonId !== 'all') {
      filter.leadSurgeon = query.surgeonId;
    }

    // 7. Anesthetist Filter
    if (query.anesthetistId && query.anesthetistId !== 'all') {
      filter.anesthetist = query.anesthetistId;
    }

    // 8. Priority Filter
    if (query.priority && query.priority !== 'all') {
      filter.priority = query.priority;
    }

    // 9. Pre-operative Readiness Filter
    if (query.readiness && query.readiness !== 'all') {
      if (query.readiness === 'ready') {
        filter['preOpChecklist.overallReadiness'] = 'ready';
      } else if (query.readiness === 'incomplete' || query.readiness === 'pending') {
        filter['preOpChecklist.overallReadiness'] = { $ne: 'ready' };
      }
    }

    // 10. Admission / IPD Status Filter
    if (query.admissionStatus && query.admissionStatus !== 'all') {
      if (query.admissionStatus === 'inpatient' || query.admissionStatus === 'ipd') {
        filter.$or = [{ admission: { $ne: null } }, { admissionId: { $ne: '' } }];
      } else if (query.admissionStatus === 'day_care') {
        filter.procedureCategory = 'Day Care';
      }
    }

    const limit = parseInt(query.limit, 10) || 50;
    const page = parseInt(query.page, 10) || 1;
    const skip = (page - 1) * limit;

    // Sorting
    let sortObj = { scheduledDate: -1, scheduledStartTime: 1 };
    if (query.sortBy) {
      const order = query.sortOrder === 'asc' ? 1 : -1;
      sortObj = { [query.sortBy]: order };
    }

    const total = await Surgery.countDocuments(filter);
    const surgeries = await Surgery.find(filter)
      .populate('leadSurgeon', 'firstName lastName employeeId department specialization email phone')
      .populate('assistantSurgeon', 'firstName lastName employeeId department')
      .populate('anesthetist', 'firstName lastName employeeId department specialization')
      .populate('scrubNurse', 'firstName lastName employeeId')
      .populate('circulatingNurse', 'firstName lastName employeeId')
      .populate('patient', 'firstName lastName mrn patientId gender age phone email allergies bloodGroup')
      .populate('operationTheatre', 'theatreId name roomNumber floor turnaroundTimeMinutes capabilities status')
      .populate('admission', 'admissionId admissionNumber ward bed roomNumber admissionDate diagnosis')
      .populate('bookedBy', 'firstName lastName email')
      .sort(sortObj)
      .skip(skip)
      .limit(limit)
      .lean();

    return {
      surgeries,
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Action 4d: Reschedule Surgery Workflow (Conflict check, history preservation, notification)
   */
  async rescheduleSurgery(ctx, surgeryId, data) {
    const {
      newDate,
      newStartTime,
      newEndTime,
      reason,
      operationTheatreId,
      leadSurgeonId,
      anesthetistId,
      notes,
    } = data;

    if (!reason || !reason.trim()) {
      throw new ApiError(400, 'A valid reason is required for rescheduling.');
    }
    if (!newDate || !newStartTime || !newEndTime) {
      throw new ApiError(400, 'New date, start time, and end time are required.');
    }

    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, 'Surgery booking not found.');
    }

    if (['completed', 'closed', 'cancelled'].includes(surgery.status)) {
      throw new ApiError(400, `Cannot reschedule a surgery that is already '${surgery.status}'.`);
    }

    const newDateObj = new Date(newDate);
    const newDateStr = newDateObj.toISOString().split('T')[0];

    const sMin = parseTimeToMinutes(newStartTime);
    const eMin = parseTimeToMinutes(newEndTime);
    if (eMin <= sMin) {
      throw new ApiError(400, 'New scheduled end time must be later than start time.');
    }

    // Resolve Target Theatre
    let targetTheatre = null;
    const resolvedThId = operationTheatreId || surgery.operationTheatre;
    if (resolvedThId) {
      targetTheatre = await OperationTheatre.findOne({
        $or: [
          { _id: mongoose.isValidObjectId(resolvedThId) ? resolvedThId : null },
          { theatreId: resolvedThId },
        ],
      });
    }
    if (!targetTheatre) {
      targetTheatre = await OperationTheatre.findById(surgery.operationTheatre);
    }
    if (!targetTheatre) {
      throw new ApiError(404, 'Target operation theatre not found.');
    }

    // Resolve Target Surgeon
    let targetSurgeon = null;
    const resolvedSurgId = leadSurgeonId || surgery.leadSurgeon;
    if (resolvedSurgId) {
      targetSurgeon = await User.findOne({
        $or: [
          { _id: mongoose.isValidObjectId(resolvedSurgId) ? resolvedSurgId : null },
          { employeeId: resolvedSurgId },
        ],
      });
    }
    if (!targetSurgeon) {
      targetSurgeon = await User.findById(surgery.leadSurgeon);
    }

    // 1. Conflict Check: OT Overlap on New Date (Excluding this surgery)
    const existingOTSurgeries = await Surgery.find({
      _id: { $ne: surgery._id },
      operationTheatre: targetTheatre._id,
      scheduledDateStr: newDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    for (const ex of existingOTSurgeries) {
      if (checkTimeOverlap(newStartTime, newEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
        throw new ApiError(409, `Overlapping booking conflict: ${targetTheatre.name} is already booked for ${ex.bookingId} (${ex.scheduledStartTime}-${ex.scheduledEndTime}) on ${newDateStr}.`);
      }
    }

    // 2. Conflict Check: Surgeon Overlap on New Date (Excluding this surgery)
    if (targetSurgeon) {
      const existingSurgeonSurgeries = await Surgery.find({
        _id: { $ne: surgery._id },
        leadSurgeon: targetSurgeon._id,
        scheduledDateStr: newDateStr,
        status: { $nin: ['cancelled', 'postponed'] },
      }).lean();

      for (const ex of existingSurgeonSurgeries) {
        if (checkTimeOverlap(newStartTime, newEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
          throw new ApiError(409, `Staff conflict: Surgeon ${targetSurgeon.firstName} ${targetSurgeon.lastName} has overlapping surgery ${ex.bookingId} on ${newDateStr}.`);
        }
      }

      // Check Surgeon Approved Leave
      const surgeonOnLeave = await Leave.findOne({
        doctor: targetSurgeon._id,
        status: { $in: ['approved', 'Approved'] },
        startDate: { $lte: new Date(newDateStr + 'T23:59:59.999Z') },
        endDate: { $gte: new Date(newDateStr + 'T00:00:00.000Z') },
      });
      if (surgeonOnLeave) {
        throw new ApiError(409, `Staff conflict: Surgeon ${targetSurgeon.firstName} ${targetSurgeon.lastName} is on approved leave on ${newDateStr}.`);
      }
    }

    // 3. Conflict Check: Patient Overlap on New Date
    const existingPatientSurgeries = await Surgery.find({
      _id: { $ne: surgery._id },
      patient: surgery.patient,
      scheduledDateStr: newDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    for (const ex of existingPatientSurgeries) {
      if (checkTimeOverlap(newStartTime, newEndTime, ex.scheduledStartTime, ex.scheduledEndTime)) {
        throw new ApiError(409, `Patient conflict: Patient already has another scheduled procedure ${ex.bookingId} on ${newDateStr} at overlapping time.`);
      }
    }

    // Snapshot Old Schedule into History
    const prevStatus = surgery.status;
    const rescheduledSnapshot = {
      previousDate: surgery.scheduledDate,
      previousDateStr: surgery.scheduledDateStr,
      previousStartTime: surgery.scheduledStartTime,
      previousEndTime: surgery.scheduledEndTime,
      previousTheatre: surgery.operationTheatre,
      previousTheatreName: surgery.theatreName,
      newDate: newDateObj,
      newDateStr,
      newStartTime,
      newEndTime,
      newTheatre: targetTheatre._id,
      newTheatreName: targetTheatre.name,
      reason,
      rescheduledBy: ctx.user?._id,
      rescheduledByName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      rescheduledAt: new Date(),
    };

    if (!Array.isArray(surgery.rescheduledHistory)) {
      surgery.rescheduledHistory = [];
    }
    surgery.rescheduledHistory.push(rescheduledSnapshot);

    // Apply New Schedule
    surgery.scheduledDate = newDateObj;
    surgery.scheduledDateStr = newDateStr;
    surgery.scheduledStartTime = newStartTime;
    surgery.scheduledEndTime = newEndTime;
    surgery.expectedDurationMinutes = eMin - sMin > 0 ? eMin - sMin : 120;
    surgery.operationTheatre = targetTheatre._id;
    surgery.theatreName = targetTheatre.name;
    surgery.theatreCode = targetTheatre.theatreId;
    surgery.rescheduledToDate = newDateObj;

    if (targetSurgeon) {
      surgery.leadSurgeon = targetSurgeon._id;
      surgery.leadSurgeonName = `${targetSurgeon.firstName} ${targetSurgeon.lastName}`.trim();
    }

    if (anesthetistId) {
      const anesth = await User.findById(anesthetistId);
      if (anesth) {
        surgery.anesthetist = anesth._id;
        surgery.anesthetistName = `${anesth.firstName} ${anesth.lastName}`.trim();
      }
    }

    if (notes) {
      surgery.notes = (surgery.notes ? `${surgery.notes}\n` : '') + `[Rescheduled]: ${notes}`;
    }

    surgery.status = 'rescheduled';
    surgery.statusHistory.push({
      status: 'rescheduled',
      previousStatus: prevStatus,
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      notes: reason,
    });

    await surgery.save();

    // Trigger Notifications
    if (surgery.leadSurgeon) {
      Notification.create({
        recipient: surgery.leadSurgeon,
        title: 'Surgery Rescheduled',
        message: `Surgery ${surgery.bookingId} (${surgery.procedureName}) has been rescheduled to ${newDateStr} (${newStartTime} - ${newEndTime}). Reason: ${reason}`,
        category: 'ot',
        module: 'ot',
        priority: 'high',
      }).catch(() => {});
    }

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'RESCHEDULE_SURGERY',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, previousDate: rescheduledSnapshot.previousDateStr, newDate: newDateStr, reason },
    });

    return surgery;
  }

  /**
   * Action 4e: Cancel Surgery Workflow
   */
  async cancelSurgery(ctx, surgeryId, data) {
    const reason = (data.reason || data.cancellationReason || '').trim();
    if (!reason) {
      throw new ApiError(400, 'A valid cancellation reason is required.');
    }

    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, 'Surgery booking not found.');
    }

    if (['completed', 'closed'].includes(surgery.status)) {
      throw new ApiError(400, `Cannot cancel a surgery that is already '${surgery.status}'.`);
    }

    const prevStatus = surgery.status;
    surgery.status = 'cancelled';
    surgery.cancellationReason = reason;

    // Release theatre if currently occupied
    const ot = await OperationTheatre.findById(surgery.operationTheatre);
    if (ot && String(ot.currentOccupancy?.surgery) === String(surgery._id)) {
      ot.status = 'available';
      ot.currentOccupancy = {};
      await ot.save();
    }

    surgery.statusHistory.push({
      status: 'cancelled',
      previousStatus: prevStatus,
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      notes: reason,
    });

    await surgery.save();

    Notification.create({
      recipient: surgery.leadSurgeon,
      title: 'Surgery Cancelled',
      message: `Surgery ${surgery.bookingId} (${surgery.procedureName}) scheduled on ${surgery.scheduledDateStr} has been cancelled. Reason: ${reason}`,
      category: 'ot',
      module: 'ot',
      priority: 'high',
    }).catch(() => {});

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'CANCEL_SURGERY',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, reason },
    });

    return surgery;
  }

  /**
   * Action 4f: Postpone Surgery Workflow
   */
  async postponeSurgery(ctx, surgeryId, data) {
    const reason = (data.reason || data.postponementReason || '').trim();
    if (!reason) {
      throw new ApiError(400, 'A valid postponement reason is required.');
    }

    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, 'Surgery booking not found.');
    }

    if (['completed', 'closed', 'cancelled'].includes(surgery.status)) {
      throw new ApiError(400, `Cannot postpone a surgery with status '${surgery.status}'.`);
    }

    const prevStatus = surgery.status;
    surgery.status = 'postponed';
    surgery.postponementReason = reason;

    const ot = await OperationTheatre.findById(surgery.operationTheatre);
    if (ot && String(ot.currentOccupancy?.surgery) === String(surgery._id)) {
      ot.status = 'available';
      ot.currentOccupancy = {};
      await ot.save();
    }

    surgery.statusHistory.push({
      status: 'postponed',
      previousStatus: prevStatus,
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      notes: reason,
    });

    await surgery.save();

    Notification.create({
      recipient: surgery.leadSurgeon,
      title: 'Surgery Postponed',
      message: `Surgery ${surgery.bookingId} (${surgery.procedureName}) scheduled on ${surgery.scheduledDateStr} has been postponed. Reason: ${reason}`,
      category: 'ot',
      module: 'ot',
      priority: 'medium',
    }).catch(() => {});

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'POSTPONE_SURGERY',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, reason },
    });

    return surgery;
  }

  /**
   * Action 4g: Update Surgery Details (Metadata, Team, Notes)
   */
  async updateSurgeryDetails(ctx, surgeryId, data) {
    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) throw new ApiError(404, 'Surgery booking not found.');

    if (['completed', 'closed', 'cancelled'].includes(surgery.status)) {
      throw new ApiError(400, `Cannot edit a surgery that is already '${surgery.status}'.`);
    }

    const targetDateStr = data.scheduledDate
      ? new Date(data.scheduledDate).toISOString().split('T')[0]
      : surgery.scheduledDateStr;
    const targetStartTime = data.scheduledStartTime || surgery.scheduledStartTime;
    const targetEndTime = data.scheduledEndTime || surgery.scheduledEndTime;
    const targetTheatreId = data.operationTheatreId || data.operationTheatre || surgery.operationTheatre;
    const targetSurgeonId = data.leadSurgeonId || data.leadSurgeon || surgery.leadSurgeon;

    const sMin = parseTimeToMinutes(targetStartTime);
    const eMin = parseTimeToMinutes(targetEndTime);
    if (eMin <= sMin) {
      throw new ApiError(400, 'Scheduled end time must be later than scheduled start time.');
    }

    // OT conflict check (excluding current surgery)
    const existingOT = await Surgery.findOne({
      _id: { $ne: surgery._id },
      operationTheatre: targetTheatreId,
      scheduledDateStr: targetDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    if (existingOT && checkTimeOverlap(targetStartTime, targetEndTime, existingOT.scheduledStartTime, existingOT.scheduledEndTime)) {
      throw new ApiError(409, `Overlapping booking conflict in theatre on ${targetDateStr}: ${existingOT.bookingId} (${existingOT.scheduledStartTime}-${existingOT.scheduledEndTime}).`);
    }

    // Surgeon conflict check
    const existingSurgeon = await Surgery.findOne({
      _id: { $ne: surgery._id },
      leadSurgeon: targetSurgeonId,
      scheduledDateStr: targetDateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    if (existingSurgeon && checkTimeOverlap(targetStartTime, targetEndTime, existingSurgeon.scheduledStartTime, existingSurgeon.scheduledEndTime)) {
      throw new ApiError(409, `Staff conflict: Surgeon is already scheduled in ${existingSurgeon.bookingId} (${existingSurgeon.scheduledStartTime}-${existingSurgeon.scheduledEndTime}).`);
    }

    if (data.procedureName) surgery.procedureName = data.procedureName;
    if (data.procedureCategory) surgery.procedureCategory = data.procedureCategory;
    if (data.priority) surgery.priority = data.priority;
    if (data.department) surgery.department = data.department;
    if (data.anesthesiaType) surgery.anesthesiaType = data.anesthesiaType;
    if (data.notes !== undefined) surgery.notes = data.notes;
    if (data.expectedDurationMinutes) surgery.expectedDurationMinutes = Number(data.expectedDurationMinutes);

    if (data.scheduledDate) {
      surgery.scheduledDate = new Date(data.scheduledDate);
      surgery.scheduledDateStr = targetDateStr;
    }
    surgery.scheduledStartTime = targetStartTime;
    surgery.scheduledEndTime = targetEndTime;

    if (data.operationTheatreId || data.operationTheatre) {
      const newOt = await OperationTheatre.findById(targetTheatreId);
      if (newOt) {
        surgery.operationTheatre = newOt._id;
        surgery.theatreName = newOt.name;
        surgery.theatreCode = newOt.theatreId;
      }
    }

    if (data.leadSurgeonId || data.leadSurgeon) {
      const newSurg = await User.findById(targetSurgeonId);
      if (newSurg) {
        surgery.leadSurgeon = newSurg._id;
        surgery.leadSurgeonName = `${newSurg.firstName} ${newSurg.lastName}`.trim();
      }
    }

    if (data.assistantSurgeonId) {
      const asst = await User.findById(data.assistantSurgeonId);
      surgery.assistantSurgeon = asst ? asst._id : null;
      surgery.assistantSurgeonName = asst ? `${asst.firstName} ${asst.lastName}`.trim() : '';
    }

    if (data.anesthetistId) {
      const anesth = await User.findById(data.anesthetistId);
      surgery.anesthetist = anesth ? anesth._id : null;
      surgery.anesthetistName = anesth ? `${anesth.firstName} ${anesth.lastName}`.trim() : '';
    }

    if (data.scrubNurseName !== undefined) surgery.scrubNurseName = data.scrubNurseName;
    if (data.circulatingNurseName !== undefined) surgery.circulatingNurseName = data.circulatingNurseName;
    if (data.otTechnicianName !== undefined) surgery.otTechnicianName = data.otTechnicianName;
    if (Array.isArray(data.equipmentRequired)) surgery.equipmentRequired = data.equipmentRequired;

    await surgery.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'UPDATE_SURGERY_SCHEDULE',
      module: 'ot',
      resourceId: String(surgery._id),
      status: 'SUCCESS',
      details: { bookingId: surgery.bookingId, changes: data },
    });

    return surgery;
  }

  /**
   * Action 4h: Calendar / Timeline View Schedules
   */
  async getSurgeriesCalendar(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const startDate = query.startDate || this._getTodayStr();
    const endDate = query.endDate || startDate;

    const [surgeries, theatres] = await Promise.all([
      Surgery.find({
        ...scopeFilter,
        scheduledDateStr: { $gte: startDate, $lte: endDate },
        status: { $nin: ['cancelled'] },
      })
        .populate('leadSurgeon', 'firstName lastName')
        .populate('anesthetist', 'firstName lastName')
        .populate('operationTheatre', 'theatreId name floor')
        .sort({ scheduledStartTime: 1 })
        .lean(),
      OperationTheatre.find({ ...scopeFilter, isActive: true })
        .sort({ theatreId: 1 })
        .lean(),
    ]);

    return {
      startDate,
      endDate,
      surgeries,
      theatres,
    };
  }

  /**
   * Action 4i: Export Surgeries to CSV Text
   */
  async exportSurgeriesCsv(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const filter = { ...scopeFilter };

    if (query.status && query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.theatreId && query.theatreId !== 'all') {
      filter.operationTheatre = query.theatreId;
    }
    if (query.date) {
      filter.scheduledDateStr = query.date;
    } else if (query.startDate || query.endDate) {
      const dFilter = {};
      if (query.startDate) dFilter.$gte = query.startDate;
      if (query.endDate) dFilter.$lte = query.endDate;
      filter.scheduledDateStr = dFilter;
    }

    const surgeries = await Surgery.find(filter)
      .populate('leadSurgeon', 'firstName lastName')
      .populate('anesthetist', 'firstName lastName')
      .populate('patient', 'firstName lastName mrn patientId gender age')
      .populate('operationTheatre', 'theatreId name')
      .sort({ scheduledDate: -1, scheduledStartTime: 1 })
      .limit(1000)
      .lean();

    const headers = [
      'Booking ID',
      'Scheduled Date',
      'Start Time',
      'End Time',
      'Duration (min)',
      'Patient MRN',
      'Patient Name',
      'Gender',
      'Age',
      'Procedure',
      'Specialty',
      'Operating Theatre / OT Suite',
      'Lead Surgeon',
      'Anesthetist',
      'Priority',
      'Readiness',
      'Status',
      'Notes',
    ];

    const rows = surgeries.map((s) => [
      `"${s.bookingId || ''}"`,
      `"${s.scheduledDateStr || ''}"`,
      `"${s.scheduledStartTime || ''}"`,
      `"${s.scheduledEndTime || ''}"`,
      s.expectedDurationMinutes || 120,
      `"${s.patient?.mrn || s.patientId || ''}"`,
      `"${s.patientName || `${s.patient?.firstName || ''} ${s.patient?.lastName || ''}`.trim()}"`,
      `"${s.patientGender || s.patient?.gender || ''}"`,
      s.patientAge || s.patient?.age || '',
      `"${(s.procedureName || '').replace(/"/g, '""')}"`,
      `"${s.department || s.specialty || ''}"`,
      `"${s.theatreCode || s.operationTheatre?.name || ''}"`,
      `"${s.leadSurgeonName || (s.leadSurgeon ? `Dr. ${s.leadSurgeon.firstName} ${s.leadSurgeon.lastName}` : '')}"`,
      `"${s.anesthetistName || (s.anesthetist ? `Dr. ${s.anesthetist.firstName} ${s.anesthetist.lastName}` : '')}"`,
      `"${s.priority || ''}"`,
      `"${s.preOpChecklist?.overallReadiness || 'incomplete'}"`,
      `"${s.status || ''}"`,
      `"${(s.notes || '').replace(/"/g, '""')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Action 4j: Search Existing Patients for Surgery Booking
   */
  async searchPatientsForOT(ctx, query = {}) {
    const q = (query.q || query.search || '').trim();
    let patients = [];

    if (!q) {
      patients = await User.find({ roleName: 'PATIENT' })
        .select('firstName lastName mrn patientId gender age phone email allergies bloodGroup address')
        .limit(15)
        .lean();
    } else {
      const regex = new RegExp(q, 'i');
      patients = await User.find({
        roleName: 'PATIENT',
        $or: [
          { firstName: regex },
          { lastName: regex },
          { mrn: regex },
          { patientId: regex },
          { phone: regex },
          { email: regex },
        ],
      })
        .select('firstName lastName mrn patientId gender age phone email allergies bloodGroup address')
        .limit(20)
        .lean();
    }

    // Attach active admission if any and ensure fallback MRN
    for (const pt of patients) {
      pt.mrn = pt.mrn || pt.patientId || `MRN-${String(pt._id).slice(-6).toUpperCase()}`;
      const admission = await InpatientAdmission.findOne({
        patient: pt._id,
        status: { $in: ['admitted', 'active', 'Admitted'] },
      })
        .select('admissionId admissionNumber ward bed roomNumber admissionDate diagnosis primaryDoctorName')
        .lean();
      pt.activeAdmission = admission || null;
    }

    return patients;
  }

  /**
   * Action 4k: Staff Roster & Availability for Scheduling
   */
  async getStaffRosterForOT(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const dateStr = query.date || this._getTodayStr();

    const [doctors, nurses] = await Promise.all([
      User.find({
        roleName: 'DOCTOR',
        status: 'active',
        ...(scopeFilter.hospital ? { hospital: scopeFilter.hospital } : {}),
      })
        .select('firstName lastName employeeId department specialization email phone')
        .lean(),
      User.find({
        roleName: 'NURSE',
        status: 'active',
        ...(scopeFilter.hospital ? { hospital: scopeFilter.hospital } : {}),
      })
        .select('firstName lastName employeeId department specialization email')
        .lean(),
    ]);

    // Check leaves on dateStr
    const leaveRecords = await Leave.find({
      status: { $in: ['approved', 'Approved'] },
      startDate: { $lte: new Date(dateStr + 'T23:59:59.999Z') },
      endDate: { $gte: new Date(dateStr + 'T00:00:00.000Z') },
    })
      .select('doctor leaveType')
      .lean();

    const leaveMap = new Set(leaveRecords.map((l) => String(l.doctor)));

    const surgeons = doctors.map((d) => ({
      ...d,
      isOnLeave: leaveMap.has(String(d._id)),
      isSurgeon: (d.department || '').toLowerCase().includes('surg') || (d.specialization || '').toLowerCase().includes('surg'),
      isAnesthetist: (d.department || '').toLowerCase().includes('anesth') || (d.specialization || '').toLowerCase().includes('anesth'),
    }));

    return {
      surgeons,
      nurses,
    };
  }

  /**
   * Action 5a: Room Status 8 Summary Metrics (Zero double-counting)
   */
  async getRoomStatusStats(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStr = query.date || this._getTodayStr();

    const allTheatres = await OperationTheatre.find({ ...scopeFilter, isActive: true }).lean();

    const todaySurgeries = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: todayStr,
      status: { $nin: ['cancelled', 'postponed'] },
    }).lean();

    const activeSurgeryTheatreIds = new Set(
      todaySurgeries
        .filter((s) => ['procedure_started', 'in_progress'].includes(s.status))
        .map((s) => String(s.operationTheatre))
    );

    const upcomingSurgeryTheatreIds = new Set(
      todaySurgeries
        .filter((s) => ['scheduled', 'confirmed', 'ready_for_ot'].includes(s.status))
        .map((s) => String(s.operationTheatre))
    );

    let totalRooms = allTheatres.length;
    let availableRooms = 0;
    let occupiedRooms = 0;
    let reservedRooms = 0;
    let cleaningInProgress = 0;
    let underMaintenance = 0;
    let outOfService = 0;
    let notReadyPending = 0;

    for (const t of allTheatres) {
      const thIdStr = String(t._id);
      const isOccupied =
        t.status === 'occupied' ||
        t.occupancyStatus === 'occupied' ||
        activeSurgeryTheatreIds.has(thIdStr) ||
        !!t.currentOccupancy?.surgery;

      const isMaintenance =
        t.status === 'maintenance' ||
        (t.maintenanceHistory || []).some(
          (m) => ['open', 'in_progress'].includes(m.status) && ['high', 'critical'].includes(m.priority)
        );

      const isOutOfService = t.status === 'out_of_service' || t.status === 'temporarily_unavailable';

      const isCleaning =
        t.status === 'cleaning' ||
        t.cleaningDetails?.status === 'in_progress' ||
        t.cleaningDetails?.status === 'pending';

      const isPendingInspection =
        t.status === 'pending_inspection' ||
        t.safetyInspection?.status === 'pending' ||
        t.safetyInspection?.status === 'failed' ||
        t.cleaningDetails?.status === 'verification_pending';

      const isReserved =
        !isOccupied && !isMaintenance && !isOutOfService && (t.status === 'reserved' || upcomingSurgeryTheatreIds.has(thIdStr));

      if (isOccupied) {
        occupiedRooms++;
      } else if (isCleaning) {
        cleaningInProgress++;
      } else if (isMaintenance) {
        underMaintenance++;
      } else if (isOutOfService) {
        outOfService++;
      } else if (isPendingInspection) {
        notReadyPending++;
      } else if (isReserved) {
        reservedRooms++;
      } else if (t.status === 'available') {
        availableRooms++;
      } else {
        notReadyPending++;
      }
    }

    return {
      totalRooms,
      availableRooms,
      occupiedRooms,
      reservedRooms,
      cleaningInProgress,
      underMaintenance,
      outOfService,
      notReadyPending,
    };
  }

  /**
   * Action 5b: OT Room Detailed View
   */
  async getTheatreDetails(ctx, theatreId) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    })
      .populate('currentOccupancy.surgery')
      .lean();

    if (!theatre) {
      throw new ApiError(404, 'Operation theatre not found.');
    }

    const upcomingSurgeries = await Surgery.find({
      operationTheatre: theatre._id,
      status: { $in: ['scheduled', 'confirmed', 'ready_for_ot', 'pre_op_ready'] },
    })
      .populate('leadSurgeon', 'firstName lastName specialization phone email')
      .populate('patient', 'firstName lastName mrn patientId gender age')
      .sort({ scheduledDate: 1, scheduledStartTime: 1 })
      .limit(20)
      .lean();

    const equipment = await OTEquipment.find({
      operationTheatre: theatre._id,
      isActive: true,
    })
      .sort({ category: 1, name: 1 })
      .lean();

    const auditLogs = await AuditLog.find({
      module: 'ot',
      $or: [
        { resourceId: String(theatre._id) },
        { 'details.theatreId': theatre.theatreId },
        { 'details.theatreCode': theatre.theatreId },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    return {
      theatre,
      upcomingSurgeries,
      equipment,
      auditLogs,
    };
  }

  /**
   * Action 5c: Update Theatre Configuration / Details
   */
  async updateTheatreDetails(ctx, theatreId, data) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) {
      throw new ApiError(404, 'Operation theatre not found.');
    }

    if (data.name) theatre.name = data.name;
    if (data.theatreType) theatre.theatreType = data.theatreType;
    if (data.floor) theatre.floor = data.floor;
    if (data.roomNumber) theatre.roomNumber = data.roomNumber;
    if (data.department) theatre.department = data.department;
    if (data.hospitalBranch) theatre.hospitalBranch = data.hospitalBranch;
    if (data.turnaroundTimeMinutes) theatre.turnaroundTimeMinutes = Number(data.turnaroundTimeMinutes);
    if (Array.isArray(data.capabilities)) theatre.capabilities = data.capabilities;
    if (data.maintenanceNotes !== undefined) theatre.maintenanceNotes = data.maintenanceNotes;

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'UPDATE_THEATRE_CONFIG',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, name: theatre.name },
    });

    return theatre;
  }

  /**
   * Action 5d: Update Theatre Status with strict clinical lifecycle validation
   */
  async updateTheatreStatus(ctx, theatreId, data) {
    const { status: targetStatus, reason, maintenanceNotes, assignedStaff, notes } = data;

    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) {
      throw new ApiError(404, 'Operation theatre not found.');
    }

    const prevStatus = theatre.status;

    // Rule 1: Cannot set room to available if surgery is currently occupying it
    if (targetStatus === 'available' && (theatre.currentOccupancy?.surgery || theatre.occupancyStatus === 'occupied')) {
      throw new ApiError(400, 'Cannot set theatre status to available while an active surgery is occupying it.');
    }

    // Rule 2: Cannot skip cleaning when transitioning from occupied
    if (prevStatus === 'occupied' && targetStatus === 'available') {
      throw new ApiError(400, 'Cannot transition directly from Occupied to Available. Turnover cleaning and verification are mandatory.');
    }

    // Rule 3: Returning to Available requires cleaning to be completed
    if (targetStatus === 'available' && theatre.cleaningDetails?.status && !['completed', 'not_required'].includes(theatre.cleaningDetails.status)) {
      throw new ApiError(400, `Cannot set theatre to Available while cleaning status is '${theatre.cleaningDetails.status}'. Please complete and verify cleaning.`);
    }

    // Rule 4: Returning to Available requires safety inspection not to be failed
    if (targetStatus === 'available' && theatre.safetyInspection?.status === 'failed') {
      throw new ApiError(400, 'Cannot set theatre to Available while safety inspection has failed. Remediation and re-inspection are required.');
    }

    // Rule 5: Maintenance, Out of Service, or Unavailable require a mandatory reason
    if (['maintenance', 'out_of_service', 'temporarily_unavailable'].includes(targetStatus) && (!reason || !reason.trim())) {
      throw new ApiError(400, `A mandatory reason is required to mark an operation theatre as '${targetStatus}'.`);
    }

    // Rule 6: Maintenance from occupied requires moving/cancelling the active case
    if (targetStatus === 'maintenance' && (theatre.currentOccupancy?.surgery || theatre.occupancyStatus === 'occupied')) {
      throw new ApiError(400, 'Cannot place theatre under maintenance while an active surgery is running.');
    }

    // Apply state changes
    theatre.status = targetStatus;

    if (targetStatus === 'available') {
      theatre.occupancyStatus = 'vacant';
    } else if (targetStatus === 'occupied') {
      theatre.occupancyStatus = 'occupied';
    } else if (targetStatus === 'reserved') {
      theatre.occupancyStatus = 'reserved';
    }

    if (maintenanceNotes || reason) {
      theatre.maintenanceNotes = maintenanceNotes || reason;
    }

    if (targetStatus === 'cleaning') {
      theatre.lastCleanedAt = new Date();
      if (!theatre.cleaningDetails) theatre.cleaningDetails = {};
      theatre.cleaningDetails.status = 'in_progress';
      theatre.cleaningDetails.startedAt = new Date();
      if (assignedStaff) theatre.cleaningDetails.assignedStaff = assignedStaff;
      if (notes) theatre.cleaningDetails.notes = notes;
    }

    if (targetStatus === 'maintenance') {
      theatre.nextScheduledMaintenance = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      if (!theatre.maintenanceHistory) theatre.maintenanceHistory = [];
      theatre.maintenanceHistory.unshift({
        requestId: `MNT-${new Date().getFullYear()}-${String(theatre.maintenanceHistory.length + 1).padStart(3, '0')}`,
        issueCategory: 'Status Change',
        description: reason || maintenanceNotes || 'Scheduled maintenance initiated',
        priority: 'high',
        reportedBy: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
        reportedAt: new Date(),
        status: 'open',
      });
    }

    if (!theatre.statusHistory) theatre.statusHistory = [];
    theatre.statusHistory.push({
      fromStatus: prevStatus,
      toStatus: targetStatus,
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      reason: reason || maintenanceNotes || '',
    });

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'UPDATE_THEATRE_STATUS',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, fromStatus: prevStatus, toStatus: targetStatus, reason },
    });

    return theatre;
  }

  /**
   * Action 5e: Start Room Occupancy (Operational Execution)
   */
  async startRoomOccupancy(ctx, theatreId, data) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    if (theatre.status === 'occupied' || theatre.occupancyStatus === 'occupied' || theatre.currentOccupancy?.surgery) {
      throw new ApiError(409, `Theatre ${theatre.name} is already occupied by an active surgical procedure.`);
    }

    if (['maintenance', 'out_of_service', 'cleaning', 'temporarily_unavailable'].includes(theatre.status)) {
      throw new ApiError(400, `Cannot start occupancy. Theatre is currently in '${theatre.status}' status.`);
    }

    const prevStatus = theatre.status;
    theatre.status = 'occupied';
    theatre.occupancyStatus = 'occupied';
    theatre.currentOccupancy = {
      surgery: data.surgeryId || null,
      surgeryBookingId: data.bookingId || '',
      patientId: data.patientId || '',
      patientName: data.patientName || '',
      patientMrn: data.patientMrn || data.patientId || '',
      procedureName: data.procedureName || 'Surgical Procedure',
      surgeonName: data.surgeonName || '',
      anesthetistName: data.anesthetistName || '',
      startTime: new Date(),
      expectedEndTime: data.expectedEndTime ? new Date(data.expectedEndTime) : null,
      actualReleaseTime: null,
    };

    if (!theatre.statusHistory) theatre.statusHistory = [];
    theatre.statusHistory.push({
      fromStatus: prevStatus,
      toStatus: 'occupied',
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      reason: `Occupancy started: ${data.procedureName || 'Surgical Procedure'}`,
    });

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'START_ROOM_OCCUPANCY',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, procedure: data.procedureName },
    });

    return theatre;
  }

  /**
   * Action 5f: End Room Occupancy (Release to Cleaning)
   */
  async endRoomOccupancy(ctx, theatreId, data = {}) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    const prevStatus = theatre.status;
    theatre.status = 'cleaning';
    theatre.occupancyStatus = 'vacant';
    theatre.lastCleanedAt = new Date();

    const defaultChecklist = [
      { task: 'Operating Table and accessories wiped & disinfected', isCompleted: false },
      { task: 'Anesthesia machine and circuit sanitized', isCompleted: false },
      { task: 'Surgical lighting and overhead booms disinfected', isCompleted: false },
      { task: 'Floors wet-vacuumed and disinfected with hospital-grade disinfectant', isCompleted: false },
      { task: 'Biohazard and sharps containers sealed and replaced', isCompleted: false },
      { task: 'Air exchange / laminar flow HEPA scrub cycle verified (15-20 ACH)', isCompleted: false },
      { task: 'Linen and drapes replaced with sterile sets', isCompleted: false },
      { task: 'Suction canisters and tubing cleared and re-sterilized', isCompleted: false },
    ];

    theatre.cleaningDetails = {
      status: 'pending',
      assignedStaff: data.assignedStaff || '',
      startedAt: null,
      completedAt: null,
      verifiedAt: null,
      verifiedBy: '',
      notes: data.notes || 'Post-procedure turnover cleaning initiated',
      checklist: defaultChecklist,
    };

    theatre.currentOccupancy = {
      surgery: null,
      surgeryBookingId: '',
      patientId: '',
      patientName: '',
      patientMrn: '',
      procedureName: '',
      surgeonName: '',
      startTime: null,
      expectedEndTime: null,
      actualReleaseTime: new Date(),
    };

    if (!theatre.statusHistory) theatre.statusHistory = [];
    theatre.statusHistory.push({
      fromStatus: prevStatus,
      toStatus: 'cleaning',
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      reason: 'Surgery released. Turnover cleaning initiated.',
    });

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'END_ROOM_OCCUPANCY',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId },
    });

    return theatre;
  }

  /**
   * Action 5g: Cleaning & Turnover Workflows
   */
  async startCleaning(ctx, theatreId, data = {}) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    if (theatre.currentOccupancy?.surgery || theatre.occupancyStatus === 'occupied') {
      throw new ApiError(400, 'Cannot clean theatre while an active surgery is occupying it.');
    }

    theatre.status = 'cleaning';
    const defaultChecklist = [
      { task: 'Operating Table and accessories wiped & disinfected', isCompleted: false },
      { task: 'Anesthesia machine and circuit sanitized', isCompleted: false },
      { task: 'Surgical lighting and overhead booms disinfected', isCompleted: false },
      { task: 'Floors wet-vacuumed and disinfected with hospital-grade disinfectant', isCompleted: false },
      { task: 'Biohazard and sharps containers sealed and replaced', isCompleted: false },
      { task: 'Air exchange / laminar flow HEPA scrub cycle verified (15-20 ACH)', isCompleted: false },
      { task: 'Linen and drapes replaced with sterile sets', isCompleted: false },
      { task: 'Suction canisters and tubing cleared and re-sterilized', isCompleted: false },
    ];

    theatre.cleaningDetails = {
      status: 'in_progress',
      assignedStaff: data.assignedStaff || `${ctx.user?.firstName || 'Housekeeping'} ${ctx.user?.lastName || ''}`.trim(),
      assignedStaffId: ctx.user?._id,
      startedAt: new Date(),
      completedAt: null,
      verifiedAt: null,
      verifiedBy: '',
      notes: data.notes || '',
      checklist: Array.isArray(data.checklist) && data.checklist.length > 0 ? data.checklist : defaultChecklist,
    };

    if (!theatre.statusHistory) theatre.statusHistory = [];
    theatre.statusHistory.push({
      fromStatus: theatre.status,
      toStatus: 'cleaning',
      changedAt: new Date(),
      changedBy: ctx.user?._id,
      changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
      reason: 'Cleaning in progress',
    });

    await theatre.save();
    return theatre;
  }

  async updateCleaning(ctx, theatreId, data) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    if (!theatre.cleaningDetails) {
      theatre.cleaningDetails = { status: 'in_progress', checklist: [] };
    }

    if (Array.isArray(data.checklist)) {
      theatre.cleaningDetails.checklist = data.checklist;
    }
    if (data.notes !== undefined) {
      theatre.cleaningDetails.notes = data.notes;
    }
    if (data.assignedStaff) {
      theatre.cleaningDetails.assignedStaff = data.assignedStaff;
    }

    await theatre.save();
    return theatre;
  }

  async completeCleaning(ctx, theatreId, data = {}) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    if (!theatre.cleaningDetails) {
      theatre.cleaningDetails = {};
    }

    theatre.cleaningDetails.status = 'verification_pending';
    theatre.cleaningDetails.completedAt = new Date();
    if (data.notes) theatre.cleaningDetails.notes = data.notes;
    theatre.lastCleanedAt = new Date();

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'COMPLETE_OT_CLEANING',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId },
    });

    return theatre;
  }

  async verifyCleaning(ctx, theatreId, data = {}) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    const verifierName = `${ctx.user?.firstName || 'Supervisor'} ${ctx.user?.lastName || ''}`.trim();
    if (!theatre.cleaningDetails) theatre.cleaningDetails = {};
    theatre.cleaningDetails.status = 'completed';
    theatre.cleaningDetails.verifiedAt = new Date();
    theatre.cleaningDetails.verifiedBy = verifierName;
    if (data.notes) theatre.cleaningDetails.notes = data.notes;

    const hasOpenCriticalMnt = (theatre.maintenanceHistory || []).some(
      (m) => ['open', 'in_progress'].includes(m.status) && ['high', 'critical'].includes(m.priority)
    );

    if (theatre.safetyInspection?.status !== 'failed' && !hasOpenCriticalMnt) {
      const prevStatus = theatre.status;
      theatre.status = 'available';
      theatre.occupancyStatus = 'vacant';

      if (!theatre.statusHistory) theatre.statusHistory = [];
      theatre.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'available',
        changedAt: new Date(),
        changedBy: ctx.user?._id,
        changerName: verifierName,
        reason: 'Cleaning verified and room cleared for surgical operations',
      });
    }

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'VERIFY_OT_CLEANING',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, verifiedBy: verifierName },
    });

    return theatre;
  }

  async failCleaning(ctx, theatreId, data = {}) {
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    if (!theatre.cleaningDetails) theatre.cleaningDetails = {};
    theatre.cleaningDetails.status = 'failed';
    theatre.cleaningDetails.notes = data.notes || data.reason || 'Cleaning failed inspection. Re-cleaning required.';
    theatre.status = 'cleaning';

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'FAIL_OT_CLEANING',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, reason: theatre.cleaningDetails.notes },
    });

    return theatre;
  }

  /**
   * Action 5h: Maintenance Logging & Resolutions
   */
  async createMaintenanceRequest(ctx, theatreId, data) {
    const { issueCategory, description, priority = 'medium', assignedTechnician } = data;
    if (!description || !description.trim()) {
      throw new ApiError(400, 'Maintenance description is required.');
    }

    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    const reqId = `MNT-${new Date().getFullYear()}-${String((theatre.maintenanceHistory || []).length + 1).padStart(3, '0')}`;
    const reportedBy = `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim();

    const requestObj = {
      requestId: reqId,
      issueCategory: issueCategory || 'General',
      description,
      priority,
      reportedBy,
      reportedAt: new Date(),
      assignedTechnician: assignedTechnician || 'Biomedical Engineering',
      status: 'open',
      resolutionNotes: '',
      resolvedAt: null,
      inspectedAt: null,
      inspectedBy: '',
    };

    if (!theatre.maintenanceHistory) theatre.maintenanceHistory = [];
    theatre.maintenanceHistory.unshift(requestObj);

    if (['high', 'critical'].includes(priority)) {
      const prevStatus = theatre.status;
      theatre.status = 'maintenance';
      theatre.maintenanceNotes = `[${priority.toUpperCase()}]: ${description}`;

      if (!theatre.statusHistory) theatre.statusHistory = [];
      theatre.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'maintenance',
        changedAt: new Date(),
        changedBy: ctx.user?._id,
        changerName: reportedBy,
        reason: `Maintenance request logged (${reqId}): ${description}`,
      });
    }

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'CREATE_OT_MAINTENANCE_REQUEST',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, requestId: reqId, priority, description },
    });

    return theatre;
  }

  async updateMaintenanceStatus(ctx, theatreId, reqId, data) {
    const { status: targetStatus, resolutionNotes } = data;
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    const req = (theatre.maintenanceHistory || []).find((m) => m.requestId === reqId || String(m._id) === reqId);
    if (!req) throw new ApiError(404, 'Maintenance request not found.');

    req.status = targetStatus;
    if (resolutionNotes) req.resolutionNotes = resolutionNotes;
    if (targetStatus === 'resolved') {
      req.resolvedAt = new Date();
      req.inspectedBy = `${ctx.user?.firstName || 'Tech'} ${ctx.user?.lastName || ''}`.trim();
      req.inspectedAt = new Date();
    }

    const openMnt = (theatre.maintenanceHistory || []).filter((m) => ['open', 'in_progress'].includes(m.status));
    if (openMnt.length === 0 && theatre.status === 'maintenance') {
      const prevStatus = theatre.status;
      theatre.status = 'pending_inspection';

      if (!theatre.statusHistory) theatre.statusHistory = [];
      theatre.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'pending_inspection',
        changedAt: new Date(),
        changedBy: ctx.user?._id,
        changerName: `${ctx.user?.firstName || 'Staff'} ${ctx.user?.lastName || ''}`.trim(),
        reason: 'All maintenance requests resolved. Awaiting safety inspection.',
      });
    }

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'UPDATE_OT_MAINTENANCE_REQUEST',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, requestId: reqId, status: targetStatus },
    });

    return theatre;
  }

  /**
   * Action 5i: Safety & Readiness Inspection
   */
  async recordSafetyInspection(ctx, theatreId, data) {
    const { status = 'passed', notes = '', checklist } = data;
    const theatre = await OperationTheatre.findOne({
      $or: [{ _id: mongoose.isValidObjectId(theatreId) ? theatreId : null }, { theatreId }],
    });
    if (!theatre) throw new ApiError(404, 'Operation theatre not found.');

    const inspector = `${ctx.user?.firstName || 'Clinical Engineering'} ${ctx.user?.lastName || ''}`.trim();

    theatre.safetyInspection = {
      status,
      lastInspectedAt: new Date(),
      inspectedBy: inspector,
      notes,
      checklist: Array.isArray(checklist) && checklist.length > 0 ? checklist : [
        { item: 'Emergency power & UPS backup indicator verified', passed: true },
        { item: 'Medical gas pressures (O2, N2O, Air, Vacuum) in normal range', passed: true },
        { item: 'Defibrillator and crash cart checked and seal intact', passed: true },
        { item: 'Fire safety and electrical grounding verified', passed: true },
        { item: 'Positive pressure airflow and room temp (20-22°C) verified', passed: true },
        { item: 'Sterile supply integrity confirmed', passed: true },
      ],
    };

    const openCriticalMnt = (theatre.maintenanceHistory || []).some(
      (m) => ['open', 'in_progress'].includes(m.status) && ['high', 'critical'].includes(m.priority)
    );

    if (status === 'passed' && !openCriticalMnt && ['pending_inspection', 'maintenance'].includes(theatre.status)) {
      if (theatre.cleaningDetails?.status === 'completed' || !theatre.cleaningDetails?.status) {
        const prevStatus = theatre.status;
        theatre.status = 'available';
        theatre.occupancyStatus = 'vacant';

        if (!theatre.statusHistory) theatre.statusHistory = [];
        theatre.statusHistory.push({
          fromStatus: prevStatus,
          toStatus: 'available',
          changedAt: new Date(),
          changedBy: ctx.user?._id,
          changerName: inspector,
          reason: 'Safety inspection passed. Room returned to active service.',
        });
      }
    } else if (status === 'failed') {
      theatre.status = 'pending_inspection';
    }

    await theatre.save();

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'RECORD_SAFETY_INSPECTION',
      module: 'ot',
      resourceId: String(theatre._id),
      status: 'SUCCESS',
      details: { theatreId: theatre.theatreId, inspectionStatus: status },
    });

    return theatre;
  }

  /**
   * Action 5j: Create New Operation Theatre Suite (Admin Provisioning)
   */
  async createOperationTheatre(ctx, data) {
    const hospitalId = ctx.hospitalId || ctx.hospital;
    if (!hospitalId) {
      throw new ApiError(400, 'Hospital ID context is required.');
    }

    let theatreId = data.theatreId;
    if (!theatreId) {
      const count = await OperationTheatre.countDocuments({ hospital: hospitalId });
      theatreId = `OT-${String(count + 1).padStart(2, '0')}`;
    }

    const existing = await OperationTheatre.findOne({ hospital: hospitalId, theatreId });
    if (existing) {
      throw new ApiError(409, `An operation theatre with code '${theatreId}' already exists.`);
    }

    const newTheatre = await OperationTheatre.create({
      theatreId,
      name: data.name || `${theatreId} - Surgical Suite`,
      theatreType: data.theatreType || 'Major',
      floor: data.floor || '2nd Floor, Surgical Block',
      roomNumber: data.roomNumber || `Suite ${theatreId}`,
      department: data.department || 'General Surgery',
      hospital: hospitalId,
      hospitalBranch: data.hospitalBranch || 'MAIN-01',
      status: 'available',
      occupancyStatus: 'vacant',
      capabilities: Array.isArray(data.capabilities) ? data.capabilities : ['General Surgery', 'HEPA Filtration'],
      turnaroundTimeMinutes: Number(data.turnaroundTimeMinutes) || 30,
      maintenanceNotes: data.maintenanceNotes || '',
      cleaningDetails: {
        status: 'completed',
        notes: 'Initial room commissioning complete',
      },
      safetyInspection: {
        status: 'passed',
        inspectedBy: 'Hospital Engineering',
        lastInspectedAt: new Date(),
      },
    });

    await AuditLog.create({
      user: ctx.user?._id,
      userEmail: ctx.user?.email || 'ot@hospital.org',
      action: 'CREATE_OPERATION_THEATRE',
      module: 'ot',
      resourceId: String(newTheatre._id),
      status: 'SUCCESS',
      details: { theatreId: newTheatre.theatreId, name: newTheatre.name },
    });

    return newTheatre;
  }

  /**
   * Action 5k: Room Status Availability Timeline
   */
  async getRoomStatusTimeline(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const targetDate = query.date || this._getTodayStr();

    const theatres = await OperationTheatre.find({ ...scopeFilter, isActive: true })
      .sort({ theatreId: 1 })
      .lean();

    const surgeries = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: targetDate,
      status: { $nin: ['cancelled'] },
    })
      .select('bookingId patientName procedureName scheduledStartTime scheduledEndTime actualStartTime actualEndTime status priority operationTheatre')
      .lean();

    const lanes = theatres.map((t) => {
      const roomSurgeries = surgeries.filter(
        (s) => String(s.operationTheatre) === String(t._id) || s.theatreCode === t.theatreId
      );

      const events = roomSurgeries.map((s) => ({
        id: s.bookingId,
        title: `${s.procedureName} (${s.patientName})`,
        startTime: s.actualStartTime || s.scheduledStartTime,
        endTime: s.actualEndTime || s.scheduledEndTime,
        status: s.status,
        priority: s.priority,
        type: 'surgery',
      }));

      if (t.status === 'cleaning' && t.cleaningDetails?.startedAt) {
        events.push({
          id: `CLN-${t.theatreId}`,
          title: `Turnover Cleaning (${t.cleaningDetails.status})`,
          startTime: t.cleaningDetails.startedAt,
          endTime: new Date(new Date(t.cleaningDetails.startedAt).getTime() + (t.turnaroundTimeMinutes || 30) * 60000),
          status: 'cleaning',
          type: 'cleaning',
        });
      }

      if (t.status === 'maintenance') {
        events.push({
          id: `MNT-${t.theatreId}`,
          title: `Maintenance (${t.maintenanceNotes || 'Under Service'})`,
          startTime: '08:00 AM',
          endTime: '08:00 PM',
          status: 'maintenance',
          type: 'maintenance',
        });
      }

      return {
        theatreId: t.theatreId,
        theatreName: t.name,
        theatreType: t.theatreType,
        status: t.status,
        occupancyStatus: t.occupancyStatus || 'vacant',
        events,
      };
    });

    return { date: targetDate, lanes };
  }

  /**
   * Action 5l: Export Room Status to CSV
   */
  async exportRoomStatusCsv(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const theatres = await OperationTheatre.find({ ...scopeFilter, isActive: true })
      .sort({ theatreId: 1 })
      .lean();

    const headers = [
      'Room Code',
      'Room Name',
      'Type',
      'Floor',
      'Department',
      'Operational Status',
      'Occupancy Status',
      'Current Surgery',
      'Patient Name',
      'Surgeon Name',
      'Occupancy Start',
      'Cleaning Status',
      'Last Cleaned',
      'Safety Inspection',
      'Next Maintenance',
    ];

    const rows = theatres.map((t) => [
      `"${t.theatreId || ''}"`,
      `"${(t.name || '').replace(/"/g, '""')}"`,
      `"${t.theatreType || 'Major'}"`,
      `"${t.floor || ''}"`,
      `"${t.department || ''}"`,
      `"${t.status || ''}"`,
      `"${t.occupancyStatus || 'vacant'}"`,
      `"${t.currentOccupancy?.surgeryBookingId || t.currentOccupancy?.procedureName || 'None'}"`,
      `"${t.currentOccupancy?.patientName || 'N/A'}"`,
      `"${t.currentOccupancy?.surgeonName || 'N/A'}"`,
      `"${t.currentOccupancy?.startTime ? new Date(t.currentOccupancy.startTime).toLocaleTimeString() : 'N/A'}"`,
      `"${t.cleaningDetails?.status || 'completed'}"`,
      `"${t.lastCleanedAt ? new Date(t.lastCleanedAt).toLocaleDateString() : 'N/A'}"`,
      `"${t.safetyInspection?.status || 'passed'}"`,
      `"${t.nextScheduledMaintenance ? new Date(t.nextScheduledMaintenance).toLocaleDateString() : 'N/A'}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  // =========================================================================
  // SURGICAL WORKFORCE & TEAMS MANAGEMENT MODULE
  // =========================================================================

  /**
   * Helper: Resolves eligible OT roles for a staff member
   */
  _resolveStaffOTRoles(user) {
    if (user.otQualifications?.eligibleRoles?.length > 0) {
      return user.otQualifications.eligibleRoles;
    }
    const roles = new Set();
    const roleName = String(user.roleName || user.role?.name || '').toUpperCase();
    const dept = String(user.department || '').toLowerCase();
    const spec = String(user.specialization || '').toLowerCase();
    const desig = String(user.designation || '').toLowerCase();

    if (roleName === 'DOCTOR') {
      const isAnesth = dept.includes('anesth') || spec.includes('anesth') || desig.includes('anesth');
      if (isAnesth) {
        roles.add('anesthetist');
      } else {
        roles.add('primary_surgeon');
        roles.add('assistant_surgeon');
      }
    } else if (roleName === 'NURSE') {
      roles.add('scrub_nurse');
      roles.add('circulating_nurse');
      roles.add('ot_nurse');
    } else if (roleName === 'OT_STAFF') {
      roles.add('ot_technician');
      roles.add('anesthesia_technician');
      roles.add('support_staff');
    }
    return Array.from(roles);
  }

  /**
   * 1. 8 Summary KPI Metrics for Surgical Workforce
   */
  async getSurgicalStaffSummary(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const dateStr = query.date || this._getTodayStr();

    const staffQuery = {
      roleName: { $in: ['DOCTOR', 'NURSE', 'OT_STAFF'] },
      status: { $ne: 'deleted' },
      ...(scopeFilter.hospital ? { hospital: scopeFilter.hospital } : {}),
      ...(scopeFilter.hospitalBranch ? { hospitalBranch: scopeFilter.hospitalBranch } : {}),
    };

    const allStaff = await User.find(staffQuery)
      .select('firstName lastName employeeId roleName department specialization status otQualifications workingHours availableDays')
      .lean();

    const activeLeaves = await Leave.find({
      doctor: { $in: allStaff.map((u) => u._id) },
      status: { $in: ['approved', 'Approved'] },
      startDate: { $lte: new Date(dateStr + 'T23:59:59.999Z') },
      endDate: { $gte: new Date(dateStr + 'T00:00:00.000Z') },
    })
      .select('doctor leaveType')
      .lean();

    const leaveStaffMap = new Set(activeLeaves.map((l) => String(l.doctor)));

    const todaySurgeries = await Surgery.find({
      ...scopeFilter,
      scheduledDateStr: dateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    })
      .select('leadSurgeon assistantSurgeon anesthetist scrubNurse circulatingNurse otTechnician additionalStaff status')
      .lean();

    const assignedStaffSet = new Set();
    const inSurgeryStaffSet = new Set();

    for (const s of todaySurgeries) {
      const isOngoing = ['procedure_started', 'in_progress', 'anesthesia_induced', 'ready_for_ot', 'pre_op_ready'].includes(s.status);
      const members = [
        s.leadSurgeon,
        s.assistantSurgeon,
        s.anesthetist,
        s.scrubNurse,
        s.circulatingNurse,
        s.otTechnician,
        ...(s.additionalStaff || []).map((m) => m.staff),
      ].filter(Boolean);

      for (const mId of members) {
        const idStr = String(mId);
        assignedStaffSet.add(idStr);
        if (isOngoing) {
          inSurgeryStaffSet.add(idStr);
        }
      }
    }

    let totalStaff = 0;
    let availableStaff = 0;
    let currentlyAssigned = 0;
    let surgeons = 0;
    let anesthetists = 0;
    let otNurses = 0;
    let technicians = 0;
    let onLeaveUnavailable = 0;

    for (const u of allStaff) {
      const uId = String(u._id);
      const isActive = u.status === 'active';
      const onLeave = leaveStaffMap.has(uId);
      const isAssigned = assignedStaffSet.has(uId);
      const isInSurgery = inSurgeryStaffSet.has(uId);
      const roles = this._resolveStaffOTRoles(u);

      if (isActive) {
        totalStaff++;

        if (roles.includes('primary_surgeon') || roles.includes('assistant_surgeon')) {
          surgeons++;
        }
        if (roles.includes('anesthetist')) {
          anesthetists++;
        }
        if (roles.includes('scrub_nurse') || roles.includes('circulating_nurse') || roles.includes('ot_nurse')) {
          otNurses++;
        }
        if (roles.includes('ot_technician') || roles.includes('anesthesia_technician') || roles.includes('support_staff')) {
          technicians++;
        }

        if (onLeave || !isActive) {
          onLeaveUnavailable++;
        } else if (isInSurgery || isAssigned) {
          currentlyAssigned++;
        } else {
          availableStaff++;
        }
      } else {
        onLeaveUnavailable++;
      }
    }

    return {
      totalStaff,
      availableStaff,
      currentlyAssigned,
      surgeons,
      anesthetists,
      otNurses,
      technicians,
      onLeaveUnavailable,
      date: dateStr,
    };
  }

  /**
   * 2. Searchable, Filterable Surgical Staff Directory
   */
  async getSurgicalStaffDirectory(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const dateStr = query.date || this._getTodayStr();
    const search = query.search ? String(query.search).trim() : '';
    const roleFilter = query.role ? String(query.role).trim().toLowerCase() : '';
    const deptFilter = query.department ? String(query.department).trim() : '';
    const specialtyFilter = query.specialty ? String(query.specialty).trim() : '';
    const availabilityFilter = query.availability ? String(query.availability).trim().toLowerCase() : '';
    const empStatusFilter = query.employmentStatus ? String(query.employmentStatus).trim() : '';
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.max(1, Math.min(100, parseInt(query.limit || '20', 10)));

    const matchQuery = {
      roleName: { $in: ['DOCTOR', 'NURSE', 'OT_STAFF'] },
      status: { $ne: 'deleted' },
      ...(scopeFilter.hospital ? { hospital: scopeFilter.hospital } : {}),
      ...(scopeFilter.hospitalBranch ? { hospitalBranch: scopeFilter.hospitalBranch } : {}),
    };

    if (search) {
      matchQuery.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { employeeId: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { specialization: { $regex: search, $options: 'i' } },
      ];
    }

    if (deptFilter && deptFilter !== 'all') {
      matchQuery.department = { $regex: deptFilter, $options: 'i' };
    }

    if (specialtyFilter && specialtyFilter !== 'all') {
      matchQuery.specialization = { $regex: specialtyFilter, $options: 'i' };
    }

    if (empStatusFilter && empStatusFilter !== 'all') {
      matchQuery.status = empStatusFilter;
    }

    const allStaff = await User.find(matchQuery)
      .select('firstName lastName employeeId email phone roleName department specialization designation qualification highestQualification licenseNumber status joiningDate profileImage documents otQualifications workingHours availableDays hospitalBranch')
      .lean();

    const leaves = await Leave.find({
      doctor: { $in: allStaff.map((u) => u._id) },
      status: { $in: ['approved', 'Approved'] },
      startDate: { $lte: new Date(dateStr + 'T23:59:59.999Z') },
      endDate: { $gte: new Date(dateStr + 'T00:00:00.000Z') },
    }).lean();

    const leaveMap = new Map();
    leaves.forEach((l) => leaveMap.set(String(l.doctor), l));

    const staffIds = allStaff.map((u) => u._id);
    const surgeries = await Surgery.find({
      $or: [
        { leadSurgeon: { $in: staffIds } },
        { assistantSurgeon: { $in: staffIds } },
        { anesthetist: { $in: staffIds } },
        { scrubNurse: { $in: staffIds } },
        { circulatingNurse: { $in: staffIds } },
        { otTechnician: { $in: staffIds } },
        { 'additionalStaff.staff': { $in: staffIds } },
      ],
      status: { $nin: ['cancelled', 'postponed'] },
    })
      .select('bookingId procedureName scheduledDateStr scheduledStartTime scheduledEndTime status theatreCode operationTheatre leadSurgeon assistantSurgeon anesthetist scrubNurse circulatingNurse otTechnician additionalStaff')
      .sort({ scheduledDate: 1 })
      .lean();

    const shifts = await ShiftAssignment.find({
      employee: { $in: staffIds },
      dateStr,
      status: { $in: ['scheduled', 'confirmed'] },
    }).lean();

    const shiftMap = new Map();
    shifts.forEach((s) => shiftMap.set(String(s.employee), s));

    const populated = allStaff.map((u) => {
      const uId = String(u._id);
      const eligibleRoles = this._resolveStaffOTRoles(u);
      const leave = leaveMap.get(uId);
      const assignedShift = shiftMap.get(uId);

      const userSurgeries = surgeries.filter((s) => {
        return (
          String(s.leadSurgeon) === uId ||
          String(s.assistantSurgeon) === uId ||
          String(s.anesthetist) === uId ||
          String(s.scrubNurse) === uId ||
          String(s.circulatingNurse) === uId ||
          String(s.otTechnician) === uId ||
          (s.additionalStaff || []).some((m) => String(m.staff) === uId)
        );
      });

      const todayCases = userSurgeries.filter((s) => s.scheduledDateStr === dateStr);
      const ongoingCase = todayCases.find((s) =>
        ['procedure_started', 'in_progress', 'anesthesia_induced', 'ready_for_ot'].includes(s.status)
      );
      const nextUpcoming = userSurgeries.find(
        (s) => s.scheduledDateStr >= dateStr && ['scheduled', 'rescheduled', 'confirmed'].includes(s.status)
      );

      let availability = 'available';
      let availabilityReason = 'Ready for assignment';

      if (u.status !== 'active') {
        availability = 'inactive';
        availabilityReason = `Employee status: ${u.status}`;
      } else if (leave) {
        availability = 'on_leave';
        availabilityReason = `Approved leave (${leave.leaveType || 'General'})`;
      } else if (ongoingCase) {
        availability = 'in_surgery';
        availabilityReason = `In surgery: ${ongoingCase.bookingId} (${ongoingCase.procedureName})`;
      } else if (todayCases.length > 0) {
        availability = 'assigned';
        availabilityReason = `Assigned to ${todayCases.length} case(s) today`;
      } else if (assignedShift && assignedShift.status === 'absent') {
        availability = 'unavailable';
        availabilityReason = 'Marked absent on shift';
      }

      return {
        _id: u._id,
        id: u._id,
        employeeId: u.employeeId || 'EMP-' + String(u._id).slice(-4).toUpperCase(),
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim(),
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        phone: u.phone,
        roleName: u.roleName,
        department: u.department || 'Clinical Services',
        specialization: u.specialization || 'General',
        designation: u.designation || u.roleName,
        qualification: u.qualification || u.highestQualification || 'MD / MBBS / RN',
        licenseNumber: u.licenseNumber || '',
        hospitalBranch: u.hospitalBranch || 'MAIN-01',
        status: u.status,
        eligibleRoles,
        availability,
        availabilityReason,
        leaveDetails: leave ? { leaveType: leave.leaveType, startDate: leave.startDate, endDate: leave.endDate } : null,
        currentShift: assignedShift
          ? {
              shiftName: assignedShift.shiftName,
              shiftCode: assignedShift.shiftCode,
              startTime: assignedShift.shiftStartTime,
              endTime: assignedShift.shiftEndTime,
            }
          : {
              shiftName: 'General Shift',
              startTime: u.workingHours?.start || '08:00 AM',
              endTime: u.workingHours?.end || '05:00 PM',
            },
        currentSurgery: ongoingCase
          ? {
              bookingId: ongoingCase.bookingId,
              procedureName: ongoingCase.procedureName,
              theatreCode: ongoingCase.theatreCode,
              time: `${ongoingCase.scheduledStartTime} - ${ongoingCase.scheduledEndTime}`,
            }
          : null,
        nextScheduledSurgery: nextUpcoming
          ? {
              bookingId: nextUpcoming.bookingId,
              procedureName: nextUpcoming.procedureName,
              theatreCode: nextUpcoming.theatreCode,
              date: nextUpcoming.scheduledDateStr,
              time: `${nextUpcoming.scheduledStartTime} - ${nextUpcoming.scheduledEndTime}`,
            }
          : null,
        workloadSummary: {
          todayCount: todayCases.length,
          upcomingCount: userSurgeries.filter((s) => s.scheduledDateStr > dateStr).length,
          completedCount: userSurgeries.filter((s) => s.status === 'completed').length,
          totalAssigned: userSurgeries.length,
        },
      };
    });

    let filtered = populated;
    if (roleFilter && roleFilter !== 'all') {
      filtered = filtered.filter((s) => s.eligibleRoles.includes(roleFilter));
    }
    if (availabilityFilter && availabilityFilter !== 'all') {
      filtered = filtered.filter((s) => s.availability === availabilityFilter);
    }

    const total = filtered.length;
    const startIndex = (page - 1) * limit;
    const paginatedStaff = filtered.slice(startIndex, startIndex + limit);

    return {
      staff: paginatedStaff,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * 3. Complete Staff Profile Details
   */
  async getStaffProfileDetails(ctx, staffId) {
    const user = await User.findById(staffId)
      .select('-password')
      .lean();

    if (!user) {
      throw new ApiError(404, `Staff member with ID ${staffId} not found`);
    }

    const eligibleRoles = this._resolveStaffOTRoles(user);
    const todayStr = this._getTodayStr();

    // Assignment history
    const pastSurgeries = await Surgery.find({
      $or: [
        { leadSurgeon: staffId },
        { assistantSurgeon: staffId },
        { anesthetist: staffId },
        { scrubNurse: staffId },
        { circulatingNurse: staffId },
        { otTechnician: staffId },
        { 'additionalStaff.staff': staffId },
      ],
    })
      .select('bookingId procedureName department scheduledDate scheduledDateStr scheduledStartTime scheduledEndTime status theatreCode operationTheatre leadSurgeon anesthetist actualDurationMinutes postOpNotes teamAssignmentHistory')
      .sort({ scheduledDate: -1 })
      .limit(50)
      .lean();

    // Workload breakdown
    const completedSurgeries = pastSurgeries.filter((s) => s.status === 'completed');
    const upcomingSurgeries = pastSurgeries.filter((s) => s.scheduledDateStr >= todayStr && ['scheduled', 'rescheduled', 'confirmed'].includes(s.status));
    const activeSurgeries = pastSurgeries.filter((s) => ['procedure_started', 'in_progress', 'ready_for_ot'].includes(s.status));

    // Approved & Pending Leaves
    const leaveHistory = await Leave.find({
      doctor: staffId,
    })
      .sort({ startDate: -1 })
      .limit(20)
      .lean();

    // Shift assignments
    const shiftHistory = await ShiftAssignment.find({
      employee: staffId,
    })
      .sort({ date: -1 })
      .limit(10)
      .lean();

    // Teams this staff belongs to
    const surgicalTeams = await SurgicalTeam.find({
      $or: [{ teamLeader: staffId }, { 'members.staff': staffId }],
      status: { $ne: 'disbanded' },
    }).lean();

    return {
      staff: {
        ...user,
        eligibleRoles,
      },
      assignmentHistory: pastSurgeries,
      workload: {
        totalSurgeries: pastSurgeries.length,
        completedCount: completedSurgeries.length,
        upcomingCount: upcomingSurgeries.length,
        activeCount: activeSurgeries.length,
        totalMinutes: completedSurgeries.reduce((acc, curr) => acc + (curr.actualDurationMinutes || 120), 0),
      },
      leaves: leaveHistory,
      shifts: shiftHistory,
      surgicalTeams,
    };
  }

  /**
   * 4. Update Staff OT Qualifications
   */
  async updateStaffOTQualifications(ctx, staffId, payload = {}) {
    const user = await User.findById(staffId);
    if (!user) throw new ApiError(404, `Staff with ID ${staffId} not found`);

    user.otQualifications = {
      eligibleRoles: payload.eligibleRoles || user.otQualifications?.eligibleRoles || [],
      specializedSkills: payload.specializedSkills || user.otQualifications?.specializedSkills || [],
      approvedSpecialties: payload.approvedSpecialties || user.otQualifications?.approvedSpecialties || [],
      certifications: payload.certifications || user.otQualifications?.certifications || [],
      trainingStatus: payload.trainingStatus || user.otQualifications?.trainingStatus || 'certified',
    };

    await user.save();

    try {
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'system',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'UPDATE_OT_QUALIFICATIONS',
        module: 'operation_theatre',
        resourceId: String(staffId),
        details: { staffName: `${user.firstName} ${user.lastName}`, eligibleRoles: user.otQualifications.eligibleRoles },
      });
    } catch (e) {
      logger.warn('Audit log error on qualifications update:', e.message);
    }

    return user.otQualifications;
  }

  /**
   * 5. Check Individual Staff Availability for a Time Window
   */
  async checkStaffAvailability(ctx, staffId, options = {}) {
    const { date, startTime, endTime, excludeSurgeryId } = options;
    const targetDate = date || this._getTodayStr();

    const user = await User.findById(staffId).lean();
    if (!user) {
      return { isAvailable: false, status: 'not_found', conflicts: ['Staff user record not found'] };
    }

    const staffName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    const conflicts = [];

    if (user.status !== 'active') {
      conflicts.push(`Employee is inactive (status: ${user.status})`);
    }

    // Approved leave check
    const leave = await Leave.findOne({
      doctor: staffId,
      status: { $in: ['approved', 'Approved'] },
      startDate: { $lte: new Date(targetDate + 'T23:59:59.999Z') },
      endDate: { $gte: new Date(targetDate + 'T00:00:00.000Z') },
    }).lean();

    if (leave) {
      conflicts.push(`Staff is on approved leave (${leave.leaveType || 'Leave'}) on ${targetDate}`);
    }

    // Overlapping surgery check
    if (startTime && endTime) {
      const overlapQuery = {
        scheduledDateStr: targetDate,
        status: { $nin: ['cancelled', 'postponed'] },
        $or: [
          { leadSurgeon: staffId },
          { assistantSurgeon: staffId },
          { anesthetist: staffId },
          { scrubNurse: staffId },
          { circulatingNurse: staffId },
          { otTechnician: staffId },
          { 'additionalStaff.staff': staffId },
        ],
      };

      if (excludeSurgeryId) {
        overlapQuery._id = { $ne: excludeSurgeryId };
      }

      const overlaps = await Surgery.find(overlapQuery).lean();
      for (const ov of overlaps) {
        if (checkTimeOverlap(startTime, endTime, ov.scheduledStartTime, ov.scheduledEndTime)) {
          conflicts.push(`Overlapping surgery commitment: Procedure ${ov.bookingId} (${ov.procedureName}) at ${ov.scheduledStartTime}-${ov.scheduledEndTime}`);
          break;
        }
      }
    }

    // Shift assignment check
    const shift = await ShiftAssignment.findOne({
      employee: staffId,
      dateStr: targetDate,
      status: { $in: ['scheduled', 'confirmed'] },
    }).lean();

    const status = conflicts.length === 0 ? 'available' : (leave ? 'on_leave' : 'assigned');

    return {
      isAvailable: conflicts.length === 0,
      status,
      staffName,
      conflicts,
      shift: shift ? { name: shift.shiftName, startTime: shift.shiftStartTime, endTime: shift.shiftEndTime } : null,
    };
  }

  /**
   * 6. Pre-assignment Validation Engine for Surgical Teams
   */
  async validateTeamAssignment(ctx, payload = {}) {
    const {
      surgeryId,
      date,
      startTime,
      endTime,
      leadSurgeon,
      assistantSurgeon,
      anesthetist,
      scrubNurse,
      circulatingNurse,
      otTechnician,
      additionalStaff = [],
    } = payload;

    const conflicts = [];
    const warnings = [];

    let surgeryDate = date;
    let surgeryStart = startTime;
    let surgeryEnd = endTime;

    if (surgeryId) {
      const existingSurgery = await Surgery.findById(surgeryId).lean();
      if (existingSurgery) {
        surgeryDate = surgeryDate || existingSurgery.scheduledDateStr;
        surgeryStart = surgeryStart || existingSurgery.scheduledStartTime;
        surgeryEnd = surgeryEnd || existingSurgery.scheduledEndTime;
      }
    }

    if (!leadSurgeon) {
      conflicts.push({
        role: 'leadSurgeon',
        reason: 'Primary / Lead Surgeon is required for surgical procedure.',
      });
    }

    const assignedRoles = [
      { role: 'leadSurgeon', staffId: leadSurgeon, requiredEligible: ['primary_surgeon', 'assistant_surgeon'] },
      { role: 'assistantSurgeon', staffId: assistantSurgeon, requiredEligible: ['primary_surgeon', 'assistant_surgeon'] },
      { role: 'anesthetist', staffId: anesthetist, requiredEligible: ['anesthetist'] },
      { role: 'scrubNurse', staffId: scrubNurse, requiredEligible: ['scrub_nurse', 'ot_nurse', 'circulating_nurse'] },
      { role: 'circulatingNurse', staffId: circulatingNurse, requiredEligible: ['circulating_nurse', 'ot_nurse', 'scrub_nurse'] },
      { role: 'otTechnician', staffId: otTechnician, requiredEligible: ['ot_technician', 'anesthesia_technician', 'support_staff'] },
      ...additionalStaff.map((m, idx) => ({ role: `additionalStaff[${idx}]`, staffId: m.staff, requiredEligible: [] })),
    ].filter((item) => item.staffId);

    // Multi-role conflict detection
    const staffRoleMap = new Map();
    for (const item of assignedRoles) {
      const idStr = String(item.staffId);
      if (staffRoleMap.has(idStr)) {
        const prevRole = staffRoleMap.get(idStr);
        conflicts.push({
          role: item.role,
          staffId: idStr,
          reason: `Multi-role conflict: Staff cannot be simultaneously assigned as ${prevRole} and ${item.role} on the same surgery.`,
        });
      } else {
        staffRoleMap.set(idStr, item.role);
      }
    }

    // Individual validations
    for (const item of assignedRoles) {
      const user = await User.findById(item.staffId).lean();
      if (!user) {
        conflicts.push({ role: item.role, staffId: item.staffId, reason: 'Assigned staff user record not found.' });
        continue;
      }

      const staffName = `${user.firstName || ''} ${user.lastName || ''}`.trim();

      if (user.status !== 'active') {
        conflicts.push({
          role: item.role,
          staffId: item.staffId,
          staffName,
          reason: `Staff ${staffName} is inactive (status: ${user.status}) and cannot be assigned to surgical teams.`,
        });
      }

      const eligible = this._resolveStaffOTRoles(user);
      if (item.requiredEligible.length > 0) {
        const hasQual = item.requiredEligible.some((r) => eligible.includes(r));
        if (!hasQual) {
          conflicts.push({
            role: item.role,
            staffId: item.staffId,
            staffName,
            reason: `Role eligibility conflict: ${staffName} is not qualified or certified for ${item.role} (eligible roles: ${eligible.join(', ') || 'none'}).`,
          });
        }
      }

      if (surgeryDate) {
        const leave = await Leave.findOne({
          doctor: item.staffId,
          status: { $in: ['approved', 'Approved'] },
          startDate: { $lte: new Date(surgeryDate + 'T23:59:59.999Z') },
          endDate: { $gte: new Date(surgeryDate + 'T00:00:00.000Z') },
        }).lean();

        if (leave) {
          conflicts.push({
            role: item.role,
            staffId: item.staffId,
            staffName,
            reason: `Approved leave conflict: ${staffName} is on approved ${leave.leaveType || 'leave'} on ${surgeryDate}.`,
          });
        }
      }

      if (surgeryDate && surgeryStart && surgeryEnd) {
        const overlapQuery = {
          scheduledDateStr: surgeryDate,
          status: { $nin: ['cancelled', 'postponed'] },
          $or: [
            { leadSurgeon: item.staffId },
            { assistantSurgeon: item.staffId },
            { anesthetist: item.staffId },
            { scrubNurse: item.staffId },
            { circulatingNurse: item.staffId },
            { otTechnician: item.staffId },
            { 'additionalStaff.staff': item.staffId },
          ],
        };

        if (surgeryId) {
          overlapQuery._id = { $ne: surgeryId };
        }

        const overlappingSurgeries = await Surgery.find(overlapQuery).lean();
        for (const ov of overlappingSurgeries) {
          if (checkTimeOverlap(surgeryStart, surgeryEnd, ov.scheduledStartTime, ov.scheduledEndTime)) {
            conflicts.push({
              role: item.role,
              staffId: item.staffId,
              staffName,
              reason: `Overlapping surgery conflict: ${staffName} is already assigned to procedure ${ov.bookingId} (${ov.procedureName}) scheduled ${ov.scheduledStartTime}-${ov.scheduledEndTime}.`,
            });
            break;
          }
        }
      }
    }

    return {
      isValid: conflicts.length === 0,
      conflicts,
      warnings,
    };
  }

  /**
   * 7. Reusable Surgical Teams / Templates Management
   */
  async getSurgicalTeamsList(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const search = query.search ? String(query.search).trim() : '';
    const deptFilter = query.department ? String(query.department).trim() : '';
    const statusFilter = query.status ? String(query.status).trim() : '';

    const filter = { ...scopeFilter };
    if (deptFilter && deptFilter !== 'all') {
      filter.department = { $regex: deptFilter, $options: 'i' };
    }
    if (statusFilter && statusFilter !== 'all') {
      filter.status = statusFilter;
    }
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { teamCode: { $regex: search, $options: 'i' } },
        { teamLeaderName: { $regex: search, $options: 'i' } },
        { department: { $regex: search, $options: 'i' } },
      ];
    }

    const teams = await SurgicalTeam.find(filter)
      .populate('teamLeader', 'firstName lastName email employeeId department specialization')
      .populate('members.staff', 'firstName lastName email employeeId department specialization status')
      .sort({ createdAt: -1 })
      .lean();

    return teams;
  }

  async createSurgicalTeam(ctx, payload = {}) {
    const { name, department, teamLeader, members = [], specialty, description } = payload;
    if (!name || !name.trim()) throw new ApiError(400, 'Team name is required');
    if (!department || !department.trim()) throw new ApiError(400, 'Department is required');
    if (!teamLeader) throw new ApiError(400, 'Team leader / Primary Surgeon is required');

    const leaderDoc = await User.findById(teamLeader).lean();
    if (!leaderDoc || leaderDoc.status !== 'active') {
      throw new ApiError(400, 'Team leader must be an active doctor');
    }

    let teamCode = payload.teamCode ? String(payload.teamCode).trim().toUpperCase() : '';
    if (!teamCode) {
      let count = await SurgicalTeam.countDocuments({ hospital: ctx.hospitalId });
      teamCode = `TEAM-${String(department).slice(0, 3).toUpperCase()}-${String(count + 1).padStart(2, '0')}`;
      while (await SurgicalTeam.exists({ hospital: ctx.hospitalId, teamCode })) {
        count++;
        teamCode = `TEAM-${String(department).slice(0, 3).toUpperCase()}-${String(count + 1).padStart(2, '0')}`;
      }
    }

    const existing = await SurgicalTeam.findOne({ hospital: ctx.hospitalId, teamCode }).lean();
    if (existing) {
      throw new ApiError(409, `Surgical team with code ${teamCode} already exists.`);
    }

    const staffIds = new Set();
    const formattedMembers = [];
    let leaderIncluded = false;

    for (const m of members) {
      if (!m.staff) continue;
      const idStr = String(m.staff);
      if (staffIds.has(idStr)) {
        throw new ApiError(400, `Duplicate member: Staff member cannot be added multiple times to the same team.`);
      }
      staffIds.add(idStr);

      const staffDoc = await User.findById(m.staff).lean();
      if (!staffDoc || staffDoc.status !== 'active') {
        throw new ApiError(400, `Member ${m.staffName || m.staff} must be an active employee`);
      }

      const isLeader = idStr === String(teamLeader);
      if (isLeader) leaderIncluded = true;

      formattedMembers.push({
        staff: m.staff,
        staffName: `${staffDoc.firstName || ''} ${staffDoc.lastName || ''}`.trim(),
        employeeId: staffDoc.employeeId || '',
        role: m.role || 'support_staff',
        roleDisplayName: m.roleDisplayName || m.role,
        department: staffDoc.department || department,
        isPrimary: isLeader,
        joinedAt: new Date(),
      });
    }

    if (!leaderIncluded) {
      formattedMembers.unshift({
        staff: leaderDoc._id,
        staffName: `${leaderDoc.firstName || ''} ${leaderDoc.lastName || ''}`.trim(),
        employeeId: leaderDoc.employeeId || '',
        role: 'primary_surgeon',
        roleDisplayName: 'Lead Primary Surgeon',
        department: leaderDoc.department || department,
        isPrimary: true,
        joinedAt: new Date(),
      });
    }

    const team = await SurgicalTeam.create({
      teamCode,
      name: name.trim(),
      hospital: ctx.hospitalId,
      hospitalBranch: ctx.userBranch || 'MAIN-01',
      department: department.trim(),
      specialty: specialty || '',
      description: description || '',
      teamLeader: leaderDoc._id,
      teamLeaderName: `${leaderDoc.firstName || ''} ${leaderDoc.lastName || ''}`.trim(),
      members: formattedMembers,
      effectiveDate: payload.effectiveDate ? new Date(payload.effectiveDate) : new Date(),
      status: payload.status || 'active',
      isTemplate: payload.isTemplate !== false,
      createdBy: ctx.user?._id || null,
    });

    try {
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'system',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'CREATE_SURGICAL_TEAM',
        module: 'operation_theatre',
        resourceId: String(team._id),
        details: { teamCode, name: team.name, department: team.department, leader: team.teamLeaderName },
      });
    } catch (e) {
      logger.warn('Audit log error on team create:', e.message);
    }

    return team;
  }

  async getSurgicalTeamById(ctx, teamId) {
    const team = await SurgicalTeam.findById(teamId)
      .populate('teamLeader', 'firstName lastName email employeeId department specialization')
      .populate('members.staff', 'firstName lastName email employeeId department specialization status')
      .lean();

    if (!team) throw new ApiError(404, `Surgical team with ID ${teamId} not found`);

    const pastSurgeries = await Surgery.find({
      surgicalTeam: team._id,
    })
      .select('bookingId procedureName scheduledDateStr status theatreCode leadSurgeonName actualDurationMinutes')
      .sort({ scheduledDate: -1 })
      .limit(20)
      .lean();

    return {
      ...team,
      pastSurgeries,
    };
  }

  async updateSurgicalTeam(ctx, teamId, payload = {}) {
    const team = await SurgicalTeam.findById(teamId);
    if (!team) throw new ApiError(404, `Surgical team with ID ${teamId} not found`);

    const changerName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Coordinator';

    if (payload.name) team.name = payload.name.trim();
    if (payload.department) team.department = payload.department.trim();
    if (payload.specialty !== undefined) team.specialty = payload.specialty;
    if (payload.description !== undefined) team.description = payload.description;
    if (payload.status) team.status = payload.status;

    if (payload.teamLeader) {
      const leaderDoc = await User.findById(payload.teamLeader).lean();
      if (!leaderDoc || leaderDoc.status !== 'active') throw new ApiError(400, 'Team leader must be an active doctor');
      team.teamLeader = leaderDoc._id;
      team.teamLeaderName = `${leaderDoc.firstName || ''} ${leaderDoc.lastName || ''}`.trim();
    }

    if (Array.isArray(payload.members)) {
      const staffIds = new Set();
      const newMembers = [];

      for (const m of payload.members) {
        if (!m.staff) continue;
        const idStr = String(m.staff);
        if (staffIds.has(idStr)) throw new ApiError(400, 'Duplicate member assignment in team');
        staffIds.add(idStr);

        const staffDoc = await User.findById(m.staff).lean();
        if (!staffDoc || staffDoc.status !== 'active') throw new ApiError(400, 'Members must be active staff');

        newMembers.push({
          staff: m.staff,
          staffName: `${staffDoc.firstName || ''} ${staffDoc.lastName || ''}`.trim(),
          employeeId: staffDoc.employeeId || '',
          role: m.role || 'support_staff',
          roleDisplayName: m.roleDisplayName || m.role,
          department: staffDoc.department || team.department,
          isPrimary: idStr === String(team.teamLeader),
          joinedAt: new Date(),
        });
      }

      team.members = newMembers;
      team.memberHistory.push({
        action: 'replaced',
        reason: payload.changeReason || 'Team roster updated',
        changedAt: new Date(),
        changedBy: ctx.user?._id || null,
        changerName,
      });
    }

    team.updatedBy = ctx.user?._id || null;
    await team.save();

    try {
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'system',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'UPDATE_SURGICAL_TEAM',
        module: 'operation_theatre',
        resourceId: String(team._id),
        details: { teamCode: team.teamCode, name: team.name, membersCount: team.members.length },
      });
    } catch (e) {
      logger.warn('Audit log error on team update:', e.message);
    }

    return team;
  }

  async deleteSurgicalTeam(ctx, teamId) {
    const team = await SurgicalTeam.findById(teamId);
    if (!team) throw new ApiError(404, `Surgical team with ID ${teamId} not found`);

    team.status = 'inactive';
    await team.save();

    try {
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'system',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'DEACTIVATE_SURGICAL_TEAM',
        module: 'operation_theatre',
        resourceId: String(team._id),
        details: { teamCode: team.teamCode, name: team.name },
      });
    } catch (e) {
      logger.warn('Audit log error on team delete:', e.message);
    }

    return { success: true, message: `Team ${team.name} deactivated successfully` };
  }

  /**
   * 8. Assign or Update Surgical Team for a Surgery
   */
  async assignSurgeryTeam(ctx, surgeryId, payload = {}) {
    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, `Surgery with ID ${surgeryId} not found`);
    }

    const validation = await this.validateTeamAssignment(ctx, {
      surgeryId,
      date: surgery.scheduledDateStr,
      startTime: surgery.scheduledStartTime,
      endTime: surgery.scheduledEndTime,
      ...payload,
    });

    if (!validation.isValid) {
      const errMsgs = validation.conflicts.map((c) => c.reason).join(' | ');
      throw new ApiError(409, `Team assignment conflict: ${errMsgs}`);
    }

    const changerName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Authorized Coordinator';
    const reason = payload.reason || 'Surgical team assignment update';

    const recordRoleChange = (role, prevId, prevName, newId, newName) => {
      if (String(prevId || '') !== String(newId || '')) {
        surgery.teamAssignmentHistory.push({
          staff: newId || null,
          staffName: newName || '',
          role,
          previousMember: prevId || null,
          previousMemberName: prevName || '',
          action: prevId ? (newId ? 'replaced' : 'removed') : 'assigned',
          reason,
          changedAt: new Date(),
          changedBy: ctx.user?._id || null,
          changerName,
        });
      }
    };

    if (payload.leadSurgeon) {
      const u = await User.findById(payload.leadSurgeon).lean();
      const name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      recordRoleChange('leadSurgeon', surgery.leadSurgeon, surgery.leadSurgeonName, payload.leadSurgeon, name);
      surgery.leadSurgeon = payload.leadSurgeon;
      surgery.leadSurgeonName = name;
    }

    if (payload.assistantSurgeon !== undefined) {
      let name = '';
      if (payload.assistantSurgeon) {
        const u = await User.findById(payload.assistantSurgeon).lean();
        name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      }
      recordRoleChange('assistantSurgeon', surgery.assistantSurgeon, surgery.assistantSurgeonName, payload.assistantSurgeon, name);
      surgery.assistantSurgeon = payload.assistantSurgeon || null;
      surgery.assistantSurgeonName = name;
    }

    if (payload.anesthetist !== undefined) {
      let name = '';
      if (payload.anesthetist) {
        const u = await User.findById(payload.anesthetist).lean();
        name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      }
      recordRoleChange('anesthetist', surgery.anesthetist, surgery.anesthetistName, payload.anesthetist, name);
      surgery.anesthetist = payload.anesthetist || null;
      surgery.anesthetistName = name;
    }

    if (payload.scrubNurse !== undefined) {
      let name = '';
      if (payload.scrubNurse) {
        const u = await User.findById(payload.scrubNurse).lean();
        name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      }
      recordRoleChange('scrubNurse', surgery.scrubNurse, surgery.scrubNurseName, payload.scrubNurse, name);
      surgery.scrubNurse = payload.scrubNurse || null;
      surgery.scrubNurseName = name;
    }

    if (payload.circulatingNurse !== undefined) {
      let name = '';
      if (payload.circulatingNurse) {
        const u = await User.findById(payload.circulatingNurse).lean();
        name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      }
      recordRoleChange('circulatingNurse', surgery.circulatingNurse, surgery.circulatingNurseName, payload.circulatingNurse, name);
      surgery.circulatingNurse = payload.circulatingNurse || null;
      surgery.circulatingNurseName = name;
    }

    if (payload.otTechnician !== undefined) {
      let name = '';
      if (payload.otTechnician) {
        const u = await User.findById(payload.otTechnician).lean();
        name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      }
      recordRoleChange('otTechnician', surgery.otTechnician, surgery.otTechnicianName, payload.otTechnician, name);
      surgery.otTechnician = payload.otTechnician || null;
      surgery.otTechnicianName = name;
    }

    if (payload.surgicalTeamId) {
      const teamDoc = await SurgicalTeam.findById(payload.surgicalTeamId);
      if (teamDoc) {
        surgery.surgicalTeam = teamDoc._id;
        surgery.surgicalTeamName = teamDoc.name;
        teamDoc.surgeriesCount = (teamDoc.surgeriesCount || 0) + 1;
        await teamDoc.save();
      }
    }

    if (surgery.preOpChecklist) {
      surgery.preOpChecklist.surgicalTeamAssembled = {
        isComplete: true,
        verifiedBy: changerName,
        verifiedAt: new Date(),
      };
    }

    await surgery.save();

    const assignedIds = [
      surgery.leadSurgeon,
      surgery.assistantSurgeon,
      surgery.anesthetist,
      surgery.scrubNurse,
      surgery.circulatingNurse,
      surgery.otTechnician,
    ].filter(Boolean);

    for (const staffId of assignedIds) {
      try {
        await Notification.create({
          recipient: staffId,
          title: 'Surgical Team Assignment',
          message: `You have been assigned to surgery ${surgery.bookingId} (${surgery.procedureName}) in ${surgery.theatreCode} on ${surgery.scheduledDateStr} at ${surgery.scheduledStartTime}.`,
          priority: 'medium',
          module: 'Operation Theatre',
          channel: 'in_app',
        });
      } catch (notifErr) {
        logger.warn('Failed to send surgical team assignment notification:', notifErr.message);
      }
    }

    try {
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'ot_admin',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'ASSIGN_SURGICAL_TEAM',
        module: 'operation_theatre',
        resourceId: String(surgery._id),
        details: {
          bookingId: surgery.bookingId,
          leadSurgeon: surgery.leadSurgeonName,
          anesthetist: surgery.anesthetistName,
          scrubNurse: surgery.scrubNurseName,
          theatreCode: surgery.theatreCode,
        },
      });
    } catch (auditErr) {
      logger.warn('Failed to record audit log for team assignment:', auditErr.message);
    }

    return surgery;
  }

  /**
   * 9. Replace Team Member on a Surgery with Mandatory Reason
   */
  async replaceTeamMember(ctx, surgeryId, payload = {}) {
    const { role, newStaffId, reason } = payload;
    if (!role || !newStaffId) {
      throw new ApiError(400, 'Role and replacement staff ID are required');
    }
    if (!reason || !reason.trim()) {
      throw new ApiError(400, 'A valid reason for replacing team member is mandatory');
    }

    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) {
      throw new ApiError(404, `Surgery with ID ${surgeryId} not found`);
    }

    const availCheck = await this.checkStaffAvailability(ctx, newStaffId, {
      date: surgery.scheduledDateStr,
      startTime: surgery.scheduledStartTime,
      endTime: surgery.scheduledEndTime,
      excludeSurgeryId: surgery._id,
    });

    if (!availCheck.isAvailable) {
      throw new ApiError(409, `Replacement staff member is not available: ${availCheck.conflicts.join(', ')}`);
    }

    const newStaff = await User.findById(newStaffId).lean();
    if (!newStaff || newStaff.status !== 'active') {
      throw new ApiError(400, 'Replacement staff must be an active employee');
    }

    const eligible = this._resolveStaffOTRoles(newStaff);
    const roleReqMap = {
      leadSurgeon: ['primary_surgeon', 'assistant_surgeon'],
      assistantSurgeon: ['primary_surgeon', 'assistant_surgeon'],
      anesthetist: ['anesthetist'],
      scrubNurse: ['scrub_nurse', 'ot_nurse', 'circulating_nurse'],
      circulatingNurse: ['circulating_nurse', 'ot_nurse', 'scrub_nurse'],
      otTechnician: ['ot_technician', 'anesthesia_technician', 'support_staff'],
    };

    if (roleReqMap[role] && !roleReqMap[role].some((r) => eligible.includes(r))) {
      throw new ApiError(400, `Staff ${newStaff.firstName} ${newStaff.lastName} is not eligible for role ${role}`);
    }

    const newName = `${newStaff.firstName || ''} ${newStaff.lastName || ''}`.trim();
    const prevId = surgery[role];
    const prevName = surgery[`${role}Name`] || '';
    const changerName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Coordinator';

    surgery[role] = newStaffId;
    surgery[`${role}Name`] = newName;

    surgery.teamAssignmentHistory.push({
      staff: newStaffId,
      staffName: newName,
      role,
      previousMember: prevId || null,
      previousMemberName: prevName,
      action: 'replaced',
      reason: reason.trim(),
      changedAt: new Date(),
      changedBy: ctx.user?._id || null,
      changerName,
    });

    await surgery.save();

    try {
      if (prevId) {
        await Notification.create({
          recipient: prevId,
          title: 'Surgical Team Assignment Replaced',
          message: `You have been replaced as ${role} on surgery ${surgery.bookingId} (${surgery.procedureName}) on ${surgery.scheduledDateStr}. Reason: ${reason}`,
          priority: 'medium',
          module: 'Operation Theatre',
          channel: 'in_app',
        });
      }
      await Notification.create({
        recipient: newStaffId,
        title: 'New Surgical Team Assignment',
        message: `You have been assigned as ${role} for surgery ${surgery.bookingId} (${surgery.procedureName}) on ${surgery.scheduledDateStr} at ${surgery.scheduledStartTime}.`,
        priority: 'high',
        module: 'Operation Theatre',
        channel: 'in_app',
      });
    } catch (e) {
      logger.warn('Replace notification failed:', e.message);
    }

    try {
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'system',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'REPLACE_TEAM_MEMBER',
        module: 'operation_theatre',
        resourceId: String(surgery._id),
        details: { bookingId: surgery.bookingId, role, prevName, newName, reason },
      });
    } catch (e) {
      logger.warn('Audit log error:', e.message);
    }

    return surgery;
  }

  /**
   * 10. Remove Optional Team Member from a Surgery
   */
  async removeTeamMember(ctx, surgeryId, payload = {}) {
    const { role, reason } = payload;
    if (!role) throw new ApiError(400, 'Role to remove is required');
    if (role === 'leadSurgeon') {
      throw new ApiError(400, 'Lead Surgeon cannot be removed; use replace instead.');
    }
    if (!reason || !reason.trim()) {
      throw new ApiError(400, 'A valid reason for removing team member is mandatory');
    }

    const surgery = await Surgery.findById(surgeryId);
    if (!surgery) throw new ApiError(404, `Surgery with ID ${surgeryId} not found`);

    const prevId = surgery[role];
    const prevName = surgery[`${role}Name`] || '';
    const changerName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Coordinator';

    surgery[role] = null;
    surgery[`${role}Name`] = '';

    surgery.teamAssignmentHistory.push({
      staff: null,
      staffName: '',
      role,
      previousMember: prevId || null,
      previousMemberName: prevName,
      action: 'removed',
      reason: reason.trim(),
      changedAt: new Date(),
      changedBy: ctx.user?._id || null,
      changerName,
    });

    await surgery.save();

    try {
      if (prevId) {
        await Notification.create({
          recipient: prevId,
          title: 'Surgical Team Assignment Removed',
          message: `You have been removed as ${role} from surgery ${surgery.bookingId} (${surgery.procedureName}). Reason: ${reason}`,
          priority: 'medium',
          module: 'Operation Theatre',
          channel: 'in_app',
        });
      }
      await AuditLog.create({
        user: ctx.user?._id,
        userEmail: ctx.user?.email || 'system',
        userRole: ctx.userRole || 'OT_STAFF',
        action: 'REMOVE_TEAM_MEMBER',
        module: 'operation_theatre',
        resourceId: String(surgery._id),
        details: { bookingId: surgery.bookingId, role, prevName, reason },
      });
    } catch (e) {
      logger.warn('Audit log error:', e.message);
    }

    return surgery;
  }

  /**
   * 11. Surgical Schedule Timeline View
   */
  async getSurgicalSchedule(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const dateStr = query.date || this._getTodayStr();
    const roleFilter = query.role ? String(query.role).trim() : '';
    const staffId = query.staffId ? String(query.staffId) : '';

    const surgeryFilter = {
      ...scopeFilter,
      scheduledDateStr: dateStr,
      status: { $nin: ['cancelled', 'postponed'] },
    };

    if (staffId) {
      surgeryFilter.$or = [
        { leadSurgeon: staffId },
        { assistantSurgeon: staffId },
        { anesthetist: staffId },
        { scrubNurse: staffId },
        { circulatingNurse: staffId },
        { otTechnician: staffId },
        { 'additionalStaff.staff': staffId },
      ];
    }

    const surgeries = await Surgery.find(surgeryFilter)
      .populate('leadSurgeon', 'firstName lastName employeeId department')
      .populate('assistantSurgeon', 'firstName lastName employeeId')
      .populate('anesthetist', 'firstName lastName employeeId')
      .populate('scrubNurse', 'firstName lastName employeeId')
      .populate('circulatingNurse', 'firstName lastName employeeId')
      .populate('otTechnician', 'firstName lastName employeeId')
      .populate('operationTheatre', 'name theatreId floor')
      .sort({ scheduledStartTime: 1 })
      .lean();

    return {
      date: dateStr,
      surgeries,
    };
  }

  /**
   * 12. Surgical Workload Monitoring
   */
  async getSurgicalWorkload(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const dateStr = query.date || this._getTodayStr();

    const activeStaff = await User.find({
      roleName: { $in: ['DOCTOR', 'NURSE', 'OT_STAFF'] },
      status: 'active',
      ...(scopeFilter.hospital ? { hospital: scopeFilter.hospital } : {}),
    })
      .select('firstName lastName employeeId roleName department specialization')
      .lean();

    const staffIds = activeStaff.map((u) => u._id);

    const surgeries = await Surgery.find({
      $or: [
        { leadSurgeon: { $in: staffIds } },
        { assistantSurgeon: { $in: staffIds } },
        { anesthetist: { $in: staffIds } },
        { scrubNurse: { $in: staffIds } },
        { circulatingNurse: { $in: staffIds } },
        { otTechnician: { $in: staffIds } },
      ],
      status: { $nin: ['cancelled', 'postponed'] },
    })
      .select('scheduledDateStr scheduledStartTime scheduledEndTime status expectedDurationMinutes actualDurationMinutes leadSurgeon assistantSurgeon anesthetist scrubNurse circulatingNurse otTechnician')
      .lean();

    const workloadList = activeStaff.map((u) => {
      const uId = String(u._id);
      const userCases = surgeries.filter((s) => {
        return (
          String(s.leadSurgeon) === uId ||
          String(s.assistantSurgeon) === uId ||
          String(s.anesthetist) === uId ||
          String(s.scrubNurse) === uId ||
          String(s.circulatingNurse) === uId ||
          String(s.otTechnician) === uId
        );
      });

      const todayCases = userCases.filter((s) => s.scheduledDateStr === dateStr);
      const activeCases = todayCases.filter((s) => ['procedure_started', 'in_progress', 'ready_for_ot'].includes(s.status));
      const upcomingCases = userCases.filter((s) => s.scheduledDateStr >= dateStr && ['scheduled', 'confirmed'].includes(s.status));
      const completedCases = userCases.filter((s) => s.status === 'completed');

      const estimatedMinutesToday = todayCases.reduce((acc, c) => acc + (c.actualDurationMinutes || c.expectedDurationMinutes || 90), 0);
      const isHighCommitment = todayCases.length >= 3 || estimatedMinutesToday > 360;

      return {
        staffId: u._id,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim(),
        employeeId: u.employeeId || 'EMP-' + String(u._id).slice(-4).toUpperCase(),
        roleName: u.roleName,
        department: u.department || 'Clinical',
        specialization: u.specialization || 'General',
        todayAssignedCount: todayCases.length,
        activeCount: activeCases.length,
        upcomingCount: upcomingCases.length,
        completedCount: completedCases.length,
        estimatedMinutesToday,
        isHighCommitment,
      };
    });

    return {
      date: dateStr,
      totalActiveStaff: activeStaff.length,
      highCommitmentCount: workloadList.filter((w) => w.isHighCommitment).length,
      workloadList: workloadList.sort((a, b) => b.todayAssignedCount - a.todayAssignedCount),
    };
  }

  /**
   * 13. Export Surgical Staff Directory to CSV
   */
  async exportSurgicalStaffCsv(ctx, query = {}) {
    const directory = await this.getSurgicalStaffDirectory(ctx, { ...query, limit: 1000, page: 1 });
    const staff = directory.staff || [];

    const headers = [
      'Staff ID',
      'Name',
      'Role',
      'Department',
      'Specialty',
      'Qualification',
      'Branch',
      'Current Shift',
      'Availability Status',
      'Availability Details',
      'Today Cases',
      'Upcoming Cases',
      'Completed Cases',
      'Employment Status',
    ];

    const rows = staff.map((s) => [
      `"${s.employeeId || ''}"`,
      `"${(s.name || '').replace(/"/g, '""')}"`,
      `"${s.roleName || ''}"`,
      `"${s.department || ''}"`,
      `"${s.specialization || ''}"`,
      `"${s.qualification || ''}"`,
      `"${s.hospitalBranch || ''}"`,
      `"${s.currentShift?.shiftName || 'General'} (${s.currentShift?.startTime || ''} - ${s.currentShift?.endTime || ''})"`,
      `"${s.availability || ''}"`,
      `"${(s.availabilityReason || '').replace(/"/g, '""')}"`,
      s.workloadSummary?.todayCount || 0,
      s.workloadSummary?.upcomingCount || 0,
      s.workloadSummary?.completedCount || 0,
      `"${s.status || ''}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Action 6: Idempotent Seeding of Baseline Theatres, Equipment, and Consumables
   */
  async seedInitialOTData(ctx) {
    try {
      const hospitalId = ctx.hospitalId;
      if (!hospitalId) return;

      const existingTheatresCount = await OperationTheatre.countDocuments({ hospital: hospitalId });
      if (existingTheatresCount === 0) {
      const defaultTheatres = [
        {
          theatreId: 'OT-01',
          name: 'OT 1 - Major General Surgery & Trauma',
          theatreType: 'Major',
          floor: '2nd Floor, Surgical Block',
          roomNumber: 'Suite 201',
          department: 'General Surgery',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'occupied',
          capabilities: ['Laparoscopy', 'Major Open Surgery', 'HEPA Filtration', 'Trauma'],
          turnaroundTimeMinutes: 30,
        },
        {
          theatreId: 'OT-02',
          name: 'OT 2 - Cardiac & Vascular Hybrid Suite',
          theatreType: 'Cardiac',
          floor: '2nd Floor, Surgical Block',
          roomNumber: 'Suite 202',
          department: 'Cardiology',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'available',
          capabilities: ['Heart-Lung Machine', 'C-Arm Fluoroscopy', 'Hybrid Imaging', 'Cardiac Bypass'],
          turnaroundTimeMinutes: 45,
        },
        {
          theatreId: 'OT-03',
          name: 'OT 3 - Orthopedic & Joint Replacement',
          theatreType: 'Orthopedic',
          floor: '2nd Floor, Surgical Block',
          roomNumber: 'Suite 203',
          department: 'Orthopedics',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'available',
          capabilities: ['Laminar Airflow', 'Orthopedic Traction Table', 'C-Arm Fluoroscopy', 'Arthroscopy'],
          turnaroundTimeMinutes: 30,
        },
        {
          theatreId: 'OT-04',
          name: 'OT 4 - Emergency & Acute Trauma Suite',
          theatreType: 'Emergency',
          floor: '1st Floor, Emergency Block',
          roomNumber: 'Suite 105',
          department: 'Emergency Medicine',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'reserved',
          capabilities: ['Rapid Infusion System', 'Full Trauma Panel', 'Electrosurgical', '24x7 Ready'],
          turnaroundTimeMinutes: 20,
        },
        {
          theatreId: 'OT-05',
          name: 'OT 5 - Day Care & Laparoscopic Suite',
          theatreType: 'Day Care',
          floor: '3rd Floor, Ambulatory Care',
          roomNumber: 'Suite 301',
          department: 'General Surgery',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'maintenance',
          capabilities: ['HD Laparoscopy Tower', 'Day Care Recovery', 'Minor Resections'],
          turnaroundTimeMinutes: 25,
          maintenanceNotes: 'Annual calibration of laparoscopic video tower and insufflator in progress.',
        },
      ];

        for (const th of defaultTheatres) {
          try {
            await OperationTheatre.updateOne(
              { hospital: hospitalId, theatreId: th.theatreId },
              { $setOnInsert: th },
              { upsert: true }
            );
          } catch (thErr) {
            if (thErr.code !== 11000) logger.warn('Theatres seed warning:', thErr.message);
          }
        }
        logger.info('✅ Initialized 5 Operation Theatres');
      }

    // Seed sample Equipment if missing
    const existingEqCount = await OTEquipment.countDocuments({ hospital: hospitalId });
    if (existingEqCount === 0) {
      const ot1 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-01' });
      const ot2 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-02' });
      const ot3 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-03' });

      const defaultEquipment = [
        {
          equipmentId: 'EQ-OT-101',
          name: 'Mindray A7 Anesthesia Workstation',
          category: 'Anesthesia',
          operationTheatre: ot1?._id,
          theatreName: ot1?.name || 'OT 1',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'in_use',
          lastServiceDate: new Date('2026-10-15'),
          nextMaintenanceDate: new Date('2027-04-15'),
        },
        {
          equipmentId: 'EQ-OT-102',
          name: 'Karl Storz 4K Laparoscopy Video Tower',
          category: 'Endoscopy',
          operationTheatre: ot1?._id,
          theatreName: ot1?.name || 'OT 1',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'in_use',
          lastServiceDate: new Date('2026-09-10'),
          nextMaintenanceDate: new Date('2027-03-10'),
        },
        {
          equipmentId: 'EQ-OT-201',
          name: 'Siemens Cios Alpha Mobile C-Arm Fluoroscopy',
          category: 'Imaging',
          operationTheatre: ot2?._id,
          theatreName: ot2?.name || 'OT 2',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'available',
          lastServiceDate: new Date('2026-11-01'),
          nextMaintenanceDate: new Date('2027-05-01'),
        },
        {
          equipmentId: 'EQ-OT-301',
          name: 'Valleylab FT10 Electrosurgical Energy Generator',
          category: 'Electrosurgical',
          operationTheatre: ot3?._id,
          theatreName: ot3?.name || 'OT 3',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'available',
          lastServiceDate: new Date('2026-08-20'),
          nextMaintenanceDate: new Date('2027-02-20'),
        },
        {
          equipmentId: 'EQ-OT-501',
          name: 'Olympus Visera Elite II Video System',
          category: 'Endoscopy',
          operationTheatre: null,
          theatreName: 'OT 5',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          status: 'maintenance',
          lastServiceDate: new Date('2026-05-12'),
          nextMaintenanceDate: new Date('2026-11-28'),
          notes: 'Routine optics recalibration',
        },
      ];

        for (const eq of defaultEquipment) {
          try {
            await OTEquipment.updateOne(
              { hospital: hospitalId, equipmentId: eq.equipmentId },
              { $setOnInsert: eq },
              { upsert: true }
            );
          } catch (eqErr) {
            if (eqErr.code !== 11000) logger.warn('Equipment seed warning:', eqErr.message);
          }
        }
        logger.info('✅ Initialized baseline OT Equipment');
      }

    // Seed sample Consumables if missing
    const existingConsCount = await OTConsumable.countDocuments({ hospital: hospitalId });
    if (existingConsCount === 0) {
      const defaultConsumables = [
        {
          itemCode: 'CON-SUT-01',
          itemName: 'Vicryl 2-0 Absorbable Polyglactin Suture',
          category: 'Sutures',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          availableQuantity: 45,
          minimumThreshold: 15,
          unit: 'box',
          expiryDate: new Date('2027-12-31'),
          isLowStock: false,
        },
        {
          itemCode: 'CON-GLV-75',
          itemName: 'Biogel Sterile Surgical Gloves Size 7.5',
          category: 'Gloves',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          availableQuantity: 12,
          minimumThreshold: 20,
          unit: 'pairs',
          expiryDate: new Date('2027-06-30'),
          isLowStock: true, // Triggers low-stock alert
        },
        {
          itemCode: 'CON-TRC-10',
          itemName: 'Endopath 10mm Bladeless Laparoscopic Trocar',
          category: 'Disposables',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          availableQuantity: 28,
          minimumThreshold: 10,
          unit: 'pack',
          expiryDate: new Date('2028-01-15'),
          isLowStock: false,
        },
        {
          itemCode: 'CON-ETT-75',
          itemName: 'Cuffed Endotracheal Tube 7.5mm',
          category: 'Anesthesia',
          hospital: hospitalId,
          hospitalBranch: 'MAIN-01',
          availableQuantity: 30,
          minimumThreshold: 15,
          unit: 'pieces',
          expiryDate: new Date('2027-09-30'),
          isLowStock: false,
        },
      ];

        for (const con of defaultConsumables) {
          try {
            await OTConsumable.updateOne(
              { hospital: hospitalId, itemCode: con.itemCode },
              { $setOnInsert: con },
              { upsert: true }
            );
          } catch (conErr) {
            if (conErr.code !== 11000) logger.warn('Consumable seed warning:', conErr.message);
          }
        }
        logger.info('✅ Initialized baseline OT Consumables');
      }

    // Seed baseline Surgeries for today if none exist (Development only - disabled in production)
    const isProduction = process.env.NODE_ENV === 'production' || process.env.DISABLE_DEMO_SEED === 'true';
    const todayStr = this._getTodayStr();
    const existingSurgeriesToday = await Surgery.countDocuments({ hospital: hospitalId, scheduledDateStr: todayStr });
    if (!isProduction && existingSurgeriesToday === 0) {
      const ot1 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-01' }) || await OperationTheatre.findOne({ theatreId: 'OT-01' });
      const ot2 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-02' }) || await OperationTheatre.findOne({ theatreId: 'OT-02' });
      const ot3 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-03' }) || await OperationTheatre.findOne({ theatreId: 'OT-03' });
      const ot4 = await OperationTheatre.findOne({ hospital: hospitalId, theatreId: 'OT-04' }) || await OperationTheatre.findOne({ theatreId: 'OT-04' });
      const patient = await User.findOne({ roleName: 'PATIENT' });
      const doctor = await User.findOne({ roleName: 'DOCTOR' });
      const anesthetist = (await User.findOne({ roleName: 'DOCTOR', _id: { $ne: doctor?._id } })) || doctor;

      if (ot1 && patient && doctor) {
        // Calculate safe next booking ID sequence to avoid ANY collision
        const allSurgeries = await Surgery.find({ hospital: hospitalId }, 'bookingId').lean();
        let maxSeq = 100;
        for (const s of allSurgeries) {
          const match = (s.bookingId || '').match(/SURG-\d{4}-(\d+)/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxSeq) maxSeq = num;
          }
        }
        const currentYear = new Date().getFullYear();
        const nextId = () => {
          maxSeq++;
          return `SURG-${currentYear}-${String(maxSeq).padStart(3, '0')}`;
        };

        const inProgBookingId = nextId();
        const preOpBookingId = nextId();
        const schedBookingId = nextId();
        const completedBookingId = nextId();

        const inProgStartTime = new Date(Date.now() - 35 * 60 * 1000);

        const seedSurgeries = [
          {
            bookingId: inProgBookingId,
            patient: patient._id,
            patientId: patient.patientId || 'P-1001',
            patientName: `${patient.firstName} ${patient.lastName}`.trim(),
            patientAge: 48,
            patientGender: patient.gender || 'Male',
            hospital: hospitalId,
            hospitalBranch: 'MAIN-01',
            department: 'General Surgery',
            procedureName: 'Laparoscopic Cholecystectomy',
            procedureCategory: 'Elective',
            priority: 'routine',
            operationTheatre: ot1._id,
            theatreName: ot1.name,
            theatreCode: ot1.theatreId,
            scheduledDate: new Date(),
            scheduledDateStr: todayStr,
            scheduledStartTime: '09:00 AM',
            scheduledEndTime: '11:00 AM',
            expectedDurationMinutes: 120,
            actualStartTime: inProgStartTime,
            leadSurgeon: doctor._id,
            leadSurgeonName: `${doctor.firstName} ${doctor.lastName}`.trim(),
            anesthetist: anesthetist._id,
            anesthetistName: `${anesthetist.firstName} ${anesthetist.lastName}`.trim(),
            scrubNurseName: 'Nurse Sarah Jenkins',
            circulatingNurseName: 'Nurse David Miller',
            otTechnicianName: 'Tech Alex Kumar',
            anesthesiaType: 'General',
            status: 'in_progress',
            preOpChecklist: {
              patientIdentityConfirmed: { isComplete: true, verifiedBy: 'Nurse Sarah', verifiedAt: new Date() },
              procedureAndSiteConfirmed: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              surgicalConsentSigned: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              anesthesiaConsentSigned: { isComplete: true, verifiedBy: 'Dr. Anesthetist', verifiedAt: new Date() },
              allergiesReviewed: { isComplete: true, verifiedBy: 'Nurse Sarah', verifiedAt: new Date() },
              clinicalDocumentationReady: { isComplete: true, verifiedBy: 'Nurse Sarah', verifiedAt: new Date() },
              preOpAssessmentComplete: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              investigationsAvailable: { isComplete: true, verifiedBy: 'Tech Alex', verifiedAt: new Date() },
              anesthesiaAssessmentClear: { isComplete: true, verifiedBy: 'Dr. Anesthetist', verifiedAt: new Date() },
              bloodCrossmatchDone: { isComplete: true, verifiedBy: 'Blood Bank', verifiedAt: new Date() },
              theatrePrepared: { isComplete: true, verifiedBy: 'Tech Alex', verifiedAt: new Date() },
              equipmentVerified: { isComplete: true, verifiedBy: 'Tech Alex', verifiedAt: new Date() },
              consumablesReserved: { isComplete: true, verifiedBy: 'Tech Alex', verifiedAt: new Date() },
              surgicalTeamAssembled: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              overallReadiness: 'ready',
              checkedBy: 'Nurse Sarah Jenkins',
              lastCheckedAt: new Date(),
            },
          },
          {
            bookingId: preOpBookingId,
            patient: patient._id,
            patientId: patient.patientId || 'P-1002',
            patientName: `${patient.firstName} ${patient.lastName}`.trim(),
            patientAge: 56,
            patientGender: patient.gender || 'Female',
            hospital: hospitalId,
            hospitalBranch: 'MAIN-01',
            department: 'Cardiology',
            procedureName: 'Coronary Artery Bypass Graft (CABG)',
            procedureCategory: 'Elective',
            priority: 'urgent',
            operationTheatre: ot2?._id || ot1._id,
            theatreName: ot2?.name || ot1.name,
            theatreCode: ot2?.theatreId || 'OT-02',
            scheduledDate: new Date(),
            scheduledDateStr: todayStr,
            scheduledStartTime: '02:00 PM',
            scheduledEndTime: '05:00 PM',
            expectedDurationMinutes: 180,
            leadSurgeon: doctor._id,
            leadSurgeonName: `${doctor.firstName} ${doctor.lastName}`.trim(),
            anesthetist: anesthetist._id,
            anesthetistName: `${anesthetist.firstName} ${anesthetist.lastName}`.trim(),
            scrubNurseName: 'Nurse Maria Gomez',
            circulatingNurseName: 'Nurse David Miller',
            otTechnicianName: 'Tech Jordan Bell',
            anesthesiaType: 'General',
            status: 'pre_op_ready',
            preOpChecklist: {
              patientIdentityConfirmed: { isComplete: true, verifiedBy: 'Nurse Maria', verifiedAt: new Date() },
              procedureAndSiteConfirmed: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              surgicalConsentSigned: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              anesthesiaConsentSigned: { isComplete: true, verifiedBy: 'Dr. Anesthetist', verifiedAt: new Date() },
              allergiesReviewed: { isComplete: true, verifiedBy: 'Nurse Maria', verifiedAt: new Date() },
              clinicalDocumentationReady: { isComplete: true, verifiedBy: 'Nurse Maria', verifiedAt: new Date() },
              preOpAssessmentComplete: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              investigationsAvailable: { isComplete: true, verifiedBy: 'Tech Jordan', verifiedAt: new Date() },
              anesthesiaAssessmentClear: { isComplete: true, verifiedBy: 'Dr. Anesthetist', verifiedAt: new Date() },
              bloodCrossmatchDone: { isComplete: true, verifiedBy: 'Blood Bank', verifiedAt: new Date() },
              theatrePrepared: { isComplete: true, verifiedBy: 'Tech Jordan', verifiedAt: new Date() },
              equipmentVerified: { isComplete: true, verifiedBy: 'Tech Jordan', verifiedAt: new Date() },
              consumablesReserved: { isComplete: true, verifiedBy: 'Tech Jordan', verifiedAt: new Date() },
              surgicalTeamAssembled: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              overallReadiness: 'ready',
              checkedBy: 'Nurse Maria Gomez',
              lastCheckedAt: new Date(),
            },
          },
          {
            bookingId: schedBookingId,
            patient: patient._id,
            patientId: patient.patientId || 'P-1003',
            patientName: `${patient.firstName} ${patient.lastName}`.trim(),
            patientAge: 62,
            patientGender: 'Female',
            hospital: hospitalId,
            hospitalBranch: 'MAIN-01',
            department: 'Orthopedics',
            procedureName: 'Total Knee Replacement (Left)',
            procedureCategory: 'Elective',
            priority: 'routine',
            operationTheatre: ot3?._id || ot1._id,
            theatreName: ot3?.name || ot1.name,
            theatreCode: ot3?.theatreId || 'OT-03',
            scheduledDate: new Date(),
            scheduledDateStr: todayStr,
            scheduledStartTime: '04:30 PM',
            scheduledEndTime: '06:30 PM',
            expectedDurationMinutes: 120,
            leadSurgeon: doctor._id,
            leadSurgeonName: `${doctor.firstName} ${doctor.lastName}`.trim(),
            anesthetist: anesthetist._id,
            anesthetistName: `${anesthetist.firstName} ${anesthetist.lastName}`.trim(),
            scrubNurseName: 'Nurse Maria Gomez',
            circulatingNurseName: 'Nurse David Miller',
            otTechnicianName: 'Tech Jordan Bell',
            anesthesiaType: 'Spinal',
            status: 'scheduled',
            preOpChecklist: {
              patientIdentityConfirmed: { isComplete: true, verifiedBy: 'Nurse Maria', verifiedAt: new Date() },
              procedureAndSiteConfirmed: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              surgicalConsentSigned: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              anesthesiaConsentSigned: { isComplete: false },
              preOpAssessmentComplete: { isComplete: true, verifiedBy: 'Dr. Surgeon', verifiedAt: new Date() },
              theatrePrepared: { isComplete: false },
              overallReadiness: 'incomplete',
            },
          },
          {
            bookingId: completedBookingId,
            patient: patient._id,
            patientId: patient.patientId || 'P-1004',
            patientName: `${patient.firstName} ${patient.lastName}`.trim(),
            patientAge: 35,
            patientGender: 'Male',
            hospital: hospitalId,
            hospitalBranch: 'MAIN-01',
            department: 'General Surgery',
            procedureName: 'Emergency Appendectomy',
            procedureCategory: 'Emergency',
            priority: 'emergency',
            operationTheatre: ot4?._id || ot1._id,
            theatreName: ot4?.name || ot1.name,
            theatreCode: ot4?.theatreId || 'OT-04',
            scheduledDate: new Date(),
            scheduledDateStr: todayStr,
            scheduledStartTime: '07:00 AM',
            scheduledEndTime: '08:30 AM',
            expectedDurationMinutes: 90,
            actualStartTime: new Date(Date.now() - 4 * 60 * 60 * 1000),
            actualEndTime: new Date(Date.now() - 2.5 * 60 * 60 * 1000),
            leadSurgeon: doctor._id,
            leadSurgeonName: `${doctor.firstName} ${doctor.lastName}`.trim(),
            anesthetist: anesthetist._id,
            anesthetistName: `${anesthetist.firstName} ${anesthetist.lastName}`.trim(),
            status: 'completed',
            preOpChecklist: {
              patientIdentityConfirmed: { isComplete: true },
              procedureAndSiteConfirmed: { isComplete: true },
              overallReadiness: 'ready',
            },
            postOpNotes: {
              findings: '',
              procedureDetails: '',
              isComplete: false,
            },
          },
        ];

        for (const s of seedSurgeries) {
          try {
            const created = await Surgery.create(s);
            if (s.status === 'in_progress' && ot1) {
              await OperationTheatre.updateOne(
                { _id: ot1._id },
                {
                  $set: {
                    status: 'occupied',
                    occupancyStatus: 'occupied',
                    currentOccupancy: {
                      surgeryId: created._id,
                      surgeryBookingId: created.bookingId,
                      procedureName: created.procedureName,
                      patientName: created.patientName,
                      leadSurgeonName: created.leadSurgeonName,
                      actualStartTime: created.actualStartTime,
                    },
                  },
                }
              );
            }
          } catch (surgErr) {
            if (surgErr.code !== 11000) logger.warn('Surgery seed warning:', surgErr.message);
          }
        }
        logger.info('✅ Initialized baseline Surgeries for today');
      }
    }

      // Seed baseline surgical teams if missing
      try {
        const existingTeamsCount = await SurgicalTeam.countDocuments({ hospital: hospitalId });
        const doctor = await User.findOne({ roleName: 'DOCTOR' });
        if (existingTeamsCount === 0 && doctor) {
          const anesthetist = (await User.findOne({ roleName: 'DOCTOR', _id: { $ne: doctor._id } })) || doctor;
          const nurse1 = await User.findOne({ roleName: 'NURSE' });
          const nurse2 = (await User.findOne({ roleName: 'NURSE', _id: { $ne: nurse1?._id } })) || nurse1;
          const otStaff = await User.findOne({ roleName: 'OT_STAFF' });

          const defaultTeam = {
            teamCode: 'TEAM-GEN-01',
            name: 'General Surgery Alpha',
            hospital: hospitalId,
            hospitalBranch: 'MAIN-01',
            department: 'General Surgery',
            specialty: 'Minimally Invasive & Laparoscopic Surgery',
            description: 'Primary general surgery response team covering elective and emergent abdominal cases.',
            teamLeader: doctor._id,
            teamLeaderName: `${doctor.firstName} ${doctor.lastName}`.trim(),
            members: [
              {
                staff: doctor._id,
                staffName: `${doctor.firstName} ${doctor.lastName}`.trim(),
                employeeId: doctor.employeeId || 'DOC-01',
                role: 'primary_surgeon',
                roleDisplayName: 'Lead Primary Surgeon',
                department: doctor.department || 'General Surgery',
                isPrimary: true,
              },
              ...(anesthetist
                ? [
                    {
                      staff: anesthetist._id,
                      staffName: `${anesthetist.firstName} ${anesthetist.lastName}`.trim(),
                      employeeId: anesthetist.employeeId || 'ANES-01',
                      role: 'anesthetist',
                      roleDisplayName: 'Consultant Anesthetist',
                      department: anesthetist.department || 'Anesthesiology',
                    },
                  ]
                : []),
              ...(nurse1
                ? [
                    {
                      staff: nurse1._id,
                      staffName: `${nurse1.firstName} ${nurse1.lastName}`.trim(),
                      employeeId: nurse1.employeeId || 'NUR-01',
                      role: 'scrub_nurse',
                      roleDisplayName: 'Lead Scrub Nurse',
                      department: nurse1.department || 'Operation Theatre',
                    },
                  ]
                : []),
              ...(nurse2
                ? [
                    {
                      staff: nurse2._id,
                      staffName: `${nurse2.firstName} ${nurse2.lastName}`.trim(),
                      employeeId: nurse2.employeeId || 'NUR-02',
                      role: 'circulating_nurse',
                      roleDisplayName: 'Circulating Nurse',
                      department: nurse2.department || 'Operation Theatre',
                    },
                  ]
                : []),
              ...(otStaff
                ? [
                    {
                      staff: otStaff._id,
                      staffName: `${otStaff.firstName} ${otStaff.lastName}`.trim(),
                      employeeId: otStaff.employeeId || 'TECH-01',
                      role: 'ot_technician',
                      roleDisplayName: 'Senior OT Technician',
                      department: otStaff.department || 'Operation Theatre',
                    },
                  ]
                : []),
            ],
            status: 'active',
            isTemplate: true,
          };

          try {
            await SurgicalTeam.updateOne(
              { hospital: hospitalId, teamCode: 'TEAM-GEN-01' },
              { $setOnInsert: defaultTeam },
              { upsert: true }
            );
          } catch (teamErr) {
            if (teamErr.code !== 11000) logger.warn('Surgical team seed warning:', teamErr.message);
          }
          logger.info('✅ Initialized baseline Surgical Team');
        }
      } catch (teamSeedErr) {
        logger.warn('Non-fatal team seed notice:', teamSeedErr.message);
      }
    } catch (seedErr) {
      logger.warn('seedInitialOTData safe catch:', seedErr.message);
    }
  }

  // =========================================================================
  // OPERATION THEATRE – POST-OP RECOVERY (PACU) SERVICES
  // =========================================================================

  /**
   * Helper: Log audit trail for PACU operational & clinical events
   */
  async _logAudit(ctx, action, targetId, details = {}) {
    try {
      await AuditLog.create({
        user: ctx.user?._id || ctx.userId || null,
        userEmail: ctx.user?.email || 'ot_staff@hospital.com',
        action,
        module: 'Operation Theatre',
        targetId: targetId ? targetId.toString() : null,
        details,
        ipAddress: ctx.ip || '127.0.0.1',
        hospital: ctx.hospitalId,
      });
    } catch (err) {
      logger.warn(`AuditLog creation failed for ${action}: ${err.message}`);
    }
  }

  /**
   * Helper: Generate next unique Recovery ID (e.g. REC-2026-001)
   */
  async _getNextRecoveryId(hospitalId) {
    const year = new Date().getFullYear();
    const prefix = `REC-${year}-`;
    const latest = await PostOpRecovery.findOne({
      hospital: hospitalId,
      recoveryId: { $regex: new RegExp(`^${prefix}`) },
    })
      .sort({ recoveryId: -1 })
      .lean();

    let seq = 1;
    if (latest && latest.recoveryId) {
      const match = latest.recoveryId.match(new RegExp(`^${prefix}(\\d+)`));
      if (match) {
        seq = parseInt(match[1], 10) + 1;
      }
    }
    let candidate = `${prefix}${String(seq).padStart(3, '0')}`;
    while (await PostOpRecovery.exists({ hospital: hospitalId, recoveryId: candidate })) {
      seq++;
      candidate = `${prefix}${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  }

  /**
   * 1. 8 Summary KPI Metrics for Post-Op Recovery (Zero double counting)
   */
  async getRecoveryStats(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const baseFilter = {
      hospital: ctx.hospitalId,
      ...(ctx.userBranch ? { hospitalBranch: ctx.userBranch } : {}),
      ...(query.branch && query.branch !== 'all' ? { hospitalBranch: query.branch } : {}),
    };

    const activeStatuses = [
      'admitted',
      'under_observation',
      'pending_doctor_review',
      'pending_assessment',
      'clearance_pending',
      'ready_for_transfer',
    ];

    const [
      totalPatientsInRecovery,
      newlyAdmitted,
      underObservation,
      pendingDoctorReview,
      pendingAssessment,
      clearancePending,
      readyForTransfer,
      transferredCompletedToday,
    ] = await Promise.all([
      // 1. Total active patients currently in recovery
      PostOpRecovery.countDocuments({ ...baseFilter, status: { $in: activeStatuses } }),
      // 2. Newly admitted to recovery
      PostOpRecovery.countDocuments({ ...baseFilter, status: 'admitted' }),
      // 3. Currently under active observation
      PostOpRecovery.countDocuments({ ...baseFilter, status: 'under_observation' }),
      // 4. Pending doctor clinical review
      PostOpRecovery.countDocuments({ ...baseFilter, status: 'pending_doctor_review' }),
      // 5. Pending recovery assessment
      PostOpRecovery.countDocuments({ ...baseFilter, status: 'pending_assessment' }),
      // 6. Recovery clearance pending
      PostOpRecovery.countDocuments({ ...baseFilter, status: 'clearance_pending' }),
      // 7. Ready for authorized transfer
      PostOpRecovery.countDocuments({ ...baseFilter, status: 'ready_for_transfer' }),
      // 8. Transferred or completed today
      PostOpRecovery.countDocuments({
        ...baseFilter,
        status: { $in: ['transferred', 'completed'] },
        updatedAt: { $gte: todayStart },
      }),
    ]);

    const activeBays = await Bed.countDocuments({
      hospital: ctx.hospitalId,
      ward: { $regex: /pacu|recovery/i },
    });
    const occupancyRate = activeBays > 0 ? Math.round((totalPatientsInRecovery / activeBays) * 100) : 0;

    return {
      totalInRecovery: totalPatientsInRecovery,
      totalPatientsInRecovery,
      newlyAdmitted,
      underObservation,
      pendingDoctorReview,
      pendingAssessment,
      clearancePending,
      readyForTransfer,
      transferredToday: transferredCompletedToday,
      transferredCompletedToday,
      occupancyRate,
      activeBays,
    };
  }

  /**
   * 2. Searchable, Filterable Recovery Patients List with Pagination
   */
  async getRecoveryPatients(ctx, query = {}) {
    const scopeFilter = this._buildScopeFilter(ctx, query);
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '10', 10)));
    const skip = (page - 1) * limit;

    const filter = {
      hospital: ctx.hospitalId,
      ...(ctx.userBranch ? { hospitalBranch: ctx.userBranch } : {}),
      ...(query.branch && query.branch !== 'all' ? { hospitalBranch: query.branch } : {}),
    };

    // Filter by recovery status / tab filter
    if (query.status && query.status !== 'all') {
      if (query.status === 'active') {
        filter.status = { $in: ['admitted', 'under_observation', 'pending_doctor_review', 'pending_assessment', 'clearance_pending', 'ready_for_transfer'] };
      } else if (query.status === 'pending_doctor_review') {
        filter.$or = [
          { status: 'pending_doctor_review' },
          { 'doctorReview.status': { $in: ['pending_review', 'review_in_progress'] } },
        ];
      } else if (query.status === 'pending_assessment') {
        filter.$or = [
          { status: 'pending_assessment' },
          { 'recoveryAssessment.readinessForDischarge': false },
        ];
      } else if (query.status === 'ready_for_transfer') {
        filter.$or = [
          { status: 'ready_for_transfer' },
          { 'doctorReview.clearedForTransfer': true, 'transfer.isAuthorized': true },
        ];
      } else {
        filter.status = query.status;
      }
    }

    if (query.surgeon && query.surgeon !== 'all') {
      if (mongoose.Types.ObjectId.isValid(query.surgeon)) {
        filter.leadSurgeon = query.surgeon;
      } else {
        filter.leadSurgeonName = { $regex: query.surgeon, $options: 'i' };
      }
    }

    if (query.nurse && query.nurse !== 'all') {
      if (mongoose.Types.ObjectId.isValid(query.nurse)) {
        filter.assignedNurse = query.nurse;
      } else {
        filter.assignedNurseName = { $regex: query.nurse, $options: 'i' };
      }
    }

    if (query.destination && query.destination !== 'all') {
      filter['transfer.recommendedDestination'] = query.destination;
    }

    if (query.date) {
      const dStart = new Date(query.date);
      dStart.setHours(0, 0, 0, 0);
      const dEnd = new Date(query.date);
      dEnd.setHours(23, 59, 59, 999);
      filter.admissionTime = { $gte: dStart, $lte: dEnd };
    }

    if (query.search) {
      const s = query.search.trim();
      const sRegex = { $regex: s, $options: 'i' };
      filter.$or = [
        { patientName: sRegex },
        { patientId: sRegex },
        { recoveryId: sRegex },
        { surgeryBookingId: sRegex },
        { procedureName: sRegex },
        { recoveryBed: sRegex },
      ];
    }

    const [total, patients] = await Promise.all([
      PostOpRecovery.countDocuments(filter),
      PostOpRecovery.find(filter)
        .populate('patient', 'firstName lastName email phone gender age bloodGroup')
        .populate('leadSurgeon', 'firstName lastName employeeId department')
        .populate('assignedNurse', 'firstName lastName employeeId')
        .populate('recoveryBedId')
        .sort({ admissionTime: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      patients,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * 3. Surgeries Eligible for PACU Admission
   */
  async getEligibleSurgeriesForRecovery(ctx, query = {}) {
    const hospitalId = ctx.hospitalId;

    // Find surgeries that are in recovery, completed, or in progress and NOT yet in an active recovery episode
    const activeRecoverySurgeryIds = await PostOpRecovery.distinct('surgery', {
      hospital: hospitalId,
      status: { $nin: ['transferred', 'completed'] },
    });

    const eligibleSurgeries = await Surgery.find({
      hospital: hospitalId,
      _id: { $nin: activeRecoverySurgeryIds },
      status: { $in: ['completed', 'procedure_started', 'in_progress', 'patient_transferred', 'recovery', 'pacu_recovery', 'scheduled'] },
    })
      .populate('patient', 'firstName lastName gender age patientId mrn')
      .populate('leadSurgeon', 'firstName lastName department')
      .populate('anesthetist', 'firstName lastName')
      .populate('operationTheatre', 'name theatreId roomNumber')
      .sort({ scheduledDate: -1, actualStartTime: -1 })
      .limit(50)
      .lean();

    return eligibleSurgeries;
  }

  /**
   * 4. Recovery Room & Bed/Bay Management
   */
  async getRecoveryBays(ctx, query = {}) {
    const hospitalId = ctx.hospitalId;
    const branch = ctx.userBranch || 'MAIN-01';

    // Ensure baseline PACU bays exist in Bed collection
    const existingBays = await Bed.find({
      ward: 'PACU / Post-Op Recovery',
      hospitalBranch: branch,
    }).lean();

    if (existingBays.length === 0) {
      const defaultBays = [
        { bedNumber: 'Bay 01', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 02', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 03', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 04', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 05', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 06', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 07', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
        { bedNumber: 'Bay 08', room: 'PACU Suite 1', ward: 'PACU / Post-Op Recovery', type: 'Critical Care', hospitalBranch: branch, dailyRate: 2000, status: 'Available' },
      ];

      for (const b of defaultBays) {
        try {
          await Bed.updateOne(
            { ward: b.ward, room: b.room, bedNumber: b.bedNumber, hospitalBranch: branch },
            { $setOnInsert: b },
            { upsert: true }
          );
        } catch (bedErr) {
          if (bedErr.code !== 11000) logger.warn('PACU Bay seed notice:', bedErr.message);
        }
      }
    }

    const allBays = await Bed.find({
      ward: 'PACU / Post-Op Recovery',
      hospitalBranch: branch,
    }).lean();

    // Cross-reference with active PostOpRecovery records
    const activeEpisodes = await PostOpRecovery.find({
      hospital: hospitalId,
      hospitalBranch: branch,
      status: { $nin: ['transferred', 'completed'] },
    }).lean();

    const episodeMap = {};
    for (const ep of activeEpisodes) {
      episodeMap[ep.recoveryBed] = ep;
    }

    return allBays.map((bay) => {
      const activeEp = episodeMap[bay.bedNumber];
      return {
        _id: bay._id,
        bedNumber: bay.bedNumber,
        room: bay.room,
        ward: bay.ward,
        type: bay.type,
        status: activeEp ? 'Occupied' : bay.status,
        isOccupied: !!activeEp,
        currentEpisode: activeEp
          ? {
              recoveryId: activeEp.recoveryId,
              patientName: activeEp.patientName,
              patientId: activeEp.patientId,
              procedureName: activeEp.procedureName,
              admissionTime: activeEp.admissionTime,
              assignedNurseName: activeEp.assignedNurseName,
              status: activeEp.status,
            }
          : null,
      };
    });
  }

  /**
   * 5. Admit Patient to Post-Op Recovery
   */
  async admitPatientToRecovery(ctx, payload = {}) {
    const hospitalId = ctx.hospitalId;
    const branch = ctx.userBranch || 'MAIN-01';

    if (!payload.surgeryId) {
      throw new ApiError(400, 'Surgery reference (surgeryId) is required for recovery admission');
    }
    const bedIdentifier = payload.recoveryBed || payload.bedNumber || payload.bedId;
    if (!bedIdentifier) {
      throw new ApiError(400, 'Recovery bed / bay selection is required');
    }

    let bedDoc = null;
    if (mongoose.Types.ObjectId.isValid(bedIdentifier)) {
      bedDoc = await Bed.findById(bedIdentifier);
    }
    if (!bedDoc) {
      bedDoc = await Bed.findOne({
        hospital: hospitalId,
        ward: { $regex: /pacu|recovery/i },
        bedNumber: bedIdentifier,
      });
    }

    const bedNumber = bedDoc ? bedDoc.bedNumber : String(bedIdentifier);

    const surgery = await Surgery.findOne({ _id: payload.surgeryId, hospital: hospitalId })
      .populate('patient')
      .populate('leadSurgeon')
      .populate('anesthetist')
      .populate('operationTheatre');

    if (!surgery) {
      throw new ApiError(404, 'Surgery not found or does not belong to this hospital');
    }

    // Check for existing active recovery episode for this surgery
    const existingActive = await PostOpRecovery.findOne({
      hospital: hospitalId,
      surgery: surgery._id,
      status: { $nin: ['transferred', 'completed'] },
    });
    if (existingActive) {
      throw new ApiError(400, `Surgery ${surgery.bookingId} is already admitted to Post-Op Recovery (${existingActive.recoveryId})`);
    }

    // Validate bed availability
    const bedOccupied = await PostOpRecovery.findOne({
      hospital: hospitalId,
      $or: [
        { recoveryBed: bedNumber },
        ...(bedDoc ? [{ recoveryBedId: bedDoc._id }] : []),
      ],
      status: { $nin: ['transferred', 'completed'] },
    });
    if (bedOccupied) {
      throw new ApiError(400, `Recovery bed ${bedNumber} is currently occupied by patient ${bedOccupied.patientName}`);
    }

    const recoveryId = await this._getNextRecoveryId(hospitalId);

    const surgeonId = surgery.leadSurgeon?._id || surgery.leadSurgeon;
    const surgeonName = surgery.leadSurgeonName || `${surgery.leadSurgeon?.firstName || ''} ${surgery.leadSurgeon?.lastName || ''}`.trim() || 'Attending Surgeon';

    let nurseUser = null;
    let nurseName = payload.assignedNurseName || 'PACU Staff Nurse';
    if (payload.assignedNurse) {
      if (mongoose.Types.ObjectId.isValid(payload.assignedNurse)) {
        nurseUser = await User.findById(payload.assignedNurse);
        if (nurseUser) {
          nurseName = `${nurseUser.firstName || ''} ${nurseUser.lastName || ''}`.trim();
        }
      } else {
        nurseName = String(payload.assignedNurse);
      }
    }

    const recoveryDoc = new PostOpRecovery({
      recoveryId,
      hospital: hospitalId,
      hospitalBranch: branch,
      patient: surgery.patient?._id || surgery.patient,
      patientId: surgery.patientId || surgery.patient?.patientId || 'P-1001',
      patientName: surgery.patientName || `${surgery.patient?.firstName || ''} ${surgery.patient?.lastName || ''}`.trim(),
      patientGender: surgery.patientGender || surgery.patient?.gender || 'Unknown',
      patientAge: surgery.patientAge || surgery.patient?.age || 0,
      surgery: surgery._id,
      surgeryBookingId: surgery.bookingId,
      procedureName: surgery.procedureName,
      department: surgery.department || 'General Surgery',
      admission: surgery.admission || null,
      operationTheatre: surgery.operationTheatre?._id || null,
      theatreName: surgery.theatreName || surgery.operationTheatre?.name || '',
      leadSurgeon: surgeonId,
      leadSurgeonName: surgeonName,
      anesthetist: surgery.anesthetist?._id || surgery.anesthetist || null,
      anesthetistName: surgery.anesthetistName || `${surgery.anesthetist?.firstName || ''} ${surgery.anesthetist?.lastName || ''}`.trim() || '',
      assignedNurse: nurseUser?._id || null,
      assignedNurseName: nurseName,
      attendingDoctor: surgeonId,
      attendingDoctorName: surgeonName,
      surgeryEndTime: surgery.actualEndTime || new Date(),
      admissionTime: new Date(),
      recoveryRoom: payload.recoveryRoom || 'PACU Suite 1',
      recoveryBed: bedNumber,
      recoveryBedId: bedDoc?._id || null,
      transferSource: surgery.theatreCode || surgery.theatreName || 'Operation Theatre',
      status: 'admitted',
      clinicalHandover: {
        anesthesiaType: surgery.anesthesiaType || 'General',
        airwayManagement: payload.airwayManagement || 'Extubated in OT',
        intraOpFluidsMl: payload.intraOpFluidsMl || 1000,
        estimatedBloodLossMl: surgery.postOpNotes?.bloodLossMl || payload.estimatedBloodLossMl || 100,
        urineOutputMl: payload.urineOutputMl || 150,
        intraOpMedsGiven: payload.intraOpMedsGiven || ['Cefazolin 2g IV', 'Ondansetron 4mg IV', 'Fentanyl 100mcg IV'],
        postOpSpecialInstructions: payload.postOpSpecialInstructions || surgery.postOpNotes?.pacuInstructions || 'Monitor vitals q15m x 1h, then q30m. Oxygen via NC 2L if SpO2 < 94%.',
        handoverGivenBy: payload.handoverGivenBy || surgeonName,
        handoverReceivedBy: nurseName,
        handoverTime: new Date(),
      },
      medications: [
        {
          drugName: 'Paracetamol IV Infusion',
          dosage: '1000 mg',
          route: 'IV',
          frequency: 'Q6H PRN',
          scheduledTime: 'Immediate',
          prescriberName: surgeonName,
          status: 'scheduled',
          notes: 'For mild-to-moderate post-op pain',
        },
        {
          drugName: 'Ondansetron Injection',
          dosage: '4 mg',
          route: 'IV',
          frequency: 'Q8H PRN',
          scheduledTime: 'Immediate',
          prescriberName: surgeonName,
          status: 'scheduled',
          notes: 'For post-operative nausea/vomiting',
        },
        {
          drugName: 'Normal Saline 0.9%',
          dosage: '500 mL',
          route: 'IV',
          frequency: 'Once',
          scheduledTime: 'Continuous @ 75 mL/hr',
          prescriberName: surgeonName,
          status: 'scheduled',
          notes: 'Hydration maintenance',
        },
      ],
      timeline: [
        {
          event: 'ADMITTED',
          description: `Patient admitted to PACU from ${surgery.theatreName || 'OT'} and assigned to ${payload.recoveryBed}.`,
          performedBy: ctx.userId || null,
          performerName: nurseName,
          performerRole: ctx.userRole || 'Nurse',
          timestamp: new Date(),
        },
      ],
      createdBy: ctx.userId || null,
    });

    // Initial vitals if passed
    if (payload.initialVitals) {
      const v = payload.initialVitals;
      const bpStr = v.bp || (v.bloodPressure ? `${v.bloodPressure.systolic}/${v.bloodPressure.diastolic}` : '120/80');
      const sysVal = v.systolic || v.bloodPressure?.systolic || 120;
      const diaVal = v.diastolic || v.bloodPressure?.diastolic || 80;
      const hrVal = v.hr || v.heartRate || 76;
      const rrVal = v.rr || v.respiratoryRate || 16;
      const spo2Val = v.spo2 || v.oxygenSaturation || 98;
      const tempVal = v.temp || (v.temperature ? String(v.temperature) : '36.8');
      const consciousnessVal = v.consciousness || 'Alert';
      const painScoreVal = v.painScore !== undefined ? v.painScore : 2;

      recoveryDoc.vitals.push({
        bp: bpStr,
        systolic: sysVal,
        diastolic: diaVal,
        hr: hrVal,
        rr: rrVal,
        spo2: spo2Val,
        temp: String(tempVal),
        consciousness: consciousnessVal,
        painScore: painScoreVal,
        notes: v.notes || 'Arrival baseline vitals',
        recordedBy: ctx.userId || surgeonId,
        recordedByName: nurseName,
        recordedAt: new Date(),
      });
      recoveryDoc.checklist.initialVitalsRecorded = {
        isComplete: true,
        verifiedBy: nurseName,
        verifiedAt: new Date(),
        notes: 'Recorded on PACU arrival',
      };
    }

    await recoveryDoc.save();

    // Update Surgery state
    surgery.status = 'pacu_recovery';
    surgery.statusHistory.push({
      status: 'pacu_recovery',
      previousStatus: surgery.status,
      changedAt: new Date(),
      changerName: nurseName,
      notes: `Patient transferred to recovery bed ${bedNumber} (${recoveryId})`,
    });
    await surgery.save();

    // Update Bed occupancy
    if (bedDoc) {
      bedDoc.status = 'Occupied';
      bedDoc.currentPatient = recoveryDoc.patient;
      bedDoc.patientName = recoveryDoc.patientName;
      bedDoc.patientId = recoveryDoc.patientId;
      await bedDoc.save();
    }

    // In-app notifications
    try {
      const notifyRecipients = [surgeonId, nurseUser?._id].filter(Boolean);
      for (const recId of notifyRecipients) {
        await Notification.create({
          recipient: recId,
          sender: ctx.userId || null,
          title: `Patient in PACU: ${recoveryDoc.patientName}`,
          message: `${recoveryDoc.patientName} (${recoveryDoc.patientId}) has arrived in PACU (${bedNumber}) following ${recoveryDoc.procedureName}.`,
          module: 'Operation Theatre',
          priority: 'medium',
          type: 'operational',
          actionUrl: `/dashboard/ot?tab=recovery&recoveryId=${recoveryDoc._id}`,
          hospital: hospitalId,
        });
      }
    } catch (notifErr) {
      logger.warn('Recovery admission notification dispatch failed:', notifErr.message);
    }

    // Audit log
    await this._logAudit(
      ctx,
      'ADMIT_POST_OP_RECOVERY',
      'PostOpRecovery',
      recoveryDoc._id,
      `Admitted patient ${recoveryDoc.patientName} (${recoveryDoc.patientId}) to PACU bed ${payload.recoveryBed} (Recovery ID: ${recoveryId})`
    );

    return recoveryDoc;
  }

  /**
   * 6. Retrieve Complete Recovery Patient Details
   */
  async getRecoveryDetails(ctx, recoveryId) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query)
      .populate('patient', 'firstName lastName email phone gender age bloodGroup allergies patientId')
      .populate('surgery')
      .populate('admission')
      .populate('leadSurgeon', 'firstName lastName department employeeId')
      .populate('anesthetist', 'firstName lastName department employeeId')
      .populate('assignedNurse', 'firstName lastName employeeId')
      .populate('attendingDoctor', 'firstName lastName department employeeId')
      .populate('recoveryBedId')
      .lean();

    if (!recovery) {
      throw new ApiError(404, 'Post-Op Recovery record not found');
    }

    return recovery;
  }

  /**
   * 7. Record Vitals & Clinical Observations with Automatic Alert Detection
   */
  async recordRecoveryVitals(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const bp = payload.bp || (payload.bloodPressure ? `${payload.bloodPressure.systolic}/${payload.bloodPressure.diastolic}` : `${payload.systolic || 120}/${payload.diastolic || 80}`);
    const bpParts = bp.split('/');
    const systolic = parseInt(payload.systolic || payload.bloodPressure?.systolic || bpParts[0] || '120', 10);
    const diastolic = parseInt(payload.diastolic || payload.bloodPressure?.diastolic || bpParts[1] || '80', 10);
    const hr = parseInt(payload.hr || payload.heartRate, 10);
    const rr = parseInt(payload.rr || payload.respiratoryRate || '16', 10);
    const spo2 = parseInt(payload.spo2 || payload.oxygenSaturation, 10);
    const temp = String(payload.temp || payload.temperature || '36.8');
    const tempNum = parseFloat(temp);
    const painScore = parseInt(payload.painScore !== undefined ? payload.painScore : '0', 10);
    const consciousness = payload.consciousness || 'Alert';

    // Range validation
    if (isNaN(systolic) || systolic < 50 || systolic > 250) {
      throw new ApiError(400, 'Invalid Systolic BP: permitted range 50 to 250 mmHg');
    }
    if (isNaN(diastolic) || diastolic < 30 || diastolic > 150) {
      throw new ApiError(400, 'Invalid Diastolic BP: permitted range 30 to 150 mmHg');
    }
    if (isNaN(hr) || hr < 30 || hr > 220) {
      throw new ApiError(400, 'Invalid Heart Rate: permitted range 30 to 220 bpm');
    }
    if (isNaN(rr) || rr < 6 || rr > 50) {
      throw new ApiError(400, 'Invalid Respiratory Rate: permitted range 6 to 50 breaths/min');
    }
    if (isNaN(spo2) || spo2 < 50 || spo2 > 100) {
      throw new ApiError(400, 'Invalid SpO2: permitted range 50% to 100%');
    }
    if (isNaN(tempNum) || tempNum < 32 || tempNum > 43) {
      throw new ApiError(400, 'Invalid Temperature: permitted range 32.0°C to 43.0°C');
    }

    let isAlert = false;
    let alertType = '';
    const alertMessages = [];

    if (spo2 < 90) {
      isAlert = true;
      alertType = 'hypoxia';
      alertMessages.push(`Critical Hypoxia: SpO2 ${spo2}% (< 90%)`);
    } else if (spo2 < 92) {
      isAlert = true;
      alertType = 'hypoxia';
      alertMessages.push(`Critical Hypoxia: SpO2 ${spo2}% (< 92%)`);
    } else if (spo2 < 94) {
      isAlert = true;
      alertType = 'mild_hypoxia';
      alertMessages.push(`Mild Hypoxia: SpO2 ${spo2}% (< 94%)`);
    }

    if (systolic < 90 || systolic > 180) {
      isAlert = true;
      alertType = 'abnormal_blood_pressure';
      alertMessages.push(`Abnormal BP: ${systolic}/${diastolic} mmHg`);
    }

    if (hr < 50 || hr > 130) {
      isAlert = true;
      alertType = 'abnormal_heart_rate';
      alertMessages.push(`Abnormal Heart Rate: ${hr} bpm`);
    }

    if (tempNum >= 38.5) {
      isAlert = true;
      alertType = 'pyrexia';
      alertMessages.push(`Pyrexia: ${temp}°C`);
    }

    if (painScore >= 7) {
      isAlert = true;
      alertType = 'severe_pain';
      alertMessages.push(`Severe Uncontrolled Pain: Score ${painScore}/10`);
    }

    const recordedByName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Staff Nurse, RN';

    const vitalEntry = {
      bp: `${systolic}/${diastolic}`,
      systolic,
      diastolic,
      hr,
      rr,
      spo2,
      temp,
      consciousness,
      painScore,
      isAlert,
      alertType,
      notes: payload.notes || '',
      recordedBy: ctx.userId || recovery.leadSurgeon,
      recordedByName,
      recordedAt: new Date(),
    };

    recovery.vitals.push(vitalEntry);

    // Sync to NurseVital model
    try {
      await NurseVital.create({
        patient: recovery.patient,
        admission: recovery.admission,
        patientId: recovery.patientId,
        patientName: recovery.patientName,
        roomBed: recovery.recoveryBed,
        bp: `${systolic}/${diastolic}`,
        hr,
        spo2,
        temp,
        rr,
        painScore: `${painScore}/10`,
        notes: `[PACU Recovery Observation] ${payload.notes || ''}`,
        isAlert,
        alertType,
        recordedBy: ctx.userId || recovery.leadSurgeon,
        nurseName: recordedByName,
        recordedAt: new Date(),
      });
    } catch (syncErr) {
      logger.warn('NurseVital sync notice:', syncErr.message);
    }

    // Generate clinical alert if abnormal
    if (isAlert) {
      const alertId = `ALT-${Date.now().toString(36).toUpperCase()}`;
      recovery.clinicalAlerts.push({
        alertId,
        type: painScore >= 7 ? 'pain_uncontrolled' : 'vital_abnormal',
        alertType: alertType || (painScore >= 7 ? 'high_pain' : 'hypoxia'),
        status: 'active',
        severity: spo2 < 90 || systolic < 80 || hr > 140 ? 'critical' : 'warning',
        message: alertMessages.join(' | '),
        sourceObservation: `BP ${systolic}/${diastolic}, HR ${hr}, SpO2 ${spo2}%, Temp ${temp}°C, Pain ${painScore}/10`,
        triggeredAt: new Date(),
      });

      // Notify attending doctor
      try {
        if (recovery.leadSurgeon) {
          await Notification.create({
            recipient: recovery.leadSurgeon,
            sender: ctx.userId || null,
            title: `PACU Clinical Alert: ${recovery.patientName}`,
            message: `Abnormal vital signs recorded for ${recovery.patientName} in ${recovery.recoveryBed}: ${alertMessages.join(', ')}`,
            module: 'Operation Theatre',
            priority: 'high',
            type: 'alert',
            actionUrl: `/dashboard/ot?tab=recovery&recoveryId=${recovery._id}`,
            hospital: ctx.hospitalId,
          });
        }
      } catch (e) {
        logger.warn('Clinical alert notification failed:', e.message);
      }
    }

    // Update status to under_observation if was admitted
    if (recovery.status === 'admitted') {
      recovery.status = 'under_observation';
    }

    // Update checklist item
    recovery.checklist.initialVitalsRecorded = {
      isComplete: true,
      verifiedBy: recordedByName,
      verifiedAt: new Date(),
      notes: `Latest SpO2: ${spo2}%, BP: ${systolic}/${diastolic}`,
    };

    // Timeline event
    recovery.timeline.push({
      event: 'VITALS_RECORDED',
      description: `Vitals recorded: BP ${systolic}/${diastolic}, HR ${hr} bpm, SpO2 ${spo2}%, RR ${rr}/m, Temp ${temp}°C, Pain ${painScore}/10.${isAlert ? ' [ALERT TRIGGERED]' : ''}`,
      performedBy: ctx.userId || recovery.leadSurgeon,
      performerName: recordedByName,
      performerRole: ctx.userRole || 'Nurse',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'RECORD_RECOVERY_VITALS',
      'PostOpRecovery',
      recovery._id,
      `Recorded post-op vitals for ${recovery.patientName} (Recovery ID: ${recovery.recoveryId}): BP ${systolic}/${diastolic}, HR ${hr}, SpO2 ${spo2}%`
    );

    return recovery;
  }

  /**
   * 8. Record Pain Assessment
   */
  async recordPainAssessment(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const score = parseInt(payload.score, 10);
    if (isNaN(score) || score < 0 || score > 10) {
      throw new ApiError(400, 'Invalid pain score: permitted range is 0 to 10');
    }

    const assessorName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Staff Nurse, RN';

    recovery.painAssessments.push({
      score,
      location: payload.location || 'Surgical incision site',
      description: payload.description || 'Dull aching',
      scale: payload.scale || 'NRS 0-10',
      managementAction: payload.managementAction || '',
      reassessmentScore: payload.reassessmentScore !== undefined ? parseInt(payload.reassessmentScore, 10) : null,
      reassessmentTime: payload.reassessmentScore !== undefined ? new Date() : null,
      reassessedBy: payload.reassessmentScore !== undefined ? ctx.userId : null,
      reassessedByName: payload.reassessmentScore !== undefined ? assessorName : '',
      assessedBy: ctx.userId || recovery.leadSurgeon,
      assessorName,
      assessedAt: new Date(),
      notes: payload.notes || '',
    });

    if (score >= 7) {
      const alertId = `ALT-PAIN-${Date.now().toString(36).toUpperCase()}`;
      recovery.clinicalAlerts.push({
        alertId,
        type: 'pain_uncontrolled',
        alertType: 'high_pain',
        status: 'active',
        severity: 'warning',
        message: `Severe Uncontrolled Pain: Score ${score}/10 at ${payload.location || 'surgical site'}`,
        sourceObservation: `Pain assessment: ${score}/10`,
        triggeredAt: new Date(),
      });
    }

    recovery.checklist.painAssessmentRecorded = {
      isComplete: true,
      verifiedBy: assessorName,
      verifiedAt: new Date(),
      notes: `Pain score: ${score}/10 (${payload.location || 'surgical site'})`,
    };

    recovery.timeline.push({
      event: 'PAIN_ASSESSED',
      description: `Pain assessed: Score ${score}/10 at ${payload.location || 'incision'}. ${payload.managementAction ? 'Action: ' + payload.managementAction : ''}`,
      performedBy: ctx.userId,
      performerName: assessorName,
      performerRole: ctx.userRole || 'Nurse',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'RECORD_PAIN_ASSESSMENT',
      'PostOpRecovery',
      recovery._id,
      `Recorded pain assessment for ${recovery.patientName}: Score ${score}/10`
    );

    return recovery;
  }

  /**
   * 9. Add Nursing Note & Care Observations
   */
  async addNursingNote(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const noteText = payload.content || payload.note || '';
    if (!noteText.trim()) {
      throw new ApiError(400, 'Nursing note content is required');
    }

    const authorName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Staff Nurse, RN';
    const dressingStatus = payload.woundDressingStatus || payload.woundCare?.dressingStatus || 'Clean, dry, intact without active strike-through bleeding';
    const drainOutputMl = payload.drainOutputMl !== undefined ? parseInt(payload.drainOutputMl, 10) : (payload.drainOutput?.outputMl !== undefined ? parseInt(payload.drainOutput.outputMl, 10) : 0);
    const drainColor = payload.drainColor || payload.drainOutput?.fluidType || '';

    recovery.nursingNotes.push({
      author: ctx.userId || recovery.leadSurgeon,
      authorName,
      noteType: payload.noteType || (payload.category === 'wound_dressing' ? 'wound_care' : (payload.category || 'general')),
      woundDressingStatus: dressingStatus,
      woundCare: {
        dressingStatus,
        woundCondition: payload.woundCare?.woundCondition || 'Incision intact',
      },
      drainOutputMl,
      drainColor,
      oxygenFlowLpm: payload.oxygenFlowLpm ? parseInt(payload.oxygenFlowLpm, 10) : 0,
      oxygenDeliveryMethod: payload.oxygenDeliveryMethod || 'Room Air',
      fluidIntakeMl: payload.fluidIntakeMl ? parseInt(payload.fluidIntakeMl, 10) : (payload.fluidBalance?.ivInfusedMl || 0),
      fluidOutputMl: payload.fluidOutputMl ? parseInt(payload.fluidOutputMl, 10) : (payload.fluidBalance?.urineOutputMl || 0),
      content: noteText.trim(),
      recordedAt: new Date(),
    });

    // Synchronize to NurseNote collection
    try {
      await NurseNote.create({
        patient: recovery.patient,
        admission: recovery.admission,
        patientId: recovery.patientId,
        patientName: recovery.patientName,
        roomBed: recovery.recoveryBed,
        author: ctx.userId || recovery.leadSurgeon,
        authorName,
        shift: 'Morning Shift',
        category: 'Post-Op Assessment',
        soap: {
          s: 'Post-operative recovery in PACU',
          o: `Wound: ${payload.woundDressingStatus || 'Intact'}. Drain: ${payload.drainOutputMl || 0} mL. O2: ${payload.oxygenDeliveryMethod || 'Room air'}`,
          a: 'PACU recovery observation',
          p: payload.content.trim(),
        },
        content: payload.content.trim(),
        createdAt: new Date(),
      });
    } catch (e) {
      logger.warn('NurseNote sync notice:', e.message);
    }

    if (dressingStatus) {
      recovery.checklist.surgicalDressingInspected = {
        isComplete: true,
        verifiedBy: authorName,
        verifiedAt: new Date(),
        notes: dressingStatus,
      };
    }

    recovery.timeline.push({
      event: 'NURSE_NOTE_ADDED',
      description: `Nursing care documented [${payload.noteType || payload.category || 'general'}]: ${noteText.trim().slice(0, 80)}...`,
      performedBy: ctx.userId,
      performerName: authorName,
      performerRole: ctx.userRole || 'Nurse',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'ADD_RECOVERY_NURSE_NOTE',
      'PostOpRecovery',
      recovery._id,
      `Added recovery nurse note for ${recovery.patientName} (${payload.noteType || 'general'})`
    );

    return recovery;
  }

  /**
   * 10. Record Medication Administration
   */
  async recordMedicationAdministration(ctx, recoveryId, medId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const med = recovery.medications.id(medId);
    if (!med) throw new ApiError(404, 'Prescribed medication not found in recovery profile');

    const adminName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Staff Nurse, RN';

    med.status = payload.status || 'administered';
    med.administeredBy = ctx.userId || recovery.leadSurgeon;
    med.administeredByName = adminName;
    med.administeredAt = new Date();
    med.actualTime = new Date();
    if (payload.notes) med.notes = payload.notes;

    recovery.checklist.postOpMedsReviewed = {
      isComplete: true,
      verifiedBy: adminName,
      verifiedAt: new Date(),
      notes: `${med.drugName} ${med.dosage} ${med.status}`,
    };

    recovery.timeline.push({
      event: 'MEDICATION_ADMINISTERED',
      description: `Medication ${med.drugName} ${med.dosage} (${med.route}) marked as ${med.status} by ${adminName}.`,
      performedBy: ctx.userId,
      performerName: adminName,
      performerRole: ctx.userRole || 'Nurse',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'ADMINISTER_RECOVERY_MEDICATION',
      'PostOpRecovery',
      recovery._id,
      `Recorded medication ${med.drugName} as ${med.status} for ${recovery.patientName}`
    );

    return recovery;
  }

  /**
   * 11. Record Aldrete Recovery Assessment
   */
  async recordRecoveryAssessment(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const aldrete = typeof payload.aldreteScore === 'object' ? payload.aldreteScore : (payload.criteria || {});
    const activity = parseInt(aldrete.activity !== undefined ? aldrete.activity : 2, 10);
    const respiration = parseInt(aldrete.respiration !== undefined ? aldrete.respiration : 2, 10);
    const circulation = parseInt(aldrete.circulation !== undefined ? aldrete.circulation : 2, 10);
    const consciousness = parseInt(aldrete.consciousness !== undefined ? aldrete.consciousness : 2, 10);
    const o2Saturation = parseInt(aldrete.o2Saturation !== undefined ? aldrete.o2Saturation : (aldrete.oxygenSaturation !== undefined ? aldrete.oxygenSaturation : 2), 10);
    const calculatedSum = activity + respiration + circulation + consciousness + o2Saturation;
    const totalScore = typeof payload.aldreteScore === 'number' ? payload.aldreteScore : calculatedSum;

    const assessorName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Clinical Nurse Specialist';
    const readinessForDischarge = totalScore >= 8 && payload.readinessForDischarge !== false;

    recovery.recoveryAssessment = {
      aldreteScore: totalScore,
      score: totalScore,
      aldreteScoreDetails: {
        activity,
        respiration,
        circulation,
        consciousness,
        o2Saturation,
        totalScore,
      },
      nauseaVomitingStatus: payload.nauseaVomitingStatus || 'None',
      surgicalSiteCondition: payload.surgicalSiteCondition || 'Clean and stable',
      readinessForDischarge,
      assessedBy: ctx.userId || recovery.leadSurgeon,
      assessorName,
      assessedAt: new Date(),
      notes: payload.notes || '',
    };

    if (readinessForDischarge && recovery.doctorReview?.clearedForTransfer) {
      recovery.status = 'ready_for_transfer';
    } else if (recovery.status === 'admitted') {
      recovery.status = 'under_observation';
    }

    recovery.timeline.push({
      event: 'ASSESSMENT_RECORDED',
      description: `Aldrete recovery score evaluated: ${totalScore}/10. Discharge readiness: ${readinessForDischarge ? 'Eligible' : 'Observation continuing'}.`,
      performedBy: ctx.userId,
      performerName: assessorName,
      performerRole: ctx.userRole || 'Nurse',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'RECORD_RECOVERY_ASSESSMENT',
      'PostOpRecovery',
      recovery._id,
      `Evaluated Aldrete recovery score ${totalScore}/10 for ${recovery.patientName}`
    );

    return recovery;
  }

  /**
   * 12. Update Recovery Checklist
   */
  async updateRecoveryChecklist(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const verifierName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Clinical Staff';

    const targetKey = payload.itemKey || payload.key;
    if (targetKey) {
      const isDone = payload.isCompleted !== undefined ? Boolean(payload.isCompleted) : true;
      recovery.checklist[targetKey] = {
        isComplete: isDone,
        verifiedBy: isDone ? verifierName : '',
        verifiedAt: isDone ? new Date() : null,
        notes: payload.notes || '',
      };
    }

    const items = [
      'vitalsStable30Min',
      'patientIdentityVerified',
      'surgeryHandoverCompleted',
      'anesthesiaHandoverCompleted',
      'initialVitalsRecorded',
      'painAssessmentRecorded',
      'postOpMedsReviewed',
      'surgicalDressingInspected',
      'clinicalDocumentationReady',
      'doctorReviewCompleted',
      'transferDocumentationReady',
    ];

    for (const key of items) {
      if (payload[key] !== undefined) {
        recovery.checklist[key] = {
          isComplete: !!payload[key],
          verifiedBy: payload[key] ? verifierName : '',
          verifiedAt: payload[key] ? new Date() : null,
          notes: payload[`${key}Notes`] || recovery.checklist[key]?.notes || '',
        };
      }
    }

    let completedCount = 0;
    for (const k of items) {
      const val = recovery.checklist[k];
      if (val === true || (val && val.isComplete === true)) {
        completedCount++;
      }
    }
    const readinessPercent = Math.round((completedCount / items.length) * 100);
    recovery.checklist.overallReadiness = readinessPercent;

    recovery.timeline.push({
      event: 'CHECKLIST_UPDATED',
      description: `Recovery safety checklist updated by ${verifierName}. Overall readiness: ${readinessPercent}%.`,
      performedBy: ctx.userId,
      performerName: verifierName,
      performerRole: ctx.userRole || 'Clinical Staff',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'UPDATE_RECOVERY_CHECKLIST',
      'PostOpRecovery',
      recovery._id,
      `Updated recovery checklist for ${recovery.patientName}`
    );

    return recovery;
  }

  /**
   * 13. Resolve Clinical Alert
   */
  async resolveClinicalAlert(ctx, recoveryId, alertId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const alert = recovery.clinicalAlerts.find((a) => a.alertId === alertId || String(a._id) === alertId);
    if (!alert) throw new ApiError(404, 'Clinical alert not found');

    const resolverName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Clinical Staff';

    if (payload.action === 'acknowledge') {
      alert.isAcknowledged = true;
      alert.status = 'acknowledged';
      alert.acknowledgedBy = ctx.userId;
      alert.acknowledgedByName = resolverName;
      alert.acknowledgedAt = new Date();
    } else {
      alert.isResolved = true;
      alert.status = 'resolved';
      alert.resolvedBy = ctx.userId;
      alert.resolvedByName = resolverName;
      alert.resolvedAt = new Date();
      alert.resolutionNotes = payload.resolutionNotes || payload.notes || 'Alert reviewed and resolved according to clinical protocol.';
    }

    recovery.timeline.push({
      event: payload.action === 'acknowledge' ? 'ALERT_ACKNOWLEDGED' : 'ALERT_RESOLVED',
      description: `Clinical alert "${alert.message}" ${payload.action === 'acknowledge' ? 'acknowledged' : 'resolved'} by ${resolverName}.`,
      performedBy: ctx.userId,
      performerName: resolverName,
      performerRole: ctx.userRole || 'Clinical Staff',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'RESOLVE_CLINICAL_ALERT',
      'PostOpRecovery',
      recovery._id,
      `${payload.action === 'acknowledge' ? 'Acknowledged' : 'Resolved'} clinical alert (${alert.type}) for ${recovery.patientName}`
    );

    return recovery;
  }

  /**
   * 14. Doctor Review & Clinical Clearance
   */
  async recordDoctorReview(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const doctorName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Attending Physician, MD';

    recovery.doctorReview = {
      status: payload.clearedForTransfer ? 'transfer_recommended' : (payload.status || 'reviewed'),
      reviewingDoctor: ctx.userId,
      reviewingDoctorName: doctorName,
      reviewedAt: new Date(),
      clinicalObservations: payload.clinicalObservations || 'Surgical dressing clean, hemodynamically stable, responsive, protective reflexes intact.',
      recoveryAssessmentSummary: payload.recoveryAssessmentSummary || 'Aldrete criteria met. Post-op recovery proceeding uneventfully.',
      instructions: payload.instructions || 'Continue standard ward post-op protocol. Resume oral fluids as tolerated.',
      furtherMonitoringRequired: !!payload.furtherMonitoringRequired,
      monitoringIntervalMinutes: payload.monitoringIntervalMinutes || 30,
      transferRecommended: payload.transferRecommended !== false,
      clearedForTransfer: !!payload.clearedForTransfer,
      clearedBy: payload.clearedForTransfer ? ctx.userId : null,
      clearedByName: payload.clearedForTransfer ? doctorName : '',
      clearedAt: payload.clearedForTransfer ? new Date() : null,
    };

    if (payload.clearedForTransfer) {
      recovery.status = 'ready_for_transfer';
      recovery.checklist.doctorReviewCompleted = {
        isComplete: true,
        verifiedBy: doctorName,
        verifiedAt: new Date(),
        notes: 'Clinically cleared for transfer to inpatient care',
      };
    } else {
      recovery.status = 'under_observation';
    }

    recovery.timeline.push({
      event: payload.clearedForTransfer ? 'CLEARED_FOR_TRANSFER' : 'DOCTOR_REVIEWED',
      description: payload.clearedForTransfer
        ? `Dr. ${doctorName} completed clinical review and authorized medical clearance for ward transfer.`
        : `Dr. ${doctorName} reviewed patient: ${payload.clinicalObservations || 'Clinical review documented.'}`,
      performedBy: ctx.userId,
      performerName: doctorName,
      performerRole: 'Doctor',
      timestamp: new Date(),
    });

    await recovery.save();

    // In-app notification to recovery nurse
    try {
      if (recovery.assignedNurse) {
        await Notification.create({
          recipient: recovery.assignedNurse,
          sender: ctx.userId,
          title: `Doctor Review Completed: ${recovery.patientName}`,
          message: `Dr. ${doctorName} reviewed ${recovery.patientName} (${recovery.recoveryBed}). Clearance: ${payload.clearedForTransfer ? 'CLEARED FOR TRANSFER' : 'Continue observation'}.`,
          module: 'Operation Theatre',
          priority: payload.clearedForTransfer ? 'high' : 'medium',
          type: 'clinical',
          actionUrl: `/dashboard/ot?tab=recovery&recoveryId=${recovery._id}`,
          hospital: ctx.hospitalId,
        });
      }
    } catch (e) {
      logger.warn('Doctor review notification error:', e.message);
    }

    await this._logAudit(
      ctx,
      'RECORD_DOCTOR_REVIEW',
      'PostOpRecovery',
      recovery._id,
      `Doctor review documented for ${recovery.patientName} by ${doctorName}. Cleared for transfer: ${!!payload.clearedForTransfer}`
    );

    return recovery;
  }

  /**
   * 15. Authorize Transfer Workflow
   */
  async authorizeTransfer(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    const authorizerName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Clinical Coordinator';

    recovery.transfer.recommendedDestination = payload.recommendedDestination || recovery.transfer.recommendedDestination || 'General Ward';
    recovery.transfer.destinationWard = payload.destinationWard || 'Surgical Care Ward B';
    recovery.transfer.destinationBed = payload.destinationBed || 'Bed 102';
    recovery.transfer.receivingTeam = payload.receivingTeam || 'Floor Nursing Team 2';
    recovery.transfer.handoverNotes = payload.handoverNotes || 'Stable post-op status, IV cannula patent, wound dressing intact.';
    recovery.transfer.isAuthorized = true;
    recovery.transfer.authorizedBy = ctx.userId;
    recovery.transfer.authorizedByName = authorizerName;
    recovery.transfer.authorizedAt = new Date();

    recovery.status = 'ready_for_transfer';

    recovery.checklist.transferDocumentationReady = {
      isComplete: true,
      verifiedBy: authorizerName,
      verifiedAt: new Date(),
      notes: `Transfer authorized to ${recovery.transfer.destinationWard} (${recovery.transfer.destinationBed})`,
    };

    recovery.timeline.push({
      event: 'TRANSFER_AUTHORIZED',
      description: `Transfer authorized to ${recovery.transfer.destinationWard} (${recovery.transfer.destinationBed}) by ${authorizerName}.`,
      performedBy: ctx.userId,
      performerName: authorizerName,
      performerRole: ctx.userRole || 'Clinical Staff',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'AUTHORIZE_RECOVERY_TRANSFER',
      'PostOpRecovery',
      recovery._id,
      `Transfer authorized for ${recovery.patientName} to ${recovery.transfer.destinationWard} (${recovery.transfer.destinationBed})`
    );

    return recovery;
  }

  /**
   * 16. Complete Transfer & PACU Turnover
   */
  async completeTransfer(ctx, recoveryId, payload = {}) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query);
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    if (!recovery.transfer.isAuthorized && !payload.force) {
      throw new ApiError(400, 'Patient transfer has not been clinically authorized yet. Authorized clearance is required.');
    }

    const handlerName = `${ctx.user?.firstName || ''} ${ctx.user?.lastName || ''}`.trim() || 'Transport Coordinator';

    recovery.status = payload.destination === 'Day Care Discharge' ? 'completed' : 'transferred';
    recovery.transfer.transferredAt = new Date();
    recovery.transfer.actualTransferTime = new Date();
    recovery.transfer.transferredBy = ctx.userId;
    recovery.transfer.transferredByName = handlerName;
    recovery.transfer.completedAt = new Date();

    // Release PACU recovery bed in Bed collection
    try {
      await Bed.updateOne(
        { ward: 'PACU / Post-Op Recovery', bedNumber: recovery.recoveryBed, hospitalBranch: recovery.hospitalBranch },
        { status: 'Cleaning', currentPatient: null, patientName: '', patientId: '' }
      );
    } catch (e) {
      logger.warn('Releasing PACU recovery bed notice:', e.message);
    }

    // Occupy destination bed if assigned
    if (recovery.transfer.destinationBed && recovery.transfer.destinationWard) {
      try {
        await Bed.updateOne(
          { ward: recovery.transfer.destinationWard, bedNumber: recovery.transfer.destinationBed, hospitalBranch: recovery.hospitalBranch },
          { status: 'Occupied', currentPatient: recovery.patient, patientName: recovery.patientName, patientId: recovery.patientId }
        );
      } catch (e) {
        logger.warn('Occupying destination bed notice:', e.message);
      }
    }

    // Update Surgery state to closed
    try {
      await Surgery.findByIdAndUpdate(recovery.surgery, {
        status: 'closed',
        $push: {
          statusHistory: {
            status: 'closed',
            previousStatus: 'pacu_recovery',
            changedAt: new Date(),
            changerName: handlerName,
            notes: `Patient safely transferred to ${recovery.transfer.destinationWard} (${recovery.transfer.destinationBed})`,
          },
        },
      });
    } catch (e) {
      logger.warn('Updating surgery to closed notice:', e.message);
    }

    // Update InpatientAdmission if linked
    if (recovery.admission) {
      try {
        await InpatientAdmission.findByIdAndUpdate(recovery.admission, {
          ward: recovery.transfer.destinationWard,
          bedNumber: recovery.transfer.destinationBed,
        });
      } catch (e) {
        logger.warn('Updating inpatient admission notice:', e.message);
      }
    }

    recovery.timeline.push({
      event: 'TRANSFER_COMPLETED',
      description: `Patient safely transferred from PACU to ${recovery.transfer.destinationWard} (${recovery.transfer.destinationBed}). PACU bed ${recovery.recoveryBed} vacated for turnover.`,
      performedBy: ctx.userId,
      performerName: handlerName,
      performerRole: ctx.userRole || 'Clinical Staff',
      timestamp: new Date(),
    });

    await recovery.save();

    await this._logAudit(
      ctx,
      'COMPLETE_RECOVERY_TRANSFER',
      'PostOpRecovery',
      recovery._id,
      `Completed transfer of ${recovery.patientName} to ${recovery.transfer.destinationWard} (${recovery.transfer.destinationBed})`
    );

    return recovery;
  }

  /**
   * 17. Chronological Recovery Event Timeline
   */
  async getRecoveryTimeline(ctx, recoveryId) {
    const isId = mongoose.Types.ObjectId.isValid(recoveryId);
    const query = {
      hospital: ctx.hospitalId,
      ...(isId ? { _id: recoveryId } : { recoveryId: recoveryId.toUpperCase() }),
    };

    const recovery = await PostOpRecovery.findOne(query).select('recoveryId patientName timeline admissionTime').lean();
    if (!recovery) throw new ApiError(404, 'Post-Op Recovery record not found');

    return {
      recoveryId: recovery.recoveryId,
      patientName: recovery.patientName,
      admissionTime: recovery.admissionTime,
      timeline: recovery.timeline || [],
    };
  }

  /**
   * 18. Export Recovery Patients as CSV
   */
  async exportRecoveryCsv(ctx, query = {}) {
    const res = await this.getRecoveryPatients(ctx, { ...query, limit: 1000, page: 1 });
    const records = res.patients || [];

    const headers = [
      'Recovery ID',
      'Patient ID',
      'Patient Name',
      'Surgery ID',
      'Procedure',
      'Recovery Bed',
      'Admission Time',
      'Recovery Status',
      'Lead Surgeon',
      'Assigned Nurse',
      'Latest BP',
      'Latest HR',
      'Latest SpO2',
      'Pain Score',
      'Aldrete Score',
      'Cleared for Transfer',
      'Destination Ward',
    ];

    const rows = records.map((r) => {
      const latestVital = r.vitals && r.vitals.length > 0 ? r.vitals[r.vitals.length - 1] : {};
      const aldrete = r.recoveryAssessment?.aldreteScore?.totalScore !== undefined ? `${r.recoveryAssessment.aldreteScore.totalScore}/10` : 'N/A';
      return [
        r.recoveryId,
        r.patientId,
        `"${(r.patientName || '').replace(/"/g, '""')}"`,
        r.surgeryBookingId,
        `"${(r.procedureName || '').replace(/"/g, '""')}"`,
        r.recoveryBed,
        r.admissionTime ? new Date(r.admissionTime).toISOString() : '',
        r.status,
        `"${(r.leadSurgeonName || '').replace(/"/g, '""')}"`,
        `"${(r.assignedNurseName || '').replace(/"/g, '""')}"`,
        latestVital.bp || '',
        latestVital.hr || '',
        latestVital.spo2 ? `${latestVital.spo2}%` : '',
        latestVital.painScore !== undefined ? `${latestVital.painScore}/10` : '',
        aldrete,
        r.doctorReview?.clearedForTransfer ? 'Yes' : 'No',
        r.transfer?.destinationWard || '',
      ];
    });

    return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  }
}

module.exports = new OTService();
