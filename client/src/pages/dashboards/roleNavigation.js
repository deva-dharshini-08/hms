/**
 * Role Navigation Configuration and Helper
 * 
 * Maps every HMS role to its dedicated dashboard route and full navigation specification.
 */

import {
  LayoutDashboard,
  User,
  Calendar,
  Stethoscope,
  FileText,
  Pill,
  Microscope,
  Image,
  CreditCard,
  History,
  FileCheck,
  Bell,
  Clock,
  Users,
  Activity,
  ClipboardList,
  AlertTriangle,
  UserPlus,
  Ticket,
  LogIn,
  Bed,
  Search,
  Building2,
  Package,
  Layers,
  Settings,
  ShieldCheck,
  CheckCircle2,
  LogOut,
  BarChart3,
  Receipt,
} from 'lucide-react';

export const ROLE_NAVIGATION = {
  super_admin: {
    portalName: 'Super Admin Portal',
    badgeColor: '#0891b2',
    basePath: '/dashboard/super-admin',
    sections: [
      {
        title: 'MAIN',
        items: [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'hospitals', label: 'Hospital Management', icon: Building2 },
          { id: 'hospital-admins', label: 'Hospital Admin Management', icon: Users },
          { id: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
          { id: 'reports', label: 'Reports & Analytics', icon: FileText },
          { id: 'audit-logs', label: 'Audit Logs', icon: History },
          { id: 'notifications', label: 'Notifications', icon: Bell },
        ],
      },
      {
        title: 'ACCOUNT',
        items: [
          { id: 'profile', label: 'My Profile', icon: User },
          { id: 'settings', label: 'Settings', icon: Settings },
          { id: 'logout', label: 'Logout', icon: LogOut },
        ],
      },
    ],
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'hospitals', label: 'Hospital Management', icon: Building2 },
      { id: 'hospital-admins', label: 'Hospital Admin Management', icon: Users },
      { id: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
      { id: 'reports', label: 'Reports & Analytics', icon: FileText },
      { id: 'audit-logs', label: 'Audit Logs', icon: History },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'logout', label: 'Logout', icon: LogOut },
    ],
  },

  patient: {
    portalName: 'Patient Portal',
    badgeColor: 'var(--color-primary)',
    basePath: '/dashboard/patient',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'appointments', label: 'My Appointments', icon: Calendar },
      { id: 'book-appointment', label: 'Book Appointment', icon: Stethoscope },
      { id: 'medical-records', label: 'Medical Records', icon: History },
      { id: 'prescriptions', label: 'Prescriptions', icon: Pill },
      { id: 'lab-reports', label: 'Lab Reports', icon: Microscope },
      { id: 'radiology-reports', label: 'Radiology Reports', icon: Image },
      { id: 'bills', label: 'Bills & Payments', icon: CreditCard },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  doctor: {
    portalName: 'Doctor Clinical Workspace',
    badgeColor: '#059669',
    basePath: '/dashboard/doctor',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'my-patients', label: 'My Patients', icon: Users },
      { id: 'appointments', label: 'Appointments & Queue', icon: Calendar },
      { id: 'consultations', label: 'Clinical Workspace', icon: Stethoscope },
      { id: 'prescriptions', label: 'Prescriptions', icon: Pill },
      { id: 'investigations', label: 'Investigations & Results', icon: Microscope },
      { id: 'follow-ups', label: 'Follow-ups', icon: History },
      { id: 'schedule', label: 'My Schedule & Leave', icon: Clock },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'reports', label: 'Doctor Reports', icon: FileText },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Application Settings', icon: Settings },
    ],
  },

  nurse: {
    portalName: 'Nursing Care Station',
    badgeColor: '#0284c7',
    basePath: '/dashboard/nurse',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'patients', label: 'My Patients', icon: Users },
      { id: 'vitals', label: 'Vitals & Monitoring', icon: Activity },
      { id: 'medications', label: 'Medication Administration', icon: Pill },
      { id: 'notes', label: 'Nursing Notes & Care Tasks', icon: ClipboardList },
      { id: 'instructions', label: 'Doctor Instructions', icon: FileText },
      { id: 'handover', label: 'Shift Handover', icon: Clock },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'alerts', label: 'Emergency Alerts', icon: AlertTriangle },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  receptionist: {
    portalName: 'Reception & Front Desk',
    badgeColor: '#0891b2',
    basePath: '/dashboard/receptionist',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'register-patient', label: 'Patient Registration', icon: UserPlus },
      { id: 'patients', label: 'Patients', icon: Users },
      { id: 'appointments', label: 'Appointments', icon: Calendar },
      { id: 'check-in-out', label: 'Check-In / Check-Out', icon: LogIn },
      { id: 'queue-tokens', label: 'Queue & Tokens', icon: Ticket },
      { id: 'opd-registration', label: 'OPD Registration', icon: ClipboardList },
      { id: 'admission', label: 'Admission', icon: Bed },
      { id: 'billing-coord', label: 'Billing Coordination', icon: CreditCard },
      { id: 'search-patient', label: 'Patient Search', icon: Search },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  hospital_admin: {
    portalName: 'Hospital Admin Portal',
    badgeColor: '#0891b2',
    basePath: '/dashboard/hospital-admin',
    sections: [
      {
        title: 'MAIN',
        items: [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'hospital-settings', label: 'Hospital & Branch Settings', icon: Building2 },
          { id: 'departments', label: 'Departments', icon: Building2 },
          { id: 'services-charges', label: 'Services & Charges', icon: CreditCard },
          { id: 'users', label: 'Users & Staff', icon: Users },
          { id: 'operating-hours', label: 'Operating Hours & Holidays', icon: Clock },
          { id: 'leaves', label: 'Doctor & Staff Leaves', icon: Calendar },
          { id: 'branding', label: 'Hospital Branding', icon: Layers },
          { id: 'system-config', label: 'System Configuration', icon: Settings },
          { id: 'reports', label: 'Administrative Reports', icon: FileText },
        ],
      },
      {
        title: 'SYSTEM',
        items: [
          { id: 'notifications', label: 'Notifications', icon: Bell },
          { id: 'audit-logs', label: 'Audit Logs', icon: History },
        ],
      },
      {
        title: 'ACCOUNT',
        items: [
          { id: 'profile', label: 'My Profile', icon: User },
          { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
          { id: 'settings', label: 'Settings', icon: Settings },
          { id: 'logout', label: 'Logout', icon: LogOut },
        ],
      },
    ],
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'hospital-settings', label: 'Hospital & Branch Settings', icon: Building2 },
      { id: 'departments', label: 'Departments', icon: Building2 },
      { id: 'services-charges', label: 'Services & Charges', icon: CreditCard },
      { id: 'users', label: 'Users & Staff', icon: Users },
      { id: 'operating-hours', label: 'Operating Hours & Holidays', icon: Clock },
      { id: 'leaves', label: 'Doctor & Staff Leaves', icon: Calendar },
      { id: 'branding', label: 'Hospital Branding', icon: Layers },
      { id: 'system-config', label: 'System Configuration', icon: Settings },
      { id: 'reports', label: 'Administrative Reports', icon: FileText },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'audit-logs', label: 'Audit Logs', icon: History },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'logout', label: 'Logout', icon: LogOut },
    ],
  },


  pharmacist: {
    portalName: 'Pharmacy Management',
    badgeColor: '#0891b2',
    basePath: '/dashboard/pharmacist',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'medicines', label: 'Medicine Catalog', icon: Layers },
      { id: 'inventory-expiry', label: 'Inventory & Expiry', icon: Package },
      { id: 'prescription-dispensing', label: 'Prescription & Dispensing', icon: Pill },
      { id: 'sales-billing', label: 'Sales & Billing', icon: CreditCard },
      { id: 'suppliers-reports', label: 'Suppliers & Reports', icon: BarChart3 },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
    ],
  },

  lab_technician: {
    portalName: 'Laboratory Diagnostics',
    badgeColor: '#0891b2',
    basePath: '/dashboard/lab',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'requests', label: 'Lab Requests', icon: ClipboardList },
      { id: 'collection', label: 'Sample Collection', icon: Microscope },
      { id: 'tracking', label: 'Sample Tracking', icon: Activity },
      { id: 'catalog', label: 'Test Catalog', icon: Layers },
      { id: 'processing', label: 'Test Processing', icon: Clock },
      { id: 'results', label: 'Results Entry', icon: FileText },
      { id: 'verification', label: 'Result Verification', icon: CheckCircle2 },
      { id: 'reports', label: 'Lab Reports', icon: FileCheck },
      { id: 'patients', label: 'Patients', icon: Users },
      { id: 'critical', label: 'Critical Results', icon: AlertTriangle },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },


  radiology_staff: {
    portalName: 'Radiology & Imaging',
    badgeColor: '#0891b2',
    basePath: '/dashboard/radiology',
    sections: [
      {
        title: 'MAIN NAVIGATION',
        items: [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'requests', label: 'Imaging Requests', icon: ClipboardList },
          { id: 'scheduling', label: 'Appointments & Scheduling', icon: Calendar },
          { id: 'study-tracking', label: 'Study Tracking', icon: Activity },
          { id: 'reports-verification', label: 'Reports & Verification', icon: FileCheck },
          { id: 'billing-reports', label: 'Imaging Billing & Reports', icon: CreditCard },
          { id: 'records', label: 'Imaging Records', icon: History },
        ],
      },
      {
        title: 'ACCOUNT',
        items: [
          { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
          { id: 'profile', label: 'My Profile', icon: User },
          { id: 'settings', label: 'Application Settings', icon: Settings },
        ],
      },
    ],
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'requests', label: 'Imaging Requests', icon: ClipboardList },
      { id: 'scheduling', label: 'Appointments & Scheduling', icon: Calendar },
      { id: 'study-tracking', label: 'Study Tracking', icon: Activity },
      { id: 'reports-verification', label: 'Reports & Verification', icon: FileCheck },
      { id: 'billing-reports', label: 'Imaging Billing & Reports', icon: CreditCard },
      { id: 'records', label: 'Imaging Records', icon: History },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'profile', label: 'My Profile', icon: User },
      { id: 'settings', label: 'Application Settings', icon: Settings },
    ],
  },

  ot_staff: {
    portalName: 'Operation Theatre',
    badgeColor: '#ec4899',
    basePath: '/dashboard/ot',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'surgeries', label: 'Scheduled Surgeries', icon: Calendar },
      { id: 'theatres', label: 'OT Room Status', icon: Bed },
      { id: 'teams', label: 'Surgical Teams', icon: Users },
      { id: 'recovery', label: 'Post-Op Recovery', icon: Activity },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  billing_staff: {
    portalName: 'Billing & Cashier',
    badgeColor: '#10b981',
    basePath: '/dashboard/billing',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'invoices', label: 'Invoices', icon: CreditCard },
      { id: 'payments', label: 'Receive Payment', icon: CheckCircle2 },
      { id: 'refunds', label: 'Refunds', icon: History },
      { id: 'reports', label: 'Daily Collection', icon: FileText },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  insurance_staff: {
    portalName: 'Insurance Desk',
    badgeColor: '#8b5cf6',
    basePath: '/dashboard/insurance',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'preauth', label: 'Pre-Authorizations', icon: ShieldCheck },
      { id: 'claims', label: 'Claims Processing', icon: CreditCard },
      { id: 'tpa', label: 'TPA Partners', icon: Building2 },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  hr_staff: {
    portalName: 'Human Resources',
    badgeColor: '#0891b2',
    basePath: '/dashboard/hr',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'staff', label: 'Staff Directory', icon: Users },
      { id: 'attendance', label: 'Attendance', icon: Clock },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'rosters', label: 'Shift Rosters', icon: Calendar },
      { id: 'leaves', label: 'Leave Requests', icon: ClipboardList },
      { id: 'payroll', label: 'Payroll & Compensation', icon: CreditCard },
      { id: 'reports', label: 'HR Reports', icon: BarChart3 },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  inventory_staff: {
    portalName: 'Hospital Inventory',
    badgeColor: '#14b8a6',
    basePath: '/dashboard/inventory',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'items', label: 'Item Master', icon: Package },
      { id: 'purchase', label: 'Purchase Orders', icon: CreditCard },
      { id: 'suppliers', label: 'Suppliers', icon: Building2 },
      { id: 'audit', label: 'Stock Audit', icon: ShieldCheck },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  blood_bank_staff: {
    portalName: 'Blood Bank',
    badgeColor: '#ef4444',
    basePath: '/dashboard/blood-bank',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'stock', label: 'Blood Units Stock', icon: Activity },
      { id: 'donors', label: 'Donor Registry', icon: Users },
      { id: 'requests', label: 'Issue Requests', icon: ClipboardList },
      { id: 'crossmatch', label: 'Crossmatching', icon: Microscope },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },

  emergency_staff: {
    portalName: 'Emergency & Ambulance',
    badgeColor: '#dc2626',
    basePath: '/dashboard/emergency',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'triage', label: 'Triage Queue', icon: AlertTriangle },
      { id: 'ambulances', label: 'Ambulance Fleet', icon: Activity },
      { id: 'admissions', label: 'Emergency Admissions', icon: Bed },
      { id: 'on-call', label: 'On-Call Specialists', icon: Stethoscope },
      { id: 'my-attendance', label: 'My Attendance', icon: Clock },
      { id: 'my-payslips', label: 'My Payslips', icon: Receipt },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
};

/**
 * Known MongoDB Role ObjectIds to Canonical Role Keys Map
 */
export const ROLE_OBJECT_ID_MAP = {
  '6aa0e37bdfbdb19dd9437d17': 'super_admin',
  '6aa0e37bdfbdb19dd9437d18': 'hospital_admin',
  '6aa0e37bdfbdb19dd9437d19': 'doctor',
  '6aa0e37bdfbdb19dd9437d1a': 'nurse',
  '6aa0e37bdfbdb19dd9437d1b': 'receptionist',
  '6aa0e37bdfbdb19dd9437d1c': 'pharmacist',
  '6aa0e37bdfbdb19dd9437d1d': 'lab_technician',
  '6aa0e37bdfbdb19dd9437d1e': 'billing_staff',
  '6aa0e37bdfbdb19dd9437d1f': 'patient',
  '6ab0df59ec5ce28a517bfede': 'radiology_staff',
  '6b06d74ddf1a19e8d2e8d75b': 'ot_staff',
  '6b06d74ddf1a19e8d2e8d75c': 'hr_staff',
};

/**
 * Maps raw role string, ObjectId, role object, or entire user object to canonical role key.
 * 
 * @param {string|Object} roleOrUser
 * @returns {string} Canonical role key (e.g. 'lab_technician', 'super_admin', 'pharmacist')
 */
export function normalizeRoleKey(roleOrUser) {
  if (!roleOrUser) return 'patient';

  // 1. Direct MongoDB Role ObjectId Check (String)
  if (typeof roleOrUser === 'string') {
    const trimmed = roleOrUser.trim();
    if (ROLE_OBJECT_ID_MAP[trimmed]) {
      return ROLE_OBJECT_ID_MAP[trimmed];
    }
  }

  // 2. Full User Object or Nested Role Object
  if (typeof roleOrUser === 'object') {
    // Check known super admin emails
    const email = (roleOrUser.email || '').toLowerCase().trim();
    if (
      email === '99250040853@klu.ac.in' ||
      email === 'admin@hms.com' ||
      email === 'devadharshinichitturi95@gmail.com' ||
      email === 'superadmin@hms.com'
    ) {
      return 'super_admin';
    }

    // Check if role field is an ObjectId
    const nestedRoleId = typeof roleOrUser.role === 'string'
      ? roleOrUser.role
      : roleOrUser.role?._id?.toString?.() || roleOrUser._id?.toString?.() || '';

    if (nestedRoleId && ROLE_OBJECT_ID_MAP[nestedRoleId]) {
      return ROLE_OBJECT_ID_MAP[nestedRoleId];
    }

    // Check candidate string fields in priority order
    const candidate =
      roleOrUser.roleName ||
      roleOrUser.role?.name ||
      roleOrUser.role?.roleName ||
      roleOrUser.name ||
      roleOrUser.displayName ||
      (typeof roleOrUser.role === 'string' ? roleOrUser.role : '');

    if (candidate) {
      return normalizeRoleKey(candidate);
    }
  }

  // 3. String representation normalization
  const r = String(roleOrUser || '')
    .toLowerCase()
    .trim()
    .replace(/[-\s]/g, '_');

  if (r === 'super_admin' || r === 'superadmin' || r === 'admin') return 'super_admin';
  if (r === 'hospital_admin' || r === 'hospitaladmin' || r === 'hospital') return 'hospital_admin';
  if (r === 'doctor' || r === 'physician' || r === 'dr') return 'doctor';
  if (r === 'nurse' || r === 'staff_nurse') return 'nurse';
  if (r === 'receptionist' || r === 'reception' || r === 'front_desk') return 'receptionist';
  if (r === 'pharmacist' || r === 'pharmacy') return 'pharmacist';
  if (r === 'lab_technician' || r === 'lab_tech' || r === 'lab' || r === 'laboratory') return 'lab_technician';
  if (r === 'radiology_staff' || r === 'radiologist' || r === 'radiology' || r === 'imaging') return 'radiology_staff';
  if (r === 'ot_staff' || r === 'ot' || r === 'operation_theatre') return 'ot_staff';
  if (r === 'billing_staff' || r === 'billing' || r === 'cashier') return 'billing_staff';
  if (r === 'insurance_staff' || r === 'insurance') return 'insurance_staff';
  if (r === 'hr_staff' || r === 'hr' || r === 'human_resources') return 'hr_staff';
  if (r === 'inventory_staff' || r === 'inventory') return 'inventory_staff';
  if (r === 'blood_bank_staff' || r === 'blood_bank' || r === 'bloodbank') return 'blood_bank_staff';
  if (r === 'emergency_staff' || r === 'emergency' || r === 'er') return 'emergency_staff';
  if (r === 'patient') return 'patient';

  return 'patient';
}

/**
 * Returns dashboard redirect path for role, role object, or entire user object
 */
export function getDashboardPathForRole(roleOrUser) {
  const key = normalizeRoleKey(roleOrUser);
  return ROLE_NAVIGATION[key]?.basePath || '/dashboard/patient';
}
