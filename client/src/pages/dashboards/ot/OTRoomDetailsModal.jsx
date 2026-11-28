/**
 * OT Room Detailed View Modal
 * 
 * Comprehensive 8-tab operational view for an Operation Theatre Suite:
 * 1. Overview & Capabilities
 * 2. Current Surgery & Team
 * 3. Upcoming Schedule (7 days)
 * 4. Equipment Readiness & Assigned Assets
 * 5. Cleaning & Turnover Workflow (with interactive checklist & verification)
 * 6. Safety & Readiness Inspection
 * 7. Maintenance Management & History
 * 8. Status History & Audit Trail
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Bed,
  CheckCircle2,
  Clock,
  Sparkles,
  Wrench,
  ShieldAlert,
  AlertTriangle,
  PlayCircle,
  Scissors,
  Users,
  Activity,
  Calendar,
  Layers,
  History,
  Check,
  Send,
  Plus
} from 'lucide-react';
import otService from '../../../services/ot.service';

export default function OTRoomDetailsModal({
  isOpen,
  theatreId,
  onClose,
  onChangeStatus,
  onLogMaintenance,
  onRefresh,
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [theatreData, setTheatreData] = useState(null);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Load Full Details
  const loadDetails = () => {
    if (!theatreId) return;
    setLoading(true);
    otService.getTheatreDetails(theatreId)
      .then((res) => {
        const payload = res?.data?.data || res?.data || res;
        setTheatreData(payload);
      })
      .catch((err) => {
        setError(err?.message || 'Failed to load theatre details.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isOpen && theatreId) {
      loadDetails();
    }
  }, [isOpen, theatreId]);

  if (!isOpen) return null;

  const th = theatreData?.theatre || {};
  const currentOcc = th.currentOccupancy || {};
  const upcoming = theatreData?.upcomingSurgeries || [];
  const equipment = theatreData?.equipment || [];
  const auditLogs = theatreData?.auditLogs || [];
  const cleaning = th.cleaningDetails || {};
  const safety = th.safetyInspection || {};
  const mntHistory = th.maintenanceHistory || [];
  const statusHistory = th.statusHistory || [];

  // Turnover Cleaning actions
  const handleStartCleaning = async () => {
    setActionLoading(true);
    try {
      await otService.startCleaning(th._id);
      loadDetails();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err?.message || 'Failed to start cleaning.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleCleaningChecklist = async (idx) => {
    const list = [...(cleaning.checklist || [])];
    if (list[idx]) {
      list[idx].isCompleted = !list[idx].isCompleted;
      try {
        await otService.updateCleaning(th._id, { checklist: list });
        loadDetails();
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleCompleteCleaning = async () => {
    setActionLoading(true);
    try {
      await otService.completeCleaning(th._id);
      loadDetails();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err?.message || 'Failed to complete cleaning.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyCleaning = async () => {
    setActionLoading(true);
    try {
      await otService.verifyCleaning(th._id);
      loadDetails();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err?.message || 'Failed to verify cleaning.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleFailCleaning = async () => {
    const reason = prompt('Please specify why the cleaning failed inspection:');
    if (!reason) return;
    setActionLoading(true);
    try {
      await otService.failCleaning(th._id, { reason });
      loadDetails();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err?.message || 'Failed to record failed cleaning.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResolveMaintenance = async (reqId) => {
    const notes = prompt('Enter maintenance resolution notes:');
    if (notes === null) return;
    setActionLoading(true);
    try {
      await otService.updateMaintenanceStatus(th._id, reqId, {
        status: 'resolved',
        resolutionNotes: notes || 'Repairs verified and calibrated.',
      });
      loadDetails();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err?.message || 'Failed to resolve maintenance request.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordSafetyInspection = async (passed) => {
    const notes = prompt(`Enter inspection remarks (${passed ? 'PASSED' : 'FAILED'}):`);
    if (notes === null) return;
    setActionLoading(true);
    try {
      await otService.recordSafetyInspection(th._id, {
        status: passed ? 'passed' : 'failed',
        notes: notes || (passed ? 'All parameters within safety thresholds.' : 'Safety defect identified.'),
      });
      loadDetails();
      if (onRefresh) onRefresh();
    } catch (err) {
      alert(err?.message || 'Failed to record inspection.');
    } finally {
      setActionLoading(false);
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'surgery', label: 'Current Surgery' },
    { id: 'schedule', label: `Schedule (${upcoming.length})` },
    { id: 'equipment', label: `Equipment (${equipment.length})` },
    { id: 'cleaning', label: 'Cleaning & Turnover' },
    { id: 'safety', label: 'Safety & Readiness' },
    { id: 'maintenance', label: `Maintenance (${mntHistory.length})` },
    { id: 'history', label: 'Activity & Audit' },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '920px',
          maxHeight: '92vh',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1.25rem 1.75rem',
            borderBottom: '1px solid #f1f5f9',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: '10px',
                background: '#ecfeff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0891b2',
              }}
            >
              <Bed style={{ width: 22, height: 22 }} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  {th.name || 'Operating Theatre'}
                </h2>
                <span
                  style={{
                    background: '#0891b2',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '4px',
                  }}
                >
                  {th.theatreId}
                </span>
              </div>
              <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.15rem 0 0' }}>
                {th.theatreType} Suite • Floor: {th.floor || '2nd Floor'} • {th.department || 'General Surgery'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {onChangeStatus && (
              <button
                onClick={() => onChangeStatus(th)}
                style={{
                  padding: '0.45rem 0.85rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: '#0891b2',
                  background: '#ecfeff',
                  border: '1px solid #cffafe',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Change Status
              </button>
            )}
            <button
              onClick={onClose}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '0.25rem',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <X style={{ width: 20, height: 20 }} />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.5rem 1.75rem',
            borderBottom: '1px solid #f1f5f9',
            background: '#ffffff',
            overflowX: 'auto',
          }}
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '0.45rem 0.85rem',
                fontSize: '0.75rem',
                fontWeight: activeTab === tab.id ? 700 : 500,
                color: activeTab === tab.id ? '#0891b2' : '#64748b',
                background: activeTab === tab.id ? '#ecfeff' : 'transparent',
                border: activeTab === tab.id ? '1px solid #a5f3fc' : '1px solid transparent',
                borderRadius: '8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div style={{ padding: '1.5rem 1.75rem', overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', fontSize: '0.85rem' }}>
              Loading theatre suite information...
            </div>
          ) : error ? (
            <div style={{ background: '#fef2f2', color: '#991b1b', padding: '1rem', borderRadius: '8px', fontSize: '0.8rem' }}>
              {error}
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Status Banner */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>OPERATIONAL STATUS</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', textTransform: 'capitalize', marginTop: '0.2rem' }}>
                        {th.status?.replace('_', ' ')}
                      </div>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>OCCUPANCY STATE</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: th.occupancyStatus === 'occupied' ? '#b91c1c' : '#059669', textTransform: 'capitalize', marginTop: '0.2rem' }}>
                        {th.occupancyStatus || 'Vacant'}
                      </div>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>CLEANING READINESS</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0891b2', textTransform: 'capitalize', marginTop: '0.2rem' }}>
                        {cleaning.status?.replace('_', ' ') || 'Completed'}
                      </div>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>TURNAROUND BUFFER</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, color: '#475569', marginTop: '0.2rem' }}>
                        {th.turnaroundTimeMinutes || 30} mins
                      </div>
                    </div>
                  </div>

                  {/* Capabilities List */}
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.25rem' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.75rem' }}>
                      Configured Clinical Capabilities
                    </h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                      {(th.capabilities || []).map((c, i) => (
                        <span
                          key={i}
                          style={{
                            background: '#f1f5f9',
                            color: '#334155',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            padding: '0.35rem 0.75rem',
                            borderRadius: '20px',
                            border: '1px solid #e2e8f0',
                          }}
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Room Facilities */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem' }}>
                      <h4 style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem' }}>
                        Turnover & Sanitization Details
                      </h4>
                      <p style={{ fontSize: '0.75rem', color: '#475569', margin: '0 0 0.35rem' }}>
                        Last Cleaned: <strong>{th.lastCleanedAt ? new Date(th.lastCleanedAt).toLocaleString() : 'N/A'}</strong>
                      </p>
                      <p style={{ fontSize: '0.75rem', color: '#475569', margin: '0 0 0.35rem' }}>
                        Assigned Cleaner: <strong>{cleaning.assignedStaff || 'Unassigned'}</strong>
                      </p>
                      <p style={{ fontSize: '0.75rem', color: '#475569', margin: 0 }}>
                        Turnover Remarks: <strong>{cleaning.notes || 'Routine terminal cleaning complete'}</strong>
                      </p>
                    </div>

                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem' }}>
                      <h4 style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem' }}>
                        Maintenance & Engineering Status
                      </h4>
                      <p style={{ fontSize: '0.75rem', color: '#475569', margin: '0 0 0.35rem' }}>
                        Next Scheduled Service: <strong>{th.nextScheduledMaintenance ? new Date(th.nextScheduledMaintenance).toLocaleDateString() : 'N/A'}</strong>
                      </p>
                      <p style={{ fontSize: '0.75rem', color: '#475569', margin: '0 0 0.35rem' }}>
                        Open Defect Logs: <strong>{mntHistory.filter(m => m.status === 'open').length} open requests</strong>
                      </p>
                      <p style={{ fontSize: '0.75rem', color: '#475569', margin: 0 }}>
                        Active Notes: <strong>{th.maintenanceNotes || 'No issues reported'}</strong>
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CURRENT SURGERY */}
              {activeTab === 'surgery' && (
                <div>
                  {currentOcc.surgery || th.status === 'occupied' ? (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '1.25rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="ot-pulse-dot" />
                          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#991b1b', margin: 0 }}>
                            Procedure Currently In Progress
                          </h3>
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#991b1b', background: '#fee2e2', padding: '0.2rem 0.6rem', borderRadius: '4px' }}>
                          {currentOcc.surgeryBookingId || 'SURG-ACTIVE'}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', fontSize: '0.8rem' }}>
                        <div>
                          <div style={{ color: '#64748b' }}>Procedure:</div>
                          <strong style={{ color: '#0f172a', fontSize: '0.9rem' }}>{currentOcc.procedureName || 'General Surgery'}</strong>
                        </div>
                        <div>
                          <div style={{ color: '#64748b' }}>Patient:</div>
                          <strong style={{ color: '#0f172a' }}>{currentOcc.patientName || 'Confidential'}</strong> (MRN: {currentOcc.patientMrn || currentOcc.patientId || 'N/A'})
                        </div>
                        <div>
                          <div style={{ color: '#64748b' }}>Lead Surgeon:</div>
                          <strong style={{ color: '#0f172a' }}>{currentOcc.surgeonName || 'Assigned'}</strong>
                        </div>
                        <div>
                          <div style={{ color: '#64748b' }}>Occupancy Start Time:</div>
                          <strong style={{ color: '#0f172a' }}>{currentOcc.startTime ? new Date(currentOcc.startTime).toLocaleTimeString() : 'N/A'}</strong>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b', fontSize: '0.85rem' }}>
                      No surgery is currently occupying this operating theatre.
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: UPCOMING SCHEDULE */}
              {activeTab === 'schedule' && (
                <div>
                  {upcoming.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                      No upcoming surgeries booked in this suite for the next 7 days.
                    </div>
                  ) : (
                    <table className="ot-table" style={{ width: '100%', fontSize: '0.78rem' }}>
                      <thead>
                        <tr>
                          <th>Date & Time</th>
                          <th>Booking ID</th>
                          <th>Procedure</th>
                          <th>Patient</th>
                          <th>Lead Surgeon</th>
                          <th>Priority</th>
                        </tr>
                      </thead>
                      <tbody>
                        {upcoming.map((s) => (
                          <tr key={s._id}>
                            <td>
                              <strong>{new Date(s.scheduledDate).toLocaleDateString()}</strong>
                              <div style={{ color: '#64748b', fontSize: '0.72rem' }}>{s.scheduledStartTime} - {s.scheduledEndTime}</div>
                            </td>
                            <td><span className="ot-table-code">{s.bookingId}</span></td>
                            <td><strong>{s.procedureName}</strong></td>
                            <td>{s.patientName || `${s.patient?.firstName} ${s.patient?.lastName}`}</td>
                            <td>Dr. {s.leadSurgeon?.lastName || s.leadSurgeonName}</td>
                            <td>
                              <span className={`ot-badge-priority ot-priority--${s.priority}`}>
                                {s.priority}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* TAB 4: EQUIPMENT READINESS */}
              {activeTab === 'equipment' && (
                <div>
                  {equipment.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                      No physical equipment units mapped directly to this operating suite.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.85rem' }}>
                      {equipment.map((eq) => {
                        const isOk = eq.status === 'available' || eq.status === 'in_use';
                        return (
                          <div
                            key={eq._id}
                            style={{
                              padding: '0.85rem',
                              borderRadius: '10px',
                              border: isOk ? '1px solid #e2e8f0' : '1px solid #fecaca',
                              background: isOk ? '#ffffff' : '#fef2f2',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>{eq.equipmentId}</span>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  background: isOk ? '#dcfce7' : '#fee2e2',
                                  color: isOk ? '#15803d' : '#b91c1c',
                                }}
                              >
                                {eq.status?.replace('_', ' ')}
                              </span>
                            </div>
                            <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', margin: '0.35rem 0 0.2rem' }}>
                              {eq.name}
                            </h4>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Category: {eq.category}</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.35rem', borderTop: '1px solid #f1f5f9', paddingTop: '0.35rem' }}>
                              Next Maintenance: {eq.nextMaintenanceDate ? new Date(eq.nextMaintenanceDate).toLocaleDateString() : 'N/A'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: CLEANING & TURNOVER WORKFLOW */}
              {activeTab === 'cleaning' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Status & Actions Header */}
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '1rem 1.25rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>CURRENT CLEANING STATUS</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0891b2', textTransform: 'capitalize' }}>
                        {cleaning.status?.replace('_', ' ') || 'Completed'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {cleaning.status !== 'in_progress' && (
                        <button
                          onClick={handleStartCleaning}
                          disabled={actionLoading}
                          style={{
                            padding: '0.45rem 0.85rem',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#ffffff',
                            background: '#0891b2',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                          }}
                        >
                          Start Turnover Cleaning
                        </button>
                      )}
                      {cleaning.status === 'in_progress' && (
                        <button
                          onClick={handleCompleteCleaning}
                          disabled={actionLoading}
                          style={{
                            padding: '0.45rem 0.85rem',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#ffffff',
                            background: '#2563eb',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                          }}
                        >
                          Mark Complete & Request Verification
                        </button>
                      )}
                      {cleaning.status === 'verification_pending' && (
                        <>
                          <button
                            onClick={handleVerifyCleaning}
                            disabled={actionLoading}
                            style={{
                              padding: '0.45rem 0.85rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#ffffff',
                              background: '#059669',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                            }}
                          >
                            Verify & Clear Room
                          </button>
                          <button
                            onClick={handleFailCleaning}
                            disabled={actionLoading}
                            style={{
                              padding: '0.45rem 0.85rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#ffffff',
                              background: '#dc2626',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                            }}
                          >
                            Fail Inspection
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Interactive Checklist */}
                  <div>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.75rem' }}>
                      Terminal Turnover Sanitization Checklist
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      {(cleaning.checklist || []).map((task, idx) => (
                        <div
                          key={idx}
                          onClick={() => handleToggleCleaningChecklist(idx)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            padding: '0.65rem 0.85rem',
                            borderRadius: '8px',
                            border: task.isCompleted ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
                            background: task.isCompleted ? '#f0fdf4' : '#ffffff',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <div
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: '4px',
                              border: task.isCompleted ? 'none' : '1px solid #cbd5e1',
                              background: task.isCompleted ? '#10b981' : '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#ffffff',
                            }}
                          >
                            {task.isCompleted && <Check style={{ width: 14, height: 14 }} />}
                          </div>
                          <span style={{ fontSize: '0.78rem', color: task.isCompleted ? '#166534' : '#334155', fontWeight: task.isCompleted ? 600 : 400 }}>
                            {task.task}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: SAFETY & READINESS */}
              {activeTab === 'safety' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '1rem 1.25rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>SAFETY CERTIFICATION STATUS</div>
                      <div
                        style={{
                          fontSize: '1.05rem',
                          fontWeight: 800,
                          color: safety.status === 'passed' ? '#059669' : '#dc2626',
                          textTransform: 'capitalize',
                        }}
                      >
                        {safety.status || 'Passed'}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
                        Last inspected by {safety.inspectedBy || 'Clinical Engineering'} on {safety.lastInspectedAt ? new Date(safety.lastInspectedAt).toLocaleString() : 'N/A'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => handleRecordSafetyInspection(true)}
                        disabled={actionLoading}
                        style={{
                          padding: '0.45rem 0.85rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: '#ffffff',
                          background: '#059669',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        Pass Inspection
                      </button>
                      <button
                        onClick={() => handleRecordSafetyInspection(false)}
                        disabled={actionLoading}
                        style={{
                          padding: '0.45rem 0.85rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: '#ffffff',
                          background: '#dc2626',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        Fail Inspection
                      </button>
                    </div>
                  </div>

                  <div>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.75rem' }}>
                      Standard Readiness & Safety Checklist
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      {(safety.checklist || []).map((c, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.65rem 0.85rem',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            background: '#ffffff',
                          }}
                        >
                          <span style={{ fontSize: '0.78rem', color: '#334155' }}>{c.item}</span>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              color: c.passed ? '#059669' : '#dc2626',
                              background: c.passed ? '#dcfce7' : '#fee2e2',
                              padding: '0.15rem 0.5rem',
                              borderRadius: '4px',
                            }}
                          >
                            {c.passed ? 'PASSED' : 'DEFECT'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: MAINTENANCE HISTORY */}
              {activeTab === 'maintenance' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                      Engineering & Defect History
                    </h4>
                    {onLogMaintenance && (
                      <button
                        onClick={() => onLogMaintenance(th)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.45rem 0.85rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: '#ffffff',
                          background: '#d97706',
                          border: 'none',
                          borderRadius: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        <Plus style={{ width: 14, height: 14 }} />
                        Log Defect Request
                      </button>
                    )}
                  </div>

                  {mntHistory.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                      No maintenance records reported for this suite.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {mntHistory.map((m, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '0.85rem 1rem',
                            borderRadius: '10px',
                            border: '1px solid #e2e8f0',
                            background: m.status === 'open' ? '#fffbeb' : '#ffffff',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a' }}>{m.requestId}</span>
                              <span style={{ fontSize: '0.7rem', color: '#64748b' }}>({m.issueCategory})</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  background: m.priority === 'critical' ? '#fee2e2' : '#fef3c7',
                                  color: m.priority === 'critical' ? '#b91c1c' : '#b45309',
                                }}
                              >
                                {m.priority}
                              </span>
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  background: m.status === 'resolved' ? '#dcfce7' : '#f1f5f9',
                                  color: m.status === 'resolved' ? '#15803d' : '#475569',
                                }}
                              >
                                {m.status}
                              </span>
                            </div>
                          </div>

                          <p style={{ fontSize: '0.78rem', color: '#334155', margin: '0 0 0.5rem' }}>
                            {m.description}
                          </p>

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748b' }}>
                            <span>Reported by {m.reportedBy} on {new Date(m.reportedAt).toLocaleDateString()}</span>
                            {m.status !== 'resolved' && (
                              <button
                                onClick={() => handleResolveMaintenance(m.requestId)}
                                style={{
                                  padding: '0.25rem 0.55rem',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  color: '#059669',
                                  background: '#dcfce7',
                                  border: 'none',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                }}
                              >
                                Resolve Request
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 8: ACTIVITY & AUDIT HISTORY */}
              {activeTab === 'history' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                    Operational Lifecycle & State Transitions
                  </h4>
                  {statusHistory.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8', fontSize: '0.8rem' }}>
                      No lifecycle transitions recorded yet.
                    </div>
                  ) : (
                    <div className="ot-timeline">
                      {statusHistory.map((h, i) => (
                        <div key={i} className="ot-timeline-item">
                          <div className="ot-timeline-title">
                            Changed to <strong style={{ textTransform: 'capitalize' }}>{h.toStatus?.replace('_', ' ')}</strong>
                            {h.fromStatus && ` (from ${h.fromStatus})`}
                          </div>
                          <div className="ot-timeline-content" style={{ marginTop: '0.2rem' }}>
                            {h.reason || 'Operational transition'}
                          </div>
                          <div className="ot-timeline-meta">
                            By {h.changerName || 'Staff'} • {new Date(h.changedAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

