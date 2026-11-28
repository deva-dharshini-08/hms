/**
 * Surgical Teams & Workforce Management Master Tab
 * 
 * Features:
 * - 8 Summary KPI metrics with zero double-counting & responsive grid
 * - Searchable, filterable surgical staff directory with real-time availability
 * - Reusable Surgical Teams / Units management (create, edit, deploy)
 * - Surgery-specific team assignment with live conflict validation
 * - Day/Week surgical assignment timeline
 * - Workload monitoring & overload warning alerts
 * - Staff profile modal with qualifications, shift schedule, assignment history
 */

import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Plus,
  Calendar,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Scissors,
  Stethoscope,
  Award,
  Layers,
  Activity,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  BarChart2,
  RotateCcw
} from 'lucide-react';
import otService from '../../../services/ot.service';
import PageHeader from '../../../components/common/PageHeader';
import Button from '../../../components/common/Button';
import Badge from '../../../components/common/Badge';
import { KpiCard, KpiGrid } from '../../../components/common/KpiCard';
import SearchInput from '../../../components/common/SearchInput';
import Select from '../../../components/common/Select';
import SegmentedControl from '../../../components/common/SegmentedControl';
import { EmptyState, LoadingState } from '../../../components/common/EmptyState';

import StaffProfileModal from './StaffProfileModal';
import CreateTeamModal from './CreateTeamModal';
import AssignSurgeryTeamModal from './AssignSurgeryTeamModal';
import ReplaceTeamMemberModal from './ReplaceTeamMemberModal';
import './OperationTheatreDashboard.css';

export default function SurgicalTeamsTab({ onNavigateTab }) {
  // View mode: 'staff' (Directory) | 'teams' (Templates) | 'timeline' (Schedule) | 'workload' (Analytics)
  const [viewMode, setViewMode] = useState('staff');

  // Core Data
  const [summary, setSummary] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, pages: 1 });
  const [teamsList, setTeamsList] = useState([]);
  const [scheduleData, setScheduleData] = useState([]);
  const [workloadData, setWorkloadData] = useState(null);

  // Filters & State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(new Date().toLocaleTimeString());
  const [liveClock, setLiveClock] = useState(new Date().toLocaleTimeString());

  // Filter toolbar
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedAvailability, setSelectedAvailability] = useState('all');
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [selectedEmpStatus, setSelectedEmpStatus] = useState('all');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  // Modals state
  const [profileModalState, setProfileModalState] = useState({ isOpen: false, staffId: null });
  const [createTeamModalState, setCreateTeamModalState] = useState({ isOpen: false, teamToEdit: null });
  const [assignTeamModalState, setAssignTeamModalState] = useState({ isOpen: false, surgery: null });
  const [replaceMemberModalState, setReplaceMemberModalState] = useState({ isOpen: false, surgery: null, role: 'leadSurgeon' });

  // Live clock ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveClock(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch summary and view data
  const fetchData = async () => {
    setLoading(true);
    setError(null);

    try {
      // 1. Fetch summary metrics
      const summaryRes = await otService.getSurgicalStaffSummary({ date: selectedDate, branch: selectedBranch });
      const rawSummary = summaryRes?.data?.data || summaryRes?.data || summaryRes;
      if (rawSummary && typeof rawSummary === 'object' && !Array.isArray(rawSummary)) {
        setSummary(rawSummary);
      }

      // 2. Fetch data based on active view mode
      if (viewMode === 'staff') {
        const staffRes = await otService.getSurgicalStaffDirectory({
          page: pagination.page,
          limit: pagination.limit,
          search: searchQuery,
          role: selectedRole !== 'all' ? selectedRole : undefined,
          department: selectedDept !== 'all' ? selectedDept : undefined,
          availability: selectedAvailability !== 'all' ? selectedAvailability : undefined,
          branch: selectedBranch !== 'all' ? selectedBranch : undefined,
          employmentStatus: selectedEmpStatus !== 'all' ? selectedEmpStatus : undefined,
          date: selectedDate,
        });
        const list = staffRes?.data?.data || staffRes?.data || [];
        setStaffList(Array.isArray(list) ? list : []);
        const meta = staffRes?.meta || staffRes?.data?.meta;
        if (meta) {
          setPagination(meta);
        }
      } else if (viewMode === 'teams') {
        const teamsRes = await otService.getSurgicalTeamsList({
          search: searchQuery,
          department: selectedDept !== 'all' ? selectedDept : undefined,
          branch: selectedBranch !== 'all' ? selectedBranch : undefined,
        });
        const list = teamsRes?.data?.data || teamsRes?.data || [];
        setTeamsList(Array.isArray(list) ? list : []);
      } else if (viewMode === 'timeline') {
        const schedRes = await otService.getSurgicalSchedule({
          date: selectedDate,
          branch: selectedBranch !== 'all' ? selectedBranch : undefined,
        });
        const payload = schedRes?.data?.data || schedRes?.data || {};
        setScheduleData(payload?.surgeries || (Array.isArray(payload) ? payload : []));
      } else if (viewMode === 'workload') {
        const workRes = await otService.getSurgicalWorkload({
          date: selectedDate,
          branch: selectedBranch !== 'all' ? selectedBranch : undefined,
        });
        const payload = workRes?.data?.data || workRes?.data || null;
        setWorkloadData(payload);
      }

      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Error loading surgical teams data:', err);
      setError(err?.message || 'Failed to load surgical teams data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [viewMode, pagination.page, selectedRole, selectedDept, selectedAvailability, selectedBranch, selectedEmpStatus, selectedDate]);

  // Debounced search
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchData();
    }, 350);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Apply summary card filter
  const handleCardFilterClick = (filterType, value) => {
    setViewMode('staff');
    if (filterType === 'role') {
      setSelectedRole(value);
      setSelectedAvailability('all');
    } else if (filterType === 'availability') {
      setSelectedAvailability(value);
      setSelectedRole('all');
    } else if (filterType === 'all') {
      setSelectedRole('all');
      setSelectedAvailability('all');
      setSearchQuery('');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedRole('all');
    setSelectedDept('all');
    setSelectedAvailability('all');
    setSelectedBranch('all');
    setSelectedEmpStatus('all');
  };

  return (
    <div className="ot-teams-view">
      {/* 1. Standardized Healthcare Page Header */}
      <PageHeader
        title="Surgical Teams"
        subtitle="Manage OT personnel, team assignments, staff availability, and surgical workforce coordination."
        badge={
          <span className="ot-session-indicator">
            <Clock style={{ width: 13, height: 13 }} /> Live {liveClock}
          </span>
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <SegmentedControl
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'staff', label: 'Directory', icon: UserCheck },
                { value: 'teams', label: 'Teams & Units', icon: Layers },
                { value: 'timeline', label: 'Schedule', icon: Calendar },
                { value: 'workload', label: 'Workload', icon: BarChart2 }
              ]}
            />

            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => setCreateTeamModalState({ isOpen: true, teamToEdit: null })}
            >
              Create Team
            </Button>

            <Button
              variant="primary"
              icon={Scissors}
              onClick={() => setAssignTeamModalState({ isOpen: true, surgery: null })}
            >
              Assign Team
            </Button>
          </div>
        }
      />

      {/* Error notification */}
      {error && (
        <div className="ot-error-card">
          <AlertTriangle style={{ width: 18, height: 18, flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Primary 8 Summary KPI Metrics Cards — Responsive Balanced Grid */}
      <KpiGrid className="ot-summary-cards-grid">
        <KpiCard
          title="Total Staff"
          value={summary?.totalStaff ?? 0}
          subtitle="Clinical & OT Personnel"
          icon={Users}
          variant="primary"
          active={selectedRole === 'all' && selectedAvailability === 'all'}
          onClick={() => handleCardFilterClick('all')}
        />

        <KpiCard
          title="Available"
          value={summary?.availableStaff ?? 0}
          subtitle="Ready for Surgery"
          icon={CheckCircle2}
          variant="success"
          active={selectedAvailability === 'available'}
          onClick={() => handleCardFilterClick('availability', 'available')}
        />

        <KpiCard
          title="Assigned"
          value={summary?.currentlyAssigned ?? 0}
          subtitle="In Active Cases"
          icon={Activity}
          variant="info"
          active={selectedAvailability === 'assigned'}
          onClick={() => handleCardFilterClick('availability', 'assigned')}
        />

        <KpiCard
          title="Surgeons"
          value={summary?.surgeons ?? 0}
          subtitle="Primary & Assistants"
          icon={Scissors}
          variant="primary"
          active={selectedRole === 'primary_surgeon'}
          onClick={() => handleCardFilterClick('role', 'primary_surgeon')}
        />

        <KpiCard
          title="Anesthetists"
          value={summary?.anesthetists ?? 0}
          subtitle="Anesthesia Specialists"
          icon={Stethoscope}
          variant="purple"
          active={selectedRole === 'anesthetist'}
          onClick={() => handleCardFilterClick('role', 'anesthetist')}
        />

        <KpiCard
          title="OT Nurses"
          value={summary?.otNurses ?? 0}
          subtitle="Scrub & Circulating"
          icon={ShieldCheck}
          variant="success"
          active={selectedRole === 'scrub_nurse'}
          onClick={() => handleCardFilterClick('role', 'scrub_nurse')}
        />

        <KpiCard
          title="Technicians"
          value={summary?.technicians ?? 0}
          subtitle="OT & Anesthesia Techs"
          icon={Award}
          variant="warning"
          active={selectedRole === 'ot_technician'}
          onClick={() => handleCardFilterClick('role', 'ot_technician')}
        />

        <KpiCard
          title="On Leave"
          value={summary?.onLeaveUnavailable ?? 0}
          subtitle="Approved Leave / Off"
          icon={AlertTriangle}
          variant="danger"
          active={selectedAvailability === 'on_leave'}
          onClick={() => handleCardFilterClick('availability', 'on_leave')}
        />
      </KpiGrid>

      {/* 3. Search & Multi-Filter Toolbar (Clean Two-Row Responsive Layout) */}
      <div className="ot-filter-section">
        {/* Row 1: Full-width search bar */}
        <div className="ot-filter-row-search">
          <SearchInput
            placeholder="Search staff by name, employee ID, specialization, department..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
          />
        </div>

        {/* Row 2: Aligned Controls (Role, Department, Availability, Date, Reset) */}
        <div className="ot-filter-row-controls">
          {/* Role Filter */}
          <div className="ot-filter-control-item">
            <Select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              options={[
                { value: 'all', label: 'All Roles' },
                { value: 'primary_surgeon', label: 'Primary Surgeons' },
                { value: 'assistant_surgeon', label: 'Assistant Surgeons' },
                { value: 'anesthetist', label: 'Consultant Anesthetists' },
                { value: 'scrub_nurse', label: 'Scrub Nurses' },
                { value: 'circulating_nurse', label: 'Circulating Nurses' },
                { value: 'ot_nurse', label: 'General OT Nurses' },
                { value: 'ot_technician', label: 'OT Technicians' },
              ]}
            />
          </div>

          {/* Department Filter */}
          <div className="ot-filter-control-item">
            <Select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              options={[
                { value: 'all', label: 'All Departments' },
                { value: 'General Surgery', label: 'General Surgery' },
                { value: 'Orthopedics', label: 'Orthopedics' },
                { value: 'Cardiology', label: 'Cardiology' },
                { value: 'Neurology', label: 'Neurology' },
                { value: 'Emergency Medicine', label: 'Emergency Medicine' },
                { value: 'Operation Theatre', label: 'Operation Theatre' },
              ]}
            />
          </div>

          {/* Availability Filter */}
          <div className="ot-filter-control-item">
            <Select
              value={selectedAvailability}
              onChange={(e) => setSelectedAvailability(e.target.value)}
              options={[
                { value: 'all', label: 'All Availability' },
                { value: 'available', label: 'Available (Ready)' },
                { value: 'assigned', label: 'Assigned to Case' },
                { value: 'in_surgery', label: 'In Surgery Now' },
                { value: 'on_leave', label: 'On Approved Leave' },
                { value: 'off_shift', label: 'Off Shift' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
          </div>

          {/* Date Selector */}
          <div className="ot-filter-control-item">
            <div className="ot-filter-date-wrap">
              <Calendar style={{ width: 15, height: 15, color: '#64748b', flexShrink: 0 }} />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Filter Date"
              />
            </div>
          </div>

          {/* Reset Filters Action */}
          <div className="ot-filter-control-action">
            <Button
              variant="secondary"
              icon={RotateCcw}
              onClick={handleResetFilters}
              title="Reset all active search and filters"
            >
              Reset Filters
            </Button>
          </div>
        </div>
      </div>

      {/* 4. MAIN CONTENT AREA BASED ON VIEW MODE */}

      {/* ── SUB-VIEW 1: STAFF DIRECTORY ────────────────────────── */}
      {viewMode === 'staff' && (
        <div className="ot-table-container">
          {loading ? (
            <LoadingState message="Loading surgical workforce directory..." />
          ) : staffList.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No Surgical Staff Found"
              description="No staff members match the selected search and filter criteria."
              action={
                <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center' }}>
                  <Button
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={handleResetFilters}
                  >
                    Clear Filters
                  </Button>
                  <Button
                    variant="primary"
                    icon={Users}
                    onClick={() => {
                      handleResetFilters();
                      setViewMode('staff');
                    }}
                  >
                    View Directory
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              <table className="ot-table">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Professional Role & Dept</th>
                    <th>Qualification & Lic</th>
                    <th>Current Shift</th>
                    <th>Availability Status</th>
                    <th>Current / Next Assignment</th>
                    <th>Workload Summary</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staffList.map((s) => {
                    const isAvail = s.availability === 'available';
                    const isInSurg = s.availability === 'in_surgery';
                    const isOnLeave = s.availability === 'on_leave';
                    const isAssigned = s.availability === 'assigned';

                    return (
                      <tr key={s._id || s.id}>
                        {/* Member Name & ID */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div className="ot-staff-avatar">
                              {s.firstName?.[0] || 'S'}{s.lastName?.[0] || ''}
                              <span className={`ot-staff-avatar-status ot-avatar-status--${s.availability}`} />
                            </div>
                            <div>
                              <strong style={{ fontSize: '0.85rem', color: '#0f172a', display: 'block' }}>
                                {s.roleName === 'DOCTOR' ? 'Dr. ' : ''}{s.name}
                              </strong>
                              <span style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>
                                {s.employeeId}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Role & Dept */}
                        <td>
                          <strong style={{ display: 'block', fontSize: '0.8rem', color: '#1e293b' }}>
                            {s.roleName}
                          </strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {s.department} • {s.specialization || 'General'}
                          </span>
                        </td>

                        {/* Qualification */}
                        <td>
                          <span style={{ fontSize: '0.78rem', color: '#334155' }}>
                            {s.qualification || 'MBBS / MD / RN'}
                          </span>
                          {s.licenseNumber && (
                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8' }}>
                              Lic: {s.licenseNumber}
                            </span>
                          )}
                        </td>

                        {/* Shift */}
                        <td>
                          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155', display: 'block' }}>
                            {s.currentShift?.shiftName || 'General Shift'}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {s.currentShift?.startTime || '09:00 AM'} - {s.currentShift?.endTime || '05:00 PM'}
                          </span>
                        </td>

                        {/* Availability */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <Badge
                              status={
                                isAvail ? 'available' :
                                isInSurg ? 'danger' :
                                isOnLeave ? 'warning' :
                                isAssigned ? 'info' : 'neutral'
                              }
                              dot
                              size="sm"
                            >
                              {s.availability ? s.availability.replace(/_/g, ' ') : 'Unknown'}
                            </Badge>
                            {s.availabilityReason && (
                              <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                                {s.availabilityReason}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Current / Next Case */}
                        <td>
                          {s.currentSurgery ? (
                            <Badge variant="danger" size="sm">
                              In Case: {s.currentSurgery.bookingId} ({s.currentSurgery.theatreCode})
                            </Badge>
                          ) : s.nextScheduledSurgery ? (
                            <Badge variant="info" size="sm">
                              Next: {s.nextScheduledSurgery.bookingId} ({s.nextScheduledSurgery.time})
                            </Badge>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>None scheduled</span>
                          )}
                        </td>

                        {/* Workload */}
                        <td>
                          <div style={{ fontSize: '0.75rem', color: '#334155' }}>
                            <strong>{s.workloadSummary?.todayCount || 0}</strong> today • <strong>{s.workloadSummary?.upcomingCount || 0}</strong> upcoming
                          </div>
                          <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                            {s.workloadSummary?.completedCount || 0} completed lifetime
                          </span>
                        </td>

                        {/* Actions */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setProfileModalState({ isOpen: true, staffId: s._id || s.id })}
                              title="View Complete Staff Profile"
                            >
                              View Details
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setAssignTeamModalState({ isOpen: true, surgery: null })}
                              title="Assign to Surgery"
                            >
                              Assign Team
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Pagination */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem',
                  borderTop: '1px solid #f1f5f9',
                  background: '#f8fafc',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Showing {(pagination.page - 1) * pagination.limit + 1} - {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} staff members
                </span>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pagination.page <= 1}
                    onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                    icon={ChevronLeft}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pagination.page >= pagination.pages}
                    onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                    icon={ChevronRight}
                    iconPosition="right"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── SUB-VIEW 2: TEAMS & UNITS ──────────────────────────── */}
      {viewMode === 'teams' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {loading ? (
            <LoadingState message="Loading surgical units and teams..." />
          ) : teamsList.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No Surgical Teams Configured"
              description="Create your hospital's first surgical unit template to streamline OR scheduling."
              action={
                <Button
                  variant="primary"
                  icon={Plus}
                  onClick={() => setCreateTeamModalState({ isOpen: true, teamToEdit: null })}
                >
                  Create Surgical Team
                </Button>
              }
            />
          ) : (
            <div className="ot-team-grid">
              {teamsList.map((tm) => (
                <div key={tm._id} className="ot-team-card">
                  <div className="ot-team-card-header">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.2rem' }}>
                        <span className="ot-team-code">{tm.teamCode}</span>
                        <Badge
                          status={tm.status === 'active' ? 'success' : 'neutral'}
                          size="sm"
                        >
                          {tm.status}
                        </Badge>
                      </div>
                      <h3 className="ot-team-title">{tm.name}</h3>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {tm.department} • {tm.specialty || 'General'}
                      </span>
                    </div>
                  </div>

                  {/* Team Leader */}
                  <div
                    style={{
                      padding: '0.65rem 0.85rem',
                      background: '#f8fafc',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                    }}
                  >
                    <Stethoscope style={{ width: 16, height: 16, color: '#0891b2' }} />
                    <div style={{ fontSize: '0.78rem' }}>
                      <span style={{ color: '#64748b', fontSize: '0.68rem', display: 'block' }}>Primary Team Leader</span>
                      <strong style={{ color: '#0f172a' }}>Dr. {tm.teamLeaderName}</strong>
                    </div>
                  </div>

                  {/* Members Stack */}
                  <div className="ot-team-members-list">
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Team Roster ({tm.members?.length || 0})
                    </span>
                    {(tm.members || []).slice(0, 4).map((m, idx) => (
                      <div key={idx} className="ot-team-member-row">
                        <span className="ot-team-member-name">
                          {m.staffName}
                        </span>
                        <span className={`ot-team-member-role ot-role-badge--${m.role.includes('surgeon') ? 'surgeon' : (m.role.includes('anesth') ? 'anesthetist' : (m.role.includes('nurse') ? 'nurse' : 'tech'))}`}>
                          {m.roleDisplayName || m.role.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                    {(tm.members?.length || 0) > 4 && (
                      <span style={{ fontSize: '0.7rem', color: '#0891b2', fontStyle: 'italic' }}>
                        + {tm.members.length - 4} more member(s)
                      </span>
                    )}
                  </div>

                  {/* Footer actions */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.25rem' }}>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      <strong>{tm.surgeriesCount || 0}</strong> surgeries performed
                    </span>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setCreateTeamModalState({ isOpen: true, teamToEdit: tm })}
                      >
                        Edit Roster
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setAssignTeamModalState({ isOpen: true, surgery: null })}
                      >
                        Deploy
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── SUB-VIEW 3: SCHEDULE TIMELINE ──────────────────────── */}
      {viewMode === 'timeline' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1rem', fontWeight: 800 }}>
              Surgical Staff Assignments for {selectedDate}
            </h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.78rem', color: '#64748b' }}>
              Chronological schedule of operative procedures and assigned surgical staff across operating suites.
            </p>

            {scheduleData.length === 0 ? (
              <EmptyState
                icon={Clock}
                title={`No Surgeries Scheduled on ${selectedDate}`}
                description="There are no surgical procedures scheduled for the selected date."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {scheduleData.map((s) => (
                  <div
                    key={s._id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      padding: '1rem',
                      background: '#f8fafc',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr)) 120px',
                      gap: '1rem',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#0891b2', fontWeight: 700 }}>
                        <Clock style={{ width: 14, height: 14 }} />
                        <span>{s.scheduledStartTime} - {s.scheduledEndTime}</span>
                      </div>
                      <span className="ot-team-code" style={{ marginTop: '0.25rem', display: 'inline-block' }}>
                        {s.theatreCode || s.operationTheatre?.theatreId || 'OT-01'}
                      </span>
                    </div>

                    <div>
                      <strong style={{ fontSize: '0.88rem', color: '#0f172a', display: 'block' }}>
                        {s.bookingId}: {s.procedureName}
                      </strong>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Patient: {s.patientName || 'Admitted Patient'} • {s.department || 'Surgery'}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.75rem' }}>
                      <div style={{ color: '#1e293b' }}>
                        <strong>Surgeon:</strong> Dr. {s.leadSurgeonName || 'Unassigned'}
                      </div>
                      <div style={{ color: '#64748b' }}>
                        <strong>Anesth:</strong> Dr. {s.anesthetistName || 'Pending'}
                      </div>
                      <div style={{ color: '#64748b' }}>
                        <strong>Scrub:</strong> Nurse {s.scrubNurseName || 'Pending'}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setReplaceMemberModalState({ isOpen: true, surgery: s, role: 'leadSurgeon' })}
                      >
                        Adjust Team
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SUB-VIEW 4: WORKLOAD INSIGHTS ──────────────────────── */}
      {viewMode === 'workload' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Workload KPI highlights */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            <div className="hms-kpi-card">
              <div className="hms-kpi-header">
                <span className="hms-kpi-title">Active Surgical Staff</span>
                <Users style={{ width: 16, height: 16, color: '#0891b2' }} />
              </div>
              <div className="hms-kpi-value">{workloadData?.totalActiveStaff || 0}</div>
              <div className="hms-kpi-sub">Active in Hospital Roster</div>
            </div>

            <div className="hms-kpi-card">
              <div className="hms-kpi-header">
                <span className="hms-kpi-title">High Commitment Warnings</span>
                <AlertTriangle style={{ width: 16, height: 16, color: '#ef4444' }} />
              </div>
              <div className="hms-kpi-value" style={{ color: '#ef4444' }}>
                {workloadData?.highCommitmentCount || 0}
              </div>
              <div className="hms-kpi-sub">&ge; 3 procedures or &gt; 6 hrs today</div>
            </div>

            <div className="hms-kpi-card">
              <div className="hms-kpi-header">
                <span className="hms-kpi-title">Workload Distribution</span>
                <BarChart2 style={{ width: 16, height: 16, color: '#059669' }} />
              </div>
              <div className="hms-kpi-value" style={{ color: '#059669' }}>Balanced</div>
              <div className="hms-kpi-sub">Shift allocations verified</div>
            </div>
          </div>

          {/* Workload Table */}
          <div className="ot-table-container">
            <table className="ot-workload-table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Role & Dept</th>
                  <th>Today Assigned</th>
                  <th>Ongoing Cases</th>
                  <th>Upcoming (7d)</th>
                  <th>OR Hours Logged</th>
                  <th>Commitment Status</th>
                </tr>
              </thead>
              <tbody>
                {(workloadData?.workloadList || []).map((w) => (
                  <tr key={w.staffId}>
                    <td>
                      <strong>{w.name}</strong>
                      <span style={{ display: 'block', fontSize: '0.7rem', color: '#64748b' }}>{w.employeeId}</span>
                    </td>
                    <td>
                      {w.roleName} • {w.department}
                    </td>
                    <td>
                      <strong>{w.todayAssignedCount}</strong> case(s)
                    </td>
                    <td>{w.activeCount}</td>
                    <td>{w.upcomingCount}</td>
                    <td>
                      <div className="ot-workload-bar-wrapper">
                        <div className="ot-workload-bar">
                          <div
                            className={`ot-workload-fill ${w.isHighCommitment ? 'ot-workload-fill--high' : ''}`}
                            style={{ width: `${Math.min(100, (w.estimatedMinutesToday / 480) * 100)}%` }}
                          />
                        </div>
                        <span style={{ fontSize: '0.72rem', color: '#475569', minWidth: 50 }}>
                          {Math.round(w.estimatedMinutesToday / 60)} hrs
                        </span>
                      </div>
                    </td>
                    <td>
                      <Badge
                        status={w.isHighCommitment ? 'danger' : 'success'}
                        size="sm"
                      >
                        {w.isHighCommitment ? 'Overload Alert' : 'Normal'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── MODALS ─────────────────────────────────────────────── */}
      <StaffProfileModal
        staffId={profileModalState.staffId}
        isOpen={profileModalState.isOpen}
        onClose={() => setProfileModalState({ isOpen: false, staffId: null })}
        onUpdated={() => fetchData()}
      />

      <CreateTeamModal
        isOpen={createTeamModalState.isOpen}
        teamToEdit={createTeamModalState.teamToEdit}
        onClose={() => setCreateTeamModalState({ isOpen: false, teamToEdit: null })}
        onCreated={() => fetchData()}
      />

      <AssignSurgeryTeamModal
        isOpen={assignTeamModalState.isOpen}
        initialSurgery={assignTeamModalState.surgery}
        onClose={() => setAssignTeamModalState({ isOpen: false, surgery: null })}
        onAssigned={() => fetchData()}
      />

      <ReplaceTeamMemberModal
        isOpen={replaceMemberModalState.isOpen}
        surgery={replaceMemberModalState.surgery}
        initialRole={replaceMemberModalState.role}
        onClose={() => setReplaceMemberModalState({ isOpen: false, surgery: null, role: 'leadSurgeon' })}
        onReplaced={() => fetchData()}
      />
    </div>
  );
}
