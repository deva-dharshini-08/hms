/**
 * Doctor Controller
 * 
 * Provides endpoints for the Doctor Clinical Workspace:
 * - Real-time doctor clinical dashboard (KPIs, Queue, Tasks, Activity, Trends)
 * - Appointment queue management & status updates (Start consultation, Complete)
 * - Authorized patient clinical summary & records lookup
 * - Consultation & clinical note creation
 * - Doctor notifications
 * 
 * Strictly isolates all clinical data to the authenticated doctor (req.user._id)
 * and verifies hospital tenant isolation.
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const MedicalRecord = require('../models/MedicalRecord');
const Prescription = require('../models/Prescription');
const LabReport = require('../models/LabReport');
const RadiologyReport = require('../models/RadiologyReport');
const LabTest = require('../models/LabTest');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const HospitalSetting = require('../models/HospitalSetting');
const Leave = require('../models/Leave');
const emailService = require('../services/email.service');
const authService = require('../services/auth.service');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const { toAvatarDataUri } = require('../utils/imageUploadHelper');
const logger = require('../utils/logger');
const {
  getDateStrInTimezone,
  zonedWallClockToDate,
  addDaysToDateStr,
} = require('../utils/attendanceHelpers');

/**
 * Time calculation helpers for doctor schedule & slot management
 */
function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3] ? match[3].toUpperCase() : null;
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(displayHours).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

class DoctorController {
  /**
   * Resolve hospital tenant ID and configured IANA timezone (default Asia/Kolkata).
   */
  async resolveDoctorScope(req) {
    const hospitalId = req.user?.hospital || req.user?.hospitalId || null;
    let timezone = 'Asia/Kolkata';
    if (hospitalId) {
      const hs = await HospitalSetting.findById(hospitalId).select('timezone').lean();
      if (hs?.timezone) timezone = hs.timezone;
    }
    return {
      hospitalId,
      hospitalScope: hospitalId ? { hospital: hospitalId } : {},
      timezone,
    };
  }

  /**
   * Helper to get start and end Date objects for today in the hospital's timezone
   */
  getTodayRange(timezone = 'Asia/Kolkata') {
    const todayStr = getDateStrInTimezone(new Date(), timezone);
    const todayStart = zonedWallClockToDate(todayStr, 0, timezone);
    const nextDayStart = zonedWallClockToDate(addDaysToDateStr(todayStr, 1), 0, timezone);
    const todayEnd = new Date(nextDayStart.getTime() - 1);
    return { todayStart, todayEnd, todayStr, timezone };
  }

  /**
   * Helper to get start and end Date objects for a specific YYYY-MM-DD (or Date) in timezone
   */
  getDateRangeInTimezone(dateInput, timezone = 'Asia/Kolkata') {
    let dateStr;
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateInput.trim())) {
      dateStr = dateInput.trim().slice(0, 10);
    } else if (dateInput) {
      const parsed = new Date(dateInput);
      dateStr = Number.isNaN(parsed.getTime())
        ? getDateStrInTimezone(new Date(), timezone)
        : getDateStrInTimezone(parsed, timezone);
    } else {
      dateStr = getDateStrInTimezone(new Date(), timezone);
    }
    const startOfDay = zonedWallClockToDate(dateStr, 0, timezone);
    const nextDayStart = zonedWallClockToDate(addDaysToDateStr(dateStr, 1), 0, timezone);
    const endOfDay = new Date(nextDayStart.getTime() - 1);
    return { startOfDay, endOfDay, dateStr };
  }

  /**
   * GET /api/v1/doctor/dashboard
   * Real-time authenticated doctor clinical workspace dashboard overview
   */
  async getDashboardOverview(req, res, next) {
    try {
      const doctorId = req.user?._id;
      if (!doctorId) {
        throw new ApiError(401, 'Authenticated doctor identity is required.');
      }

      const { hospitalId, hospitalScope, timezone } = await this.resolveDoctorScope(req);
      const { todayStart, todayEnd, todayStr } = this.getTodayRange(timezone);

      // 1. Fetch Today's Appointments for this Doctor
      const todayAppointments = await Appointment.find({
        doctor: doctorId,
        ...hospitalScope,
        appointmentDate: { $gte: todayStart, $lte: todayEnd },
      })
        .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup')
        .sort({ appointmentTime: 1 })
        .lean();

      // 2. Calculate Real KPIs
      const activeAppointments = todayAppointments.filter((a) => a.status !== 'Cancelled');
      const todayAppointmentsCount = activeAppointments.length;

      const waitingPatientsCount = todayAppointments.filter((a) =>
        ['Pending', 'Confirmed', 'Registered', 'Waiting', 'Checked In'].includes(a.status)
      ).length;

      const inProgressCount = todayAppointments.filter((a) =>
        ['In-Progress', 'Consulting'].includes(a.status)
      ).length;

      const completedCount = todayAppointments.filter((a) =>
        ['Completed', 'Checked Out'].includes(a.status)
      ).length;

      // 3. Pending Investigation Reviews for this doctor (Verified by lab/radiology, awaiting doctor review)
      const radFilter = {
        doctor: doctorId,
        status: { $in: ['Completed', 'Verified', 'Released'] },
      };
      if (hospitalId) radFilter.hospital = hospitalId;

      const [pendingLabReports, pendingRadiologyReports, followUpsDue] = await Promise.all([
        LabReport.find({
          doctor: doctorId,
          ...hospitalScope,
          status: { $in: ['Verified', 'Completed', 'Result Ready'] },
        })
          .populate('patient', 'firstName lastName patientId')
          .sort({ verifiedAt: -1, updatedAt: -1 })
          .limit(10)
          .lean(),

        RadiologyReport.find(radFilter)
          .populate('patient', 'firstName lastName patientId')
          .sort({ updatedAt: -1 })
          .limit(10)
          .lean(),

        MedicalRecord.find({
          doctor: doctorId,
          ...hospitalScope,
          followUpDate: { $lte: todayEnd, $ne: null },
          followUpStatus: { $ne: 'Completed' },
        })
          .populate('patient', 'firstName lastName patientId')
          .sort({ followUpDate: 1 })
          .limit(10)
          .lean(),
      ]);

      const pendingTasksCount =
        pendingLabReports.length + pendingRadiologyReports.length + followUpsDue.length;

      // 4. Build Today's Appointment Queue with sorting & token numbering
      // Priority sorting: In-Progress first, Waiting/Checked-In second, Confirmed/Pending third, Completed last
      const statusPriority = {
        'In-Progress': 1,
        'Consulting': 1,
        'Waiting': 2,
        'Checked In': 2,
        'Confirmed': 3,
        'Pending': 3,
        'Completed': 4,
        'Cancelled': 5,
      };

      const sortedQueue = [...todayAppointments].sort((a, b) => {
        const prioA = statusPriority[a.status] || 3;
        const prioB = statusPriority[b.status] || 3;
        if (prioA !== prioB) return prioA - prioB;
        return (a.appointmentTime || '').localeCompare(b.appointmentTime || '');
      });

      // Map queue items to clean supported fields
      const todayQueue = sortedQueue.map((apt, index) => {
        const patient = apt.patient || {};
        let age = null;
        if (patient.dateOfBirth) {
          const diffMs = Date.now() - new Date(patient.dateOfBirth).getTime();
          age = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
        }

        const tokenNum = `T-${String(index + 1).padStart(2, '0')}`;
        const isUrgent =
          (apt.reason || '').toLowerCase().includes('emergency') ||
          (apt.reason || '').toLowerCase().includes('urgent') ||
          (apt.reason || '').toLowerCase().includes('severe');

        return {
          id: apt._id,
          tokenNumber: tokenNum,
          patientId: patient.patientId || `HMS-P-${String(patient._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: patient._id || null,
          patientName: patient.firstName
            ? `${patient.firstName} ${patient.lastName || ''}`.trim()
            : 'Patient',
          patientGender: patient.gender || '—',
          patientAge: age !== null ? `${age} yrs` : '—',
          patientPhone: patient.phone || '—',
          appointmentTime: apt.appointmentTime || '—',
          appointmentDate: apt.appointmentDate,
          department: apt.department || req.user.department || 'General Medicine',
          reason: apt.reason || 'General Consultation',
          status: apt.status || 'Confirmed',
          priority: isUrgent ? 'Urgent' : 'Normal',
          consultationFee: apt.consultationFee || 50,
        };
      });

      // 5. Structure Pending Clinical Tasks (Only real records requiring attention)
      const pendingTasks = [];

      pendingLabReports.forEach((report) => {
        const p = report.patient || {};
        pendingTasks.push({
          id: report._id,
          type: 'lab_review',
          category: 'Laboratory Investigation',
          title: `Review ${report.testName || 'Lab Report'}`,
          description: `Diagnostic findings ready for review (${report.category || 'General'})`,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: p._id,
          date: report.verifiedAt || report.testDate || report.updatedAt,
          priority: report.priority === 'STAT' || report.priority === 'Urgent' ? 'High' : 'Normal',
        });
      });

      pendingRadiologyReports.forEach((rad) => {
        const p = rad.patient || {};
        pendingTasks.push({
          id: rad._id,
          type: 'radiology_review',
          category: 'Radiology & Imaging',
          title: `Review ${rad.procedureName || 'Imaging Study'}`,
          description: `Study completed (${rad.modality || 'Imaging'})`,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: p._id,
          date: rad.examinationDate || rad.updatedAt,
          priority: 'Normal',
        });
      });

      followUpsDue.forEach((rec) => {
        const p = rec.patient || {};
        const isOverdue = new Date(rec.followUpDate) < todayStart;
        pendingTasks.push({
          id: rec._id,
          type: 'follow_up_due',
          category: 'Follow-up Due',
          title: `Patient Follow-up ${isOverdue ? '(Overdue)' : '(Due Today)'}`,
          description: `Scheduled review for ongoing treatment`,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: p._id,
          date: rec.followUpDate,
          priority: isOverdue ? 'High' : 'Normal',
        });
      });

      // 6. Recent Patient Activity (Latest consultations and prescriptions by this doctor)
      const [recentConsultations, recentPrescriptions] = await Promise.all([
        MedicalRecord.find({ doctor: doctorId, ...hospitalScope })
          .populate('patient', 'firstName lastName patientId')
          .sort({ consultationDate: -1, createdAt: -1 })
          .limit(4)
          .lean(),
        Prescription.find({ doctor: doctorId, ...hospitalScope })
          .populate('patient', 'firstName lastName patientId')
          .sort({ prescriptionDate: -1, createdAt: -1 })
          .limit(4)
          .lean(),
      ]);

      const recentActivity = [];

      recentConsultations.forEach((rec) => {
        const p = rec.patient || {};
        recentActivity.push({
          id: rec._id,
          type: 'consultation',
          title: 'Consultation Completed',
          summary: rec.diagnosis ? `Clinical Assessment Recorded` : 'Consultation documentation saved',
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: p._id,
          timestamp: rec.consultationDate || rec.createdAt,
        });
      });

      recentPrescriptions.forEach((rx) => {
        const p = rx.patient || {};
        const meds = Array.isArray(rx.medications)
          ? rx.medications
          : Array.isArray(rx.medicines)
            ? rx.medicines
            : [];
        const medCount = meds.length;
        recentActivity.push({
          id: rx._id,
          type: 'prescription',
          title: 'Prescription Issued',
          summary: `${medCount} medication${medCount !== 1 ? 's' : ''} prescribed`,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: p._id,
          timestamp: rx.prescriptionDate || rx.createdAt,
        });
      });

      recentActivity.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      const trimmedActivity = recentActivity.slice(0, 5);

      // 7. Compact Consultation Overview (Last 7 days completion trend in hospital timezone)
      const trends = [];
      for (let i = 6; i >= 0; i--) {
        const dStr = addDaysToDateStr(todayStr, -i);
        const dayStart = zonedWallClockToDate(dStr, 0, timezone);
        const nextStart = zonedWallClockToDate(addDaysToDateStr(dStr, 1), 0, timezone);
        const dayEnd = new Date(nextStart.getTime() - 1);

        const count = await Appointment.countDocuments({
          doctor: doctorId,
          ...hospitalScope,
          status: { $in: ['Completed', 'Checked Out'] },
          appointmentDate: { $gte: dayStart, $lte: dayEnd },
        });

        const labelDate = zonedWallClockToDate(dStr, 12 * 60, timezone);
        trends.push({
          day: new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(labelDate),
          date: new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: 'short', day: 'numeric' }).format(labelDate),
          dateStr: dStr,
          completed: count,
        });
      }

      // 8. Notifications count
      const unreadNotificationsCount = await Notification.countDocuments({
        recipient: doctorId,
        isRead: false,
      });

      return ApiResponse.success(res, 'Doctor clinical workspace dashboard retrieved', {
        doctor: {
          id: req.user._id,
          name: `Dr. ${req.user.firstName} ${req.user.lastName || ''}`.trim(),
          firstName: req.user.firstName,
          lastName: req.user.lastName,
          email: req.user.email,
          phone: req.user.phone,
          department: req.user.department || 'General Medicine',
          specialization: req.user.specialization || 'Attending Physician',
          qualification: req.user.qualification || '',
          licenseNumber: req.user.licenseNumber || '',
        },
        kpi: {
          todayAppointments: todayAppointmentsCount,
          waitingPatients: waitingPatientsCount,
          inProgressConsultations: inProgressCount,
          completedConsultations: completedCount,
          pendingTasks: pendingTasksCount,
        },
        todayQueue,
        pendingTasks,
        recentActivity: trimmedActivity,
        consultationTrends: trends,
        unreadNotificationsCount,
      });
    } catch (error) {
      logger.error('Error fetching doctor dashboard overview:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/queue
   * Specialized real-time patient queue for the authenticated attending doctor
   * Supports:
   * - Date navigation & scoping (defaults to today in local time)
   * - Status filtering ('all' | 'waiting' | 'in-progress' | 'completed' | 'scheduled' | 'cancelled')
   * - Priority filtering ('all' | 'urgent' | 'normal')
   * - Live search (patient name, patientId, phone, reason, token)
   * - Real mutually exclusive queue metrics (total, waiting, now serving, completed, scheduled, urgent)
   * - Deterministic chronological token numbering (T-01, T-02, ...)
   * - Active 'nowServing' patient metadata
   * - Pagination support
   */
  async getQueue(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        date,
        status = 'all',
        priority = 'all',
        search = '',
        page = 1,
        limit = 20,
      } = req.query;

      const { hospitalScope, timezone } = await this.resolveDoctorScope(req);

      // 1. Resolve date boundaries in hospital timezone (default Asia/Kolkata)
      const { startOfDay, endOfDay } = this.getDateRangeInTimezone(date, timezone);

      // 2. Fetch all appointments assigned to this doctor for the given day
      const baseScope = {
        doctor: doctorId,
        ...hospitalScope,
        appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      };

      const rawDayAppointments = await Appointment.find(baseScope)
        .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup')
        .sort({ appointmentTime: 1 })
        .lean();

      // Prevent duplicate queue entries by appointment _id
      const seenAptIds = new Set();
      const dayAppointments = rawDayAppointments.filter((apt) => {
        const key = String(apt._id);
        if (seenAptIds.has(key)) return false;
        seenAptIds.add(key);
        return true;
      });

      // 3. Derive real, mutually consistent queue counts
      const waitingCount = dayAppointments.filter((a) =>
        ['Waiting', 'Checked In'].includes(a.status)
      ).length;

      const inProgressCount = dayAppointments.filter((a) =>
        ['In-Progress', 'Consulting'].includes(a.status)
      ).length;

      const completedCount = dayAppointments.filter((a) =>
        a.status === 'Completed'
      ).length;

      const scheduledCount = dayAppointments.filter((a) =>
        ['Pending', 'Confirmed', 'Rescheduled'].includes(a.status)
      ).length;

      const cancelledCount = dayAppointments.filter((a) =>
        ['Cancelled', 'No Show'].includes(a.status)
      ).length;

      // Active queue excludes cancelled and no-show appointments
      const activeAppointments = dayAppointments.filter(
        (a) => !['Cancelled', 'No Show'].includes(a.status)
      );

      // Urgent patients identified by triage reasons
      const urgentCount = activeAppointments.filter((a) => {
        const r = (a.reason || '').toLowerCase();
        return r.includes('emergency') || r.includes('urgent') || r.includes('severe');
      }).length;

      const totalInQueue = activeAppointments.length;

      // 4. Determine Now Serving (current in-progress consultation if one exists)
      const activeServingApt = dayAppointments.find((a) =>
        ['In-Progress', 'Consulting'].includes(a.status)
      );

      // Map day appointments with deterministic token numbers based on original schedule
      const tokenMap = new Map();
      dayAppointments.forEach((apt, idx) => {
        tokenMap.set(String(apt._id), `T-${String(idx + 1).padStart(2, '0')}`);
      });

      let nowServing = null;
      if (activeServingApt) {
        const sp = activeServingApt.patient || {};
        const isSpUrgent =
          (activeServingApt.reason || '').toLowerCase().includes('emergency') ||
          (activeServingApt.reason || '').toLowerCase().includes('urgent') ||
          (activeServingApt.reason || '').toLowerCase().includes('severe');

        nowServing = {
          id: activeServingApt._id,
          tokenNumber: tokenMap.get(String(activeServingApt._id)) || 'T-01',
          patientMongoId: sp._id || null,
          patientId: sp.patientId || `HMS-P-${String(sp._id || '').slice(-4).toUpperCase()}`,
          patientName: sp.firstName ? `${sp.firstName} ${sp.lastName || ''}`.trim() : 'Patient',
          appointmentTime: activeServingApt.appointmentTime || '—',
          department: activeServingApt.department || req.user.department || 'General Medicine',
          reason: activeServingApt.reason || 'General Consultation',
          status: activeServingApt.status,
          priority: isSpUrgent ? 'Urgent' : 'Normal',
        };
      }

      // 5. Structure and enrich queue items
      const enrichedQueue = dayAppointments.map((apt) => {
        const p = apt.patient || {};
        let age = null;
        if (p.dateOfBirth) {
          const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
          age = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
        }

        const isUrgent =
          (apt.reason || '').toLowerCase().includes('emergency') ||
          (apt.reason || '').toLowerCase().includes('urgent') ||
          (apt.reason || '').toLowerCase().includes('severe');

        const tokenNumber = tokenMap.get(String(apt._id)) || 'T-01';

        // Check if eligible to start consultation
        const canStart = ['Waiting', 'Checked In', 'Confirmed', 'Pending'].includes(apt.status);
        const isInProgress = ['In-Progress', 'Consulting'].includes(apt.status);
        const isCompleted = apt.status === 'Completed';

        return {
          id: apt._id,
          tokenNumber,
          patientMongoId: p._id || null,
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientGender: p.gender || '—',
          patientAge: age !== null ? `${age} yrs` : '—',
          patientPhone: p.phone || '—',
          patientBloodGroup: p.bloodGroup || '—',
          appointmentDate: apt.appointmentDate,
          appointmentTime: apt.appointmentTime || '—',
          department: apt.department || req.user.department || 'General Medicine',
          reason: apt.reason || 'General Consultation',
          notes: apt.notes || '',
          status: apt.status || 'Confirmed',
          priority: isUrgent ? 'Urgent' : 'Normal',
          consultationFee: apt.consultationFee || 50,
          canStart,
          isInProgress,
          isCompleted,
        };
      });

      // 6. Sort queue according to clinical workflow rules:
      // Priority 1: In-Progress (currently in consultation)
      // Priority 2: Waiting / Checked In with Urgent priority
      // Priority 3: Waiting / Checked In with Normal priority
      // Priority 4: Confirmed / Scheduled (upcoming)
      // Priority 5: Completed
      // Priority 6: Cancelled
      const getPriorityRank = (item) => {
        if (item.isInProgress) return 1;
        if (['Waiting', 'Checked In'].includes(item.status)) {
          return item.priority === 'Urgent' ? 2 : 3;
        }
        if (['Confirmed', 'Pending', 'Rescheduled'].includes(item.status)) return 4;
        if (item.status === 'Completed') return 5;
        return 6;
      };

      enrichedQueue.sort((a, b) => {
        const rankA = getPriorityRank(a);
        const rankB = getPriorityRank(b);
        if (rankA !== rankB) return rankA - rankB;
        return (a.appointmentTime || '').localeCompare(b.appointmentTime || '');
      });

      // 7. Apply filtering
      let filtered = enrichedQueue;

      // Status filter
      if (status && status !== 'all') {
        const norm = status.toLowerCase();
        if (norm === 'waiting') {
          filtered = filtered.filter((item) => ['Waiting', 'Checked In'].includes(item.status));
        } else if (norm === 'in-progress' || norm === 'serving' || norm === 'consulting') {
          filtered = filtered.filter((item) => ['In-Progress', 'Consulting'].includes(item.status));
        } else if (norm === 'completed') {
          filtered = filtered.filter((item) => item.status === 'Completed');
        } else if (norm === 'scheduled' || norm === 'confirmed') {
          filtered = filtered.filter((item) => ['Pending', 'Confirmed', 'Rescheduled'].includes(item.status));
        } else if (norm === 'cancelled') {
          filtered = filtered.filter((item) => ['Cancelled', 'No Show'].includes(item.status));
        }
      } else {
        // 'all' excludes cancelled appointments unless explicitly requested
        filtered = filtered.filter((item) => !['Cancelled', 'No Show'].includes(item.status));
      }

      // Priority filter
      if (priority && priority !== 'all') {
        filtered = filtered.filter(
          (item) => item.priority.toLowerCase() === priority.toLowerCase()
        );
      }

      // Text search (patient name, patientId, phone, reason, token)
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        filtered = filtered.filter((item) => {
          return (
            item.patientName.toLowerCase().includes(q) ||
            item.patientId.toLowerCase().includes(q) ||
            item.patientPhone.includes(q) ||
            item.tokenNumber.toLowerCase().includes(q) ||
            item.reason.toLowerCase().includes(q)
          );
        });
      }

      // 8. Pagination
      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const limitNum = Math.max(parseInt(limit, 10) || 20, 1);
      const totalFiltered = filtered.length;
      const totalPages = Math.ceil(totalFiltered / limitNum) || 1;
      const paginatedQueue = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return ApiResponse.success(res, 'Doctor patient queue retrieved', {
        queue: paginatedQueue,
        summary: {
          total: totalInQueue,
          waiting: waitingCount,
          inProgress: inProgressCount,
          completed: completedCount,
          scheduled: scheduledCount,
          cancelled: cancelledCount,
          urgent: urgentCount,
        },
        nowServing,
        pagination: {
          total: totalFiltered,
          page: pageNum,
          limit: limitNum,
          pages: totalPages,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor patient queue:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/appointments
   * Filterable appointment list strictly for the authenticated doctor
   * Supports date, search, status, sort, pagination, and mutually exclusive summary counts
   */
  async getAppointments(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        status = 'all',
        date,
        search = '',
        page = 1,
        limit = 20,
        sort = 'time_asc',
      } = req.query;

      const { hospitalScope, timezone } = await this.resolveDoctorScope(req);
      const query = { doctor: doctorId, ...hospitalScope };

      // Date filtering in hospital timezone (Asia/Kolkata)
      let dateFilter = null;
      if (date && date !== 'all') {
        const { startOfDay: dStart, endOfDay: dEnd } = this.getDateRangeInTimezone(date, timezone);
        dateFilter = { $gte: dStart, $lte: dEnd };
        query.appointmentDate = dateFilter;
      }

      // Status filtering
      if (status && status !== 'all') {
        const normStatus = status.toLowerCase();
        if (normStatus === 'confirmed' || normStatus === 'scheduled') {
          query.status = { $in: ['Pending', 'Confirmed', 'Rescheduled'] };
        } else if (normStatus === 'waiting') {
          query.status = { $in: ['Waiting', 'Checked In'] };
        } else if (normStatus === 'in-progress' || normStatus === 'inprogress') {
          query.status = { $in: ['In-Progress', 'Consulting'] };
        } else if (normStatus === 'completed') {
          query.status = 'Completed';
        } else if (normStatus === 'cancelled') {
          query.status = { $in: ['Cancelled', 'No Show'] };
        } else {
          query.status = status;
        }
      }

      // Search filtering by patient name, patientId, phone, or appointment reason
      if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        const matchedPatients = await User.find({
          roleName: 'PATIENT',
          $or: [
            { firstName: searchRegex },
            { lastName: searchRegex },
            { patientId: searchRegex },
            { phone: searchRegex },
          ],
        }).select('_id');
        const matchedPatientIds = matchedPatients.map((p) => p._id);

        query.$or = [
          { reason: searchRegex },
          { notes: searchRegex },
          { patient: { $in: matchedPatientIds } },
        ];
      }

      // Sorting
      let sortObj = { appointmentTime: 1 };
      if (sort === 'time_desc') sortObj = { appointmentTime: -1 };
      else if (sort === 'date_desc') sortObj = { appointmentDate: -1, appointmentTime: 1 };
      else if (sort === 'date_asc') sortObj = { appointmentDate: 1, appointmentTime: 1 };

      const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
      const [appointments, total] = await Promise.all([
        Appointment.find(query)
          .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup')
          .sort(sortObj)
          .skip(skip)
          .limit(parseInt(limit, 10))
          .lean(),
        Appointment.countDocuments(query),
      ]);

      // Summary counts for the selected date scope (mutually exclusive)
      const baseScopeQuery = { doctor: doctorId, ...hospitalScope };
      if (dateFilter) {
        baseScopeQuery.appointmentDate = dateFilter;
      }

      const allScoped = await Appointment.find(baseScopeQuery).select('status').lean();
      const summary = {
        total: allScoped.length,
        confirmed: allScoped.filter((a) => ['Pending', 'Confirmed', 'Rescheduled'].includes(a.status)).length,
        waiting: allScoped.filter((a) => ['Waiting', 'Checked In'].includes(a.status)).length,
        inProgress: allScoped.filter((a) => ['In-Progress', 'Consulting'].includes(a.status)).length,
        completed: allScoped.filter((a) => ['Completed', 'Checked Out'].includes(a.status)).length,
        cancelled: allScoped.filter((a) => ['Cancelled', 'No Show'].includes(a.status)).length,
      };

      const formatted = appointments.map((apt, index) => {
        const p = apt.patient || {};
        let age = null;
        if (p.dateOfBirth) {
          const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
          age = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
        }

        const isUrgent =
          (apt.reason || '').toLowerCase().includes('emergency') ||
          (apt.reason || '').toLowerCase().includes('urgent') ||
          (apt.reason || '').toLowerCase().includes('severe');

        return {
          id: apt._id,
          tokenNumber: `T-${String(skip + index + 1).padStart(2, '0')}`,
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientMongoId: p._id || null,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientPhone: p.phone || '—',
          patientGender: p.gender || '—',
          patientAge: age !== null ? `${age} yrs` : '—',
          patientBloodGroup: p.bloodGroup || '—',
          appointmentDate: apt.appointmentDate,
          appointmentTime: apt.appointmentTime || '—',
          department: apt.department || 'General Medicine',
          reason: apt.reason || 'General Consultation',
          notes: apt.notes || '',
          cancellationReason: apt.cancellationReason || '',
          status: apt.status || 'Confirmed',
          priority: isUrgent ? 'Urgent' : 'Normal',
          consultationFee: apt.consultationFee || 50,
        };
      });

      return ApiResponse.success(res, 'Appointments retrieved', {
        appointments: formatted,
        summary,
        pagination: {
          total,
          page: parseInt(page, 10),
          limit: parseInt(limit, 10),
          pages: Math.ceil(total / parseInt(limit, 10)) || 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor appointments:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/appointments/:id
   * Single appointment metadata & linked consultation details
   */
  async getAppointmentById(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const apt = await Appointment.findOne({ _id: id, doctor: doctorId })
        .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup address')
        .lean();

      if (!apt) {
        throw new ApiError(404, 'Appointment not found or not assigned to this doctor.');
      }

      const consultation = await MedicalRecord.findOne({ appointment: id, doctor: doctorId }).lean();

      const p = apt.patient || {};
      let age = null;
      if (p.dateOfBirth) {
        const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
        age = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
      }

      return ApiResponse.success(res, 'Appointment details retrieved', {
        appointment: {
          id: apt._id,
          appointmentDate: apt.appointmentDate,
          appointmentTime: apt.appointmentTime,
          department: apt.department,
          reason: apt.reason,
          notes: apt.notes,
          status: apt.status,
          consultationFee: apt.consultationFee || 50,
          cancellationReason: apt.cancellationReason || '',
          patient: {
            id: p._id,
            patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
            name: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
            phone: p.phone || '—',
            gender: p.gender || '—',
            age: age !== null ? `${age} yrs` : '—',
            bloodGroup: p.bloodGroup || '—',
            address: p.address || null,
          },
          consultation: consultation
            ? {
                id: consultation._id,
                diagnosis: consultation.diagnosis,
                consultationDate: consultation.consultationDate,
                treatment: consultation.treatment,
                clinicalNotes: consultation.clinicalNotes,
                vitals: consultation.vitals,
              }
            : null,
        },
      });
    } catch (error) {
      logger.error('Error fetching appointment details:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/appointments/:id/status
   * Update appointment queue status (e.g. 'In-Progress', 'Completed')
   * Strictly verifies:
   * - Status transitions follow real clinical workflow
   * - Duplicate active consultations are prevented
   * - Audit logging is preserved
   */
  async updateAppointmentStatus(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { status } = req.body;

      const allowedStatuses = [
        'Pending',
        'Confirmed',
        'Waiting',
        'Checked In',
        'In-Progress',
        'Completed',
        'Cancelled',
        'Rescheduled',
      ];

      if (!status || !allowedStatuses.includes(status)) {
        throw new ApiError(400, `Invalid status. Allowed values: ${allowedStatuses.join(', ')}`);
      }

      const appointment = await Appointment.findOne({ _id: id, doctor: doctorId }).populate('patient', 'firstName lastName patientId');
      if (!appointment) {
        throw new ApiError(404, 'Appointment not found or not assigned to this doctor.');
      }

      if (appointment.status === 'Cancelled' && status !== 'Cancelled') {
        throw new ApiError(400, 'Cannot change status of a cancelled appointment.');
      }
      if (appointment.status === 'Completed' && status !== 'Completed') {
        throw new ApiError(400, 'Cannot alter status of a completed appointment.');
      }

      // Prevent starting a consultation on a cancelled appointment
      if (status === 'In-Progress' && ['Cancelled', 'No Show'].includes(appointment.status)) {
        throw new ApiError(400, 'Cannot start consultation for a cancelled appointment.');
      }

      // PREVENT DUPLICATE ACTIVE CONSULTATIONS
      // If setting an appointment to In-Progress, ensure no other appointment is currently In-Progress
      if (['In-Progress', 'Consulting'].includes(status) && !['In-Progress', 'Consulting'].includes(appointment.status)) {
        const activeConsultation = await Appointment.findOne({
          doctor: doctorId,
          _id: { $ne: id },
          status: { $in: ['In-Progress', 'Consulting'] },
        }).populate('patient', 'firstName lastName');

        if (activeConsultation) {
          const activePatientName = activeConsultation.patient
            ? `${activeConsultation.patient.firstName} ${activeConsultation.patient.lastName}`.trim()
            : 'another patient';
          throw new ApiError(
            409,
            `You already have an active consultation in progress with ${activePatientName}. Please complete or conclude that consultation before starting a new one.`
          );
        }
      }

      const prevStatus = appointment.status;
      appointment.status = status;
      await appointment.save();

      // Audit log for clinical status change
      try {
        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'APPOINTMENT_STATUS_UPDATE',
          module: 'doctor',
          resourceId: String(appointment._id),
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
          status: 'SUCCESS',
          details: {
            previousStatus: prevStatus,
            newStatus: status,
            patientId: appointment.patient?._id,
          },
        });
      } catch (logErr) {
        logger.warn('Failed to write audit log for appointment status update:', logErr);
      }

      return ApiResponse.success(res, `Appointment status updated to ${status}`, {
        id: appointment._id,
        status: appointment.status,
      });
    } catch (error) {
      logger.error('Error updating appointment status by doctor:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/appointments/:id/cancel
   * Cancel appointment with reason
   */
  /**
   * PATCH /api/v1/doctor/appointments/:id/confirm
   * Attending doctor confirms pending appointment
   */
  async confirmAppointment(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const appointment = await Appointment.findOne({ _id: id, doctor: doctorId }).populate('patient', 'firstName lastName patientId');
      if (!appointment) {
        throw new ApiError(404, 'Appointment not found or not assigned to this doctor.');
      }

      if (['Completed', 'Cancelled'].includes(appointment.status)) {
        throw new ApiError(400, `Cannot confirm an appointment with status '${appointment.status}'.`);
      }

      appointment.status = 'Confirmed';
      await appointment.save();

      // Notify patient
      if (appointment.patient) {
        const formattedDate = new Date(appointment.appointmentDate).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        await Notification.create({
          recipient: appointment.patient._id,
          title: 'Appointment Confirmed',
          message: `Dr. ${req.user.firstName} ${req.user.lastName || ''} has confirmed your appointment on ${formattedDate} at ${appointment.appointmentTime}.`,
          type: 'appointment',
          module: 'doctor',
          priority: 'medium',
          relatedId: appointment._id,
        }).catch((e) => logger.warn('Appointment confirm notification failed:', e));
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'CONFIRM_APPOINTMENT',
        module: 'doctor',
        resourceId: String(appointment._id),
        details: { date: appointment.appointmentDate, time: appointment.appointmentTime },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Appointment confirmed successfully', {
        id: appointment._id,
        status: appointment.status,
      });
    } catch (error) {
      logger.error('Error confirming appointment by doctor:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/appointments/:id/cancel
   * Cancel appointment with verified reason, patient notification, and audit log
   */
  async cancelAppointment(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { reason = '' } = req.body;

      const appointment = await Appointment.findOne({ _id: id, doctor: doctorId }).populate('patient', 'firstName lastName patientId');
      if (!appointment) {
        throw new ApiError(404, 'Appointment not found or not assigned to this doctor.');
      }

      if (appointment.status === 'Completed') {
        throw new ApiError(400, 'Cannot cancel an appointment that has already been completed.');
      }
      if (appointment.status === 'In-Progress') {
        throw new ApiError(400, 'Cannot cancel an active consultation. Please complete consultation notes or discharge.');
      }
      if (appointment.status === 'Cancelled') {
        throw new ApiError(400, 'Appointment is already cancelled.');
      }

      appointment.status = 'Cancelled';
      appointment.cancellationReason = reason.trim() || 'Cancelled by attending physician';
      await appointment.save();

      // Notify Patient
      if (appointment.patient) {
        const formattedDate = new Date(appointment.appointmentDate).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        await Notification.create({
          recipient: appointment.patient._id,
          title: 'Appointment Cancelled',
          message: `Your appointment with Dr. ${req.user.firstName} ${req.user.lastName || ''} on ${formattedDate} at ${appointment.appointmentTime} has been cancelled. Reason: ${appointment.cancellationReason}`,
          type: 'appointment',
          module: 'doctor',
          priority: 'high',
          relatedId: appointment._id,
        }).catch((e) => logger.warn('Appointment cancel notification failed:', e));
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'CANCEL_APPOINTMENT',
        module: 'doctor',
        resourceId: String(appointment._id),
        details: { reason: appointment.cancellationReason, date: appointment.appointmentDate, time: appointment.appointmentTime },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Appointment cancelled successfully', {
        id: appointment._id,
        status: appointment.status,
        cancellationReason: appointment.cancellationReason,
      });
    } catch (error) {
      logger.error('Error cancelling appointment by doctor:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/appointments/:id/reschedule
   * Reschedule appointment with multi-layer conflict prevention:
   * - Validates doctor availability (working days)
   * - Validates doctor blocked periods/leave
   * - Validates hospital holidays and operating hours
   * - Prevents double booking on the same slot
   * - Creates patient notification and audit log
   */
  async rescheduleAppointment(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { newDate, newTime, reason = '' } = req.body;

      if (!newDate || !newTime) {
        throw new ApiError(400, 'New appointment date and time are required.');
      }

      const appointment = await Appointment.findOne({ _id: id, doctor: doctorId }).populate('patient', 'firstName lastName patientId');
      if (!appointment) {
        throw new ApiError(404, 'Appointment not found or not assigned to this doctor.');
      }

      if (appointment.status === 'Completed') {
        throw new ApiError(400, 'Cannot reschedule an appointment that has already been completed.');
      }
      if (appointment.status === 'Cancelled') {
        throw new ApiError(400, 'Cannot reschedule a cancelled appointment.');
      }

      let targetDate;
      if (typeof newDate === 'string' && newDate.includes('-')) {
        const parts = newDate.split('T')[0].split('-').map(Number);
        targetDate = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      } else {
        const parsed = new Date(newDate);
        targetDate = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
      }

      if (isNaN(targetDate.getTime())) {
        throw new ApiError(400, 'Invalid appointment date format.');
      }

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const targetDayName = dayNames[targetDate.getDay()];
      const targetDateStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;
      const cleanTime = newTime.trim();

      // Retrieve doctor's current availability configuration
      const doctorUser = await User.findById(doctorId).select('availableDays availableTimeSlots blockedDates hospital hospitalId');
      if (doctorUser) {
        // 1. Check working days
        if (Array.isArray(doctorUser.availableDays) && doctorUser.availableDays.length > 0) {
          if (!doctorUser.availableDays.includes(targetDayName)) {
            throw new ApiError(400, `Doctor is not scheduled to work on ${targetDayName}s.`);
          }
        }

        // 2. Check doctor blocked dates / leave
        const isBlocked = (doctorUser.blockedDates || []).find((b) => b.date === targetDateStr);
        if (isBlocked) {
          throw new ApiError(400, `Cannot reschedule: Doctor has blocked ${targetDateStr} (${isBlocked.reason || 'Unavailable'}).`);
        }

        // 2b. Check approved leave
        const doctorLeave = await Leave.findOne({
          doctor: doctorId,
          status: 'Approved',
          startDate: { $lte: targetDate },
          endDate: { $gte: targetDate },
        });
        if (doctorLeave) {
          throw new ApiError(400, `Cannot reschedule: Doctor is on approved ${doctorLeave.leaveType} on ${targetDateStr}.`);
        }
      }

      // 3. Check hospital holidays & operating hours
      const hospitalSetting = await HospitalSetting.findOne({
        ...(doctorUser?.hospital ? { _id: doctorUser.hospital } : {}),
      }).lean();

      if (hospitalSetting) {
        const holiday = (hospitalSetting.holidays || []).find((h) => h.date === targetDateStr);
        if (holiday) {
          throw new ApiError(400, `Cannot reschedule: Hospital is closed on ${targetDateStr} for ${holiday.name}.`);
        }

        const opHour = (hospitalSetting.operatingHours || []).find((o) => o.day === targetDayName);
        if (opHour && opHour.isClosed) {
          throw new ApiError(400, `Cannot reschedule: Hospital OPD is closed on ${targetDayName}s.`);
        }
      }

      // 4. Concurrency & Conflict check: Prevent double booking on same slot for this doctor
      const dayStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
      const dayEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);

      const existingSlot = await Appointment.findOne({
        doctor: doctorId,
        _id: { $ne: id },
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        appointmentTime: cleanTime,
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'In-Progress'] },
      });

      if (existingSlot) {
        throw new ApiError(409, `The slot ${cleanTime} on ${targetDateStr} is already booked. Please choose another time.`);
      }

      const prevDate = appointment.appointmentDate;
      const prevTime = appointment.appointmentTime;
      appointment.appointmentDate = targetDate;
      appointment.appointmentTime = cleanTime;
      appointment.status = 'Rescheduled';

      const prevDateStr = new Date(prevDate).toISOString().split('T')[0];
      const rescheduleNote = `Rescheduled from ${prevDateStr} ${prevTime} to ${targetDateStr} ${cleanTime}.${reason.trim() ? ` Reason: ${reason.trim()}` : ''}`;
      appointment.notes = appointment.notes ? `${appointment.notes}\n${rescheduleNote}` : rescheduleNote;
      await appointment.save();

      // Notify Patient
      if (appointment.patient) {
        const formattedDate = targetDate.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        await Notification.create({
          recipient: appointment.patient._id,
          title: 'Appointment Rescheduled',
          message: `Your appointment with Dr. ${req.user.firstName} ${req.user.lastName || ''} has been rescheduled to ${formattedDate} at ${cleanTime}.${reason.trim() ? ` Reason: ${reason.trim()}` : ''}`,
          type: 'appointment',
          module: 'doctor',
          priority: 'medium',
          relatedId: appointment._id,
        }).catch((e) => logger.warn('Appointment reschedule notification failed:', e));
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'RESCHEDULE_APPOINTMENT',
        module: 'doctor',
        resourceId: String(appointment._id),
        details: { oldDate: prevDateStr, oldTime: prevTime, newDate: targetDateStr, newTime: cleanTime, reason: reason.trim() },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Appointment rescheduled successfully', {
        id: appointment._id,
        appointmentDate: appointment.appointmentDate,
        appointmentTime: appointment.appointmentTime,
        status: appointment.status,
      });
    } catch (error) {
      logger.error('Error rescheduling appointment by doctor:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/schedule
   * Comprehensive doctor schedule calendar data:
   * - Derived strictly from real database records (Appointment, User, HospitalSetting)
   * - Supports view ('day', 'week', 'month', 'agenda') and date range filtering
   * - Includes booked appointments, available slots, blocked days, and hospital holidays
   * - Identifies waiting list entries for quick assignment
   */
  async getDoctorSchedule(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        view = 'week',
        date,
        startDate,
        endDate,
        status = 'all',
      } = req.query;

      // 1. Resolve date boundaries
      let rangeStart, rangeEnd;
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

      if (startDate && endDate) {
        const sParts = startDate.split('T')[0].split('-').map(Number);
        const eParts = endDate.split('T')[0].split('-').map(Number);
        rangeStart = new Date(sParts[0], sParts[1] - 1, sParts[2], 0, 0, 0, 0);
        rangeEnd = new Date(eParts[0], eParts[1] - 1, eParts[2], 23, 59, 59, 999);
      } else if (date) {
        const parts = date.split('T')[0].split('-').map(Number);
        const target = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);

        if (view === 'day') {
          rangeStart = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 0, 0, 0, 0);
          rangeEnd = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 23, 59, 59, 999);
        } else if (view === 'month') {
          rangeStart = new Date(target.getFullYear(), target.getMonth(), 1, 0, 0, 0, 0);
          rangeEnd = new Date(target.getFullYear(), target.getMonth() + 1, 0, 23, 59, 59, 999);
        } else {
          const dayOfWeek = target.getDay();
          const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
          rangeStart = new Date(target);
          rangeStart.setDate(target.getDate() + diffToMon);
          rangeStart.setHours(0, 0, 0, 0);

          rangeEnd = new Date(rangeStart);
          rangeEnd.setDate(rangeStart.getDate() + 6);
          rangeEnd.setHours(23, 59, 59, 999);
        }
      } else {
        const now = new Date();
        const dayOfWeek = now.getDay();
        const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        rangeStart = new Date(now);
        rangeStart.setDate(now.getDate() + diffToMon);
        rangeStart.setHours(0, 0, 0, 0);

        rangeEnd = new Date(rangeStart);
        rangeEnd.setDate(rangeStart.getDate() + 6);
        rangeEnd.setHours(23, 59, 59, 999);
      }

      // 2. Fetch Doctor's Availability Configuration & Profile
      const doctorUser = await User.findById(doctorId)
        .select('firstName lastName email department specialization availableDays availableTimeSlots workingHours slotDurationMinutes bufferTimeMinutes blockedDates hospital hospitalId')
        .lean();

      const availableDays = doctorUser?.availableDays?.length
        ? doctorUser.availableDays
        : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

      const availableTimeSlots = doctorUser?.availableTimeSlots?.length
        ? doctorUser.availableTimeSlots
        : ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM'];

      const workingHours = doctorUser?.workingHours || { start: '09:00 AM', end: '05:00 PM' };
      const slotDurationMinutes = doctorUser?.slotDurationMinutes || 30;
      const bufferTimeMinutes = doctorUser?.bufferTimeMinutes || 10;
      const blockedDates = doctorUser?.blockedDates || [];

      // 3. Fetch Hospital Settings (holidays and operating hours)
      const hospitalSetting = await HospitalSetting.findOne({
        ...(doctorUser?.hospital ? { _id: doctorUser.hospital } : {}),
      }).lean();

      const holidays = hospitalSetting?.holidays || [];
      const operatingHours = hospitalSetting?.operatingHours || [];

      // 4. Query Doctor's Appointments in Range
      const query = {
        doctor: doctorId,
        appointmentDate: { $gte: rangeStart, $lte: rangeEnd },
      };

      if (status && status !== 'all') {
        const norm = status.toLowerCase();
        if (norm === 'confirmed') {
          query.status = { $in: ['Pending', 'Confirmed', 'Rescheduled'] };
        } else if (norm === 'waiting') {
          query.status = { $in: ['Waiting', 'Checked In'] };
        } else if (norm === 'in-progress') {
          query.status = { $in: ['In-Progress', 'Consulting'] };
        } else if (norm === 'completed') {
          query.status = 'Completed';
        } else if (norm === 'cancelled') {
          query.status = { $in: ['Cancelled', 'No Show'] };
        }
      }

      const appointments = await Appointment.find(query)
        .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup')
        .sort({ appointmentDate: 1, appointmentTime: 1 })
        .lean();

      // 4b. Query Doctor's Leaves in Range
      const doctorLeaves = await Leave.find({
        doctor: doctorId,
        status: { $in: ['Pending', 'Approved'] },
        startDate: { $lte: rangeEnd },
        endDate: { $gte: rangeStart },
      }).lean();

      // Format appointment cards
      const formattedAppointments = appointments.map((apt, idx) => {
        const p = apt.patient || {};
        let age = null;
        if (p.dateOfBirth) {
          const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
          age = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
        }

        const aptDate = new Date(apt.appointmentDate);
        const dateStr = `${aptDate.getFullYear()}-${String(aptDate.getMonth() + 1).padStart(2, '0')}-${String(aptDate.getDate()).padStart(2, '0')}`;

        return {
          id: apt._id,
          tokenNumber: `T-${String(idx + 1).padStart(2, '0')}`,
          patientMongoId: p._id || null,
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientPhone: p.phone || '—',
          patientGender: p.gender || '—',
          patientAge: age !== null ? `${age} yrs` : '—',
          patientBloodGroup: p.bloodGroup || '—',
          appointmentDate: apt.appointmentDate,
          dateStr,
          appointmentTime: apt.appointmentTime || '—',
          department: apt.department || doctorUser?.department || 'General Medicine',
          appointmentType: apt.appointmentType || 'Consultation',
          reason: apt.reason || 'General Consultation',
          notes: apt.notes || '',
          cancellationReason: apt.cancellationReason || '',
          status: apt.status || 'Confirmed',
          priority: apt.priority || 'Normal',
          consultationFee: apt.consultationFee || 50,
        };
      });

      // 5. Build Day-by-Day Calendar breakdown
      const days = [];
      const curr = new Date(rangeStart);

      while (curr <= rangeEnd) {
        const dateStr = `${curr.getFullYear()}-${String(curr.getMonth() + 1).padStart(2, '0')}-${String(curr.getDate()).padStart(2, '0')}`;
        const dayName = dayNames[curr.getDay()];

        const isWorkingDay = availableDays.includes(dayName);
        const holiday = holidays.find((h) => h.date === dateStr);
        const blocked = blockedDates.find((b) => b.date === dateStr);
        const opHour = operatingHours.find((o) => o.day === dayName);
        const isHospitalClosed = opHour ? opHour.isClosed : false;

        const dayAppointments = formattedAppointments.filter((a) => a.dateStr === dateStr);
        const activeDayAppointments = dayAppointments.filter((a) =>
          !['Cancelled', 'No Show'].includes(a.status)
        );

        // Check active leave on this day
        const activeLeave = doctorLeaves.find((l) => {
          const lStart = `${l.startDate.getFullYear()}-${String(l.startDate.getMonth() + 1).padStart(2, '0')}-${String(l.startDate.getDate()).padStart(2, '0')}`;
          const lEnd = `${l.endDate.getFullYear()}-${String(l.endDate.getMonth() + 1).padStart(2, '0')}-${String(l.endDate.getDate()).padStart(2, '0')}`;
          return dateStr >= lStart && dateStr <= lEnd;
        });
        const isApprovedLeave = activeLeave?.status === 'Approved';
        const isPendingLeave = activeLeave?.status === 'Pending';

        // Slots calculation
        const slots = availableTimeSlots.map((time) => {
          const bookedApt = activeDayAppointments.find((a) => a.appointmentTime === time);
          let slotStatus = 'available';

          if (holiday) {
            slotStatus = 'holiday';
          } else if (isHospitalClosed) {
            slotStatus = 'hospital_closed';
          } else if (isApprovedLeave) {
            slotStatus = 'leave';
          } else if (blocked) {
            slotStatus = 'blocked';
          } else if (!isWorkingDay) {
            slotStatus = 'not_working';
          } else if (bookedApt) {
            slotStatus = 'booked';
          }

          return {
            time,
            status: slotStatus,
            isAvailable: slotStatus === 'available',
            appointment: bookedApt || null,
          };
        });

        const availableSlotsCount = slots.filter((s) => s.isAvailable).length;

        days.push({
          date: dateStr,
          dayName,
          displayDate: curr.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          isWorkingDay,
          isBlocked: Boolean(blocked || isApprovedLeave),
          blockedReason: isApprovedLeave ? `Approved Leave: ${activeLeave.leaveType}` : (blocked?.reason || ''),
          isLeave: Boolean(activeLeave),
          isApprovedLeave,
          isPendingLeave,
          leaveType: activeLeave ? activeLeave.leaveType : null,
          leaveId: activeLeave ? activeLeave.leaveId : null,
          leaveStatus: activeLeave ? activeLeave.status : null,
          isHoliday: Boolean(holiday),
          holidayName: holiday?.name || '',
          isHospitalClosed,
          appointmentsCount: activeDayAppointments.length,
          availableSlotsCount,
          slots,
          appointments: dayAppointments,
        });

        curr.setDate(curr.getDate() + 1);
      }

      // 6. Summary metrics
      const activeRangeAppointments = formattedAppointments.filter(
        (a) => !['Cancelled', 'No Show'].includes(a.status)
      );

      const waitingAppointments = formattedAppointments.filter((a) =>
        ['Waiting', 'Checked In'].includes(a.status)
      );

      const totalAvailableSlots = days.reduce((acc, d) => acc + d.availableSlotsCount, 0);
      const blockedDaysCount = days.filter((d) => d.isBlocked || d.isHoliday).length;

      const summary = {
        totalAppointments: formattedAppointments.length,
        activeAppointments: activeRangeAppointments.length,
        confirmed: formattedAppointments.filter((a) => ['Pending', 'Confirmed', 'Rescheduled'].includes(a.status)).length,
        waiting: waitingAppointments.length,
        inProgress: formattedAppointments.filter((a) => ['In-Progress', 'Consulting'].includes(a.status)).length,
        completed: formattedAppointments.filter((a) => a.status === 'Completed').length,
        cancelled: formattedAppointments.filter((a) => ['Cancelled', 'No Show'].includes(a.status)).length,
        availableSlots: totalAvailableSlots,
        blockedPeriods: blockedDaysCount,
      };

      return ApiResponse.success(res, 'Doctor schedule retrieved', {
        range: {
          startDate: rangeStart.toISOString().split('T')[0],
          endDate: rangeEnd.toISOString().split('T')[0],
          view,
        },
        doctor: {
          id: doctorId,
          name: `Dr. ${req.user.firstName} ${req.user.lastName || ''}`.trim(),
          department: doctorUser?.department || 'General Medicine',
          specialization: doctorUser?.specialization || 'Attending Physician',
        },
        summary,
        days,
        appointments: formattedAppointments,
        waitingList: waitingAppointments,
        doctorAvailability: {
          availableDays,
          availableTimeSlots,
          workingHours,
          slotDurationMinutes,
          bufferTimeMinutes,
          blockedDates,
        },
        hospitalHolidays: holidays,
        hospitalOperatingHours: operatingHours,
      });
    } catch (error) {
      logger.error('Error fetching doctor schedule:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/schedule/summary
   * Real summary metrics for doctor scheduling dashboard
   */
  async getScheduleSummary(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { todayStart, todayEnd } = this.getTodayRange();

      // Today's appointments count
      const todayAppointments = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: todayStart, $lte: todayEnd },
      }).select('status').lean();

      // Upcoming active appointments count
      const upcomingAppointmentsCount = await Appointment.countDocuments({
        doctor: doctorId,
        appointmentDate: { $gt: todayEnd },
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled'] },
      });

      // Doctor configuration
      const doctorUser = await User.findById(doctorId)
        .select('availableDays availableTimeSlots blockedDates')
        .lean();

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const todayDayName = dayNames[todayStart.getDay()];
      const todayStr = `${todayStart.getFullYear()}-${String(todayStart.getMonth() + 1).padStart(2, '0')}-${String(todayStart.getDate()).padStart(2, '0')}`;

      const isWorkingToday = (doctorUser?.availableDays || []).includes(todayDayName);
      const isBlockedToday = (doctorUser?.blockedDates || []).some((b) => b.date === todayStr);

      const bookedTodaySlotsCount = todayAppointments.filter((a) =>
        !['Cancelled', 'No Show'].includes(a.status)
      ).length;

      const totalTodaySlots = isWorkingToday && !isBlockedToday
        ? (doctorUser?.availableTimeSlots?.length || 6)
        : 0;

      const availableSlotsToday = Math.max(0, totalTodaySlots - bookedTodaySlotsCount);

      const summary = {
        todayTotal: todayAppointments.length,
        todayConfirmed: todayAppointments.filter((a) => ['Pending', 'Confirmed', 'Rescheduled'].includes(a.status)).length,
        todayWaiting: todayAppointments.filter((a) => ['Waiting', 'Checked In'].includes(a.status)).length,
        todayCompleted: todayAppointments.filter((a) => a.status === 'Completed').length,
        todayCancelled: todayAppointments.filter((a) => ['Cancelled', 'No Show'].includes(a.status)).length,
        upcomingAppointments: upcomingAppointmentsCount,
        availableSlotsToday,
        blockedDatesCount: (doctorUser?.blockedDates || []).length,
      };

      return ApiResponse.success(res, 'Schedule summary retrieved', summary);
    } catch (error) {
      logger.error('Error fetching schedule summary:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/schedule/availability
   * Retrieve doctor's weekly working schedule rules, consultation hours, and blocked dates
   */
  async getDoctorAvailability(req, res, next) {
    try {
      const doctorId = req.user._id;
      const doctorUser = await User.findById(doctorId)
        .select('availableDays availableTimeSlots workingHours slotDurationMinutes bufferTimeMinutes blockedDates hospital')
        .lean();

      const hospitalSetting = await HospitalSetting.findOne({
        ...(doctorUser?.hospital ? { _id: doctorUser.hospital } : {}),
      }).lean();

      return ApiResponse.success(res, 'Doctor availability retrieved', {
        availableDays: doctorUser?.availableDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        availableTimeSlots: doctorUser?.availableTimeSlots || ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM'],
        workingHours: doctorUser?.workingHours || { start: '09:00 AM', end: '05:00 PM' },
        slotDurationMinutes: doctorUser?.slotDurationMinutes || 30,
        bufferTimeMinutes: doctorUser?.bufferTimeMinutes || 10,
        blockedDates: doctorUser?.blockedDates || [],
        hospitalOperatingHours: hospitalSetting?.operatingHours || [],
        hospitalHolidays: hospitalSetting?.holidays || [],
      });
    } catch (error) {
      logger.error('Error fetching doctor availability:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/doctor/schedule/availability
   * Doctor configures weekly working days, consultation hours, slots & buffer time
   * Conflict prevention: Rejects changes if active booked appointments exist on removed days!
   */
  async updateDoctorAvailability(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        availableDays,
        availableTimeSlots,
        workingHours,
        slotDurationMinutes,
        bufferTimeMinutes,
      } = req.body;

      const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

      if (availableDays && (!Array.isArray(availableDays) || !availableDays.every((d) => validDays.includes(d)))) {
        throw new ApiError(400, 'Invalid working days specified.');
      }

      if (workingHours) {
        if (!workingHours.start || !workingHours.end) {
          throw new ApiError(400, 'Working hours must include start and end times.');
        }
        const startMin = parseTimeToMinutes(workingHours.start);
        const endMin = parseTimeToMinutes(workingHours.end);
        if (startMin >= endMin) {
          throw new ApiError(400, 'Working hours start time must be before end time.');
        }
      }

      if (slotDurationMinutes !== undefined) {
        const dur = Number(slotDurationMinutes);
        if (isNaN(dur) || dur < 10 || dur > 120) {
          throw new ApiError(400, 'Slot duration must be between 10 and 120 minutes.');
        }
      }

      const doctorUser = await User.findById(doctorId);
      if (!doctorUser) {
        throw new ApiError(404, 'Doctor account not found.');
      }

      // CONFLICT DETECTION:
      // If availableDays is being changed, check if any active future appointments exist on removed days
      if (Array.isArray(availableDays)) {
        const currentDays = doctorUser.availableDays || [];
        const removedDays = currentDays.filter((d) => !availableDays.includes(d));

        if (removedDays.length > 0) {
          const now = new Date();
          const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

          const futureAppointments = await Appointment.find({
            doctor: doctorId,
            appointmentDate: { $gte: todayStart },
            status: { $in: ['Pending', 'Confirmed', 'Rescheduled'] },
          }).populate('patient', 'firstName lastName patientId').lean();

          const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          const conflictingAppointments = futureAppointments.filter((a) => {
            const aptDay = dayNames[new Date(a.appointmentDate).getDay()];
            return removedDays.includes(aptDay);
          });

          if (conflictingAppointments.length > 0) {
            const sample = conflictingAppointments[0];
            const sampleDate = new Date(sample.appointmentDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            throw new ApiError(
              409,
              `Cannot remove ${removedDays.join(', ')} from working schedule: You have ${conflictingAppointments.length} upcoming active appointment(s) booked on these days (e.g. ${sample.patient?.firstName || 'Patient'} on ${sampleDate}). Please reschedule or cancel them first.`
            );
          }
        }
        doctorUser.availableDays = availableDays;
      }

      if (Array.isArray(availableTimeSlots)) {
        doctorUser.availableTimeSlots = availableTimeSlots;
      }
      if (workingHours) {
        doctorUser.workingHours = workingHours;
      }
      if (slotDurationMinutes !== undefined) {
        doctorUser.slotDurationMinutes = Number(slotDurationMinutes);
      }
      if (bufferTimeMinutes !== undefined) {
        doctorUser.bufferTimeMinutes = Number(bufferTimeMinutes);
      }

      await doctorUser.save();

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'UPDATE_DOCTOR_AVAILABILITY',
        module: 'doctor',
        resourceId: String(doctorUser._id),
        details: {
          availableDays: doctorUser.availableDays,
          workingHours: doctorUser.workingHours,
          slotDurationMinutes: doctorUser.slotDurationMinutes,
        },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Doctor availability rules updated successfully', {
        availableDays: doctorUser.availableDays,
        availableTimeSlots: doctorUser.availableTimeSlots,
        workingHours: doctorUser.workingHours,
        slotDurationMinutes: doctorUser.slotDurationMinutes,
        bufferTimeMinutes: doctorUser.bufferTimeMinutes,
        blockedDates: doctorUser.blockedDates,
      });
    } catch (error) {
      logger.error('Error updating doctor availability:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/schedule/block-date
   * Block a specific date (leave, conference, emergency absence)
   * Prevents blocking if active appointments already exist on that date!
   */
  async blockScheduleDate(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { date, reason = 'Doctor unavailable' } = req.body;

      if (!date || typeof date !== 'string' || !date.includes('-')) {
        throw new ApiError(400, 'Valid date string (YYYY-MM-DD) is required.');
      }

      const parts = date.split('T')[0].split('-').map(Number);
      const targetDate = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      if (isNaN(targetDate.getTime())) {
        throw new ApiError(400, 'Invalid date format.');
      }

      const dateStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;

      const doctorUser = await User.findById(doctorId);
      if (!doctorUser) {
        throw new ApiError(404, 'Doctor account not found.');
      }

      // Check if already blocked
      if ((doctorUser.blockedDates || []).some((b) => b.date === dateStr)) {
        throw new ApiError(400, `Date ${dateStr} is already blocked.`);
      }

      // CONFLICT PREVENTION: Check if active appointments exist on this date
      const dayStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
      const dayEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);

      const existingAppointments = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'In-Progress', 'Waiting', 'Checked In'] },
      }).populate('patient', 'firstName lastName patientId').lean();

      if (existingAppointments.length > 0) {
        throw new ApiError(
          409,
          `Cannot block date ${dateStr}: There are ${existingAppointments.length} active appointment(s) scheduled for this day. Please reschedule or cancel existing appointments first.`
        );
      }

      doctorUser.blockedDates.push({
        date: dateStr,
        reason: reason.trim() || 'Doctor unavailable',
        createdAt: new Date(),
      });

      await doctorUser.save();

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'BLOCK_DOCTOR_SCHEDULE_DATE',
        module: 'doctor',
        resourceId: String(doctorUser._id),
        details: { date: dateStr, reason: reason.trim() },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, `Date ${dateStr} blocked successfully`, {
        blockedDates: doctorUser.blockedDates,
      });
    } catch (error) {
      logger.error('Error blocking doctor schedule date:', error);
      next(error);
    }
  }

  /**
   * DELETE /api/v1/doctor/schedule/block-date/:date
   * Unblock previously blocked date
   */
  async unblockScheduleDate(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { date } = req.params;

      if (!date) {
        throw new ApiError(400, 'Date parameter is required.');
      }

      const doctorUser = await User.findById(doctorId);
      if (!doctorUser) {
        throw new ApiError(404, 'Doctor account not found.');
      }

      const dateStr = date.split('T')[0];
      const initialCount = doctorUser.blockedDates.length;
      doctorUser.blockedDates = doctorUser.blockedDates.filter((b) => b.date !== dateStr);

      if (doctorUser.blockedDates.length === initialCount) {
        throw new ApiError(404, `No blocked record found for date ${dateStr}.`);
      }

      await doctorUser.save();

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'UNBLOCK_DOCTOR_SCHEDULE_DATE',
        module: 'doctor',
        resourceId: String(doctorUser._id),
        details: { date: dateStr },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, `Date ${dateStr} unblocked successfully`, {
        blockedDates: doctorUser.blockedDates,
      });
    } catch (error) {
      logger.error('Error unblocking doctor schedule date:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/schedule/available-slots
   * Retrieve available consultation slots for a specific date
   * Verifies working day, doctor blocked dates, hospital holidays, and existing bookings
   */
  async getAvailableSlots(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { date } = req.query;

      if (!date) {
        throw new ApiError(400, 'Date query parameter (YYYY-MM-DD) is required.');
      }

      const parts = date.split('T')[0].split('-').map(Number);
      const targetDate = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      if (isNaN(targetDate.getTime())) {
        throw new ApiError(400, 'Invalid date format.');
      }

      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const targetDayName = dayNames[targetDate.getDay()];
      const targetDateStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}-${String(targetDate.getDate()).padStart(2, '0')}`;

      const doctorUser = await User.findById(doctorId)
        .select('availableDays availableTimeSlots workingHours slotDurationMinutes blockedDates hospital')
        .lean();

      const availableDays = doctorUser?.availableDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      const availableTimeSlots = doctorUser?.availableTimeSlots || ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM'];
      const blockedDates = doctorUser?.blockedDates || [];

      // Check Doctor working day
      const isWorkingDay = availableDays.includes(targetDayName);

      // Check Doctor blocked date
      const blocked = blockedDates.find((b) => b.date === targetDateStr);

      // Check Hospital Holidays & Operating Hours
      const hospitalSetting = await HospitalSetting.findOne({
        ...(doctorUser?.hospital ? { _id: doctorUser.hospital } : {}),
      }).lean();

      const holiday = (hospitalSetting?.holidays || []).find((h) => h.date === targetDateStr);
      const opHour = (hospitalSetting?.operatingHours || []).find((o) => o.day === targetDayName);
      const isHospitalClosed = opHour ? opHour.isClosed : false;

      // Find active appointments on this day
      const dayStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
      const dayEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);

      const bookedAppointments = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: dayStart, $lte: dayEnd },
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'In-Progress', 'Waiting', 'Checked In'] },
      }).select('appointmentTime status patient').populate('patient', 'firstName lastName patientId').lean();

      // Check Approved Leave
      const approvedLeave = await Leave.findOne({
        doctor: doctorId,
        status: 'Approved',
        startDate: { $lte: dayEnd },
        endDate: { $gte: dayStart },
      }).lean();

      const slots = availableTimeSlots.map((time) => {
        const booked = bookedAppointments.find((a) => a.appointmentTime === time);
        let status = 'available';

        if (holiday) {
          status = 'holiday';
        } else if (isHospitalClosed) {
          status = 'hospital_closed';
        } else if (approvedLeave) {
          status = 'leave';
        } else if (blocked) {
          status = 'blocked';
        } else if (!isWorkingDay) {
          status = 'not_working';
        } else if (booked) {
          status = 'booked';
        }

        return {
          time,
          status,
          isAvailable: status === 'available',
          appointmentId: booked?._id || null,
          patientName: booked?.patient ? `${booked.patient.firstName} ${booked.patient.lastName || ''}`.trim() : null,
        };
      });

      return ApiResponse.success(res, 'Available slots retrieved', {
        date: targetDateStr,
        dayName: targetDayName,
        isWorkingDay,
        isBlocked: Boolean(blocked),
        blockedReason: blocked?.reason || '',
        isHoliday: Boolean(holiday),
        holidayName: holiday?.name || '',
        isHospitalClosed,
        availableSlotsCount: slots.filter((s) => s.isAvailable).length,
        slots,
      });
    } catch (error) {
      logger.error('Error fetching available slots:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/patients
   * List authorized patients assigned to or seen by the authenticated doctor.
   * Features:
   * - Scoped strictly to authenticated doctor (req.user._id)
   * - Real summary metrics (Total Assigned, Active, Inactive, Recent Visits in last 7 days)
   * - Patient search (name, patientId, phone)
   * - Status filtering (all, active, inactive)
   * - Sorting (lastVisit, name, patientId)
   * - Real last visit & next follow-up dates
   * - Server-side pagination
   */
  async getPatients(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        search = '',
        status = 'all',
        sortBy = 'lastVisit',
        sortOrder = 'desc',
        page = 1,
        limit = 10,
      } = req.query;

      // 1. Identify all distinct patients assigned to / seen by this doctor
      const [appointmentPatientIds, consultationPatientIds] = await Promise.all([
        Appointment.distinct('patient', { doctor: doctorId }),
        MedicalRecord.distinct('patient', { doctor: doctorId }),
      ]);

      const assignedPatientObjectIds = [...new Set([
        ...appointmentPatientIds.map(String),
        ...consultationPatientIds.map(String),
      ])]
        .filter(Boolean)
        .map((id) => new mongoose.Types.ObjectId(id));

      if (assignedPatientObjectIds.length === 0) {
        return ApiResponse.success(res, 'Assigned patients retrieved', {
          patients: [],
          summary: {
            total: 0,
            active: 0,
            inactive: 0,
            recentVisits: 0,
          },
          pagination: {
            total: 0,
            page: parseInt(page, 10),
            limit: parseInt(limit, 10),
            pages: 1,
          },
        });
      }

      // 2. Calculate Real Doctor Summary Metrics
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [allAssignedPatients, recentVisitsCount] = await Promise.all([
        User.find({
          _id: { $in: assignedPatientObjectIds },
          roleName: 'PATIENT',
        }).select('_id status isActive').lean(),
        MedicalRecord.countDocuments({
          doctor: doctorId,
          consultationDate: { $gte: sevenDaysAgo },
        }),
      ]);

      const totalAssigned = allAssignedPatients.length;
      const activeCount = allAssignedPatients.filter(
        (p) => (p.status === 'active' || !p.status) && p.isActive !== false
      ).length;
      const inactiveCount = allAssignedPatients.filter(
        (p) => p.status === 'inactive' || p.status === 'suspended' || p.isActive === false
      ).length;

      const summary = {
        total: totalAssigned,
        active: activeCount,
        inactive: inactiveCount,
        recentVisits: recentVisitsCount,
      };

      // 3. Build Patient Filter Query
      const query = {
        _id: { $in: assignedPatientObjectIds },
        roleName: 'PATIENT',
      };

      // Status filter
      if (status && status !== 'all') {
        const normStatus = status.toLowerCase();
        if (normStatus === 'active') {
          query.$or = [
            { status: 'active', isActive: { $ne: false } },
            { status: { $exists: false }, isActive: { $ne: false } },
          ];
        } else if (normStatus === 'inactive') {
          query.$or = [
            { status: { $in: ['inactive', 'suspended', 'rejected'] } },
            { isActive: false },
          ];
        }
      }

      // Search filter (patient name, patientId, phone)
      if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        query.$and = query.$and || [];
        query.$and.push({
          $or: [
            { firstName: searchRegex },
            { lastName: searchRegex },
            { patientId: searchRegex },
            { phone: searchRegex },
          ],
        });
      }

      // 4. Fetch Last Visit & Next Follow-Up aggregation for all scoped patients
      const [lastVisitsAgg, lastCompletedAptAgg, upcomingFollowUpsAgg, upcomingAppointmentsAgg] = await Promise.all([
        MedicalRecord.aggregate([
          { $match: { doctor: doctorId, patient: { $in: assignedPatientObjectIds } } },
          { $sort: { consultationDate: -1 } },
          {
            $group: {
              _id: '$patient',
              lastVisitDate: { $first: '$consultationDate' },
              diagnosis: { $first: '$diagnosis' },
              followUpDate: { $first: '$followUpDate' },
            },
          },
        ]),
        Appointment.aggregate([
          { $match: { doctor: doctorId, patient: { $in: assignedPatientObjectIds }, status: 'Completed' } },
          { $sort: { appointmentDate: -1 } },
          {
            $group: {
              _id: '$patient',
              lastAptDate: { $first: '$appointmentDate' },
              reason: { $first: '$reason' },
            },
          },
        ]),
        MedicalRecord.aggregate([
          {
            $match: {
              doctor: doctorId,
              patient: { $in: assignedPatientObjectIds },
              followUpDate: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
            },
          },
          { $sort: { followUpDate: 1 } },
          {
            $group: {
              _id: '$patient',
              nextFollowUpDate: { $first: '$followUpDate' },
            },
          },
        ]),
        Appointment.aggregate([
          {
            $match: {
              doctor: doctorId,
              patient: { $in: assignedPatientObjectIds },
              appointmentDate: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
              status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'Waiting'] },
            },
          },
          { $sort: { appointmentDate: 1 } },
          {
            $group: {
              _id: '$patient',
              nextAppointmentDate: { $first: '$appointmentDate' },
              department: { $first: '$department' },
            },
          },
        ]),
      ]);

      const lastVisitMap = {};
      lastCompletedAptAgg.forEach((a) => {
        lastVisitMap[String(a._id)] = {
          lastVisitDate: a.lastAptDate,
          diagnosis: a.reason,
        };
      });
      lastVisitsAgg.forEach((v) => {
        lastVisitMap[String(v._id)] = {
          lastVisitDate: v.lastVisitDate,
          diagnosis: v.diagnosis,
        };
      });

      const nextFollowUpMap = {};
      upcomingFollowUpsAgg.forEach((f) => {
        nextFollowUpMap[String(f._id)] = f.nextFollowUpDate;
      });
      upcomingAppointmentsAgg.forEach((a) => {
        const pId = String(a._id);
        if (!nextFollowUpMap[pId] || new Date(a.nextAppointmentDate) < new Date(nextFollowUpMap[pId])) {
          nextFollowUpMap[pId] = a.nextAppointmentDate;
        }
      });

      const deptMap = {};
      upcomingAppointmentsAgg.forEach((a) => {
        if (a.department) deptMap[String(a._id)] = a.department;
      });

      // 5. Fetch Filtered Patients
      const matchedPatients = await User.find(query)
        .select('firstName lastName patientId email phone gender dateOfBirth bloodGroup address status isActive createdAt department')
        .lean();

      // Format records
      let formattedPatients = matchedPatients.map((p) => {
        const pIdStr = String(p._id);
        const lastVisitInfo = lastVisitMap[pIdStr];
        const nextFollowUpDate = nextFollowUpMap[pIdStr];

        let age = null;
        if (p.dateOfBirth) {
          const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
          age = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
        }

        const isPatientActive = (p.status === 'active' || !p.status) && p.isActive !== false;

        return {
          id: p._id,
          patientMongoId: p._id,
          patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
          name: `${p.firstName} ${p.lastName || ''}`.trim(),
          firstName: p.firstName,
          lastName: p.lastName || '',
          email: p.email || '',
          phone: p.phone || '—',
          gender: p.gender || '—',
          age: age !== null ? `${age} yrs` : '—',
          bloodGroup: p.bloodGroup || '—',
          department: p.department || deptMap[pIdStr] || req.user.department || 'General Medicine',
          status: isPatientActive ? 'Active' : 'Inactive',
          rawStatus: p.status || 'active',
          lastVisitDate: lastVisitInfo ? lastVisitInfo.lastVisitDate : null,
          lastVisitDiagnosis: lastVisitInfo ? lastVisitInfo.diagnosis : null,
          nextFollowUpDate: nextFollowUpDate || null,
          createdAt: p.createdAt,
        };
      });

      // 6. Sorting
      formattedPatients.sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'name') {
          comparison = a.name.localeCompare(b.name);
        } else if (sortBy === 'patientId') {
          comparison = a.patientId.localeCompare(b.patientId);
        } else if (sortBy === 'createdAt') {
          comparison = new Date(b.createdAt) - new Date(a.createdAt);
        } else {
          // Default: sortBy === 'lastVisit'
          const dateA = a.lastVisitDate ? new Date(a.lastVisitDate).getTime() : 0;
          const dateB = b.lastVisitDate ? new Date(b.lastVisitDate).getTime() : 0;
          comparison = dateA - dateB;
        }
        return sortOrder === 'asc' ? comparison : -comparison;
      });

      // 7. Pagination
      const totalFiltered = formattedPatients.length;
      const pageNum = Math.max(1, parseInt(page, 10));
      const limitNum = Math.max(1, parseInt(limit, 10));
      const startIndex = (pageNum - 1) * limitNum;
      const paginatedList = formattedPatients.slice(startIndex, startIndex + limitNum);

      return ApiResponse.success(res, 'Assigned patients retrieved', {
        patients: paginatedList,
        summary,
        pagination: {
          total: totalFiltered,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(totalFiltered / limitNum) || 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor assigned patients:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/patients/:id
   * Get authorized patient clinical summary, longitudinal timeline, and history for attending doctor.
   * Strictly enforces:
   * - Validates patient identity
   * - Enforces doctor-patient assignment authorization (rejects non-assigned doctors with 403)
   * - Assembles chronological longitudinal timeline across consultations, prescriptions, lab tests, and imaging
   * - Returns real allergies, emergency contact, and vitals
   */
  async getPatientDetails(req, res, next) {
    try {
      const doctorId = req.user._id;
      const isSuperAdmin = req.user.roleName === 'SUPER_ADMIN';
      const { id } = req.params;

      const query = mongoose.Types.ObjectId.isValid(id)
        ? { _id: id }
        : { patientId: id };

      const patient = await User.findOne(query).select('-password -refreshTokens').lean();
      if (!patient || patient.roleName !== 'PATIENT') {
        throw new ApiError(404, 'Patient not found.');
      }

      // Authorization check: Is the doctor assigned to this patient?
      if (!isSuperAdmin) {
        const [hasApt, hasConsult] = await Promise.all([
          Appointment.exists({ patient: patient._id, doctor: doctorId }),
          MedicalRecord.exists({ patient: patient._id, doctor: doctorId }),
        ]);

        if (!hasApt && !hasConsult) {
          throw new ApiError(403, 'You are not authorized to access this patient\'s medical records.');
        }
      }

      // Fetch patient's past appointments, consultations, prescriptions, lab reports, and radiology reports
      const [pastAppointments, consultations, prescriptions, labReports, radiologyReports] = await Promise.all([
        Appointment.find({ patient: patient._id, doctor: doctorId })
          .sort({ appointmentDate: -1 })
          .lean(),
        MedicalRecord.find({ patient: patient._id, doctor: doctorId })
          .populate('doctor', 'firstName lastName specialization department')
          .sort({ consultationDate: -1 })
          .lean(),
        Prescription.find({ patient: patient._id, doctor: doctorId })
          .populate('doctor', 'firstName lastName specialization')
          .sort({ prescriptionDate: -1 })
          .lean(),
        LabReport.find({ patient: patient._id, doctor: doctorId })
          .populate('doctor', 'firstName lastName specialization')
          .sort({ testDate: -1, createdAt: -1 })
          .lean(),
        RadiologyReport.find({ patient: patient._id, doctor: doctorId })
          .populate('doctor', 'firstName lastName specialization')
          .sort({ examinationDate: -1, createdAt: -1 })
          .lean(),
      ]);

      // Construct Unified Longitudinal Medical Record Timeline
      const timeline = [];

      consultations.forEach((c) => {
        timeline.push({
          id: c._id,
          type: 'consultation',
          category: 'Clinical Consultation',
          date: c.consultationDate,
          title: c.diagnosis,
          clinician: c.doctor ? `Dr. ${c.doctor.firstName} ${c.doctor.lastName || ''}`.trim() : null,
          status: 'Completed',
          summary: c.clinicalNotes || (c.symptoms && c.symptoms.length ? c.symptoms.join(', ') : 'Consultation encounter recorded'),
          data: c,
        });
      });

      prescriptions.forEach((pr) => {
        const medCount = pr.medications?.length || 0;
        timeline.push({
          id: pr._id,
          type: 'prescription',
          category: 'Prescription Order',
          date: pr.prescriptionDate || pr.createdAt,
          title: pr.diagnosis ? `Prescription: ${pr.diagnosis}` : `Prescription (${medCount} medication${medCount === 1 ? '' : 's'})`,
          clinician: pr.doctor ? `Dr. ${pr.doctor.firstName} ${pr.doctor.lastName || ''}`.trim() : null,
          status: pr.status || 'Active',
          summary: pr.medications?.map((m) => `${m.name} ${m.dosage}`).join(', ') || 'Medication order',
          data: pr,
        });
      });

      labReports.forEach((lr) => {
        timeline.push({
          id: lr._id,
          type: 'lab',
          category: `Lab • ${lr.category || 'General'}`,
          date: lr.testDate || lr.createdAt,
          title: lr.testName,
          clinician: lr.doctor ? `Dr. ${lr.doctor.firstName} ${lr.doctor.lastName || ''}`.trim() : null,
          status: lr.status || 'Pending',
          summary: lr.clinicalNotes || `Test code: ${lr.testCode || 'N/A'} • Priority: ${lr.priority || 'Routine'}`,
          data: lr,
        });
      });

      radiologyReports.forEach((rr) => {
        timeline.push({
          id: rr._id,
          type: 'radiology',
          category: `Imaging • ${rr.modality || 'Study'}`,
          date: rr.examinationDate || rr.createdAt,
          title: rr.examinationName,
          clinician: rr.doctor ? `Dr. ${rr.doctor.firstName} ${rr.doctor.lastName || ''}`.trim() : null,
          status: rr.status || 'Requested',
          summary: rr.impression || rr.clinicalIndication || `Modality: ${rr.modality} • Priority: ${rr.priority || 'Routine'}`,
          data: rr,
        });
      });

      pastAppointments.forEach((apt) => {
        timeline.push({
          id: apt._id,
          type: 'appointment',
          category: 'Appointment',
          date: apt.appointmentDate,
          title: apt.reason || 'OPD Visit',
          clinician: null,
          status: apt.status || 'Confirmed',
          summary: `Time: ${apt.appointmentTime || 'N/A'} • Dept: ${apt.department || 'OPD'}`,
          data: apt,
        });
      });

      // Sort timeline newest first
      timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      let age = null;
      if (patient.dateOfBirth) {
        const diffMs = Date.now() - new Date(patient.dateOfBirth).getTime();
        age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
      }

      const isPatientActive = (patient.status === 'active' || !patient.status) && patient.isActive !== false;

      return ApiResponse.success(res, 'Patient clinical details retrieved', {
        patient: {
          id: patient._id,
          patientMongoId: patient._id,
          patientId: patient.patientId || `HMS-P-${String(patient._id).slice(-4).toUpperCase()}`,
          name: `${patient.firstName} ${patient.lastName || ''}`.trim(),
          firstName: patient.firstName,
          lastName: patient.lastName || '',
          email: patient.email || '',
          gender: patient.gender || '—',
          age: age || '—',
          dateOfBirth: patient.dateOfBirth,
          phone: patient.phone || '—',
          bloodGroup: patient.bloodGroup || '—',
          status: isPatientActive ? 'Active' : 'Inactive',
          address: patient.address || null,
          allergies: Array.isArray(patient.allergies) ? patient.allergies : [],
          emergencyContact: patient.emergencyContact || null,
        },
        timeline,
        summaryCounts: {
          totalRecords: timeline.length,
          consultationsCount: consultations.length,
          prescriptionsCount: prescriptions.length,
          labCount: labReports.length,
          radiologyCount: radiologyReports.length,
          appointmentsCount: pastAppointments.length,
        },
        pastAppointments,
        consultations,
        prescriptions,
        labReports,
        radiologyReports,
      });
    } catch (error) {
      logger.error('Error fetching patient details for doctor:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/consultations
   * Filterable consultation records strictly for the authenticated doctor
   * Supports search (patient name, patientId, diagnosis), status (all, completed, in-progress, waiting),
   * date filter (YYYY-MM-DD), and pagination.
   */
  async getConsultations(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        search = '',
        status = 'all',
        date,
        page = 1,
        limit = 20,
      } = req.query;

      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const limitNum = Math.max(parseInt(limit, 10) || 20, 1);

      const { hospitalId, hospitalScope, timezone } = await this.resolveDoctorScope(req);

      // 1. Build date filter in hospital timezone (Asia/Kolkata)
      let dateQuery = {};
      if (date) {
        const { startOfDay, endOfDay } = this.getDateRangeInTimezone(date, timezone);
        dateQuery = { consultationDate: { $gte: startOfDay, $lte: endOfDay } };
      }

      // 2. Fetch completed consultations (MedicalRecord)
      const recordQuery = {
        doctor: doctorId,
        ...hospitalScope,
        ...dateQuery,
      };

      const records = await MedicalRecord.find(recordQuery)
        .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone email allergies emergencyContact')
        .populate('appointment', 'appointmentDate appointmentTime reason status department')
        .sort({ consultationDate: -1 })
        .lean();

      // Format records
      const formattedRecords = records
        .filter((r) => r.patient)
        .map((r) => {
          const p = r.patient;
          let age = null;
          if (p.dateOfBirth) {
            const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
            age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
          }

          return {
            id: r._id,
            consultationMongoId: r._id,
            patientMongoId: p._id,
            patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
            patientName: `${p.firstName} ${p.lastName || ''}`.trim(),
            patientGender: p.gender || '—',
            patientAge: age || '—',
            patientBloodGroup: p.bloodGroup || '—',
            patientPhone: p.phone || '—',
            patientAllergies: Array.isArray(p.allergies) ? p.allergies : [],
            consultationDate: r.consultationDate,
            diagnosis: r.diagnosis,
            symptoms: Array.isArray(r.symptoms) ? r.symptoms : [],
            clinicalNotes: r.clinicalNotes || '',
            treatment: r.treatment || '',
            vitals: r.vitals || {},
            followUpDate: r.followUpDate || null,
            appointmentId: r.appointment ? r.appointment._id : null,
            appointmentDate: r.appointment ? r.appointment.appointmentDate : null,
            appointmentTime: r.appointment ? r.appointment.appointmentTime : null,
            reasonForVisit: r.appointment ? r.appointment.reason : (r.symptoms && r.symptoms.length > 0 ? r.symptoms.join(', ') : 'Clinical Consultation'),
            status: 'Completed',
            canEdit: true,
          };
        });

      // 3. Fetch in-progress or waiting appointments for today/date if requested
      let activeVisits = [];
      if (status === 'all' || status === 'in-progress' || status === 'waiting') {
        const { startOfDay: aptStart, endOfDay: aptEnd } = this.getDateRangeInTimezone(date || null, timezone);
        const aptDateRange = { $gte: aptStart, $lte: aptEnd };

        const completedAppointmentIds = new Set(
          records.map((r) => (r.appointment ? String(r.appointment._id || r.appointment) : null)).filter(Boolean)
        );

        const activeApts = await Appointment.find({
          doctor: doctorId,
          ...hospitalScope,
          appointmentDate: aptDateRange,
          status: { $in: ['In-Progress', 'Waiting', 'Checked In'] },
        })
          .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone email allergies emergencyContact')
          .sort({ appointmentTime: 1 })
          .lean();

        activeVisits = activeApts
          .filter((a) => a.patient && !completedAppointmentIds.has(String(a._id)))
          .map((a) => {
            const p = a.patient;
            let age = null;
            if (p.dateOfBirth) {
              const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
              age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
            }

            return {
              id: a._id,
              consultationMongoId: null,
              appointmentId: a._id,
              patientMongoId: p._id,
              patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
              patientName: `${p.firstName} ${p.lastName || ''}`.trim(),
              patientGender: p.gender || '—',
              patientAge: age || '—',
              patientBloodGroup: p.bloodGroup || '—',
              patientPhone: p.phone || '—',
              patientAllergies: Array.isArray(p.allergies) ? p.allergies : [],
              consultationDate: a.appointmentDate,
              diagnosis: '',
              symptoms: a.reason ? [a.reason] : [],
              clinicalNotes: '',
              treatment: '',
              vitals: {
                bp: '120/80 mmHg',
                heartRate: '72 bpm',
                temperature: '98.6 °F',
                respiratoryRate: '16 breaths/min',
                weight: '70 kg',
                spo2: '99%',
              },
              followUpDate: null,
              appointmentDate: a.appointmentDate,
              appointmentTime: a.appointmentTime,
              reasonForVisit: a.reason || 'General Consultation',
              status: a.status === 'In-Progress' ? 'In-Progress' : a.status,
              canEdit: true,
            };
          });
      }

      // Combine according to status filter
      let combined = [];
      if (status === 'completed') {
        combined = formattedRecords;
      } else if (status === 'in-progress') {
        combined = activeVisits.filter((v) => v.status === 'In-Progress');
      } else if (status === 'waiting') {
        combined = activeVisits.filter((v) => ['Waiting', 'Checked In'].includes(v.status));
      } else {
        // 'all': active in-progress visits first, then waiting, then completed
        combined = [...activeVisits, ...formattedRecords];
      }

      // 4. Apply search filter
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        combined = combined.filter((item) => {
          return (
            (item.patientName || '').toLowerCase().includes(q) ||
            (item.patientId || '').toLowerCase().includes(q) ||
            (item.diagnosis || '').toLowerCase().includes(q) ||
            (item.reasonForVisit || '').toLowerCase().includes(q)
          );
        });
      }

      // 5. Summary counts
      const totalCompleted = formattedRecords.length;
      const totalInProgress = activeVisits.filter((v) => v.status === 'In-Progress').length;
      const totalWaiting = activeVisits.filter((v) => ['Waiting', 'Checked In'].includes(v.status)).length;

      // 6. Pagination
      const totalCount = combined.length;
      const totalPages = Math.ceil(totalCount / limitNum) || 1;
      const paginated = combined.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return ApiResponse.success(res, 'Consultations retrieved successfully', {
        consultations: paginated,
        summary: {
          total: totalCount,
          completed: totalCompleted,
          inProgress: totalInProgress,
          waiting: totalWaiting,
        },
        pagination: {
          total: totalCount,
          page: pageNum,
          limit: limitNum,
          pages: totalPages,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor consultations:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/consultations/:id
   * Fetch single consultation details with patient clinical history
   */
  async getConsultationById(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid consultation identifier.');
      }

      // 1. Try finding as MedicalRecord
      const record = await MedicalRecord.findById(id)
        .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone email allergies emergencyContact address')
        .populate('appointment', 'appointmentDate appointmentTime reason status department')
        .lean();

      if (record) {
        // Enforce doctor authorization
        if (record.doctor.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
          throw new ApiError(403, 'You are not authorized to view this consultation record.');
        }

        const p = record.patient || {};
        let age = null;
        if (p.dateOfBirth) {
          const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
          age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
        }

        // Fetch patient previous consultations
        const previousConsultations = await MedicalRecord.find({
          patient: p._id,
          doctor: doctorId,
          _id: { $ne: record._id },
        })
          .sort({ consultationDate: -1 })
          .limit(10)
          .lean();

        return ApiResponse.success(res, 'Consultation record retrieved', {
          consultation: {
            id: record._id,
            consultationMongoId: record._id,
            patientMongoId: p._id,
            patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
            patientName: `${p.firstName} ${p.lastName || ''}`.trim(),
            patientGender: p.gender || '—',
            patientAge: age || '—',
            patientBloodGroup: p.bloodGroup || '—',
            patientPhone: p.phone || '—',
            patientEmail: p.email || '',
            patientAllergies: Array.isArray(p.allergies) ? p.allergies : [],
            patientEmergencyContact: p.emergencyContact || null,
            consultationDate: record.consultationDate,
            diagnosis: record.diagnosis,
            symptoms: Array.isArray(record.symptoms) ? record.symptoms : [],
            clinicalNotes: record.clinicalNotes || '',
            treatment: record.treatment || '',
            vitals: record.vitals || {},
            followUpDate: record.followUpDate || null,
            appointmentId: record.appointment ? record.appointment._id : null,
            appointmentDate: record.appointment ? record.appointment.appointmentDate : null,
            appointmentTime: record.appointment ? record.appointment.appointmentTime : null,
            reasonForVisit: record.appointment ? record.appointment.reason : 'Clinical Consultation',
            status: 'Completed',
          },
          previousConsultations: previousConsultations.map((c) => ({
            id: c._id,
            consultationDate: c.consultationDate,
            diagnosis: c.diagnosis,
            treatment: c.treatment,
            clinicalNotes: c.clinicalNotes,
          })),
        });
      }

      // 2. Fallback: try finding as active Appointment
      const apt = await Appointment.findById(id)
        .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone email allergies emergencyContact address')
        .lean();

      if (apt) {
        if (apt.doctor.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
          throw new ApiError(403, 'You are not authorized to access this consultation.');
        }

        const p = apt.patient || {};
        let age = null;
        if (p.dateOfBirth) {
          const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
          age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
        }

        const previousConsultations = await MedicalRecord.find({
          patient: p._id,
          doctor: doctorId,
        })
          .sort({ consultationDate: -1 })
          .limit(10)
          .lean();

        return ApiResponse.success(res, 'Active consultation visit retrieved', {
          consultation: {
            id: apt._id,
            consultationMongoId: null,
            appointmentId: apt._id,
            patientMongoId: p._id,
            patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
            patientName: `${p.firstName} ${p.lastName || ''}`.trim(),
            patientGender: p.gender || '—',
            patientAge: age || '—',
            patientBloodGroup: p.bloodGroup || '—',
            patientPhone: p.phone || '—',
            patientEmail: p.email || '',
            patientAllergies: Array.isArray(p.allergies) ? p.allergies : [],
            patientEmergencyContact: p.emergencyContact || null,
            consultationDate: apt.appointmentDate,
            diagnosis: '',
            symptoms: apt.reason ? [apt.reason] : [],
            clinicalNotes: '',
            treatment: '',
            vitals: {
              bp: '120/80 mmHg',
              heartRate: '72 bpm',
              temperature: '98.6 °F',
              respiratoryRate: '16 breaths/min',
              weight: '70 kg',
              spo2: '99%',
            },
            followUpDate: null,
            appointmentId: apt._id,
            appointmentDate: apt.appointmentDate,
            appointmentTime: apt.appointmentTime,
            reasonForVisit: apt.reason || 'General Consultation',
            status: apt.status === 'In-Progress' ? 'In-Progress' : apt.status,
          },
          previousConsultations: previousConsultations.map((c) => ({
            id: c._id,
            consultationDate: c.consultationDate,
            diagnosis: c.diagnosis,
            treatment: c.treatment,
            clinicalNotes: c.clinicalNotes,
          })),
        });
      }

      throw new ApiError(404, 'Consultation record not found.');
    } catch (error) {
      logger.error('Error fetching consultation by ID:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/consultations
   * Save consultation record and mark appointment Completed.
   * If record already exists for appointment, updates it to prevent duplicate submissions.
   */
  async createConsultation(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        patientId,
        appointmentId,
        diagnosis,
        symptoms = [],
        clinicalNotes = '',
        treatment = '',
        vitals = {},
        followUpDate = null,
      } = req.body;

      if (!patientId || !diagnosis || !diagnosis.trim()) {
        throw new ApiError(400, 'Patient reference and primary diagnosis are required.');
      }

      const patient = await User.findById(patientId);
      if (!patient) {
        throw new ApiError(404, 'Patient not found.');
      }

      // If appointment was linked, check authorization
      if (appointmentId) {
        const apt = await Appointment.findById(appointmentId);
        if (apt && apt.doctor.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
          throw new ApiError(403, 'You are not authorized to complete consultations for another doctor\'s appointment.');
        }

        // Check if a MedicalRecord already exists for this appointment
        const existingRecord = await MedicalRecord.findOne({ appointment: appointmentId, doctor: doctorId });
        if (existingRecord) {
          existingRecord.diagnosis = diagnosis.trim();
          existingRecord.symptoms = Array.isArray(symptoms)
            ? symptoms
            : typeof symptoms === 'string'
            ? symptoms.split(',').map((s) => s.trim()).filter(Boolean)
            : [];
          existingRecord.clinicalNotes = clinicalNotes.trim();
          existingRecord.treatment = treatment.trim();
          if (vitals && typeof vitals === 'object') {
            existingRecord.vitals = { ...existingRecord.vitals, ...vitals };
          }
          existingRecord.followUpDate = followUpDate ? new Date(followUpDate) : null;
          await existingRecord.save();

          await Appointment.findByIdAndUpdate(appointmentId, { status: 'Completed' });

          await AuditLog.create({
            user: doctorId,
            userEmail: req.user.email,
            userRole: 'DOCTOR',
            action: 'UPDATE_CONSULTATION',
            module: 'consultations',
            resourceId: String(existingRecord._id),
            details: { patientId: String(patientId), appointmentId: String(appointmentId) },
            status: 'SUCCESS',
          });

          return ApiResponse.success(res, 'Consultation record updated successfully', {
            id: existingRecord._id,
            diagnosis: existingRecord.diagnosis,
            consultationDate: existingRecord.consultationDate,
          });
        }
      }

      const doctorHospitalId = req.user?.hospital || req.user?.hospitalId || patient.hospital || null;
      const medicalRecord = new MedicalRecord({
        patient: patientId,
        doctor: doctorId,
        hospital: doctorHospitalId,
        appointment: appointmentId || null,
        consultationDate: new Date(),
        diagnosis: diagnosis.trim(),
        symptoms: Array.isArray(symptoms)
          ? symptoms
          : typeof symptoms === 'string'
          ? symptoms.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        clinicalNotes: clinicalNotes.trim(),
        treatment: treatment.trim(),
        vitals,
        followUpDate: followUpDate ? new Date(followUpDate) : null,
      });

      await medicalRecord.save();

      // If appointment was linked, mark it completed
      if (appointmentId) {
        await Appointment.findOneAndUpdate(
          { _id: appointmentId, doctor: doctorId },
          { status: 'Completed' }
        );
      }

      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'CREATE_CONSULTATION',
        module: 'consultations',
        resourceId: String(medicalRecord._id),
        details: { patientId: String(patientId), appointmentId: appointmentId ? String(appointmentId) : null, diagnosis: diagnosis.trim() },
        status: 'SUCCESS',
      });

      return ApiResponse.created(res, 'Consultation record saved successfully', {
        id: medicalRecord._id,
        diagnosis: medicalRecord.diagnosis,
        consultationDate: medicalRecord.consultationDate,
      });
    } catch (error) {
      logger.error('Error saving consultation record:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/doctor/consultations/:id
   * Update clinical documentation of an existing consultation
   */
  async updateConsultation(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const {
        diagnosis,
        symptoms,
        clinicalNotes,
        treatment,
        vitals,
        followUpDate,
      } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid consultation ID.');
      }

      const record = await MedicalRecord.findById(id);
      if (!record) {
        throw new ApiError(404, 'Consultation record not found.');
      }

      if (record.doctor.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
        throw new ApiError(403, 'You are not authorized to update this consultation.');
      }

      if (diagnosis !== undefined) {
        if (!diagnosis.trim()) {
          throw new ApiError(400, 'Primary clinical diagnosis cannot be empty.');
        }
        record.diagnosis = diagnosis.trim();
      }

      if (symptoms !== undefined) {
        record.symptoms = Array.isArray(symptoms)
          ? symptoms
          : typeof symptoms === 'string'
          ? symptoms.split(',').map((s) => s.trim()).filter(Boolean)
          : [];
      }

      if (clinicalNotes !== undefined) {
        record.clinicalNotes = clinicalNotes.trim();
      }

      if (treatment !== undefined) {
        record.treatment = treatment.trim();
      }

      if (vitals && typeof vitals === 'object') {
        record.vitals = { ...record.vitals, ...vitals };
      }

      if (followUpDate !== undefined) {
        record.followUpDate = followUpDate ? new Date(followUpDate) : null;
      }

      await record.save();

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'UPDATE_CONSULTATION',
        module: 'consultations',
        resourceId: String(record._id),
        details: { diagnosis: record.diagnosis },
        status: 'SUCCESS',
      });

      return ApiResponse.success(res, 'Consultation record updated successfully', {
        id: record._id,
        diagnosis: record.diagnosis,
        consultationDate: record.consultationDate,
        followUpDate: record.followUpDate,
      });
    } catch (error) {
      logger.error('Error updating consultation record:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/notifications
   */
  async getNotifications(req, res, next) {
    try {
      const notifications = await Notification.find({ recipient: req.user._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();

      const unreadCount = await Notification.countDocuments({
        recipient: req.user._id,
        isRead: false,
      });

      return ApiResponse.success(res, 'Notifications retrieved', {
        notifications,
        unreadCount,
      });
    } catch (error) {
      logger.error('Error fetching doctor notifications:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/notifications/:id/read
   */
  async markNotificationRead(req, res, next) {
    try {
      const { id } = req.params;
      await Notification.findOneAndUpdate(
        { _id: id, recipient: req.user._id },
        { isRead: true }
      );
      return ApiResponse.success(res, 'Notification marked as read');
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/notifications/mark-all-read
   */
  async markAllNotificationsRead(req, res, next) {
    try {
      await Notification.updateMany({ recipient: req.user._id }, { isRead: true });
      return ApiResponse.success(res, 'All notifications marked as read');
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/prescriptions
   * Retrieve filterable, searchable, and paginated prescriptions written by this doctor
   */
  async getPrescriptions(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        search = '',
        status = 'all',
        date,
        patientId,
        page = 1,
        limit = 20,
      } = req.query;

      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const limitNum = Math.max(parseInt(limit, 10) || 20, 1);

      // Base query scoped to authenticated doctor
      const query = { doctor: doctorId };

      // Status filter
      if (status && status !== 'all') {
        const normStatus = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
        query.status = normStatus;
      }

      // Patient filter
      if (patientId && mongoose.Types.ObjectId.isValid(patientId)) {
        query.patient = patientId;
      }

      // Date filter
      if (date) {
        const start = new Date(date);
        start.setHours(0, 0, 0, 0);
        const end = new Date(date);
        end.setHours(23, 59, 59, 999);
        query.prescriptionDate = { $gte: start, $lte: end };
      }

      const allDoctorPrescriptions = await Prescription.find(query)
        .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone email allergies emergencyContact')
        .populate('appointment', 'appointmentDate appointmentTime reason status department')
        .sort({ prescriptionDate: -1 })
        .lean();

      // Format records
      let formatted = allDoctorPrescriptions
        .filter((pr) => pr.patient)
        .map((pr) => {
          const p = pr.patient;
          let age = null;
          if (p.dateOfBirth) {
            const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
            age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
          }

          const prescriptionCode = `RX-${String(pr._id).slice(-6).toUpperCase()}`;

          return {
            id: pr._id,
            prescriptionMongoId: pr._id,
            prescriptionCode,
            prescriptionDate: pr.prescriptionDate,
            patientMongoId: p._id,
            patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
            patientName: `${p.firstName} ${p.lastName || ''}`.trim(),
            patientGender: p.gender || '—',
            patientAge: age || '—',
            patientBloodGroup: p.bloodGroup || '—',
            patientPhone: p.phone || '—',
            patientAllergies: Array.isArray(p.allergies) ? p.allergies : [],
            doctorName: req.user ? `Dr. ${req.user.firstName} ${req.user.lastName || ''}`.trim() : 'Attending Physician',
            doctorSpecialization: req.user?.specialization || 'General Medicine',
            diagnosis: pr.diagnosis || 'Clinical Consultation',
            medications: Array.isArray(pr.medications) ? pr.medications : [],
            medicationsCount: Array.isArray(pr.medications) ? pr.medications.length : 0,
            notes: pr.notes || '',
            status: pr.status || 'Active',
            appointmentId: pr.appointment ? pr.appointment._id : null,
            appointmentDate: pr.appointment ? pr.appointment.appointmentDate : null,
            appointmentTime: pr.appointment ? pr.appointment.appointmentTime : null,
            appointmentReason: pr.appointment ? pr.appointment.reason : '',
            createdAt: pr.createdAt,
          };
        });

      // Search filter
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        formatted = formatted.filter((item) => {
          const matchPatient = (item.patientName || '').toLowerCase().includes(q) ||
            (item.patientId || '').toLowerCase().includes(q);
          const matchCode = (item.prescriptionCode || '').toLowerCase().includes(q);
          const matchDiagnosis = (item.diagnosis || '').toLowerCase().includes(q);
          const matchMed = (item.medications || []).some((m) =>
            (m.name || '').toLowerCase().includes(q)
          );
          return matchPatient || matchCode || matchDiagnosis || matchMed;
        });
      }

      // Summary counts across all doctor's prescriptions
      const [totalCount, activeCount, completedCount, discontinuedCount] = await Promise.all([
        Prescription.countDocuments({ doctor: doctorId }),
        Prescription.countDocuments({ doctor: doctorId, status: 'Active' }),
        Prescription.countDocuments({ doctor: doctorId, status: 'Completed' }),
        Prescription.countDocuments({ doctor: doctorId, status: 'Discontinued' }),
      ]);

      // Pagination
      const totalFiltered = formatted.length;
      const totalPages = Math.ceil(totalFiltered / limitNum) || 1;
      const paginated = formatted.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return ApiResponse.success(res, 'Doctor prescriptions retrieved successfully', {
        prescriptions: paginated,
        summary: {
          total: totalCount,
          active: activeCount,
          completed: completedCount,
          discontinued: discontinuedCount,
        },
        pagination: {
          total: totalFiltered,
          page: pageNum,
          limit: limitNum,
          pages: totalPages,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor prescriptions:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/prescriptions/:id
   * Fetch details of a single prescription written by this doctor
   */
  async getPrescriptionById(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid prescription identifier.');
      }

      const pr = await Prescription.findById(id)
        .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone email allergies emergencyContact address')
        .populate('doctor', 'firstName lastName specialization department licenseNumber email')
        .populate('appointment', 'appointmentDate appointmentTime reason status department')
        .lean();

      if (!pr) {
        throw new ApiError(404, 'Prescription not found.');
      }

      // Enforce doctor ownership
      if (pr.doctor._id.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
        throw new ApiError(403, 'You are not authorized to access this prescription.');
      }

      const p = pr.patient || {};
      let age = null;
      if (p.dateOfBirth) {
        const diffMs = Date.now() - new Date(p.dateOfBirth).getTime();
        age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
      }

      // Fetch other prescriptions for this patient by this doctor
      const pastPrescriptions = await Prescription.find({
        patient: p._id,
        doctor: doctorId,
        _id: { $ne: pr._id },
      })
        .sort({ prescriptionDate: -1 })
        .limit(5)
        .lean();

      return ApiResponse.success(res, 'Prescription details retrieved', {
        prescription: {
          id: pr._id,
          prescriptionMongoId: pr._id,
          prescriptionCode: `RX-${String(pr._id).slice(-6).toUpperCase()}`,
          prescriptionDate: pr.prescriptionDate,
          patientMongoId: p._id,
          patientId: p.patientId || `HMS-P-${String(p._id).slice(-4).toUpperCase()}`,
          patientName: `${p.firstName} ${p.lastName || ''}`.trim(),
          patientGender: p.gender || '—',
          patientAge: age || '—',
          patientBloodGroup: p.bloodGroup || '—',
          patientPhone: p.phone || '—',
          patientEmail: p.email || '',
          patientAllergies: Array.isArray(p.allergies) ? p.allergies : [],
          patientEmergencyContact: p.emergencyContact || null,
          patientAddress: p.address || null,
          doctorName: `Dr. ${pr.doctor.firstName} ${pr.doctor.lastName || ''}`.trim(),
          doctorSpecialization: pr.doctor.specialization || 'General Medicine',
          doctorDepartment: pr.doctor.department || 'Outpatient',
          doctorLicenseNumber: pr.doctor.licenseNumber || 'Verified by Hospital',
          diagnosis: pr.diagnosis || '',
          medications: Array.isArray(pr.medications) ? pr.medications : [],
          notes: pr.notes || '',
          status: pr.status || 'Active',
          appointmentId: pr.appointment ? pr.appointment._id : null,
          appointmentDate: pr.appointment ? pr.appointment.appointmentDate : null,
          appointmentTime: pr.appointment ? pr.appointment.appointmentTime : null,
          appointmentReason: pr.appointment ? pr.appointment.reason : '',
          createdAt: pr.createdAt,
          updatedAt: pr.updatedAt,
        },
        pastPrescriptions: pastPrescriptions.map((past) => ({
          id: past._id,
          prescriptionCode: `RX-${String(past._id).slice(-6).toUpperCase()}`,
          prescriptionDate: past.prescriptionDate,
          diagnosis: past.diagnosis,
          medicationsCount: (past.medications || []).length,
          status: past.status,
        })),
      });
    } catch (error) {
      logger.error('Error fetching prescription details:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/prescriptions
   * Create a new patient prescription order
   */
  async createPrescription(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        patientId,
        appointmentId,
        diagnosis = '',
        medications = [],
        notes = '',
      } = req.body;

      if (!patientId) {
        throw new ApiError(400, 'Patient reference is required.');
      }

      if (!Array.isArray(medications) || medications.length === 0) {
        throw new ApiError(400, 'Prescription must contain at least one medication item.');
      }

      // Validate each medication row
      for (let i = 0; i < medications.length; i++) {
        const item = medications[i];
        if (!item.name || !item.name.trim()) {
          throw new ApiError(400, `Medication item #${i + 1} requires a valid medicine name.`);
        }
        if (!item.dosage || !item.dosage.trim()) {
          throw new ApiError(400, `Medication item #${i + 1} requires dosage (e.g. 500mg).`);
        }
        if (!item.frequency || !item.frequency.trim()) {
          throw new ApiError(400, `Medication item #${i + 1} requires frequency (e.g. Twice daily).`);
        }
        if (!item.duration || !item.duration.trim()) {
          throw new ApiError(400, `Medication item #${i + 1} requires duration (e.g. 5 days).`);
        }
      }

      const patient = await User.findById(patientId);
      if (!patient) {
        throw new ApiError(404, 'Patient not found.');
      }

      // If appointment was provided, verify it belongs to this doctor
      if (appointmentId && mongoose.Types.ObjectId.isValid(appointmentId)) {
        const apt = await Appointment.findById(appointmentId);
        if (apt && apt.doctor.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
          throw new ApiError(403, 'You are not authorized to create prescriptions for another doctor\'s appointment.');
        }
      }

      // Prevent duplicate creation from rapid double-clicks
      const thirtySecondsAgo = new Date(Date.now() - 30 * 1000);
      const existingRecent = await Prescription.findOne({
        patient: patientId,
        doctor: doctorId,
        appointment: appointmentId || null,
        createdAt: { $gte: thirtySecondsAgo },
      });

      if (existingRecent) {
        return ApiResponse.success(res, 'Prescription already created', {
          id: existingRecent._id,
          prescriptionCode: `RX-${String(existingRecent._id).slice(-6).toUpperCase()}`,
          status: existingRecent.status,
        });
      }

      const sanitizedMeds = medications.map((m) => ({
        name: m.name.trim(),
        dosage: m.dosage.trim(),
        frequency: m.frequency.trim(),
        duration: m.duration.trim(),
        instructions: (m.instructions || '').trim(),
      }));

      const newPrescription = new Prescription({
        patient: patientId,
        doctor: doctorId,
        appointment: appointmentId || null,
        prescriptionDate: new Date(),
        diagnosis: (diagnosis || '').trim(),
        medications: sanitizedMeds,
        notes: (notes || '').trim(),
        status: 'Active',
      });

      await newPrescription.save();

      // Audit log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'CREATE_PRESCRIPTION',
        module: 'prescriptions',
        resourceId: String(newPrescription._id),
        details: {
          patientId: String(patientId),
          medicationsCount: sanitizedMeds.length,
          diagnosis: newPrescription.diagnosis,
        },
        status: 'SUCCESS',
      });

      return ApiResponse.created(res, 'Prescription created successfully', {
        id: newPrescription._id,
        prescriptionCode: `RX-${String(newPrescription._id).slice(-6).toUpperCase()}`,
        prescriptionDate: newPrescription.prescriptionDate,
        status: newPrescription.status,
      });
    } catch (error) {
      logger.error('Error creating prescription:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/prescriptions/:id/status
   * Update prescription status (e.g. Discontinue or Complete)
   */
  async updatePrescriptionStatus(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { status, reason = '' } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid prescription ID.');
      }

      const allowedStatuses = ['Active', 'Completed', 'Discontinued'];
      if (!allowedStatuses.includes(status)) {
        throw new ApiError(400, `Invalid status. Must be one of: ${allowedStatuses.join(', ')}`);
      }

      const pr = await Prescription.findById(id);
      if (!pr) {
        throw new ApiError(404, 'Prescription not found.');
      }

      if (pr.doctor.toString() !== doctorId.toString() && req.user.role !== 'super_admin') {
        throw new ApiError(403, 'You are not authorized to update this prescription.');
      }

      const oldStatus = pr.status;
      pr.status = status;
      if (reason) {
        pr.notes = pr.notes ? `${pr.notes} [Status changed to ${status}: ${reason}]` : `[Status changed to ${status}: ${reason}]`;
      }
      await pr.save();

      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'UPDATE_PRESCRIPTION_STATUS',
        module: 'prescriptions',
        resourceId: String(pr._id),
        details: { oldStatus, newStatus: status, reason },
        status: 'SUCCESS',
      });

      return ApiResponse.success(res, `Prescription status updated to ${status}`, {
        id: pr._id,
        status: pr.status,
      });
    } catch (error) {
      logger.error('Error updating prescription status:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/medicines
   * Return hospital medicines catalog for easy prescribing autocomplete
   */
  async getMedicinesCatalog(req, res, next) {
    try {
      const { search = '' } = req.query;
      const catalog = [
        { name: 'Amoxicillin & Clavulanate', strength: '625 mg', dosage: '625mg', defaultFrequency: 'Twice daily after meals', defaultDuration: '5 days', instructions: 'Take with food or milk' },
        { name: 'Paracetamol', strength: '650 mg', dosage: '650mg', defaultFrequency: 'Thrice daily', defaultDuration: '3 days', instructions: 'Take SOS for fever or pain' },
        { name: 'Metformin Hydrochloride', strength: '500 mg', dosage: '500mg', defaultFrequency: 'Twice daily with meals', defaultDuration: '30 days', instructions: 'Take with morning and evening meal' },
        { name: 'Amlodipine Besylate', strength: '5 mg', dosage: '5mg', defaultFrequency: 'Once daily morning', defaultDuration: '30 days', instructions: 'Take in the morning' },
        { name: 'Atorvastatin Calcium', strength: '20 mg', dosage: '20mg', defaultFrequency: 'Once daily at bedtime', defaultDuration: '30 days', instructions: 'Take at night after food' },
        { name: 'Azithromycin', strength: '500 mg', dosage: '500mg', defaultFrequency: 'Once daily', defaultDuration: '3 days', instructions: 'Take 1 hour before or 2 hours after meals' },
        { name: 'Omeprazole', strength: '20 mg', dosage: '20mg', defaultFrequency: 'Once daily empty stomach', defaultDuration: '14 days', instructions: 'Take 30 minutes before breakfast' },
        { name: 'Pantoprazole', strength: '40 mg', dosage: '40mg', defaultFrequency: 'Once daily empty stomach', defaultDuration: '14 days', instructions: 'Take 30 minutes before breakfast' },
        { name: 'Ibuprofen', strength: '400 mg', dosage: '400mg', defaultFrequency: 'Twice daily after meals', defaultDuration: '5 days', instructions: 'Take with food to prevent gastric upset' },
        { name: 'Cetirizine Hydrochloride', strength: '10 mg', dosage: '10mg', defaultFrequency: 'Once daily at bedtime', defaultDuration: '7 days', instructions: 'May cause mild drowsiness' },
        { name: 'Ciprofloxacin', strength: '500 mg', dosage: '500mg', defaultFrequency: 'Twice daily', defaultDuration: '7 days', instructions: 'Drink plenty of fluids' },
        { name: 'Metoprolol Succinate', strength: '25 mg', dosage: '25mg', defaultFrequency: 'Once daily morning', defaultDuration: '30 days', instructions: 'Take with food' },
        { name: 'Losartan Potassium', strength: '50 mg', dosage: '50mg', defaultFrequency: 'Once daily', defaultDuration: '30 days', instructions: 'Maintain adequate hydration' },
        { name: 'Salbutamol Inhaler', strength: '100 mcg/dose', dosage: '2 puffs', defaultFrequency: 'SOS as needed', defaultDuration: '30 days', instructions: 'Inhale as directed for acute shortness of breath' },
      ];

      let results = catalog;
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        results = catalog.filter((m) =>
          m.name.toLowerCase().includes(q) || m.strength.toLowerCase().includes(q)
        );
      }

      return ApiResponse.success(res, 'Medicines catalog retrieved', { medicines: results });
    } catch (error) {
      logger.error('Error fetching medicines catalog:', error);
      next(error);
    }
  }
  /**
   * GET /api/v1/doctor/investigations
   * Paginated list of lab and radiology investigations ordered by the authenticated doctor.
   * Supports:
   *   - type filter: 'all' | 'lab' | 'radiology'
   *   - status filter per type
   *   - priority filter
   *   - search (patient name/ID, test name)
   *   - date range
   *   - pagination
   */
  async getInvestigations(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        type = 'all',
        status = 'all',
        priority = 'all',
        search = '',
        dateFrom,
        dateTo,
        page = 1,
        limit = 20,
      } = req.query;

      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
      const skip = (pageNum - 1) * limitNum;

      // Build shared date filter
      let dateFilter = {};
      if (dateFrom || dateTo) {
        dateFilter = {};
        if (dateFrom) dateFilter.$gte = new Date(dateFrom);
        if (dateTo) {
          const to = new Date(dateTo);
          to.setHours(23, 59, 59, 999);
          dateFilter.$lte = to;
        }
      }

      // Build search regex for patient lookup
      let patientIdFilter = null;
      if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        const matchedPatients = await User.find({
          roleName: 'PATIENT',
          $or: [
            { firstName: searchRegex },
            { lastName: searchRegex },
            { patientId: searchRegex },
          ],
        }).select('_id').lean();
        patientIdFilter = matchedPatients.map((p) => p._id);
      }

      const labResults = [];
      const radResults = [];

      // ── Lab Investigations ─────────────────────────────────────
      if (type === 'all' || type === 'lab') {
        const labQuery = { doctor: doctorId };
        if (status !== 'all' && type === 'lab') labQuery.status = status;
        if (priority !== 'all') labQuery.priority = priority;
        if (dateFilter.$gte || dateFilter.$lte) labQuery.testDate = dateFilter;
        if (patientIdFilter) labQuery.patient = { $in: patientIdFilter };
        if (search && search.trim() && !patientIdFilter) {
          labQuery.testName = new RegExp(search.trim(), 'i');
        }

        const labs = await LabReport.find(labQuery)
          .populate('patient', 'firstName lastName patientId gender dateOfBirth')
          .populate('doctor', 'firstName lastName specialization')
          .populate('verifiedBy', 'firstName lastName')
          .sort({ createdAt: -1 })
          .lean();

        labs.forEach((lr) => {
          const p = lr.patient || {};
          labResults.push({
            id: lr._id,
            requestId: lr.requestId,
            investigationType: 'lab',
            testName: lr.testName,
            category: lr.category || 'General',
            priority: lr.priority || 'Routine',
            status: lr.status,
            requestDate: lr.testDate || lr.createdAt,
            createdAt: lr.createdAt,
            updatedAt: lr.updatedAt,
            patientMongoId: p._id || null,
            patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
            patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
            patientGender: p.gender || '—',
            isCritical: lr.isCritical || false,
            criticalAcknowledged: lr.criticalAcknowledged || false,
            hasResults: Array.isArray(lr.results) && lr.results.length > 0,
            resultsAvailable: ['Verified', 'Completed'].includes(lr.status),
            clinicalNotes: lr.clinicalNotes || '',
            sampleType: lr.sampleType || '',
            documentUrl: lr.documentUrl || '',
            verifiedAt: lr.verifiedAt || null,
          });
        });
      }

      // ── Radiology Investigations ───────────────────────────────
      if (type === 'all' || type === 'radiology') {
        const radQuery = { doctor: doctorId };
        if (status !== 'all' && type === 'radiology') radQuery.status = status;
        if (priority !== 'all') radQuery.priority = priority;
        if (dateFilter.$gte || dateFilter.$lte) radQuery.examinationDate = dateFilter;
        if (patientIdFilter) radQuery.patient = { $in: patientIdFilter };
        if (search && search.trim() && !patientIdFilter) {
          radQuery.examinationName = new RegExp(search.trim(), 'i');
        }

        const rads = await RadiologyReport.find(radQuery)
          .populate('patient', 'firstName lastName patientId gender dateOfBirth')
          .populate('doctor', 'firstName lastName specialization')
          .populate('verifiedBy', 'firstName lastName')
          .sort({ createdAt: -1 })
          .lean();

        rads.forEach((rr) => {
          const p = rr.patient || {};
          radResults.push({
            id: rr._id,
            requestId: rr.requestId,
            investigationType: 'radiology',
            testName: rr.examinationName,
            category: rr.modality || 'X-Ray',
            modality: rr.modality || 'X-Ray',
            priority: rr.priority || 'Routine',
            status: rr.status,
            requestDate: rr.examinationDate || rr.createdAt,
            createdAt: rr.createdAt,
            updatedAt: rr.updatedAt,
            patientMongoId: p._id || null,
            patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
            patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
            patientGender: p.gender || '—',
            isCritical: rr.isCritical || false,
            criticalAcknowledged: rr.criticalAcknowledged || false,
            hasResults: !!(rr.findings || rr.impression),
            resultsAvailable: ['Verified', 'Completed', 'Report Pending Verification'].includes(rr.status),
            clinicalNotes: rr.clinicalIndication || '',
            findings: rr.findings || '',
            impression: rr.impression || '',
            scheduledDate: rr.scheduledDate || null,
            bodyPart: rr.bodyPart || '',
            documentUrl: rr.documentUrl || '',
            verifiedAt: rr.verifiedAt || null,
          });
        });
      }

      // ── Merge, sort, paginate ──────────────────────────────────
      let combined = [...labResults, ...radResults];

      // Additional search on test name when patient search didn't match
      if (search && search.trim() && !patientIdFilter) {
        // Already filtered by testName in query; no additional filter needed
      } else if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        combined = combined.filter((item) =>
          item.patientName.toLowerCase().includes(q) ||
          item.patientId.toLowerCase().includes(q) ||
          item.testName.toLowerCase().includes(q) ||
          (item.requestId || '').toLowerCase().includes(q)
        );
      }

      // Sort newest first
      combined.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const total = combined.length;
      const paginated = combined.slice(skip, skip + limitNum);

      return ApiResponse.success(res, 'Investigations retrieved', {
        investigations: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(total / limitNum) || 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor investigations:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/investigations/summary
   * Returns count metrics for the investigations dashboard.
   */
  async getInvestigationsSummary(req, res, next) {
    try {
      const doctorId = req.user._id;

      const [
        labTotal,
        labPending,
        labInProgress,
        labResultsReady,
        labCompleted,
        labCritical,
        labCancelled,
        radTotal,
        radPending,
        radInProgress,
        radResultsReady,
        radCompleted,
        radCritical,
        radCancelled,
      ] = await Promise.all([
        // Lab counts
        LabReport.countDocuments({ doctor: doctorId }),
        LabReport.countDocuments({ doctor: doctorId, status: { $in: ['Pending', 'Accepted', 'Sample Pending', 'Sample Collected', 'Received', 'Ordered'] } }),
        LabReport.countDocuments({ doctor: doctorId, status: { $in: ['Processing', 'Result Pending'] } }),
        LabReport.countDocuments({ doctor: doctorId, status: { $in: ['Verified', 'Completed'] } }),
        LabReport.countDocuments({ doctor: doctorId, status: 'Completed' }),
        LabReport.countDocuments({ doctor: doctorId, isCritical: true, criticalAcknowledged: false }),
        LabReport.countDocuments({ doctor: doctorId, status: 'Cancelled' }),

        // Radiology counts
        RadiologyReport.countDocuments({ doctor: doctorId }),
        RadiologyReport.countDocuments({ doctor: doctorId, status: { $in: ['Pending', 'Accepted', 'Scheduled', 'Patient Ready', 'In Queue'] } }),
        RadiologyReport.countDocuments({ doctor: doctorId, status: { $in: ['In Progress', 'In Progress'] } }),
        RadiologyReport.countDocuments({ doctor: doctorId, status: { $in: ['Verified', 'Completed', 'Report Pending Verification', 'Report Draft'] } }),
        RadiologyReport.countDocuments({ doctor: doctorId, status: { $in: ['Verified', 'Completed'] } }),
        RadiologyReport.countDocuments({ doctor: doctorId, isCritical: true, criticalAcknowledged: false }),
        RadiologyReport.countDocuments({ doctor: doctorId, status: 'Cancelled' }),
      ]);

      return ApiResponse.success(res, 'Investigations summary retrieved', {
        lab: {
          total: labTotal,
          pending: labPending,
          inProgress: labInProgress,
          resultsReady: labResultsReady,
          completed: labCompleted,
          criticalUnacknowledged: labCritical,
          cancelled: labCancelled,
        },
        radiology: {
          total: radTotal,
          pending: radPending,
          inProgress: radInProgress,
          resultsReady: radResultsReady,
          completed: radCompleted,
          criticalUnacknowledged: radCritical,
          cancelled: radCancelled,
        },
        combined: {
          total: labTotal + radTotal,
          pending: labPending + radPending,
          inProgress: labInProgress + radInProgress,
          resultsReady: labResultsReady + radResultsReady,
          completed: labCompleted + radCompleted,
          criticalUnacknowledged: labCritical + radCritical,
          cancelled: labCancelled + radCancelled,
        },
      });
    } catch (error) {
      logger.error('Error fetching investigations summary:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/investigations/:id
   * Fetch a single investigation (lab or radiology) by its MongoDB ID.
   * Strictly verifies doctor ownership.
   */
  async getInvestigationById(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid investigation identifier.');
      }

      // Try lab first, then radiology
      const [labReport, radReport] = await Promise.all([
        LabReport.findById(id)
          .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone allergies')
          .populate('doctor', 'firstName lastName specialization department')
          .populate('collectedBy', 'firstName lastName')
          .populate('processedBy', 'firstName lastName')
          .populate('verifiedBy', 'firstName lastName')
          .lean(),
        RadiologyReport.findById(id)
          .populate('patient', 'firstName lastName patientId gender dateOfBirth bloodGroup phone allergies')
          .populate('doctor', 'firstName lastName specialization department')
          .populate('assignedStaff', 'firstName lastName')
          .populate('performedBy', 'firstName lastName')
          .populate('verifiedBy', 'firstName lastName')
          .lean(),
      ]);

      const report = labReport || radReport;
      if (!report) {
        throw new ApiError(404, 'Investigation not found.');
      }

      // Authorization: must belong to requesting doctor
      if (String(report.doctor?._id || report.doctor) !== String(doctorId) &&
          req.user.roleName !== 'SUPER_ADMIN') {
        throw new ApiError(403, 'You are not authorized to access this investigation.');
      }

      // Audit log for report access
      try {
        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'INVESTIGATION_REPORT_ACCESS',
          module: 'investigations',
          resourceId: String(report._id),
          details: { investigationType: labReport ? 'lab' : 'radiology' },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        });
      } catch (logErr) {
        logger.warn('Failed to write audit log for investigation access:', logErr);
      }

      const p = report.patient || {};
      const patientFormatted = {
        id: p._id,
        patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
        name: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
        gender: p.gender || '—',
        bloodGroup: p.bloodGroup || '—',
        phone: p.phone || '—',
        allergies: Array.isArray(p.allergies) ? p.allergies : [],
      };

      if (labReport) {
        return ApiResponse.success(res, 'Lab investigation retrieved', {
          investigationType: 'lab',
          report: {
            id: labReport._id,
            requestId: labReport.requestId,
            testName: labReport.testName,
            testCode: labReport.testCode,
            category: labReport.category,
            priority: labReport.priority,
            status: labReport.status,
            clinicalNotes: labReport.clinicalNotes,
            department: labReport.department,
            testDate: labReport.testDate,
            sampleType: labReport.sampleType,
            sampleContainer: labReport.sampleContainer,
            sampleCondition: labReport.sampleCondition,
            sampleId: labReport.sampleId,
            sampleCollectedAt: labReport.sampleCollectedAt,
            collectedBy: labReport.collectedBy,
            sampleReceivedAt: labReport.sampleReceivedAt,
            processingStartedAt: labReport.processingStartedAt,
            processingCompletedAt: labReport.processingCompletedAt,
            processedBy: labReport.processedBy,
            results: labReport.results || [],
            resultsEnteredAt: labReport.resultsEnteredAt,
            technicianNotes: labReport.technicianNotes,
            isCritical: labReport.isCritical,
            criticalSeverity: labReport.criticalSeverity,
            criticalNotified: labReport.criticalNotified,
            criticalAcknowledged: labReport.criticalAcknowledged,
            criticalAcknowledgedAt: labReport.criticalAcknowledgedAt,
            criticalNotes: labReport.criticalNotes,
            verifiedAt: labReport.verifiedAt,
            verifiedBy: labReport.verifiedBy,
            verificationNotes: labReport.verificationNotes,
            documentUrl: labReport.documentUrl,
            reportStatus: labReport.reportStatus,
            reportNumber: labReport.reportNumber,
            isPublished: labReport.isPublished,
            publishedAt: labReport.publishedAt,
            generatedAt: labReport.generatedAt,
            version: labReport.version,
            billingStatus: labReport.billingStatus,
            price: labReport.price,
            rejectionReason: labReport.rejectionReason,
            notes: labReport.notes,
            createdAt: labReport.createdAt,
            updatedAt: labReport.updatedAt,
          },
          patient: patientFormatted,
        });
      }

      return ApiResponse.success(res, 'Radiology investigation retrieved', {
        investigationType: 'radiology',
        report: {
          id: radReport._id,
          requestId: radReport.requestId,
          examinationName: radReport.examinationName,
          modality: radReport.modality,
          bodyPart: radReport.bodyPart,
          studyType: radReport.studyType,
          priority: radReport.priority,
          status: radReport.status,
          clinicalIndication: radReport.clinicalIndication,
          department: radReport.department,
          examinationDate: radReport.examinationDate,
          scheduledDate: radReport.scheduledDate,
          scheduledTime: radReport.scheduledTime,
          scheduledRoom: radReport.scheduledRoom,
          assignedStaff: radReport.assignedStaff,
          preparationStatus: radReport.preparationStatus,
          preparationNotes: radReport.preparationNotes,
          consentObtained: radReport.consentObtained,
          studyNotes: radReport.studyNotes,
          studyStartedAt: radReport.studyStartedAt,
          studyCompletedAt: radReport.studyCompletedAt,
          performedBy: radReport.performedBy,
          findings: radReport.findings,
          impression: radReport.impression,
          reportDraft: radReport.reportDraft,
          reportSubmittedAt: radReport.reportSubmittedAt,
          isCritical: radReport.isCritical,
          criticalSeverity: radReport.criticalSeverity,
          criticalNotified: radReport.criticalNotified,
          criticalAcknowledged: radReport.criticalAcknowledged,
          criticalAcknowledgedAt: radReport.criticalAcknowledgedAt,
          criticalNotes: radReport.criticalNotes,
          verifiedAt: radReport.verifiedAt,
          verifiedBy: radReport.verifiedBy,
          verificationNotes: radReport.verificationNotes,
          documentUrl: radReport.documentUrl,
          createdAt: radReport.createdAt,
          updatedAt: radReport.updatedAt,
        },
        patient: patientFormatted,
      });
    } catch (error) {
      logger.error('Error fetching investigation by ID:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/investigations/:id/download
   * Download official binary PDF for doctor's patient investigation
   */
  async downloadInvestigationReport(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const report = await LabReport.findById(id)
        .populate('patient', 'firstName lastName dateOfBirth gender phone address')
        .populate('doctor', 'firstName lastName specialization department')
        .populate('verifiedBy', 'firstName lastName')
        .populate('processedBy', 'firstName lastName');

      if (!report) {
        throw new ApiError(404, 'Investigation not found.');
      }

      if (String(report.doctor?._id || report.doctor) !== String(doctorId) && req.user.roleName !== 'SUPER_ADMIN') {
        throw new ApiError(403, 'You are not authorized to access this patient investigation report.');
      }

      if (!['Verified', 'Completed'].includes(report.status)) {
        throw new ApiError(400, 'Cannot download a report for an unverified investigation.');
      }

      const { buildLabReportPdf } = require('../services/labReportPdf.service');
      const buffer = buildLabReportPdf(report);

      report.accessAudit = report.accessAudit || [];
      report.accessAudit.push({
        action: 'DOWNLOAD',
        userId: doctorId,
        userName: `Dr. ${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(),
        userRole: 'DOCTOR',
        timestamp: new Date(),
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
        version: report.version || 1,
      });
      await report.save();

      const filename = `LabReport-${report.requestId || report.reportNumber || 'Investigation'}-v${report.version || 1}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/investigations/:id/preview
   * Inline PDF stream for doctor's patient investigation
   */
  async previewInvestigationReport(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const report = await LabReport.findById(id)
        .populate('patient', 'firstName lastName dateOfBirth gender phone address')
        .populate('doctor', 'firstName lastName specialization department')
        .populate('verifiedBy', 'firstName lastName')
        .populate('processedBy', 'firstName lastName');

      if (!report) {
        throw new ApiError(404, 'Investigation not found.');
      }

      if (String(report.doctor?._id || report.doctor) !== String(doctorId) && req.user.roleName !== 'SUPER_ADMIN') {
        throw new ApiError(403, 'You are not authorized to preview this patient investigation report.');
      }

      if (!['Verified', 'Completed'].includes(report.status)) {
        throw new ApiError(400, 'Cannot preview a report for an unverified investigation.');
      }

      const { buildLabReportPdf } = require('../services/labReportPdf.service');
      const buffer = buildLabReportPdf(report);

      const filename = `LabReport-${report.requestId || report.reportNumber || 'Investigation'}-v${report.version || 1}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/investigations/lab
   * Create a new laboratory investigation request.
   * Only the authenticated doctor can order tests for their assigned patients.
   */
  async createLabInvestigation(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        patientId,
        testName,
        testCode,
        category,
        priority,
        clinicalNotes,
        department,
        appointmentId,
      } = req.body;

      // Validate required fields
      if (!patientId || !testName) {
        throw new ApiError(400, 'Patient and test name are required.');
      }

      if (!mongoose.Types.ObjectId.isValid(patientId)) {
        throw new ApiError(400, 'Invalid patient identifier.');
      }

      // Validate patient exists and is a patient
      const patient = await User.findOne({ _id: patientId, roleName: 'PATIENT' }).select('_id firstName lastName patientId').lean();
      if (!patient) {
        throw new ApiError(404, 'Patient not found.');
      }

      // Validate priority
      const validPriorities = ['Routine', 'Urgent', 'STAT'];
      const finalPriority = validPriorities.includes(priority) ? priority : 'Routine';

      // Validate category
      const validCategories = ['Hematology', 'Biochemistry', 'Microbiology', 'Immunology', 'Pathology', 'Urinalysis', 'General'];
      const finalCategory = validCategories.includes(category) ? category : 'General';

      // Create the lab report/request
      const newLabReport = new LabReport({
        patient: patientId,
        doctor: doctorId,
        testName: testName.trim(),
        testCode: testCode ? testCode.trim().toUpperCase() : '',
        category: finalCategory,
        priority: finalPriority,
        clinicalNotes: clinicalNotes ? clinicalNotes.trim() : '',
        department: department ? department.trim() : (req.user.department || 'General OPD'),
        status: 'Pending',
        testDate: new Date(),
      });

      await newLabReport.save();

      // Audit log
      try {
        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'CREATE_LAB_INVESTIGATION',
          module: 'investigations',
          resourceId: String(newLabReport._id),
          details: {
            testName: newLabReport.testName,
            category: newLabReport.category,
            priority: newLabReport.priority,
            patientId: String(patientId),
            requestId: newLabReport.requestId,
          },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        });
      } catch (logErr) {
        logger.warn('Failed to write audit log for lab investigation creation:', logErr);
      }

      return ApiResponse.created(res, 'Laboratory investigation request created successfully', {
        id: newLabReport._id,
        requestId: newLabReport.requestId,
        testName: newLabReport.testName,
        status: newLabReport.status,
        priority: newLabReport.priority,
        category: newLabReport.category,
        createdAt: newLabReport.createdAt,
      });
    } catch (error) {
      logger.error('Error creating lab investigation:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/investigations/radiology
   * Create a new radiology/imaging request.
   */
  async createRadiologyInvestigation(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        patientId,
        examinationName,
        modality,
        bodyPart,
        clinicalIndication,
        priority,
        department,
        studyType,
      } = req.body;

      if (!patientId || !examinationName) {
        throw new ApiError(400, 'Patient and examination name are required.');
      }

      if (!mongoose.Types.ObjectId.isValid(patientId)) {
        throw new ApiError(400, 'Invalid patient identifier.');
      }

      const patient = await User.findOne({ _id: patientId, roleName: 'PATIENT' }).select('_id firstName lastName patientId').lean();
      if (!patient) {
        throw new ApiError(404, 'Patient not found.');
      }

      const validModalities = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan'];
      const finalModality = validModalities.includes(modality) ? modality : 'X-Ray';

      const validPriorities = ['Routine', 'Urgent', 'STAT'];
      const finalPriority = validPriorities.includes(priority) ? priority : 'Routine';

      const newRadReport = new RadiologyReport({
        patient: patientId,
        doctor: doctorId,
        examinationName: examinationName.trim(),
        modality: finalModality,
        bodyPart: bodyPart ? bodyPart.trim() : '',
        clinicalIndication: clinicalIndication ? clinicalIndication.trim() : '',
        priority: finalPriority,
        department: department ? department.trim() : 'Radiology',
        studyType: studyType ? studyType.trim() : '',
        status: 'Pending',
        examinationDate: new Date(),
      });

      await newRadReport.save();

      // Audit log
      try {
        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'CREATE_RADIOLOGY_INVESTIGATION',
          module: 'investigations',
          resourceId: String(newRadReport._id),
          details: {
            examinationName: newRadReport.examinationName,
            modality: newRadReport.modality,
            priority: newRadReport.priority,
            patientId: String(patientId),
            requestId: newRadReport.requestId,
          },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        });
      } catch (logErr) {
        logger.warn('Failed to write audit log for radiology investigation creation:', logErr);
      }

      return ApiResponse.created(res, 'Radiology investigation request created successfully', {
        id: newRadReport._id,
        requestId: newRadReport.requestId,
        examinationName: newRadReport.examinationName,
        modality: newRadReport.modality,
        status: newRadReport.status,
        priority: newRadReport.priority,
        createdAt: newRadReport.createdAt,
      });
    } catch (error) {
      logger.error('Error creating radiology investigation:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/investigations/:id/cancel
   * Cancel a pending investigation request (lab or radiology).
   * Can only cancel Pending, Accepted, or Scheduled statuses.
   */
  async cancelInvestigation(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { reason = '' } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid investigation identifier.');
      }

      const nonCancellableStatuses = ['Verified', 'Completed', 'Processing', 'Result Pending', 'In Progress'];

      // Try lab first
      const labReport = await LabReport.findById(id);
      if (labReport) {
        if (String(labReport.doctor) !== String(doctorId) && req.user.roleName !== 'SUPER_ADMIN') {
          throw new ApiError(403, 'You are not authorized to cancel this investigation.');
        }
        if (labReport.status === 'Cancelled') {
          throw new ApiError(400, 'Investigation is already cancelled.');
        }
        if (nonCancellableStatuses.includes(labReport.status)) {
          throw new ApiError(400, `Cannot cancel an investigation in status "${labReport.status}". Contact the laboratory team.`);
        }
        const prevStatus = labReport.status;
        labReport.status = 'Cancelled';
        if (reason.trim()) labReport.notes = `Cancelled by doctor: ${reason.trim()}`;
        await labReport.save();

        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'CANCEL_LAB_INVESTIGATION',
          module: 'investigations',
          resourceId: String(labReport._id),
          details: { previousStatus: prevStatus, reason: reason.trim() },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        }).catch((e) => logger.warn('Audit log failed:', e));

        return ApiResponse.success(res, 'Lab investigation cancelled', { id: labReport._id, status: 'Cancelled' });
      }

      // Try radiology
      const radReport = await RadiologyReport.findById(id);
      if (radReport) {
        if (String(radReport.doctor) !== String(doctorId) && req.user.roleName !== 'SUPER_ADMIN') {
          throw new ApiError(403, 'You are not authorized to cancel this investigation.');
        }
        if (radReport.status === 'Cancelled') {
          throw new ApiError(400, 'Investigation is already cancelled.');
        }
        const radNonCancellable = ['Verified', 'Completed', 'In Progress'];
        if (radNonCancellable.includes(radReport.status)) {
          throw new ApiError(400, `Cannot cancel an investigation in status "${radReport.status}". Contact the radiology team.`);
        }
        const prevStatus = radReport.status;
        radReport.status = 'Cancelled';
        if (reason.trim()) radReport.studyNotes = `Cancelled by doctor: ${reason.trim()}`;
        await radReport.save();

        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'CANCEL_RADIOLOGY_INVESTIGATION',
          module: 'investigations',
          resourceId: String(radReport._id),
          details: { previousStatus: prevStatus, reason: reason.trim() },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        }).catch((e) => logger.warn('Audit log failed:', e));

        return ApiResponse.success(res, 'Radiology investigation cancelled', { id: radReport._id, status: 'Cancelled' });
      }

      throw new ApiError(404, 'Investigation not found.');
    } catch (error) {
      logger.error('Error cancelling investigation:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/investigations/:id/acknowledge-critical
   * Acknowledge a critical lab or radiology result.
   */
  async acknowledgeCriticalResult(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { notes = '' } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ApiError(400, 'Invalid investigation identifier.');
      }

      const labReport = await LabReport.findById(id);
      if (labReport) {
        if (String(labReport.doctor) !== String(doctorId) && req.user.roleName !== 'SUPER_ADMIN') {
          throw new ApiError(403, 'Not authorized.');
        }
        if (!labReport.isCritical) {
          throw new ApiError(400, 'This result is not flagged as critical.');
        }
        labReport.criticalAcknowledged = true;
        labReport.criticalAcknowledgedAt = new Date();
        labReport.criticalAcknowledgedBy = doctorId;
        if (notes.trim()) labReport.criticalNotes = notes.trim();
        await labReport.save();

        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'ACKNOWLEDGE_CRITICAL_LAB_RESULT',
          module: 'investigations',
          resourceId: String(labReport._id),
          details: { notes: notes.trim() },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        }).catch((e) => logger.warn('Audit log failed:', e));

        return ApiResponse.success(res, 'Critical result acknowledged', { id: labReport._id, criticalAcknowledged: true });
      }

      const radReport = await RadiologyReport.findById(id);
      if (radReport) {
        if (String(radReport.doctor) !== String(doctorId) && req.user.roleName !== 'SUPER_ADMIN') {
          throw new ApiError(403, 'Not authorized.');
        }
        if (!radReport.isCritical) {
          throw new ApiError(400, 'This result is not flagged as critical.');
        }
        radReport.criticalAcknowledged = true;
        radReport.criticalAcknowledgedAt = new Date();
        radReport.criticalAcknowledgedBy = doctorId;
        if (notes.trim()) radReport.criticalNotes = notes.trim();
        await radReport.save();

        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'ACKNOWLEDGE_CRITICAL_RADIOLOGY_RESULT',
          module: 'investigations',
          resourceId: String(radReport._id),
          details: { notes: notes.trim() },
          status: 'SUCCESS',
          ipAddress: req.ip || '',
          userAgent: req.headers['user-agent'] || '',
        }).catch((e) => logger.warn('Audit log failed:', e));

        return ApiResponse.success(res, 'Critical result acknowledged', { id: radReport._id, criticalAcknowledged: true });
      }

      throw new ApiError(404, 'Investigation not found.');
    } catch (error) {
      logger.error('Error acknowledging critical result:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/investigations/lab-catalog
   * Return the configured laboratory test catalog for the requesting doctor.
   */
  async getLabTestCatalog(req, res, next) {
    try {
      const { search = '', category = '' } = req.query;

      const query = { isActive: true };
      if (category && category !== 'all') query.category = category;
      if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        query.$or = [
          { testName: searchRegex },
          { testCode: searchRegex },
          { description: searchRegex },
        ];
      }

      const tests = await LabTest.find(query)
        .select('testCode testName category description sampleType sampleContainer fastingRequired turnaroundTimeHours price parameters')
        .sort({ category: 1, testName: 1 })
        .limit(100)
        .lean();

      return ApiResponse.success(res, 'Lab test catalog retrieved', { tests });
    } catch (error) {
      logger.error('Error fetching lab test catalog:', error);
      next(error);
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // ── 8. CLINICAL FOLLOW-UPS MODULE ────────────────────────────────
  // ══════════════════════════════════════════════════════════════════

  /**
   * Helper to fetch and unify doctor follow-ups from appointments and consultations
   */
  async _fetchUnifiedFollowUps(doctorId) {
    const { todayStart, todayEnd } = this.getTodayRange();

    // 1. Appointments that are follow-ups
    const appointments = await Appointment.find({
      doctor: doctorId,
      $or: [
        { appointmentType: 'Follow-up' },
        { reason: /follow-?up/i },
        { relatedConsultation: { $ne: null } },
      ],
    })
      .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup allergies email')
      .populate('relatedConsultation', 'diagnosis clinicalNotes consultationDate treatment vitals')
      .sort({ appointmentDate: 1, appointmentTime: 1 })
      .lean();

    const linkedConsultationIds = new Set();
    const unified = [];

    appointments.forEach((apt) => {
      const p = apt.patient || {};
      const aptDate = new Date(apt.appointmentDate);
      const isPast = aptDate < todayStart;
      const isToday = aptDate >= todayStart && aptDate <= todayEnd;

      let timelineStatus;
      if (apt.status === 'Completed') {
        timelineStatus = 'completed';
      } else if (apt.status === 'No Show') {
        timelineStatus = 'missed';
      } else if (apt.status === 'Cancelled') {
        timelineStatus = 'cancelled';
      } else if (isPast) {
        timelineStatus = 'overdue';
      } else if (isToday) {
        timelineStatus = 'due_today';
      } else {
        timelineStatus = 'upcoming';
      }

      const isOverdue = isPast && !['Completed', 'Cancelled', 'No Show'].includes(apt.status);

      if (apt.relatedConsultation?._id) {
        linkedConsultationIds.add(String(apt.relatedConsultation._id));
      }

      let age = null;
      if (p.dateOfBirth) {
        age = Math.floor((Date.now() - new Date(p.dateOfBirth).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
      }

      unified.push({
        id: String(apt._id),
        source: 'appointment',
        appointmentId: String(apt._id),
        appointmentType: apt.appointmentType || 'Follow-up',
        followUpType: apt.followUpType || 'In-Person',
        priority: apt.priority || 'Normal',
        followUpDate: apt.appointmentDate,
        followUpTime: apt.appointmentTime || '10:00 AM',
        status: apt.status || 'Confirmed',
        timelineStatus,
        isOverdue,
        reason: apt.reason || 'Clinical Follow-up Review',
        notes: apt.notes || '',
        cancellationReason: apt.cancellationReason || '',
        department: apt.department || 'General Medicine',
        consultationFee: apt.consultationFee || 0,
        reminderSent: apt.reminderSent || false,
        reminderSentAt: apt.reminderSentAt || null,
        patient: {
          id: p._id || null,
          patientMongoId: p._id || null,
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          name: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          firstName: p.firstName || '',
          lastName: p.lastName || '',
          phone: p.phone || '—',
          email: p.email || '',
          gender: p.gender || '—',
          age: age !== null ? `${age} yrs` : '—',
          bloodGroup: p.bloodGroup || '—',
          allergies: Array.isArray(p.allergies) ? p.allergies : [],
        },
        relatedConsultation: apt.relatedConsultation
          ? {
              id: apt.relatedConsultation._id,
              diagnosis: apt.relatedConsultation.diagnosis,
              clinicalNotes: apt.relatedConsultation.clinicalNotes,
              consultationDate: apt.relatedConsultation.consultationDate,
              treatment: apt.relatedConsultation.treatment,
              vitals: apt.relatedConsultation.vitals || null,
            }
          : null,
        createdAt: apt.createdAt,
        updatedAt: apt.updatedAt,
      });
    });

    // 2. Standalone MedicalRecords with scheduled followUpDate without appointment
    const standaloneConsultations = await MedicalRecord.find({
      doctor: doctorId,
      followUpDate: { $ne: null },
      _id: { $nin: Array.from(linkedConsultationIds) },
    })
      .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup allergies email')
      .sort({ followUpDate: 1 })
      .lean();

    standaloneConsultations.forEach((rec) => {
      const p = rec.patient || {};
      const fDate = new Date(rec.followUpDate);
      const isPast = fDate < todayStart;
      const isToday = fDate >= todayStart && fDate <= todayEnd;

      let timelineStatus;
      if (isPast) {
        timelineStatus = 'overdue';
      } else if (isToday) {
        timelineStatus = 'due_today';
      } else {
        timelineStatus = 'upcoming';
      }

      let age = null;
      if (p.dateOfBirth) {
        age = Math.floor((Date.now() - new Date(p.dateOfBirth).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
      }

      unified.push({
        id: `rec_${rec._id}`,
        source: 'consultation',
        consultationId: String(rec._id),
        appointmentId: null,
        appointmentType: 'Follow-up',
        followUpType: 'In-Person',
        priority: isPast ? 'High' : 'Normal',
        followUpDate: rec.followUpDate,
        followUpTime: '10:00 AM',
        status: isPast ? 'Pending' : 'Scheduled',
        timelineStatus,
        isOverdue: isPast,
        reason: `Follow-up Review: ${rec.diagnosis || 'Clinical Assessment'}`,
        notes: rec.treatment || rec.clinicalNotes || '',
        cancellationReason: '',
        department: 'General Medicine',
        consultationFee: 0,
        reminderSent: false,
        reminderSentAt: null,
        patient: {
          id: p._id || null,
          patientMongoId: p._id || null,
          patientId: p.patientId || `HMS-P-${String(p._id || '').slice(-4).toUpperCase()}`,
          name: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          firstName: p.firstName || '',
          lastName: p.lastName || '',
          phone: p.phone || '—',
          email: p.email || '',
          gender: p.gender || '—',
          age: age !== null ? `${age} yrs` : '—',
          bloodGroup: p.bloodGroup || '—',
          allergies: Array.isArray(p.allergies) ? p.allergies : [],
        },
        relatedConsultation: {
          id: rec._id,
          diagnosis: rec.diagnosis,
          clinicalNotes: rec.clinicalNotes,
          consultationDate: rec.consultationDate,
          treatment: rec.treatment,
          vitals: rec.vitals || null,
        },
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
      });
    });

    return unified;
  }

  /**
   * GET /api/v1/doctor/follow-ups/summary
   * Provides real-time metrics for follow-ups (mutually exclusive counts)
   */
  async getFollowUpsSummary(req, res, next) {
    try {
      const doctorId = req.user._id;
      const followUps = await this._fetchUnifiedFollowUps(doctorId);

      const summary = {
        total: followUps.length,
        dueToday: followUps.filter((f) => f.timelineStatus === 'due_today').length,
        upcoming: followUps.filter((f) => f.timelineStatus === 'upcoming').length,
        overdue: followUps.filter((f) => f.timelineStatus === 'overdue').length,
        completed: followUps.filter((f) => f.timelineStatus === 'completed').length,
        missed: followUps.filter((f) => f.timelineStatus === 'missed').length,
        cancelled: followUps.filter((f) => f.timelineStatus === 'cancelled').length,
      };

      return ApiResponse.success(res, 'Follow-ups summary retrieved', summary);
    } catch (error) {
      logger.error('Error fetching follow-ups summary:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/follow-ups
   * Filtered, paginated, and searchable list of follow-ups for authenticated doctor
   */
  async getFollowUps(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        timeline = 'all',
        status = 'all',
        priority = 'all',
        type = 'all',
        search = '',
        dateFrom = '',
        dateTo = '',
        sortBy = 'dueDate_asc',
        page = 1,
        limit = 20,
      } = req.query;

      let list = await this._fetchUnifiedFollowUps(doctorId);

      // Filter: timeline ('all' | 'due_today' | 'upcoming' | 'overdue' | 'completed' | 'missed')
      if (timeline && timeline !== 'all') {
        list = list.filter((item) => item.timelineStatus === timeline);
      }

      // Filter: status ('all' | 'Confirmed' | 'Scheduled' | 'Completed' | 'Cancelled' | 'Rescheduled' | 'No Show')
      if (status && status !== 'all') {
        list = list.filter((item) => item.status.toLowerCase() === status.toLowerCase());
      }

      // Filter: priority ('all' | 'Normal' | 'Urgent' | 'High')
      if (priority && priority !== 'all') {
        list = list.filter((item) => item.priority.toLowerCase() === priority.toLowerCase());
      }

      // Filter: type ('all' | 'In-Person' | 'Teleconsultation' | 'Home Visit')
      if (type && type !== 'all') {
        list = list.filter((item) => (item.followUpType || '').toLowerCase() === type.toLowerCase());
      }

      // Filter: date range
      if (dateFrom) {
        const from = new Date(dateFrom);
        from.setHours(0, 0, 0, 0);
        list = list.filter((item) => new Date(item.followUpDate) >= from);
      }
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        list = list.filter((item) => new Date(item.followUpDate) <= to);
      }

      // Filter: search (patient name, ID, reason, notes, diagnosis)
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        list = list.filter((item) =>
          item.patient.name.toLowerCase().includes(q) ||
          item.patient.patientId.toLowerCase().includes(q) ||
          (item.reason || '').toLowerCase().includes(q) ||
          (item.notes || '').toLowerCase().includes(q) ||
          (item.relatedConsultation?.diagnosis || '').toLowerCase().includes(q)
        );
      }

      // Sort
      if (sortBy === 'dueDate_desc') {
        list.sort((a, b) => new Date(b.followUpDate) - new Date(a.followUpDate));
      } else if (sortBy === 'name_asc') {
        list.sort((a, b) => a.patient.name.localeCompare(b.patient.name));
      } else if (sortBy === 'priority') {
        const order = { High: 3, Urgent: 2, Normal: 1 };
        list.sort((a, b) => (order[b.priority] || 0) - (order[a.priority] || 0));
      } else {
        // default: dueDate_asc (nearest due date first)
        list.sort((a, b) => new Date(a.followUpDate) - new Date(b.followUpDate));
      }

      const total = list.length;
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 20);
      const skip = (pageNum - 1) * limitNum;
      const paginated = list.slice(skip, skip + limitNum);

      return ApiResponse.success(res, 'Follow-ups retrieved', {
        followUps: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(total / limitNum) || 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor follow-ups:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/follow-ups/:id
   * Details of a single follow-up, associated patient, and past consultation
   */
  async getFollowUpById(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const followUps = await this._fetchUnifiedFollowUps(doctorId);
      const found = followUps.find((f) => f.id === String(id));

      if (!found) {
        throw new ApiError(404, 'Follow-up not found or not assigned to this doctor.');
      }

      // Audit log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'FOLLOW_UP_DETAILS_ACCESS',
        module: 'follow-ups',
        resourceId: String(id),
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Follow-up details retrieved', { followUp: found });
    } catch (error) {
      logger.error('Error fetching follow-up by ID:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/follow-ups
   * Create and schedule a new clinical follow-up for a patient
   */
  async createFollowUp(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        patientId,
        followUpDate,
        followUpTime = '10:00 AM',
        reason,
        notes = '',
        followUpType = 'In-Person',
        priority = 'Normal',
        relatedConsultationId = null,
        sendNotification = true,
      } = req.body;

      if (!patientId || !mongoose.Types.ObjectId.isValid(patientId)) {
        throw new ApiError(400, 'A valid patient identifier is required.');
      }

      if (!followUpDate) {
        throw new ApiError(400, 'Scheduled follow-up date is required.');
      }

      const parsedDate = new Date(followUpDate);
      if (isNaN(parsedDate.getTime())) {
        throw new ApiError(400, 'Invalid follow-up date format.');
      }

      if (!reason || !reason.trim()) {
        throw new ApiError(400, 'Reason for follow-up is required.');
      }

      // Verify patient exists
      const patient = await User.findById(patientId);
      if (!patient) {
        throw new ApiError(404, 'Patient record not found.');
      }

      // Verify doctor info
      const doctor = await User.findById(doctorId);
      if (!doctor) {
        throw new ApiError(404, 'Doctor record not found.');
      }

      const cleanTime = followUpTime.trim();

      // Check slot availability (conflict prevention)
      const conflict = await Appointment.findOne({
        doctor: doctorId,
        appointmentDate: parsedDate,
        appointmentTime: cleanTime,
        status: { $in: ['Pending', 'Confirmed', 'Scheduled', 'Waiting', 'In-Progress'] },
      });

      if (conflict) {
        throw new ApiError(409, `You already have an appointment scheduled at ${cleanTime} on this date.`);
      }

      // Duplicate prevention: check if an identical follow-up was created in the last 45 seconds
      const recentDuplicate = await Appointment.findOne({
        doctor: doctorId,
        patient: patientId,
        appointmentDate: parsedDate,
        appointmentTime: cleanTime,
        reason: reason.trim(),
        createdAt: { $gte: new Date(Date.now() - 45000) },
      });

      if (recentDuplicate) {
        throw new ApiError(400, 'A duplicate follow-up request was recently submitted. Please check the follow-up list.');
      }

      // Create new Appointment record for the follow-up
      const apt = new Appointment({
        patient: patientId,
        doctor: doctorId,
        department: doctor.department || 'General Medicine',
        appointmentDate: parsedDate,
        appointmentTime: cleanTime,
        status: 'Confirmed',
        appointmentType: 'Follow-up',
        followUpType: ['In-Person', 'Teleconsultation', 'Home Visit'].includes(followUpType) ? followUpType : 'In-Person',
        priority: ['Normal', 'Urgent', 'High'].includes(priority) ? priority : 'Normal',
        reason: reason.trim(),
        notes: notes ? notes.trim() : '',
        relatedConsultation: relatedConsultationId && mongoose.Types.ObjectId.isValid(relatedConsultationId) ? relatedConsultationId : null,
        consultationFee: 0,
      });

      await apt.save();

      // If related consultation exists, update MedicalRecord.followUpDate
      if (relatedConsultationId && mongoose.Types.ObjectId.isValid(relatedConsultationId)) {
        await MedicalRecord.findByIdAndUpdate(relatedConsultationId, {
          followUpDate: parsedDate,
        });
      }

      // Patient in-app notification
      if (sendNotification) {
        const docName = `Dr. ${doctor.firstName} ${doctor.lastName || ''}`.trim();
        const formattedDate = parsedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

        await Notification.create({
          recipient: patient._id,
          title: 'Clinical Follow-up Scheduled',
          message: `${docName} has scheduled a clinical follow-up for you on ${formattedDate} at ${cleanTime}. Reason: ${reason.trim()}.`,
          type: 'appointment',
          module: 'follow-ups',
          priority: priority === 'Urgent' ? 'high' : 'medium',
          relatedId: apt._id,
          hospital: doctor.hospital || null,
        }).catch((e) => logger.warn('Follow-up notification creation failed:', e));

        // Attempt email notification if configured
        if (patient.email) {
          emailService.sendFollowUpReminderEmail({
            to: patient.email,
            patientName: `${patient.firstName} ${patient.lastName || ''}`.trim(),
            doctorName: docName,
            department: doctor.department || 'General Medicine',
            followUpDate: parsedDate,
            followUpTime: cleanTime,
            reason: reason.trim(),
            instructions: notes ? notes.trim() : '',
            isOverdue: false,
          }).catch((e) => logger.warn('Follow-up email delivery failed:', e));
        }
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'CREATE_FOLLOW_UP',
        module: 'follow-ups',
        resourceId: String(apt._id),
        details: {
          patientId: String(patientId),
          appointmentDate: parsedDate,
          appointmentTime: cleanTime,
          reason: reason.trim(),
          priority,
        },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.created(res, 'Follow-up scheduled successfully', {
        id: apt._id,
        patientName: `${patient.firstName} ${patient.lastName || ''}`.trim(),
        appointmentDate: apt.appointmentDate,
        appointmentTime: apt.appointmentTime,
        status: apt.status,
        reason: apt.reason,
      });
    } catch (error) {
      logger.error('Error creating follow-up:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/follow-ups/:id/reschedule
   * Reschedule an existing follow-up appointment
   */
  async rescheduleFollowUp(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { newDate, newTime, reason = '' } = req.body;

      if (!newDate || !newTime) {
        throw new ApiError(400, 'New appointment date and time are required.');
      }

      const parsedDate = new Date(newDate);
      if (isNaN(parsedDate.getTime())) {
        throw new ApiError(400, 'Invalid follow-up date format.');
      }

      const cleanTime = newTime.trim();

      // Check slot availability (exclude current appointment)
      const conflict = await Appointment.findOne({
        _id: { $ne: id },
        doctor: doctorId,
        appointmentDate: parsedDate,
        appointmentTime: cleanTime,
        status: { $in: ['Pending', 'Confirmed', 'Scheduled', 'Waiting', 'In-Progress'] },
      });

      if (conflict) {
        throw new ApiError(409, `You already have an appointment scheduled at ${cleanTime} on this date.`);
      }

      let apt = null;

      if (id.startsWith('rec_')) {
        // Standalone consultation follow-up: promote to formal appointment
        const recId = id.slice(4);
        const rec = await MedicalRecord.findOne({ _id: recId, doctor: doctorId });
        if (!rec) {
          throw new ApiError(404, 'Consultation follow-up record not found.');
        }

        const doctor = await User.findById(doctorId);
        apt = new Appointment({
          patient: rec.patient,
          doctor: doctorId,
          department: doctor?.department || 'General Medicine',
          appointmentDate: parsedDate,
          appointmentTime: cleanTime,
          status: 'Rescheduled',
          appointmentType: 'Follow-up',
          reason: `Follow-up: ${rec.diagnosis || 'Clinical Review'}`,
          notes: reason ? `Rescheduled: ${reason.trim()}` : '',
          relatedConsultation: rec._id,
        });
        await apt.save();

        rec.followUpDate = parsedDate;
        await rec.save();
      } else {
        apt = await Appointment.findOne({ _id: id, doctor: doctorId });
        if (!apt) {
          throw new ApiError(404, 'Follow-up appointment not found or not assigned to you.');
        }

        if (apt.status === 'Completed') {
          throw new ApiError(400, 'Cannot reschedule an appointment that has already been completed.');
        }
        if (apt.status === 'Cancelled') {
          throw new ApiError(400, 'Cannot reschedule a cancelled appointment.');
        }

        apt.appointmentDate = parsedDate;
        apt.appointmentTime = cleanTime;
        apt.status = 'Rescheduled';
        if (reason.trim()) {
          apt.notes = apt.notes ? `${apt.notes}\nRescheduled: ${reason.trim()}` : `Rescheduled: ${reason.trim()}`;
        }
        await apt.save();

        if (apt.relatedConsultation) {
          await MedicalRecord.findByIdAndUpdate(apt.relatedConsultation, { followUpDate: parsedDate });
        }
      }

      // Notify patient
      const patient = await User.findById(apt.patient);
      if (patient) {
        const formattedDate = parsedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        await Notification.create({
          recipient: patient._id,
          title: 'Follow-up Rescheduled',
          message: `Your clinical follow-up has been rescheduled to ${formattedDate} at ${cleanTime}.${reason ? ` Reason: ${reason.trim()}` : ''}`,
          type: 'appointment',
          module: 'follow-ups',
          priority: 'medium',
          relatedId: apt._id,
        }).catch((e) => logger.warn('Reschedule notification failed:', e));
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'RESCHEDULE_FOLLOW_UP',
        module: 'follow-ups',
        resourceId: String(apt._id),
        details: { newDate: parsedDate, newTime: cleanTime, reason: reason.trim() },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Follow-up appointment rescheduled successfully', {
        id: apt._id,
        appointmentDate: apt.appointmentDate,
        appointmentTime: apt.appointmentTime,
        status: apt.status,
      });
    } catch (error) {
      logger.error('Error rescheduling follow-up:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/follow-ups/:id/cancel
   * Cancel an existing follow-up appointment
   */
  async cancelFollowUp(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { reason = '' } = req.body;

      if (id.startsWith('rec_')) {
        const recId = id.slice(4);
        const rec = await MedicalRecord.findOne({ _id: recId, doctor: doctorId });
        if (!rec) {
          throw new ApiError(404, 'Follow-up record not found.');
        }
        rec.followUpDate = null;
        await rec.save();

        await AuditLog.create({
          user: doctorId,
          userEmail: req.user.email,
          userRole: req.user.roleName || 'DOCTOR',
          action: 'CANCEL_FOLLOW_UP',
          module: 'follow-ups',
          resourceId: String(rec._id),
          details: { reason: reason.trim() },
          status: 'SUCCESS',
        }).catch((e) => logger.warn('Audit log failed:', e));

        return ApiResponse.success(res, 'Follow-up cancelled successfully', { id, status: 'Cancelled' });
      }

      const apt = await Appointment.findOne({ _id: id, doctor: doctorId });
      if (!apt) {
        throw new ApiError(404, 'Follow-up appointment not found or not assigned to you.');
      }

      if (apt.status === 'Completed') {
        throw new ApiError(400, 'Cannot cancel an appointment that has already been completed.');
      }
      if (apt.status === 'Cancelled') {
        throw new ApiError(400, 'Appointment is already cancelled.');
      }

      apt.status = 'Cancelled';
      apt.cancellationReason = reason.trim() || 'Cancelled by attending physician';
      await apt.save();

      // Notify patient
      await Notification.create({
        recipient: apt.patient,
        title: 'Follow-up Appointment Cancelled',
        message: `Your follow-up appointment on ${new Date(apt.appointmentDate).toDateString()} has been cancelled.${reason ? ` Reason: ${reason.trim()}` : ''}`,
        type: 'appointment',
        module: 'follow-ups',
        priority: 'medium',
        relatedId: apt._id,
      }).catch((e) => logger.warn('Cancellation notification failed:', e));

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'CANCEL_FOLLOW_UP',
        module: 'follow-ups',
        resourceId: String(apt._id),
        details: { reason: apt.cancellationReason },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, 'Follow-up appointment cancelled successfully', {
        id: apt._id,
        status: apt.status,
        cancellationReason: apt.cancellationReason,
      });
    } catch (error) {
      logger.error('Error cancelling follow-up:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/follow-ups/:id/status
   * Update status of follow-up (e.g. Completed, No Show, Confirmed)
   */
  async updateFollowUpStatus(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { status } = req.body;

      const allowedStatuses = ['Confirmed', 'Waiting', 'In-Progress', 'Completed', 'No Show'];
      if (!status || !allowedStatuses.includes(status)) {
        throw new ApiError(400, `Invalid status. Permitted values: ${allowedStatuses.join(', ')}`);
      }

      const { todayEnd } = this.getTodayRange();

      let apt = null;

      if (id.startsWith('rec_')) {
        const recId = id.slice(4);
        const rec = await MedicalRecord.findOne({ _id: recId, doctor: doctorId });
        if (!rec) {
          throw new ApiError(404, 'Follow-up record not found.');
        }

        if (status === 'No Show' && new Date(rec.followUpDate) > todayEnd) {
          throw new ApiError(400, 'Cannot mark a future follow-up as Missed / No Show.');
        }

        const doctor = await User.findById(doctorId);
        apt = new Appointment({
          patient: rec.patient,
          doctor: doctorId,
          department: doctor?.department || 'General Medicine',
          appointmentDate: rec.followUpDate,
          appointmentTime: '10:00 AM',
          status,
          appointmentType: 'Follow-up',
          reason: `Follow-up: ${rec.diagnosis || 'Clinical Review'}`,
          relatedConsultation: rec._id,
        });
        await apt.save();
      } else {
        apt = await Appointment.findOne({ _id: id, doctor: doctorId });
        if (!apt) {
          throw new ApiError(404, 'Follow-up appointment not found.');
        }

        if (status === 'No Show' && new Date(apt.appointmentDate) > todayEnd) {
          throw new ApiError(400, 'Cannot mark a future follow-up as Missed / No Show.');
        }

        apt.status = status;
        await apt.save();
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'UPDATE_FOLLOW_UP_STATUS',
        module: 'follow-ups',
        resourceId: String(apt._id),
        details: { newStatus: status },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, `Follow-up status updated to "${status}"`, {
        id: apt._id,
        status: apt.status,
      });
    } catch (error) {
      logger.error('Error updating follow-up status:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/follow-ups/:id/send-reminder
   * Send on-demand patient reminder or overdue alert
   */
  async sendFollowUpReminder(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const followUps = await this._fetchUnifiedFollowUps(doctorId);
      const found = followUps.find((f) => f.id === String(id));

      if (!found) {
        throw new ApiError(404, 'Follow-up record not found or not assigned to this doctor.');
      }

      if (['Completed', 'Cancelled'].includes(found.status)) {
        throw new ApiError(400, `Cannot send reminder for an appointment with status "${found.status}".`);
      }

      // Spam prevention: Check if reminder was sent within last 2 hours
      if (found.reminderSentAt && Date.now() - new Date(found.reminderSentAt).getTime() < 2 * 60 * 60 * 1000) {
        throw new ApiError(429, 'A reminder was already sent within the last 2 hours. Please try again later.');
      }

      const doctor = await User.findById(doctorId);
      const docName = doctor ? `Dr. ${doctor.firstName} ${doctor.lastName || ''}`.trim() : 'Attending Physician';
      const formattedDate = new Date(found.followUpDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      const isOverdue = found.isOverdue;

      // In-app notification
      if (found.patient.id || found.patient.patientMongoId) {
        const patientTargetId = found.patient.id || found.patient.patientMongoId;
        await Notification.create({
          recipient: patientTargetId,
          title: isOverdue ? 'Overdue Follow-up Notice' : 'Follow-up Appointment Reminder',
          message: isOverdue
            ? `Your clinical follow-up with ${docName} scheduled for ${formattedDate} is overdue. Please contact reception to reschedule or attend.`
            : `Reminder: You have an upcoming follow-up with ${docName} on ${formattedDate} at ${found.followUpTime}. Reason: ${found.reason}.`,
          type: 'appointment',
          module: 'follow-ups',
          priority: isOverdue ? 'urgent' : 'high',
          relatedId: found.appointmentId && mongoose.Types.ObjectId.isValid(found.appointmentId) ? found.appointmentId : null,
          hospital: doctor?.hospital || null,
        }).catch((e) => logger.warn('Notification creation failed:', e));
      }

      // Email delivery
      if (found.patient.email) {
        emailService.sendFollowUpReminderEmail({
          to: found.patient.email,
          patientName: found.patient.name,
          doctorName: docName,
          department: found.department,
          followUpDate: found.followUpDate,
          followUpTime: found.followUpTime,
          reason: found.reason,
          instructions: found.notes,
          isOverdue,
        }).catch((e) => logger.warn('Reminder email failed:', e));
      }

      // Mark reminder sent in Appointment if backed by appointment
      if (found.appointmentId && mongoose.Types.ObjectId.isValid(found.appointmentId)) {
        await Appointment.findByIdAndUpdate(found.appointmentId, {
          reminderSent: true,
          reminderSentAt: new Date(),
        });
      }

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: req.user.roleName || 'DOCTOR',
        action: 'SEND_FOLLOW_UP_REMINDER',
        module: 'follow-ups',
        resourceId: String(id),
        details: { patientId: String(found.patient.id || found.patient.patientMongoId), isOverdue },
        status: 'SUCCESS',
        ipAddress: req.ip || '',
        userAgent: req.headers['user-agent'] || '',
      }).catch((e) => logger.warn('Audit log failed:', e));

      return ApiResponse.success(res, isOverdue ? 'Overdue alert dispatched to patient' : 'Follow-up reminder dispatched to patient', {
        reminderSent: true,
        reminderSentAt: new Date(),
      });
    } catch (error) {
      logger.error('Error sending follow-up reminder:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/follow-ups/patient/:patientId/history
   * Retrieve chronological follow-up and appointment history for a specific patient
   */
  async getPatientFollowUpHistory(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { patientId } = req.params;

      if (!patientId || !mongoose.Types.ObjectId.isValid(patientId)) {
        throw new ApiError(400, 'Invalid patient ID format.');
      }

      const [appointments, consultations] = await Promise.all([
        Appointment.find({ patient: patientId, doctor: doctorId })
          .sort({ appointmentDate: -1 })
          .lean(),
        MedicalRecord.find({ patient: patientId, doctor: doctorId })
          .sort({ consultationDate: -1 })
          .lean(),
      ]);

      return ApiResponse.success(res, 'Patient follow-up history retrieved', {
        appointments,
        consultations,
      });
    } catch (error) {
      logger.error('Error fetching patient follow-up history:', error);
      next(error);
    }
  }

  /**
   * =========================================================================
   * 2c. DOCTOR LEAVE MANAGEMENT METHODS
   * =========================================================================
   */

  /**
   * GET /api/v1/doctor/leave/types
   * Returns configured company leave types, descriptions, entitlements, and rules
   */
  async getLeaveTypesConfig(req, res, next) {
    try {
      const leaveTypes = [
        {
          type: 'Casual Leave',
          code: 'CL',
          description: 'Short notice time off for personal and urgent family matters.',
          defaultDays: 12,
          maxConsecutiveDays: 3,
          allowsHalfDay: true,
          requiresDocument: false,
          color: '#0891b2',
        },
        {
          type: 'Sick Leave',
          code: 'SL',
          description: 'Absence due to illness, medical appointments, or physical recovery.',
          defaultDays: 10,
          maxConsecutiveDays: 7,
          allowsHalfDay: true,
          requiresDocument: true,
          documentNotice: 'Medical certificate recommended for leaves > 2 days',
          color: '#e11d48',
        },
        {
          type: 'Earned Leave',
          code: 'EL',
          description: 'Planned vacation and privileged leave earned over service period.',
          defaultDays: 15,
          maxConsecutiveDays: 14,
          allowsHalfDay: false,
          requiresDocument: false,
          noticeDaysRequired: 7,
          color: '#8b5cf6',
        },
        {
          type: 'Annual Leave',
          code: 'AL',
          description: 'Annual vacation entitlement allocated per calendar/policy year.',
          defaultDays: 15,
          maxConsecutiveDays: 14,
          allowsHalfDay: false,
          requiresDocument: false,
          noticeDaysRequired: 7,
          color: '#3b82f6',
        },
        {
          type: 'Emergency Leave',
          code: 'EML',
          description: 'Critical unforeseen emergencies requiring immediate clinical absence.',
          defaultDays: 5,
          maxConsecutiveDays: 3,
          allowsHalfDay: true,
          requiresDocument: false,
          color: '#f97316',
        },
        {
          type: 'Study/Conference Leave',
          code: 'CME',
          description: 'Continuing medical education, conferences, board examinations, and clinical workshops.',
          defaultDays: 7,
          maxConsecutiveDays: 7,
          allowsHalfDay: false,
          requiresDocument: true,
          color: '#10b981',
        },
        {
          type: 'Unpaid Leave',
          code: 'LWP',
          description: 'Leave without pay subject to special hospital administration approval.',
          defaultDays: 0,
          maxConsecutiveDays: 30,
          allowsHalfDay: true,
          requiresDocument: false,
          color: '#64748b',
        },
        {
          type: 'Maternity/Paternity Leave',
          code: 'MPL',
          description: 'Parental care leave in accordance with statutory hospital guidelines.',
          defaultDays: 90,
          maxConsecutiveDays: 90,
          allowsHalfDay: false,
          requiresDocument: true,
          color: '#ec4899',
        },
        {
          type: 'Compensatory Off',
          code: 'COMP',
          description: 'Compensatory off for working on gazetted hospital holidays or overtime duty.',
          defaultDays: 0,
          maxConsecutiveDays: 2,
          allowsHalfDay: true,
          requiresDocument: false,
          color: '#14b8a6',
        },
      ];

      return ApiResponse.success(res, 'Configured leave types retrieved', { leaveTypes });
    } catch (error) {
      logger.error('Error fetching leave types config:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/leave/summary
   * Aggregates real-time leave metrics, approval counts, upcoming approved leaves, and leave balances
   */
  async getDoctorLeaveSummary(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { hospitalScope, timezone } = await this.resolveDoctorScope(req);
      const { todayStart, todayStr } = this.getTodayRange(timezone);
      const currentYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
      const startOfYear = zonedWallClockToDate(`${currentYear}-01-01`, 0, timezone);
      const nextYearStart = zonedWallClockToDate(`${currentYear + 1}-01-01`, 0, timezone);
      const endOfYear = new Date(nextYearStart.getTime() - 1);

      const doctorUser = await User.findById(doctorId).select('leaveEntitlements department specialization firstName lastName').lean();
      const entitlements = doctorUser?.leaveEntitlements || {
        casualLeave: 12,
        sickLeave: 10,
        annualLeave: 15,
        emergencyLeave: 5,
        studyLeave: 7,
      };

      const doctorOwnerFilter = {
        $or: [{ doctor: doctorId }, { employee: doctorId }],
        ...hospitalScope,
      };

      // Query all leaves for this doctor overlapping current calendar year or currently pending
      const yearLeaves = await Leave.find({
        ...doctorOwnerFilter,
        $or: [
          { startDate: { $lte: endOfYear }, endDate: { $gte: startOfYear } },
          { status: 'Pending' },
        ],
      }).lean();

      // Counts by status
      const pendingCount = yearLeaves.filter((l) => l.status === 'Pending').length;
      const approvedCount = yearLeaves.filter((l) => l.status === 'Approved').length;
      const rejectedCount = yearLeaves.filter((l) => l.status === 'Rejected').length;
      const cancelledCount = yearLeaves.filter((l) => l.status === 'Cancelled').length;

      // Upcoming approved leaves (from today onwards in hospital timezone)
      const upcomingLeaves = await Leave.find({
        ...doctorOwnerFilter,
        status: 'Approved',
        endDate: { $gte: todayStart },
      })
        .sort({ startDate: 1 })
        .lean();

      const upcomingApprovedCount = upcomingLeaves.length;
      const nextUpcomingLeave = upcomingLeaves[0] || null;

      // Calculate used days for approved leaves per type
      const usedDaysByType = {};
      const pendingDaysByType = {};

      for (const l of yearLeaves) {
        const count = Number(l.daysCount) || 1;
        if (l.status === 'Approved') {
          usedDaysByType[l.leaveType] = (usedDaysByType[l.leaveType] || 0) + count;
        } else if (l.status === 'Pending') {
          pendingDaysByType[l.leaveType] = (pendingDaysByType[l.leaveType] || 0) + count;
        }
      }

      // Balance breakdowns
      const balances = [
        {
          leaveType: 'Casual Leave',
          code: 'CL',
          entitled: entitlements.casualLeave ?? 12,
          used: usedDaysByType['Casual Leave'] || 0,
          pending: pendingDaysByType['Casual Leave'] || 0,
          remaining: Math.max(0, (entitlements.casualLeave ?? 12) - (usedDaysByType['Casual Leave'] || 0)),
        },
        {
          leaveType: 'Sick Leave',
          code: 'SL',
          entitled: entitlements.sickLeave ?? 10,
          used: usedDaysByType['Sick Leave'] || 0,
          pending: pendingDaysByType['Sick Leave'] || 0,
          remaining: Math.max(0, (entitlements.sickLeave ?? 10) - (usedDaysByType['Sick Leave'] || 0)),
        },
        {
          leaveType: 'Annual Leave',
          code: 'AL',
          entitled: entitlements.annualLeave ?? 15,
          used: (usedDaysByType['Annual Leave'] || 0) + (usedDaysByType['Earned Leave'] || 0),
          pending: (pendingDaysByType['Annual Leave'] || 0) + (pendingDaysByType['Earned Leave'] || 0),
          remaining: Math.max(0, (entitlements.annualLeave ?? 15) - ((usedDaysByType['Annual Leave'] || 0) + (usedDaysByType['Earned Leave'] || 0))),
        },
        {
          leaveType: 'Emergency Leave',
          code: 'EML',
          entitled: entitlements.emergencyLeave ?? 5,
          used: usedDaysByType['Emergency Leave'] || 0,
          pending: pendingDaysByType['Emergency Leave'] || 0,
          remaining: Math.max(0, (entitlements.emergencyLeave ?? 5) - (usedDaysByType['Emergency Leave'] || 0)),
        },
        {
          leaveType: 'Study/Conference Leave',
          code: 'CME',
          entitled: entitlements.studyLeave ?? 7,
          used: usedDaysByType['Study/Conference Leave'] || 0,
          pending: pendingDaysByType['Study/Conference Leave'] || 0,
          remaining: Math.max(0, (entitlements.studyLeave ?? 7) - (usedDaysByType['Study/Conference Leave'] || 0)),
        },
      ];

      const totalEntitled = balances.reduce((sum, b) => sum + b.entitled, 0);
      const totalUsed = balances.reduce((sum, b) => sum + b.used, 0);
      const totalRemaining = Math.max(0, totalEntitled - totalUsed);

      return ApiResponse.success(res, 'Doctor leave summary retrieved', {
        summary: {
          pendingRequests: pendingCount,
          approvedLeave: approvedCount,
          rejectedRequests: rejectedCount,
          cancelledRequests: cancelledCount,
          upcomingApprovedLeave: upcomingApprovedCount,
          nextUpcomingLeave,
          totalEntitledDays: totalEntitled,
          totalUsedDays: totalUsed,
          totalRemainingDays: totalRemaining,
          policyYear: currentYear,
        },
        balances,
        doctor: {
          id: doctorUser?._id,
          name: `Dr. ${doctorUser?.firstName || ''} ${doctorUser?.lastName || ''}`.trim(),
          department: doctorUser?.department || 'General Medicine',
          specialization: doctorUser?.specialization || 'Clinical Practitioner',
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor leave summary:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/leave/conflicts?startDate=...&endDate=...
   * Pre-check appointment conflicts for a proposed leave date range
   */
  async getDoctorLeaveConflicts(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        throw new ApiError(400, 'Start date and end date are required.');
      }

      const sParts = startDate.split('T')[0].split('-').map(Number);
      const eParts = endDate.split('T')[0].split('-').map(Number);
      const start = new Date(sParts[0], sParts[1] - 1, sParts[2], 0, 0, 0, 0);
      const end = new Date(eParts[0], eParts[1] - 1, eParts[2], 23, 59, 59, 999);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new ApiError(400, 'Invalid date format.');
      }
      if (end < start) {
        throw new ApiError(400, 'End date cannot be earlier than start date.');
      }

      const conflictingAppointments = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: start, $lte: end },
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'In-Progress', 'Waiting', 'Checked In'] },
      })
        .populate('patient', 'firstName lastName patientId phone')
        .sort({ appointmentDate: 1, appointmentTime: 1 })
        .lean();

      const formattedConflicts = conflictingAppointments.map((apt) => {
        const p = apt.patient || {};
        return {
          appointmentId: apt._id,
          patientName: p.firstName ? `${p.firstName} ${p.lastName || ''}`.trim() : 'Patient',
          patientId: p.patientId || '—',
          phone: p.phone || '—',
          appointmentDate: apt.appointmentDate,
          appointmentTime: apt.appointmentTime || '—',
          department: apt.department || 'General Medicine',
          status: apt.status || 'Confirmed',
          reason: apt.reason || 'General Consultation',
        };
      });

      return ApiResponse.success(res, 'Leave conflict check completed', {
        conflictsCount: formattedConflicts.length,
        hasConflicts: formattedConflicts.length > 0,
        appointments: formattedConflicts,
      });
    } catch (error) {
      logger.error('Error checking leave conflicts:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/leave
   * Retrieve list of leave requests for the authenticated doctor with filtering, search & pagination
   */
  async getDoctorLeaves(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        search = '',
        status = 'all',
        leaveType = 'all',
        startDate,
        endDate,
        page = 1,
        limit = 10,
        sortBy = 'appliedAt',
        sortOrder = 'desc',
      } = req.query;

      const { hospitalScope, timezone } = await this.resolveDoctorScope(req);
      const filter = {
        ...hospitalScope,
        $and: [{ $or: [{ doctor: doctorId }, { employee: doctorId }] }],
      };

      if (status && status !== 'all') {
        filter.status = status;
      }
      if (leaveType && leaveType !== 'all') {
        filter.leaveType = leaveType;
      }

      if (startDate && endDate) {
        const { startOfDay: start } = this.getDateRangeInTimezone(startDate, timezone);
        const { endOfDay: end } = this.getDateRangeInTimezone(endDate, timezone);
        filter.startDate = { $lte: end };
        filter.endDate = { $gte: start };
      } else if (startDate) {
        const { startOfDay: start } = this.getDateRangeInTimezone(startDate, timezone);
        filter.endDate = { $gte: start };
      }

      if (search && search.trim()) {
        const term = search.trim();
        filter.$and.push({
          $or: [
            { leaveId: { $regex: term, $options: 'i' } },
            { reason: { $regex: term, $options: 'i' } },
            { leaveType: { $regex: term, $options: 'i' } },
          ],
        });
      }

      const p = Math.max(1, parseInt(page, 10) || 1);
      const l = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
      const skip = (p - 1) * l;
      const sortDirection = sortOrder.toLowerCase() === 'asc' ? 1 : -1;
      const sortObj = { [sortBy]: sortDirection };

      const [leaves, totalCount] = await Promise.all([
        Leave.find(filter)
          .sort(sortObj)
          .skip(skip)
          .limit(l)
          .populate('reviewedBy', 'firstName lastName email roleName')
          .populate('conflictDetails.appointment', 'appointmentDate appointmentTime status reason')
          .lean(),
        Leave.countDocuments(filter),
      ]);

      return ApiResponse.success(res, 'Doctor leaves retrieved successfully', {
        leaves,
        pagination: {
          total: totalCount,
          page: p,
          limit: l,
          totalPages: Math.ceil(totalCount / l) || 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor leaves:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/leave/:id
   * Retrieve a specific leave request owned by the authenticated doctor
   */
  async getDoctorLeaveById(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;

      const { hospitalScope } = await this.resolveDoctorScope(req);
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = {
        ...hospitalScope,
        $and: [
          { $or: [{ doctor: doctorId }, { employee: doctorId }] },
          { $or: isObjectId ? [{ _id: id }, { leaveId: id }] : [{ leaveId: id }] },
        ],
      };

      const leave = await Leave.findOne(query)
        .populate('reviewedBy', 'firstName lastName email roleName')
        .populate('conflictDetails.appointment', 'appointmentDate appointmentTime status reason patient')
        .lean();

      if (!leave) {
        throw new ApiError(404, 'Leave request not found or unauthorized.');
      }

      return ApiResponse.success(res, 'Leave request details retrieved', leave);
    } catch (error) {
      logger.error('Error fetching doctor leave by ID:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/leave
   * Submit a new leave application
   */
  async applyDoctorLeave(req, res, next) {
    try {
      const doctorId = req.user._id;
      const {
        leaveType,
        startDate,
        endDate,
        isHalfDay = false,
        halfDayType = 'None',
        reason,
        contactDuringLeave,
        attachmentUrl = '',
      } = req.body;

      // 1. Validation
      if (!leaveType || !startDate || !endDate || !reason) {
        throw new ApiError(400, 'Leave type, start date, end date, and reason are required.');
      }

      const trimmedReason = reason.trim();
      if (trimmedReason.length < 5) {
        throw new ApiError(400, 'Please provide a clear reason for your leave (minimum 5 characters).');
      }

      const { hospitalId, timezone } = await this.resolveDoctorScope(req);
      const { todayStart, todayStr } = this.getTodayRange(timezone);
      const { startOfDay: start, dateStr: sStr } = this.getDateRangeInTimezone(startDate, timezone);
      const { endOfDay: end, dateStr: eStr } = this.getDateRangeInTimezone(endDate, timezone);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new ApiError(400, 'Invalid start or end date format.');
      }

      if (end < start) {
        throw new ApiError(400, 'End date cannot be earlier than start date.');
      }

      // Past date check: start date cannot be before today in hospital timezone
      if (start < todayStart) {
        throw new ApiError(400, 'Leave start date cannot be in the past.');
      }

      // Half-day checks
      let daysCount = 1;
      if (isHalfDay) {
        if (sStr !== eStr) {
          throw new ApiError(400, 'Half-day leave must be on a single date.');
        }
        daysCount = 0.5;
      } else {
        const msPerDay = 24 * 60 * 60 * 1000;
        daysCount = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay));
      }

      // 2. Overlap check with existing Pending or Approved leaves
      const overlappingLeave = await Leave.findOne({
        $or: [{ doctor: doctorId }, { employee: doctorId }],
        status: { $in: ['Pending', 'Approved'] },
        startDate: { $lte: end },
        endDate: { $gte: start },
      }).lean();

      if (overlappingLeave) {
        const oStart = overlappingLeave.startDateStr || getDateStrInTimezone(overlappingLeave.startDate, timezone);
        const oEnd = overlappingLeave.endDateStr || getDateStrInTimezone(overlappingLeave.endDate, timezone);
        throw new ApiError(
          409,
          `You already have an active ${overlappingLeave.status} leave request (${overlappingLeave.leaveId}) covering ${oStart} to ${oEnd}.`
        );
      }

      // 3. Balance verification against entitlement
      const doctorUser = await User.findById(doctorId).select('firstName lastName email department hospital hospitalBranch leaveEntitlements');
      const entitlements = doctorUser?.leaveEntitlements || {
        casualLeave: 12,
        sickLeave: 10,
        annualLeave: 15,
        emergencyLeave: 5,
        studyLeave: 7,
      };

      const entitlementKeyMap = {
        'Casual Leave': 'casualLeave',
        'Sick Leave': 'sickLeave',
        'Annual Leave': 'annualLeave',
        'Earned Leave': 'annualLeave',
        'Emergency Leave': 'emergencyLeave',
        'Study/Conference Leave': 'studyLeave',
      };

      const currentYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
      const key = entitlementKeyMap[leaveType];
      if (key && typeof entitlements[key] === 'number') {
        const startOfYear = zonedWallClockToDate(`${currentYear}-01-01`, 0, timezone);
        const nextYearStart = zonedWallClockToDate(`${currentYear + 1}-01-01`, 0, timezone);
        const endOfYear = new Date(nextYearStart.getTime() - 1);
        const approvedLeaves = await Leave.find({
          $or: [{ doctor: doctorId }, { employee: doctorId }],
          leaveType: { $in: key === 'annualLeave' ? ['Annual Leave', 'Earned Leave'] : [leaveType] },
          status: 'Approved',
          startDate: { $gte: startOfYear, $lte: endOfYear },
        }).lean();

        const usedDays = approvedLeaves.reduce((sum, l) => sum + (Number(l.daysCount) || 1), 0);
        const remaining = Math.max(0, entitlements[key] - usedDays);

        if (daysCount > remaining) {
          throw new ApiError(
            400,
            `Insufficient ${leaveType} balance. Requested: ${daysCount} day(s), Available: ${remaining} day(s). Consider applying for Unpaid Leave or reducing duration.`
          );
        }
      }

      // 4. Appointment conflict detection
      const conflictingAppointments = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: start, $lte: end },
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'In-Progress', 'Waiting', 'Checked In'] },
      }).populate('patient', 'firstName lastName patientId').lean();

      const conflictDetails = conflictingAppointments.map((apt) => ({
        appointment: apt._id,
        patientName: apt.patient?.firstName ? `${apt.patient.firstName} ${apt.patient.lastName || ''}`.trim() : 'Patient',
        patientId: apt.patient?.patientId || '—',
        appointmentDate: apt.appointmentDate,
        appointmentTime: apt.appointmentTime || '—',
        status: apt.status || 'Confirmed',
      }));

      // 5. Generate unique leave ID
      const leaveId = `LV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

      // 6. Create Leave record
      const leave = new Leave({
        leaveId,
        doctor: doctorId,
        employee: doctorId,
        hospital: doctorUser?.hospital || hospitalId || null,
        hospitalBranch: doctorUser?.hospitalBranch || 'MAIN-01',
        department: doctorUser?.department || 'General Medicine',
        leaveType,
        startDate: start,
        endDate: end,
        startDateStr: sStr,
        endDateStr: eStr,
        isHalfDay: Boolean(isHalfDay),
        halfDayType: isHalfDay ? halfDayType : 'None',
        daysCount,
        reason: trimmedReason,
        contactDuringLeave: {
          phone: contactDuringLeave?.phone || '',
          emergencyContactName: contactDuringLeave?.emergencyContactName || '',
        },
        attachmentUrl: attachmentUrl || '',
        status: 'Pending',
        conflictingAppointmentsCount: conflictDetails.length,
        conflictDetails,
      });

      await leave.save();

      // 7. Audit log creation
      await AuditLog.create({
        user: doctorId,
        userEmail: doctorUser?.email || req.user.email,
        userRole: 'DOCTOR',
        action: 'APPLY_LEAVE',
        module: 'leave',
        resourceId: leave.leaveId,
        hospital: doctorUser?.hospital || null,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          leaveType,
          startDate: sStr,
          endDate: eStr,
          daysCount,
          conflictsCount: conflictDetails.length,
        },
      });

      // 8. Admin Notification creation
      try {
        await Notification.create({
          recipient: 'ADMIN',
          title: `New Leave Application: Dr. ${doctorUser?.firstName || 'Doctor'}`,
          message: `Dr. ${doctorUser?.firstName || ''} ${doctorUser?.lastName || ''} has applied for ${daysCount} day(s) of ${leaveType} (${sStr} to ${eStr}). ${conflictDetails.length} appointment conflict(s) detected.`,
          type: 'leave',
          module: 'leave',
          priority: conflictDetails.length > 0 ? 'high' : 'medium',
          relatedId: leave._id,
          hospital: doctorUser?.hospital || null,
        });
      } catch (notifErr) {
        logger.warn('Non-fatal: Failed to dispatch leave admin notification:', notifErr.message);
      }

      return ApiResponse.created(res, 'Leave application submitted successfully for review', {
        leave,
        conflictsCount: conflictDetails.length,
        hasConflicts: conflictDetails.length > 0,
        message: conflictDetails.length > 0
          ? `Leave submitted. Note: You have ${conflictDetails.length} appointment(s) scheduled during this period that hospital administration will review.`
          : 'Leave submitted successfully.',
      });
    } catch (error) {
      logger.error('Error applying for doctor leave:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/doctor/leave/:id
   * Edit an existing leave application (allowed only while status is Pending)
   */
  async updateDoctorLeave(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const {
        leaveType,
        startDate,
        endDate,
        isHalfDay = false,
        halfDayType = 'None',
        reason,
        contactDuringLeave,
        attachmentUrl,
      } = req.body;

      const { hospitalScope } = await this.resolveDoctorScope(req);
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne({
        ...hospitalScope,
        $and: [
          { $or: [{ doctor: doctorId }, { employee: doctorId }] },
          { $or: isObjectId ? [{ _id: id }, { leaveId: id }] : [{ leaveId: id }] },
        ],
      });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found or unauthorized.');
      }

      if (leave.status !== 'Pending') {
        throw new ApiError(400, `Cannot edit a leave request with status '${leave.status}'. Only Pending requests can be edited.`);
      }

      if (!leaveType || !startDate || !endDate || !reason) {
        throw new ApiError(400, 'Leave type, start date, end date, and reason are required.');
      }

      const sParts = startDate.split('T')[0].split('-').map(Number);
      const eParts = endDate.split('T')[0].split('-').map(Number);
      const start = new Date(sParts[0], sParts[1] - 1, sParts[2], 0, 0, 0, 0);
      const end = new Date(eParts[0], eParts[1] - 1, eParts[2], 23, 59, 59, 999);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new ApiError(400, 'Invalid date format.');
      }
      if (end < start) {
        throw new ApiError(400, 'End date cannot be earlier than start date.');
      }

      // Check overlap excluding self
      const overlappingLeave = await Leave.findOne({
        _id: { $ne: leave._id },
        doctor: doctorId,
        status: { $in: ['Pending', 'Approved'] },
        startDate: { $lte: end },
        endDate: { $gte: start },
      }).lean();

      if (overlappingLeave) {
        throw new ApiError(
          409,
          `The modified dates overlap with your existing ${overlappingLeave.status} leave request (${overlappingLeave.leaveId}).`
        );
      }

      let daysCount = 1;
      if (isHalfDay) {
        daysCount = 0.5;
      } else {
        const msPerDay = 24 * 60 * 60 * 1000;
        daysCount = Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
      }

      // Detect conflicts
      const conflictingAppointments = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: start, $lte: end },
        status: { $in: ['Pending', 'Confirmed', 'Rescheduled', 'In-Progress', 'Waiting', 'Checked In'] },
      }).populate('patient', 'firstName lastName patientId').lean();

      const conflictDetails = conflictingAppointments.map((apt) => ({
        appointment: apt._id,
        patientName: apt.patient?.firstName ? `${apt.patient.firstName} ${apt.patient.lastName || ''}`.trim() : 'Patient',
        patientId: apt.patient?.patientId || '—',
        appointmentDate: apt.appointmentDate,
        appointmentTime: apt.appointmentTime || '—',
        status: apt.status || 'Confirmed',
      }));

      // Update fields
      leave.leaveType = leaveType;
      leave.startDate = start;
      leave.endDate = end;
      leave.isHalfDay = Boolean(isHalfDay);
      leave.halfDayType = isHalfDay ? halfDayType : 'None';
      leave.daysCount = daysCount;
      leave.reason = reason.trim();
      if (contactDuringLeave) {
        leave.contactDuringLeave = {
          phone: contactDuringLeave.phone || '',
          emergencyContactName: contactDuringLeave.emergencyContactName || '',
        };
      }
      if (attachmentUrl !== undefined) {
        leave.attachmentUrl = attachmentUrl;
      }
      leave.conflictingAppointmentsCount = conflictDetails.length;
      leave.conflictDetails = conflictDetails;

      await leave.save();

      const sStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      const eStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;

      // Audit log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'UPDATE_LEAVE',
        module: 'leave',
        resourceId: leave.leaveId,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          leaveType,
          startDate: sStr,
          endDate: eStr,
          daysCount,
          conflictsCount: conflictDetails.length,
        },
      });

      return ApiResponse.success(res, 'Leave application updated successfully', leave);
    } catch (error) {
      logger.error('Error updating doctor leave:', error);
      next(error);
    }
  }

  /**
   * PATCH /api/v1/doctor/leave/:id/cancel
   * Withdraw a Pending leave or Cancel an Approved leave
   */
  async cancelDoctorLeave(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { id } = req.params;
      const { reason = 'Cancelled by doctor' } = req.body;

      const { hospitalScope } = await this.resolveDoctorScope(req);
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const leave = await Leave.findOne({
        ...hospitalScope,
        $and: [
          { $or: [{ doctor: doctorId }, { employee: doctorId }] },
          { $or: isObjectId ? [{ _id: id }, { leaveId: id }] : [{ leaveId: id }] },
        ],
      });

      if (!leave) {
        throw new ApiError(404, 'Leave request not found or unauthorized.');
      }

      if (['Rejected', 'Cancelled'].includes(leave.status)) {
        throw new ApiError(400, `Leave request is already ${leave.status.toLowerCase()}.`);
      }

      const previousStatus = leave.status;
      leave.status = 'Cancelled';
      leave.cancellationReason = reason.trim();
      leave.cancelledAt = new Date();
      await leave.save();

      // If it was Approved, we must unblock doctor's blockedDates
      if (previousStatus === 'Approved') {
        const doctorUser = await User.findById(doctorId);
        if (doctorUser && Array.isArray(doctorUser.blockedDates)) {
          const lStart = `${leave.startDate.getFullYear()}-${String(leave.startDate.getMonth() + 1).padStart(2, '0')}-${String(leave.startDate.getDate()).padStart(2, '0')}`;
          const lEnd = `${leave.endDate.getFullYear()}-${String(leave.endDate.getMonth() + 1).padStart(2, '0')}-${String(leave.endDate.getDate()).padStart(2, '0')}`;

          doctorUser.blockedDates = doctorUser.blockedDates.filter((b) => {
            const bDate = b.date;
            const inRange = bDate >= lStart && bDate <= lEnd;
            const isLeaveBlock = (b.reason || '').toLowerCase().includes('leave');
            return !(inRange && isLeaveBlock);
          });
          await doctorUser.save();
        }
      }

      // Audit log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'CANCEL_LEAVE',
        module: 'leave',
        resourceId: leave.leaveId,
        status: 'SUCCESS',
        details: {
          leaveId: leave.leaveId,
          previousStatus,
          cancellationReason: reason.trim(),
        },
      });

      return ApiResponse.success(res, `Leave request ${previousStatus === 'Pending' ? 'withdrawn' : 'cancelled'} successfully`, leave);
    } catch (error) {
      logger.error('Error cancelling doctor leave:', error);
      next(error);
    }
  }

  // ==========================================
  // SECTION 10: DOCTOR CLINICAL REPORTS
  // ==========================================

  /**
   * Helper to parse and validate report date ranges
   */
  _parseReportDateRange(query) {
    let { startDate, endDate } = query;
    const now = new Date();

    if (!startDate && !endDate) {
      // Default: Last 30 days
      const past30 = new Date(now);
      past30.setDate(past30.getDate() - 29);
      past30.setHours(0, 0, 0, 0);

      const endToday = new Date(now);
      endToday.setHours(23, 59, 59, 999);

      return {
        start: past30,
        end: endToday,
        startDateStr: past30.toISOString().split('T')[0],
        endDateStr: endToday.toISOString().split('T')[0],
      };
    }

    if (!startDate) {
      const parsedEnd = new Date(endDate);
      if (isNaN(parsedEnd.getTime())) {
        throw new ApiError(400, 'Invalid endDate format. Please use YYYY-MM-DD.');
      }
      const past30 = new Date(parsedEnd);
      past30.setDate(past30.getDate() - 29);
      past30.setHours(0, 0, 0, 0);
      parsedEnd.setHours(23, 59, 59, 999);
      return {
        start: past30,
        end: parsedEnd,
        startDateStr: past30.toISOString().split('T')[0],
        endDateStr: parsedEnd.toISOString().split('T')[0],
      };
    }

    if (!endDate) {
      const parsedStart = new Date(startDate);
      if (isNaN(parsedStart.getTime())) {
        throw new ApiError(400, 'Invalid startDate format. Please use YYYY-MM-DD.');
      }
      parsedStart.setHours(0, 0, 0, 0);
      const endToday = new Date(now);
      endToday.setHours(23, 59, 59, 999);
      return {
        start: parsedStart,
        end: endToday,
        startDateStr: parsedStart.toISOString().split('T')[0],
        endDateStr: endToday.toISOString().split('T')[0],
      };
    }

    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);

    if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
      throw new ApiError(400, 'Invalid date format provided for report range. Use YYYY-MM-DD.');
    }

    parsedStart.setHours(0, 0, 0, 0);
    parsedEnd.setHours(23, 59, 59, 999);

    if (parsedStart > parsedEnd) {
      throw new ApiError(400, 'startDate cannot be after endDate.');
    }

    // Limit maximum range to 366 days to prevent unbounded queries
    const diffDays = Math.ceil((parsedEnd - parsedStart) / (1000 * 60 * 60 * 24));
    if (diffDays > 366) {
      throw new ApiError(400, 'Date range cannot exceed 366 days.');
    }

    return {
      start: parsedStart,
      end: parsedEnd,
      startDateStr: parsedStart.toISOString().split('T')[0],
      endDateStr: parsedEnd.toISOString().split('T')[0],
    };
  }

  /**
   * GET /api/v1/doctor/reports/overview
   * Retrieve aggregate performance & clinical activity statistics for authenticated doctor
   */
  async getDoctorReportsOverview(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { start, end, startDateStr, endDateStr } = this._parseReportDateRange(req.query);
      const { status, appointmentType } = req.query;

      // Doctor Profile Info
      const doctor = await User.findById(doctorId)
        .select('firstName lastName email department specialization employeeId hospital')
        .lean();

      // Build base appointment filter
      const filter = {
        doctor: doctorId,
        appointmentDate: { $gte: start, $lte: end },
      };

      if (status && status !== 'All') {
        filter.status = status;
      }
      if (appointmentType && appointmentType !== 'All') {
        filter.appointmentType = appointmentType;
      }

      // Fetch appointments within range for this doctor
      const appointments = await Appointment.find(filter)
        .select('_id patient appointmentDate appointmentTime status appointmentType consultationFee relatedConsultation createdAt updatedAt')
        .lean();

      // Summary KPIs
      const totalAppointments = appointments.length;
      const completedConsultations = appointments.filter((a) => a.status === 'Completed').length;
      const scheduledAppointments = appointments.filter((a) =>
        ['Pending', 'Confirmed', 'Waiting', 'Checked In', 'In-Progress'].includes(a.status)
      ).length;
      const cancelledAppointments = appointments.filter((a) => a.status === 'Cancelled').length;
      const noShowAppointments = appointments.filter((a) => a.status === 'No Show').length;

      // Completion rate calculation:
      // Denominator represents decided appointments (completed + cancelled + no show)
      const decidedAppointments = completedConsultations + cancelledAppointments + noShowAppointments;
      const completionRate = decidedAppointments > 0
        ? Math.round((completedConsultations / decidedAppointments) * 100)
        : (totalAppointments > 0 && completedConsultations > 0 ? Math.round((completedConsultations / totalAppointments) * 100) : 0);

      // Unique Patient Breakdown
      const patientIdStrings = appointments
        .map((a) => a.patient?.toString())
        .filter(Boolean);
      const uniquePatientIds = [...new Set(patientIdStrings)];
      const totalUniquePatients = uniquePatientIds.length;

      let newPatients = 0;
      let returningPatients = 0;

      if (uniquePatientIds.length > 0) {
        // Find prior appointments for these patients before start date with this doctor
        const priorPatients = await Appointment.find({
          doctor: doctorId,
          patient: { $in: uniquePatientIds },
          appointmentDate: { $lt: start },
        }).distinct('patient');

        const priorSet = new Set(priorPatients.map((p) => p.toString()));
        returningPatients = uniquePatientIds.filter((pid) => priorSet.has(pid)).length;
        newPatients = totalUniquePatients - returningPatients;
      }

      // Clinical Activities within range
      const [
        prescriptionsCount,
        labInvestigationsCount,
        radiologyInvestigationsCount,
        followUpsScheduledCount,
        consultationNotesCount,
      ] = await Promise.all([
        Prescription.countDocuments({
          doctor: doctorId,
          prescriptionDate: { $gte: start, $lte: end },
        }),
        LabReport.countDocuments({
          doctor: doctorId,
          createdAt: { $gte: start, $lte: end },
        }),
        RadiologyReport.countDocuments({
          doctor: doctorId,
          createdAt: { $gte: start, $lte: end },
        }),
        Appointment.countDocuments({
          doctor: doctorId,
          appointmentType: 'Follow-up',
          appointmentDate: { $gte: start, $lte: end },
        }),
        MedicalRecord.countDocuments({
          doctor: doctorId,
          consultationDate: { $gte: start, $lte: end },
        }),
      ]);

      // Daily Trends Mapping
      // Generate daily buckets from start to end
      const trendsMap = new Map();
      const curr = new Date(start);
      while (curr <= end) {
        const dStr = curr.toISOString().split('T')[0];
        trendsMap.set(dStr, {
          date: dStr,
          total: 0,
          completed: 0,
          scheduled: 0,
          cancelled: 0,
          noShow: 0,
        });
        curr.setDate(curr.getDate() + 1);
      }

      appointments.forEach((apt) => {
        if (!apt.appointmentDate) return;
        const dStr = new Date(apt.appointmentDate).toISOString().split('T')[0];
        if (trendsMap.has(dStr)) {
          const item = trendsMap.get(dStr);
          item.total += 1;
          if (apt.status === 'Completed') item.completed += 1;
          else if (apt.status === 'Cancelled') item.cancelled += 1;
          else if (apt.status === 'No Show') item.noShow += 1;
          else if (['Pending', 'Confirmed', 'Waiting', 'Checked In', 'In-Progress'].includes(apt.status)) {
            item.scheduled += 1;
          }
        }
      });

      const trends = Array.from(trendsMap.values());

      // Appointment Status Distribution
      const allStatuses = [
        'Completed',
        'Confirmed',
        'Pending',
        'Waiting',
        'Checked In',
        'In-Progress',
        'Cancelled',
        'No Show',
        'Rescheduled',
      ];
      const statusCounts = {};
      allStatuses.forEach((st) => {
        statusCounts[st] = 0;
      });
      appointments.forEach((apt) => {
        if (statusCounts[apt.status] !== undefined) {
          statusCounts[apt.status] += 1;
        } else {
          statusCounts[apt.status] = 1;
        }
      });

      const statusDistribution = Object.keys(statusCounts)
        .filter((st) => statusCounts[st] > 0 || ['Completed', 'Confirmed', 'Cancelled'].includes(st))
        .map((st) => ({
          status: st,
          count: statusCounts[st],
          percentage: totalAppointments > 0 ? Math.round((statusCounts[st] / totalAppointments) * 100) : 0,
        }));

      // Appointment Type Distribution
      const allTypes = ['Consultation', 'Follow-up', 'Emergency', 'Routine Checkup', 'General OPD'];
      const typeCounts = {};
      allTypes.forEach((tp) => {
        typeCounts[tp] = 0;
      });
      appointments.forEach((apt) => {
        const tp = apt.appointmentType || 'Consultation';
        typeCounts[tp] = (typeCounts[tp] || 0) + 1;
      });

      const typeDistribution = Object.keys(typeCounts)
        .filter((tp) => typeCounts[tp] > 0 || ['Consultation', 'Follow-up'].includes(tp))
        .map((tp) => ({
          type: tp,
          count: typeCounts[tp],
          percentage: totalAppointments > 0 ? Math.round((typeCounts[tp] / totalAppointments) * 100) : 0,
        }));

      const reportData = {
        doctor: {
          id: doctor?._id,
          name: doctor ? `Dr. ${doctor.firstName} ${doctor.lastName}` : 'Dr. Doctor',
          email: doctor?.email,
          specialization: doctor?.specialization || 'General Physician',
          department: (typeof doctor?.department === 'object' ? doctor?.department?.name : doctor?.department) || 'General Medicine',
          employeeId: doctor?.employeeId || 'DOC-001',
        },
        period: {
          startDate: startDateStr,
          endDate: endDateStr,
          rangeDays: Math.ceil((end - start) / (1000 * 60 * 60 * 24)),
        },
        kpis: {
          totalAppointments,
          completedConsultations,
          scheduledAppointments,
          cancelledAppointments,
          noShowAppointments,
          completionRate,
          totalUniquePatients,
          newPatients,
          returningPatients,
        },
        clinicalActivity: {
          prescriptionsCreated: prescriptionsCount,
          labInvestigationsRequested: labInvestigationsCount,
          radiologyInvestigationsRequested: radiologyInvestigationsCount,
          followUpsScheduled: followUpsScheduledCount,
          consultationNotesCompleted: consultationNotesCount,
        },
        trends,
        statusDistribution,
        typeDistribution,
      };

      return ApiResponse.success(res, 'Doctor reports overview retrieved', reportData);
    } catch (error) {
      logger.error('Error retrieving doctor reports overview:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/reports/detailed
   * Paginated detailed list of appointments & consultations for reporting table
   */
  async getDoctorReportsDetailed(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { start, end } = this._parseReportDateRange(req.query);
      const {
        status,
        appointmentType,
        search,
        page = 1,
        limit = 10,
        sortBy = 'appointmentDate',
        order = 'desc',
      } = req.query;

      const filter = {
        doctor: doctorId,
        appointmentDate: { $gte: start, $lte: end },
      };

      if (status && status !== 'All') {
        filter.status = status;
      }
      if (appointmentType && appointmentType !== 'All') {
        filter.appointmentType = appointmentType;
      }

      // If patient search term provided, find matching patients first
      if (search && search.trim()) {
        const term = search.trim();
        const matchingPatients = await User.find({
          $or: [
            { firstName: { $regex: term, $options: 'i' } },
            { lastName: { $regex: term, $options: 'i' } },
            { patientId: { $regex: term, $options: 'i' } },
            { phone: { $regex: term, $options: 'i' } },
          ],
        }).select('_id');

        const matchingIds = matchingPatients.map((p) => p._id);
        filter.patient = { $in: matchingIds };
      }

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
      const skip = (pageNum - 1) * limitNum;

      const sortDir = order === 'asc' ? 1 : -1;
      const sortObj = {};
      if (sortBy === 'appointmentDate') {
        sortObj.appointmentDate = sortDir;
        sortObj.appointmentTime = sortDir;
      } else {
        sortObj[sortBy] = sortDir;
      }

      const [totalRecords, records] = await Promise.all([
        Appointment.countDocuments(filter),
        Appointment.find(filter)
          .sort(sortObj)
          .skip(skip)
          .limit(limitNum)
          .populate('patient', 'firstName lastName patientId phone gender dateOfBirth bloodGroup')
          .populate('relatedConsultation', 'diagnosis consultationDate')
          .select('_id appointmentDate appointmentTime status appointmentType consultationFee reason patient relatedConsultation createdAt updatedAt')
          .lean(),
      ]);

      const formattedRecords = records.map((rec) => {
        const patient = rec.patient || {};
        return {
          id: rec._id,
          reference: `APT-${rec._id.toString().slice(-6).toUpperCase()}`,
          appointmentDate: rec.appointmentDate ? rec.appointmentDate.toISOString().split('T')[0] : '',
          appointmentTime: rec.appointmentTime || 'N/A',
          patientId: patient.patientId || 'N/A',
          patientName: patient.firstName ? `${patient.firstName} ${patient.lastName || ''}`.trim() : 'Unknown Patient',
          patientPhone: patient.phone || 'N/A',
          patientGender: patient.gender || 'N/A',
          appointmentType: rec.appointmentType || 'Consultation',
          status: rec.status,
          consultationFee: rec.consultationFee || 0,
          reason: rec.reason || '',
          diagnosis: rec.relatedConsultation?.diagnosis || 'N/A',
          consultationCompletedAt: rec.status === 'Completed' ? (rec.relatedConsultation?.consultationDate || rec.updatedAt) : null,
        };
      });

      return ApiResponse.success(res, 'Detailed report records retrieved', {
        reports: formattedRecords,
        pagination: {
          total: totalRecords,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(totalRecords / limitNum) || 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching doctor detailed reports:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/reports/export
   * Export reports data in CSV or JSON format with audit logging
   */
  async exportDoctorReports(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { start, end, startDateStr, endDateStr } = this._parseReportDateRange(req.query);
      const { format = 'csv', status, appointmentType } = req.query;

      const doctor = await User.findById(doctorId)
        .select('firstName lastName email department specialization')
        .lean();

      const filter = {
        doctor: doctorId,
        appointmentDate: { $gte: start, $lte: end },
      };

      if (status && status !== 'All') {
        filter.status = status;
      }
      if (appointmentType && appointmentType !== 'All') {
        filter.appointmentType = appointmentType;
      }

      const records = await Appointment.find(filter)
        .sort({ appointmentDate: -1, appointmentTime: -1 })
        .populate('patient', 'firstName lastName patientId phone gender')
        .populate('relatedConsultation', 'diagnosis consultationDate')
        .select('_id appointmentDate appointmentTime status appointmentType consultationFee reason patient relatedConsultation createdAt updatedAt')
        .lean();

      const doctorName = doctor ? `Dr. ${doctor.firstName} ${doctor.lastName}` : 'Doctor';

      // Audit log entry for export action
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'EXPORT_DOCTOR_REPORT',
        module: 'reports',
        status: 'SUCCESS',
        details: {
          format,
          recordCount: records.length,
          startDate: startDateStr,
          endDate: endDateStr,
          filterStatus: status || 'All',
          appointmentType: appointmentType || 'All',
        },
      });

      if (format.toLowerCase() === 'json') {
        return ApiResponse.success(res, 'Doctor report exported successfully', {
          doctor: {
            name: doctorName,
            email: doctor?.email,
            department: (typeof doctor?.department === 'object' ? doctor?.department?.name : doctor?.department) || 'General Medicine',
          },
          period: {
            startDate: startDateStr,
            endDate: endDateStr,
          },
          totalRecords: records.length,
          records: records.map((rec) => ({
            reference: `APT-${rec._id.toString().slice(-6).toUpperCase()}`,
            date: rec.appointmentDate ? rec.appointmentDate.toISOString().split('T')[0] : '',
            time: rec.appointmentTime || '',
            patientId: rec.patient?.patientId || '',
            patientName: rec.patient ? `${rec.patient.firstName} ${rec.patient.lastName || ''}`.trim() : '',
            type: rec.appointmentType || 'Consultation',
            status: rec.status,
            fee: rec.consultationFee || 0,
            diagnosis: rec.relatedConsultation?.diagnosis || '',
          })),
        });
      }

      // Generate CSV
      const csvHeader = [
        'Reference',
        'Date',
        'Time',
        'Patient ID',
        'Patient Name',
        'Appointment Type',
        'Status',
        'Fee',
        'Diagnosis',
      ].join(',');

      const csvRows = records.map((rec) => {
        const ref = `APT-${rec._id.toString().slice(-6).toUpperCase()}`;
        const date = rec.appointmentDate ? rec.appointmentDate.toISOString().split('T')[0] : '';
        const time = rec.appointmentTime || '';
        const pId = rec.patient?.patientId || '';
        const pName = rec.patient ? `"${(`${rec.patient.firstName} ${rec.patient.lastName || ''}`).trim().replace(/"/g, '""')}"` : '""';
        const type = `"${(rec.appointmentType || 'Consultation').replace(/"/g, '""')}"`;
        const st = `"${(rec.status || '').replace(/"/g, '""')}"`;
        const fee = rec.consultationFee || 0;
        const diag = rec.relatedConsultation?.diagnosis ? `"${rec.relatedConsultation.diagnosis.replace(/"/g, '""')}"` : '""';

        return [ref, date, time, pId, pName, type, st, fee, diag].join(',');
      });

      const csvContent = [csvHeader, ...csvRows].join('\n');
      const filename = `doctor_report_${startDateStr}_to_${endDateStr}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).send(csvContent);
    } catch (error) {
      logger.error('Error exporting doctor reports:', error);
      next(error);
    }
  }

  // ==========================================
  // SECTION 11: DOCTOR PROFILE & ACCOUNT SECURITY
  // ==========================================

  /**
   * Helper to calculate doctor profile completion percentage
   */
  _calculateProfileCompletion(user) {
    const fieldChecks = [
      { key: 'firstName', label: 'First Name', weight: 10, check: () => !!user.firstName },
      { key: 'lastName', label: 'Last Name', weight: 10, check: () => !!user.lastName },
      { key: 'email', label: 'Email Address', weight: 10, check: () => !!user.email },
      { key: 'phone', label: 'Phone Number', weight: 10, check: () => !!user.phone },
      { key: 'specialization', label: 'Specialization', weight: 10, check: () => !!user.specialization },
      { key: 'department', label: 'Department', weight: 10, check: () => !!user.department },
      { key: 'licenseNumber', label: 'Medical Registration / License', weight: 10, check: () => !!user.licenseNumber },
      { key: 'qualification', label: 'Qualifications', weight: 10, check: () => !!user.qualification },
      { key: 'consultationFee', label: 'Consultation Fee', weight: 5, check: () => typeof user.consultationFee === 'number' && user.consultationFee >= 0 },
      { key: 'profileImage', label: 'Profile Photo', weight: 5, check: () => !!user.profileImage },
      { key: 'addressCity', label: 'City / Address', weight: 5, check: () => !!user.address?.city },
      { key: 'emergencyContact', label: 'Emergency Contact', weight: 5, check: () => !!user.emergencyContact?.name },
    ];

    let score = 0;
    const missingFields = [];

    fieldChecks.forEach((fc) => {
      if (fc.check()) {
        score += fc.weight;
      } else {
        missingFields.push(fc.label);
      }
    });

    return {
      percentage: Math.min(100, Math.round(score)),
      missingFields,
      isComplete: score >= 90,
    };
  }

  /**
   * GET /api/v1/doctor/profile
   * Retrieve authorized profile, hospital assignment, preferences, and compact schedule summary
   */
  async getDoctorProfile(req, res, next) {
    try {
      const doctorId = req.user._id;

      const doctorUser = await User.findById(doctorId)
        .select('-password -passwordResetToken -passwordResetExpires -refreshTokens')
        .populate('hospital', 'name hospitalName address phone email branches')
        .populate('role', 'name description')
        .lean();

      if (!doctorUser) {
        throw new ApiError(404, 'Doctor profile not found.');
      }

      // Compact Schedule & Leave Summary
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const [
        todayAppointmentsCount,
        nextAppointment,
        pendingLeavesCount,
        activeApprovedLeave,
      ] = await Promise.all([
        Appointment.countDocuments({
          doctor: doctorId,
          appointmentDate: { $gte: startOfToday, $lte: endOfToday },
        }),
        Appointment.findOne({
          doctor: doctorId,
          appointmentDate: { $gte: startOfToday },
          status: { $in: ['Pending', 'Confirmed', 'Waiting', 'Checked In'] },
        })
          .sort({ appointmentDate: 1, appointmentTime: 1 })
          .populate('patient', 'firstName lastName patientId phone')
          .select('appointmentDate appointmentTime status appointmentType reason patient')
          .lean(),
        Leave.countDocuments({
          $or: [{ doctor: doctorId }, { user: doctorId }],
          status: 'Pending',
        }),
        Leave.findOne({
          $or: [{ doctor: doctorId }, { user: doctorId }],
          status: 'Approved',
          endDate: { $gte: startOfToday },
        })
          .sort({ startDate: 1 })
          .lean(),
      ]);

      const completion = this._calculateProfileCompletion(doctorUser);

      // Hospital name resolution
      const hospitalObj = doctorUser.hospital || {};
      const hospitalDisplayName = hospitalObj.name || hospitalObj.hospitalName || 'Central Care Hospital';

      const profileData = {
        id: doctorUser._id,
        personal: {
          firstName: doctorUser.firstName || '',
          lastName: doctorUser.lastName || '',
          fullName: `${doctorUser.firstName || ''} ${doctorUser.lastName || ''}`.trim() || 'Attending Physician',
          email: doctorUser.email || '',
          phone: doctorUser.phone || '',
          dateOfBirth: doctorUser.dateOfBirth ? doctorUser.dateOfBirth.toISOString().split('T')[0] : null,
          gender: doctorUser.gender || 'prefer_not_to_say',
          bloodGroup: doctorUser.bloodGroup || 'Unknown',
          profileImage: doctorUser.profileImage || '',
          address: doctorUser.address || { street: '', city: '', state: '', postalCode: '', country: '' },
          emergencyContact: doctorUser.emergencyContact || { name: '', relation: '', phone: '' },
          allergies: doctorUser.allergies || [],
        },
        professional: {
          doctorStaffId: doctorUser.licenseNumber ? `DOC-${doctorUser._id.toString().slice(-4).toUpperCase()}` : `DOC-${doctorUser._id.toString().slice(-4).toUpperCase()}`,
          designation: doctorUser.specialization ? `Consultant - ${doctorUser.specialization}` : 'Specialist Consultant',
          specialization: doctorUser.specialization || '',
          department: (typeof doctorUser.department === 'object' ? doctorUser.department?.name : doctorUser.department) || 'General Medicine',
          qualification: doctorUser.qualification || '',
          institution: doctorUser.institution || '',
          yearsOfExperience: doctorUser.yearsOfExperience || 0,
          previousOrganization: doctorUser.previousOrganization || '',
          licenseNumber: doctorUser.licenseNumber || '',
          consultationFee: typeof doctorUser.consultationFee === 'number' ? doctorUser.consultationFee : 50,
        },
        hospitalAssignment: {
          hospitalId: hospitalObj._id || doctorUser.hospitalId || null,
          hospitalName: hospitalDisplayName,
          hospitalBranch: doctorUser.hospitalBranch || 'MAIN-01',
          branchCode: doctorUser.branchCode || 'MAIN-01',
          role: doctorUser.roleName || (doctorUser.role?.name ? String(doctorUser.role.name).toUpperCase() : 'DOCTOR'),
          status: doctorUser.status || 'active',
          isActive: !!doctorUser.isActive,
          isEmailVerified: !!doctorUser.isEmailVerified,
          isApproved: ['active', 'verified'].includes(doctorUser.status),
        },
        consultationPreferences: {
          workingHours: doctorUser.workingHours || { start: '09:00 AM', end: '05:00 PM' },
          availableDays: doctorUser.availableDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          availableTimeSlots: doctorUser.availableTimeSlots || ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM'],
          slotDurationMinutes: doctorUser.slotDurationMinutes || 30,
          bufferTimeMinutes: doctorUser.bufferTimeMinutes || 10,
          preferences: doctorUser.preferences || {},
        },
        scheduleSummary: {
          todayAppointmentsCount,
          nextAppointment: nextAppointment
            ? {
                id: nextAppointment._id,
                date: nextAppointment.appointmentDate ? nextAppointment.appointmentDate.toISOString().split('T')[0] : '',
                time: nextAppointment.appointmentTime || '',
                type: nextAppointment.appointmentType || 'Consultation',
                status: nextAppointment.status,
                patientName: nextAppointment.patient
                  ? `${nextAppointment.patient.firstName || ''} ${nextAppointment.patient.lastName || ''}`.trim()
                  : 'Scheduled Patient',
              }
            : null,
        },
        leaveSummary: {
          pendingLeavesCount,
          activeApprovedLeave: activeApprovedLeave
            ? {
                leaveId: activeApprovedLeave.leaveId,
                leaveType: activeApprovedLeave.leaveType,
                startDate: activeApprovedLeave.startDate ? activeApprovedLeave.startDate.toISOString().split('T')[0] : '',
                endDate: activeApprovedLeave.endDate ? activeApprovedLeave.endDate.toISOString().split('T')[0] : '',
                totalDays: activeApprovedLeave.totalDays,
              }
            : null,
        },
        completion,
        metadata: {
          createdAt: doctorUser.createdAt,
          updatedAt: doctorUser.updatedAt,
          lastLogin: doctorUser.lastLogin,
        },
      };

      return ApiResponse.success(res, 'Doctor profile retrieved successfully', profileData);
    } catch (error) {
      logger.error('Error fetching doctor profile:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/doctor/profile
   * Update permitted self-service doctor profile fields with strict authorization protections
   */
  async updateDoctorProfile(req, res, next) {
    try {
      const doctorId = req.user._id;

      // ── Security Protection: Reject attempts to alter administrative / privileged fields ──
      const protectedFields = [
        'role',
        'roleName',
        'hospital',
        'hospitalId',
        'hospitalBranch',
        'branchCode',
        'status',
        'isActive',
        'isEmailVerified',
        'licenseNumber',
        'createdBy',
        'password',
        'refreshTokens',
      ];

      for (const field of protectedFields) {
        if (req.body[field] !== undefined) {
          throw new ApiError(
            403,
            `Unauthorized modification: Field "${field}" is protected and can only be updated by hospital administration.`
          );
        }
      }

      // Whitelist of permitted editable fields
      const {
        firstName,
        lastName,
        phone,
        dateOfBirth,
        gender,
        bloodGroup,
        address,
        emergencyContact,
        specialization,
        qualification,
        institution,
        yearsOfExperience,
        previousOrganization,
        consultationFee,
        profileImage,
        preferences,
        allergies,
      } = req.body;

      const user = await User.findById(doctorId);
      if (!user) {
        throw new ApiError(404, 'Doctor account not found.');
      }

      // Validations
      if (firstName !== undefined) {
        if (typeof firstName !== 'string' || !firstName.trim()) {
          throw new ApiError(400, 'First name cannot be empty.');
        }
        user.firstName = firstName.trim();
      }

      if (lastName !== undefined) {
        if (typeof lastName !== 'string' || !lastName.trim()) {
          throw new ApiError(400, 'Last name cannot be empty.');
        }
        user.lastName = lastName.trim();
      }

      if (phone !== undefined) {
        user.phone = typeof phone === 'string' ? phone.trim() : '';
      }

      if (dateOfBirth !== undefined) {
        if (dateOfBirth) {
          const parsedDob = new Date(dateOfBirth);
          if (isNaN(parsedDob.getTime())) {
            throw new ApiError(400, 'Invalid date of birth provided.');
          }
          if (parsedDob > new Date()) {
            throw new ApiError(400, 'Date of birth cannot be in the future.');
          }
          user.dateOfBirth = parsedDob;
        } else {
          user.dateOfBirth = null;
        }
      }

      if (gender !== undefined) {
        const validGenders = ['male', 'female', 'other', 'prefer_not_to_say'];
        if (!validGenders.includes(gender)) {
          throw new ApiError(400, `Invalid gender. Must be one of: ${validGenders.join(', ')}`);
        }
        user.gender = gender;
      }

      if (bloodGroup !== undefined) {
        const validBloods = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];
        if (!validBloods.includes(bloodGroup)) {
          throw new ApiError(400, `Invalid blood group. Must be one of: ${validBloods.join(', ')}`);
        }
        user.bloodGroup = bloodGroup;
      }

      if (address !== undefined && typeof address === 'object') {
        user.address = {
          street: address.street !== undefined ? String(address.street).trim() : user.address?.street || '',
          city: address.city !== undefined ? String(address.city).trim() : user.address?.city || '',
          state: address.state !== undefined ? String(address.state).trim() : user.address?.state || '',
          postalCode: address.postalCode !== undefined ? String(address.postalCode).trim() : user.address?.postalCode || '',
          country: address.country !== undefined ? String(address.country).trim() : user.address?.country || '',
        };
      }

      if (emergencyContact !== undefined && typeof emergencyContact === 'object') {
        user.emergencyContact = {
          name: emergencyContact.name !== undefined ? String(emergencyContact.name).trim() : user.emergencyContact?.name || '',
          relation: emergencyContact.relation !== undefined ? String(emergencyContact.relation).trim() : user.emergencyContact?.relation || '',
          phone: emergencyContact.phone !== undefined ? String(emergencyContact.phone).trim() : user.emergencyContact?.phone || '',
        };
      }

      if (specialization !== undefined) {
        user.specialization = typeof specialization === 'string' ? specialization.trim() : '';
      }

      if (qualification !== undefined) {
        user.qualification = typeof qualification === 'string' ? qualification.trim() : '';
      }

      if (institution !== undefined) {
        user.institution = typeof institution === 'string' ? institution.trim() : '';
      }

      if (yearsOfExperience !== undefined) {
        const yoe = Number(yearsOfExperience);
        if (isNaN(yoe) || yoe < 0) {
          throw new ApiError(400, 'Years of experience must be a non-negative number.');
        }
        user.yearsOfExperience = yoe;
      }

      if (previousOrganization !== undefined) {
        user.previousOrganization = typeof previousOrganization === 'string' ? previousOrganization.trim() : '';
      }

      if (consultationFee !== undefined) {
        const fee = Number(consultationFee);
        if (isNaN(fee) || fee < 0) {
          throw new ApiError(400, 'Consultation fee must be a valid positive amount.');
        }
        user.consultationFee = fee;
      }

      if (profileImage !== undefined) {
        user.profileImage = typeof profileImage === 'string' ? profileImage.trim() : '';
      }

      if (preferences !== undefined && typeof preferences === 'object') {
        user.preferences = { ...user.preferences, ...preferences };
      }

      if (allergies !== undefined && Array.isArray(allergies)) {
        user.allergies = allergies.map((a) => String(a).trim()).filter(Boolean);
      }

      await user.save();

      // Audit Log Entry
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'UPDATE_DOCTOR_PROFILE',
        module: 'profile',
        status: 'SUCCESS',
        details: {
          updatedFields: Object.keys(req.body),
        },
      });

      return ApiResponse.success(res, 'Doctor profile updated successfully', {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
        email: user.email,
        phone: user.phone,
        specialization: user.specialization,
        department: user.department,
        qualification: user.qualification,
        consultationFee: user.consultationFee,
        profileImage: user.profileImage,
        address: user.address,
        emergencyContact: user.emergencyContact,
        updatedAt: user.updatedAt,
      });
    } catch (error) {
      logger.error('Error updating doctor profile:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/doctor/profile/password
   * Securely change doctor password using authService
   */
  async changeDoctorPassword(req, res, next) {
    try {
      const doctorId = req.user._id;
      const { currentPassword, newPassword, confirmPassword } = req.body;

      if (!currentPassword || !newPassword) {
        throw new ApiError(400, 'Current password and new password are required.');
      }

      if (confirmPassword !== undefined && newPassword !== confirmPassword) {
        throw new ApiError(400, 'New password and confirmation do not match.');
      }

      if (newPassword.length < 8) {
        throw new ApiError(400, 'New password must be at least 8 characters long.');
      }

      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || '';

      const result = await authService.changePassword(
        doctorId,
        currentPassword,
        newPassword,
        ipAddress,
        userAgent
      );

      return ApiResponse.success(res, 'Password changed successfully', result);
    } catch (error) {
      logger.error('Error changing doctor password:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/profile/avatar
   * Upload and set doctor's profile avatar photo
   */
  async uploadProfilePhoto(req, res, next) {
    try {
      const doctorId = req.user._id;

      if (!req.file) {
        throw new ApiError(400, 'No image file uploaded or invalid image format.');
      }

      const fileUrl = await toAvatarDataUri(req.file);

      const user = await User.findByIdAndUpdate(
        doctorId,
        { profileImage: fileUrl },
        { new: true }
      ).select('firstName lastName email profileImage');

      if (!user) {
        throw new ApiError(404, 'Doctor not found.');
      }

      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'UPLOAD_DOCTOR_AVATAR',
        module: 'profile',
        status: 'SUCCESS',
        details: {
          filename: req.file.filename,
          originalName: req.file.originalname,
          size: req.file.size,
          mimeType: req.file.mimetype,
          fileUrl,
        },
      });

      return ApiResponse.success(res, 'Profile photo uploaded successfully', {
        profileImage: fileUrl,
        user: {
          id: user._id,
          fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
          profileImage: fileUrl,
        },
      });
    } catch (error) {
      logger.error('Error uploading doctor profile avatar:', error);
      next(error);
    }
  }

  /**
   * GET /api/v1/doctor/settings
   * Retrieve authorized doctor workspace settings and preferences
   */
  async getDoctorSettings(req, res, next) {
    try {
      const doctorId = req.user._id;

      const doctorUser = await User.findById(doctorId)
        .select('-password -passwordResetToken -passwordResetExpires')
        .populate('hospital', 'name hospitalName address phone email')
        .populate('role', 'name description')
        .lean();

      if (!doctorUser) {
        throw new ApiError(404, 'Doctor profile not found.');
      }

      const prefs = doctorUser.preferences || {};
      const hospitalObj = doctorUser.hospital || {};
      const hospitalDisplayName = hospitalObj.name || hospitalObj.hospitalName || 'Central Care Hospital';

      const settings = {
        appearance: {
          theme: prefs.theme || 'system',
          displayDensity: prefs.displayDensity || 'comfortable',
          reducedMotion: !!prefs.reducedMotion,
          highContrast: !!prefs.highContrast,
        },
        localization: {
          language: prefs.language || 'en',
          dateFormat: prefs.dateFormat || 'DD/MM/YYYY',
          timeFormat: prefs.timeFormat || '12h',
          timezone: prefs.timezone || 'UTC',
        },
        notifications: {
          email: prefs.notifications?.email ?? true,
          inApp: prefs.notifications?.inApp ?? true,
          appointments: prefs.notifications?.appointments ?? true,
          reminders: prefs.notifications?.reminders ?? true,
          queueUpdates: prefs.notifications?.queueUpdates ?? true,
          followUps: prefs.notifications?.followUps ?? true,
          labResults: prefs.notifications?.labResults ?? true,
          leaveUpdates: prefs.notifications?.leaveUpdates ?? true,
          system: true, // mandatory security & emergency alerts
        },
        consultation: {
          defaultAppointmentView: prefs.defaultAppointmentView || 'day',
          slotDurationMinutes: doctorUser.slotDurationMinutes || 30,
          bufferTimeMinutes: typeof doctorUser.bufferTimeMinutes === 'number' ? doctorUser.bufferTimeMinutes : 10,
          consultationFee: typeof doctorUser.consultationFee === 'number' ? doctorUser.consultationFee : 50,
          consultationMode: prefs.consultationMode || 'all',
          autoAdvanceQueue: !!prefs.autoAdvanceQueue,
        },
        scheduleSummary: {
          availableDays: doctorUser.availableDays?.length
            ? doctorUser.availableDays
            : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          workingHours: doctorUser.workingHours || { start: '09:00 AM', end: '05:00 PM' },
          department: (typeof doctorUser.department === 'object' ? doctorUser.department?.name : doctorUser.department) || 'General Medicine',
          specialization: doctorUser.specialization || 'Consultant Physician',
        },
        security: {
          role: doctorUser.roleName || (doctorUser.role?.name ? String(doctorUser.role.name).toUpperCase() : 'DOCTOR'),
          status: doctorUser.status || 'active',
          isEmailVerified: !!doctorUser.isEmailVerified,
          hospitalName: hospitalDisplayName,
          hospitalBranch: doctorUser.hospitalBranch || 'MAIN-01',
          mfaStatus: 'Managed by Hospital Policy',
          activeSessionsCount: Math.max(1, (doctorUser.refreshTokens || []).length),
          lastLogin: doctorUser.lastLogin || null,
        },
        metadata: {
          doctorId: doctorUser._id,
          lastSavedAt: prefs.lastSavedAt || doctorUser.updatedAt || new Date(),
        },
      };

      return ApiResponse.success(res, 'Doctor workspace settings retrieved successfully', settings);
    } catch (error) {
      logger.error('Error retrieving doctor settings:', error);
      next(error);
    }
  }

  /**
   * PUT /api/v1/doctor/settings
   * Update permitted workspace preferences, display settings, and consultation defaults
   */
  async updateDoctorSettings(req, res, next) {
    try {
      const doctorId = req.user._id;

      // 1. Strict protection of administrative & security fields
      const protectedFields = [
        'role',
        'roleName',
        'hospital',
        'hospitalId',
        'hospitalBranch',
        'branchCode',
        'status',
        'isActive',
        'isEmailVerified',
        'licenseNumber',
        'password',
        'refreshTokens',
      ];

      for (const field of protectedFields) {
        if (req.body[field] !== undefined) {
          throw new ApiError(
            403,
            `Unauthorized modification: Field "${field}" is protected and can only be updated by hospital administration.`
          );
        }
      }

      const { appearance, localization, notifications, consultation } = req.body;

      const user = await User.findById(doctorId);
      if (!user) {
        throw new ApiError(404, 'Doctor account not found.');
      }

      const currentPrefs = user.preferences || {};
      const updatedPrefs = { ...currentPrefs };

      // 2. Validate & apply Appearance settings
      if (appearance && typeof appearance === 'object') {
        if (appearance.theme !== undefined) {
          const validThemes = ['light', 'dark', 'system'];
          if (!validThemes.includes(appearance.theme)) {
            throw new ApiError(400, 'Invalid theme preference. Supported options: light, dark, system.');
          }
          updatedPrefs.theme = appearance.theme;
        }

        if (appearance.displayDensity !== undefined) {
          const validDensities = ['comfortable', 'compact'];
          if (!validDensities.includes(appearance.displayDensity)) {
            throw new ApiError(400, 'Invalid display density. Supported options: comfortable, compact.');
          }
          updatedPrefs.displayDensity = appearance.displayDensity;
        }

        if (appearance.reducedMotion !== undefined) {
          updatedPrefs.reducedMotion = !!appearance.reducedMotion;
        }

        if (appearance.highContrast !== undefined) {
          updatedPrefs.highContrast = !!appearance.highContrast;
        }
      }

      // 3. Validate & apply Localization settings
      if (localization && typeof localization === 'object') {
        if (localization.language !== undefined) {
          if (localization.language !== 'en') {
            throw new ApiError(400, 'Currently, "en" (English) is the primary supported clinical workspace language.');
          }
          updatedPrefs.language = localization.language;
        }

        if (localization.dateFormat !== undefined) {
          const validDateFormats = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];
          if (!validDateFormats.includes(localization.dateFormat)) {
            throw new ApiError(400, 'Invalid date format. Supported options: DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD.');
          }
          updatedPrefs.dateFormat = localization.dateFormat;
        }

        if (localization.timeFormat !== undefined) {
          const validTimeFormats = ['12h', '24h'];
          if (!validTimeFormats.includes(localization.timeFormat)) {
            throw new ApiError(400, 'Invalid time format. Supported options: 12h, 24h.');
          }
          updatedPrefs.timeFormat = localization.timeFormat;
        }

        if (localization.timezone !== undefined) {
          try {
            Intl.DateTimeFormat(undefined, { timeZone: localization.timezone });
          } catch (e) {
            throw new ApiError(400, `Invalid IANA time zone identifier: "${localization.timezone}". Example: "UTC", "Asia/Kolkata".`);
          }
          updatedPrefs.timezone = localization.timezone;
        }
      }

      // 4. Validate & apply Notification preferences
      if (notifications && typeof notifications === 'object') {
        const currentNotifs = updatedPrefs.notifications || {};
        updatedPrefs.notifications = {
          ...currentNotifs,
          email: notifications.email !== undefined ? !!notifications.email : (currentNotifs.email ?? true),
          inApp: notifications.inApp !== undefined ? !!notifications.inApp : (currentNotifs.inApp ?? true),
          appointments: notifications.appointments !== undefined ? !!notifications.appointments : (currentNotifs.appointments ?? true),
          reminders: notifications.reminders !== undefined ? !!notifications.reminders : (currentNotifs.reminders ?? true),
          queueUpdates: notifications.queueUpdates !== undefined ? !!notifications.queueUpdates : (currentNotifs.queueUpdates ?? true),
          followUps: notifications.followUps !== undefined ? !!notifications.followUps : (currentNotifs.followUps ?? true),
          labResults: notifications.labResults !== undefined ? !!notifications.labResults : (currentNotifs.labResults ?? true),
          leaveUpdates: notifications.leaveUpdates !== undefined ? !!notifications.leaveUpdates : (currentNotifs.leaveUpdates ?? true),
          system: true, // Emergency and security alerts are mandatory
        };
      }

      // 5. Validate & apply Consultation settings
      if (consultation && typeof consultation === 'object') {
        if (consultation.defaultAppointmentView !== undefined) {
          const validViews = ['day', 'week', 'month'];
          if (!validViews.includes(consultation.defaultAppointmentView)) {
            throw new ApiError(400, 'Invalid appointment view. Supported options: day, week, month.');
          }
          updatedPrefs.defaultAppointmentView = consultation.defaultAppointmentView;
        }

        if (consultation.consultationMode !== undefined) {
          const validModes = ['all', 'in_person', 'teleconsultation'];
          if (!validModes.includes(consultation.consultationMode)) {
            throw new ApiError(400, 'Invalid consultation mode. Supported options: all, in_person, teleconsultation.');
          }
          updatedPrefs.consultationMode = consultation.consultationMode;
        }

        if (consultation.autoAdvanceQueue !== undefined) {
          updatedPrefs.autoAdvanceQueue = !!consultation.autoAdvanceQueue;
        }

        if (consultation.slotDurationMinutes !== undefined) {
          const parsedDuration = Number(consultation.slotDurationMinutes);
          const validDurations = [10, 15, 20, 30, 45, 60, 90, 120];
          if (!validDurations.includes(parsedDuration)) {
            throw new ApiError(400, 'Invalid consultation duration. Supported options: 10, 15, 20, 30, 45, 60, 90, 120 minutes.');
          }
          user.slotDurationMinutes = parsedDuration;
        }

        if (consultation.bufferTimeMinutes !== undefined) {
          const parsedBuffer = Number(consultation.bufferTimeMinutes);
          const validBuffers = [0, 5, 10, 15, 20, 30];
          if (!validBuffers.includes(parsedBuffer)) {
            throw new ApiError(400, 'Invalid buffer time. Supported options: 0, 5, 10, 15, 20, 30 minutes.');
          }
          user.bufferTimeMinutes = parsedBuffer;
        }

        if (consultation.consultationFee !== undefined) {
          const parsedFee = Number(consultation.consultationFee);
          if (isNaN(parsedFee) || parsedFee < 0) {
            throw new ApiError(400, 'Consultation fee must be a non-negative number.');
          }
          user.consultationFee = parsedFee;
        }
      }

      updatedPrefs.lastSavedAt = new Date();
      user.preferences = updatedPrefs;
      user.markModified('preferences');

      await user.save({ validateBeforeSave: false });

      // Audit Log
      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'UPDATE_DOCTOR_SETTINGS',
        module: 'settings',
        status: 'SUCCESS',
        details: {
          updatedKeys: Object.keys(req.body),
        },
      });

      return this.getDoctorSettings(req, res, next);
    } catch (error) {
      logger.error('Error updating doctor settings:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/settings/revoke-other-sessions
   * Revoke other active device sessions while preserving the current active session
   */
  async revokeOtherSessions(req, res, next) {
    try {
      const doctorId = req.user._id;

      const user = await User.findById(doctorId);
      if (!user) {
        throw new ApiError(404, 'Doctor not found.');
      }

      // Retain only the most recent active refresh token (or empty if none)
      const currentTokens = user.refreshTokens || [];
      const preservedTokens = currentTokens.length > 0 ? [currentTokens[currentTokens.length - 1]] : [];

      user.refreshTokens = preservedTokens;
      user.markModified('refreshTokens');
      await user.save({ validateBeforeSave: false });

      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'REVOKE_OTHER_SESSIONS',
        module: 'auth',
        status: 'SUCCESS',
        details: {
          revokedCount: Math.max(0, currentTokens.length - preservedTokens.length),
        },
      });

      return ApiResponse.success(res, 'All other active sessions have been revoked successfully.', {
        activeSessionsCount: Math.max(1, preservedTokens.length),
      });
    } catch (error) {
      logger.error('Error revoking other doctor sessions:', error);
      next(error);
    }
  }

  /**
   * POST /api/v1/doctor/settings/reset
   * Reset workspace preferences to standard institutional defaults
   */
  async resetDoctorSettings(req, res, next) {
    try {
      const doctorId = req.user._id;

      const user = await User.findById(doctorId);
      if (!user) {
        throw new ApiError(404, 'Doctor not found.');
      }

      user.preferences = {
        theme: 'system',
        displayDensity: 'comfortable',
        reducedMotion: false,
        highContrast: false,
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        timezone: 'UTC',
        defaultAppointmentView: 'day',
        consultationMode: 'all',
        autoAdvanceQueue: false,
        notifications: {
          email: true,
          inApp: true,
          appointments: true,
          reminders: true,
          queueUpdates: true,
          followUps: true,
          labResults: true,
          leaveUpdates: true,
          system: true,
        },
        lastSavedAt: new Date(),
      };

      user.slotDurationMinutes = 30;
      user.bufferTimeMinutes = 10;
      user.markModified('preferences');

      await user.save({ validateBeforeSave: false });

      await AuditLog.create({
        user: doctorId,
        userEmail: req.user.email,
        userRole: 'DOCTOR',
        action: 'RESET_DOCTOR_SETTINGS',
        module: 'settings',
        status: 'SUCCESS',
        details: { resetToDefaults: true },
      });

      return this.getDoctorSettings(req, res, next);
    } catch (error) {
      logger.error('Error resetting doctor settings:', error);
      next(error);
    }
  }
}

module.exports = new DoctorController();


