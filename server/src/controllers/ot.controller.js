/**
 * Operation Theatre (OT) Controller
 * 
 * Exposes endpoints for OT availability, surgery booking, live operation tracking,
 * pre-op checklists, surgical team coordination, post-op documentation, and analytics.
 */

const otService = require('../services/ot.service');
const OperationTheatre = require('../models/OperationTheatre');
const Surgery = require('../models/Surgery');
const OTEquipment = require('../models/OTEquipment');
const OTConsumable = require('../models/OTConsumable');
const OTSetting = require('../models/OTSetting');
const HospitalSetting = require('../models/HospitalSetting');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

class OTController {
  /**
   * Helper: Resolves authenticated user role, hospital facility, and branch context
   */
  async _resolveContext(req) {
    let hospitalId = req.user?.hospital;
    if (hospitalId && typeof hospitalId === 'object' && hospitalId._id) {
      hospitalId = hospitalId._id;
    }
    if (!hospitalId) {
      let defaultHospital = await HospitalSetting.findOne({ isActive: { $ne: false } }).lean();
      if (!defaultHospital) {
        defaultHospital = await HospitalSetting.findOne().lean();
      }
      hospitalId = defaultHospital?._id || null;
    }

    const userBranch = req.user?.hospitalBranch || req.user?.branchCode || 'MAIN-01';
    const rawRole = (
      req.user?.roleName ||
      (req.user?.role && req.user.role.name) ||
      (typeof req.user?.role === 'string' ? req.user.role : '')
    ).toUpperCase();

    const isAdmin = ['SUPER_ADMIN', 'HOSPITAL_ADMIN'].includes(rawRole);
    const isOTStaff = ['OT_STAFF', 'SUPER_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'NURSE'].includes(rawRole);

    return {
      user: req.user,
      hospitalId,
      userBranch,
      userRole: rawRole,
      isAdmin,
      isOTStaff,
    };
  }

  /**
   * GET /api/v1/ot/dashboard
   * Consolidated OT Dashboard Master KPI Metrics & Operational Indicators
   */
  async getDashboardSummary(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      // Auto-seed baseline OT records safely if none exist
      try {
        await otService.seedInitialOTData(ctx);
      } catch (seedErr) {
        logger.warn('Non-fatal OT baseline seeding notice:', seedErr.message);
      }

      const summary = await otService.getDashboardSummary(ctx, req.query);
      return ApiResponse.success(res, 'OT Dashboard metrics loaded', summary);
    } catch (err) {
      logger.error('OT getDashboardSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/schedule/today
   * Chronological Today's Surgery Schedule
   */
  async getTodaySchedule(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const schedule = await otService.getTodaySchedule(ctx, req.query);
      return ApiResponse.success(res, 'Today surgery schedule retrieved', schedule);
    } catch (err) {
      logger.error('OT getTodaySchedule error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/theatres
   * Operation Theatre Availability & Room Status
   */
  async getTheatresAvailability(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const theatres = await otService.getTheatresAvailability(ctx, req.query);
      return ApiResponse.success(res, 'OT availability status retrieved', theatres);
    } catch (err) {
      logger.error('OT getTheatresAvailability error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/active
   * Live Operation Tracking & Active Procedures
   */
  async getLiveOperationTracking(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const active = await otService.getLiveOperationTracking(ctx, req.query);
      return ApiResponse.success(res, 'Active live procedures retrieved', active);
    } catch (err) {
      logger.error('OT getLiveOperationTracking error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams
   * Surgical Teams Overview & Staff Availability Conflict Check
   */
  async getSurgicalTeamsOverview(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const teams = await otService.getSurgicalTeamsOverview(ctx, req.query);
      return ApiResponse.success(res, 'Surgical teams overview retrieved', teams);
    } catch (err) {
      logger.error('OT getSurgicalTeamsOverview error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/checklists
   * Pre-operative Readiness Checklist Overview
   */
  async getPreOpReadinessOverview(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const checklists = await otService.getPreOpReadinessOverview(ctx, req.query);
      return ApiResponse.success(res, 'Pre-operative checklists retrieved', checklists);
    } catch (err) {
      logger.error('OT getPreOpReadinessOverview error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/equipment-consumables
   * Equipment & Consumables Status & Low-Stock Alerts
   */
  async getEquipmentAndConsumablesOverview(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const overview = await otService.getEquipmentAndConsumablesOverview(ctx, req.query);
      return ApiResponse.success(res, 'OT equipment & consumables overview retrieved', overview);
    } catch (err) {
      logger.error('OT getEquipmentAndConsumablesOverview error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/upcoming
   * Upcoming Surgeries Schedule & Conflict Alerts
   */
  async getUpcomingSurgeriesAndAlerts(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const upcoming = await otService.getUpcomingSurgeriesAndAlerts(ctx, req.query);
      return ApiResponse.success(res, 'Upcoming surgeries & alerts retrieved', upcoming);
    } catch (err) {
      logger.error('OT getUpcomingSurgeriesAndAlerts error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/post-op
   * Procedure & Post-operative Documentation Overview
   */
  async getProcedureAndPostOpOverview(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const postOp = await otService.getProcedureAndPostOpOverview(ctx, req.query);
      return ApiResponse.success(res, 'Post-operative overview retrieved', postOp);
    } catch (err) {
      logger.error('OT getProcedureAndPostOpOverview error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/reports
   * Surgery Statistics & OT Utilization Analytics
   */
  async getAnalyticsAndReports(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const analytics = await otService.getAnalyticsAndReports(ctx, req.query);
      return ApiResponse.success(res, 'OT analytics and utilization report retrieved', analytics);
    } catch (err) {
      logger.error('OT getAnalyticsAndReports error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/stats
   * Summary Statistics for Scheduled Surgeries (8 Persisted Metrics)
   */
  async getSurgeriesStats(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const stats = await otService.getSurgeriesStats(ctx, req.query);
      return ApiResponse.success(res, 'Surgeries summary statistics retrieved', stats);
    } catch (err) {
      logger.error('OT getSurgeriesStats error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/calendar
   * Calendar & Timeline Schedule Data
   */
  async getSurgeriesCalendar(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const calendar = await otService.getSurgeriesCalendar(ctx, req.query);
      return ApiResponse.success(res, 'Surgeries calendar schedule retrieved', calendar);
    } catch (err) {
      logger.error('OT getSurgeriesCalendar error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/export
   * Export Filtered Surgeries as CSV
   */
  async exportSurgeries(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const csv = await otService.exportSurgeriesCsv(ctx, req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="scheduled-surgeries-${Date.now()}.csv"`);
      return res.status(200).send(csv);
    } catch (err) {
      logger.error('OT exportSurgeries error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/patients/search
   * Search Patients with Active Admissions & Allergies for OT
   */
  async searchPatientsForOT(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const patients = await otService.searchPatientsForOT(ctx, req.query);
      return ApiResponse.success(res, 'Patients matching query retrieved', patients);
    } catch (err) {
      logger.error('OT searchPatientsForOT error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/staff-roster
   * Staff Roster & Availability (Surgeons, Anesthetists, Nurses)
   */
  async getStaffRosterForOT(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const roster = await otService.getStaffRosterForOT(ctx, req.query);
      return ApiResponse.success(res, 'Staff roster and availability retrieved', roster);
    } catch (err) {
      logger.error('OT getStaffRosterForOT error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries
   * Query & Search Surgeries
   */
  async getSurgeries(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const result = await otService.getSurgeries(ctx, req.query);
      return ApiResponse.success(res, 'Surgeries retrieved successfully', result);
    } catch (err) {
      logger.error('OT getSurgeries error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries
   * Book New Surgery
   */
  async bookSurgery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const surgery = await otService.bookSurgery(ctx, req.body);
      return ApiResponse.created(res, 'Surgery booked successfully', surgery);
    } catch (err) {
      logger.error('OT bookSurgery error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/surgeries/:id
   * Fetch Single Surgery Booking Details
   */
  async getSurgeryById(req, res, next) {
    try {
      const { id } = req.params;
      const surgery = await Surgery.findById(id)
        .populate('patient', 'firstName lastName patientId gender dateOfBirth phone email allergies bloodGroup address mrn')
        .populate('leadSurgeon', 'firstName lastName department designation employeeId specialization email phone')
        .populate('assistantSurgeon', 'firstName lastName department designation employeeId')
        .populate('anesthetist', 'firstName lastName department designation specialization employeeId')
        .populate('scrubNurse', 'firstName lastName employeeId')
        .populate('circulatingNurse', 'firstName lastName employeeId')
        .populate('otTechnician', 'firstName lastName employeeId')
        .populate('operationTheatre')
        .populate('admission')
        .populate('bookedBy', 'firstName lastName email')
        .lean();

      if (!surgery) {
        throw new ApiError(404, 'Surgery booking not found.');
      }

      return ApiResponse.success(res, 'Surgery details retrieved', surgery);
    } catch (err) {
      logger.error('OT getSurgeryById error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/surgeries/:id
   * Update Surgery Schedule Details & Assignments
   */
  async updateSurgeryDetails(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.updateSurgeryDetails(ctx, id, req.body);
      return ApiResponse.success(res, 'Surgery schedule updated successfully', surgery);
    } catch (err) {
      logger.error('OT updateSurgeryDetails error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries/:id/reschedule
   * Reschedule Surgery Workflow
   */
  async rescheduleSurgery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.rescheduleSurgery(ctx, id, req.body);
      return ApiResponse.success(res, 'Surgery rescheduled successfully', surgery);
    } catch (err) {
      logger.error('OT rescheduleSurgery error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries/:id/cancel
   * Cancel Surgery Workflow
   */
  async cancelSurgery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.cancelSurgery(ctx, id, req.body);
      return ApiResponse.success(res, 'Surgery cancelled successfully', surgery);
    } catch (err) {
      logger.error('OT cancelSurgery error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries/:id/postpone
   * Postpone Surgery Workflow
   */
  async postponeSurgery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.postponeSurgery(ctx, id, req.body);
      return ApiResponse.success(res, 'Surgery postponed successfully', surgery);
    } catch (err) {
      logger.error('OT postponeSurgery error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/surgeries/:id/status
   * Update Surgery Status (Lifecycle Transitions)
   */
  async updateSurgeryStatus(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.updateSurgeryStatus(ctx, id, req.body);
      return ApiResponse.success(res, `Surgery status updated to '${surgery.status}'`, surgery);
    } catch (err) {
      logger.error('OT updateSurgeryStatus error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries/:id/start
   * Start Procedure (Sets actualStartTime and marks OT occupied)
   */
  async startSurgery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.updateSurgeryStatus(ctx, id, {
        status: 'procedure_started',
        notes: req.body?.notes || 'Procedure started by surgical team',
      });
      return ApiResponse.success(res, 'Procedure started successfully', surgery);
    } catch (err) {
      logger.error('OT startSurgery error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries/:id/complete
   * Complete Procedure (Sets actualEndTime and marks OT cleaning)
   */
  async completeSurgery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.updateSurgeryStatus(ctx, id, {
        status: 'completed',
        notes: req.body?.notes || 'Procedure successfully completed',
      });
      return ApiResponse.success(res, 'Procedure completed successfully', surgery);
    } catch (err) {
      logger.error('OT completeSurgery error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/surgeries/:id/checklist
   * Update Pre-operative Readiness Checklist Item
   */
  async updatePreOpChecklist(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.updatePreOpChecklist(ctx, id, req.body);
      return ApiResponse.success(res, 'Pre-operative checklist updated', surgery);
    } catch (err) {
      logger.error('OT updatePreOpChecklist error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/surgeries/:id/post-op-notes
   * Save Surgeon & Anesthesia Post-Operative Notes
   */
  async savePostOpNotes(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const surgery = await otService.savePostOpNotes(ctx, id, req.body);
      return ApiResponse.success(res, 'Post-operative notes saved successfully', surgery.postOpNotes);
    } catch (err) {
      logger.error('OT savePostOpNotes error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/theatres/:id/status
   * Update Operation Theatre Status
   */
  async updateTheatreStatus(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.updateTheatreStatus(ctx, id, req.body);
      return ApiResponse.success(res, `Theatre status updated to '${theatre.status}'`, theatre);
    } catch (err) {
      logger.error('OT updateTheatreStatus error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/settings
   * Fetch OT Operational Configurations
   */
  async getOTSettings(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.hospitalId) {
        return ApiResponse.success(res, 'OT operational settings retrieved', {});
      }
      let settings = await OTSetting.findOneAndUpdate(
        { hospital: ctx.hospitalId },
        {
          $setOnInsert: {
            hospital: ctx.hospitalId,
            hospitalBranch: ctx.userBranch || 'MAIN-01',
          },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      ).lean();
      return ApiResponse.success(res, 'OT operational settings retrieved', settings);
    } catch (err) {
      logger.error('OT getOTSettings error:', err);
      // In case of any concurrent upsert conflict, fallback to read-only query
      try {
        const ctx = await this._resolveContext(req);
        if (ctx.hospitalId) {
          const settings = await OTSetting.findOne({ hospital: ctx.hospitalId }).lean();
          if (settings) {
            return ApiResponse.success(res, 'OT operational settings retrieved', settings);
          }
        }
      } catch (fallbackErr) {
        logger.error('OT getOTSettings fallback error:', fallbackErr);
      }
      return ApiResponse.success(res, 'OT operational settings retrieved', {});
    }
  }

  /**
   * PUT /api/v1/ot/settings
   * Update OT Operational Configurations
   */
  async updateOTSettings(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      if (!ctx.hospitalId) {
        return ApiResponse.badRequest(res, 'Hospital context is required');
      }
      const settings = await OTSetting.findOneAndUpdate(
        { hospital: ctx.hospitalId },
        {
          $set: {
            ...req.body,
            lastUpdatedBy: ctx.user?._id,
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true }
      );
      return ApiResponse.success(res, 'OT operational settings updated', settings);
    } catch (err) {
      logger.error('OT updateOTSettings error:', err);
      return next(err);
    }
  }
  /**
   * GET /api/v1/ot/theatres/stats
   * Fetch 8 Summary Metrics for OT Room Status
   */
  async getRoomStatusStats(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const stats = await otService.getRoomStatusStats(ctx, req.query);
      return ApiResponse.success(res, 'OT Room Status summary statistics retrieved', stats);
    } catch (err) {
      logger.error('OT getRoomStatusStats error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/theatres/timeline
   * Fetch OT Suites Schedule & Operational Timeline
   */
  async getRoomStatusTimeline(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const timeline = await otService.getRoomStatusTimeline(ctx, req.query);
      return ApiResponse.success(res, 'OT Room timeline retrieved', timeline);
    } catch (err) {
      logger.error('OT getRoomStatusTimeline error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/theatres/export
   * Export OT Room Status Report to CSV
   */
  async exportRoomStatus(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const csv = await otService.exportRoomStatusCsv(ctx, req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=ot-room-status-${Date.now()}.csv`);
      return res.status(200).send(csv);
    } catch (err) {
      logger.error('OT exportRoomStatus error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres
   * Create New Operating Theatre Suite
   */
  async createOperationTheatre(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const theatre = await otService.createOperationTheatre(ctx, req.body);
      return ApiResponse.created(res, `Operation Theatre '${theatre.name}' created successfully`, theatre);
    } catch (err) {
      logger.error('OT createOperationTheatre error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/theatres/:id
   * Fetch Full OT Room Details (Overview, Surgery, Schedule, Equipment, Cleaning, Safety, Maintenance)
   */
  async getTheatreDetails(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const details = await otService.getTheatreDetails(ctx, id);
      return ApiResponse.success(res, 'OT Room details retrieved', details);
    } catch (err) {
      logger.error('OT getTheatreDetails error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/theatres/:id
   * Update OT Room Configuration
   */
  async updateTheatreDetails(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.updateTheatreDetails(ctx, id, req.body);
      return ApiResponse.success(res, 'OT Room configuration updated', theatre);
    } catch (err) {
      logger.error('OT updateTheatreDetails error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/occupancy/start
   * Start Live Room Occupancy
   */
  async startRoomOccupancy(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.startRoomOccupancy(ctx, id, req.body);
      return ApiResponse.success(res, `Room occupancy started for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT startRoomOccupancy error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/occupancy/end
   * End Room Occupancy (Release to Cleaning)
   */
  async endRoomOccupancy(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.endRoomOccupancy(ctx, id, req.body);
      return ApiResponse.success(res, `Room released. Turnover cleaning initiated for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT endRoomOccupancy error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/cleaning/start
   */
  async startCleaning(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.startCleaning(ctx, id, req.body);
      return ApiResponse.success(res, `Cleaning started for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT startCleaning error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/theatres/:id/cleaning
   */
  async updateCleaning(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.updateCleaning(ctx, id, req.body);
      return ApiResponse.success(res, `Cleaning updated for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT updateCleaning error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/cleaning/complete
   */
  async completeCleaning(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.completeCleaning(ctx, id, req.body);
      return ApiResponse.success(res, `Cleaning completed for ${theatre.name}. Awaiting verification.`, theatre);
    } catch (err) {
      logger.error('OT completeCleaning error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/cleaning/verify
   */
  async verifyCleaning(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.verifyCleaning(ctx, id, req.body);
      return ApiResponse.success(res, `Cleaning verified for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT verifyCleaning error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/cleaning/fail
   */
  async failCleaning(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.failCleaning(ctx, id, req.body);
      return ApiResponse.success(res, `Cleaning inspection failed. Room kept unavailable.`, theatre);
    } catch (err) {
      logger.error('OT failCleaning error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/maintenance
   */
  async createMaintenanceRequest(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.createMaintenanceRequest(ctx, id, req.body);
      return ApiResponse.success(res, `Maintenance request created for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT createMaintenanceRequest error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/theatres/:id/maintenance/:reqId
   */
  async updateMaintenanceStatus(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id, reqId } = req.params;
      const theatre = await otService.updateMaintenanceStatus(ctx, id, reqId, req.body);
      return ApiResponse.success(res, `Maintenance request updated for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT updateMaintenanceStatus error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/theatres/:id/safety-inspection
   */
  async recordSafetyInspection(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const theatre = await otService.recordSafetyInspection(ctx, id, req.body);
      return ApiResponse.success(res, `Safety inspection recorded for ${theatre.name}`, theatre);
    } catch (err) {
      logger.error('OT recordSafetyInspection error:', err);
      return next(err);
    }
  }

  // =========================================================================
  // SURGICAL WORKFORCE & TEAMS MANAGEMENT CONTROLLER ACTIONS
  // =========================================================================

  /**
   * GET /api/v1/ot/teams/stats
   * 8 Summary KPI Metrics for Surgical Workforce
   */
  async getSurgicalStaffSummary(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const summary = await otService.getSurgicalStaffSummary(ctx, req.query);
      return ApiResponse.success(res, 'Surgical workforce summary metrics retrieved', summary);
    } catch (err) {
      logger.error('OT getSurgicalStaffSummary error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/staff
   * Searchable, Filterable Surgical Staff Directory
   */
  async getSurgicalStaffDirectory(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const result = await otService.getSurgicalStaffDirectory(ctx, req.query);
      return ApiResponse.success(res, 'Surgical staff directory retrieved', result.staff, result.pagination);
    } catch (err) {
      logger.error('OT getSurgicalStaffDirectory error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/staff/:id
   * Staff Detailed Profile & Credentials
   */
  async getStaffProfileDetails(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const profile = await otService.getStaffProfileDetails(ctx, id);
      return ApiResponse.success(res, 'Staff member profile retrieved', profile);
    } catch (err) {
      logger.error('OT getStaffProfileDetails error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/teams/staff/:id/qualifications
   * Update Staff OT Qualifications & Certifications
   */
  async updateStaffOTQualifications(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const qualifications = await otService.updateStaffOTQualifications(ctx, id, req.body);
      return ApiResponse.success(res, 'Staff OT qualifications updated successfully', qualifications);
    } catch (err) {
      logger.error('OT updateStaffOTQualifications error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/staff/:id/availability
   * Check Individual Staff Availability for a Time Window
   */
  async checkStaffAvailability(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const availability = await otService.checkStaffAvailability(ctx, id, req.query);
      return ApiResponse.success(res, 'Staff availability verified', availability);
    } catch (err) {
      logger.error('OT checkStaffAvailability error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/teams/validate-assignment
   * Pre-assignment Validation Engine
   */
  async validateTeamAssignment(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const validation = await otService.validateTeamAssignment(ctx, req.body);
      return ApiResponse.success(res, 'Team assignment validation completed', validation);
    } catch (err) {
      logger.error('OT validateTeamAssignment error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/templates
   * List Reusable Surgical Teams / Templates
   */
  async getSurgicalTeamsList(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const teams = await otService.getSurgicalTeamsList(ctx, req.query);
      return ApiResponse.success(res, 'Surgical teams retrieved', teams);
    } catch (err) {
      logger.error('OT getSurgicalTeamsList error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/teams/templates
   * Create New Surgical Team
   */
  async createSurgicalTeam(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const team = await otService.createSurgicalTeam(ctx, req.body);
      return ApiResponse.created(res, `Surgical Team '${team.name}' created successfully`, team);
    } catch (err) {
      logger.error('OT createSurgicalTeam error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/templates/:id
   * Get Surgical Team by ID
   */
  async getSurgicalTeamById(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const team = await otService.getSurgicalTeamById(ctx, id);
      return ApiResponse.success(res, 'Surgical team details retrieved', team);
    } catch (err) {
      logger.error('OT getSurgicalTeamById error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/teams/templates/:id
   * Update Surgical Team
   */
  async updateSurgicalTeam(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const team = await otService.updateSurgicalTeam(ctx, id, req.body);
      return ApiResponse.success(res, `Surgical Team '${team.name}' updated successfully`, team);
    } catch (err) {
      logger.error('OT updateSurgicalTeam error:', err);
      return next(err);
    }
  }

  /**
   * DELETE /api/v1/ot/teams/templates/:id
   * Deactivate Surgical Team
   */
  async deleteSurgicalTeam(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { id } = req.params;
      const result = await otService.deleteSurgicalTeam(ctx, id);
      return ApiResponse.success(res, result.message, result);
    } catch (err) {
      logger.error('OT deleteSurgicalTeam error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/teams/assign-surgery
   * Assign or Update Surgical Team for a Surgery
   */
  async assignSurgeryTeam(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { surgeryId } = req.body;
      if (!surgeryId) throw new ApiError(400, 'surgeryId is required');
      const surgery = await otService.assignSurgeryTeam(ctx, surgeryId, req.body);
      return ApiResponse.success(res, `Surgical team assigned to procedure ${surgery.bookingId}`, surgery);
    } catch (err) {
      logger.error('OT assignSurgeryTeam error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/teams/replace-member
   * Replace Team Member on a Surgery with Mandatory Reason
   */
  async replaceTeamMember(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { surgeryId } = req.body;
      if (!surgeryId) throw new ApiError(400, 'surgeryId is required');
      const surgery = await otService.replaceTeamMember(ctx, surgeryId, req.body);
      return ApiResponse.success(res, `Team member replaced on surgery ${surgery.bookingId}`, surgery);
    } catch (err) {
      logger.error('OT replaceTeamMember error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/teams/remove-member
   * Remove Optional Team Member from a Surgery
   */
  async removeTeamMember(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const { surgeryId } = req.body;
      if (!surgeryId) throw new ApiError(400, 'surgeryId is required');
      const surgery = await otService.removeTeamMember(ctx, surgeryId, req.body);
      return ApiResponse.success(res, `Team member removed from surgery ${surgery.bookingId}`, surgery);
    } catch (err) {
      logger.error('OT removeTeamMember error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/schedule
   * Timeline / Calendar View of Surgery Assignments
   */
  async getSurgicalSchedule(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const schedule = await otService.getSurgicalSchedule(ctx, req.query);
      return ApiResponse.success(res, 'Surgical schedule retrieved', schedule);
    } catch (err) {
      logger.error('OT getSurgicalSchedule error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/workload
   * Surgical Staff Workload Monitoring
   */
  async getSurgicalWorkload(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const workload = await otService.getSurgicalWorkload(ctx, req.query);
      return ApiResponse.success(res, 'Surgical workload metrics retrieved', workload);
    } catch (err) {
      logger.error('OT getSurgicalWorkload error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/teams/export
   * Export Surgical Staff Directory to CSV
   */
  async exportSurgicalStaff(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const csv = await otService.exportSurgicalStaffCsv(ctx, req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=surgical-staff-${Date.now()}.csv`);
      return res.status(200).send(csv);
    } catch (err) {
      logger.error('OT exportSurgicalStaff error:', err);
      return next(err);
    }
  }

  // ==========================================
  // POST-OP RECOVERY (PACU) CONTROLLER METHODS
  // ==========================================

  /**
   * GET /api/v1/ot/recovery/stats
   * Fetch 8 PACU Recovery KPI Metrics
   */
  async getRecoveryStats(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const stats = await otService.getRecoveryStats(ctx, req.query);
      return ApiResponse.success(res, 'PACU Recovery statistics retrieved', stats);
    } catch (err) {
      logger.error('OT getRecoveryStats error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/recovery/patients
   * Fetch Filtered & Paginated Recovery Patients List
   */
  async getRecoveryPatients(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const result = await otService.getRecoveryPatients(ctx, req.query);
      return ApiResponse.success(res, 'Recovery patients retrieved', result);
    } catch (err) {
      logger.error('OT getRecoveryPatients error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/recovery/eligible-surgeries
   * Fetch Surgeries Eligible for PACU Admission
   */
  async getEligibleSurgeriesForRecovery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const surgeries = await otService.getEligibleSurgeriesForRecovery(ctx, req.query);
      return ApiResponse.success(res, 'Eligible surgeries for recovery retrieved', surgeries);
    } catch (err) {
      logger.error('OT getEligibleSurgeriesForRecovery error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/recovery/bays
   * Fetch PACU Recovery Beds/Bays with Live Occupancy
   */
  async getRecoveryBays(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const bays = await otService.getRecoveryBays(ctx, req.query);
      return ApiResponse.success(res, 'PACU recovery bays retrieved', bays);
    } catch (err) {
      logger.error('OT getRecoveryBays error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/admit
   * Admit Patient to Post-Op Recovery (PACU)
   */
  async admitPatientToRecovery(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.admitPatientToRecovery(ctx, req.body);
      return ApiResponse.created(res, `Patient successfully admitted to PACU (${recovery.recoveryId})`, recovery);
    } catch (err) {
      logger.error('OT admitPatientToRecovery error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/recovery/patients/:id
   * Fetch Comprehensive 12-Section Recovery Patient Record
   */
  async getRecoveryDetails(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.getRecoveryDetails(ctx, req.params.id);
      return ApiResponse.success(res, 'Recovery details retrieved', recovery);
    } catch (err) {
      logger.error('OT getRecoveryDetails error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/vitals
   * Record PACU Vital Signs and Auto-Trigger Clinical Alerts
   */
  async recordRecoveryVitals(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.recordRecoveryVitals(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Recovery vital signs recorded successfully', recovery);
    } catch (err) {
      logger.error('OT recordRecoveryVitals error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/pain
   * Record Pain Assessment (0-10) and Management Action
   */
  async recordPainAssessment(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.recordPainAssessment(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Pain assessment recorded successfully', recovery);
    } catch (err) {
      logger.error('OT recordPainAssessment error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/notes
   * Add Post-Op Nursing Clinical Care Note
   */
  async addNursingNote(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.addNursingNote(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Nursing clinical note added', recovery);
    } catch (err) {
      logger.error('OT addNursingNote error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/recovery/patients/:id/medications/:medId
   * Administer or Update Post-Op Medication
   */
  async recordMedicationAdministration(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.recordMedicationAdministration(ctx, req.params.id, req.params.medId, req.body);
      return ApiResponse.success(res, 'Medication status updated', recovery);
    } catch (err) {
      logger.error('OT recordMedicationAdministration error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/assessment
   * Record Aldrete Recovery Scoring & Discharge Assessment
   */
  async recordRecoveryAssessment(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.recordRecoveryAssessment(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Recovery score and assessment updated', recovery);
    } catch (err) {
      logger.error('OT recordRecoveryAssessment error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/recovery/patients/:id/checklist
   * Update Recovery Readiness Checklist Items
   */
  async updateRecoveryChecklist(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.updateRecoveryChecklist(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Recovery checklist updated', recovery);
    } catch (err) {
      logger.error('OT updateRecoveryChecklist error:', err);
      return next(err);
    }
  }

  /**
   * PUT /api/v1/ot/recovery/patients/:id/alerts/:alertId
   * Acknowledge or Resolve Clinical Alert
   */
  async resolveClinicalAlert(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.resolveClinicalAlert(ctx, req.params.id, req.params.alertId, req.body);
      return ApiResponse.success(res, 'Clinical alert resolved', recovery);
    } catch (err) {
      logger.error('OT resolveClinicalAlert error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/doctor-review
   * Record Clinician Review & Clearance Authorization
   */
  async recordDoctorReview(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.recordDoctorReview(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Doctor review documented', recovery);
    } catch (err) {
      logger.error('OT recordDoctorReview error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/authorize-transfer
   * Authorize Transfer Destination and Receiving Team
   */
  async authorizeTransfer(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.authorizeTransfer(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Transfer authorized successfully', recovery);
    } catch (err) {
      logger.error('OT authorizeTransfer error:', err);
      return next(err);
    }
  }

  /**
   * POST /api/v1/ot/recovery/patients/:id/complete-transfer
   * Complete Transfer, Release PACU Bed, Update Ward & Admission
   */
  async completeTransfer(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const recovery = await otService.completeTransfer(ctx, req.params.id, req.body);
      return ApiResponse.success(res, 'Transfer completed and PACU bed released', recovery);
    } catch (err) {
      logger.error('OT completeTransfer error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/recovery/patients/:id/timeline
   * Fetch Chronological Recovery Audit Event Timeline
   */
  async getRecoveryTimeline(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const timeline = await otService.getRecoveryTimeline(ctx, req.params.id);
      return ApiResponse.success(res, 'Recovery timeline retrieved', timeline);
    } catch (err) {
      logger.error('OT getRecoveryTimeline error:', err);
      return next(err);
    }
  }

  /**
   * GET /api/v1/ot/recovery/export
   * Export Recovery Patients to CSV
   */
  async exportRecoveryCsv(req, res, next) {
    try {
      const ctx = await this._resolveContext(req);
      const csv = await otService.exportRecoveryCsv(ctx, req.query);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=pacu-recovery-${Date.now()}.csv`);
      return res.status(200).send(csv);
    } catch (err) {
      logger.error('OT exportRecoveryCsv error:', err);
      return next(err);
    }
  }
}

module.exports = new OTController();
