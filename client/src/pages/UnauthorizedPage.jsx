/**
 * 403 Unauthorized Page
 * 
 * Informs the user when their assigned role lacks permission for the requested route.
 * Shows current authenticated identity, required access role, and provides intuitive 1-click recovery actions.
 */

import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldOff,
  LogIn,
  LogOut,
  ArrowRight,
  User,
  Microscope,
  Building2,
  Pill,
  Stethoscope,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { authService } from '../services/auth.service';
import { getDashboardPathForRole, normalizeRoleKey } from './dashboards/roleNavigation';

export default function UnauthorizedPage() {
  const { user, login, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [switchingRole, setSwitchingRole] = useState(false);
  const [errorNotice, setErrorNotice] = useState('');

  const stateAttemptedPath = location.state?.attemptedPath || '';
  const stateRequiredRoles = location.state?.requiredRoles || [];

  const handleSwitchAccount = () => {
    logout();
    navigate('/login');
  };

  const handleClearAndRelogin = () => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = '/login';
  };

  const handleQuickLogin = async (email, password) => {
    try {
      setSwitchingRole(true);
      setErrorNotice('');
      const res = await authService.login(email, password);
      if (res && res.user) {
        login(res.user, res.accessToken, res.refreshToken);
        const targetPath = stateAttemptedPath || getDashboardPathForRole(res.user);
        navigate(targetPath, { replace: true });
      }
    } catch (err) {
      console.error('Quick role switch failed:', err);
      setErrorNotice(err.message || 'Failed to switch role. Please sign in manually.');
    } finally {
      setSwitchingRole(false);
    }
  };

  const assignedPortalPath = user ? getDashboardPathForRole(user) : '/login';
  const currentNormalizedRole = user ? normalizeRoleKey(user) : '';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
        background: '#f8fafc',
      }}
    >
      <div
        className="status-page-card"
        style={{
          maxWidth: '680px',
          width: '100%',
          textAlign: 'center',
          padding: '2rem 1.75rem',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 4px 20px -2px rgba(0, 0, 0, 0.05), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
          border: '1px solid #e2e8f0',
        }}
      >
      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: '50%',
          background: '#fee2e2',
          color: '#ef4444',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1.25rem',
        }}
      >
        <ShieldOff size={40} />
      </div>

      <h1 style={{ margin: '0 0 0.25rem', fontSize: '2.5rem', fontWeight: 800, color: '#0f172a' }}>
        403
      </h1>
      <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.4rem', fontWeight: 700, color: '#1e293b' }}>
        Access Restricted
      </h2>

      <p style={{ margin: '0 auto 1.25rem', maxWidth: '520px', color: '#64748b', fontSize: '0.95rem', lineHeight: 1.5 }}>
        You do not have permission to access {stateAttemptedPath ? <code>{stateAttemptedPath}</code> : 'this department page'} with your current account privileges.
      </p>

      {stateRequiredRoles.length > 0 && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.4rem 0.85rem',
            borderRadius: '8px',
            background: '#fef3c7',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.825rem',
            marginBottom: '1.25rem',
          }}
        >
          <AlertTriangle size={15} />
          <span>
            Required Role: <strong>{stateRequiredRoles.join(' / ').toUpperCase()}</strong>
          </span>
        </div>
      )}

      {errorNotice && (
        <div
          style={{
            padding: '0.6rem 0.9rem',
            borderRadius: '8px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#dc2626',
            fontSize: '0.85rem',
            marginBottom: '1.25rem',
          }}
        >
          {errorNotice}
        </div>
      )}

      {/* Current User Identity Box */}
      {isAuthenticated && user && (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            textAlign: 'left',
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: '#e0f2fe',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <User size={22} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#0f172a' }}>
              {user.fullName || user.email}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '3px' }}>
              Current Signed-In Role:{' '}
              <span
                style={{
                  display: 'inline-block',
                  background: '#e0f2fe',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  fontWeight: 700,
                  color: '#0369a1',
                  textTransform: 'uppercase',
                  fontSize: '0.75rem',
                  letterSpacing: '0.03em',
                }}
              >
                {user.roleName || currentNormalizedRole}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Quick Role Switchers for Instant Testing / Department Access */}
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '1.25rem',
          marginBottom: '1.5rem',
          textAlign: 'left',
        }}
      >
        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.75rem' }}>
          Switch to an Authorized Department Role:
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.65rem',
          }}
        >
          {/* Lab Technician */}
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => handleQuickLogin('lab@hms.com', 'LabPassword123!')}
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: switchingRole ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: '#0f172a',
              textAlign: 'left',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            }}
          >
            <Microscope size={18} color="#0891b2" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>Lab Technician</div>
              <div style={{ fontSize: '0.7rem', color: '#64748b' }}>lab@hms.com</div>
            </div>
          </button>

          {/* Pharmacist */}
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => handleQuickLogin('pharmacist@hms.com', 'Password123!')}
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: switchingRole ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: '#0f172a',
              textAlign: 'left',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            }}
          >
            <Pill size={18} color="#0891b2" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>Pharmacist</div>
              <div style={{ fontSize: '0.7rem', color: '#64748b' }}>pharmacist@hms.com</div>
            </div>
          </button>

          {/* Doctor */}
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => handleQuickLogin('doctor@hms.com', 'Password123!')}
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: switchingRole ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: '#0f172a',
              textAlign: 'left',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            }}
          >
            <Stethoscope size={18} color="#0891b2" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>Medical Doctor</div>
              <div style={{ fontSize: '0.7rem', color: '#64748b' }}>doctor@hms.com</div>
            </div>
          </button>

          {/* Hospital Admin */}
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => handleQuickLogin('hospitaladmin@hms.com', 'HospitalAdmin123!')}
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: switchingRole ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: '#0f172a',
              textAlign: 'left',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            }}
          >
            <Building2 size={18} color="#0891b2" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>Hospital Admin</div>
              <div style={{ fontSize: '0.7rem', color: '#64748b' }}>hospitaladmin@hms.com</div>
            </div>
          </button>

          {/* Super Admin */}
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => handleQuickLogin('admin@hms.com', 'AdminPassword123!')}
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: switchingRole ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: '#0f172a',
              textAlign: 'left',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            }}
          >
            <ShieldCheck size={18} color="#0891b2" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>Super Admin</div>
              <div style={{ fontSize: '0.7rem', color: '#64748b' }}>admin@hms.com</div>
            </div>
          </button>

          {/* Primary Owner / Developer */}
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => handleQuickLogin('99250040853@klu.ac.in', '12345678')}
            style={{
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              cursor: switchingRole ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              color: '#0f172a',
              textAlign: 'left',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
            }}
          >
            <User size={18} color="#0891b2" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>Deva Chitturi (Admin)</div>
              <div style={{ fontSize: '0.7rem', color: '#64748b' }}>99250040853@klu.ac.in</div>
            </div>
          </button>
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        {isAuthenticated ? (
          <>
            <Link
              to={assignedPortalPath}
              className="btn btn--primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                textDecoration: 'none',
                background: '#0891b2',
                color: '#ffffff',
                padding: '0.65rem 1.25rem',
                borderRadius: '8px',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              <span>Go to Your Assigned Portal</span>
              <ArrowRight size={16} />
            </Link>

            <button
              type="button"
              onClick={handleSwitchAccount}
              className="btn btn--secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.65rem 1.1rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              <LogOut size={16} />
              <span>Sign In as Another Role</span>
            </button>

            <button
              type="button"
              onClick={handleClearAndRelogin}
              title="Reset any stale browser session and redirect to clean login"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.65rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid #fecaca',
                background: '#fff1f2',
                color: '#e11d48',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={15} />
              <span>Reset Session</span>
            </button>
          </>
        ) : (
          <Link
            to="/login"
            className="btn btn--primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              textDecoration: 'none',
              background: '#0891b2',
              color: '#ffffff',
              padding: '0.65rem 1.25rem',
              borderRadius: '8px',
              fontWeight: 600,
            }}
          >
            <LogIn size={16} />
            <span>Go to Login</span>
          </Link>
        )}
      </div>
    </div>
  </div>
  );
}
