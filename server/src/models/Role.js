/**
 * Role Model
 * 
 * Defines user roles and attaches an array of permission strings or Permission references.
 * Pre-defined roles: SUPER_ADMIN, HOSPITAL_ADMIN, DOCTOR, NURSE, RECEPTIONIST, PHARMACIST, LAB_TECH, RADIOLOGY_STAFF, BILLING_STAFF, PATIENT.
 */

const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Role name code is required'],
      unique: true,
      trim: true,
      uppercase: true, // e.g. SUPER_ADMIN, DOCTOR
    },
    displayName: {
      type: String,
      required: [true, 'Display name is required'],
      trim: true, // e.g. "Hospital Doctor"
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    permissions: [
      {
        type: String,
        trim: true,
        lowercase: true, // Stores permission code strings like "patients:read"
      },
    ],
    isSystemRole: {
      type: Boolean,
      default: false, // Built-in roles cannot be deleted
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Virtual for checking if role has a specific permission with wildcard and alias support
roleSchema.methods.hasPermission = function (permissionCode) {
  if (!this.permissions || this.permissions.length === 0) return false;
  if (this.permissions.includes('*')) return true;

  const perm = String(permissionCode || '').toLowerCase().trim();
  if (this.permissions.includes(perm)) return true;

  const [domain, action] = perm.split(':');
  if (domain) {
    if (this.permissions.includes(`${domain}:*`)) return true;
    if (this.permissions.includes(`${domain}:manage`)) return true;
  }

  // Alias support
  if (action === 'create' || action === 'update') {
    if (this.permissions.includes(`${domain}:write`)) return true;
  }
  if (action === 'cancel') {
    if (this.permissions.includes(`${domain}:delete`)) return true;
  }
  if (domain === 'admin') {
    if (action === 'users' && this.permissions.includes('users:manage')) return true;
    if (action === 'roles' && this.permissions.includes('roles:manage')) return true;
    if (action === 'settings' && this.permissions.includes('settings:manage')) return true;
  }

  return false;
};

// Canonical system roles definition matrix
const CANONICAL_ROLES = [
  {
    name: 'SUPER_ADMIN',
    displayName: 'Super Administrator',
    description: 'Full system control with un-restricted access across all modules.',
    permissions: ['*'],
    isSystemRole: true,
  },
  {
    name: 'HOSPITAL_ADMIN',
    displayName: 'Hospital Administrator',
    description: 'Manages hospital operations, staff users, departments, and settings.',
    permissions: [
      'patients:read', 'patients:create', 'patients:update',
      'appointments:read', 'appointments:create', 'appointments:update', 'appointments:cancel',
      'billing:read', 'billing:create',
      'pharmacy:read', 'laboratory:read', 'radiology:read',
      'admin:users', 'admin:roles', 'admin:settings',
    ],
    isSystemRole: true,
  },
  {
    name: 'DOCTOR',
    displayName: 'Medical Doctor',
    description: 'Attending physician conducting OPD consultations, writing prescriptions, and requesting diagnostics.',
    permissions: [
      'patients:read',
      'appointments:read',
      'consultations:write',
      'prescriptions:read',
      'prescriptions:write',
      'laboratory:read',
      'vitals:write',
    ],
    isSystemRole: true,
  },
  {
    name: 'NURSE',
    displayName: 'Staff Nurse',
    description: 'Provides direct patient care, updates vitals, and administers medications.',
    permissions: [
      'patients:read',
      'appointments:read',
      'prescriptions:read',
      'vitals:write',
    ],
    isSystemRole: true,
  },
  {
    name: 'RECEPTIONIST',
    displayName: 'Front Desk Receptionist',
    description: 'Registers patients, schedules appointments, and manages queues.',
    permissions: [
      'patients:read',
      'patients:create',
      'patients:update',
      'appointments:read',
      'appointments:create',
      'appointments:update',
      'appointments:cancel',
      'billing:read',
    ],
    isSystemRole: true,
  },
  {
    name: 'PHARMACIST',
    displayName: 'Pharmacist',
    description: 'Manages drug inventory and dispenses prescribed medications.',
    permissions: [
      'patients:read',
      'prescriptions:read',
      'pharmacy:read',
      'pharmacy:dispense',
    ],
    isSystemRole: true,
  },
  {
    name: 'LAB_TECH',
    displayName: 'Laboratory Technician',
    description: 'Processes lab specimens and enters test results.',
    permissions: [
      'patients:read',
      'laboratory:read',
      'laboratory:write',
    ],
    isSystemRole: true,
  },
  {
    name: 'RADIOLOGY_STAFF',
    displayName: 'Radiology / Imaging Staff',
    description: 'Performs medical imaging, diagnostic scans, and prepares radiology reports.',
    permissions: [
      'patients:read',
      'radiology:read',
      'radiology:write',
      'pacs:access',
    ],
    isSystemRole: true,
  },
  {
    name: 'BILLING_STAFF',
    displayName: 'Billing & Cashier Staff',
    description: 'Generates hospital invoices, collects payments, and processes refunds.',
    permissions: [
      'patients:read',
      'billing:read',
      'billing:create',
    ],
    isSystemRole: true,
  },
  {
    name: 'OT_STAFF',
    displayName: 'Operation Theatre Staff',
    description: 'Assists in operation theatre preparation, surgical equipment sterilization, team coordination, and operative tracking.',
    permissions: [
      'ot:read',
      'ot:write',
      'surgeries:read',
      'surgeries:write',
      'theatres:read',
      'theatres:write',
      'patients:read',
      'appointments:read',
    ],
    isSystemRole: true,
  },
  {
    name: 'HR_STAFF',
    displayName: 'HR Staff',
    description: 'Hospital workforce management, staff directory administration, attendance, leave, and payroll processing.',
    permissions: [
      'hr:read',
      'hr:write',
      'staff:manage',
      'shifts:manage',
      'attendance:manage',
      'leave:manage',
      'payroll:manage',
      'users:read',
    ],
    isSystemRole: true,
  },
  {
    name: 'PATIENT',
    displayName: 'Patient Portal Account',
    description: 'Patient portal user accessing own health records and appointments.',
    permissions: [
      'patients:read',
      'appointments:read',
      'appointments:create',
    ],
    isSystemRole: true,
  },
];

roleSchema.statics.CANONICAL_ROLES = CANONICAL_ROLES;

/**
 * Ensures all canonical system roles exist in the database.
 * Auto-creates any missing role definitions idempotently.
 */
roleSchema.statics.ensureCanonicalRoles = async function () {
  const names = CANONICAL_ROLES.map((r) => r.name);
  const existingRoles = await this.find({ name: { $in: names } });
  const existingMap = new Map(existingRoles.map((doc) => [doc.name, doc]));

  const toCreate = [];
  const updatePromises = [];

  for (const r of CANONICAL_ROLES) {
    const existing = existingMap.get(r.name);
    if (!existing) {
      toCreate.push({
        name: r.name,
        displayName: r.displayName,
        description: r.description,
        permissions: r.permissions,
        isSystemRole: true,
        isActive: true,
      });
    } else if (r.name === 'HR_STAFF' || r.name === 'OT_STAFF') {
      const missingPerms = r.permissions.filter((p) => !existing.permissions.includes(p));
      if (missingPerms.length > 0) {
        existing.permissions = Array.from(new Set([...existing.permissions, ...r.permissions]));
        updatePromises.push(existing.save());
      }
    }
  }

  const created = toCreate.length > 0 ? await this.insertMany(toCreate) : [];
  if (updatePromises.length > 0) {
    await Promise.all(updatePromises);
  }

  return [...existingRoles, ...created];
};

module.exports = mongoose.model('Role', roleSchema);
