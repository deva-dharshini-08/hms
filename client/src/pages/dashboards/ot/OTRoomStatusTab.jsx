/**
 * Operation Theatre (OT) Room Status Tab
 * 
 * Master workspace tab for monitoring operating room availability,
 * occupancy, turnover cleaning, equipment readiness, and maintenance activities.
 * Built with standardized HMS Design System components.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Bed,
  CheckCircle2,
  Clock,
  Sparkles,
  Wrench,
  AlertTriangle,
  ShieldAlert,
  PlayCircle,
  Plus,
  Calendar,
  LayoutGrid,
  List,
  Eye,
  SlidersHorizontal,
  ChevronRight,
  Activity,
} from 'lucide-react';
import otService from '../../../services/ot.service';
import OTRoomDetailsModal from './OTRoomDetailsModal';
import RoomStatusChangeModal from './RoomStatusChangeModal';
import CreateMaintenanceModal from './CreateMaintenanceModal';
import AddOTRoomModal from './AddOTRoomModal';
import {
  Button,
  SearchInput,
  Select,
  Badge,
  KpiCard,
  KpiGrid,
  SegmentedControl,
  PageHeader,
  EmptyState,
  LoadingState,
} from '../../../components/common';
import './OperationTheatreDashboard.css';

const DEPARTMENTS = [
  'General Surgery',
  'Cardiology & Vascular',
  'Orthopedics',
  'Neurosurgery',
  'Emergency Medicine',
  'Day Care & Ambulatory',
  'Obstetrics & Gynecology',
  'Pediatric Surgery',
  'Ophthalmology',
];

export default function OTRoomStatusTab({ onNavigateTab }) {
  // View mode: 'grid' | 'table' | 'timeline'
  const [viewMode, setViewMode] = useState('grid');

  // Summary Metrics State (8 real backend cards)
  const [stats, setStats] = useState({
    totalRooms: 0,
    availableRooms: 0,
    occupiedRooms: 0,
    reservedRooms: 0,
    cleaningInProgress: 0,
    underMaintenance: 0,
    outOfService: 0,
    notReadyPending: 0,
  });

  // Theatres list dataset
  const [theatres, setTheatres] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(new Date().toLocaleTimeString());

  // Search & Filter State
  const [filters, setFilters] = useState({
    search: '',
    status: 'all',
    occupancyStatus: 'all',
    department: 'all',
    cleaningStatus: 'all',
    branch: 'all',
  });

  // Timeline State
  const [timelineData, setTimelineData] = useState({ lanes: [], date: '' });
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Modal State
  const [selectedTheatreForDetails, setSelectedTheatreForDetails] = useState(null);
  const [selectedTheatreForStatus, setSelectedTheatreForStatus] = useState(null);
  const [selectedTheatreForMnt, setSelectedTheatreForMnt] = useState(null);
  const [isAddRoomOpen, setIsAddRoomOpen] = useState(false);

  // Fetch 8 summary stats
  const loadStats = useCallback(() => {
    otService.getRoomStatusStats()
      .then((res) => {
        const data = res?.data?.data || res?.data || res;
        if (data && typeof data === 'object') {
          setStats({
            totalRooms: data.totalRooms || 0,
            availableRooms: data.availableRooms || 0,
            occupiedRooms: data.occupiedRooms || 0,
            reservedRooms: data.reservedRooms || 0,
            cleaningInProgress: data.cleaningInProgress || 0,
            underMaintenance: data.underMaintenance || 0,
            outOfService: data.outOfService || 0,
            notReadyPending: data.notReadyPending || 0,
          });
        }
      })
      .catch(() => {});
  }, []);

  // Fetch Theatres List
  const loadTheatres = useCallback(() => {
    setLoading(true);
    setError(null);

    otService.getTheatresAvailability(filters)
      .then((res) => {
        const payload = res?.data?.data || res?.data || res;
        const list = Array.isArray(payload) ? payload : (payload.theatres || []);
        setTheatres(list);
        setTotalCount(list.length);
        setLastUpdated(new Date().toLocaleTimeString());
      })
      .catch((err) => {
        setError(err?.message || err?.response?.data?.message || 'Failed to load operation theatre rooms.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [filters]);

  // Fetch Timeline Data
  const loadTimeline = useCallback(() => {
    setTimelineLoading(true);
    otService.getRoomStatusTimeline()
      .then((res) => {
        const payload = res?.data?.data || res?.data || res;
        if (payload?.lanes) {
          setTimelineData(payload);
        }
      })
      .catch(() => {})
      .finally(() => setTimelineLoading(false));
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (viewMode === 'timeline') {
      loadTimeline();
    } else {
      loadTheatres();
    }
  }, [loadTheatres, loadTimeline, viewMode]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetFilters = () => {
    setFilters({
      search: '',
      status: 'all',
      occupancyStatus: 'all',
      department: 'all',
      cleaningStatus: 'all',
      branch: 'all',
    });
  };

  // Quick filter by summary card
  const handleCardFilter = (statusVal) => {
    if (statusVal === 'all') {
      handleResetFilters();
    } else if (['vacant', 'occupied', 'reserved'].includes(statusVal)) {
      setFilters((prev) => ({ ...prev, occupancyStatus: statusVal, status: 'all' }));
    } else {
      setFilters((prev) => ({ ...prev, status: statusVal, occupancyStatus: 'all' }));
    }
  };

  return (
    <div className="ot-status-page-wrap">
      {/* 1. Standardized Command Header Bar */}
      <PageHeader
        title="OT Room Status"
        subtitle="Monitor operation theatre availability, occupancy, readiness, cleaning, equipment, and maintenance activities."
        liveBadge="Live System Active"
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '0.25rem' }}>
              Last updated: <strong style={{ color: '#0f172a' }}>{lastUpdated}</strong>
            </div>

            {onNavigateTab && (
              <Button
                variant="secondary"
                icon={Calendar}
                onClick={() => onNavigateTab('surgeries')}
                title="Navigate to Scheduled Surgeries"
              >
                View Schedule
              </Button>
            )}

            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setIsAddRoomOpen(true)}
            >
              Add OT Room
            </Button>

            {/* View Mode Segmented Control */}
            <SegmentedControl
              options={[
                { value: 'grid', label: 'Grid', icon: LayoutGrid },
                { value: 'table', label: 'Table', icon: List },
                { value: 'timeline', label: 'Timeline', icon: Activity },
              ]}
              value={viewMode}
              onChange={setViewMode}
            />
          </div>
        }
      />

      {/* 2. Primary 8 Summary Cards — Responsive Balanced Grid (Zero Horizontal Overflow) */}
      <KpiGrid className="ot-summary-cards-grid">
        <KpiCard
          title="Total OT Rooms"
          value={stats.totalRooms}
          subtitle="All Suites"
          icon={Bed}
          variant="primary"
          active={filters.status === 'all' && filters.occupancyStatus === 'all'}
          onClick={() => handleCardFilter('all')}
        />
        <KpiCard
          title="Available"
          value={stats.availableRooms}
          subtitle="Ready for Case"
          icon={CheckCircle2}
          variant="success"
          active={filters.status === 'available'}
          onClick={() => handleCardFilter('available')}
        />
        <KpiCard
          title="Occupied"
          value={stats.occupiedRooms}
          subtitle="Live In-Progress"
          icon={PlayCircle}
          variant="danger"
          active={filters.status === 'occupied' || filters.occupancyStatus === 'occupied'}
          onClick={() => handleCardFilter('occupied')}
        />
        <KpiCard
          title="Reserved"
          value={stats.reservedRooms}
          subtitle="Upcoming Bookings"
          icon={Clock}
          variant="info"
          active={filters.status === 'reserved' || filters.occupancyStatus === 'reserved'}
          onClick={() => handleCardFilter('reserved')}
        />
        <KpiCard
          title="Cleaning"
          value={stats.cleaningInProgress}
          subtitle="Turnover Clean"
          icon={Sparkles}
          variant="cyan"
          active={filters.status === 'cleaning'}
          onClick={() => handleCardFilter('cleaning')}
        />
        <KpiCard
          title="Maintenance"
          value={stats.underMaintenance}
          subtitle="Defect / Service"
          icon={Wrench}
          variant="warning"
          active={filters.status === 'maintenance'}
          onClick={() => handleCardFilter('maintenance')}
        />
        <KpiCard
          title="Out of Service"
          value={stats.outOfService}
          subtitle="Decommissioned"
          icon={AlertTriangle}
          variant="neutral"
          active={filters.status === 'out_of_service'}
          onClick={() => handleCardFilter('out_of_service')}
        />
        <KpiCard
          title="Not Ready"
          value={stats.notReadyPending}
          subtitle="Pending Checks"
          icon={ShieldAlert}
          variant="purple"
          active={filters.status === 'pending_inspection'}
          onClick={() => handleCardFilter('pending_inspection')}
        />
      </KpiGrid>

      {/* 3. Redesigned Filter Section: Row 1 = Full-Width Search, Row 2 = 4 Dropdowns + Reset Button */}
      <div className="ot-filter-section">
        {/* Row 1: Search OT Room (Full Width) */}
        <div className="ot-filter-row-search">
          <SearchInput
            placeholder="Search room name, code (OT-01), floor, or department..."
            value={filters.search}
            onChange={(val) => handleFilterChange('search', val)}
          />
        </div>

        {/* Row 2: Operational Status, Occupancy State, Department, Cleaning Status, Reset */}
        <div className="ot-filter-row-controls">
          <div className="ot-filter-control-item">
            <Select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              options={[
                { value: 'all', label: 'All Operational Statuses' },
                { value: 'available', label: 'Available' },
                { value: 'occupied', label: 'Occupied' },
                { value: 'reserved', label: 'Reserved' },
                { value: 'cleaning', label: 'Cleaning' },
                { value: 'maintenance', label: 'Maintenance' },
                { value: 'pending_inspection', label: 'Pending Inspection' },
                { value: 'out_of_service', label: 'Out of Service' },
              ]}
            />
          </div>

          <div className="ot-filter-control-item">
            <Select
              value={filters.occupancyStatus}
              onChange={(e) => handleFilterChange('occupancyStatus', e.target.value)}
              options={[
                { value: 'all', label: 'All Occupancy States' },
                { value: 'vacant', label: 'Vacant' },
                { value: 'occupied', label: 'Occupied (In Session)' },
                { value: 'reserved', label: 'Reserved' },
              ]}
            />
          </div>

          <div className="ot-filter-control-item">
            <Select
              value={filters.department}
              onChange={(e) => handleFilterChange('department', e.target.value)}
              options={[
                { value: 'all', label: 'All Departments' },
                ...DEPARTMENTS.map((d) => ({ value: d, label: d })),
              ]}
            />
          </div>

          <div className="ot-filter-control-item">
            <Select
              value={filters.cleaningStatus}
              onChange={(e) => handleFilterChange('cleaningStatus', e.target.value)}
              options={[
                { value: 'all', label: 'All Cleaning States' },
                { value: 'completed', label: 'Completed' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'pending', label: 'Pending' },
                { value: 'verification_pending', label: 'Verification Pending' },
                { value: 'failed', label: 'Failed Inspection' },
              ]}
            />
          </div>

          <div className="ot-filter-control-action">
            <Button
              variant="secondary"
              size="md"
              onClick={handleResetFilters}
            >
              Reset Filters
            </Button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="ot-error-card">
          <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* 4. Content Views */}

      {/* VIEW A: CARD GRID */}
      {viewMode === 'grid' && (
        <>
          {loading ? (
            <LoadingState text="Loading operation theatre room statuses..." />
          ) : theatres.length === 0 ? (
            <EmptyState
              title="No matching operating suites"
              description="No operation theatre suites found matching the selected filter criteria."
              onAction={handleResetFilters}
              actionText="Reset Filters"
            />
          ) : (
            <div className="ot-rooms-grid">
              {theatres.map((th) => {
                const isOccupied = th.status === 'occupied' || th.occupancyStatus === 'occupied' || !!th.currentOccupancy?.surgeryBookingId;
                const isCleaning = th.status === 'cleaning' || th.cleaningDetails?.status === 'in_progress';
                const isMaintenance = th.status === 'maintenance';
                const curOcc = th.currentOccupancy || {};

                return (
                  <div
                    key={th._id}
                    className={`ot-room-card ot-room-card--${th.status}`}
                  >
                    {/* Card Header */}
                    <div className="ot-room-header">
                      <div className="ot-room-title-wrap">
                        <div className="ot-room-name-row">
                          <span className="ot-room-code-tag">
                            {th.theatreId}
                          </span>
                          <h3 className="ot-room-name" title={th.name}>{th.name}</h3>
                        </div>
                        <div className="ot-room-sub" title={`${th.theatreType} • ${th.department} • ${th.floor}`}>
                          <span>{th.theatreType}</span>
                          <span>•</span>
                          <span>{th.department}</span>
                          <span>•</span>
                          <span>{th.floor}</span>
                        </div>
                      </div>

                      <div className="ot-room-badges">
                        <Badge status={th.status}>
                          {th.status?.replace('_', ' ')}
                        </Badge>
                        <Badge
                          status={th.occupancyStatus === 'occupied' ? 'danger' : th.occupancyStatus === 'reserved' ? 'info' : 'success'}
                          dot
                        >
                          {th.occupancyStatus === 'occupied' ? 'Occupied' : th.occupancyStatus === 'reserved' ? 'Reserved' : 'Vacant'}
                        </Badge>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="ot-room-body">
                      {/* Active Surgery in progress */}
                      {isOccupied && curOcc.procedureName ? (
                        <div className="ot-room-live-case">
                          <div className="ot-room-live-case--header">
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <span className="ot-pulse-dot" /> Live Surgery In Progress
                            </span>
                            <span>{curOcc.surgeryBookingId}</span>
                          </div>
                          <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.85rem' }}>
                            {curOcc.procedureName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '0.2rem' }}>
                            Patient: <strong>{curOcc.patientName}</strong> • Surgeon: <strong>Dr. {curOcc.surgeonName}</strong>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#b91c1c', marginTop: '0.25rem', fontWeight: 600 }}>
                            Started at: {curOcc.startTime ? new Date(curOcc.startTime).toLocaleTimeString() : 'In Session'}
                          </div>
                        </div>
                      ) : null}

                      {/* Turnover Cleaning block */}
                      {isCleaning ? (
                        <div className="ot-room-cleaning-box">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#0e7490', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Sparkles style={{ width: 14, height: 14 }} /> Turnover Cleaning
                            </span>
                            <span>{th.cleaningDetails?.status?.replace('_', ' ')}</span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#155e75', marginTop: '0.25rem' }}>
                            Cleaner: <strong>{th.cleaningDetails?.assignedStaff || 'Housekeeping Crew'}</strong>
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#0891b2', marginTop: '0.2rem' }}>
                            Buffer: {th.turnaroundTimeMinutes} mins • Last Cleaned: {th.lastCleanedAt ? new Date(th.lastCleanedAt).toLocaleTimeString() : 'Just now'}
                          </div>
                        </div>
                      ) : null}

                      {/* Maintenance block */}
                      {isMaintenance ? (
                        <div className="ot-room-maintenance-box">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#b45309', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Wrench style={{ width: 14, height: 14 }} /> Under Maintenance
                            </span>
                            <span>Service In-Progress</span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#92400e', marginTop: '0.25rem' }}>
                            {th.maintenanceNotes || 'Biomedical defect reported. Calibration in progress.'}
                          </div>
                        </div>
                      ) : null}

                      {/* Next Scheduled Surgery */}
                      {th.nextScheduledSurgery ? (
                        <div className="ot-room-next-case">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#1e40af', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase' }}>
                            <span>Next Case: {th.nextScheduledSurgery.scheduledTime}</span>
                            <span>{th.nextScheduledSurgery.surgeryBookingId}</span>
                          </div>
                          <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.8rem', marginTop: '0.15rem' }}>
                            {th.nextScheduledSurgery.procedureName}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                            Patient: {th.nextScheduledSurgery.patientName}
                          </div>
                        </div>
                      ) : !isOccupied && !isCleaning && !isMaintenance ? (
                        <div style={{ padding: '0.65rem 0.85rem', background: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '0.75rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <CheckCircle2 style={{ width: 16, height: 16, color: '#10b981', flexShrink: 0 }} />
                          <span>Suite is sterilized, equipment ready, and available for immediate booking.</span>
                        </div>
                      ) : null}

                      {/* Metrics Footer Grid */}
                      <div className="ot-room-metrics-grid">
                        <div className="ot-room-metric-item">
                          <span>Today's Total Cases</span>
                          <strong>{th.todayTotalBookings || 0} surgeries</strong>
                        </div>
                        <div className="ot-room-metric-item">
                          <span>Equipment Readiness</span>
                          <strong style={{ color: th.equipmentReadiness === 'issues_flagged' ? '#dc2626' : '#059669' }}>
                            {th.equipmentReadiness === 'issues_flagged' ? '⚠ Issues Reported' : '✓ 100% Operational'}
                          </strong>
                        </div>
                        <div className="ot-room-metric-item">
                          <span>Safety Certification</span>
                          <strong style={{ color: th.safetyInspection?.status === 'passed' ? '#059669' : '#dc2626' }}>
                            {th.safetyInspection?.status === 'passed' ? '✓ Certified' : 'Pending Inspection'}
                          </strong>
                        </div>
                        <div className="ot-room-metric-item">
                          <span>Capabilities</span>
                          <strong title={(th.capabilities || []).join(', ')}>
                            {(th.capabilities || []).slice(0, 2).join(', ') || 'General Surgery'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Card Action Buttons */}
                    <div className="ot-room-card-footer">
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Eye}
                        onClick={() => setSelectedTheatreForDetails(th._id)}
                      >
                        Details
                      </Button>

                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Wrench}
                          style={{ color: '#d97706' }}
                          title="Report Maintenance Issue"
                          onClick={() => setSelectedTheatreForMnt(th)}
                        >
                          Defect
                        </Button>

                        <Button
                          variant="primary"
                          size="sm"
                          iconRight={ChevronRight}
                          onClick={() => setSelectedTheatreForStatus(th)}
                        >
                          Status
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW B: TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="hms-table-wrap">
          <table className="hms-table">
            <thead>
              <tr>
                <th>Suite Code & Name</th>
                <th>Type & Floor</th>
                <th>Department</th>
                <th>Operational Status</th>
                <th>Occupancy</th>
                <th>Current / Next Surgery</th>
                <th>Turnover Cleaning</th>
                <th>Equipment</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {theatres.map((th) => {
                const curOcc = th.currentOccupancy || {};
                return (
                  <tr key={th._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span className="ot-table-code">{th.theatreId}</span>
                        <strong style={{ color: '#0f172a' }}>{th.name}</strong>
                      </div>
                    </td>
                    <td>
                      <div>{th.theatreType}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{th.floor}</div>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.75rem', color: '#334155' }}>{th.department}</span>
                    </td>
                    <td>
                      <Badge status={th.status}>
                        {th.status?.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td>
                      <Badge
                        status={th.occupancyStatus === 'occupied' ? 'danger' : th.occupancyStatus === 'reserved' ? 'info' : 'success'}
                        dot
                      >
                        {th.occupancyStatus}
                      </Badge>
                    </td>
                    <td>
                      {curOcc.procedureName ? (
                        <div>
                          <strong style={{ color: '#b91c1c', fontSize: '0.75rem' }}>● {curOcc.procedureName}</strong>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Dr. {curOcc.surgeonName}</div>
                        </div>
                      ) : th.nextScheduledSurgery ? (
                        <div>
                          <div style={{ color: '#1e40af', fontSize: '0.75rem' }}>◔ Next: {th.nextScheduledSurgery.scheduledTime}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{th.nextScheduledSurgery.procedureName}</div>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.72rem' }}>No active case</span>
                      )}
                    </td>
                    <td>
                      <div style={{ textTransform: 'capitalize', fontSize: '0.75rem', fontWeight: 600 }}>
                        {th.cleaningDetails?.status?.replace('_', ' ') || 'Completed'}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Buffer: {th.turnaroundTimeMinutes}m</div>
                    </td>
                    <td>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: th.equipmentReadiness === 'issues_flagged' ? '#dc2626' : '#059669',
                        }}
                      >
                        {th.equipmentReadiness === 'issues_flagged' ? 'Issues' : 'Ready'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon={Eye}
                          onClick={() => setSelectedTheatreForDetails(th._id)}
                          title="View Details"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon={SlidersHorizontal}
                          onClick={() => setSelectedTheatreForStatus(th)}
                          title="Change Status"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW C: TIMELINE VIEW */}
      {viewMode === 'timeline' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
          {timelineLoading ? (
            <LoadingState text="Loading operational timeline lanes..." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                  Operational Day Timeline ({timelineData.date || new Date().toISOString().split('T')[0]})
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Lanes grouped by Surgical Suite • 08:00 AM - 08:00 PM
                </span>
              </div>

              {(timelineData.lanes || []).map((lane) => (
                <div
                  key={lane.theatreId}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '1rem 1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="ot-table-code">{lane.theatreId}</span>
                      <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{lane.theatreName}</strong>
                      <Badge status={lane.status}>
                        {lane.status}
                      </Badge>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      {lane.events?.length || 0} scheduled block(s)
                    </span>
                  </div>

                  {/* Event Blocks */}
                  {lane.events?.length === 0 ? (
                    <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '8px', textAlign: 'center', fontSize: '0.75rem', color: '#94a3b8' }}>
                      No procedures, cleaning, or maintenance blocks scheduled for this suite today.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                      {lane.events.map((evt, idx) => {
                        const isSurg = evt.type === 'surgery';
                        const isClean = evt.type === 'cleaning';
                        return (
                          <div
                            key={idx}
                            style={{
                              padding: '0.6rem 0.85rem',
                              borderRadius: '8px',
                              background: isSurg ? '#fef2f2' : isClean ? '#ecfeff' : '#fffbeb',
                              border: isSurg ? '1px solid #fecaca' : isClean ? '1px solid #cffafe' : '1px solid #fef3c7',
                              fontSize: '0.75rem',
                            }}
                          >
                            <div style={{ fontWeight: 700, color: isSurg ? '#991b1b' : isClean ? '#0891b2' : '#d97706' }}>
                              {evt.id} • {evt.title}
                            </div>
                            <div style={{ color: '#64748b', fontSize: '0.7rem', marginTop: '0.15rem' }}>
                              {evt.startTime} - {evt.endTime} ({evt.status})
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Modals */}
      {selectedTheatreForDetails && (
        <OTRoomDetailsModal
          isOpen={!!selectedTheatreForDetails}
          theatreId={selectedTheatreForDetails}
          onClose={() => setSelectedTheatreForDetails(null)}
          onChangeStatus={(th) => {
            setSelectedTheatreForDetails(null);
            setSelectedTheatreForStatus(th);
          }}
          onLogMaintenance={(th) => {
            setSelectedTheatreForMnt(th);
          }}
          onRefresh={() => {
            loadStats();
            loadTheatres();
          }}
        />
      )}

      {selectedTheatreForStatus && (
        <RoomStatusChangeModal
          isOpen={!!selectedTheatreForStatus}
          theatre={selectedTheatreForStatus}
          onClose={() => setSelectedTheatreForStatus(null)}
          onSuccess={() => {
            loadStats();
            loadTheatres();
          }}
        />
      )}

      {selectedTheatreForMnt && (
        <CreateMaintenanceModal
          isOpen={!!selectedTheatreForMnt}
          theatre={selectedTheatreForMnt}
          onClose={() => setSelectedTheatreForMnt(null)}
          onSuccess={() => {
            loadStats();
            loadTheatres();
          }}
        />
      )}

      {isAddRoomOpen && (
        <AddOTRoomModal
          isOpen={isAddRoomOpen}
          onClose={() => setIsAddRoomOpen(false)}
          onSuccess={() => {
            loadStats();
            loadTheatres();
          }}
        />
      )}
    </div>
  );
}
