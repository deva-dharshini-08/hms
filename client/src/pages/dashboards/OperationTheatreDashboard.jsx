/**
 * Operation Theatre (OT) Workspace Master Coordinator
 * 
 * Master workspace for:
 * - ot_staff
 * - doctor (Surgeons / Anesthetists)
 * - nurse (OT Scrub / Circulating)
 * - hospital_admin
 * - super_admin
 * 
 * Deep navigation tabs:
 * - ?tab=dashboard    (Default: Full OT Command Center & Analytics)
 * - ?tab=surgeries    (Scheduled Surgeries & Master Booking List)
 * - ?tab=theatres     (OT Suites & Operational Room Status)
 * - ?tab=teams        (Surgical Teams & Duty Availability)
 * - ?tab=recovery     (Post-Op Recovery & PACU Tracking)
 * - ?tab=settings     (OT Configuration & Safety Policies)
 */

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import OTDashboardTab from './ot/OTDashboardTab';
import ScheduledSurgeriesTab from './ot/ScheduledSurgeriesTab';
import OTRoomStatusTab from './ot/OTRoomStatusTab';
import SurgicalTeamsTab from './ot/SurgicalTeamsTab';
import PostOpRecoveryTab from './ot/PostOpRecoveryTab';
import StaffSelfAttendanceTab from './hr/components/StaffSelfAttendanceTab';
import MyPayslipsTab from './hr/components/MyPayslipsTab';
import otService from '../../services/ot.service';
import './ot/OperationTheatreDashboard.css';
import {
  LayoutDashboard,
  Calendar,
  Bed,
  Users,
  Activity,
  Settings,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Sparkles,
  Wrench,
  FileText,
  AlertTriangle,
  PlayCircle
} from 'lucide-react';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'surgeries', label: 'Scheduled Surgeries', icon: Calendar },
  { id: 'theatres', label: 'OT Room Status', icon: Bed },
  { id: 'teams', label: 'Surgical Teams', icon: Users },
  { id: 'recovery', label: 'Post-Op Recovery', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function OperationTheatreDashboard({ defaultTab = 'dashboard' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || defaultTab;

  const handleNavigateTab = (tabId, extraParams = {}) => {
    setSearchParams({ tab: tabId, ...extraParams });
  };

  return (
    <div className="ot-portal-workspace">
      {/* Active Page Content Only — Navigation is exclusively unified in the Sidebar */}
      {activeTab === 'dashboard' && <OTDashboardTab onNavigateTab={handleNavigateTab} />}
      {activeTab === 'surgeries' && <ScheduledSurgeriesTab onNavigateTab={handleNavigateTab} />}
      {activeTab === 'theatres' && <OTRoomStatusTab onNavigateTab={handleNavigateTab} />}
      {activeTab === 'teams' && <SurgicalTeamsTab onNavigateTab={handleNavigateTab} />}
      {activeTab === 'recovery' && <PostOpRecoveryTab onNavigateTab={handleNavigateTab} />}
      {activeTab === 'my-attendance' && <StaffSelfAttendanceTab />}
      {activeTab === 'my-payslips' && <MyPayslipsTab />}
      {activeTab === 'settings' && <OTSettingsView onNavigateTab={handleNavigateTab} />}
    </div>
  );
}

/**
 * Dedicated Sub-view: Scheduled Surgeries
 */
function OTSurgeriesView({ onNavigateTab }) {
  const [surgeries, setSurgeries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    otService.getSurgeries({ limit: 50 }).then((res) => {
      if (res?.success) setSurgeries(res.data?.surgeries || []);
      setLoading(false);
    });
  }, []);

  return (
    <div className="ot-section-card">
      <div className="ot-section-header">
        <div>
          <h2 className="ot-section-title">All Scheduled Surgeries</h2>
          <p className="ot-section-sub">Upcoming, in-progress, and past surgical procedures</p>
        </div>
        <button
          onClick={() => onNavigateTab('dashboard')}
          className="ot-btn-primary"
          style={{ background: '#f1f5f9', color: '#0891b2', boxShadow: 'none' }}
        >
          ← Back to Command Center
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>Loading surgery records...</div>
      ) : surgeries.length === 0 ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>No surgeries recorded.</div>
      ) : (
        <div className="ot-table-wrap">
          <table className="ot-table">
            <thead>
              <tr>
                <th>Code & Date</th>
                <th>Patient</th>
                <th>Procedure</th>
                <th>Theatre</th>
                <th>Surgeon</th>
                <th>Priority</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {surgeries.map((s) => (
                <tr key={s._id}>
                  <td>
                    <span className="ot-table-code">{s.bookingCode || s.bookingId}</span>
                    <div className="ot-table-sub">
                      {new Date(s.scheduledDate).toLocaleDateString()} {s.scheduledStartTime}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{s.patient?.firstName} {s.patient?.lastName}</div>
                    <div className="ot-table-sub">MRN: {s.patient?.mrn || 'N/A'}</div>
                  </td>
                  <td>
                    <div className="ot-table-proc">{s.procedureName}</div>
                    <div style={{ fontSize: '0.72rem', color: '#0891b2', fontWeight: 600 }}>{s.specialty}</div>
                  </td>
                  <td style={{ fontWeight: 600, color: '#334155' }}>{s.operationTheatre?.name || 'General Suite'}</td>
                  <td style={{ color: '#334155' }}>Dr. {s.leadSurgeon?.lastName || 'Assigned'}</td>
                  <td>
                    <span className={`ot-badge-priority ot-priority--${s.priority}`}>
                      {s.priority}
                    </span>
                  </td>
                  <td>
                    <span className={`ot-badge ot-badge--${s.status}`}>
                      {s.status?.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Dedicated Sub-view: OT Suites & Status
 */
function OTTheatresView({ onNavigateTab }) {
  const [theatres, setTheatres] = useState([]);

  useEffect(() => {
    otService.getTheatreAvailability().then((res) => {
      if (res?.success) setTheatres(res.data || []);
    });
  }, []);

  return (
    <div className="ot-section-card">
      <div className="ot-section-header">
        <div>
          <h2 className="ot-section-title">Operation Theatre Suites & Equipment</h2>
          <p className="ot-section-sub">Comprehensive overview of all surgical suites, floors, and capabilities</p>
        </div>
        <button
          onClick={() => onNavigateTab('dashboard')}
          className="ot-btn-primary"
          style={{ background: '#f1f5f9', color: '#0891b2', boxShadow: 'none' }}
        >
          ← Back to Command Center
        </button>
      </div>

      <div className="ot-suites-grid">
        {theatres.map((th) => (
          <div key={th._id} className={`ot-suite-card ot-suite-card--${th.status}`}>
            <div className="ot-suite-header">
              <span className="ot-suite-code">{th.theatreCode}</span>
              <span className={`ot-badge ot-badge--${th.status}`}>
                {th.status}
              </span>
            </div>
            <h3 className="ot-suite-name">{th.name}</h3>
            <p className="ot-suite-meta">Floor {th.floorNumber} • {th.roomType || 'Standard OT'}</p>
            <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <div>Turnaround Buffer: <strong>{th.turnaroundTimeMinutes || 30} mins</strong></div>
              <div>Emergency Capable: <strong>{th.emergencyCapable ? 'Yes' : 'No'}</strong></div>
              <div>Capabilities: <strong>{(th.capabilities || []).join(', ') || 'General Surgery'}</strong></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Dedicated Sub-view: Surgical Teams
 */
function OTTeamsView({ onNavigateTab }) {
  const [teams, setTeams] = useState([]);

  useEffect(() => {
    otService.getTeamAvailability().then((res) => {
      if (res?.success) setTeams(res.data || []);
    });
  }, []);

  return (
    <div className="ot-section-card">
      <div className="ot-section-header">
        <div>
          <h2 className="ot-section-title">Surgical Teams & Duty Schedule</h2>
          <p className="ot-section-sub">Specialist surgeons, anesthetists, scrub nurses, and technician coverage</p>
        </div>
        <button
          onClick={() => onNavigateTab('dashboard')}
          className="ot-btn-primary"
          style={{ background: '#f1f5f9', color: '#0891b2', boxShadow: 'none' }}
        >
          ← Back to Command Center
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
        {teams.map((t, idx) => (
          <div key={idx} style={{ padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="ot-avatar">
                {t.staff?.firstName?.[0] || 'D'}
              </div>
              <div>
                <h4 style={{ margin: 0, fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>{t.staff?.firstName} {t.staff?.lastName}</h4>
                <p style={{ margin: 0, fontSize: '0.75rem', color: '#0891b2', fontWeight: 600 }}>{t.roleInSurgery}</p>
              </div>
            </div>
            <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0', fontSize: '0.75rem', color: '#64748b' }}>
              Department: <strong style={{ color: '#0f172a' }}>{t.department || 'General Surgery'}</strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Dedicated Sub-view: Post-Op Recovery (PACU)
 */
function OTRecoveryView({ onNavigateTab }) {
  const [pacuSurgeries, setPacuSurgeries] = useState([]);

  useEffect(() => {
    otService.getSurgeries({ limit: 50 }).then((res) => {
      if (res?.success) {
        const list = (res.data?.surgeries || []).filter(
          (s) => s.status === 'pacu_recovery' || s.status === 'completed'
        );
        setPacuSurgeries(list);
      }
    });
  }, []);

  return (
    <div className="ot-section-card">
      <div className="ot-section-header">
        <div>
          <h2 className="ot-section-title">Post-Anesthesia Care Unit (PACU) & Recovery</h2>
          <p className="ot-section-sub">Post-operative monitoring, vitals stabilization, and discharge to ward</p>
        </div>
        <button
          onClick={() => onNavigateTab('dashboard')}
          className="ot-btn-primary"
          style={{ background: '#f1f5f9', color: '#0891b2', boxShadow: 'none' }}
        >
          ← Back to Command Center
        </button>
      </div>

      {pacuSurgeries.length === 0 ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>No patients currently in PACU recovery.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {pacuSurgeries.map((s) => (
            <div key={s._id} style={{ padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                  {s.patient?.firstName} {s.patient?.lastName} ({s.patient?.gender}, {s.patient?.age || 'N/A'}y)
                </div>
                <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.2rem' }}>
                  Procedure: <strong>{s.procedureName}</strong> • Suite: {s.operationTheatre?.name}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                  Lead Surgeon: Dr. {s.leadSurgeon?.lastName} • Recovery Bed: Assigned
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="ot-badge ot-badge--pacu_recovery">
                  {s.status === 'pacu_recovery' ? 'In PACU Recovery' : 'PACU Cleared'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Dedicated Sub-view: Settings & Safety Policies
 */
function OTSettingsView({ onNavigateTab }) {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    otService.getSettings().then((res) => {
      if (res?.success) setSettings(res.data);
    });
  }, []);

  return (
    <div className="ot-section-card" style={{ maxWidth: '800px' }}>
      <div className="ot-section-header">
        <div>
          <h2 className="ot-section-title">Operation Theatre Settings & Safety Policies</h2>
          <p className="ot-section-sub">Default turnaround buffers, emergency slots, and WHO checklist enforcement</p>
        </div>
        <button
          onClick={() => onNavigateTab('dashboard')}
          className="ot-btn-primary"
          style={{ background: '#f1f5f9', color: '#0891b2', boxShadow: 'none' }}
        >
          ← Back to Command Center
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.85rem' }}>Turnaround Buffer Time</div>
            <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Enforced buffer between consecutive operations for terminal cleaning</div>
          </div>
          <span style={{ fontWeight: 800, color: '#0891b2', fontSize: '1rem' }}>{settings?.defaultTurnaroundMinutes || 30} mins</span>
        </div>

        <div style={{ padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.85rem' }}>Emergency Reserve Slots</div>
            <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Dedicated theatres held for trauma and emergent codes</div>
          </div>
          <span style={{ fontWeight: 800, color: '#059669', fontSize: '1rem' }}>{settings?.emergencyReserveSlots || 1} Suite</span>
        </div>

        <div style={{ padding: '1rem 1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.85rem' }}>WHO Surgical Safety Checklist Policy</div>
            <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Strict enforcement prior to surgical incision (Sign-in, Time-out, Sign-out)</div>
          </div>
          <span className="ot-badge ot-badge--completed" style={{ fontSize: '0.75rem' }}>
            Strictly Mandatory
          </span>
        </div>
      </div>
    </div>
  );
}

