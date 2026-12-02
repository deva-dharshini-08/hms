/**
 * Application Routes
 * 
 * Central routing definitions with authentication and role-based guards.
 */

import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import RoleRoute from './RoleRoute';

// Layouts & lightweight redirector
import DashboardLayout from '../layouts/DashboardLayout';
import DashboardRedirect from '../pages/dashboards/DashboardRedirect';

// Public Pages (lazy-loaded)
const LandingPage = lazy(() => import('../pages/Landing/LandingPage'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const ForceChangePasswordPage = lazy(() => import('../pages/auth/ForceChangePasswordPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));
const UnauthorizedPage = lazy(() => import('../pages/UnauthorizedPage'));

// Role Dashboards (lazy-loaded per portal so each role downloads only its own code)
const PatientDashboard = lazy(() => import('../pages/dashboards/PatientDashboard'));
const DoctorDashboard = lazy(() => import('../pages/dashboards/DoctorDashboard'));
const NurseDashboard = lazy(() => import('../pages/dashboards/NurseDashboard'));
const ReceptionistDashboard = lazy(() => import('../pages/dashboards/ReceptionistDashboard'));
const HospitalAdminDashboard = lazy(() => import('../pages/dashboards/HospitalAdminDashboard'));
const SuperAdminDashboard = lazy(() => import('../pages/dashboards/SuperAdminDashboard'));
const StaffDashboard = lazy(() => import('../pages/dashboards/StaffDashboard'));
const PharmacyDashboard = lazy(() => import('../pages/dashboards/PharmacyDashboard'));
const LabTechnicianDashboard = lazy(() => import('../pages/dashboards/LabTechnicianDashboard'));
const RadiologyDashboard = lazy(() => import('../pages/dashboards/RadiologyDashboard'));
const BillingDashboard = lazy(() => import('../pages/dashboards/BillingDashboard'));
const HRDashboard = lazy(() => import('../pages/dashboards/HRDashboard'));
const OperationTheatreDashboard = lazy(() => import('../pages/dashboards/OperationTheatreDashboard'));
const SettingsPage = lazy(() => import('../pages/settings/SettingsPage'));

const RouteFallback = (
  <div className="route-loading">
    <div className="spinner" />
    <p>Loading portal...</p>
  </div>
);

export default function AppRoutes() {
  return (
    <Suspense fallback={RouteFallback}>
    <Routes>
      {/* ─── Public Landing Page ────────────────────────────── */}
      <Route path="/" element={<LandingPage />} />

      {/* ─── Public Auth Pages (Staff and patients are provisioned by staff) ──────────────── */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />

      {/* ─── Forced Password Change for Temporary Passwords ──────────────── */}
      <Route
        path="/force-change-password"
        element={
          <ProtectedRoute>
            <ForceChangePasswordPage />
          </ProtectedRoute>
        }
      />

      {/* ─── Protected Role-Based Dashboards ────────────────── */}
      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        {/* Automatic Role-Based Redirector */}
        <Route path="/dashboard" element={<DashboardRedirect />} />

        {/* Global Settings for All Authenticated Roles */}
        <Route path="/dashboard/settings" element={<SettingsPage />} />

        {/* Dedicated Role Dashboards with Role Guards */}
        <Route
          path="/dashboard/patient"
          element={
            <RoleRoute roles={['patient']}>
              <PatientDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/doctor"
          element={
            <RoleRoute roles={['doctor']}>
              <DoctorDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/nurse"
          element={
            <RoleRoute roles={['nurse']}>
              <NurseDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/receptionist"
          element={
            <RoleRoute roles={['receptionist']}>
              <ReceptionistDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/hospital-admin"
          element={
            <RoleRoute roles={['hospital_admin']}>
              <HospitalAdminDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/super-admin"
          element={
            <RoleRoute roles={['super_admin']}>
              <SuperAdminDashboard />
            </RoleRoute>
          }
        />

        {/* Specialized Staff Dashboards */}
        <Route
          path="/dashboard/pharmacist"
          element={
            <RoleRoute roles={['pharmacist', 'hospital_admin', 'super_admin']}>
              <PharmacyDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/pharmacy"
          element={
            <RoleRoute roles={['pharmacist', 'hospital_admin', 'super_admin']}>
              <PharmacyDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/lab"
          element={
            <RoleRoute roles={['lab_technician', 'hospital_admin', 'super_admin']}>
              <LabTechnicianDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/lab-technician"
          element={
            <RoleRoute roles={['lab_technician', 'hospital_admin', 'super_admin']}>
              <LabTechnicianDashboard />
            </RoleRoute>
          }
        />

        <Route
          path="/dashboard/radiology"
          element={
            <RoleRoute roles={['radiology_staff', 'radiologist', 'radiology', 'super_admin']}>
              <RadiologyDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/ot"
          element={
            <RoleRoute roles={['ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin']}>
              <OperationTheatreDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/ot/surgeries"
          element={
            <RoleRoute roles={['ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin']}>
              <OperationTheatreDashboard defaultTab="surgeries" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/ot/theatres"
          element={
            <RoleRoute roles={['ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin']}>
              <OperationTheatreDashboard defaultTab="theatres" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/ot/rooms"
          element={
            <RoleRoute roles={['ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin']}>
              <OperationTheatreDashboard defaultTab="theatres" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/ot/teams"
          element={
            <RoleRoute roles={['ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin']}>
              <OperationTheatreDashboard defaultTab="teams" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/ot/recovery"
          element={
            <RoleRoute roles={['ot_staff', 'doctor', 'nurse', 'hospital_admin', 'super_admin']}>
              <OperationTheatreDashboard defaultTab="recovery" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/billing"
          element={
            <RoleRoute roles={['billing_staff', 'cashier', 'hospital_admin', 'super_admin']}>
              <BillingDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/insurance"
          element={
            <RoleRoute roles={['insurance_staff']}>
              <StaffDashboard roleKey="insurance_staff" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/hr"
          element={
            <RoleRoute roles={['hr_staff', 'hospital_admin', 'super_admin']}>
              <HRDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/inventory"
          element={
            <RoleRoute roles={['inventory_staff']}>
              <StaffDashboard roleKey="inventory_staff" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/blood-bank"
          element={
            <RoleRoute roles={['blood_bank_staff']}>
              <StaffDashboard roleKey="blood_bank_staff" />
            </RoleRoute>
          }
        />
        <Route
          path="/dashboard/emergency"
          element={
            <RoleRoute roles={['emergency_staff']}>
              <StaffDashboard roleKey="emergency_staff" />
            </RoleRoute>
          }
        />
      </Route>

      {/* ─── Utility Fallbacks ──────────────────────────────── */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}
