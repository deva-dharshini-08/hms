/**
 * Attendance Calculation & Business Rule Helpers
 *
 * Pure, reusable utilities for timezone-aware shift parsing, overnight shift
 * handling, late/early/overtime calculation, holiday/weekly-off checks,
 * and payroll attendance aggregation.
 */

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function isValidTimezone(timezone) {
  if (!timezone || typeof timezone !== 'string') return false;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/**
 * Format a Date into 'YYYY-MM-DD' in the hospital's configured IANA timezone.
 */
function getDateStrInTimezone(date = new Date(), timezone = 'UTC') {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().split('T')[0];
  }
  const tz = isValidTimezone(timezone) ? timezone : 'UTC';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Convert a wall-clock (YYYY-MM-DD, minutesSinceMidnight) in `timezone` into a UTC Date.
 */
function zonedWallClockToDate(dateStr, minutesSinceMidnight, timezone = 'UTC') {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  const year = y || new Date().getUTCFullYear();
  const month = m || 1;
  const day = d || 1;
  const hh = Math.floor(minutesSinceMidnight / 60);
  const mm = minutesSinceMidnight % 60;

  const utcGuess = new Date(Date.UTC(year, month - 1, day, hh, mm, 0, 0));
  if (!isValidTimezone(timezone) || timezone === 'UTC') {
    return utcGuess;
  }

  // Determine the timezone offset at utcGuess using Intl parts
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(utcGuess);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const zonedHour = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, zonedHour, map.minute, map.second || 0);
  const offsetMs = asUtc - utcGuess.getTime();
  return new Date(utcGuess.getTime() - offsetMs);
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 9 * 60;
  const s = String(timeStr).trim().toUpperCase();
  const match = s.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!match) return 9 * 60;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const meridiem = match[3];
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

function addDaysToDateStr(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().split('T')[0];
}

function parseShiftTimes(startTimeStr, endTimeStr, workDateStr, timezone = 'UTC') {
  const startMinutes = parseTimeToMinutes(startTimeStr || '09:00 AM');
  const endMinutes = parseTimeToMinutes(endTimeStr || '05:00 PM');
  const isOvernight = startMinutes > endMinutes;
  const baseDateStr = workDateStr || getDateStrInTimezone(new Date(), timezone);

  const scheduledStart = zonedWallClockToDate(baseDateStr, startMinutes, timezone);
  const shiftEndDateStr = isOvernight ? addDaysToDateStr(baseDateStr, 1) : baseDateStr;
  const scheduledEnd = zonedWallClockToDate(shiftEndDateStr, endMinutes, timezone);

  const durationHours = isOvernight
    ? (24 * 60 - startMinutes + endMinutes) / 60
    : Math.max(0.5, (endMinutes - startMinutes) / 60);

  return {
    startMinutes,
    endMinutes,
    isOvernight,
    scheduledStart,
    scheduledEnd,
    shiftEndDateStr,
    durationHours,
  };
}

const NON_PUNCH_STATUSES = new Set(['absent', 'on_leave', 'holiday', 'weekly_off', 'not_checked_in']);

/**
 * Compute attendance metrics consistently for check-in, check-out, manual mark, and admin update.
 */
function computeAttendanceMetrics({
  checkIn = null,
  checkOut = null,
  totalBreakMinutes = 0,
  shiftStartTime = '09:00 AM',
  shiftEndTime = '05:00 PM',
  workDateStr,
  timezone = 'UTC',
  lateGraceMinutes = 15,
  workHoursPerDay = 8,
  halfDayCutoffHours = 4,
  requestedStatus = null,
}) {
  const shiftTimes = parseShiftTimes(shiftStartTime, shiftEndTime, workDateStr, timezone);
  const checkInDate = checkIn ? new Date(checkIn) : null;
  const checkOutDate = checkOut ? new Date(checkOut) : null;

  if (checkInDate && Number.isNaN(checkInDate.getTime())) {
    const err = new Error('Invalid check-in timestamp.');
    err.statusCode = 400;
    throw err;
  }
  if (checkOutDate && Number.isNaN(checkOutDate.getTime())) {
    const err = new Error('Invalid check-out timestamp.');
    err.statusCode = 400;
    throw err;
  }
  if (checkOutDate && !checkInDate) {
    const err = new Error('Check-out cannot be recorded without a check-in time.');
    err.statusCode = 400;
    throw err;
  }
  if (checkInDate && checkOutDate && checkOutDate.getTime() < checkInDate.getTime()) {
    const err = new Error('Invalid checkout time: Checkout cannot be earlier than check-in time.');
    err.statusCode = 400;
    throw err;
  }

  let lateMinutes = 0;
  let earlyDepartureMinutes = 0;
  let workingHours = 0;
  let overtimeHours = 0;

  if (checkInDate && !NON_PUNCH_STATUSES.has(requestedStatus)) {
    const graceEndMs = shiftTimes.scheduledStart.getTime() + lateGraceMinutes * 60000;
    if (checkInDate.getTime() > graceEndMs) {
      lateMinutes = Math.max(0, Math.round((checkInDate.getTime() - shiftTimes.scheduledStart.getTime()) / 60000));
    }
  }

  if (checkInDate && checkOutDate) {
    const grossMinutes = Math.max(0, Math.round((checkOutDate.getTime() - checkInDate.getTime()) / 60000));
    const netMinutes = Math.max(0, grossMinutes - (Number(totalBreakMinutes) || 0));
    workingHours = parseFloat((netMinutes / 60).toFixed(2));

    if (checkOutDate.getTime() < shiftTimes.scheduledEnd.getTime()) {
      earlyDepartureMinutes = Math.max(
        0,
        Math.round((shiftTimes.scheduledEnd.getTime() - checkOutDate.getTime()) / 60000)
      );
    }

    const expectedHours = shiftTimes.durationHours || workHoursPerDay;
    if (workingHours > expectedHours) {
      overtimeHours = parseFloat((workingHours - expectedHours).toFixed(2));
    }
  }

  let status = requestedStatus || 'not_checked_in';
  if (!requestedStatus || requestedStatus === 'present' || requestedStatus === 'checked_in') {
    if (checkInDate && checkOutDate) {
      if (workingHours < halfDayCutoffHours) {
        status = 'half_day';
      } else if (lateMinutes > 0) {
        status = 'late';
      } else {
        status = 'present';
      }
    } else if (checkInDate && !checkOutDate) {
      status = requestedStatus === 'present' ? (lateMinutes > 0 ? 'late' : 'present') : (lateMinutes > 0 ? 'late' : 'checked_in');
    }
  } else if (requestedStatus === 'half_day' && checkInDate && checkOutDate) {
    status = 'half_day';
  }

  return {
    lateMinutes,
    earlyDepartureMinutes,
    workingHours,
    overtimeHours,
    isOvernight: shiftTimes.isOvernight,
    shiftEndDateStr: shiftTimes.shiftEndDateStr,
    status,
    shiftTimes,
  };
}

function findMatchingHoliday(hospitalSetting, dateStr, branchCode = 'MAIN-01') {
  const holidays = hospitalSetting?.holidays;
  if (!Array.isArray(holidays) || !dateStr) return null;
  const upperBranch = String(branchCode || 'MAIN-01').toUpperCase();
  return (
    holidays.find((h) => {
      if (h.date !== dateStr) return false;
      const hb = String(h.branchCode || 'ALL').toUpperCase();
      return hb === 'ALL' || hb === upperBranch;
    }) || null
  );
}

function isWeeklyOffDay(hrSetting, dateStr) {
  if (!dateStr) return false;
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayName = DAY_NAMES[dt.getUTCDay()];
  const offDays = hrSetting?.weeklyOffDays || ['Sunday'];
  return offDays.includes(dayName);
}

/**
 * Reusable payroll attendance aggregator consistent with previewPayrollRun / generatePayrollRun.
 */
function summarizeAttendanceForPayroll(attRecords = []) {
  let presentDays = 0;
  let totalHours = 0;
  let overtimeHours = 0;
  let halfDays = 0;
  let lateDays = 0;
  let absentDays = 0;
  let holidayDays = 0;
  let leaveDays = 0;

  for (const a of attRecords) {
    if (['present', 'late', 'half_day', 'checked_in'].includes(a.status) || (a.workingHours || 0) > 0) {
      presentDays += a.status === 'half_day' ? 0.5 : 1;
      totalHours += a.workingHours || 0;
      if (a.status === 'half_day') halfDays += 1;
      if (a.status === 'late') lateDays += 1;
    } else if (a.status === 'absent') {
      absentDays += 1;
    } else if (a.status === 'holiday') {
      holidayDays += 1;
    } else if (a.status === 'on_leave') {
      leaveDays += 1;
    }
    if (a.overtimeHours) overtimeHours += a.overtimeHours;
  }

  return {
    presentDays,
    totalHours: parseFloat(totalHours.toFixed(2)),
    overtimeHours: parseFloat(overtimeHours.toFixed(2)),
    halfDays,
    lateDays,
    absentDays,
    holidayDays,
    leaveDays,
  };
}

module.exports = {
  DAY_NAMES,
  NON_PUNCH_STATUSES,
  isValidTimezone,
  getDateStrInTimezone,
  zonedWallClockToDate,
  parseTimeToMinutes,
  addDaysToDateStr,
  parseShiftTimes,
  computeAttendanceMetrics,
  findMatchingHoliday,
  isWeeklyOffDay,
  summarizeAttendanceForPayroll,
};
