/**
 * Staff Role, Department & Specialization Configuration and Validation
 * 
 * Provides canonical definitions, role-to-department compatibility rules,
 * suggestion mappings, and default heuristics for Hospital Administration.
 */

const CANONICAL_STAFF_ROLES = [
  { value: 'DOCTOR', label: 'Doctor / Physician', category: 'clinical' },
  { value: 'NURSE', label: 'Nurse / Nursing Staff', category: 'clinical' },
  { value: 'PHARMACIST', label: 'Pharmacist', category: 'pharmacy' },
  { value: 'LAB_TECH', label: 'Laboratory Technician', category: 'diagnostics' },
  { value: 'RADIOLOGY_STAFF', label: 'Radiology / Imaging Staff', category: 'diagnostics' },
  { value: 'RECEPTIONIST', label: 'Reception / Front Desk Staff', category: 'administrative' },
  { value: 'BILLING_STAFF', label: 'Billing & Cashier Staff', category: 'financial' },
  { value: 'HR_STAFF', label: 'HR Staff', category: 'administrative' },
  { value: 'OT_STAFF', label: 'OT Technician / Surgical Staff', category: 'clinical' },
  { value: 'HOSPITAL_ADMIN', label: 'Hospital Administrator', category: 'administrative' },
];

/**
 * Standard department templates used across HMS
 */
const STANDARD_DEPARTMENT_TEMPLATES = [
  { name: 'General Medicine', code: 'GENM', description: 'General internal medicine, adult care, and primary outpatient consultations.', capacity: 40 },
  { name: 'Cardiology', code: 'CARD', description: 'Comprehensive heart, cardiovascular, and coronary disease care.', capacity: 35 },
  { name: 'Neurology', code: 'NEUR', description: 'Diagnosis and treatment of neurological and brain disorders.', capacity: 25 },
  { name: 'Orthopedics', code: 'ORTH', description: 'Musculoskeletal surgical care, joint replacement, and trauma recovery.', capacity: 40 },
  { name: 'Pediatrics', code: 'PEDI', description: 'Specialized healthcare and clinical wellness for children.', capacity: 30 },
  { name: 'Obstetrics & Gynecology', code: 'OBGY', description: 'Maternal health, prenatal care, obstetrics, and gynecology.', capacity: 30 },
  { name: 'Dermatology', code: 'DERM', description: 'Clinical dermatology, skin disorders, and therapeutic care.', capacity: 20 },
  { name: 'Oncology', code: 'ONCO', description: 'Cancer care, medical oncology, and infusion therapy.', capacity: 25 },
  { name: 'Emergency Medicine', code: 'EMER', description: '24/7 acute trauma, resuscitation, and emergency triage.', capacity: 50 },
  { name: 'General Surgery', code: 'SURG', description: 'Elective, emergency, and minimally invasive surgical operations.', capacity: 30 },
  { name: 'Operation Theatre & Anesthesiology', code: 'OTAN', description: 'Surgical theatres, surgical technology, and anesthesia services.', capacity: 20 },
  { name: 'Nursing Services', code: 'NURS', description: 'Central inpatient and outpatient nursing care and ward administration.', capacity: 60 },
  { name: 'Pharmacy Services', code: 'PHAR', description: 'Medication dispensing, pharmacotherapy, and clinical inventory.', capacity: 25 },
  { name: 'Pathology & Laboratory', code: 'PATH', description: 'Clinical pathology, hematology, and biochemical specimen testing.', capacity: 20 },
  { name: 'Radiology & Imaging', code: 'RADI', description: 'Diagnostic imaging, MRI, CT scans, X-Rays, and ultrasound.', capacity: 20 },
  { name: 'Front Desk & Patient Services', code: 'FRNT', description: 'Patient reception, OPD registration, appointments, and help desk.', capacity: 20 },
  { name: 'Billing & Accounts', code: 'BILL', description: 'Patient billing, cashier desks, accounts, and insurance processing.', capacity: 20 },
  { name: 'Human Resources', code: 'HUMR', description: 'Hospital workforce recruitment, credentialing, and HR operations.', capacity: 15 },
  { name: 'Hospital Administration', code: 'ADMN', description: 'Hospital executive administration, quality compliance, and governance.', capacity: 15 },
];

/**
 * Normalizes role code to canonical uppercase format with common aliases
 */
function normalizeRoleCode(role) {
  if (!role) return '';
  const clean = String(role).trim().toUpperCase().replace(/[-\s]/g, '_');
  if (clean === 'LAB_TECHNICIAN') return 'LAB_TECH';
  if (clean === 'RADIOLOGIST' || clean === 'RADIOLOGY_TECHNICIAN') return 'RADIOLOGY_STAFF';
  if (clean === 'CASHIER' || clean === 'BILLING') return 'BILLING_STAFF';
  if (clean === 'NURSING_STAFF') return 'NURSE';
  if (clean === 'PHYSICIAN') return 'DOCTOR';
  if (clean === 'ADMIN' || clean === 'HOSPITAL_ADMINISTRATOR') return 'HOSPITAL_ADMIN';
  if (clean === 'OT_TECHNICIAN' || clean === 'SURGICAL_STAFF') return 'OT_STAFF';
  if (clean === 'HR' || clean === 'HUMAN_RESOURCES') return 'HR_STAFF';
  return clean;
}

/**
 * Extracts department name and code safely from string or object
 */
function extractDeptNameAndCode(department) {
  if (!department) return { name: '', code: '' };
  if (typeof department === 'object') {
    return {
      name: String(department.name || department.title || '').trim(),
      code: String(department.code || '').trim().toUpperCase(),
    };
  }
  const str = String(department).trim();
  return {
    name: str,
    code: str.length <= 5 && !str.includes(' ') ? str.toUpperCase() : '',
  };
}

/**
 * Checks if a department is RECOMMENDED for a given role
 */
function isDepartmentRecommendedForRole(role, department) {
  const normRole = normalizeRoleCode(role);
  const { name: deptName, code: deptCode } = extractDeptNameAndCode(department);
  if (!deptName && !deptCode) return false;

  switch (normRole) {
    case 'DOCTOR':
      // Clinical departments
      if (['GENM', 'CARD', 'NEUR', 'ORTH', 'PEDI', 'OBGY', 'DERM', 'ONCO', 'EMER', 'SURG', 'OTAN'].includes(deptCode)) {
        return true;
      }
      return /medicine|cardio|neuro|ortho|pedi|gyne|obstet|onco|derma|emerg|surg|theatre|anesthes|clinical|trauma|icu|nephro|pulmo|ent|ophthalm|urol|gastro|psych|dental/i.test(deptName);

    case 'NURSE':
      // Nursing Services + Clinical wings where nurses are stationed
      if (['NURS', 'EMER', 'CARD', 'PEDI', 'OBGY', 'SURG', 'OTAN', 'GENM', 'ORTH', 'ONCO'].includes(deptCode)) {
        return true;
      }
      return /nurs|emerg|icu|cardio|pedi|gyne|obstet|surg|theatre|anesthes|medicine|ortho|onco|trauma|ward|critical|general|care/i.test(deptName);

    case 'PHARMACIST':
      if (['PHAR'].includes(deptCode)) return true;
      return /pharm|drug|dispens|store|inventory/i.test(deptName);

    case 'LAB_TECH':
      if (['PATH', 'LAB', 'BLOD'].includes(deptCode)) return true;
      return /pathol|lab|biochem|hematol|microbio|blood/i.test(deptName);

    case 'RADIOLOGY_STAFF':
      if (['RADI', 'IMAG'].includes(deptCode)) return true;
      return /radio|imag|x-ray|mri|ct|ultrasound/i.test(deptName);

    case 'RECEPTIONIST':
      if (['FRNT', 'RCPT', 'OPD'].includes(deptCode)) return true;
      return /front|recept|patient service|outpatient|opd|admission|help\s*desk/i.test(deptName);

    case 'BILLING_STAFF':
      if (['BILL', 'ACCT', 'FINA'].includes(deptCode)) return true;
      return /bill|account|finance|cashier|insurance|revenue/i.test(deptName);

    case 'HR_STAFF':
      if (['HUMR', 'HR'].includes(deptCode)) return true;
      return /human\s*resource|hr|personnel|workforce/i.test(deptName);

    case 'OT_STAFF':
      if (['OTAN', 'SURG'].includes(deptCode)) return true;
      return /theatre|operation|anesthes|surg/i.test(deptName);

    case 'HOSPITAL_ADMIN':
      if (['ADMN', 'HADM'].includes(deptCode)) return true;
      return /admin|management|executive|director/i.test(deptName);

    case 'INSURANCE_STAFF':
      if (['BILL', 'ACCT', 'FINA'].includes(deptCode)) return true;
      return /bill|account|finance|cashier|insurance/i.test(deptName);

    case 'INVENTORY_STAFF':
      if (['PHAR'].includes(deptCode)) return true;
      return /pharm|inventory|store|supply/i.test(deptName);

    case 'BLOOD_BANK_STAFF':
      if (['PATH', 'BLOD'].includes(deptCode)) return true;
      return /pathol|lab|blood/i.test(deptName);

    case 'EMERGENCY_STAFF':
      if (['EMER'].includes(deptCode)) return true;
      return /emerg|trauma|casualty|triage/i.test(deptName);

    default:
      return true;
  }
}

/**
 * Checks if a department is strictly COMPATIBLE with a role.
 * Allows legitimate cross-department assignments while blocking clinically absurd assignments.
 */
function isDepartmentCompatibleWithRole(role, department) {
  const normRole = normalizeRoleCode(role);
  const { name: deptName, code: deptCode } = extractDeptNameAndCode(department);
  if (!deptName && !deptCode) return false;

  switch (normRole) {
    case 'DOCTOR':
      // Doctors cannot be assigned to administrative, pharmacy, billing, reception, HR, or nursing
      if (['PHAR', 'BILL', 'FRNT', 'HUMR', 'NURS', 'ADMN'].includes(deptCode)) return false;
      if (/^(pharmacy|billing|front desk|reception|human resources|nursing)/i.test(deptName)) {
        return false;
      }
      return true;

    case 'NURSE':
      // Nurses cannot be assigned to pharmacy, billing, front desk, HR, or radiology
      if (['PHAR', 'BILL', 'FRNT', 'HUMR', 'RADI'].includes(deptCode)) return false;
      if (/^(pharmacy|billing|front desk|reception|human resources|radiology)/i.test(deptName)) {
        return false;
      }
      // Must be Nursing Services or a clinical/emergency/surgical/ward department
      return (
        ['NURS', 'EMER', 'CARD', 'PEDI', 'OBGY', 'SURG', 'OTAN', 'GENM', 'ORTH', 'ONCO'].includes(deptCode) ||
        /nurs|emerg|icu|cardio|pedi|gyne|obstet|surg|theatre|anesthes|medicine|ortho|onco|trauma|ward|critical|general|care/i.test(deptName)
      );

    case 'PHARMACIST':
      if (['PHAR'].includes(deptCode)) return true;
      return /pharm|drug|dispens|store|inventory|medic/i.test(deptName);

    case 'LAB_TECH':
      if (['PATH', 'LAB', 'BLOD'].includes(deptCode)) return true;
      return /pathol|lab|biochem|hematol|microbio|blood/i.test(deptName);

    case 'RADIOLOGY_STAFF':
      if (['RADI', 'IMAG'].includes(deptCode)) return true;
      return /radio|imag|x-ray|mri|ct|ultrasound/i.test(deptName);

    case 'RECEPTIONIST':
      if (['FRNT', 'RCPT', 'OPD'].includes(deptCode)) return true;
      return /front|recept|patient service|outpatient|opd|admission|help\s*desk|emerg/i.test(deptName);

    case 'BILLING_STAFF':
      if (['BILL', 'ACCT', 'FINA'].includes(deptCode)) return true;
      return /bill|account|finance|cashier|insurance|revenue/i.test(deptName);

    case 'HR_STAFF':
      if (['HUMR', 'HR', 'ADMN'].includes(deptCode)) return true;
      return /human\s*resource|hr|personnel|workforce|admin/i.test(deptName);

    case 'OT_STAFF':
      if (['OTAN', 'SURG'].includes(deptCode)) return true;
      return /theatre|operation|anesthes|surg/i.test(deptName);

    case 'HOSPITAL_ADMIN':
      return true; // Hospital Admin may oversee any department or Hospital Administration

    case 'INSURANCE_STAFF':
      return /bill|account|finance|cashier|insurance/i.test(deptName) || ['BILL', 'ACCT'].includes(deptCode);

    case 'INVENTORY_STAFF':
      return /pharm|inventory|store|supply/i.test(deptName) || ['PHAR'].includes(deptCode);

    case 'BLOOD_BANK_STAFF':
      return /pathol|lab|blood/i.test(deptName) || ['PATH', 'BLOD'].includes(deptCode);

    case 'EMERGENCY_STAFF':
      return /emerg|trauma|casualty|triage/i.test(deptName) || ['EMER'].includes(deptCode);

    default:
      return true;
  }
}

/**
 * Returns default department name for a role given a list of available hospital departments.
 * Complies with Requirements 9, 10, and 11:
 * - If exactly 1 recommended department is available in the hospital: preselects it.
 * - If multiple (> 1) or 0 recommended departments are available: returns '' so user chooses.
 */
function getDefaultDepartmentForRole(role, availableDepartments = []) {
  const normRole = normalizeRoleCode(role);
  const deptList = Array.isArray(availableDepartments) ? availableDepartments : [];
  
  // Extract active departments and their names
  const activeDepts = deptList.filter((d) => d && d.isActive !== false);
  const recommended = activeDepts.filter((d) => isDepartmentRecommendedForRole(normRole, d));

  if (recommended.length === 1) {
    const d = recommended[0];
    return typeof d === 'string' ? d : (d.name || '');
  }

  return '';
}

/**
 * Contextual specialization suggestions for each role
 */
const ROLE_SPECIALIZATIONS = {
  DOCTOR: [
    'General Physician',
    'Cardiologist',
    'Neurologist',
    'Orthopedic Surgeon',
    'Pediatrician',
    'Obstetrician & Gynecologist',
    'Oncologist',
    'Dermatologist',
    'Emergency Physician',
    'General Surgeon',
    'Anesthesiologist',
    'Consultant Physician',
  ],
  NURSE: [
    'Staff Nurse',
    'Senior Staff Nurse',
    'Head Nurse / Nursing Supervisor',
    'ICU Staff Nurse',
    'Emergency & Triage Nurse',
    'Pediatric Nurse',
    'OT Staff Nurse',
    'Clinical Nurse Specialist',
  ],
  PHARMACIST: [
    'Hospital Pharmacist',
    'Clinical Pharmacist',
    'Dispensing Pharmacist',
    'Senior Pharmacist',
    'Chief Pharmacist',
  ],
  LAB_TECH: [
    'Medical Laboratory Technician',
    'Senior Lab Technologist',
    'Clinical Biochemist',
    'Hematology Technologist',
    'Microbiology Technologist',
    'Histotechnologist',
    'Phlebotomist',
    'Lab Supervisor',
  ],
  RADIOLOGY_STAFF: [
    'Radiographer',
    'MRI Technologist',
    'CT Scan Specialist',
    'Ultrasound Sonographer',
    'Senior Radiology Technologist',
    'X-Ray Technician',
  ],
  RECEPTIONIST: [
    'Front Desk Officer',
    'Patient Coordinator',
    'Admissions Clerk',
    'Senior Receptionist',
    'Help Desk Executive',
  ],
  BILLING_STAFF: [
    'Billing Specialist',
    'Hospital Cashier',
    'Patient Accounts Officer',
    'Medical Claims Executive',
    'Senior Billing Officer',
  ],
  HR_STAFF: [
    'HR Executive',
    'Staffing Coordinator',
    'Human Resources Manager',
  ],
  OT_STAFF: [
    'OT Technician',
    'Surgical Technologist',
    'Anesthesia Assistant',
    'Scrub Technician',
  ],
  HOSPITAL_ADMIN: [
    'Hospital Administrator',
    'Medical Superintendent',
    'Operations Director',
    'Chief Administrative Officer',
  ],
  INSURANCE_STAFF: [
    'Insurance Desk Officer',
    'TPA Claims Coordinator',
    'Medical Claims Executive',
    'Pre-Authorization Specialist',
  ],
  INVENTORY_STAFF: [
    'Medical Store Manager',
    'Hospital Inventory Officer',
    'Supply Chain Coordinator',
    'Procurement Assistant',
  ],
  BLOOD_BANK_STAFF: [
    'Blood Bank Officer',
    'Transfusion Specialist',
    'Blood Bank Technician',
    'Donor Coordinator',
  ],
  EMERGENCY_STAFF: [
    'Emergency Medical Technician (EMT)',
    'Triage Officer',
    'Trauma Care Specialist',
    'Emergency Coordinator',
  ],
};

function getSpecializationSuggestionsForRole(role) {
  const normRole = normalizeRoleCode(role);
  return ROLE_SPECIALIZATIONS[normRole] || [];
}

function getSpecializationPlaceholder(role) {
  const normRole = normalizeRoleCode(role);
  switch (normRole) {
    case 'DOCTOR':
      return 'e.g. Cardiologist, Consultant Neurologist';
    case 'NURSE':
      return 'e.g. Staff Nurse, Head Nurse / Nursing Supervisor';
    case 'PHARMACIST':
      return 'e.g. Clinical Pharmacist, Dispensing Pharmacist';
    case 'LAB_TECH':
      return 'e.g. Medical Laboratory Technician, Histotechnologist';
    case 'RADIOLOGY_STAFF':
      return 'e.g. MRI Technologist, Radiographer';
    case 'RECEPTIONIST':
      return 'e.g. Front Desk Officer, Patient Coordinator';
    case 'BILLING_STAFF':
      return 'e.g. Billing Specialist, Hospital Cashier';
    case 'HR_STAFF':
      return 'e.g. HR Executive, Staffing Coordinator';
    case 'OT_STAFF':
      return 'e.g. OT Technician, Surgical Technologist';
    case 'HOSPITAL_ADMIN':
      return 'e.g. Hospital Administrator, Operations Director';
    case 'INSURANCE_STAFF':
      return 'e.g. TPA Claims Coordinator, Insurance Officer';
    case 'INVENTORY_STAFF':
      return 'e.g. Store Manager, Inventory Officer';
    case 'BLOOD_BANK_STAFF':
      return 'e.g. Blood Bank Officer, Transfusion Specialist';
    case 'EMERGENCY_STAFF':
      return 'e.g. Emergency Medical Technician, Triage Officer';
    default:
      return 'e.g. Staff Specialist, Department Officer';
  }
}

module.exports = {
  CANONICAL_STAFF_ROLES,
  STANDARD_DEPARTMENT_TEMPLATES,
  normalizeRoleCode,
  isDepartmentRecommendedForRole,
  isDepartmentCompatibleWithRole,
  getDefaultDepartmentForRole,
  getSpecializationSuggestionsForRole,
  getSpecializationPlaceholder,
};
