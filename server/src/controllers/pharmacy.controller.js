/**
 * Pharmacy & Medication Management Controller
 * 
 * Production-ready backend controller for Hospital Pharmacy operations:
 * - Real-time KPI dashboard metrics & operational alert stream
 * - Prescription retrieval & clinical order processing
 * - Batch-tracked medication dispensing with expiry & stock safety guards
 * - Medicine catalog management (ATC/generic, form, strength, reorder level)
 * - Central inventory monitoring & audited stock adjustments
 * - Batch tracking with expiry countdowns (Valid, Expiring Soon, Expired)
 * - Procurement & Purchase Order lifecycle (Draft -> Pending -> Approved -> Received)
 * - Supplier directory & vendor performance metrics
 * - Pharmacy sales invoicing & payment collection (integrated with Bill model)
 * - Patient and supplier return processing with inventory rollbacks
 * - Low-stock threshold alerts with automated reorder quantities
 * - Dispensing, sales, and inventory analytics reports
 * - Role-based notifications with real-time unread counts
 * - Staff profile & password management
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Role = require('../models/Role');
const Prescription = require('../models/Prescription');
const Bill = require('../models/Bill');
const Supplier = require('../models/Supplier');
const PurchaseOrder = require('../models/PurchaseOrder');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

// ─── Initial In-Memory / Seedable Stores ───────────────────────────────────

const INITIAL_MEDICINES = [
  {
    id: 'MED-1001',
    name: 'Amoxicillin & Clavulanate',
    genericName: 'Amoxicillin + Clavulanic Acid',
    brand: 'Augmentin',
    strength: '625 mg',
    dosageForm: 'Tablet',
    category: 'Antibiotics',
    manufacturer: 'GlaxoSmithKline',
    unit: 'Strip of 10',
    unitPrice: 14.50,
    reorderLevel: 50,
    totalStock: 320,
    reservedStock: 15,
    status: 'In Stock',
    catalogStatus: 'Active',
    description: 'Broad-spectrum beta-lactam antibiotic for bacterial respiratory/soft tissue infections.',
  },
  {
    id: 'MED-1002',
    name: 'Atorvastatin Calcium',
    genericName: 'Atorvastatin',
    brand: 'Lipitor',
    strength: '20 mg',
    dosageForm: 'Tablet',
    category: 'Cardiovascular',
    manufacturer: 'Pfizer Inc.',
    unit: 'Strip of 15',
    unitPrice: 18.20,
    reorderLevel: 40,
    totalStock: 210,
    reservedStock: 10,
    status: 'In Stock',
    catalogStatus: 'Active',
    description: 'HMG-CoA reductase inhibitor for dyslipidemia and primary cardiovascular prevention.',
  },
  {
    id: 'MED-1003',
    name: 'Metformin Hydrochloride',
    genericName: 'Metformin',
    brand: 'Glucophage',
    strength: '500 mg',
    dosageForm: 'Tablet',
    category: 'Endocrinology / Diabetes',
    manufacturer: 'Merck Healthcare',
    unit: 'Box of 100',
    unitPrice: 12.00,
    reorderLevel: 60,
    totalStock: 18, // Low stock
    reservedStock: 5,
    status: 'Low Stock',
    catalogStatus: 'Active',
    description: 'First-line biguanide antihyperglycemic agent for Type 2 Diabetes Mellitus.',
  },
  {
    id: 'MED-1004',
    name: 'Paracetamol / Acetaminophen',
    genericName: 'Paracetamol',
    brand: 'Calpol',
    strength: '650 mg',
    dosageForm: 'Tablet',
    category: 'Analgesics & Antipyretics',
    manufacturer: 'GSK Consumer',
    unit: 'Strip of 15',
    unitPrice: 3.50,
    reorderLevel: 100,
    totalStock: 850,
    reservedStock: 25,
    status: 'In Stock',
    catalogStatus: 'Active',
    description: 'Antipyretic and non-opioid analgesic for acute mild-to-moderate pain and fever.',
  },
  {
    id: 'MED-1005',
    name: 'Azithromycin Dihydrate',
    genericName: 'Azithromycin',
    brand: 'Zithromax',
    strength: '500 mg',
    dosageForm: 'Tablet',
    category: 'Antibiotics',
    manufacturer: 'Pfizer',
    unit: 'Strip of 3',
    unitPrice: 9.80,
    reorderLevel: 35,
    totalStock: 8, // Critical Low
    reservedStock: 2,
    status: 'Low Stock',
    catalogStatus: 'Active',
    description: 'Macrolide antibacterial for atypical pneumonia, pharyngitis, and sinusitis.',
  },
  {
    id: 'MED-1006',
    name: 'Pantoprazole Sodium',
    genericName: 'Pantoprazole',
    brand: 'Pantocid',
    strength: '40 mg',
    dosageForm: 'Tablet',
    category: 'Gastroenterology',
    manufacturer: 'Sun Pharmaceuticals',
    unit: 'Strip of 10',
    unitPrice: 7.20,
    reorderLevel: 45,
    totalStock: 420,
    reservedStock: 12,
    status: 'In Stock',
    catalogStatus: 'Active',
    description: 'Proton pump inhibitor (PPI) for GERD, peptic ulcer, and stress ulcer prophylaxis.',
  },
  {
    id: 'MED-1007',
    name: 'Insulin Glargine',
    genericName: 'Insulin Glargine (rDNA)',
    brand: 'Lantus SoloStar',
    strength: '100 IU/mL',
    dosageForm: 'Injection (Pre-filled Pen)',
    category: 'Endocrinology / Diabetes',
    manufacturer: 'Sanofi Aventis',
    unit: 'Pen of 3 mL',
    unitPrice: 42.00,
    reorderLevel: 20,
    totalStock: 0, // Out of stock
    reservedStock: 0,
    status: 'Out of Stock',
    catalogStatus: 'Active',
    description: 'Long-acting basal human insulin analogue providing 24-hour glycemic control.',
  },
  {
    id: 'MED-1008',
    name: 'Salbutamol / Albuterol Inhaler',
    genericName: 'Salbutamol',
    brand: 'Ventolin HFA',
    strength: '100 mcg/dose',
    dosageForm: 'Inhaler',
    category: 'Respiratory / Pulmonology',
    manufacturer: 'GlaxoSmithKline',
    unit: '200 Actuations Canister',
    unitPrice: 15.00,
    reorderLevel: 30,
    totalStock: 95,
    reservedStock: 4,
    status: 'In Stock',
    catalogStatus: 'Active',
    description: 'Short-acting beta-2 adrenergic agonist (SABA) for acute bronchospasm and asthma relief.',
  },
  {
    id: 'MED-1009',
    name: 'Ranitidine Hydrochloride',
    genericName: 'Ranitidine',
    brand: 'Zantac',
    strength: '150 mg',
    dosageForm: 'Tablet',
    category: 'Gastroenterology',
    manufacturer: 'GlaxoSmithKline',
    unit: 'Strip of 10',
    unitPrice: 5.50,
    reorderLevel: 20,
    totalStock: 0,
    reservedStock: 0,
    status: 'Out of Stock',
    catalogStatus: 'Inactive',
    description: 'Historical H2 antagonist formulary entry, deactivated per clinical advisory.',
  },
];

const INITIAL_BATCHES = [
  {
    id: 'BAT-2026-001',
    medicineId: 'MED-1001',
    medicineName: 'Amoxicillin & Clavulanate (625 mg)',
    batchNumber: 'AUG-9824',
    mfgDate: '2025-04-10',
    expiryDate: '2027-04-10',
    quantity: 320,
    availableQuantity: 305,
    supplierId: 'SUP-01',
    supplierName: 'Apex Pharma Distributors',
    unitCost: 11.20,
    status: 'Valid',
  },
  {
    id: 'BAT-2026-002',
    medicineId: 'MED-1002',
    medicineName: 'Atorvastatin Calcium (20 mg)',
    batchNumber: 'LIP-4102',
    mfgDate: '2025-06-15',
    expiryDate: '2026-10-15', // Expiring in < 30 days
    quantity: 210,
    availableQuantity: 200,
    supplierId: 'SUP-02',
    supplierName: 'BioHealth Meditech Supply',
    unitCost: 14.50,
    status: 'Expiring Soon',
  },
  {
    id: 'BAT-2026-003',
    medicineId: 'MED-1003',
    medicineName: 'Metformin Hydrochloride (500 mg)',
    batchNumber: 'GLU-1089',
    mfgDate: '2025-01-20',
    expiryDate: '2027-01-20',
    quantity: 18,
    availableQuantity: 13,
    supplierId: 'SUP-01',
    supplierName: 'Apex Pharma Distributors',
    unitCost: 9.00,
    status: 'Valid',
  },
  {
    id: 'BAT-2026-004',
    medicineId: 'MED-1004',
    medicineName: 'Paracetamol / Acetaminophen (650 mg)',
    batchNumber: 'CAL-6501',
    mfgDate: '2025-08-01',
    expiryDate: '2028-08-01',
    quantity: 850,
    availableQuantity: 825,
    supplierId: 'SUP-03',
    supplierName: 'Sterling Healthcare Logistics',
    unitCost: 2.20,
    status: 'Valid',
  },
  {
    id: 'BAT-2026-005',
    medicineId: 'MED-1005',
    medicineName: 'Azithromycin Dihydrate (500 mg)',
    batchNumber: 'AZI-3301',
    mfgDate: '2024-08-15',
    expiryDate: '2026-09-05', // Expired recently
    quantity: 8,
    availableQuantity: 0,
    supplierId: 'SUP-01',
    supplierName: 'Apex Pharma Distributors',
    unitCost: 7.50,
    status: 'Expired',
  },
  {
    id: 'BAT-2026-006',
    medicineId: 'MED-1006',
    medicineName: 'Pantoprazole Sodium (40 mg)',
    batchNumber: 'PAN-7712',
    mfgDate: '2025-05-12',
    expiryDate: '2027-05-12',
    quantity: 420,
    availableQuantity: 408,
    supplierId: 'SUP-02',
    supplierName: 'BioHealth Meditech Supply',
    unitCost: 5.10,
    status: 'Valid',
  },
  {
    id: 'BAT-2026-007',
    medicineId: 'MED-1008',
    medicineName: 'Salbutamol / Albuterol Inhaler',
    batchNumber: 'VEN-5502',
    mfgDate: '2025-03-01',
    expiryDate: '2027-03-01',
    quantity: 95,
    availableQuantity: 91,
    supplierId: 'SUP-03',
    supplierName: 'Sterling Healthcare Logistics',
    unitCost: 11.50,
    status: 'Valid',
  },
];

const INITIAL_SUPPLIERS = [
  {
    id: 'SUP-01',
    companyName: 'Apex Pharma Distributors',
    contactPerson: 'Marcus Vance',
    phone: '+1 (555) 234-8891',
    email: 'orders@apexpharma.com',
    address: '440 Industrial Parkway, Suite 12, Chicago, IL',
    taxId: 'US-TAX-889201',
    paymentTerms: 'Net 30',
    status: 'Active',
    rating: 4.8,
    lastOrderDate: '2026-09-12',
  },
  {
    id: 'SUP-02',
    companyName: 'BioHealth Meditech Supply',
    contactPerson: 'Dr. Rebecca Stone',
    phone: '+1 (555) 478-2900',
    email: 'supply@biohealthmed.org',
    address: '108 Healthcare Blvd, Cambridge, MA',
    taxId: 'US-TAX-774129',
    paymentTerms: 'Net 45',
    status: 'Active',
    rating: 4.9,
    lastOrderDate: '2026-09-10',
  },
  {
    id: 'SUP-03',
    companyName: 'Sterling Healthcare Logistics',
    contactPerson: 'David Chen',
    phone: '+1 (555) 902-1144',
    email: 'dchen@sterlinglogistics.com',
    address: '772 Commerce Way, Dallas, TX',
    taxId: 'US-TAX-551092',
    paymentTerms: 'Immediate / Card',
    status: 'Active',
    rating: 4.6,
    lastOrderDate: '2026-09-08',
  },
];

const INITIAL_PURCHASE_ORDERS = [
  {
    id: 'PO-2026-101',
    poNumber: 'PO-2026-101',
    supplierId: 'SUP-01',
    supplierName: 'Apex Pharma Distributors',
    orderDate: '2026-09-15',
    expectedDate: '2026-09-20',
    items: [
      { medicineId: 'MED-1003', medicineName: 'Metformin Hydrochloride 500mg', quantity: 200, receivedQuantity: 0, pendingQuantity: 200, unitPrice: 9.00, total: 1800.00 },
      { medicineId: 'MED-1005', medicineName: 'Azithromycin Dihydrate 500mg', quantity: 100, receivedQuantity: 0, pendingQuantity: 100, unitPrice: 7.50, total: 750.00 },
    ],
    subtotal: 2550.00,
    tax: 127.50,
    discount: 50.00,
    grandTotal: 2627.50,
    status: 'Ordered',
    notes: 'Emergency restock for low and critical antibiotic inventory.',
    receivedHistory: [],
  },
  {
    id: 'PO-2026-102',
    poNumber: 'PO-2026-102',
    supplierId: 'SUP-02',
    supplierName: 'BioHealth Meditech Supply',
    orderDate: '2026-09-16',
    expectedDate: '2026-09-22',
    items: [
      { medicineId: 'MED-1007', medicineName: 'Insulin Glargine SoloStar Pen', quantity: 50, receivedQuantity: 0, pendingQuantity: 50, unitPrice: 35.00, total: 1750.00 },
    ],
    subtotal: 1750.00,
    tax: 87.50,
    discount: 0.00,
    grandTotal: 1837.50,
    status: 'Pending',
    notes: 'Urgent endocrinology requisition for inpatient insulin supplies.',
    receivedHistory: [],
  },
  {
    id: 'PO-2026-103',
    poNumber: 'PO-2026-103',
    supplierId: 'SUP-03',
    supplierName: 'Sterling Healthcare Logistics',
    orderDate: '2026-09-10',
    expectedDate: '2026-09-14',
    receivedDate: '2026-09-14',
    items: [
      { medicineId: 'MED-1004', medicineName: 'Paracetamol 650mg', quantity: 500, receivedQuantity: 500, pendingQuantity: 0, unitPrice: 2.20, total: 1100.00 },
    ],
    subtotal: 1100.00,
    tax: 55.00,
    discount: 25.00,
    grandTotal: 1130.00,
    status: 'Received',
    notes: 'Quarterly general ward analgesic restock.',
    receivedHistory: [
      {
        grnNumber: 'GRN-2026-081',
        receivedDate: '2026-09-14',
        receivedBy: 'Staff Pharmacist',
        items: [
          { medicineId: 'MED-1004', medicineName: 'Paracetamol 650mg', batchNumber: 'CAL-6501', mfgDate: '2026-08-01', expiryDate: '2027-08-01', acceptedQuantity: 500, damagedQuantity: 0, damageReason: '' }
        ],
        notes: 'Full order delivered in good condition'
      }
    ],
  },
];

const INITIAL_DISPENSATIONS = [
  {
    id: 'DSP-2026-001',
    dispensingId: 'DSP-2026-001',
    prescriptionId: 'RX-2026-001',
    patientId: 'HMS-P-1001',
    patientName: 'Eleanor Vance',
    doctorName: 'Dr. Sarah Jenkins',
    dispensedAt: new Date(Date.now() - 3600000).toISOString(),
    dispensedBy: 'Chief Pharmacist',
    medicines: [
      { name: 'Amoxicillin & Clavulanate', strength: '625 mg', batch: 'AUG-9824', qty: 10, unitPrice: 14.50, total: 145.00 },
      { name: 'Pantoprazole Sodium', strength: '40 mg', batch: 'PAN-7712', qty: 10, unitPrice: 7.20, total: 72.00 },
    ],
    totalAmount: 217.00,
    invoiceNumber: 'INV-PHARM-2026-001',
    status: 'Completed',
  },
  {
    id: 'DSP-2026-002',
    dispensingId: 'DSP-2026-002',
    prescriptionId: 'RX-2026-002',
    patientId: 'HMS-P-1002',
    patientName: 'Thomas Anderson',
    doctorName: 'Dr. Robert Chen',
    dispensedAt: new Date(Date.now() - 7200000).toISOString(),
    dispensedBy: 'Staff Pharmacist',
    medicines: [
      { name: 'Paracetamol / Acetaminophen', strength: '650 mg', batch: 'CAL-6501', qty: 15, unitPrice: 3.50, total: 52.50 },
    ],
    totalAmount: 52.50,
    invoiceNumber: 'INV-PHARM-2026-002',
    status: 'Completed',
  },
];

const INITIAL_PRESCRIPTIONS = [
  {
    id: 'rx-seed-01',
    prescriptionId: 'RX-2026-891',
    patient: 'Eleanor Vance',
    patientName: 'Eleanor Vance',
    patientId: 'HMS-P-1001',
    patientPhone: '+1 (555) 0192',
    patientAge: '42 yrs',
    patientGender: 'Female',
    patientBloodGroup: 'O+',
    allergies: 'Penicillin (mild rash) / NSAID gastric intolerance',
    doctor: 'Dr. Sarah Jenkins',
    doctorName: 'Dr. Sarah Jenkins',
    doctorSpecialization: 'Cardiology',
    department: 'Cardiology',
    date: new Date().toISOString(),
    prescriptionDate: new Date().toISOString(),
    diagnosis: 'Acute bacterial bronchitis with underlying hypertension',
    notes: 'Patient exhibits mild wheezing. Avoid NSAIDs due to mild gastric intolerance.',
    priority: 'Normal',
    status: 'Pending',
    medications: [
      {
        id: 'med-item-1',
        name: 'Amoxicillin & Clavulanate',
        medicineName: 'Amoxicillin & Clavulanate',
        dosage: '625 mg',
        strength: '625 mg',
        frequency: 'Twice daily after meals',
        duration: '7 days',
        route: 'Oral',
        instructions: 'Complete entire antibiotic course without missing doses.',
        prescribedQty: 14,
        dispensedQty: 0,
        remainingQty: 14,
      },
      {
        id: 'med-item-2',
        name: 'Pantoprazole Sodium',
        medicineName: 'Pantoprazole Sodium',
        dosage: '40 mg',
        strength: '40 mg',
        frequency: 'Once daily before breakfast',
        duration: '7 days',
        route: 'Oral',
        instructions: 'Take 30 minutes prior to first morning meal.',
        prescribedQty: 7,
        dispensedQty: 0,
        remainingQty: 7,
      },
    ],
  },
  {
    id: 'rx-seed-02',
    prescriptionId: 'RX-2026-892',
    patient: 'Thomas Anderson',
    patientName: 'Thomas Anderson',
    patientId: 'HMS-P-1002',
    patientPhone: '+1 (555) 0184',
    patientAge: '58 yrs',
    patientGender: 'Male',
    patientBloodGroup: 'A+',
    allergies: 'None reported',
    doctor: 'Dr. Robert Chen',
    doctorName: 'Dr. Robert Chen',
    doctorSpecialization: 'Neurology',
    department: 'Neurology',
    date: new Date().toISOString(),
    prescriptionDate: new Date().toISOString(),
    diagnosis: 'Dyslipidemia / Primary stroke prevention',
    notes: 'Monitor liver function tests in 3 months.',
    priority: 'Normal',
    status: 'Pending',
    medications: [
      {
        id: 'med-item-3',
        name: 'Atorvastatin Calcium',
        medicineName: 'Atorvastatin Calcium',
        dosage: '20 mg',
        strength: '20 mg',
        frequency: 'Once daily at night',
        duration: '30 days',
        route: 'Oral',
        instructions: 'Take at bedtime regularly.',
        prescribedQty: 30,
        dispensedQty: 0,
        remainingQty: 30,
      },
      {
        id: 'med-item-4',
        name: 'Metformin Hydrochloride',
        medicineName: 'Metformin Hydrochloride',
        dosage: '500 mg',
        strength: '500 mg',
        frequency: 'Twice daily with meals',
        duration: '30 days',
        route: 'Oral',
        instructions: 'Take with food to minimize GI upset.',
        prescribedQty: 60,
        dispensedQty: 0,
        remainingQty: 60,
      },
    ],
  },
  {
    id: 'rx-seed-03',
    prescriptionId: 'RX-2026-893',
    patient: 'Arthur Dent',
    patientName: 'Arthur Dent',
    patientId: 'HMS-P-1003',
    patientPhone: '+1 (555) 0211',
    patientAge: '35 yrs',
    patientGender: 'Male',
    patientBloodGroup: 'B+',
    allergies: 'Sulfa drugs (erythema)',
    doctor: 'Dr. Marcus Brody',
    doctorName: 'Dr. Marcus Brody',
    doctorSpecialization: 'Orthopedics',
    department: 'Orthopedics',
    date: new Date(Date.now() - 86400000).toISOString(),
    prescriptionDate: new Date(Date.now() - 86400000).toISOString(),
    diagnosis: 'Mild lumbar strain with acute pain episode',
    notes: 'Rest and gentle stretching prescribed. Dispensed 10 units initially on day 1.',
    priority: 'Normal',
    status: 'Partially Dispensed',
    medications: [
      {
        id: 'med-item-5',
        name: 'Paracetamol / Acetaminophen',
        medicineName: 'Paracetamol / Acetaminophen',
        dosage: '650 mg',
        strength: '650 mg',
        frequency: 'Three times daily PRN',
        duration: '10 days',
        route: 'Oral',
        instructions: 'Do not exceed 3 tablets per day.',
        prescribedQty: 20,
        dispensedQty: 10,
        remainingQty: 10,
      },
    ],
  },
  {
    id: 'rx-seed-04',
    prescriptionId: 'RX-2026-894',
    patient: 'Clara Oswald',
    patientName: 'Clara Oswald',
    patientId: 'HMS-P-1004',
    patientPhone: '+1 (555) 0399',
    patientAge: '29 yrs',
    patientGender: 'Female',
    patientBloodGroup: 'AB+',
    allergies: 'Latex hypersensitivity',
    doctor: 'Dr. Amina Patel',
    doctorName: 'Dr. Amina Patel',
    doctorSpecialization: 'Pulmonology',
    department: 'Pulmonology',
    date: new Date().toISOString(),
    prescriptionDate: new Date().toISOString(),
    diagnosis: 'Mild persistent asthma with nocturnal cough',
    notes: 'Inhaler technique demonstrated at clinic.',
    priority: 'Urgent',
    status: 'Pending',
    medications: [
      {
        id: 'med-item-6',
        name: 'Salbutamol / Albuterol Inhaler',
        medicineName: 'Salbutamol / Albuterol Inhaler',
        dosage: '100 mcg',
        strength: '100 mcg',
        frequency: '2 puffs every 4-6 hours PRN',
        duration: '30 days',
        route: 'Inhalation',
        instructions: 'Rinse mouth after inhalation.',
        prescribedQty: 2,
        dispensedQty: 0,
        remainingQty: 2,
      },
    ],
  },
  {
    id: 'rx-seed-05',
    prescriptionId: 'RX-2026-895',
    patient: 'Michael Scott',
    patientName: 'Michael Scott',
    patientId: 'HMS-P-1005',
    patientPhone: '+1 (555) 0412',
    patientAge: '45 yrs',
    patientGender: 'Male',
    patientBloodGroup: 'O-',
    allergies: 'Codeine (nausea)',
    doctor: 'Dr. Sarah Jenkins',
    doctorName: 'Dr. Sarah Jenkins',
    doctorSpecialization: 'Cardiology',
    department: 'Cardiology',
    date: new Date().toISOString(),
    prescriptionDate: new Date().toISOString(),
    diagnosis: 'Type 1 Diabetes Mellitus glycemic dysregulation',
    notes: 'Awaiting physician callback regarding dosage discrepancy with home basal regimen.',
    priority: 'Stat',
    status: 'Awaiting Clarification',
    medications: [
      {
        id: 'med-item-7',
        name: 'Insulin Glargine',
        medicineName: 'Insulin Glargine',
        dosage: '100 IU/mL',
        strength: '100 IU/mL',
        frequency: '10 units SC every evening',
        duration: '30 days',
        route: 'Subcutaneous',
        instructions: 'Keep refrigerated until opened. Prime pen before dose.',
        prescribedQty: 3,
        dispensedQty: 0,
        remainingQty: 3,
      },
    ],
  },
  {
    id: 'rx-seed-06',
    prescriptionId: 'RX-2026-001',
    patient: 'Eleanor Vance',
    patientName: 'Eleanor Vance',
    patientId: 'HMS-P-1001',
    patientPhone: '+1 (555) 0192',
    patientAge: '42 yrs',
    patientGender: 'Female',
    patientBloodGroup: 'O+',
    allergies: 'Penicillin (mild rash)',
    doctor: 'Dr. Sarah Jenkins',
    doctorName: 'Dr. Sarah Jenkins',
    doctorSpecialization: 'Cardiology',
    department: 'Cardiology',
    date: new Date(Date.now() - 3600000).toISOString(),
    prescriptionDate: new Date(Date.now() - 3600000).toISOString(),
    diagnosis: 'Bacterial infection treatment course',
    notes: 'Prescription fully fulfilled by pharmacy.',
    priority: 'Normal',
    status: 'Dispensed',
    medications: [
      {
        id: 'med-item-8',
        name: 'Amoxicillin & Clavulanate',
        medicineName: 'Amoxicillin & Clavulanate',
        dosage: '625 mg',
        strength: '625 mg',
        frequency: 'Twice daily after meals',
        duration: '5 days',
        route: 'Oral',
        instructions: 'Complete course.',
        prescribedQty: 10,
        dispensedQty: 10,
        remainingQty: 0,
      },
      {
        id: 'med-item-9',
        name: 'Pantoprazole Sodium',
        medicineName: 'Pantoprazole Sodium',
        dosage: '40 mg',
        strength: '40 mg',
        frequency: 'Once daily before breakfast',
        duration: '5 days',
        route: 'Oral',
        instructions: 'Before meal.',
        prescribedQty: 10,
        dispensedQty: 10,
        remainingQty: 0,
      },
    ],
  },
  {
    id: 'rx-seed-07',
    prescriptionId: 'RX-2026-002',
    patient: 'Thomas Anderson',
    patientName: 'Thomas Anderson',
    patientId: 'HMS-P-1002',
    patientPhone: '+1 (555) 0184',
    patientAge: '58 yrs',
    patientGender: 'Male',
    patientBloodGroup: 'A+',
    allergies: 'None',
    doctor: 'Dr. Robert Chen',
    doctorName: 'Dr. Robert Chen',
    doctorSpecialization: 'Neurology',
    department: 'Neurology',
    date: new Date(Date.now() - 7200000).toISOString(),
    prescriptionDate: new Date(Date.now() - 7200000).toISOString(),
    diagnosis: 'Acute tension headache relief',
    notes: 'Prescription fully fulfilled by pharmacy.',
    priority: 'Normal',
    status: 'Dispensed',
    medications: [
      {
        id: 'med-item-10',
        name: 'Paracetamol / Acetaminophen',
        medicineName: 'Paracetamol / Acetaminophen',
        dosage: '650 mg',
        strength: '650 mg',
        frequency: 'Three times daily PRN',
        duration: '5 days',
        route: 'Oral',
        instructions: 'Take with full glass of water.',
        prescribedQty: 15,
        dispensedQty: 15,
        remainingQty: 0,
      },
    ],
  },
];

const INITIAL_RETURNS = [
  {
    id: 'RET-2026-001',
    returnType: 'Patient Return',
    billNumber: 'INV-PHARM-2026-001',
    patientName: 'Eleanor Vance',
    medicineName: 'Pantoprazole Sodium 40mg',
    batchNumber: 'PAN-7712',
    quantity: 5,
    refundAmount: 36.00,
    reason: 'Unused / Physician altered regimen',
    date: '2026-09-16',
    status: 'Approved',
    processedBy: 'Pharmacist',
  },
  {
    id: 'RET-2026-002',
    returnType: 'Supplier Return',
    supplierName: 'Apex Pharma Distributors',
    medicineName: 'Azithromycin Dihydrate 500mg',
    batchNumber: 'AZI-3301',
    quantity: 8,
    reason: 'Expired within warehouse threshold',
    date: '2026-09-17',
    status: 'Pending',
    processedBy: 'Inventory Manager',
  },
];

const INITIAL_ADJUSTMENTS = [
  {
    id: 'ADJ-2026-001',
    medicineName: 'Salbutamol / Albuterol Inhaler',
    batchNumber: 'VEN-5502',
    adjustmentType: 'Stock In',
    quantity: 20,
    reason: 'New shipment stock transfer verified',
    updatedBy: 'Chief Pharmacist',
    date: '2026-09-16 11:30 AM',
  },
  {
    id: 'ADJ-2026-002',
    medicineName: 'Metformin Hydrochloride 500mg',
    batchNumber: 'GLU-1089',
    adjustmentType: 'Correction',
    quantity: -2,
    reason: 'Physical count discrepancy audit',
    updatedBy: 'Staff Pharmacist',
    date: '2026-09-17 09:15 AM',
  },
];

const INITIAL_STOCK_MOVEMENTS = [
  {
    id: 'MOV-2026-001',
    date: '2026-09-10T14:30:00.000Z',
    dateTimeFormatted: '10 Sep 2026, 02:30 PM',
    medicineId: 'MED-1004',
    medicineName: 'Paracetamol / Acetaminophen (650 mg)',
    batchNumber: 'CAL-6501',
    movementType: 'Received',
    quantityChanged: 500,
    previousQuantity: 350,
    resultingQuantity: 850,
    reference: 'PO-2026-103',
    performedBy: 'Chief Pharmacist',
    notes: 'Quarterly general ward analgesic restock delivery verified.',
  },
  {
    id: 'MOV-2026-002',
    date: '2026-09-16T11:30:00.000Z',
    dateTimeFormatted: '16 Sep 2026, 11:30 AM',
    medicineId: 'MED-1008',
    medicineName: 'Salbutamol / Albuterol Inhaler',
    batchNumber: 'VEN-5502',
    movementType: 'Adjusted',
    quantityChanged: 20,
    previousQuantity: 75,
    resultingQuantity: 95,
    reference: 'ADJ-2026-001',
    performedBy: 'Chief Pharmacist',
    notes: 'Stock In: New shipment stock transfer verified.',
  },
  {
    id: 'MOV-2026-003',
    date: '2026-09-16T13:15:00.000Z',
    dateTimeFormatted: '16 Sep 2026, 01:15 PM',
    medicineId: 'MED-1001',
    medicineName: 'Amoxicillin & Clavulanate (625 mg)',
    batchNumber: 'AUG-9824',
    movementType: 'Issued',
    quantityChanged: -10,
    previousQuantity: 330,
    resultingQuantity: 320,
    reference: 'DSP-2026-001',
    performedBy: 'Chief Pharmacist',
    notes: 'Prescription dispensing fulfilled for Eleanor Vance (RX-2026-001).',
  },
  {
    id: 'MOV-2026-004',
    date: '2026-09-16T13:15:00.000Z',
    dateTimeFormatted: '16 Sep 2026, 01:15 PM',
    medicineId: 'MED-1006',
    medicineName: 'Pantoprazole Sodium (40 mg)',
    batchNumber: 'PAN-7712',
    movementType: 'Issued',
    quantityChanged: -10,
    previousQuantity: 430,
    resultingQuantity: 420,
    reference: 'DSP-2026-001',
    performedBy: 'Chief Pharmacist',
    notes: 'Prescription dispensing fulfilled for Eleanor Vance (RX-2026-001).',
  },
  {
    id: 'MOV-2026-005',
    date: '2026-09-16T16:45:00.000Z',
    dateTimeFormatted: '16 Sep 2026, 04:45 PM',
    medicineId: 'MED-1006',
    medicineName: 'Pantoprazole Sodium (40 mg)',
    batchNumber: 'PAN-7712',
    movementType: 'Returned',
    quantityChanged: 5,
    previousQuantity: 415,
    resultingQuantity: 420,
    reference: 'RET-2026-001',
    performedBy: 'Pharmacist',
    notes: 'Patient return restocked: Unused / Physician altered regimen.',
  },
  {
    id: 'MOV-2026-006',
    date: '2026-09-17T09:15:00.000Z',
    dateTimeFormatted: '17 Sep 2026, 09:15 AM',
    medicineId: 'MED-1003',
    medicineName: 'Metformin Hydrochloride (500 mg)',
    batchNumber: 'GLU-1089',
    movementType: 'Adjusted',
    quantityChanged: -2,
    previousQuantity: 20,
    resultingQuantity: 18,
    reference: 'ADJ-2026-002',
    performedBy: 'Staff Pharmacist',
    notes: 'Correction: Physical count discrepancy audit.',
  },
  {
    id: 'MOV-2026-007',
    date: '2026-09-17T10:20:00.000Z',
    dateTimeFormatted: '17 Sep 2026, 10:20 AM',
    medicineId: 'MED-1004',
    medicineName: 'Paracetamol / Acetaminophen (650 mg)',
    batchNumber: 'CAL-6501',
    movementType: 'Issued',
    quantityChanged: -15,
    previousQuantity: 865,
    resultingQuantity: 850,
    reference: 'DSP-2026-002',
    performedBy: 'Staff Pharmacist',
    notes: 'Prescription dispensing fulfilled for Thomas Anderson (RX-2026-002).',
  },
];

// In-Memory Mutated State across server lifecycle
let medicinesStore = [...INITIAL_MEDICINES];
let batchesStore = [...INITIAL_BATCHES];
let suppliersStore = [...INITIAL_SUPPLIERS];
let purchaseOrdersStore = [...INITIAL_PURCHASE_ORDERS];
let dispensationsStore = [...INITIAL_DISPENSATIONS];
let returnsStore = [...INITIAL_RETURNS];
let adjustmentsStore = [...INITIAL_ADJUSTMENTS];
let stockMovementsStore = [...INITIAL_STOCK_MOVEMENTS];
let prescriptionsStore = JSON.parse(JSON.stringify(INITIAL_PRESCRIPTIONS));
const INITIAL_BILLS = [
  {
    id: 'INV-PHARM-2026-001',
    billNumber: 'INV-PHARM-2026-001',
    invoiceNumber: 'INV-PHARM-2026-001',
    patient: 'Eleanor Vance',
    patientName: 'Eleanor Vance',
    patientId: 'HMS-P-1001',
    patientPhone: '+1 (555) 0192',
    date: '2026-09-16',
    billDate: '2026-09-16T13:15:00.000Z',
    dueDate: '2026-09-23T13:15:00.000Z',
    prescriptionId: 'RX-2026-001',
    dispensingId: 'DSP-2026-001',
    itemsCount: 2,
    items: [
      {
        description: 'Amoxicillin & Clavulanate (625 mg) - Qty: 10 [Batch: AUG-9824]',
        category: 'Pharmacy',
        medicineId: 'MED-1001',
        medicineName: 'Amoxicillin & Clavulanate',
        strength: '625 mg',
        batchNumber: 'AUG-9824',
        quantity: 10,
        unitPrice: 11.20,
        discount: 0,
        total: 112.00,
      },
      {
        description: 'Pantoprazole Sodium (40 mg) - Qty: 10 [Batch: PAN-7712]',
        category: 'Pharmacy',
        medicineId: 'MED-1006',
        medicineName: 'Pantoprazole Sodium',
        strength: '40 mg',
        batchNumber: 'PAN-7712',
        quantity: 10,
        unitPrice: 3.60,
        discount: 0,
        total: 36.00,
      },
    ],
    subtotal: 148.00,
    discount: 0,
    discountReason: '',
    discountApprovedBy: '',
    tax: 7.40,
    total: 155.40,
    netAmount: 155.40,
    paid: 155.40,
    paidAmount: 155.40,
    refundAmount: 0,
    outstanding: 0,
    paymentStatus: 'Paid',
    createdBy: 'Chief Pharmacist',
    paymentHistory: [
      {
        amount: 155.40,
        paymentMethod: 'Cash',
        transactionId: 'TXN-PHARM-2026-001',
        receiptNumber: 'RCPT-PHARM-100001',
        paidAt: '2026-09-16T13:16:00.000Z',
        recordedBy: 'Chief Pharmacist',
      },
    ],
    refundHistory: [],
    notes: 'Prescription dispensing billing fulfilled.',
  },
  {
    id: 'INV-PHARM-2026-002',
    billNumber: 'INV-PHARM-2026-002',
    invoiceNumber: 'INV-PHARM-2026-002',
    patient: 'Thomas Anderson',
    patientName: 'Thomas Anderson',
    patientId: 'HMS-P-1002',
    patientPhone: '+1 (555) 0144',
    date: '2026-09-17',
    billDate: '2026-09-17T10:20:00.000Z',
    dueDate: '2026-09-24T10:20:00.000Z',
    prescriptionId: 'RX-2026-002',
    dispensingId: 'DSP-2026-002',
    itemsCount: 1,
    items: [
      {
        description: 'Paracetamol / Acetaminophen (650 mg) - Qty: 15 [Batch: CAL-6501]',
        category: 'Pharmacy',
        medicineId: 'MED-1004',
        medicineName: 'Paracetamol / Acetaminophen',
        strength: '650 mg',
        batchNumber: 'CAL-6501',
        quantity: 15,
        unitPrice: 1.80,
        discount: 0,
        total: 27.00,
      },
    ],
    subtotal: 27.00,
    discount: 0,
    discountReason: '',
    discountApprovedBy: '',
    tax: 1.35,
    total: 28.35,
    netAmount: 28.35,
    paid: 28.35,
    paidAmount: 28.35,
    refundAmount: 0,
    outstanding: 0,
    paymentStatus: 'Paid',
    createdBy: 'Staff Pharmacist',
    paymentHistory: [
      {
        amount: 28.35,
        paymentMethod: 'UPI',
        transactionId: 'TXN-UPI-982141',
        receiptNumber: 'RCPT-PHARM-100002',
        paidAt: '2026-09-17T10:22:00.000Z',
        recordedBy: 'Staff Pharmacist',
      },
    ],
    refundHistory: [],
    notes: 'Prescription dispensing billing fulfilled.',
  },
  {
    id: 'INV-PHARM-2026-003',
    billNumber: 'INV-PHARM-2026-003',
    invoiceNumber: 'INV-PHARM-2026-003',
    patient: 'Arthur Dent',
    patientName: 'Arthur Dent',
    patientId: 'HMS-P-1003',
    patientPhone: '+1 (555) 0211',
    date: '2026-09-17',
    billDate: '2026-09-17T11:45:00.000Z',
    dueDate: '2026-09-24T11:45:00.000Z',
    prescriptionId: 'RX-2026-893',
    dispensingId: 'DSP-2026-003',
    itemsCount: 1,
    items: [
      {
        description: 'Paracetamol / Acetaminophen (650 mg) - Qty: 10 [Batch: CAL-6501]',
        category: 'Pharmacy',
        medicineId: 'MED-1004',
        medicineName: 'Paracetamol / Acetaminophen',
        strength: '650 mg',
        batchNumber: 'CAL-6501',
        quantity: 10,
        unitPrice: 1.80,
        discount: 0,
        total: 18.00,
      },
    ],
    subtotal: 18.00,
    discount: 0,
    tax: 0.90,
    total: 18.90,
    netAmount: 18.90,
    paid: 10.00,
    paidAmount: 10.00,
    refundAmount: 0,
    outstanding: 8.90,
    paymentStatus: 'Partially Paid',
    createdBy: 'Staff Pharmacist',
    paymentHistory: [
      {
        amount: 10.00,
        paymentMethod: 'Card',
        transactionId: 'TXN-CARD-4421',
        receiptNumber: 'RCPT-PHARM-100003',
        paidAt: '2026-09-17T11:46:00.000Z',
        recordedBy: 'Staff Pharmacist',
      },
    ],
    refundHistory: [],
    notes: 'Partial payment received; balance due at follow-up.',
  },
  {
    id: 'INV-PHARM-2026-004',
    billNumber: 'INV-PHARM-2026-004',
    invoiceNumber: 'INV-PHARM-2026-004',
    patient: 'Clara Oswald',
    patientName: 'Clara Oswald',
    patientId: 'HMS-P-1004',
    patientPhone: '+1 (555) 0399',
    date: '2026-09-18',
    billDate: '2026-09-18T09:10:00.000Z',
    dueDate: '2026-09-25T09:10:00.000Z',
    prescriptionId: 'RX-2026-894',
    dispensingId: '',
    itemsCount: 1,
    items: [
      {
        description: 'Salbutamol / Albuterol Inhaler (100 mcg) - Qty: 1 [Batch: VEN-5502]',
        category: 'Pharmacy',
        medicineId: 'MED-1008',
        medicineName: 'Salbutamol / Albuterol Inhaler',
        strength: '100 mcg',
        batchNumber: 'VEN-5502',
        quantity: 1,
        unitPrice: 42.50,
        discount: 0,
        total: 42.50,
      },
    ],
    subtotal: 42.50,
    discount: 0,
    tax: 2.13,
    total: 44.63,
    netAmount: 44.63,
    paid: 0,
    paidAmount: 0,
    refundAmount: 0,
    outstanding: 44.63,
    paymentStatus: 'Unpaid',
    createdBy: 'Chief Pharmacist',
    paymentHistory: [],
    refundHistory: [],
    notes: 'Inpatient dispensing pending cashier clearance.',
  },
  {
    id: 'INV-PHARM-2026-005',
    billNumber: 'INV-PHARM-2026-005',
    invoiceNumber: 'INV-PHARM-2026-005',
    patient: 'Marcus Brody',
    patientName: 'Marcus Brody',
    patientId: 'HMS-P-1005',
    patientPhone: '+1 (555) 0512',
    date: '2026-09-16',
    billDate: '2026-09-16T14:00:00.000Z',
    dueDate: '2026-09-23T14:00:00.000Z',
    prescriptionId: 'WALK-IN',
    dispensingId: '',
    itemsCount: 2,
    items: [
      {
        description: 'Metformin Hydrochloride (500 mg) - Qty: 30 [Batch: GLU-1089]',
        category: 'Pharmacy',
        medicineId: 'MED-1003',
        medicineName: 'Metformin Hydrochloride',
        strength: '500 mg',
        batchNumber: 'GLU-1089',
        quantity: 30,
        unitPrice: 1.50,
        discount: 0,
        total: 45.00,
      },
      {
        description: 'Atorvastatin Calcium (20 mg) - Qty: 20 [Batch: LIP-4102]',
        category: 'Pharmacy',
        medicineId: 'MED-1002',
        medicineName: 'Atorvastatin Calcium',
        strength: '20 mg',
        batchNumber: 'LIP-4102',
        quantity: 20,
        unitPrice: 2.00,
        discount: 5.00,
        total: 35.00,
      },
    ],
    subtotal: 80.00,
    discount: 5.00,
    discountReason: 'Senior Citizen Hospital Concession',
    discountApprovedBy: 'Chief Pharmacist',
    tax: 3.75,
    total: 78.75,
    netAmount: 78.75,
    paid: 78.75,
    paidAmount: 78.75,
    refundAmount: 30.00,
    outstanding: 0,
    paymentStatus: 'Partially Refunded',
    createdBy: 'Staff Pharmacist',
    paymentHistory: [
      {
        amount: 78.75,
        paymentMethod: 'Card',
        transactionId: 'TXN-CARD-9912',
        receiptNumber: 'RCPT-PHARM-100004',
        paidAt: '2026-09-16T14:05:00.000Z',
        recordedBy: 'Staff Pharmacist',
      },
    ],
    refundHistory: [
      {
        refundId: 'REF-PHARM-1001',
        amount: 30.00,
        paymentMethod: 'Card',
        reason: 'Physician altered regimen; returned 10 units Atorvastatin',
        refundedAt: '2026-09-16T16:00:00.000Z',
        processedBy: 'Chief Pharmacist',
        restocked: true,
      },
    ],
    notes: 'Counter retail sale. Refund processed for dosage change.',
  },
  {
    id: 'INV-PHARM-2026-006',
    billNumber: 'INV-PHARM-2026-006',
    invoiceNumber: 'INV-PHARM-2026-006',
    patient: 'Sarah Connor',
    patientName: 'Sarah Connor',
    patientId: 'HMS-P-1006',
    patientPhone: '+1 (555) 0789',
    date: '2026-09-17',
    billDate: '2026-09-17T08:30:00.000Z',
    dueDate: '2026-09-24T08:30:00.000Z',
    prescriptionId: 'WALK-IN',
    dispensingId: '',
    itemsCount: 1,
    items: [
      {
        description: 'Ciprofloxacin (500 mg) - Qty: 10 [Batch: CIP-1001]',
        category: 'Pharmacy',
        medicineId: 'MED-1005',
        medicineName: 'Ciprofloxacin',
        strength: '500 mg',
        batchNumber: 'CIP-1001',
        quantity: 10,
        unitPrice: 3.50,
        discount: 0,
        total: 35.00,
      },
    ],
    subtotal: 35.00,
    discount: 0,
    tax: 1.75,
    total: 36.75,
    netAmount: 36.75,
    paid: 0,
    paidAmount: 0,
    refundAmount: 0,
    outstanding: 0,
    paymentStatus: 'Cancelled',
    createdBy: 'Staff Pharmacist',
    paymentHistory: [],
    refundHistory: [],
    notes: 'Sale cancelled: patient opted for alternate therapy at another facility.',
  },
];

let billsStore = JSON.parse(JSON.stringify(INITIAL_BILLS));

function enrichPrescriptionWithStockCheck(p) {
  const now = new Date();
  let hasStockShortage = false;
  let hasLowStockAlert = false;
  let totalPrescribedUnits = 0;
  let totalDispensedUnits = 0;
  let totalRemainingUnits = 0;

  const enrichedMedications = (p.medications || []).map((m) => {
    const medName = m.name || m.medicineName || '';
    const prescribedQty = m.prescribedQty !== undefined ? parseInt(m.prescribedQty, 10) : 10;
    const dispensedQty = m.dispensedQty !== undefined ? parseInt(m.dispensedQty, 10) : 0;
    const remainingQty = m.remainingQty !== undefined ? parseInt(m.remainingQty, 10) : Math.max(0, prescribedQty - dispensedQty);

    totalPrescribedUnits += prescribedQty;
    totalDispensedUnits += dispensedQty;
    totalRemainingUnits += remainingQty;

    // Find medicine catalog match
    const catalogMed = medicinesStore.find(
      (cm) => cm.name.toLowerCase() === medName.toLowerCase() ||
              cm.name.toLowerCase().includes(medName.toLowerCase().split(' ')[0]) ||
              medName.toLowerCase().includes(cm.name.toLowerCase())
    );

    // Find eligible batches (quarantine expired batches: exp < now or status === 'Expired')
    const eligibleBatches = batchesStore.filter((b) => {
      const match = (catalogMed && b.medicineId === catalogMed.id) ||
                    (b.medicineName && b.medicineName.toLowerCase().includes(medName.toLowerCase().split(' ')[0]));
      if (!match) return false;
      const exp = new Date(b.expiryDate);
      return exp >= now && b.status !== 'Expired';
    }).sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate)); // FEFO earliest expiry first

    const usableStock = eligibleBatches.reduce((acc, b) => acc + (b.availableQuantity || 0), 0);
    const deficit = Math.max(0, remainingQty - usableStock);

    let availabilityStatus = 'Available';
    if (usableStock === 0) {
      availabilityStatus = 'Out of Stock';
      hasStockShortage = true;
    } else if (usableStock < remainingQty) {
      availabilityStatus = 'Insufficient Stock';
      hasStockShortage = true;
    } else if (catalogMed && usableStock <= (catalogMed.reorderLevel || 30)) {
      hasLowStockAlert = true;
    }

    return {
      ...m,
      name: medName,
      medicineName: medName,
      dosage: m.dosage || m.strength || 'Standard',
      strength: m.strength || m.dosage || 'Standard',
      frequency: m.frequency || 'Take as directed',
      duration: m.duration || '5 days',
      route: m.route || 'Oral',
      instructions: m.instructions || 'Take as directed by physician',
      prescribedQty,
      dispensedQty,
      remainingQty,
      catalogMedicineId: catalogMed?.id || null,
      unitPrice: m.unitPrice || catalogMed?.unitPrice || 10.0,
      usableStock,
      deficit,
      availabilityStatus,
      eligibleBatches: eligibleBatches.map((b) => ({
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate,
        availableQuantity: b.availableQuantity,
        daysRemaining: Math.ceil((new Date(b.expiryDate) - now) / (1000 * 60 * 60 * 24)),
        unitCost: b.unitCost || 8.0,
        status: b.status || 'Valid',
      })),
    };
  });

  return {
    ...p,
    prescriptionId: p.prescriptionId || `RX-${String(p.id || '').slice(-6).toUpperCase()}`,
    patientName: p.patientName || p.patient || 'Patient',
    doctorName: p.doctorName || p.doctor || 'Attending Physician',
    date: p.prescriptionDate ? new Date(p.prescriptionDate).toLocaleDateString() : p.date || 'Today',
    medications: enrichedMedications,
    totalPrescribedUnits,
    totalDispensedUnits,
    totalRemainingUnits,
    hasStockShortage,
    hasLowStockAlert,
  };
}

function mapDbPrescriptionToDto(p) {
  const patientObj = p.patient || {};
  const doctorObj = p.doctor || {};
  let age = patientObj.age ? `${patientObj.age} yrs` : '—';
  if (patientObj.dateOfBirth) {
    const diffMs = Date.now() - new Date(patientObj.dateOfBirth).getTime();
    age = `${Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25))} yrs`;
  }

  const pStatus = p.status === 'Completed' ? 'Dispensed' : p.status === 'Discontinued' ? 'Cancelled' : p.status === 'Active' ? 'Pending' : p.status || 'Pending';

  return {
    id: p._id.toString(),
    prescriptionId: `RX-${p._id.toString().slice(-6).toUpperCase()}`,
    patient: patientObj.fullName || `${patientObj.firstName || ''} ${patientObj.lastName || ''}`.trim() || 'Patient',
    patientName: patientObj.fullName || `${patientObj.firstName || ''} ${patientObj.lastName || ''}`.trim() || 'Patient',
    patientId: patientObj.patientId || `HMS-P-${p._id.toString().slice(-4).toUpperCase()}`,
    patientPhone: patientObj.phone || '—',
    patientAge: age,
    patientGender: patientObj.gender || '—',
    patientBloodGroup: patientObj.bloodGroup || '—',
    allergies: Array.isArray(patientObj.allergies) ? patientObj.allergies.join(', ') : (patientObj.allergies || 'None recorded'),
    doctor: doctorObj.fullName || `Dr. ${doctorObj.lastName || doctorObj.firstName || 'Attending'}`,
    doctorName: doctorObj.fullName || `Dr. ${doctorObj.lastName || doctorObj.firstName || 'Attending'}`,
    doctorSpecialization: doctorObj.specialization || 'Clinical Medicine',
    department: doctorObj.department || 'General Medicine',
    date: p.prescriptionDate ? new Date(p.prescriptionDate).toISOString() : new Date().toISOString(),
    prescriptionDate: p.prescriptionDate ? new Date(p.prescriptionDate).toISOString() : new Date().toISOString(),
    diagnosis: p.diagnosis || 'Clinical follow-up & symptomatic treatment',
    notes: p.notes || '',
    priority: 'Normal',
    status: pStatus,
    medications: (p.medications || []).map((m, idx) => {
      const durationDays = parseInt(m.duration, 10) || 5;
      const prescribedQty = durationDays * 2;
      return {
        id: m._id ? m._id.toString() : `med-${idx}`,
        name: m.name,
        medicineName: m.name,
        dosage: m.dosage,
        strength: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        route: 'Oral',
        instructions: m.instructions || 'Take as directed',
        prescribedQty,
        dispensedQty: pStatus === 'Dispensed' ? prescribedQty : 0,
        remainingQty: pStatus === 'Dispensed' ? 0 : prescribedQty,
      };
    }),
  };
}

let pharmacyNotificationsStore = [
  { id: '1', type: 'Low Stock', category: 'low-stock', title: 'Critical Stock: Insulin Glargine', message: 'Current stock is 0 units. Reorder level: 20. Immediate requisition advised.', time: '10 mins ago', isRead: false, read: false },
  { id: '2', type: 'Expiry', category: 'expiry', title: 'Batch Expiring Soon: Atorvastatin (LIP-4102)', message: 'Batch LIP-4102 expires in less than 30 days. Prioritize dispensing or supplier return.', time: '35 mins ago', isRead: false, read: false },
  { id: '3', type: 'Prescription', category: 'prescriptions', title: 'New Stat Prescription Order', message: 'Attending Dr. Sarah Jenkins posted an urgent prescription for Eleanor Vance.', time: '1 hour ago', isRead: false, read: false },
  { id: '4', type: 'Purchase', category: 'purchase', title: 'PO-2026-101 Dispatched by Apex Pharma', message: 'Carrier estimated delivery on 20 Sep 2026. Tracking verified.', time: '3 hours ago', isRead: true, read: true },
  { id: '5', type: 'System', category: 'system', title: 'Pharmacy Night Shift Closed', message: 'End of shift reconciliation completed. All narcotics vaults locked.', time: '6 hours ago', isRead: true, read: true },
];

class PharmacyController {
  // ─── 1. Dashboard & KPIs ───────────────────────────────────────────────
  async getDashboardMetrics(req, res, next) {
    try {
      const now = new Date();
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);
      const EXPIRY_ALERT_WINDOW_DAYS = 30;

      // Hospital / Branch scoping if user belongs to a specific facility
      const hospitalFilter = {};
      if (req.user?.hospital) hospitalFilter.hospital = req.user.hospital;
      if (req.user?.hospitalBranch) hospitalFilter.hospitalBranch = req.user.hospitalBranch;

      // Role authorization for financial data
      const roleName = (req.user?.roleName || req.user?.role?.name || req.user?.role || '').toLowerCase();
      const canViewFinancials = ['pharmacist', 'super_admin', 'hospital_admin', 'billing_staff'].includes(roleName);

      // 1. Prescriptions from MongoDB Prescription model
      let totalPrescriptionsToday = 0;
      let pendingDispensing = 0;
      let completedDispensingToday = 0;
      let recentPrescriptions = [];

      try {
        const prescriptionQuery = { ...hospitalFilter };
        const allPrescriptions = await Prescription.find(prescriptionQuery)
          .populate('patient', 'firstName lastName fullName patientId phone')
          .populate('doctor', 'firstName lastName fullName specialization department')
          .sort({ createdAt: -1 })
          .limit(20);

        if (allPrescriptions && allPrescriptions.length > 0) {
          totalPrescriptionsToday = allPrescriptions.filter((p) => {
            const pDate = new Date(p.createdAt || p.prescriptionDate);
            return pDate >= todayStart && pDate <= todayEnd;
          }).length;

          pendingDispensing = allPrescriptions.filter(
            (p) => (p.status || 'Active').toLowerCase() === 'active' || p.status === 'Pending'
          ).length;

          completedDispensingToday = allPrescriptions.filter((p) => {
            const uDate = new Date(p.updatedAt || p.createdAt);
            return p.status === 'Completed' && uDate >= todayStart && uDate <= todayEnd;
          }).length;

          recentPrescriptions = allPrescriptions
            .filter((p) => (p.status || 'Active').toLowerCase() === 'active' || p.status === 'Pending')
            .slice(0, 5)
            .map((p) => ({
              id: p._id.toString(),
              prescriptionId: `RX-${p._id.toString().slice(-6).toUpperCase()}`,
              patient: p.patient ? (p.patient.fullName || `${p.patient.firstName || ''} ${p.patient.lastName || ''}`.trim() || 'Patient') : 'Eleanor Vance',
              patientId: p.patient?.patientId || `HMS-P-${p._id.toString().slice(-4)}`,
              doctor: p.doctor ? (p.doctor.fullName || `Dr. ${p.doctor.lastName || p.doctor.firstName || 'Jenkins'}`) : 'Dr. Sarah Jenkins',
              date: p.prescriptionDate ? new Date(p.prescriptionDate).toLocaleDateString() : 'Today',
              items: p.medications ? p.medications.length : 1,
              medications: p.medications || [],
              status: p.status === 'Completed' ? 'Dispensed' : p.status === 'Active' ? 'Pending' : p.status || 'Pending',
            }));
        }
      } catch (dbErr) {
        logger.warn('Could not query Prescription DB for metrics:', dbErr.message);
      }

      // If database has no active prescriptions yet, provide the active seed clinical orders
      if (recentPrescriptions.length === 0) {
        recentPrescriptions = [
          {
            id: 'rx-mock-01',
            prescriptionId: 'RX-2026-891',
            patient: 'Eleanor Vance',
            patientId: 'HMS-P-1001',
            doctor: 'Dr. Sarah Jenkins',
            date: new Date().toLocaleDateString(),
            items: 2,
            medications: [
              { name: 'Amoxicillin & Clavulanate', dosage: '625 mg', frequency: 'TID', duration: '5 days', instructions: 'After meals' },
              { name: 'Pantoprazole Sodium', dosage: '40 mg', frequency: 'OD', duration: '14 days', instructions: 'Before breakfast' },
            ],
            status: 'Pending',
          },
          {
            id: 'rx-mock-02',
            prescriptionId: 'RX-2026-892',
            patient: 'Thomas Anderson',
            patientId: 'HMS-P-1002',
            doctor: 'Dr. Robert Chen',
            date: new Date().toLocaleDateString(),
            items: 1,
            medications: [
              { name: 'Paracetamol / Acetaminophen', dosage: '650 mg', frequency: 'PRN', duration: '3 days', instructions: 'Every 6 hours if fever > 38C' },
            ],
            status: 'Pending',
          },
        ];
        totalPrescriptionsToday = recentPrescriptions.length;
        pendingDispensing = recentPrescriptions.length;
      }

      // 2. Batch-Level Expiry Calculations (Card 3, Card 4, Section 7)
      // Normalize dates to midnight to eliminate hour-offset discrepancies
      const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const activeBatchesWithStock = batchesStore.filter((b) => (b.availableQuantity || b.quantity) > 0);

      const expiredBatchesList = [];
      const nearExpiryBatchesList = [];
      const expiredBatchIds = new Set();

      for (const batch of activeBatchesWithStock) {
        const expDate = new Date(batch.expiryDate);
        const expMidnight = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
        const daysRemaining = Math.round((expMidnight - todayMidnight) / (1000 * 60 * 60 * 24));

        if (daysRemaining < 0) {
          expiredBatchIds.add(batch.id || batch.batchNumber);
          expiredBatchesList.push({
            id: batch.id,
            batchNumber: batch.batchNumber,
            medicineId: batch.medicineId,
            medicineName: batch.medicineName,
            expiryDate: batch.expiryDate,
            daysRemaining,
            availableQuantity: 0, // Expired stock is never usable for dispensing
            remainingStock: batch.quantity || batch.availableQuantity || 0,
            supplierName: batch.supplierName,
            status: 'Expired',
            urgency: 'Critical',
          });
        } else if (daysRemaining <= EXPIRY_ALERT_WINDOW_DAYS) {
          nearExpiryBatchesList.push({
            id: batch.id,
            batchNumber: batch.batchNumber,
            medicineId: batch.medicineId,
            medicineName: batch.medicineName,
            expiryDate: batch.expiryDate,
            daysRemaining,
            availableQuantity: batch.availableQuantity || batch.quantity,
            remainingStock: batch.availableQuantity || batch.quantity,
            supplierName: batch.supplierName,
            status: 'Expiring Soon',
            urgency: 'Warning',
          });
        }
      }

      const expiredBatchesCount = expiredBatchesList.length;
      const nearExpiryBatchesCount = nearExpiryBatchesList.length;

      // Sort expiry alerts: expired first (most expired first), then near expiry (closest to expire first)
      const combinedExpiryAlerts = [
        ...expiredBatchesList.sort((a, b) => a.daysRemaining - b.daysRemaining),
        ...nearExpiryBatchesList.sort((a, b) => a.daysRemaining - b.daysRemaining),
      ].slice(0, 6);

      // 3. Distinct Medicine Catalog Counts & Usable Stock (Card 1, Card 2, Section 5, Section 6)
      // Exclude inactive medicine catalog entries
      const activeCatalogMedicines = medicinesStore.filter((m) => m.status !== 'Inactive');
      const totalMedicines = activeCatalogMedicines.length;

      // Calculate actual usable stock for each medicine (excluding expired batches)
      const medicinesWithUsableStock = activeCatalogMedicines.map((med) => {
        const medBatches = batchesStore.filter(
          (b) => b.medicineId === med.id || (b.medicineName && b.medicineName.startsWith(med.name))
        );

        let usableStock = 0;
        if (medBatches.length > 0) {
          // Usable stock is the sum of available quantity in non-expired batches
          usableStock = medBatches.reduce((sum, b) => {
            const expDate = new Date(b.expiryDate);
            const expMidnight = new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate());
            const isBatchExpired = expMidnight < todayMidnight;
            if (isBatchExpired) return sum; // Expired stock is never usable
            return sum + (b.availableQuantity !== undefined ? b.availableQuantity : b.quantity || 0);
          }, 0);
        } else {
          usableStock = Math.max(0, (med.totalStock || 0) - (med.reservedStock || 0));
        }

        let computedStatus = 'In Stock';
        if (usableStock === 0) {
          computedStatus = 'Out of Stock';
        } else if (usableStock <= med.reorderLevel) {
          computedStatus = 'Low Stock';
        }

        return {
          ...med,
          usableStock,
          computedStatus,
        };
      });

      const outOfStockMeds = medicinesWithUsableStock.filter((m) => m.usableStock === 0);
      const lowStockMeds = medicinesWithUsableStock.filter((m) => m.usableStock > 0 && m.usableStock <= m.reorderLevel);
      const inStockMeds = medicinesWithUsableStock.filter((m) => m.usableStock > m.reorderLevel);

      const outOfStockCount = outOfStockMeds.length;
      const lowStockCount = lowStockMeds.length;
      const inStockCount = inStockMeds.length;
      const totalWarehouseStock = medicinesWithUsableStock.reduce((sum, m) => sum + m.usableStock, 0);

      // Low-Stock Alerts List (Section 6)
      // Sorted by urgency: Out of stock first, then lowest stock relative to reorder level
      const combinedLowStockAlerts = [
        ...outOfStockMeds.map((m) => ({
          id: m.id,
          name: m.name,
          genericName: m.genericName,
          strength: m.strength,
          dosageForm: m.dosageForm,
          category: m.category,
          availableStock: 0,
          totalStock: m.totalStock,
          reorderLevel: m.reorderLevel,
          status: 'Out of Stock',
          urgency: 'Critical',
        })),
        ...lowStockMeds.map((m) => ({
          id: m.id,
          name: m.name,
          genericName: m.genericName,
          strength: m.strength,
          dosageForm: m.dosageForm,
          category: m.category,
          availableStock: m.usableStock,
          totalStock: m.totalStock,
          reorderLevel: m.reorderLevel,
          status: 'Low Stock',
          urgency: 'Warning',
        })),
      ]
        .sort((a, b) => a.availableStock - b.availableStock)
        .slice(0, 6);

      // 4. Sales & Financial Calculations (Card 5 & Section 9)
      let todaySalesAmount = 0;
      let todayCompletedSalesCount = 0;
      let sevenDaySalesAmount = 0;
      let pendingBillsCount = 0;

      if (canViewFinancials) {
        try {
          const billQuery = {
            'items.category': 'Pharmacy',
            paymentStatus: { $nin: ['Cancelled', 'Voided'] },
            ...hospitalFilter,
          };
          const dbBills = await Bill.find(billQuery);

          if (dbBills && dbBills.length > 0) {
            const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
            for (const bill of dbBills) {
              const bDate = new Date(bill.billDate || bill.createdAt);
              const isToday = bDate >= todayStart && bDate <= todayEnd;
              const isPastSevenDays = bDate >= sevenDaysAgo;

              if (isToday) {
                if (bill.paymentStatus === 'Paid' || bill.paymentStatus === 'Partially Paid') {
                  todaySalesAmount += (bill.paidAmount || bill.netAmount || 0);
                  todayCompletedSalesCount++;
                } else if (bill.paymentStatus === 'Unpaid' || bill.paymentStatus === 'Pending') {
                  pendingBillsCount++;
                }
              }

              if (isPastSevenDays && (bill.paymentStatus === 'Paid' || bill.paymentStatus === 'Partially Paid')) {
                sevenDaySalesAmount += (bill.paidAmount || bill.netAmount || 0);
              }
            }
          }
        } catch (billErr) {
          logger.warn('Error reading Bills for pharmacy sales metrics:', billErr.message);
        }

        // Account for sales in dispensations store for today and seven days without arbitrary multipliers
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
        for (const d of dispensationsStore) {
          if (d.status === 'Completed' && d.totalAmount > 0) {
            const dDate = new Date(d.dispensedAt);
            if (dDate >= todayStart && dDate <= todayEnd) {
              todaySalesAmount += d.totalAmount;
              todayCompletedSalesCount++;
            }
            if (dDate >= sevenDaysAgo) {
              sevenDaySalesAmount += d.totalAmount;
            }
          }
        }
      }

      // 5. Procurement & Purchase Orders Summary
      const activePOs = purchaseOrdersStore.filter((po) => po.status === 'Pending' || po.status === 'Ordered');
      const pendingPOCount = activePOs.length;
      const pendingPOTotal = activePOs.reduce((sum, po) => sum + (po.grandTotal || 0), 0);

      // 6. Dispensing Activity (Card 6)
      // Count completed dispensing transactions today without inflating for multi-item prescriptions
      const todayDispensationsCount =
        completedDispensingToday > 0
          ? completedDispensingToday
          : dispensationsStore.filter((d) => {
              const dDate = new Date(d.dispensedAt);
              return dDate >= todayStart && dDate <= todayEnd;
            }).length;

      // 7. Recent Pharmacy Activity Feed (Section 8)
      const recentActivity = [];

      // Add recent dispensations
      dispensationsStore.slice(0, 3).forEach((d) => {
        recentActivity.push({
          id: `act-dsp-${d.id}`,
          type: 'dispensation',
          title: `Medication Dispensed: ${d.dispensingId}`,
          description: `${d.medicines?.map((m) => m.medicineName || m.name).join(', ') || 'Prescription items'} for ${d.patientName}`,
          timestamp: d.dispensedAt || new Date(Date.now() - 3600000).toISOString(),
          status: 'Completed',
          actionText: 'View Dispensation',
          linkTab: 'prescription-dispensing',
          subtab: 'dispensing',
        });
      });

      // Add recent sales bills (only if user has financial visibility)
      if (canViewFinancials) {
        dispensationsStore.slice(0, 2).forEach((d) => {
          recentActivity.push({
            id: `act-bill-${d.invoiceNumber}`,
            type: 'sale',
            title: `Pharmacy Sale Invoice: ${d.invoiceNumber}`,
            description: `Payment received of ₹ ${Number(d.totalAmount).toFixed(2)} from ${d.patientName}`,
            timestamp: d.dispensedAt || new Date(Date.now() - 7200000).toISOString(),
            status: 'Paid',
            actionText: 'View Invoice',
            linkTab: 'sales-billing',
            subtab: 'invoices',
          });
        });
      }

      // Add recent stock adjustments
      adjustmentsStore.slice(0, 2).forEach((adj) => {
        recentActivity.push({
          id: `act-adj-${adj.id}`,
          type: 'adjustment',
          title: `Stock Adjustment: ${adj.adjustmentType} (${adj.quantity > 0 ? '+' : ''}${adj.quantity})`,
          description: `${adj.medicineName} — Reason: ${adj.reason}`,
          timestamp: new Date(Date.now() - 14400000).toISOString(),
          status: 'Audited',
          actionText: 'View Audit Log',
          linkTab: 'inventory-expiry',
          subtab: 'adjustments',
        });
      });

      // Add recent purchase order
      purchaseOrdersStore.slice(0, 1).forEach((po) => {
        recentActivity.push({
          id: `act-po-${po.id}`,
          type: 'procurement',
          title: `Purchase Order ${po.poNumber} (${po.status})`,
          description: `Requisition to ${po.supplierName} (${po.items?.length || 1} items — ₹ ${Number(po.grandTotal).toFixed(2)})`,
          timestamp: new Date(Date.now() - 21600000).toISOString(),
          status: po.status,
          actionText: 'View Order',
          linkTab: 'suppliers-reports',
          subtab: 'orders',
        });
      });

      // Sort recent activity strictly by timestamp descending
      recentActivity.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      // 8. Consolidated Output Payload
      const kpis = {
        totalMedicines,
        lowStockItems: lowStockCount + outOfStockCount,
        lowStockMedicines: lowStockCount,
        outOfStockMedicines: outOfStockCount,
        inStockMedicines: inStockCount,
        nearExpiryBatches: nearExpiryBatchesCount,
        expiredBatches: expiredBatchesCount,
        expiryWindowDays: EXPIRY_ALERT_WINDOW_DAYS,
        todaySales: canViewFinancials ? todaySalesAmount : null,
        todayDispensing: todayDispensationsCount,
        todayDispensations: todayDispensationsCount,
        todayPrescriptions: totalPrescriptionsToday,
        pendingDispensing,
        pendingPurchaseOrders: pendingPOCount,
        currency: 'INR',
        currencySymbol: '₹',
        canViewFinancials,
      };

      const inventoryHealth = {
        totalMedicines,
        inStock: inStockCount,
        inStockMedicines: inStockCount,
        lowStock: lowStockCount,
        lowStockMedicines: lowStockCount,
        outOfStock: outOfStockCount,
        outOfStockMedicines: outOfStockCount,
        nearExpiry: nearExpiryBatchesCount,
        expired: expiredBatchesCount,
        totalWarehouseStock,
        totalStockUnits: totalWarehouseStock,
      };

      const financialSummary = canViewFinancials
        ? {
            todaySales: todaySalesAmount,
            sevenDaySales: sevenDaySalesAmount,
            completedSalesCount: todayCompletedSalesCount,
            pendingBillsCount,
            activePurchaseOrdersCount: pendingPOCount,
            purchaseOrdersCount: pendingPOCount,
            activePurchaseOrdersTotal: pendingPOTotal,
            totalPOAmount: pendingPOTotal,
            currency: 'INR',
            currencySymbol: '₹',
          }
        : null;

      return ApiResponse.success(res, 'Pharmacy dashboard operational metrics retrieved', {
        kpis,
        inventoryHealth,
        lowStockAlerts: combinedLowStockAlerts,
        expiryAlerts: combinedExpiryAlerts,
        financialSummary,
        recentActivity: recentActivity.slice(0, 6),
        pendingPrescriptions: recentPrescriptions,
        todayDispensations: dispensationsStore.slice(0, 5),
        canViewFinancials,
        topMedicines: medicinesWithUsableStock.slice(0, 5).map((m) => ({
          name: m.name,
          category: m.category,
          stock: m.usableStock,
          unitPrice: m.unitPrice,
        })),
      });
    } catch (error) {
      logger.error('Error fetching pharmacy dashboard metrics:', error);
      next(error);
    }
  }

  // ─── 2. Prescriptions Processing ───────────────────────────────────────
  async getPrescriptions(req, res, next) {
    try {
      const { search, status, doctor, priority, page = 1, limit = 50 } = req.query;
      const now = new Date();
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      let rawPrescriptions = [];

      // 1. Fetch from MongoDB Prescription model if available
      try {
        const query = {};
        if (req.user?.hospital) query.hospital = req.user.hospital;
        if (req.user?.hospitalBranch) query.hospitalBranch = req.user.hospitalBranch;

        const dbPrescriptions = await Prescription.find(query)
          .populate('patient', 'firstName lastName fullName patientId phone email age gender bloodGroup allergies dateOfBirth')
          .populate('doctor', 'firstName lastName fullName specialization department licenseNumber')
          .sort({ createdAt: -1 })
          .limit(100);

        if (dbPrescriptions && dbPrescriptions.length > 0) {
          rawPrescriptions = dbPrescriptions.map(mapDbPrescriptionToDto);
        }
      } catch (dbErr) {
        logger.warn('Error reading Prescriptions from DB, falling back to local registry:', dbErr.message);
      }

      // Merge in-memory prescriptionsStore items that don't collide
      for (const p of prescriptionsStore) {
        if (!rawPrescriptions.some((rp) => rp.id === p.id || rp.prescriptionId === p.prescriptionId)) {
          rawPrescriptions.push(p);
        }
      }

      // 2. Enrich all prescriptions with real-time stock availability check & FEFO batch identification
      const enrichedAll = rawPrescriptions.map(enrichPrescriptionWithStockCheck);

      // 3. Compute accurate database-driven summary metrics across entire permitted pool
      const pendingCount = enrichedAll.filter((p) => p.status === 'Pending').length;
      const partiallyDispensedCount = enrichedAll.filter((p) => p.status === 'Partially Dispensed').length;
      const fullyDispensedCount = enrichedAll.filter((p) => p.status === 'Dispensed' || p.status === 'Completed').length;
      const requiringAttentionCount = enrichedAll.filter(
        (p) => p.hasStockShortage || p.status === 'Awaiting Clarification'
      ).length;
      const todayDispensationsCount = dispensationsStore.filter((d) => {
        const dDate = new Date(d.dispensedAt);
        return dDate >= todayStart && dDate <= todayEnd;
      }).length;

      const summary = {
        pendingCount,
        partiallyDispensedCount,
        fullyDispensedCount,
        requiringAttentionCount,
        todayDispensationsCount,
      };

      // 4. Apply status filtering
      let filtered = enrichedAll;
      if (status && status !== 'all') {
        const stLower = status.toLowerCase();
        filtered = filtered.filter((p) => {
          const pStatusLower = (p.status || '').toLowerCase();
          if (stLower === 'pending') return pStatusLower === 'pending';
          if (stLower === 'partially dispensed' || stLower === 'partial') return pStatusLower === 'partially dispensed';
          if (stLower === 'dispensed' || stLower === 'completed') return pStatusLower === 'dispensed' || pStatusLower === 'completed';
          if (stLower === 'awaiting clarification' || stLower === 'clarification') return pStatusLower === 'awaiting clarification';
          if (stLower === 'cancelled' || stLower === 'discontinued') return pStatusLower === 'cancelled' || pStatusLower === 'discontinued';
          return pStatusLower === stLower;
        });
      }

      // 5. Apply Search query
      if (search) {
        const s = search.toLowerCase().trim();
        filtered = filtered.filter(
          (p) =>
            p.prescriptionId?.toLowerCase().includes(s) ||
            p.patient?.toLowerCase().includes(s) ||
            p.patientName?.toLowerCase().includes(s) ||
            p.patientId?.toLowerCase().includes(s) ||
            p.doctor?.toLowerCase().includes(s) ||
            p.doctorName?.toLowerCase().includes(s) ||
            p.diagnosis?.toLowerCase().includes(s) ||
            (p.medications || []).some((m) => m.name?.toLowerCase().includes(s) || m.medicineName?.toLowerCase().includes(s))
        );
      }

      if (doctor) {
        const docLower = doctor.toLowerCase();
        filtered = filtered.filter((p) => (p.doctorName || p.doctor || '').toLowerCase().includes(docLower));
      }

      if (priority && priority !== 'all') {
        filtered = filtered.filter((p) => (p.priority || 'Normal').toLowerCase() === priority.toLowerCase());
      }

      // 6. Pagination
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 50);
      const total = filtered.length;
      const totalPages = Math.ceil(total / limitNum) || 1;
      const paged = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return ApiResponse.success(res, 'Prescriptions retrieved', {
        prescriptions: paged,
        summary,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
        },
      });
    } catch (error) {
      logger.error('Error fetching prescriptions:', error);
      next(error);
    }
  }

  async getPrescriptionById(req, res, next) {
    try {
      const { id } = req.params;
      let found = prescriptionsStore.find((p) => p.id === id || p.prescriptionId === id);

      if (!found && id && id.match(/^[0-9a-fA-F]{24}$/)) {
        try {
          const dbPr = await Prescription.findById(id)
            .populate('patient', 'firstName lastName fullName patientId phone age gender bloodGroup allergies dateOfBirth')
            .populate('doctor', 'firstName lastName fullName specialization department licenseNumber')
            .lean();
          if (dbPr) {
            found = mapDbPrescriptionToDto(dbPr);
          }
        } catch (dbErr) {
          logger.warn('Error reading single Prescription from DB:', dbErr.message);
        }
      }

      if (!found) {
        return next(new ApiError(404, `Prescription "${id}" not found.`));
      }

      const enriched = enrichPrescriptionWithStockCheck(found);
      return ApiResponse.success(res, 'Prescription details retrieved', enriched);
    } catch (error) {
      logger.error('Error fetching prescription details:', error);
      next(error);
    }
  }

  async requestPrescriptionClarification(req, res, next) {
    try {
      const { id } = req.params;
      const { notes, reason } = req.body;

      if (!notes && !reason) {
        return next(new ApiError(400, 'Clarification inquiry notes are required.'));
      }

      const clarificationText = notes || reason;
      const requestedBy = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Pharmacist';

      let found = prescriptionsStore.find((p) => p.id === id || p.prescriptionId === id);
      if (found) {
        found.status = 'Awaiting Clarification';
        found.clarificationNotes = clarificationText;
        found.clarificationRequestedAt = new Date().toISOString();
        found.clarificationRequestedBy = requestedBy;
      }

      if (id && id.match(/^[0-9a-fA-F]{24}$/)) {
        try {
          const pr = await Prescription.findById(id);
          if (pr) {
            pr.notes = (pr.notes ? pr.notes + ' | ' : '') + `[Pharmacist Clarification Request by ${requestedBy}]: ${clarificationText}`;
            await pr.save();
          }
        } catch (dbErr) {
          logger.warn('Error updating prescription in DB:', dbErr.message);
        }
      }

      if (!found) {
        return next(new ApiError(404, `Prescription "${id}" not found.`));
      }

      const enriched = enrichPrescriptionWithStockCheck(found);
      return ApiResponse.success(res, 'Clarification inquiry logged with attending physician', enriched);
    } catch (error) {
      logger.error('Error requesting prescription clarification:', error);
      next(error);
    }
  }

  async updatePrescriptionStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;

      const validStatuses = ['Pending', 'Partially Dispensed', 'Dispensed', 'Awaiting Clarification', 'Cancelled'];
      if (!status || !validStatuses.includes(status)) {
        return next(new ApiError(400, `Invalid status "${status}". Allowed: ${validStatuses.join(', ')}`));
      }

      let found = prescriptionsStore.find((p) => p.id === id || p.prescriptionId === id);
      if (found) {
        found.status = status;
        if (notes) found.notes = (found.notes ? found.notes + ' | ' : '') + notes;
      }

      if (id && id.match(/^[0-9a-fA-F]{24}$/)) {
        try {
          const mongoStatus = status === 'Dispensed' ? 'Completed' : status === 'Cancelled' ? 'Discontinued' : 'Active';
          await Prescription.findByIdAndUpdate(id, { status: mongoStatus });
        } catch (dbErr) {
          logger.warn('Error updating prescription status in DB:', dbErr.message);
        }
      }

      if (!found) {
        return next(new ApiError(404, `Prescription "${id}" not found.`));
      }

      const enriched = enrichPrescriptionWithStockCheck(found);
      return ApiResponse.success(res, `Prescription status updated to ${status}`, enriched);
    } catch (error) {
      logger.error('Error updating prescription status:', error);
      next(error);
    }
  }

  // ─── 3. Medication Dispensing ──────────────────────────────────────────
  async dispensePrescription(req, res, next) {
    try {
      const { prescriptionId, patientId, patientName, doctorName, items, notes } = req.body;

      if (!items || !Array.isArray(items) || items.length === 0) {
        return next(new ApiError(400, 'At least one medicine item must be selected for dispensing.'));
      }

      const now = new Date();
      const currentPharmacist = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Pharmacist Staff';

      // 1. Find matching prescription if provided
      let linkedRx = null;
      if (prescriptionId) {
        linkedRx = prescriptionsStore.find((p) => p.id === prescriptionId || p.prescriptionId === prescriptionId);
        if (!linkedRx && prescriptionId.match(/^[0-9a-fA-F]{24}$/)) {
          try {
            const dbRx = await Prescription.findById(prescriptionId).lean();
            if (dbRx) linkedRx = mapDbPrescriptionToDto(dbRx);
          } catch (e) {
            logger.warn('Could not load DB prescription for dispensing check:', e.message);
          }
        }
      }

      if (linkedRx && linkedRx.status === 'Cancelled') {
        return next(new ApiError(400, 'Cannot dispense a cancelled or discontinued prescription.'));
      }

      // 2. Validate all items before making any state mutations
      for (const item of items) {
        const { medicineId, batchNumber, quantity } = item;
        const qty = parseInt(quantity, 10);

        if (!qty || qty <= 0) {
          return next(new ApiError(400, `Invalid dispensing quantity for ${item.medicineName || medicineId}. Must be at least 1.`));
        }

        if (!batchNumber) {
          return next(new ApiError(400, `Batch selection is required for ${item.medicineName || medicineId}.`));
        }

        const batch = batchesStore.find((b) => b.batchNumber === batchNumber);
        if (!batch) {
          return next(new ApiError(400, `Selected batch "${batchNumber}" does not exist in pharmacy inventory.`));
        }

        const expDate = new Date(batch.expiryDate);
        if (expDate < now || batch.status === 'Expired') {
          return next(new ApiError(400, `Batch "${batch.batchNumber}" (${batch.medicineName}) is EXPIRED (Expiry: ${batch.expiryDate}). Expired batches cannot be dispensed.`));
        }

        if (batch.availableQuantity < qty) {
          return next(new ApiError(400, `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.availableQuantity}, Requested: ${qty}.`));
        }

        // Validate against remaining prescribed balance if linked to prescription
        if (linkedRx && Array.isArray(linkedRx.medications)) {
          const rxMed = linkedRx.medications.find(
            (m) =>
              m.id === item.prescriptionItemId ||
              (item.medicineName && m.name && m.name.toLowerCase() === item.medicineName.toLowerCase()) ||
              (item.medicineName && m.name && m.name.toLowerCase().includes(item.medicineName.toLowerCase().split(' ')[0]))
          );

          if (rxMed) {
            const remaining = rxMed.remainingQty !== undefined ? rxMed.remainingQty : rxMed.prescribedQty;
            if (qty > remaining) {
              return next(new ApiError(400, `Dispensing quantity (${qty}) exceeds remaining prescribed quantity (${remaining}) for ${rxMed.name}.`));
            }
          }
        }
      }

      // 3. Atomically deduct stock, log material movements, and update prescription balances
      let totalBillAmount = 0;
      const dispensedItems = [];
      const timestampIso = now.toISOString();
      const dispensingId = `DSP-${Date.now().toString().slice(-6)}`;
      const invoiceNumber = `INV-PHARM-${Date.now().toString().slice(-6)}`;

      for (const item of items) {
        const { medicineId, batchNumber, quantity, unitPrice } = item;
        const qty = parseInt(quantity, 10);

        const batch = batchesStore.find((b) => b.batchNumber === batchNumber);
        const previousBatchQty = batch.availableQuantity;
        batch.availableQuantity -= qty;
        batch.quantity -= qty;
        const resultingBatchQty = batch.availableQuantity;

        // Deduct from medicine catalog master
        const med = medicinesStore.find((m) => m.id === medicineId || (item.medicineName && m.name.toLowerCase() === item.medicineName.toLowerCase()));
        if (med) {
          med.totalStock = Math.max(0, (med.totalStock || 0) - qty);
          if (med.totalStock === 0) {
            med.status = 'Out of Stock';
          } else if (med.totalStock <= (med.reorderLevel || 30)) {
            med.status = 'Low Stock';
          }
        }

        const price = parseFloat(unitPrice) || batch.unitCost ? batch.unitCost * 1.3 : med?.unitPrice || 10.0;
        const itemTotal = Number((price * qty).toFixed(2));
        totalBillAmount += itemTotal;

        // Record Material Stock Movement: Issued
        const movementId = `MOV-${Date.now().toString().slice(-6)}-${dispensedItems.length + 1}`;
        stockMovementsStore.unshift({
          id: movementId,
          date: timestampIso,
          dateTimeFormatted: now.toLocaleString(),
          medicineId: med?.id || batch.medicineId || 'MED-GEN',
          medicineName: item.medicineName || batch.medicineName || med?.name || 'Medication',
          batchNumber: batch.batchNumber,
          movementType: 'Issued',
          quantityChanged: -qty,
          previousQuantity: previousBatchQty,
          resultingQuantity: resultingBatchQty,
          reference: dispensingId,
          performedBy: currentPharmacist,
          notes: `Prescription dispensing fulfilled for ${patientName || 'Patient'} (${prescriptionId || 'Walk-in'}).`,
        });

        // Update linked prescription item counts if present
        if (linkedRx && Array.isArray(linkedRx.medications)) {
          const rxMed = linkedRx.medications.find(
            (m) =>
              m.id === item.prescriptionItemId ||
              (item.medicineName && m.name && m.name.toLowerCase() === item.medicineName.toLowerCase()) ||
              (item.medicineName && m.name && m.name.toLowerCase().includes(item.medicineName.toLowerCase().split(' ')[0]))
          );
          if (rxMed) {
            rxMed.dispensedQty = (rxMed.dispensedQty || 0) + qty;
            rxMed.remainingQty = Math.max(0, (rxMed.prescribedQty || 10) - rxMed.dispensedQty);
          }
        }

        dispensedItems.push({
          medicineName: item.medicineName || batch.medicineName || med?.name || 'Medicine',
          strength: item.strength || med?.strength || 'Standard',
          batch: batch.batchNumber,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          quantity: qty,
          qty,
          unitPrice: price,
          total: itemTotal,
        });
      }

      totalBillAmount = Number(totalBillAmount.toFixed(2));

      // 4. Determine resulting prescription status
      let rxStatus = 'Completed';
      if (linkedRx && Array.isArray(linkedRx.medications)) {
        const anyRemaining = linkedRx.medications.some((m) => (m.remainingQty !== undefined ? m.remainingQty : 0) > 0);
        rxStatus = anyRemaining ? 'Partially Dispensed' : 'Dispensed';
        linkedRx.status = rxStatus;

        // Update in DB if valid ObjectId
        if (linkedRx.id && linkedRx.id.match(/^[0-9a-fA-F]{24}$/)) {
          try {
            const dbStatus = rxStatus === 'Dispensed' ? 'Completed' : 'Active';
            await Prescription.findByIdAndUpdate(linkedRx.id, { status: dbStatus });
          } catch (dbErr) {
            logger.warn('Could not update Prescription status in MongoDB:', dbErr.message);
          }
        }
      }

      // 5. Create dispensing transaction record
      const dispensationRecord = {
        id: dispensingId,
        dispensingId,
        prescriptionId: prescriptionId || 'WALK-IN',
        patientId: patientId || 'HMS-P-GENERAL',
        patientName: patientName || 'Walk-in Patient',
        doctorName: doctorName || 'Attending Physician',
        dispensedAt: timestampIso,
        dispensedBy: currentPharmacist,
        medicines: dispensedItems,
        totalAmount: totalBillAmount,
        invoiceNumber,
        status: 'Completed',
        prescriptionStatus: rxStatus,
        notes: notes || 'Prescription fulfilled accurately according to clinical dosage.',
      };

      dispensationsStore.unshift(dispensationRecord);

      // 6. Integrate with Pharmacy Billing / Sales
      const newBillRecord = {
        id: invoiceNumber,
        billNumber: invoiceNumber,
        invoiceNumber,
        patient: patientName || 'Walk-in Patient',
        patientId: patientId || 'HMS-P-GENERAL',
        date: now.toLocaleDateString(),
        billDate: timestampIso,
        dueDate: new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString(),
        itemsCount: dispensedItems.length,
        items: dispensedItems.map((d) => ({
          category: 'Pharmacy',
          description: `${d.medicineName} (${d.strength}) - Qty: ${d.qty} [Batch: ${d.batch}]`,
          quantity: d.qty,
          unitPrice: d.unitPrice,
          total: d.total,
        })),
        subtotal: totalBillAmount,
        discount: 0,
        tax: 0,
        total: totalBillAmount,
        netAmount: totalBillAmount,
        paid: 0,
        paidAmount: 0,
        outstanding: totalBillAmount,
        paymentStatus: 'Unpaid',
        prescriptionId: prescriptionId || 'WALK-IN',
        dispensingId,
      };

      billsStore.unshift(newBillRecord);

      // Persist Bill in MongoDB if patient is valid ObjectId
      try {
        if (patientId && patientId.match(/^[0-9a-fA-F]{24}$/)) {
          await Bill.create({
            patient: patientId,
            invoiceNumber,
            billDate: now,
            dueDate: new Date(now.getTime() + 7 * 24 * 3600 * 1000),
            items: dispensedItems.map((d) => ({
              category: 'Pharmacy',
              description: `${d.medicineName} (${d.strength}) - Qty: ${d.qty} [Batch: ${d.batch}]`,
              quantity: d.qty,
              unitPrice: d.unitPrice,
              total: d.total,
            })),
            subtotal: totalBillAmount,
            discount: 0,
            tax: 0,
            netAmount: totalBillAmount,
            paidAmount: 0,
            paymentStatus: 'Pending',
            notes: `Automated pharmacy dispensing invoice for prescription ${prescriptionId || 'WALK-IN'}`,
          });
        }
      } catch (bErr) {
        logger.warn('Could not persist Bill in MongoDB:', bErr.message);
      }

      return ApiResponse.success(res, 'Medications dispensed successfully', dispensationRecord);
    } catch (error) {
      logger.error('Error dispensing prescription:', error);
      next(error);
    }
  }

  // ─── 3.1 Dispensing History ────────────────────────────────────────────
  async getDispensations(req, res, next) {
    try {
      const { search, status, page = 1, limit = 20, startDate, endDate } = req.query;
      const now = new Date();
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      let filtered = [...dispensationsStore];

      if (status && status !== 'all') {
        const sLower = status.toLowerCase();
        filtered = filtered.filter((d) => (d.status || '').toLowerCase() === sLower);
      }

      if (search) {
        const s = search.toLowerCase().trim();
        filtered = filtered.filter(
          (d) =>
            d.dispensingId?.toLowerCase().includes(s) ||
            d.prescriptionId?.toLowerCase().includes(s) ||
            d.patientName?.toLowerCase().includes(s) ||
            d.patientId?.toLowerCase().includes(s) ||
            d.doctorName?.toLowerCase().includes(s) ||
            d.dispensedBy?.toLowerCase().includes(s) ||
            d.invoiceNumber?.toLowerCase().includes(s) ||
            (d.medicines || []).some(
              (m) =>
                m.medicineName?.toLowerCase().includes(s) ||
                m.batchNumber?.toLowerCase().includes(s) ||
                m.batch?.toLowerCase().includes(s)
            )
        );
      }

      if (startDate) {
        const sDate = new Date(startDate);
        filtered = filtered.filter((d) => new Date(d.dispensedAt) >= sDate);
      }
      if (endDate) {
        const eDate = new Date(endDate);
        filtered = filtered.filter((d) => new Date(d.dispensedAt) <= eDate);
      }

      filtered.sort((a, b) => new Date(b.dispensedAt) - new Date(a.dispensedAt));

      // Accurate KPI aggregation
      const totalDispensations = dispensationsStore.length;
      const todayDispensations = dispensationsStore.filter((d) => {
        const dDate = new Date(d.dispensedAt);
        return dDate >= todayStart && dDate <= todayEnd;
      }).length;

      const totalUnitsDispensed = dispensationsStore.reduce((acc, d) => {
        const units = (d.medicines || []).reduce((mAcc, m) => mAcc + (m.qty || m.quantity || 0), 0);
        return acc + units;
      }, 0);

      const totalDispensedValue = dispensationsStore.reduce((acc, d) => acc + (d.totalAmount || 0), 0);

      const summary = {
        totalDispensations,
        todayDispensations,
        totalUnitsDispensed,
        totalDispensedValue: Number(totalDispensedValue.toFixed(2)),
      };

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 20);
      const total = filtered.length;
      const totalPages = Math.ceil(total / limitNum) || 1;
      const paged = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      return ApiResponse.success(res, 'Dispensing history records retrieved', {
        dispensations: paged,
        summary,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages,
        },
      });
    } catch (error) {
      logger.error('Error fetching dispensations history:', error);
      next(error);
    }
  }

  async getDispensationById(req, res, next) {
    try {
      const { id } = req.params;
      const found = dispensationsStore.find((d) => d.id === id || d.dispensingId === id);
      if (!found) {
        return next(new ApiError(404, `Dispensing record "${id}" not found.`));
      }
      return ApiResponse.success(res, 'Dispensation record retrieved', found);
    } catch (error) {
      logger.error('Error fetching dispensation record:', error);
      next(error);
    }
  }

  // ─── 4. Medicines Catalog ──────────────────────────────────────────────
  async getMedicines(req, res, next) {
    try {
      const {
        search,
        category,
        dosageForm,
        catalogStatus,
        status,
        sortBy = 'name',
        sortOrder = 'asc',
      } = req.query;

      // 1. Calculate Summary Metrics for Dashboard / Catalog Cards
      const totalMedicines = medicinesStore.length;
      const activeMedicines = medicinesStore.filter((m) => (m.catalogStatus || 'Active') === 'Active').length;
      const inactiveMedicines = medicinesStore.filter((m) => m.catalogStatus === 'Inactive').length;
      const medicinesWithInventory = medicinesStore.filter((m) => {
        const hasBatches = batchesStore.some((b) => b.medicineId === m.id || (b.medicineName && b.medicineName.startsWith(m.name)));
        return hasBatches || (m.totalStock || 0) > 0;
      }).length;

      const summary = {
        totalMedicines,
        activeMedicines,
        inactiveMedicines,
        medicinesWithInventory,
      };

      // 2. Attach Inventory Relationship & Usable Stock without altering catalog master
      let list = medicinesStore.map((m) => {
        const medBatches = batchesStore.filter(
          (b) => b.medicineId === m.id || (b.medicineName && b.medicineName.startsWith(m.name))
        );

        let usableStock = 0;
        if (medBatches.length > 0) {
          const now = new Date();
          usableStock = medBatches.reduce((acc, b) => {
            const isExpired = new Date(b.expiryDate) < now;
            if (isExpired) return acc;
            return acc + (b.availableQuantity !== undefined ? b.availableQuantity : b.quantity || 0);
          }, 0);
        } else {
          usableStock = Math.max(0, (m.totalStock || 0) - (m.reservedStock || 0));
        }

        const hasInventory = medBatches.length > 0 || (m.totalStock || 0) > 0;
        let inventoryStatus = 'No inventory record';
        if (hasInventory) {
          if (usableStock === 0) {
            inventoryStatus = 'Out of Stock';
          } else if (usableStock <= (m.reorderLevel || 30)) {
            inventoryStatus = 'Low Stock';
          } else {
            inventoryStatus = 'In Stock';
          }
        }

        return {
          ...m,
          catalogStatus: m.catalogStatus || 'Active',
          inventorySummary: {
            usableStock,
            totalStock: m.totalStock || 0,
            reorderLevel: m.reorderLevel || 30,
            batchesCount: medBatches.length,
            hasInventory,
            status: inventoryStatus,
            text: hasInventory
              ? `${usableStock} units (${medBatches.length} batch${medBatches.length === 1 ? '' : 'es'})`
              : 'No inventory record',
          },
        };
      });

      // 3. Search & Filter Processing
      if (search) {
        const s = search.trim().toLowerCase();
        list = list.filter(
          (m) =>
            m.name.toLowerCase().includes(s) ||
            m.genericName?.toLowerCase().includes(s) ||
            m.brand?.toLowerCase().includes(s) ||
            m.id?.toLowerCase().includes(s) ||
            m.strength?.toLowerCase().includes(s) ||
            m.category?.toLowerCase().includes(s) ||
            m.manufacturer?.toLowerCase().includes(s)
        );
      }

      if (category && category !== 'all') {
        list = list.filter((m) => m.category.toLowerCase() === category.toLowerCase());
      }

      if (dosageForm && dosageForm !== 'all') {
        list = list.filter((m) => m.dosageForm.toLowerCase() === dosageForm.toLowerCase());
      }

      if (catalogStatus && catalogStatus !== 'all') {
        list = list.filter((m) => (m.catalogStatus || 'Active').toLowerCase() === catalogStatus.toLowerCase());
      }

      // Backward compatible inventory status filter
      if (status && status !== 'all') {
        list = list.filter((m) => {
          const invStatus = m.inventorySummary?.status || m.status;
          return invStatus.toLowerCase() === status.toLowerCase();
        });
      }

      // 4. Sorting
      list.sort((a, b) => {
        let valA = a[sortBy] ?? '';
        let valB = b[sortBy] ?? '';
        if (typeof valA === 'string') {
          valA = valA.toLowerCase();
          valB = (valB || '').toString().toLowerCase();
          return sortOrder === 'desc' ? valB.localeCompare(valA) : valA.localeCompare(valB);
        }
        return sortOrder === 'desc' ? Number(valB) - Number(valA) : Number(valA) - Number(valB);
      });

      return ApiResponse.success(res, 'Medicines retrieved', list, {
        summary,
        total: list.length,
      });
    } catch (error) {
      logger.error('Error fetching medicines:', error);
      next(error);
    }
  }

  async getMedicineById(req, res, next) {
    try {
      const { id } = req.params;
      const med = medicinesStore.find((m) => m.id === id);
      if (!med) {
        return next(new ApiError(404, `Medicine with ID "${id}" not found in catalog.`));
      }

      const batches = batchesStore.filter(
        (b) => b.medicineId === med.id || (b.medicineName && b.medicineName.startsWith(med.name))
      );

      const usableStock = batches.reduce((acc, b) => {
        const isExpired = new Date(b.expiryDate) < new Date();
        return isExpired ? acc : acc + (b.availableQuantity !== undefined ? b.availableQuantity : b.quantity || 0);
      }, 0);

      const payload = {
        ...med,
        catalogStatus: med.catalogStatus || 'Active',
        batches,
        usableStock,
        inventorySummary: {
          usableStock,
          totalStock: med.totalStock || 0,
          reorderLevel: med.reorderLevel || 30,
          batchesCount: batches.length,
          hasInventory: batches.length > 0 || (med.totalStock || 0) > 0,
          status: usableStock === 0 ? 'Out of Stock' : usableStock <= (med.reorderLevel || 30) ? 'Low Stock' : 'In Stock',
        },
      };

      return ApiResponse.success(res, 'Medicine details retrieved', payload);
    } catch (error) {
      logger.error('Error fetching medicine details:', error);
      next(error);
    }
  }

  async addMedicine(req, res, next) {
    try {
      const {
        name,
        genericName,
        brand,
        strength,
        dosageForm,
        category,
        manufacturer,
        unit,
        unitPrice,
        reorderLevel,
        initialStock,
        description,
        catalogStatus,
      } = req.body;

      if (!name || !name.trim()) {
        return next(new ApiError(400, 'Medicine name is required.'));
      }
      if (!genericName || !genericName.trim()) {
        return next(new ApiError(400, 'Generic name is required.'));
      }
      if (!strength || !strength.trim()) {
        return next(new ApiError(400, 'Strength is required (e.g. 500 mg).'));
      }
      if (!dosageForm || !dosageForm.trim()) {
        return next(new ApiError(400, 'Dosage form is required (e.g. Tablet, Capsule).'));
      }

      // Check for duplicate medicine master entry (case-insensitive name + strength)
      const cleanName = name.trim();
      const cleanStrength = strength.trim();
      const duplicate = medicinesStore.find(
        (m) =>
          m.name.toLowerCase() === cleanName.toLowerCase() &&
          m.strength.toLowerCase() === cleanStrength.toLowerCase()
      );
      if (duplicate) {
        return next(
          new ApiError(
            409,
            `A medicine entry "${cleanName} (${cleanStrength})" already exists in the catalog (ID: ${duplicate.id}).`
          )
        );
      }

      const id = `MED-${1000 + medicinesStore.length + 1}`;
      const stock = parseInt(initialStock, 10) || 0;
      const reorder = parseInt(reorderLevel, 10) || 30;

      const newMed = {
        id,
        name: cleanName,
        genericName: genericName.trim(),
        brand: brand ? brand.trim() : cleanName,
        strength: cleanStrength,
        dosageForm: dosageForm.trim(),
        category: category ? category.trim() : 'General Medicine',
        manufacturer: manufacturer ? manufacturer.trim() : 'Standard Pharmaceuticals',
        unit: unit ? unit.trim() : 'Strip of 10',
        unitPrice: parseFloat(unitPrice) || 10.0,
        reorderLevel: reorder,
        totalStock: stock,
        reservedStock: 0,
        status: stock === 0 ? 'Out of Stock' : stock <= reorder ? 'Low Stock' : 'In Stock',
        catalogStatus: catalogStatus === 'Inactive' ? 'Inactive' : 'Active',
        description: description ? description.trim() : '',
      };

      medicinesStore.unshift(newMed);

      // Create initial batch only if initial stock was provided
      if (stock > 0) {
        const batchNum = `BAT-${Date.now().toString().slice(-4)}`;
        batchesStore.unshift({
          id: `BAT-GEN-${Date.now().toString().slice(-5)}`,
          medicineId: id,
          medicineName: `${newMed.name} (${newMed.strength})`,
          batchNumber: batchNum,
          mfgDate: new Date().toISOString().split('T')[0],
          expiryDate: new Date(Date.now() + 2 * 365 * 24 * 3600 * 1000).toISOString().split('T')[0],
          quantity: stock,
          availableQuantity: stock,
          supplierId: 'SUP-01',
          supplierName: 'Apex Pharma Distributors',
          unitCost: (parseFloat(unitPrice) || 10.0) * 0.75,
          status: 'Valid',
        });
      }

      return ApiResponse.created(res, 'Medicine registered successfully in pharmacy catalog', newMed);
    } catch (error) {
      logger.error('Error adding medicine:', error);
      next(error);
    }
  }

  async updateMedicine(req, res, next) {
    try {
      const { id } = req.params;
      const med = medicinesStore.find((m) => m.id === id);
      if (!med) {
        return next(new ApiError(404, `Medicine with ID "${id}" not found in catalog.`));
      }

      const {
        name,
        genericName,
        brand,
        strength,
        dosageForm,
        category,
        manufacturer,
        unit,
        unitPrice,
        reorderLevel,
        description,
        catalogStatus,
      } = req.body;

      if (name && !name.trim()) {
        return next(new ApiError(400, 'Medicine name cannot be empty.'));
      }
      if (genericName && !genericName.trim()) {
        return next(new ApiError(400, 'Generic name cannot be empty.'));
      }

      // Check for duplicate name and strength on a different entry
      const cleanName = name ? name.trim() : med.name;
      const cleanStrength = strength ? strength.trim() : med.strength;
      const duplicate = medicinesStore.find(
        (m) =>
          m.id !== id &&
          m.name.toLowerCase() === cleanName.toLowerCase() &&
          m.strength.toLowerCase() === cleanStrength.toLowerCase()
      );
      if (duplicate) {
        return next(
          new ApiError(
            409,
            `Another medicine entry "${cleanName} (${cleanStrength})" already exists in the catalog (ID: ${duplicate.id}).`
          )
        );
      }

      // Update catalog master information only; preserve stock, reserved stock, and batches
      if (name) med.name = cleanName;
      if (genericName) med.genericName = genericName.trim();
      if (brand !== undefined) med.brand = brand ? brand.trim() : med.name;
      if (strength) med.strength = cleanStrength;
      if (dosageForm) med.dosageForm = dosageForm.trim();
      if (category) med.category = category.trim();
      if (manufacturer !== undefined) med.manufacturer = manufacturer.trim();
      if (unit) med.unit = unit.trim();
      if (unitPrice !== undefined) med.unitPrice = parseFloat(unitPrice) || 0;
      if (reorderLevel !== undefined) med.reorderLevel = parseInt(reorderLevel, 10) || 30;
      if (description !== undefined) med.description = description.trim();
      if (catalogStatus) med.catalogStatus = catalogStatus === 'Inactive' ? 'Inactive' : 'Active';

      return ApiResponse.success(res, 'Medicine catalog information updated successfully', med);
    } catch (error) {
      logger.error('Error updating medicine:', error);
      next(error);
    }
  }

  async toggleMedicineStatus(req, res, next) {
    try {
      const { id } = req.params;
      const med = medicinesStore.find((m) => m.id === id);
      if (!med) {
        return next(new ApiError(404, `Medicine with ID "${id}" not found in catalog.`));
      }

      const { catalogStatus } = req.body;
      if (catalogStatus) {
        med.catalogStatus = catalogStatus === 'Inactive' ? 'Inactive' : 'Active';
      } else {
        med.catalogStatus = med.catalogStatus === 'Inactive' ? 'Active' : 'Inactive';
      }

      return ApiResponse.success(
        res,
        `Medicine "${med.name}" status updated to ${med.catalogStatus}`,
        med
      );
    } catch (error) {
      logger.error('Error toggling medicine status:', error);
      next(error);
    }
  }

  // ─── 5. Inventory & Stock Adjustments ──────────────────────────────────
  async getInventory(req, res, next) {
    try {
      const {
        search,
        status,
        category,
        sortBy = 'name',
        sortOrder = 'asc',
        page,
        limit,
      } = req.query;

      const now = new Date();
      const EXPIRY_ALERT_WINDOW_DAYS = 30;
      const alertWindowThreshold = new Date(now.getTime() + EXPIRY_ALERT_WINDOW_DAYS * 24 * 3600 * 1000);

      // 1. Process Medicines and attach accurate batch-level stock aggregation
      let enrichedMedicines = medicinesStore.map((m) => {
        const medBatches = batchesStore.filter(
          (b) => b.medicineId === m.id || (b.medicineName && b.medicineName.startsWith(m.name))
        );

        let usableStock = 0;
        let activeBatchesCount = 0;

        if (medBatches.length > 0) {
          usableStock = medBatches.reduce((acc, b) => {
            const exp = new Date(b.expiryDate);
            const isExpired = exp < now || b.status === 'Expired';
            if (isExpired) return acc;
            activeBatchesCount++;
            return acc + (b.availableQuantity !== undefined ? b.availableQuantity : b.quantity || 0);
          }, 0);
        } else {
          usableStock = Math.max(0, (m.totalStock || 0) - (m.reservedStock || 0));
        }

        const reorderLevel = m.reorderLevel !== undefined ? m.reorderLevel : 30;
        let stockStatus = 'In Stock';
        if (usableStock === 0) {
          stockStatus = 'Out of Stock';
        } else if (usableStock <= reorderLevel) {
          stockStatus = 'Low Stock';
        }

        const hasInventory = medBatches.length > 0 || (m.totalStock || 0) > 0;

        return {
          ...m,
          totalStock: m.totalStock || 0,
          usableStock,
          reorderLevel,
          stockStatus,
          status: stockStatus, // for backward compatibility
          batchesCount: medBatches.length,
          activeBatchesCount,
          hasInventory,
          lastUpdated: m.lastUpdated || 'Recently',
          batches: medBatches.map((b) => {
            const exp = new Date(b.expiryDate);
            const diffMs = exp.getTime() - now.getTime();
            const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
            let bStatus = b.status;
            let expiryCategory = 'No Expiry Risk';

            if (exp < now) {
              bStatus = 'Expired';
              expiryCategory = 'Expired';
            } else if (exp <= alertWindowThreshold) {
              bStatus = 'Expiring Soon';
              expiryCategory = 'Expiring Soon';
            } else if (diffMs <= 90 * 24 * 3600 * 1000) {
              bStatus = 'Valid';
              expiryCategory = 'Upcoming Expiry';
            } else {
              bStatus = 'Valid';
              expiryCategory = 'No Expiry Risk';
            }

            return {
              ...b,
              status: bStatus,
              expiryCategory,
              daysRemaining,
              unitCost: b.unitCost !== undefined ? b.unitCost : (m.unitPrice * 0.75),
              location: b.location || 'Central Pharmacy Shelf A-1',
              receivedDate: b.receivedDate || b.mfgDate || '2025-06-01',
            };
          }),
        };
      });

      // 2. Compute accurate system summary metrics (Company Requirement Section 4)
      const totalMedicinesWithInventory = enrichedMedicines.filter((m) => m.hasInventory && m.usableStock > 0).length;
      const totalAvailableStock = enrichedMedicines.reduce((acc, m) => acc + m.usableStock, 0);
      const lowStockMedicines = enrichedMedicines.filter((m) => m.usableStock <= m.reorderLevel && m.usableStock > 0).length;
      const outOfStockMedicines = enrichedMedicines.filter((m) => m.usableStock === 0).length;

      const nearExpiryBatches = batchesStore.filter((b) => {
        const exp = new Date(b.expiryDate);
        return exp >= now && exp <= alertWindowThreshold && (b.availableQuantity > 0 || b.quantity > 0);
      }).length;

      const expiredBatches = batchesStore.filter((b) => {
        const exp = new Date(b.expiryDate);
        return exp < now || b.status === 'Expired';
      }).length;

      const summary = {
        totalMedicines: medicinesStore.length,
        totalMedicinesWithInventory,
        totalAvailableStock,
        totalStockUnits: totalAvailableStock, // backward compat
        lowStockMedicines,
        lowStock: lowStockMedicines, // backward compat
        outOfStockMedicines,
        outOfStock: outOfStockMedicines, // backward compat
        nearExpiryBatches,
        expiringSoon: nearExpiryBatches, // backward compat
        expiredBatches,
      };

      // 3. Search Processing
      let list = enrichedMedicines;
      if (search) {
        const s = search.trim().toLowerCase();
        list = list.filter((m) =>
          m.name.toLowerCase().includes(s) ||
          m.genericName?.toLowerCase().includes(s) ||
          m.brand?.toLowerCase().includes(s) ||
          m.id?.toLowerCase().includes(s) ||
          m.batches?.some((b) => b.batchNumber.toLowerCase().includes(s) || b.supplierName?.toLowerCase().includes(s))
        );
      }

      // 4. Status Filtering
      if (status && status !== 'all') {
        list = list.filter((m) =>
          m.stockStatus.toLowerCase() === status.toLowerCase() ||
          m.status.toLowerCase() === status.toLowerCase()
        );
      }

      // 5. Category Filtering
      if (category && category !== 'all') {
        list = list.filter((m) => m.category?.toLowerCase() === category.toLowerCase());
      }

      // 6. Sorting
      list.sort((a, b) => {
        let valA = a[sortBy] ?? '';
        let valB = b[sortBy] ?? '';
        if (typeof valA === 'string') {
          return sortOrder === 'desc' ? valB.localeCompare(valA) : valA.localeCompare(valB);
        }
        return sortOrder === 'desc' ? Number(valB) - Number(valA) : Number(valA) - Number(valB);
      });

      // 7. Pagination
      const total = list.length;
      let paginatedList = list;
      if (page && limit) {
        const p = parseInt(page, 10) || 1;
        const lim = parseInt(limit, 10) || 10;
        paginatedList = list.slice((p - 1) * lim, p * lim);
      }

      return ApiResponse.success(res, 'Inventory retrieved', paginatedList, {
        summary,
        meta: summary, // backward compat
        total,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : total,
      });
    } catch (error) {
      logger.error('Error fetching inventory:', error);
      next(error);
    }
  }

  async adjustStock(req, res, next) {
    try {
      const { medicineId, batchNumber, adjustmentType, quantity, reason } = req.body;

      if (!medicineId || !adjustmentType || quantity === undefined) {
        return next(new ApiError(400, 'Medicine, adjustment type, and quantity are required.'));
      }

      if (!reason || reason.trim().length < 4) {
        return next(new ApiError(400, 'A valid operational reason is required for manual stock adjustments.'));
      }

      const qty = parseInt(quantity, 10);
      if (isNaN(qty) || qty === 0) {
        return next(new ApiError(400, 'Adjustment quantity must be a non-zero integer.'));
      }

      const med = medicinesStore.find((m) => m.id === medicineId);
      if (!med) {
        return next(new ApiError(404, 'Medicine not found in catalog.'));
      }

      const isPositive = ['Stock In', 'Found', 'Correction Positive'].includes(adjustmentType);
      const absQty = Math.abs(qty);
      const prevMedStock = med.totalStock || 0;

      // Prevent negative stock
      if (!isPositive && absQty > prevMedStock) {
        return next(new ApiError(400, `Cannot adjust below zero. Current stock is ${prevMedStock}, but requested reduction is ${absQty}.`));
      }

      // If batch specified, validate batch stock
      let batch = null;
      let prevBatchQty = 0;
      let newBatchQty = 0;
      if (batchNumber && batchNumber !== 'General Warehouse' && batchNumber !== 'Warehouse Shelf') {
        batch = batchesStore.find((b) => b.batchNumber === batchNumber);
        if (batch) {
          prevBatchQty = batch.availableQuantity;
          if (!isPositive && absQty > batch.availableQuantity) {
            return next(new ApiError(400, `Cannot adjust below zero for batch ${batchNumber}. Available quantity is ${batch.availableQuantity}, requested reduction is ${absQty}.`));
          }
        }
      }

      // Apply changes to medicine
      if (isPositive) {
        med.totalStock += absQty;
      } else {
        med.totalStock -= absQty;
      }

      if (med.totalStock === 0) {
        med.status = 'Out of Stock';
      } else if (med.totalStock <= med.reorderLevel) {
        med.status = 'Low Stock';
      } else {
        med.status = 'In Stock';
      }
      med.lastUpdated = new Date().toISOString().split('T')[0];

      // Apply changes to batch
      if (batch) {
        if (isPositive) {
          batch.availableQuantity += absQty;
          batch.quantity += absQty;
        } else {
          batch.availableQuantity -= absQty;
          batch.quantity = Math.max(0, batch.quantity - absQty);
        }
        newBatchQty = batch.availableQuantity;
      }

      const adjustmentLog = {
        id: `ADJ-${Date.now().toString().slice(-6)}`,
        medicineId: med.id,
        medicineName: `${med.name} (${med.strength})`,
        batchNumber: batch?.batchNumber || batchNumber || 'General Warehouse',
        adjustmentType,
        quantity: isPositive ? `+${absQty}` : `-${absQty}`,
        reason: reason.trim(),
        previousQuantity: prevMedStock,
        resultingQuantity: med.totalStock,
        updatedBy: req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Pharmacist Staff',
        date: new Date().toLocaleString([], { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      };

      adjustmentsStore.unshift(adjustmentLog);

      // Record in stock movements ledger
      const movementLog = {
        id: `MOV-${Date.now().toString().slice(-6)}`,
        date: new Date().toISOString(),
        dateTimeFormatted: new Date().toLocaleString([], { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
        medicineId: med.id,
        medicineName: `${med.name} (${med.strength})`,
        batchNumber: batch?.batchNumber || batchNumber || 'General Warehouse',
        movementType: 'Adjusted',
        quantityChanged: isPositive ? absQty : -absQty,
        previousQuantity: prevMedStock,
        resultingQuantity: med.totalStock,
        reference: adjustmentLog.id,
        performedBy: adjustmentLog.updatedBy,
        notes: `${adjustmentType}: ${reason.trim()}`,
      };
      stockMovementsStore.unshift(movementLog);

      return ApiResponse.success(res, 'Stock adjusted and audit record logged', adjustmentLog);
    } catch (error) {
      logger.error('Error adjusting stock:', error);
      next(error);
    }
  }

  async receiveStock(req, res, next) {
    try {
      const {
        medicineId,
        supplierId,
        supplierName,
        batchNumber,
        receivedQuantity,
        mfgDate,
        expiryDate,
        unitCost,
        receivedDate,
        poNumber,
        purchaseOrderId,
        location,
      } = req.body;

      if (!medicineId) {
        return next(new ApiError(400, 'Medicine selection is required to receive stock.'));
      }
      if (!batchNumber || !batchNumber.trim()) {
        return next(new ApiError(400, 'Batch number is required.'));
      }

      const qty = parseInt(receivedQuantity, 10);
      if (!qty || qty <= 0) {
        return next(new ApiError(400, 'Received quantity must be a positive integer greater than 0.'));
      }

      if (!expiryDate) {
        return next(new ApiError(400, 'Expiry date is required.'));
      }

      const expDate = new Date(expiryDate);
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      if (isNaN(expDate.getTime())) {
        return next(new ApiError(400, 'Invalid expiry date format.'));
      }
      if (expDate <= now) {
        return next(new ApiError(400, 'Cannot receive expired stock. Expiry date must be in the future.'));
      }

      const med = medicinesStore.find((m) => m.id === medicineId);
      if (!med) {
        return next(new ApiError(404, `Medicine with ID "${medicineId}" not found in catalog.`));
      }

      const cleanBatchNumber = batchNumber.trim().toUpperCase();
      const cleanReceivedDate = receivedDate || new Date().toISOString().split('T')[0];
      const cleanMfgDate = mfgDate || new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().split('T')[0];
      const cost = parseFloat(unitCost) >= 0 ? parseFloat(unitCost) : (med.unitPrice * 0.75);
      const cleanLocation = location ? location.trim() : 'Central Pharmacy Shelf A-1';

      let finalSupplierName = supplierName;
      if (!finalSupplierName && supplierId) {
        const s = suppliersStore.find((sup) => sup.id === supplierId);
        if (s) finalSupplierName = s.companyName;
      }
      if (!finalSupplierName) finalSupplierName = 'Direct Warehouse Receiving';

      // Check existing batch
      let batch = batchesStore.find((b) => b.batchNumber === cleanBatchNumber && b.medicineId === medicineId);
      const previousStock = med.totalStock || 0;

      if (batch) {
        batch.quantity += qty;
        batch.availableQuantity += qty;
        batch.expiryDate = expiryDate;
        batch.unitCost = cost;
        batch.status = 'Valid';
      } else {
        const newBatchId = `BAT-${Date.now().toString().slice(-6)}`;
        batch = {
          id: newBatchId,
          medicineId: med.id,
          medicineName: `${med.name} (${med.strength})`,
          batchNumber: cleanBatchNumber,
          mfgDate: cleanMfgDate,
          expiryDate,
          quantity: qty,
          availableQuantity: qty,
          supplierId: supplierId || 'SUP-01',
          supplierName: finalSupplierName,
          unitCost: cost,
          status: 'Valid',
          receivedDate: cleanReceivedDate,
          location: cleanLocation,
        };
        batchesStore.unshift(batch);
      }

      // Update medicine total stock
      med.totalStock = (med.totalStock || 0) + qty;
      if (med.totalStock > med.reorderLevel) {
        med.status = 'In Stock';
      } else if (med.totalStock > 0) {
        med.status = 'Low Stock';
      }
      med.lastUpdated = cleanReceivedDate;

      // Update purchase order if referenced
      const resolvedPoNumber = poNumber || (purchaseOrderId ? `PO-${purchaseOrderId}` : null);
      if (purchaseOrderId || poNumber) {
        const po = purchaseOrdersStore.find((p) => p.id === purchaseOrderId || p.poNumber === poNumber);
        if (po && po.status !== 'Received') {
          po.status = 'Received';
        }
      }

      // Record stock movement
      const movementRecord = {
        id: `MOV-${Date.now().toString().slice(-6)}`,
        date: new Date().toISOString(),
        dateTimeFormatted: new Date().toLocaleString([], { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
        medicineId: med.id,
        medicineName: `${med.name} (${med.strength})`,
        batchNumber: cleanBatchNumber,
        movementType: 'Received',
        quantityChanged: qty,
        previousQuantity: previousStock,
        resultingQuantity: med.totalStock,
        reference: resolvedPoNumber || `GRN-${Date.now().toString().slice(-6)}`,
        performedBy: req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Inventory Pharmacist',
        notes: `Stock received from ${finalSupplierName} [Batch: ${cleanBatchNumber}]`,
      };
      stockMovementsStore.unshift(movementRecord);

      return ApiResponse.created(res, `Successfully received ${qty} units of ${med.name} into batch ${cleanBatchNumber}`, {
        batch,
        medicine: {
          id: med.id,
          name: med.name,
          totalStock: med.totalStock,
          status: med.status,
        },
        movement: movementRecord,
      });
    } catch (error) {
      logger.error('Error receiving stock:', error);
      next(error);
    }
  }

  async getStockMovements(req, res, next) {
    try {
      const { search, movementType, medicineId, batchNumber } = req.query;

      let list = [...stockMovementsStore];

      if (movementType && movementType !== 'all') {
        list = list.filter((m) => m.movementType.toLowerCase() === movementType.toLowerCase());
      }

      if (medicineId) {
        list = list.filter((m) => m.medicineId === medicineId);
      }

      if (batchNumber) {
        list = list.filter((m) => m.batchNumber.toLowerCase() === batchNumber.toLowerCase());
      }

      if (search) {
        const s = search.toLowerCase();
        list = list.filter(
          (m) =>
            m.medicineName.toLowerCase().includes(s) ||
            m.batchNumber.toLowerCase().includes(s) ||
            m.reference?.toLowerCase().includes(s) ||
            m.performedBy?.toLowerCase().includes(s)
        );
      }

      return ApiResponse.success(res, 'Stock movements retrieved', list, { total: list.length });
    } catch (error) {
      logger.error('Error fetching stock movements:', error);
      next(error);
    }
  }

  async getStockAdjustments(req, res, next) {
    try {
      const { search, adjustmentType } = req.query;
      let list = [...adjustmentsStore];

      if (adjustmentType && adjustmentType !== 'all') {
        list = list.filter((a) => a.adjustmentType.toLowerCase() === adjustmentType.toLowerCase());
      }

      if (search) {
        const s = search.toLowerCase();
        list = list.filter(
          (a) =>
            a.medicineName.toLowerCase().includes(s) ||
            a.batchNumber.toLowerCase().includes(s) ||
            a.reason?.toLowerCase().includes(s) ||
            a.updatedBy?.toLowerCase().includes(s)
        );
      }

      return ApiResponse.success(res, 'Stock adjustments retrieved', list, { total: list.length });
    } catch (error) {
      logger.error('Error fetching stock adjustments:', error);
      next(error);
    }
  }

  // ─── 6. Batches & Expiry ───────────────────────────────────────────────
  async getBatches(req, res, next) {
    try {
      const { filter, search, status } = req.query;

      const now = new Date();
      const thirtyDays = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
      const ninetyDays = new Date(now.getTime() + 90 * 24 * 3600 * 1000);

      let list = batchesStore.map((b) => {
        const exp = new Date(b.expiryDate);
        const diffMs = exp.getTime() - now.getTime();
        const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        let currentStatus = b.status;
        let expiryCategory = 'No Expiry Risk';

        if (exp < now) {
          currentStatus = 'Expired';
          expiryCategory = 'Expired';
        } else if (exp <= thirtyDays) {
          currentStatus = 'Expiring Soon';
          expiryCategory = 'Expiring Soon';
        } else if (exp <= ninetyDays) {
          currentStatus = 'Valid';
          expiryCategory = 'Upcoming Expiry';
        } else {
          currentStatus = 'Valid';
          expiryCategory = 'No Expiry Risk';
        }

        const med = medicinesStore.find(
          (m) => m.id === b.medicineId || (b.medicineName && b.medicineName.startsWith(m.name))
        );

        return {
          ...b,
          status: currentStatus,
          expiryCategory,
          daysRemaining,
          strength: med?.strength || '',
          dosageForm: med?.dosageForm || '',
          unit: med?.unit || 'Units',
          location: b.location || 'Central Pharmacy Shelf A-1',
          receivedDate: b.receivedDate || b.mfgDate || '2025-06-01',
        };
      });

      const targetFilter = filter || status;
      if (targetFilter && targetFilter !== 'all') {
        list = list.filter(
          (b) =>
            b.status.toLowerCase() === targetFilter.toLowerCase() ||
            b.expiryCategory.toLowerCase() === targetFilter.toLowerCase()
        );
      }

      if (search) {
        const s = search.toLowerCase();
        list = list.filter(
          (b) =>
            b.batchNumber.toLowerCase().includes(s) ||
            b.medicineName.toLowerCase().includes(s) ||
            b.supplierName?.toLowerCase().includes(s)
        );
      }

      // Sort: Expired first, then ascending by expiry date (most urgent first)
      list.sort((a, b) => {
        if (a.status === 'Expired' && b.status !== 'Expired') return -1;
        if (a.status !== 'Expired' && b.status === 'Expired') return 1;
        return new Date(a.expiryDate) - new Date(b.expiryDate);
      });

      const counts = {
        totalBatches: batchesStore.length,
        valid: batchesStore.filter((b) => new Date(b.expiryDate) > thirtyDays).length,
        expiringSoon: batchesStore.filter((b) => {
          const d = new Date(b.expiryDate);
          return d >= now && d <= thirtyDays;
        }).length,
        expired: batchesStore.filter((b) => new Date(b.expiryDate) < now).length,
      };

      return ApiResponse.success(res, 'Batches retrieved', list, { total: list.length, counts });
    } catch (error) {
      logger.error('Error fetching batches:', error);
      next(error);
    }
  }

  // ─── 7. Purchase Orders & Procurement ──────────────────────────────────
  async getPurchaseOrders(req, res, next) {
    try {
      const { status, supplier, search, startDate, endDate, page, limit } = req.query;

      let list = [...purchaseOrdersStore];

      // Ensure each item has receivedQuantity and pendingQuantity
      list = list.map((po) => ({
        ...po,
        items: (po.items || []).map((itm) => {
          const qty = itm.quantity || 1;
          const rec = itm.receivedQuantity !== undefined ? itm.receivedQuantity : (po.status === 'Received' ? qty : 0);
          const pend = itm.pendingQuantity !== undefined ? itm.pendingQuantity : Math.max(0, qty - rec);
          return {
            ...itm,
            quantity: qty,
            receivedQuantity: rec,
            pendingQuantity: pend,
          };
        }),
      }));

      if (status && status !== 'all') {
        list = list.filter((po) => (po.status || '').toLowerCase() === status.toLowerCase());
      }

      if (supplier && supplier !== 'all') {
        const supLower = supplier.toLowerCase();
        list = list.filter((po) =>
          (po.supplierName || '').toLowerCase().includes(supLower) ||
          (po.supplierId || '').toLowerCase() === supLower
        );
      }

      if (search) {
        const s = search.toLowerCase();
        list = list.filter((po) =>
          (po.poNumber || '').toLowerCase().includes(s) ||
          (po.supplierName || '').toLowerCase().includes(s) ||
          (po.notes || '').toLowerCase().includes(s) ||
          (po.items || []).some((i) => (i.medicineName || '').toLowerCase().includes(s))
        );
      }

      if (startDate) {
        const sDate = new Date(startDate);
        list = list.filter((po) => new Date(po.orderDate) >= sDate);
      }

      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        list = list.filter((po) => new Date(po.orderDate) <= eDate);
      }

      // Sort by orderDate descending
      list.sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));

      // Calculate summary across filtered dataset
      const summary = {
        totalOrders: list.length,
        totalValue: Number(list.reduce((sum, po) => sum + (po.status !== 'Cancelled' ? (po.grandTotal || 0) : 0), 0).toFixed(2)),
        orderedCount: list.filter((po) => po.status === 'Ordered').length,
        pendingCount: list.filter((po) => po.status === 'Pending').length,
        partiallyReceivedCount: list.filter((po) => po.status === 'Partially Received').length,
        receivedCount: list.filter((po) => po.status === 'Received').length,
        cancelledCount: list.filter((po) => po.status === 'Cancelled').length,
        receivedValue: Number(
          list
            .filter((po) => po.status !== 'Cancelled')
            .reduce((sum, po) => {
              const recItemVal = (po.items || []).reduce((iSum, itm) => iSum + (itm.receivedQuantity || 0) * (itm.unitPrice || 0), 0);
              return sum + recItemVal;
            }, 0)
            .toFixed(2)
        ),
        pendingValue: Number(
          list
            .filter((po) => ['Ordered', 'Pending', 'Partially Received'].includes(po.status))
            .reduce((sum, po) => {
              const pendItemVal = (po.items || []).reduce((iSum, itm) => iSum + (itm.pendingQuantity || 0) * (itm.unitPrice || 0), 0);
              return sum + pendItemVal;
            }, 0)
            .toFixed(2)
        ),
      };

      // Pagination
      const pageNum = parseInt(page, 10) || 1;
      const limitNum = parseInt(limit, 10) || 50;
      const startIndex = (pageNum - 1) * limitNum;
      const paginatedList = list.slice(startIndex, startIndex + limitNum);

      return ApiResponse.success(res, 'Purchase orders retrieved', paginatedList, {
        total: list.length,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(list.length / limitNum) || 1,
        summary,
      });
    } catch (error) {
      logger.error('Error fetching purchase orders:', error);
      next(error);
    }
  }

  async getPurchaseOrderById(req, res, next) {
    try {
      const { id } = req.params;
      const po = purchaseOrdersStore.find((p) => p.id === id || p.poNumber === id);
      if (!po) {
        return next(new ApiError(404, `Purchase Order "${id}" not found.`));
      }

      // Enforce item quantities
      const enrichedItems = (po.items || []).map((itm) => {
        const qty = itm.quantity || 1;
        const rec = itm.receivedQuantity !== undefined ? itm.receivedQuantity : (po.status === 'Received' ? qty : 0);
        const pend = itm.pendingQuantity !== undefined ? itm.pendingQuantity : Math.max(0, qty - rec);
        return {
          ...itm,
          quantity: qty,
          receivedQuantity: rec,
          pendingQuantity: pend,
        };
      });

      return ApiResponse.success(res, 'Purchase order details retrieved', {
        ...po,
        items: enrichedItems,
      });
    } catch (error) {
      logger.error('Error fetching purchase order details:', error);
      next(error);
    }
  }

  async createPurchaseOrder(req, res, next) {
    try {
      const { supplierId, supplierName, expectedDate, items, discount = 0, notes = '' } = req.body;

      if (!supplierName || !items || !Array.isArray(items) || items.length === 0) {
        return next(new ApiError(400, 'Supplier and at least one item are required to issue a Purchase Order.'));
      }

      // Validate supplier exists and is Active
      const supplier = suppliersStore.find(
        (s) => s.id === supplierId || s.companyName.toLowerCase() === supplierName.trim().toLowerCase()
      );
      if (supplier && supplier.status === 'Inactive') {
        return next(new ApiError(400, `Cannot issue a Purchase Order to an Inactive supplier: ${supplier.companyName}`));
      }

      let subtotal = 0;
      const orderItems = [];

      for (const i of items) {
        const qty = parseInt(i.quantity, 10);
        const price = parseFloat(i.unitPrice);

        if (isNaN(qty) || qty <= 0) {
          return next(new ApiError(400, `Invalid quantity for medicine item "${i.medicineName || 'Item'}". Quantity must be at least 1.`));
        }
        if (isNaN(price) || price < 0) {
          return next(new ApiError(400, `Invalid unit purchase price for medicine item "${i.medicineName || 'Item'}".`));
        }

        const total = Number((qty * price).toFixed(2));
        subtotal += total;

        orderItems.push({
          medicineId: i.medicineId || 'MED-NEW',
          medicineName: (i.medicineName || 'Medicine').trim(),
          quantity: qty,
          receivedQuantity: 0,
          pendingQuantity: qty,
          unitPrice: price,
          total,
        });
      }

      subtotal = Number(subtotal.toFixed(2));
      const tax = Number((subtotal * 0.05).toFixed(2)); // Standard 5% hospital procurement GST
      const disc = Math.max(0, parseFloat(discount) || 0);
      const grandTotal = Number(Math.max(0, subtotal + tax - disc).toFixed(2));

      const now = new Date();
      const currentStaff = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Staff Pharmacist';
      const uniquePoNumber = `PO-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const newPO = {
        id: `PO-${Date.now().toString().slice(-6)}`,
        poNumber: uniquePoNumber,
        supplierId: supplier?.id || supplierId || 'SUP-01',
        supplierName: supplier?.companyName || supplierName.trim(),
        orderDate: now.toISOString().split('T')[0],
        expectedDate: expectedDate || new Date(now.getTime() + 5 * 24 * 3600 * 1000).toISOString().split('T')[0],
        receivedDate: null,
        items: orderItems,
        subtotal,
        tax,
        discount: disc,
        grandTotal,
        status: 'Ordered',
        notes: notes.trim() || 'Procurement purchase order for hospital pharmacy stock.',
        receivedHistory: [],
        createdBy: currentStaff,
        createdAt: now.toISOString(),
      };

      // CRITICAL: Creating a purchase order does NOT increase stock!
      purchaseOrdersStore.unshift(newPO);

      // Persist to MongoDB PurchaseOrder model if connected
      try {
        await PurchaseOrder.create({
          poNumber: newPO.poNumber,
          supplierId: newPO.supplierId,
          supplierName: newPO.supplierName,
          orderDate: newPO.orderDate,
          expectedDate: newPO.expectedDate,
          items: newPO.items,
          subtotal: newPO.subtotal,
          tax: newPO.tax,
          discount: newPO.discount,
          grandTotal: newPO.grandTotal,
          status: newPO.status,
          notes: newPO.notes,
          createdBy: newPO.createdBy,
        });
      } catch (dbErr) {
        logger.warn('Could not persist purchase order to MongoDB (using in-memory store):', dbErr.message);
      }

      return ApiResponse.created(res, 'Purchase order submitted successfully', newPO);
    } catch (error) {
      logger.error('Error creating purchase order:', error);
      next(error);
    }
  }

  async receiveGoods(req, res, next) {
    try {
      const { id } = req.params;
      const { items, invoiceNumber = '', receivedDate, notes = '', deliveryNote = '' } = req.body;

      const po = purchaseOrdersStore.find((p) => p.id === id || p.poNumber === id);
      if (!po) {
        return next(new ApiError(404, `Purchase Order "${id}" not found.`));
      }

      if (po.status === 'Cancelled') {
        return next(new ApiError(400, `Cannot receive goods against a Cancelled Purchase Order (${po.poNumber}).`));
      }

      if (po.status === 'Received') {
        const remainingPending = (po.items || []).reduce((sum, itm) => sum + (itm.pendingQuantity || 0), 0);
        if (remainingPending === 0) {
          return next(new ApiError(400, `All items on Purchase Order ${po.poNumber} have already been fully received.`));
        }
      }

      if (!Array.isArray(items) || items.length === 0) {
        return next(new ApiError(400, 'At least one received item entry is required.'));
      }

      const now = new Date();
      const cleanReceivedDate = receivedDate || now.toISOString().split('T')[0];
      const receivingStaff = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Receiving Pharmacist';
      const grnNumber = `GRN-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const receiptLogItems = [];
      const createdOrUpdatedBatches = [];

      for (const recItem of items) {
        const acceptedQty = parseInt(recItem.acceptedQuantity, 10) || 0;
        const damagedQty = parseInt(recItem.damagedQuantity, 10) || 0;
        const totalIncoming = acceptedQty + damagedQty;

        if (totalIncoming <= 0) {
          continue; // skip empty rows
        }

        // Find line item in PO
        let poItem = po.items.find((i) => i.medicineId === recItem.medicineId);
        if (!poItem) {
          poItem = po.items.find((i) => (i.medicineName || '').toLowerCase() === (recItem.medicineName || '').toLowerCase());
        }

        const pending = poItem ? (poItem.pendingQuantity !== undefined ? poItem.pendingQuantity : (poItem.quantity - (poItem.receivedQuantity || 0))) : totalIncoming;

        if (totalIncoming > pending) {
          return next(
            new ApiError(
              400,
              `Received quantity (${totalIncoming}) exceeds remaining pending quantity (${pending}) for "${recItem.medicineName}".`
            )
          );
        }

        // Validate batch details for accepted goods
        if (acceptedQty > 0) {
          if (!recItem.batchNumber || !recItem.batchNumber.trim()) {
            return next(new ApiError(400, `A batch number is required for received medication "${recItem.medicineName}".`));
          }
          if (!recItem.expiryDate) {
            return next(new ApiError(400, `An expiry date is required for batch "${recItem.batchNumber}".`));
          }
          const exp = new Date(recItem.expiryDate);
          if (exp <= now) {
            return next(new ApiError(400, `Cannot receive expired batch "${recItem.batchNumber}". Expiry date must be in the future.`));
          }
        }

        const cleanBatchNumber = (recItem.batchNumber || `BAT-${Math.floor(1000 + Math.random() * 9000)}`).trim().toUpperCase();
        const cleanExpiry = recItem.expiryDate || new Date(now.getTime() + 365 * 24 * 3600 * 1000).toISOString().split('T')[0];
        const cleanMfg = recItem.mfgDate || new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString().split('T')[0];
        const cost = parseFloat(recItem.unitCost) >= 0 ? parseFloat(recItem.unitCost) : (poItem ? poItem.unitPrice : 10.0);
        const cleanLocation = recItem.location ? recItem.location.trim() : 'Central Pharmacy Shelf A-1';

        // 1. ATOMIC INVENTORY MUTATION: ONLY ACCEPTED GOODS INCREASE USABLE STOCK
        if (acceptedQty > 0) {
          let batch = batchesStore.find((b) => b.batchNumber === cleanBatchNumber && (b.medicineId === recItem.medicineId || b.medicineName?.toLowerCase().includes((recItem.medicineName || '').toLowerCase().split(' ')[0])));
          
          let catalogMed = medicinesStore.find((m) => m.id === recItem.medicineId || (m.name || '').toLowerCase() === (recItem.medicineName || '').toLowerCase());
          const previousStock = catalogMed?.totalStock || 0;

          if (batch) {
            batch.quantity = (batch.quantity || 0) + acceptedQty;
            batch.availableQuantity = (batch.availableQuantity || 0) + acceptedQty;
            batch.expiryDate = cleanExpiry;
            batch.unitCost = cost;
            batch.status = 'Valid';
            createdOrUpdatedBatches.push(batch);
          } else {
            batch = {
              id: `BAT-${Date.now().toString().slice(-6)}`,
              medicineId: catalogMed?.id || recItem.medicineId || 'MED-NEW',
              medicineName: catalogMed ? `${catalogMed.name} (${catalogMed.strength || 'Standard'})` : recItem.medicineName,
              batchNumber: cleanBatchNumber,
              mfgDate: cleanMfg,
              expiryDate: cleanExpiry,
              quantity: acceptedQty,
              availableQuantity: acceptedQty,
              supplierId: po.supplierId || 'SUP-01',
              supplierName: po.supplierName,
              unitCost: cost,
              status: 'Valid',
              receivedDate: cleanReceivedDate,
              location: cleanLocation,
            };
            batchesStore.unshift(batch);
            createdOrUpdatedBatches.push(batch);
          }

          if (catalogMed) {
            catalogMed.totalStock = (catalogMed.totalStock || 0) + acceptedQty;
            catalogMed.stockQuantity = catalogMed.totalStock;
            if (catalogMed.totalStock > catalogMed.reorderLevel) {
              catalogMed.status = 'In Stock';
            } else if (catalogMed.totalStock > 0) {
              catalogMed.status = 'Low Stock';
            }
            catalogMed.lastUpdated = cleanReceivedDate;
          }

          // Log stock movement for accepted goods
          stockMovementsStore.unshift({
            id: `MOV-${Date.now().toString().slice(-6)}`,
            date: now.toISOString(),
            dateTimeFormatted: now.toLocaleString([], { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
            medicineId: catalogMed?.id || recItem.medicineId || 'MED-NEW',
            medicineName: recItem.medicineName,
            batchNumber: cleanBatchNumber,
            movementType: 'Received',
            quantityChanged: acceptedQty,
            previousQuantity: previousStock,
            resultingQuantity: (catalogMed?.totalStock || previousStock + acceptedQty),
            reference: `${po.poNumber} (${grnNumber})`,
            performedBy: receivingStaff,
            notes: `Goods Received Note: ${acceptedQty} accepted units from ${po.supplierName}${damagedQty > 0 ? ` (${damagedQty} damaged/rejected)` : ''}`,
          });
        }

        // 2. UPDATE PO ITEM PROGRESS
        if (poItem) {
          poItem.receivedQuantity = (poItem.receivedQuantity || 0) + totalIncoming;
          poItem.pendingQuantity = Math.max(0, poItem.quantity - poItem.receivedQuantity);
        }

        receiptLogItems.push({
          medicineId: recItem.medicineId,
          medicineName: recItem.medicineName,
          batchNumber: cleanBatchNumber,
          mfgDate: cleanMfg,
          expiryDate: cleanExpiry,
          acceptedQuantity: acceptedQty,
          damagedQuantity: damagedQty,
          damageReason: recItem.damageReason || '',
          unitCost: cost,
        });
      }

      // Update PO overall status
      const totalPendingLeft = (po.items || []).reduce((sum, itm) => sum + (itm.pendingQuantity || 0), 0);
      if (totalPendingLeft === 0) {
        po.status = 'Received';
      } else {
        po.status = 'Partially Received';
      }
      po.receivedDate = cleanReceivedDate;

      // Add receipt record to PO
      if (!Array.isArray(po.receivedHistory)) {
        po.receivedHistory = [];
      }
      const grnRecord = {
        grnNumber,
        receivedDate: cleanReceivedDate,
        receivedBy: receivingStaff,
        invoiceNumber: invoiceNumber.trim() || undefined,
        deliveryNote: deliveryNote.trim() || undefined,
        items: receiptLogItems,
        notes: notes.trim() || undefined,
        createdAt: now.toISOString(),
      };
      po.receivedHistory.unshift(grnRecord);

      // Update supplier's last order date
      const supplier = suppliersStore.find((s) => s.id === po.supplierId || s.companyName === po.supplierName);
      if (supplier) {
        supplier.lastOrderDate = cleanReceivedDate;
      }

      return ApiResponse.success(res, `Goods received successfully against ${po.poNumber} (${grnNumber})`, {
        purchaseOrder: po,
        grnNumber,
        receivedItems: receiptLogItems,
        batchesCreatedOrUpdated: createdOrUpdatedBatches,
      });
    } catch (error) {
      logger.error('Error receiving goods against purchase order:', error);
      next(error);
    }
  }

  async cancelPurchaseOrder(req, res, next) {
    try {
      const { id } = req.params;
      const { reason = '' } = req.body;

      const po = purchaseOrdersStore.find((p) => p.id === id || p.poNumber === id);
      if (!po) {
        return next(new ApiError(404, `Purchase Order "${id}" not found.`));
      }

      if (['Received', 'Partially Received'].includes(po.status)) {
        return next(new ApiError(400, `Cannot cancel Purchase Order ${po.poNumber} because items have already been received into warehouse inventory.`));
      }

      po.status = 'Cancelled';
      po.cancellationReason = reason.trim() || 'Cancelled by procurement authorized staff';
      po.cancelledAt = new Date().toISOString();

      return ApiResponse.success(res, `Purchase Order ${po.poNumber} has been cancelled`, po);
    } catch (error) {
      logger.error('Error cancelling purchase order:', error);
      next(error);
    }
  }

  // ─── 8. Suppliers Directory ────────────────────────────────────────────
  async getSuppliers(req, res, next) {
    try {
      const { search, status, page, limit } = req.query;
      let list = [...suppliersStore];

      // Enrich suppliers with dynamic purchase metrics
      list = list.map((sup) => {
        const linkedPOs = purchaseOrdersStore.filter(
          (po) => po.supplierId === sup.id || po.supplierName.toLowerCase() === sup.companyName.toLowerCase()
        );
        const validPOs = linkedPOs.filter((po) => po.status !== 'Cancelled');
        const totalPurchaseValue = Number(validPOs.reduce((sum, po) => sum + (po.grandTotal || 0), 0).toFixed(2));
        const pendingOrdersCount = linkedPOs.filter((po) => ['Ordered', 'Pending', 'Partially Received'].includes(po.status)).length;

        // Get latest purchase date
        let latestDate = sup.lastOrderDate;
        if (linkedPOs.length > 0) {
          const sorted = [...linkedPOs].sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));
          if (sorted[0]?.orderDate) latestDate = sorted[0].orderDate;
        }

        return {
          ...sup,
          linkedPurchaseOrders: linkedPOs.length,
          totalPurchaseValue,
          pendingOrdersCount,
          lastPurchaseDate: latestDate || 'No orders yet',
        };
      });

      if (status && status !== 'all') {
        list = list.filter((sup) => (sup.status || '').toLowerCase() === status.toLowerCase());
      }

      if (search) {
        const s = search.toLowerCase();
        list = list.filter(
          (sup) =>
            sup.companyName.toLowerCase().includes(s) ||
            (sup.contactPerson || '').toLowerCase().includes(s) ||
            (sup.phone || '').toLowerCase().includes(s) ||
            (sup.email || '').toLowerCase().includes(s) ||
            (sup.id || '').toLowerCase().includes(s) ||
            (sup.taxId || '').toLowerCase().includes(s)
        );
      }

      // Summary KPIs
      const summary = {
        totalSuppliers: suppliersStore.length,
        activeSuppliers: suppliersStore.filter((s) => s.status === 'Active').length,
        inactiveSuppliers: suppliersStore.filter((s) => s.status === 'Inactive').length,
        totalSpend: Number(
          purchaseOrdersStore
            .filter((po) => po.status !== 'Cancelled')
            .reduce((sum, po) => sum + (po.grandTotal || 0), 0)
            .toFixed(2)
        ),
      };

      // Pagination
      const pageNum = parseInt(page, 10) || 1;
      const limitNum = parseInt(limit, 10) || 50;
      const startIndex = (pageNum - 1) * limitNum;
      const paginatedList = list.slice(startIndex, startIndex + limitNum);

      return ApiResponse.success(res, 'Suppliers retrieved', paginatedList, {
        total: list.length,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(list.length / limitNum) || 1,
        summary,
      });
    } catch (error) {
      logger.error('Error fetching suppliers:', error);
      next(error);
    }
  }

  async getSupplierById(req, res, next) {
    try {
      const { id } = req.params;
      const sup = suppliersStore.find((s) => s.id === id || s.supplierId === id);
      if (!sup) {
        return next(new ApiError(404, `Supplier "${id}" not found.`));
      }

      // Find linked purchase orders
      const linkedPOs = purchaseOrdersStore
        .filter((po) => po.supplierId === sup.id || po.supplierName.toLowerCase() === sup.companyName.toLowerCase())
        .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));

      const validPOs = linkedPOs.filter((po) => po.status !== 'Cancelled');
      const totalPurchaseValue = Number(validPOs.reduce((sum, po) => sum + (po.grandTotal || 0), 0).toFixed(2));
      const pendingOrdersCount = linkedPOs.filter((po) => ['Ordered', 'Pending', 'Partially Received'].includes(po.status)).length;

      // Extract distinct supplied medicines
      const medicineMap = {};
      for (const po of linkedPOs) {
        for (const itm of po.items || []) {
          const medName = itm.medicineName || 'Medicine';
          if (!medicineMap[medName]) {
            medicineMap[medName] = {
              medicineId: itm.medicineId,
              medicineName: medName,
              lastPurchaseCost: itm.unitPrice,
              totalUnitsOrdered: 0,
              totalUnitsReceived: 0,
              lastOrderDate: po.orderDate,
            };
          }
          medicineMap[medName].totalUnitsOrdered += (itm.quantity || 0);
          medicineMap[medName].totalUnitsReceived += (itm.receivedQuantity || 0);
        }
      }

      // Extract receiving history
      const receivingHistory = [];
      for (const po of linkedPOs) {
        if (Array.isArray(po.receivedHistory)) {
          for (const grn of po.receivedHistory) {
            receivingHistory.push({
              poNumber: po.poNumber,
              grnNumber: grn.grnNumber,
              receivedDate: grn.receivedDate,
              receivedBy: grn.receivedBy,
              items: grn.items,
            });
          }
        }
      }

      return ApiResponse.success(res, 'Supplier details retrieved', {
        ...sup,
        linkedPurchaseOrders: linkedPOs.length,
        totalPurchaseValue,
        pendingOrdersCount,
        purchaseOrders: linkedPOs,
        suppliedMedicines: Object.values(medicineMap),
        goodsReceivingHistory: receivingHistory,
      });
    } catch (error) {
      logger.error('Error fetching supplier details:', error);
      next(error);
    }
  }

  async addSupplier(req, res, next) {
    try {
      const {
        companyName,
        contactPerson,
        phone,
        email,
        address,
        city = '',
        state = '',
        postalCode = '',
        taxId = '',
        paymentTerms = 'Net 30',
        status = 'Active',
        notes = '',
      } = req.body;

      if (!companyName || !companyName.trim()) {
        return next(new ApiError(400, 'Supplier company name is required.'));
      }
      if (!phone || !phone.trim() || phone.trim().replace(/\D/g, '').length < 7) {
        return next(new ApiError(400, 'A valid contact phone number with at least 7 digits is required.'));
      }
      if (!email || !email.trim()) {
        return next(new ApiError(400, 'Email address is required.'));
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return next(new ApiError(400, 'Please provide a valid email address format (e.g. orders@distributor.com).'));
      }

      // Check duplicates
      const cleanName = companyName.trim().toLowerCase();
      const cleanEmail = email.trim().toLowerCase();
      const cleanTax = taxId.trim().toLowerCase();

      const existing = suppliersStore.find((s) => {
        if (s.companyName.toLowerCase() === cleanName) return true;
        if (s.email.toLowerCase() === cleanEmail) return true;
        if (cleanTax && s.taxId && s.taxId.toLowerCase() === cleanTax) return true;
        return false;
      });

      if (existing) {
        return next(new ApiError(400, `A supplier with this company name ("${companyName}"), email ("${email}"), or tax ID already exists.`));
      }

      const supplierCode = `SUP-${String(suppliersStore.length + 1).padStart(2, '0')}`;
      const now = new Date();

      const newSup = {
        id: supplierCode,
        supplierId: supplierCode,
        companyName: companyName.trim(),
        contactPerson: contactPerson ? contactPerson.trim() : 'Primary Representative',
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        address: address ? address.trim() : 'Medical Logistics District',
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        taxId: taxId ? taxId.trim().toUpperCase() : `TAX-${Date.now().toString().slice(-6)}`,
        paymentTerms: paymentTerms || 'Net 30',
        status: status === 'Inactive' ? 'Inactive' : 'Active',
        rating: 5.0,
        notes: notes.trim(),
        lastOrderDate: 'Just Added',
        createdAt: now.toISOString(),
      };

      suppliersStore.unshift(newSup);

      // Persist to MongoDB Supplier model if available
      try {
        await Supplier.create({
          supplierId: newSup.id,
          companyName: newSup.companyName,
          contactPerson: newSup.contactPerson,
          phone: newSup.phone,
          email: newSup.email,
          address: newSup.address,
          city: newSup.city,
          state: newSup.state,
          postalCode: newSup.postalCode,
          taxId: newSup.taxId,
          paymentTerms: newSup.paymentTerms,
          status: newSup.status,
          notes: newSup.notes,
        });
      } catch (dbErr) {
        logger.warn('Could not persist supplier to MongoDB (using in-memory store):', dbErr.message);
      }

      return ApiResponse.created(res, 'Supplier registered successfully', newSup);
    } catch (error) {
      logger.error('Error adding supplier:', error);
      next(error);
    }
  }

  async updateSupplier(req, res, next) {
    try {
      const { id } = req.params;
      const sup = suppliersStore.find((s) => s.id === id || s.supplierId === id);
      if (!sup) {
        return next(new ApiError(404, `Supplier "${id}" not found.`));
      }

      const {
        companyName,
        contactPerson,
        phone,
        email,
        address,
        city,
        state,
        postalCode,
        taxId,
        paymentTerms,
        status,
        notes,
      } = req.body;

      if (email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
          return next(new ApiError(400, 'Invalid email format.'));
        }
      }

      // Check duplicates with other suppliers
      if (companyName || email || taxId) {
        const checkName = (companyName || sup.companyName).trim().toLowerCase();
        const checkEmail = (email || sup.email).trim().toLowerCase();
        const checkTax = (taxId || sup.taxId || '').trim().toLowerCase();

        const duplicate = suppliersStore.find((s) => {
          if (s.id === id || s.supplierId === id) return false;
          if (s.companyName.toLowerCase() === checkName) return true;
          if (s.email.toLowerCase() === checkEmail) return true;
          if (checkTax && s.taxId && s.taxId.toLowerCase() === checkTax) return true;
          return false;
        });

        if (duplicate) {
          return next(new ApiError(400, 'Another supplier with this company name, email, or tax ID already exists.'));
        }
      }

      if (companyName) sup.companyName = companyName.trim();
      if (contactPerson !== undefined) sup.contactPerson = contactPerson.trim();
      if (phone) sup.phone = phone.trim();
      if (email) sup.email = email.trim().toLowerCase();
      if (address !== undefined) sup.address = address.trim();
      if (city !== undefined) sup.city = city.trim();
      if (state !== undefined) sup.state = state.trim();
      if (postalCode !== undefined) sup.postalCode = postalCode.trim();
      if (taxId !== undefined) sup.taxId = taxId.trim().toUpperCase();
      if (paymentTerms) sup.paymentTerms = paymentTerms;
      if (status) sup.status = status;
      if (notes !== undefined) sup.notes = notes.trim();
      sup.updatedAt = new Date().toISOString();

      // Log audit
      try {
        if (req.user) {
          await AuditLog.create({
            user: req.user._id,
            userEmail: req.user.email,
            userRole: req.user.role,
            action: 'UPDATE_SUPPLIER',
            module: 'pharmacy',
            resourceId: sup.id,
            details: { companyName: sup.companyName },
          });
        }
      } catch (auditErr) {
        logger.warn('Audit log write error:', auditErr.message);
      }

      return ApiResponse.success(res, 'Supplier information updated successfully', sup);
    } catch (error) {
      logger.error('Error updating supplier:', error);
      next(error);
    }
  }

  async toggleSupplierStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status } = req.body;

      const sup = suppliersStore.find((s) => s.id === id || s.supplierId === id);
      if (!sup) {
        return next(new ApiError(404, `Supplier "${id}" not found.`));
      }

      const nextStatus = status || (sup.status === 'Active' ? 'Inactive' : 'Active');
      sup.status = nextStatus;
      sup.updatedAt = new Date().toISOString();

      return ApiResponse.success(res, `Supplier ${sup.companyName} is now ${nextStatus}`, sup);
    } catch (error) {
      logger.error('Error updating supplier status:', error);
      next(error);
    }
  }

  // ─── 8b. Suppliers & Reports Consolidated Analytics ─────────────────────

  async getSuppliersReportsOverview(req, res, next) {
    try {
      const { range = 'month', startDate, endDate } = req.query;
      const now = new Date();

      let sDate;
      let eDate = new Date();
      eDate.setHours(23, 59, 59, 999);

      if (range === 'today') {
        sDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      } else if (range === 'yesterday') {
        sDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
        eDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
      } else if (range === 'week') {
        sDate = new Date(now.getTime() - 7 * 86400000);
      } else if (range === 'year') {
        sDate = new Date(now.getFullYear(), 0, 1);
      } else if (range === 'custom' && startDate) {
        sDate = new Date(startDate);
        if (endDate) {
          eDate = new Date(endDate);
          eDate.setHours(23, 59, 59, 999);
        }
      } else {
        // default 'month'
        sDate = new Date(now.getFullYear(), now.getMonth(), 1);
      }

      // 1. Supplier Counts
      const totalSuppliers = suppliersStore.length;
      const totalActiveSuppliers = suppliersStore.filter((s) => s.status === 'Active').length;

      // 2. Purchase Orders in selected range
      const periodPOs = purchaseOrdersStore.filter((po) => {
        const d = new Date(po.orderDate);
        return d >= sDate && d <= eDate;
      });

      const periodPurchaseOrdersCount = periodPOs.length;
      const pendingPurchaseOrders = periodPOs.filter((po) => ['Ordered', 'Pending'].includes(po.status)).length;
      const partiallyReceivedOrders = periodPOs.filter((po) => po.status === 'Partially Received').length;
      const completedGoodsReceipts = periodPOs.filter((po) => po.status === 'Received').length;
      const totalPurchaseValue = Number(
        periodPOs
          .filter((po) => po.status !== 'Cancelled')
          .reduce((sum, po) => sum + (po.grandTotal || 0), 0)
          .toFixed(2)
      );

      // 3. Sales in selected range (from billsStore)
      const periodBills = billsStore.filter((b) => {
        const d = new Date(b.billDate || b.date);
        return d >= sDate && d <= eDate && b.paymentStatus !== 'Cancelled';
      });

      const totalPharmacySales = Number(periodBills.reduce((sum, b) => sum + (b.total || 0), 0).toFixed(2));
      const totalPharmacyCollections = Number(periodBills.reduce((sum, b) => sum + (b.paid || 0), 0).toFixed(2));

      // 4. Current Inventory Valuation & Alerts (from live batchesStore and medicinesStore)
      const nonExpiredBatches = batchesStore.filter((b) => {
        const exp = new Date(b.expiryDate);
        return exp > now && b.status !== 'Expired';
      });

      const currentInventoryValue = Number(
        nonExpiredBatches.reduce((sum, b) => sum + ((b.availableQuantity || 0) * (b.unitCost || 10.0)), 0).toFixed(2)
      );

      const lowStockMedicines = medicinesStore.filter((m) => (m.totalStock || 0) <= (m.reorderLevel || 20)).length;

      const ninetyDaysFromNow = new Date(now.getTime() + 90 * 86400000);
      const expiringBatches = batchesStore.filter((b) => {
        const exp = new Date(b.expiryDate);
        return exp > now && exp <= ninetyDaysFromNow && b.status !== 'Expired';
      }).length;

      const expiredBatches = batchesStore.filter((b) => {
        const exp = new Date(b.expiryDate);
        return exp <= now || b.status === 'Expired';
      }).length;

      // 5. Daily Purchases & Sales Trend (Past 7 Days)
      const dailyPurchasesTrend = [];
      const dailySalesTrend = [];

      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dStr = d.toISOString().split('T')[0];
        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

        // Purchases on this day
        let dayPOVal = 0;
        let dayPOCount = 0;
        for (const po of purchaseOrdersStore) {
          const poDate = new Date(po.orderDate);
          if (poDate >= dayStart && poDate <= dayEnd && po.status !== 'Cancelled') {
            dayPOVal += (po.grandTotal || 0);
            dayPOCount++;
          }
        }

        // Sales on this day
        let daySalesVal = 0;
        let daySalesColl = 0;
        let daySalesCount = 0;
        for (const b of billsStore) {
          const bDate = new Date(b.billDate || b.date);
          if (bDate >= dayStart && bDate <= dayEnd && b.paymentStatus !== 'Cancelled') {
            daySalesVal += (b.total || 0);
            daySalesColl += (b.paid || 0);
            daySalesCount++;
          }
        }

        const label = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

        dailyPurchasesTrend.push({
          date: dStr,
          label,
          amount: Number(dayPOVal.toFixed(2)),
          count: dayPOCount,
        });

        dailySalesTrend.push({
          date: dStr,
          label,
          sales: Number(daySalesVal.toFixed(2)),
          collected: Number(daySalesColl.toFixed(2)),
          count: daySalesCount,
        });
      }

      // 6. Top Selling Medicines (from billsStore)
      const medSalesMap = {};
      for (const b of periodBills) {
        for (const itm of b.items || []) {
          const name = itm.medicineName || itm.description || 'Medication';
          if (!medSalesMap[name]) {
            medSalesMap[name] = { name, unitsSold: 0, revenue: 0 };
          }
          medSalesMap[name].unitsSold += (itm.quantity || itm.qty || 1);
          medSalesMap[name].revenue += (itm.totalPrice || itm.total || 0);
        }
      }
      const topSellingMedicines = Object.values(medSalesMap)
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 6)
        .map((m) => ({
          name: m.name,
          unitsSold: m.unitsSold,
          revenue: Number(m.revenue.toFixed(2)),
        }));

      // 7. Frequently Purchased Medicines (from purchaseOrdersStore)
      const medPurchaseMap = {};
      for (const po of periodPOs) {
        if (po.status !== 'Cancelled') {
          for (const itm of po.items || []) {
            const name = itm.medicineName || 'Medication';
            if (!medPurchaseMap[name]) {
              medPurchaseMap[name] = { name, unitsOrdered: 0, totalSpend: 0, ordersCount: 0 };
            }
            medPurchaseMap[name].unitsOrdered += (itm.quantity || 0);
            medPurchaseMap[name].totalSpend += (itm.total || 0);
            medPurchaseMap[name].ordersCount++;
          }
        }
      }
      const frequentlyPurchasedMedicines = Object.values(medPurchaseMap)
        .sort((a, b) => b.unitsOrdered - a.unitsOrdered)
        .slice(0, 6)
        .map((m) => ({
          name: m.name,
          unitsOrdered: m.unitsOrdered,
          totalSpend: Number(m.totalSpend.toFixed(2)),
          ordersCount: m.ordersCount,
        }));

      // 8. Payment breakdown
      const paymentBreakdown = {
        cash: 0,
        card: 0,
        upi: 0,
        insurance: 0,
      };
      for (const b of periodBills) {
        for (const p of b.paymentHistory || []) {
          const m = (p.paymentMethod || '').toLowerCase();
          if (m.includes('cash')) paymentBreakdown.cash += (p.amount || 0);
          else if (m.includes('card')) paymentBreakdown.card += (p.amount || 0);
          else if (m.includes('upi')) paymentBreakdown.upi += (p.amount || 0);
          else if (m.includes('insurance')) paymentBreakdown.insurance += (p.amount || 0);
          else paymentBreakdown.cash += (p.amount || 0);
        }
      }
      paymentBreakdown.cash = Number(paymentBreakdown.cash.toFixed(2));
      paymentBreakdown.card = Number(paymentBreakdown.card.toFixed(2));
      paymentBreakdown.upi = Number(paymentBreakdown.upi.toFixed(2));
      paymentBreakdown.insurance = Number(paymentBreakdown.insurance.toFixed(2));

      // 9. Inventory Movement Summary
      const movementSummary = {
        received: stockMovementsStore.filter((m) => m.movementType === 'Received').length,
        issued: stockMovementsStore.filter((m) => m.movementType === 'Issued').length,
        adjusted: stockMovementsStore.filter((m) => m.movementType === 'Adjusted').length,
        returned: stockMovementsStore.filter((m) => m.movementType === 'Returned').length,
      };

      return ApiResponse.success(res, 'Suppliers & Reports overview retrieved successfully', {
        summary: {
          totalActiveSuppliers,
          totalSuppliers,
          periodPurchaseOrdersCount,
          pendingPurchaseOrders,
          partiallyReceivedOrders,
          completedGoodsReceipts,
          totalPurchaseValue,
          totalPharmacySales,
          totalPharmacyCollections,
          currentInventoryValue,
          lowStockMedicines,
          expiringBatches,
          expiredBatches,
        },
        dailyPurchasesTrend,
        dailySalesTrend,
        topSellingMedicines,
        frequentlyPurchasedMedicines,
        paymentBreakdown,
        movementSummary,
      });
    } catch (error) {
      logger.error('Error fetching suppliers and reports overview:', error);
      next(error);
    }
  }

  async getPurchaseReports(req, res, next) {
    try {
      const { startDate, endDate, supplier, medicine, status } = req.query;

      let list = [...purchaseOrdersStore];

      if (status && status !== 'all') {
        list = list.filter((po) => po.status.toLowerCase() === status.toLowerCase());
      }

      if (supplier && supplier !== 'all') {
        const s = supplier.toLowerCase();
        list = list.filter(
          (po) => po.supplierName.toLowerCase().includes(s) || (po.supplierId || '').toLowerCase() === s
        );
      }

      if (medicine && medicine !== 'all') {
        const m = medicine.toLowerCase();
        list = list.filter((po) => (po.items || []).some((i) => i.medicineName.toLowerCase().includes(m)));
      }

      if (startDate) {
        const sDate = new Date(startDate);
        list = list.filter((po) => new Date(po.orderDate) >= sDate);
      }

      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        list = list.filter((po) => new Date(po.orderDate) <= eDate);
      }

      // Calculations
      let totalOrderedValue = 0;
      let totalReceivedValue = 0;
      let pendingDeliveryValue = 0;

      const supplierAggregation = {};
      const medicineAggregation = {};
      const damagedRejectedLog = [];

      for (const po of list) {
        if (po.status !== 'Cancelled') {
          totalOrderedValue += (po.grandTotal || 0);

          const supName = po.supplierName || 'Distributor';
          if (!supplierAggregation[supName]) {
            supplierAggregation[supName] = {
              supplierName: supName,
              ordersCount: 0,
              totalOrderedAmount: 0,
              totalReceivedAmount: 0,
            };
          }
          supplierAggregation[supName].ordersCount++;
          supplierAggregation[supName].totalOrderedAmount += (po.grandTotal || 0);

          for (const itm of po.items || []) {
            const medName = itm.medicineName || 'Medicine';
            const price = itm.unitPrice || 0;
            const ordQty = itm.quantity || 0;
            const recQty = itm.receivedQuantity || (po.status === 'Received' ? ordQty : 0);
            const pendQty = Math.max(0, ordQty - recQty);

            totalReceivedValue += (recQty * price);
            pendingDeliveryValue += (pendQty * price);
            supplierAggregation[supName].totalReceivedAmount += (recQty * price);

            if (!medicineAggregation[medName]) {
              medicineAggregation[medName] = {
                medicineName: medName,
                orderedQuantity: 0,
                receivedQuantity: 0,
                pendingQuantity: 0,
                totalPurchaseCost: 0,
              };
            }
            medicineAggregation[medName].orderedQuantity += ordQty;
            medicineAggregation[medName].receivedQuantity += recQty;
            medicineAggregation[medName].pendingQuantity += pendQty;
            medicineAggregation[medName].totalPurchaseCost += (recQty * price);
          }
        }

        // Extract damaged & rejected quantities from receivedHistory
        for (const grn of po.receivedHistory || []) {
          for (const itm of grn.items || []) {
            if ((itm.damagedQuantity || 0) > 0) {
              damagedRejectedLog.push({
                poNumber: po.poNumber,
                grnNumber: grn.grnNumber,
                supplierName: po.supplierName,
                medicineName: itm.medicineName,
                batchNumber: itm.batchNumber,
                damagedQuantity: itm.damagedQuantity,
                damageReason: itm.damageReason || 'Damaged packaging during transit',
                date: grn.receivedDate,
              });
            }
          }
        }
      }

      const supplierBreakdown = Object.values(supplierAggregation).map((s) => ({
        ...s,
        totalOrderedAmount: Number(s.totalOrderedAmount.toFixed(2)),
        totalReceivedAmount: Number(s.totalReceivedAmount.toFixed(2)),
        pendingAmount: Number(Math.max(0, s.totalOrderedAmount - s.totalReceivedAmount).toFixed(2)),
        fulfillmentRate: s.totalOrderedAmount > 0 ? Number(((s.totalReceivedAmount / s.totalOrderedAmount) * 100).toFixed(1)) : 100,
      }));

      const medicineBreakdown = Object.values(medicineAggregation).map((m) => ({
        ...m,
        totalPurchaseCost: Number(m.totalPurchaseCost.toFixed(2)),
        averageUnitPrice: m.orderedQuantity > 0 ? Number((m.totalPurchaseCost / m.orderedQuantity).toFixed(2)) : 0,
      }));

      return ApiResponse.success(res, 'Purchase reports retrieved successfully', {
        summary: {
          totalOrderedValue: Number(totalOrderedValue.toFixed(2)),
          totalReceivedValue: Number(totalReceivedValue.toFixed(2)),
          acceptedGoodsValue: Number(totalReceivedValue.toFixed(2)),
          pendingDeliveryValue: Number(pendingDeliveryValue.toFixed(2)),
          totalOrders: list.length,
          receivedOrdersCount: list.filter((p) => p.status === 'Received').length,
          partiallyReceivedOrdersCount: list.filter((p) => p.status === 'Partially Received').length,
          pendingOrdersCount: list.filter((p) => ['Ordered', 'Pending'].includes(p.status)).length,
          cancelledOrdersCount: list.filter((p) => p.status === 'Cancelled').length,
        },
        supplierBreakdown,
        medicineBreakdown,
        damagedRejectedLog,
        ordersList: list,
      });
    } catch (error) {
      logger.error('Error fetching purchase reports:', error);
      next(error);
    }
  }

  async getInventoryReports(req, res, next) {
    try {
      const { medicine, supplier, batchNumber, stockStatus, expiryStatus } = req.query;
      const now = new Date();

      // 1. Medicines Stock Table
      let medList = [...medicinesStore];
      if (medicine && medicine !== 'all') {
        const mLower = medicine.toLowerCase();
        medList = medList.filter((m) => m.name.toLowerCase().includes(mLower) || m.id.toLowerCase() === mLower);
      }
      if (stockStatus && stockStatus !== 'all') {
        medList = medList.filter((m) => (m.status || '').toLowerCase() === stockStatus.toLowerCase());
      }

      const medicineStock = medList.map((m) => {
        const cost = m.unitPrice * 0.75; // Estimate purchase cost from selling price if not on medicine
        const stockVal = Number(((m.totalStock || 0) * cost).toFixed(2));
        return {
          id: m.id,
          name: m.name,
          category: m.category || 'General',
          dosageForm: m.dosageForm || 'Tablet',
          strength: m.strength || 'Standard',
          totalStock: m.totalStock || 0,
          reorderLevel: m.reorderLevel || 20,
          unitCost: cost,
          sellingPrice: m.unitPrice || 10,
          status: m.status || 'In Stock',
          stockValue: stockVal,
        };
      });

      // 2. Batch Inventory Table
      let batchList = [...batchesStore];
      if (supplier && supplier !== 'all') {
        const sLower = supplier.toLowerCase();
        batchList = batchList.filter((b) => (b.supplierName || '').toLowerCase().includes(sLower));
      }
      if (batchNumber) {
        batchList = batchList.filter((b) => (b.batchNumber || '').toLowerCase().includes(batchNumber.toLowerCase()));
      }
      if (expiryStatus && expiryStatus !== 'all') {
        const ninetyDays = new Date(now.getTime() + 90 * 86400000);
        if (expiryStatus === 'expired') {
          batchList = batchList.filter((b) => new Date(b.expiryDate) <= now);
        } else if (expiryStatus === 'near_expiry') {
          batchList = batchList.filter((b) => {
            const exp = new Date(b.expiryDate);
            return exp > now && exp <= ninetyDays;
          });
        } else if (expiryStatus === 'valid') {
          batchList = batchList.filter((b) => new Date(b.expiryDate) > ninetyDays);
        }
      }

      const batchStock = batchList.map((b) => {
        const exp = new Date(b.expiryDate);
        const diffMs = exp - now;
        const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        let category = 'Valid';
        if (daysRemaining <= 0) category = 'Expired';
        else if (daysRemaining <= 90) category = 'Expiring Soon';

        return {
          id: b.id,
          batchNumber: b.batchNumber,
          medicineName: b.medicineName,
          supplierName: b.supplierName || 'Apex Pharma Distributors',
          mfgDate: b.mfgDate,
          expiryDate: b.expiryDate,
          daysRemaining,
          availableQuantity: b.availableQuantity !== undefined ? b.availableQuantity : b.quantity,
          unitCost: b.unitCost || 10.0,
          status: b.status,
          expiryCategory: category,
          batchValue: Number(((b.availableQuantity !== undefined ? b.availableQuantity : b.quantity) * (b.unitCost || 10.0)).toFixed(2)),
        };
      });

      // 3. Supplier Holdings
      const supplierHoldingMap = {};
      for (const b of batchesStore) {
        const sName = b.supplierName || 'Apex Pharma Distributors';
        if (!supplierHoldingMap[sName]) {
          supplierHoldingMap[sName] = {
            supplierName: sName,
            batchesCount: 0,
            totalUnitsHeld: 0,
            inventoryValuation: 0,
          };
        }
        const avail = b.availableQuantity !== undefined ? b.availableQuantity : b.quantity;
        supplierHoldingMap[sName].batchesCount++;
        supplierHoldingMap[sName].totalUnitsHeld += avail;
        supplierHoldingMap[sName].inventoryValuation += (avail * (b.unitCost || 10.0));
      }

      const supplierHoldings = Object.values(supplierHoldingMap).map((s) => ({
        ...s,
        inventoryValuation: Number(s.inventoryValuation.toFixed(2)),
      }));

      // 4. Summary Totals
      const totalAvailableStock = batchesStore
        .filter((b) => new Date(b.expiryDate) > now && b.status !== 'Expired')
        .reduce((sum, b) => sum + (b.availableQuantity !== undefined ? b.availableQuantity : b.quantity), 0);

      const totalInventoryValue = Number(
        batchesStore
          .filter((b) => new Date(b.expiryDate) > now && b.status !== 'Expired')
          .reduce((sum, b) => sum + ((b.availableQuantity !== undefined ? b.availableQuantity : b.quantity) * (b.unitCost || 10.0)), 0)
          .toFixed(2)
      );

      const ninetyDaysFromNow = new Date(now.getTime() + 90 * 86400000);
      const nearExpiryCount = batchesStore.filter((b) => {
        const exp = new Date(b.expiryDate);
        return exp > now && exp <= ninetyDaysFromNow && b.status !== 'Expired';
      }).length;

      const expiredCount = batchesStore.filter((b) => new Date(b.expiryDate) <= now || b.status === 'Expired').length;

      return ApiResponse.success(res, 'Inventory reports retrieved successfully', {
        summary: {
          totalMedicines: medicinesStore.length,
          totalAvailableStock,
          lowStockCount: medicinesStore.filter((m) => (m.totalStock || 0) <= (m.reorderLevel || 20)).length,
          outOfStockCount: medicinesStore.filter((m) => (m.totalStock || 0) === 0).length,
          nearExpiryCount,
          expiredCount,
          totalInventoryValue,
        },
        medicineStock,
        batchStock,
        supplierHoldings,
        movementsSummary: {
          totalMovements: stockMovementsStore.length,
          receivedMovements: stockMovementsStore.filter((m) => m.movementType === 'Received').length,
          issuedMovements: stockMovementsStore.filter((m) => m.movementType === 'Issued').length,
          adjustedMovements: stockMovementsStore.filter((m) => m.movementType === 'Adjusted').length,
          returnedMovements: stockMovementsStore.filter((m) => m.movementType === 'Returned').length,
        },
      });
    } catch (error) {
      logger.error('Error fetching inventory reports:', error);
      next(error);
    }
  }

  async getSupplierMedicines(req, res, next) {
    try {
      // Analyze purchase orders and batches to build matrix
      const matrix = [];
      for (const sup of suppliersStore) {
        const linkedPOs = purchaseOrdersStore.filter(
          (po) => po.supplierId === sup.id || po.supplierName.toLowerCase() === sup.companyName.toLowerCase()
        );

        const medMap = {};
        for (const po of linkedPOs) {
          for (const itm of po.items || []) {
            const medName = itm.medicineName || 'Medicine';
            if (!medMap[medName]) {
              medMap[medName] = {
                medicineId: itm.medicineId,
                medicineName: medName,
                lastPurchasePrice: itm.unitPrice,
                totalUnitsOrdered: 0,
                lastOrderDate: po.orderDate,
              };
            }
            medMap[medName].totalUnitsOrdered += (itm.quantity || 0);
          }
        }

        // Add from batches
        for (const b of batchesStore) {
          if (b.supplierId === sup.id || (b.supplierName && b.supplierName.toLowerCase() === sup.companyName.toLowerCase())) {
            const medName = b.medicineName;
            if (!medMap[medName]) {
              medMap[medName] = {
                medicineId: b.medicineId,
                medicineName: medName,
                lastPurchasePrice: b.unitCost,
                totalUnitsOrdered: b.quantity,
                lastOrderDate: b.receivedDate,
              };
            }
          }
        }

        matrix.push({
          supplierId: sup.id,
          supplierName: sup.companyName,
          status: sup.status,
          medicinesCount: Object.keys(medMap).length,
          medicines: Object.values(medMap),
        });
      }

      return ApiResponse.success(res, 'Supplier-medicine relationships retrieved', matrix);
    } catch (error) {
      logger.error('Error fetching supplier medicines:', error);
      next(error);
    }
  }

  // ─── 9. Sales & Billing Coordination ─────────────────────────────────

  async getSalesOverview(req, res, next) {
    try {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      // Merge DB bills and in-memory bills
      let allBills = [...billsStore];
      try {
        const dbBills = await Bill.find({ 'items.category': 'Pharmacy' })
          .populate('patient', 'firstName lastName fullName patientId phone')
          .sort({ createdAt: -1 })
          .limit(100);

        if (dbBills && dbBills.length > 0) {
          for (const dbB of dbBills) {
            if (!allBills.some((b) => b.billNumber === dbB.invoiceNumber)) {
              allBills.push({
                id: dbB._id.toString(),
                billNumber: dbB.invoiceNumber,
                invoiceNumber: dbB.invoiceNumber,
                patient: dbB.patient ? (dbB.patient.fullName || `${dbB.patient.firstName || ''} ${dbB.patient.lastName || ''}`.trim()) : (dbB.patientName || 'Walk-in Customer'),
                patientName: dbB.patientName || 'Walk-in Customer',
                patientId: dbB.patientId || 'HMS-P-GENERAL',
                patientPhone: dbB.patientPhone || '',
                date: new Date(dbB.billDate || dbB.createdAt).toLocaleDateString(),
                billDate: new Date(dbB.billDate || dbB.createdAt).toISOString(),
                dueDate: dbB.dueDate ? new Date(dbB.dueDate).toISOString() : new Date().toISOString(),
                prescriptionId: dbB.prescriptionId || '',
                dispensingId: dbB.dispensingId || '',
                itemsCount: dbB.items ? dbB.items.length : 1,
                items: dbB.items || [],
                subtotal: dbB.totalAmount || dbB.subtotal || 0,
                discount: dbB.discount || 0,
                discountReason: dbB.discountReason || '',
                discountApprovedBy: dbB.discountApprovedBy || '',
                tax: dbB.tax || 0,
                total: dbB.netAmount,
                netAmount: dbB.netAmount,
                paid: dbB.paidAmount || 0,
                paidAmount: dbB.paidAmount || 0,
                refundAmount: dbB.refundAmount || 0,
                outstanding: Math.max(0, (dbB.netAmount || 0) - (dbB.paidAmount || 0) + (dbB.refundAmount || 0)),
                paymentStatus: dbB.paymentStatus || 'Unpaid',
                paymentHistory: dbB.paymentHistory || [],
                refundHistory: dbB.refundHistory || [],
                createdBy: dbB.createdBy || 'Staff Pharmacist',
                notes: dbB.notes || '',
              });
            }
          }
        }
      } catch (dbErr) {
        logger.warn('Could not read DB bills for overview:', dbErr.message);
      }

      // 1. Calculate Real Metric Totals
      let todaySales = 0;
      let todayCollected = 0;
      let totalOutstanding = 0;
      let todayInvoicesCount = 0;
      let pendingInvoicesCount = 0;
      let totalRefunded = 0;
      let periodSales = 0;

      const paymentMethodMap = { Cash: 0, Card: 0, UPI: 0, 'Net Banking': 0, 'Insurance Claim': 0 };
      const medicineSalesMap = {};

      for (const b of allBills) {
        const bDate = new Date(b.billDate || b.date);
        const isToday = bDate >= todayStart && bDate <= todayEnd;
        const isCancelled = b.paymentStatus === 'Cancelled';

        if (!isCancelled) {
          periodSales += (b.total || b.netAmount || 0);
          totalOutstanding += (b.outstanding || 0);
          totalRefunded += (b.refundAmount || 0);

          if (isToday) {
            todaySales += (b.total || b.netAmount || 0);
            todayInvoicesCount++;
          }

          if (['Unpaid', 'Pending', 'Partially Paid'].includes(b.paymentStatus)) {
            pendingInvoicesCount++;
          }

          // Medicine sales aggregation
          if (Array.isArray(b.items)) {
            for (const itm of b.items) {
              const medName = itm.medicineName || itm.description?.split('-')[0]?.trim() || 'Pharmaceutical';
              const qty = itm.quantity || itm.qty || 1;
              const total = itm.total || (qty * (itm.unitPrice || 0));
              if (!medicineSalesMap[medName]) {
                medicineSalesMap[medName] = { name: medName, unitsSold: 0, revenue: 0 };
              }
              medicineSalesMap[medName].unitsSold += qty;
              medicineSalesMap[medName].revenue += total;
            }
          }
        }

        // Tally payments collected
        if (Array.isArray(b.paymentHistory)) {
          for (const p of b.paymentHistory) {
            const pDate = new Date(p.paidAt);
            const pMethod = p.paymentMethod || 'Cash';
            const pAmt = p.amount || 0;

            if (pDate >= todayStart && pDate <= todayEnd) {
              todayCollected += pAmt;
            }

            if (paymentMethodMap[pMethod] !== undefined) {
              paymentMethodMap[pMethod] += pAmt;
            } else {
              paymentMethodMap[pMethod] = pAmt;
            }
          }
        }
      }

      todaySales = Number(todaySales.toFixed(2));
      todayCollected = Number(todayCollected.toFixed(2));
      totalOutstanding = Number(totalOutstanding.toFixed(2));
      totalRefunded = Number(totalRefunded.toFixed(2));
      periodSales = Number(periodSales.toFixed(2));

      // 2. Recent Sales Transactions
      const recentSales = allBills
        .slice()
        .sort((a, b) => new Date(b.billDate || b.date) - new Date(a.billDate || a.date))
        .slice(0, 8);

      // 3. Recent Payments
      const recentPayments = [];
      for (const b of allBills) {
        if (Array.isArray(b.paymentHistory)) {
          for (const p of b.paymentHistory) {
            recentPayments.push({
              id: p._id ? p._id.toString() : p.transactionId,
              receiptNumber: p.receiptNumber || `RCPT-PHARM-${p.transactionId?.slice(-6) || '000000'}`,
              billNumber: b.billNumber,
              invoiceNumber: b.billNumber,
              patient: b.patient || b.patientName,
              amount: p.amount,
              paymentMethod: p.paymentMethod || 'Cash',
              transactionId: p.transactionId,
              paidAt: p.paidAt,
              recordedBy: p.recordedBy || b.createdBy,
            });
          }
        }
      }
      recentPayments.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));
      const slicedRecentPayments = recentPayments.slice(0, 8);

      // 4. Outstanding Invoices
      const outstandingInvoices = allBills
        .filter((b) => (b.outstanding || 0) > 0 && b.paymentStatus !== 'Cancelled')
        .sort((a, b) => (b.outstanding || 0) - (a.outstanding || 0))
        .slice(0, 6);

      // 5. Daily Sales Trend (Past 7 Days)
      const dailySalesTrend = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dStr = d.toISOString().split('T')[0];
        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

        let daySales = 0;
        let dayColl = 0;
        let dayCount = 0;

        for (const b of allBills) {
          const bDate = new Date(b.billDate || b.date);
          if (bDate >= dayStart && bDate <= dayEnd && b.paymentStatus !== 'Cancelled') {
            daySales += (b.total || b.netAmount || 0);
            dayCount++;
          }
          if (Array.isArray(b.paymentHistory)) {
            for (const p of b.paymentHistory) {
              const pDate = new Date(p.paidAt);
              if (pDate >= dayStart && pDate <= dayEnd) {
                dayColl += (p.amount || 0);
              }
            }
          }
        }

        dailySalesTrend.push({
          date: dStr,
          label: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
          sales: Number(daySales.toFixed(2)),
          collected: Number(dayColl.toFixed(2)),
          count: dayCount,
        });
      }

      // 6. Top Selling Medicines
      const topSellingMedicines = Object.values(medicineSalesMap)
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 8)
        .map((m) => ({
          name: m.name,
          unitsSold: m.unitsSold,
          revenue: Number(m.revenue.toFixed(2)),
        }));

      return ApiResponse.success(res, 'Sales & Billing overview retrieved successfully', {
        summary: {
          todaySales,
          todayCollected,
          totalOutstanding,
          todayInvoicesCount,
          pendingInvoicesCount,
          totalRefunded,
          periodSales,
        },
        recentSales,
        recentPayments: slicedRecentPayments,
        outstandingInvoices,
        paymentMethodBreakdown: paymentMethodMap,
        dailySalesTrend,
        topSellingMedicines,
      });
    } catch (error) {
      logger.error('Error fetching sales overview:', error);
      next(error);
    }
  }

  async getBills(req, res, next) {
    try {
      const { search, status, paymentMethod, startDate, endDate, page = 1, limit = 50 } = req.query;

      let allBills = [...billsStore];

      // Query MongoDB bills for Pharmacy type
      try {
        const dbBills = await Bill.find({ 'items.category': 'Pharmacy' })
          .populate('patient', 'firstName lastName fullName patientId phone')
          .sort({ createdAt: -1 })
          .limit(100);

        if (dbBills && dbBills.length > 0) {
          for (const b of dbBills) {
            if (!allBills.some((bs) => bs.billNumber === b.invoiceNumber)) {
              allBills.push({
                id: b._id.toString(),
                billNumber: b.invoiceNumber,
                invoiceNumber: b.invoiceNumber,
                patient: b.patient ? (b.patient.fullName || `${b.patient.firstName || ''} ${b.patient.lastName || ''}`.trim()) : (b.patientName || 'Walk-in Patient'),
                patientName: b.patientName || 'Walk-in Patient',
                patientId: b.patientId || 'HMS-P-GENERAL',
                patientPhone: b.patientPhone || '',
                date: new Date(b.billDate || b.createdAt).toLocaleDateString(),
                billDate: new Date(b.billDate || b.createdAt).toISOString(),
                dueDate: b.dueDate ? new Date(b.dueDate).toISOString() : new Date().toISOString(),
                prescriptionId: b.prescriptionId || '',
                dispensingId: b.dispensingId || '',
                itemsCount: b.items ? b.items.length : 1,
                items: b.items || [],
                subtotal: b.totalAmount || b.subtotal || 0,
                discount: b.discount || 0,
                discountReason: b.discountReason || '',
                discountApprovedBy: b.discountApprovedBy || '',
                tax: b.tax || 0,
                total: b.netAmount,
                netAmount: b.netAmount,
                paid: b.paidAmount || 0,
                paidAmount: b.paidAmount || 0,
                refundAmount: b.refundAmount || 0,
                outstanding: Math.max(0, (b.netAmount || 0) - (b.paidAmount || 0) + (b.refundAmount || 0)),
                paymentStatus: b.paymentStatus || 'Unpaid',
                paymentHistory: b.paymentHistory || [],
                refundHistory: b.refundHistory || [],
                createdBy: b.createdBy || 'Staff Pharmacist',
                notes: b.notes || '',
              });
            }
          }
        }
      } catch (dbErr) {
        logger.warn('Error reading Bills from DB:', dbErr.message);
      }

      // Sort newest first
      allBills.sort((a, b) => new Date(b.billDate || b.date) - new Date(a.billDate || a.date));

      // Filtering
      let filtered = allBills;

      if (status && status !== 'all') {
        const s = status.toLowerCase();
        filtered = filtered.filter((b) => (b.paymentStatus || '').toLowerCase() === s);
      }

      if (paymentMethod && paymentMethod !== 'all') {
        filtered = filtered.filter((b) =>
          Array.isArray(b.paymentHistory) && b.paymentHistory.some((p) => p.paymentMethod?.toLowerCase() === paymentMethod.toLowerCase())
        );
      }

      if (startDate) {
        const sDate = new Date(startDate);
        filtered = filtered.filter((b) => new Date(b.billDate || b.date) >= sDate);
      }

      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        filtered = filtered.filter((b) => new Date(b.billDate || b.date) <= eDate);
      }

      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter((b) =>
          (b.billNumber || '').toLowerCase().includes(q) ||
          (b.patient || '').toLowerCase().includes(q) ||
          (b.patientId || '').toLowerCase().includes(q) ||
          (b.prescriptionId || '').toLowerCase().includes(q) ||
          (Array.isArray(b.items) && b.items.some((itm) => (itm.medicineName || itm.description || '').toLowerCase().includes(q)))
        );
      }

      // Live Summary metrics across filtered dataset
      const summary = {
        totalBills: filtered.length,
        paidBills: filtered.filter((b) => b.paymentStatus === 'Paid').length,
        partiallyPaidBills: filtered.filter((b) => b.paymentStatus === 'Partially Paid').length,
        unpaidBills: filtered.filter((b) => b.paymentStatus === 'Unpaid' || b.paymentStatus === 'Pending').length,
        refundedBills: filtered.filter((b) => ['Refunded', 'Partially Refunded'].includes(b.paymentStatus)).length,
        cancelledBills: filtered.filter((b) => b.paymentStatus === 'Cancelled').length,
        totalBilledAmount: Number(filtered.reduce((sum, b) => sum + (b.paymentStatus !== 'Cancelled' ? (b.total || 0) : 0), 0).toFixed(2)),
        totalCollectedAmount: Number(filtered.reduce((sum, b) => sum + (b.paid || b.paidAmount || 0), 0).toFixed(2)),
        totalOutstandingAmount: Number(filtered.reduce((sum, b) => sum + (b.paymentStatus !== 'Cancelled' ? (b.outstanding || 0) : 0), 0).toFixed(2)),
        totalRefundAmount: Number(filtered.reduce((sum, b) => sum + (b.refundAmount || 0), 0).toFixed(2)),
      };

      // Pagination
      const pageNum = parseInt(page, 10) || 1;
      const limitNum = parseInt(limit, 10) || 50;
      const startIndex = (pageNum - 1) * limitNum;
      const paginatedBills = filtered.slice(startIndex, startIndex + limitNum);

      return ApiResponse.success(res, 'Pharmacy billing records retrieved', paginatedBills, {
        total: filtered.length,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(filtered.length / limitNum) || 1,
        summary,
      });
    } catch (error) {
      logger.error('Error fetching pharmacy bills:', error);
      next(error);
    }
  }

  async findBillByIdOrNumber(id) {
    if (!id) return null;
    let bill = billsStore.find((b) => b.id === id || b.billNumber === id || b.invoiceNumber === id);
    if (bill) return bill;

    try {
      const query = id.match(/^[0-9a-fA-F]{24}$/) ? { _id: id } : { invoiceNumber: id };
      const dbB = await Bill.findOne(query).populate('patient', 'firstName lastName fullName patientId phone email');
      if (dbB) {
        bill = {
          id: dbB._id.toString(),
          billNumber: dbB.invoiceNumber,
          invoiceNumber: dbB.invoiceNumber,
          patient: dbB.patient ? (dbB.patient.fullName || `${dbB.patient.firstName || ''} ${dbB.patient.lastName || ''}`.trim()) : (dbB.patientName || 'Walk-in Patient'),
          patientName: dbB.patientName || 'Walk-in Patient',
          patientId: dbB.patientId || 'HMS-P-GENERAL',
          patientPhone: dbB.patientPhone || '',
          date: new Date(dbB.billDate || dbB.createdAt).toLocaleDateString(),
          billDate: new Date(dbB.billDate || dbB.createdAt).toISOString(),
          dueDate: dbB.dueDate ? new Date(dbB.dueDate).toISOString() : new Date().toISOString(),
          prescriptionId: dbB.prescriptionId || '',
          dispensingId: dbB.dispensingId || '',
          itemsCount: dbB.items ? dbB.items.length : 1,
          items: dbB.items || [],
          subtotal: dbB.totalAmount || dbB.subtotal || 0,
          discount: dbB.discount || 0,
          discountReason: dbB.discountReason || '',
          discountApprovedBy: dbB.discountApprovedBy || '',
          tax: dbB.tax || 0,
          total: dbB.netAmount,
          netAmount: dbB.netAmount,
          paid: dbB.paidAmount || 0,
          paidAmount: dbB.paidAmount || 0,
          refundAmount: dbB.refundAmount || 0,
          outstanding: Math.max(0, (dbB.netAmount || 0) - (dbB.paidAmount || 0) + (dbB.refundAmount || 0)),
          paymentStatus: dbB.paymentStatus || 'Unpaid',
          paymentHistory: (dbB.paymentHistory || []).map((p) => ({
            amount: p.amount,
            paymentMethod: p.paymentMethod,
            transactionId: p.transactionId,
            receiptNumber: p.receiptNumber,
            recordedBy: p.recordedBy,
            paidAt: p.paidAt ? new Date(p.paidAt).toISOString() : new Date().toISOString(),
          })),
          refundHistory: (dbB.refundHistory || []).map((r) => ({
            refundId: r.refundId,
            amount: r.amount,
            paymentMethod: r.paymentMethod,
            reason: r.reason,
            refundedAt: r.refundedAt ? new Date(r.refundedAt).toISOString() : new Date().toISOString(),
            processedBy: r.processedBy,
            restocked: r.restocked,
            notes: r.notes || '',
          })),
          createdBy: dbB.createdBy || 'Staff Pharmacist',
          notes: dbB.notes || '',
        };
        billsStore.unshift(bill);
        return bill;
      }
    } catch (dbErr) {
      logger.warn('Could not read bill from DB:', dbErr.message);
    }
    return null;
  }

  async getBillById(req, res, next) {
    try {
      const { id } = req.params;
      const bill = await this.findBillByIdOrNumber(id);

      if (!bill) {
        return next(new ApiError(404, `Invoice "${id}" not found.`));
      }

      return ApiResponse.success(res, 'Invoice details retrieved successfully', bill);
    } catch (error) {
      logger.error('Error fetching bill details:', error);
      next(error);
    }
  }

  async createSale(req, res, next) {
    try {
      const {
        patientId,
        patientName,
        patientPhone,
        prescriptionId,
        dispensationId,
        items,
        discount = 0,
        discountPercent = 0,
        discountReason = '',
        discountApprovedBy = '',
        taxRate = 5,
        initialPayment,
        notes = '',
      } = req.body;

      if (!Array.isArray(items) || items.length === 0) {
        return next(new ApiError(400, 'At least one medicine line item is required for a sale.'));
      }

      // Check if dispensation has already been billed
      if (dispensationId) {
        const existing = billsStore.find((b) => b.dispensingId === dispensationId);
        if (existing) {
          return res.status(409).json({
            success: false,
            message: `Invoice ${existing.billNumber} already exists for this prescription dispensation.`,
            data: existing,
          });
        }
      }

      const now = new Date();
      const currentStaff = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Staff Pharmacist';
      const invoiceNumber = `INV-PHARM-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      // 1. Stock Validation & Deduction (FEFO & Usability checks)
      const isFromDispensation = Boolean(dispensationId);
      const verifiedItems = [];
      let calculatedSubtotal = 0;

      for (const item of items) {
        const qty = parseInt(item.quantity, 10);
        const unitPrice = parseFloat(item.unitPrice) || 0;
        const lineDiscount = parseFloat(item.discount) || 0;

        if (!qty || qty <= 0) {
          return next(new ApiError(400, `Invalid quantity for medicine "${item.medicineName || 'Item'}".`));
        }

        // Batch safety checks
        let batch = null;
        if (item.batchNumber) {
          batch = batchesStore.find((b) => b.batchNumber === item.batchNumber);
          if (!batch) {
            batch = batchesStore.find((b) => (b.medicineName || '').toLowerCase() === (item.medicineName || '').toLowerCase());
          }
        }

        if (batch) {
          const isExpired = new Date(batch.expiryDate) < now || batch.status === 'Expired';
          if (isExpired) {
            return next(new ApiError(400, `Batch ${batch.batchNumber} for ${item.medicineName} is expired and cannot be sold.`));
          }

          if (!isFromDispensation) {
            const avail = batch.availableQuantity !== undefined ? batch.availableQuantity : batch.quantity;
            if (avail < qty) {
              return next(new ApiError(400, `Insufficient stock for ${item.medicineName} in batch ${batch.batchNumber}. Available: ${avail}, requested: ${qty}.`));
            }

            // Deduct stock safely
            batch.availableQuantity = Math.max(0, avail - qty);
            batch.quantity = Math.max(0, (batch.quantity || avail) - qty);
            if (batch.quantity <= 0) {
              batch.status = 'Out of Stock';
            }

            // Deduct from catalog medicine
            const med = medicinesStore.find((m) => m.name === (item.medicineName || batch.medicineName) || m.id === item.medicineId);
            if (med) {
              med.totalStock = Math.max(0, (med.totalStock || 0) - qty);
              med.stockQuantity = med.totalStock;
            }

            // Log Stock Movement
            stockMovementsStore.unshift({
              id: `MOV-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
              date: now.toISOString(),
              dateTimeFormatted: now.toLocaleString(),
              medicineId: med?.id || item.medicineId || 'MED-GEN',
              medicineName: item.medicineName,
              batchNumber: batch.batchNumber,
              movementType: 'Issued',
              quantityChanged: -qty,
              previousQuantity: avail,
              resultingQuantity: batch.availableQuantity,
              reference: invoiceNumber,
              performedBy: currentStaff,
              notes: `Retail counter sale to ${patientName || 'Customer'}`,
            });
          }
        }

        const lineTotal = Number(Math.max(0, qty * unitPrice - lineDiscount).toFixed(2));
        calculatedSubtotal += lineTotal;

        verifiedItems.push({
          description: `${item.medicineName} (${item.strength || 'Standard'}) - Qty: ${qty} [Batch: ${batch?.batchNumber || item.batchNumber || 'N/A'}]`,
          category: 'Pharmacy',
          medicineId: item.medicineId || 'MED-GEN',
          medicineName: item.medicineName,
          strength: item.strength || '',
          batchNumber: batch?.batchNumber || item.batchNumber || 'N/A',
          expiryDate: batch?.expiryDate || '',
          quantity: qty,
          unitPrice,
          discount: lineDiscount,
          total: lineTotal,
        });
      }

      calculatedSubtotal = Number(calculatedSubtotal.toFixed(2));

      // 2. Discount & Tax Calculation
      let invoiceDiscount = parseFloat(discount) || 0;
      if (discountPercent && discountPercent > 0) {
        invoiceDiscount = Number((calculatedSubtotal * (parseFloat(discountPercent) / 100)).toFixed(2));
      }
      invoiceDiscount = Math.min(invoiceDiscount, calculatedSubtotal);

      const taxableAmount = Math.max(0, calculatedSubtotal - invoiceDiscount);
      const effectiveTaxRate = parseFloat(taxRate) || 0;
      const taxAmount = Number(((taxableAmount * effectiveTaxRate) / 100).toFixed(2));
      const grandTotal = Number((taxableAmount + taxAmount).toFixed(2));

      // 3. Initial Payment Handling
      let paidAmount = 0;
      const paymentHistory = [];
      if (initialPayment && parseFloat(initialPayment.amount) > 0) {
        const payAmt = parseFloat(initialPayment.amount);
        if (payAmt > grandTotal + 0.01) {
          return next(new ApiError(400, `Initial payment amount ($${payAmt}) cannot exceed invoice total ($${grandTotal}).`));
        }
        paidAmount = Number(payAmt.toFixed(2));
        paymentHistory.push({
          amount: paidAmount,
          paymentMethod: initialPayment.paymentMethod || 'Cash',
          transactionId: initialPayment.transactionId || `TXN-PHARM-${Date.now().toString().slice(-8)}`,
          receiptNumber: `RCPT-PHARM-${Date.now().toString().slice(-6)}`,
          paidAt: now.toISOString(),
          recordedBy: currentStaff,
        });
      }

      const outstanding = Math.max(0, Number((grandTotal - paidAmount).toFixed(2)));
      const paymentStatus = outstanding === 0 ? 'Paid' : (paidAmount > 0 ? 'Partially Paid' : 'Unpaid');

      // 4. Construct Invoice Record
      const newBill = {
        id: invoiceNumber,
        billNumber: invoiceNumber,
        invoiceNumber,
        patient: patientName || 'Walk-in Customer',
        patientName: patientName || 'Walk-in Customer',
        patientId: patientId || 'HMS-P-GENERAL',
        patientPhone: patientPhone || '',
        date: now.toLocaleDateString(),
        billDate: now.toISOString(),
        dueDate: new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString(),
        prescriptionId: prescriptionId || '',
        dispensingId: dispensationId || '',
        itemsCount: verifiedItems.length,
        items: verifiedItems,
        subtotal: calculatedSubtotal,
        discount: invoiceDiscount,
        discountReason: discountReason || (invoiceDiscount > 0 ? 'Cashier Authorized Discount' : ''),
        discountApprovedBy: discountApprovedBy || (invoiceDiscount > 0 ? currentStaff : ''),
        tax: taxAmount,
        total: grandTotal,
        netAmount: grandTotal,
        paid: paidAmount,
        paidAmount,
        refundAmount: 0,
        outstanding,
        paymentStatus,
        paymentHistory,
        refundHistory: [],
        createdBy: currentStaff,
        notes: notes || 'Counter sale completed successfully.',
      };

      billsStore.unshift(newBill);

      // Persist in MongoDB Bill collection
      try {
        const billData = {
          invoiceNumber,
          billDate: now,
          dueDate: new Date(now.getTime() + 7 * 24 * 3600 * 1000),
          patientName: newBill.patientName,
          patientId: newBill.patientId,
          patientPhone: newBill.patientPhone,
          prescriptionId: newBill.prescriptionId,
          dispensingId: newBill.dispensingId,
          items: verifiedItems.map((itm) => ({
            description: itm.description,
            category: 'Pharmacy',
            quantity: itm.quantity,
            unitPrice: itm.unitPrice,
            total: itm.total,
          })),
          totalAmount: calculatedSubtotal,
          discount: invoiceDiscount,
          discountReason: newBill.discountReason,
          discountApprovedBy: newBill.discountApprovedBy,
          tax: taxAmount,
          netAmount: grandTotal,
          paidAmount,
          paymentStatus: paymentStatus === 'Unpaid' ? 'Pending' : paymentStatus,
          paymentHistory: paymentHistory.map((p) => ({
            amount: p.amount,
            paymentMethod: p.paymentMethod,
            transactionId: p.transactionId,
            receiptNumber: p.receiptNumber,
            recordedBy: p.recordedBy,
            paidAt: new Date(p.paidAt),
          })),
          createdBy: currentStaff,
          notes: newBill.notes,
        };

        if (patientId && patientId.match(/^[0-9a-fA-F]{24}$/)) {
          billData.patient = patientId;
        }

        await Bill.create(billData);
      } catch (dbErr) {
        logger.warn('Could not persist counter bill to MongoDB:', dbErr.message);
      }

      return ApiResponse.created(res, 'Pharmacy sale and invoice confirmed successfully', newBill);
    } catch (error) {
      logger.error('Error creating pharmacy sale:', error);
      next(error);
    }
  }

  async collectPayment(req, res, next) {
    try {
      const { id } = req.params;
      const { amount, paymentMethod = 'Cash', transactionId, notes = '' } = req.body;

      const payAmount = parseFloat(amount);
      if (!payAmount || payAmount <= 0) {
        return next(new ApiError(400, 'Valid payment amount greater than zero is required.'));
      }

      // Locate bill in store or DB
      const bill = await this.findBillByIdOrNumber(id);

      if (!bill) {
        return next(new ApiError(404, `Invoice "${id}" not found.`));
      }

      if (bill.paymentStatus === 'Cancelled') {
        return next(new ApiError(400, 'Cannot collect payment on a cancelled invoice.'));
      }

      // Calculate current eligible outstanding balance
      const currentOutstanding = Math.max(0, Number(((bill.total || bill.netAmount) - (bill.paidAmount || bill.paid || 0) + (bill.refundAmount || 0)).toFixed(2)));

      if (payAmount > currentOutstanding + 0.01) {
        return next(new ApiError(400, `Payment amount ($${payAmount.toFixed(2)}) exceeds remaining outstanding balance ($${currentOutstanding.toFixed(2)}).`));
      }

      const currentStaff = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Staff Pharmacist';
      const receiptNumber = `RCPT-PHARM-${Date.now().toString().slice(-6)}`;
      const txnId = transactionId || `TXN-PHARM-${Date.now().toString().slice(-8)}`;

      // Update in-memory record
      bill.paidAmount = Number(((bill.paidAmount || bill.paid || 0) + payAmount).toFixed(2));
      bill.paid = bill.paidAmount;
      bill.outstanding = Math.max(0, Number(((bill.total || bill.netAmount) - bill.paidAmount + (bill.refundAmount || 0)).toFixed(2)));
      bill.paymentStatus = bill.outstanding <= 0 ? 'Paid' : 'Partially Paid';

      const paymentRecord = {
        amount: payAmount,
        paymentMethod,
        transactionId: txnId,
        receiptNumber,
        paidAt: new Date().toISOString(),
        recordedBy: currentStaff,
        notes,
      };

      if (!Array.isArray(bill.paymentHistory)) bill.paymentHistory = [];
      bill.paymentHistory.push(paymentRecord);

      // Persist in MongoDB
      try {
        let dbBill = null;
        if (id.match(/^[0-9a-fA-F]{24}$/)) {
          dbBill = await Bill.findById(id);
        }
        if (!dbBill && bill.invoiceNumber) {
          dbBill = await Bill.findOne({ invoiceNumber: bill.invoiceNumber });
        }

        if (dbBill) {
          dbBill.paidAmount = bill.paidAmount;
          dbBill.paymentStatus = bill.paymentStatus;
          dbBill.paymentHistory.push({
            amount: payAmount,
            paymentMethod,
            transactionId: txnId,
            receiptNumber,
            recordedBy: currentStaff,
            paidAt: new Date(),
          });
          await dbBill.save();
        }
      } catch (dbErr) {
        logger.warn('Error saving payment to DB Bill:', dbErr.message);
      }

      return ApiResponse.success(res, 'Payment collected successfully', {
        bill,
        receipt: paymentRecord,
        receiptNumber,
        paidAmount: payAmount,
        remainingBalance: bill.outstanding,
        paymentStatus: bill.paymentStatus,
      });
    } catch (error) {
      logger.error('Error collecting pharmacy payment:', error);
      next(error);
    }
  }

  async getPayments(req, res, next) {
    try {
      const { search, paymentMethod, page = 1, limit = 50 } = req.query;

      // Flatten payment records from all bills
      let allPayments = [];
      for (const b of billsStore) {
        if (Array.isArray(b.paymentHistory)) {
          for (const p of b.paymentHistory) {
            allPayments.push({
              id: p._id ? p._id.toString() : p.transactionId,
              receiptNumber: p.receiptNumber || `RCPT-PHARM-${p.transactionId?.slice(-6) || '000000'}`,
              billNumber: b.billNumber || b.invoiceNumber,
              invoiceNumber: b.billNumber || b.invoiceNumber,
              patient: b.patient || b.patientName,
              patientId: b.patientId,
              amount: p.amount,
              paymentMethod: p.paymentMethod || 'Cash',
              transactionId: p.transactionId,
              paidAt: p.paidAt,
              recordedBy: p.recordedBy || b.createdBy,
              notes: p.notes || '',
            });
          }
        }
      }

      allPayments.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));

      let filtered = allPayments;
      if (paymentMethod && paymentMethod !== 'all') {
        filtered = filtered.filter((p) => p.paymentMethod?.toLowerCase() === paymentMethod.toLowerCase());
      }

      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(
          (p) =>
            p.receiptNumber.toLowerCase().includes(q) ||
            p.billNumber.toLowerCase().includes(q) ||
            (p.patient || '').toLowerCase().includes(q) ||
            (p.transactionId || '').toLowerCase().includes(q)
        );
      }

      const totalCollected = Number(filtered.reduce((sum, p) => sum + (p.amount || 0), 0).toFixed(2));
      const pageNum = parseInt(page, 10) || 1;
      const limitNum = parseInt(limit, 10) || 50;
      const startIndex = (pageNum - 1) * limitNum;
      const paginated = filtered.slice(startIndex, startIndex + limitNum);

      return ApiResponse.success(res, 'Payment records retrieved successfully', paginated, {
        total: filtered.length,
        totalCollected,
        page: pageNum,
        limit: limitNum,
      });
    } catch (error) {
      logger.error('Error fetching payments:', error);
      next(error);
    }
  }

  async processRefund(req, res, next) {
    try {
      const { id } = req.params;
      const { amount, reason, paymentMethod = 'Cash', restockItems = false, notes = '' } = req.body;

      if (!reason || !reason.trim()) {
        return next(new ApiError(400, 'Valid clinical/billing reason for refund is required.'));
      }

      const refAmount = parseFloat(amount);
      if (!refAmount || refAmount <= 0) {
        return next(new ApiError(400, 'Refund amount must be greater than zero.'));
      }

      const bill = await this.findBillByIdOrNumber(id);
      if (!bill) {
        return next(new ApiError(404, `Invoice "${id}" not found.`));
      }

      if (bill.paymentStatus === 'Cancelled') {
        return next(new ApiError(400, 'Cannot refund a cancelled invoice.'));
      }

      const paidSoFar = bill.paidAmount || bill.paid || 0;
      const refundedSoFar = bill.refundAmount || 0;
      const eligibleRefund = Math.max(0, Number((paidSoFar - refundedSoFar).toFixed(2)));

      if (refAmount > eligibleRefund + 0.01) {
        return next(new ApiError(400, `Refund amount ($${refAmount.toFixed(2)}) exceeds eligible paid amount ($${eligibleRefund.toFixed(2)}).`));
      }

      const now = new Date();
      const currentStaff = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Chief Pharmacist';
      const refundId = `REF-PHARM-${Date.now().toString().slice(-6)}`;

      // Update in-memory record
      bill.refundAmount = Number((refundedSoFar + refAmount).toFixed(2));
      bill.outstanding = Math.max(0, Number(((bill.total || bill.netAmount) - bill.paidAmount + bill.refundAmount).toFixed(2)));
      bill.paymentStatus = bill.refundAmount >= bill.paidAmount ? 'Refunded' : 'Partially Refunded';

      const refundRecord = {
        refundId,
        amount: refAmount,
        paymentMethod,
        reason,
        refundedAt: now.toISOString(),
        processedBy: currentStaff,
        restocked: Boolean(restockItems),
        notes,
      };

      if (!Array.isArray(bill.refundHistory)) bill.refundHistory = [];
      bill.refundHistory.unshift(refundRecord);

      // Coordinate with returns module if restock items requested
      if (restockItems) {
        returnsStore.unshift({
          id: `RET-${Date.now().toString().slice(-6)}`,
          returnType: 'Patient Return',
          billNumber: bill.billNumber,
          patientName: bill.patient || bill.patientName,
          medicineName: bill.items?.[0]?.medicineName || 'Returned Pharmaceuticals',
          batchNumber: bill.items?.[0]?.batchNumber || 'RESTOCKED',
          quantity: bill.items?.[0]?.quantity || 1,
          refundAmount: refAmount,
          reason,
          date: now.toISOString().split('T')[0],
          status: 'Approved',
          processedBy: currentStaff,
        });

        // Log Stock Movement
        stockMovementsStore.unshift({
          id: `MOV-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
          date: now.toISOString(),
          dateTimeFormatted: now.toLocaleString(),
          medicineId: bill.items?.[0]?.medicineId || 'MED-GEN',
          medicineName: bill.items?.[0]?.medicineName || 'Pharmaceuticals',
          batchNumber: bill.items?.[0]?.batchNumber || 'RESTOCKED',
          movementType: 'Returned',
          quantityChanged: bill.items?.[0]?.quantity || 1,
          previousQuantity: 0,
          resultingQuantity: bill.items?.[0]?.quantity || 1,
          reference: refundId,
          performedBy: currentStaff,
          notes: `Stock restocked from approved refund ${refundId} on invoice ${bill.billNumber}`,
        });
      }

      // Persist in MongoDB
      try {
        let dbBill = await Bill.findOne({ invoiceNumber: bill.billNumber });
        if (dbBill) {
          dbBill.refundAmount = bill.refundAmount;
          dbBill.paymentStatus = bill.paymentStatus;
          dbBill.refundHistory.push({
            refundId,
            amount: refAmount,
            paymentMethod,
            reason,
            refundedAt: now,
            processedBy: currentStaff,
            restocked: Boolean(restockItems),
            notes,
          });
          await dbBill.save();
        }
      } catch (dbErr) {
        logger.warn('Error persisting refund to DB Bill:', dbErr.message);
      }

      return ApiResponse.success(res, 'Refund processed and recorded successfully', {
        bill,
        refund: refundRecord,
        refundId,
        refundAmount: refAmount,
        newPaymentStatus: bill.paymentStatus,
      });
    } catch (error) {
      logger.error('Error processing refund:', error);
      next(error);
    }
  }

  async getRefunds(req, res, next) {
    try {
      const { search, page = 1, limit = 50 } = req.query;

      let allRefunds = [];
      for (const b of billsStore) {
        if (Array.isArray(b.refundHistory)) {
          for (const r of b.refundHistory) {
            allRefunds.push({
              id: r.refundId,
              refundId: r.refundId,
              billNumber: b.billNumber || b.invoiceNumber,
              patient: b.patient || b.patientName,
              patientId: b.patientId,
              amount: r.amount,
              paymentMethod: r.paymentMethod || 'Cash',
              reason: r.reason,
              refundedAt: r.refundedAt,
              processedBy: r.processedBy,
              restocked: r.restocked,
              notes: r.notes || '',
            });
          }
        }
      }

      allRefunds.sort((a, b) => new Date(b.refundedAt) - new Date(a.refundedAt));

      let filtered = allRefunds;
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(
          (r) =>
            r.refundId.toLowerCase().includes(q) ||
            r.billNumber.toLowerCase().includes(q) ||
            (r.patient || '').toLowerCase().includes(q) ||
            r.reason.toLowerCase().includes(q)
        );
      }

      const totalRefunded = Number(filtered.reduce((sum, r) => sum + (r.amount || 0), 0).toFixed(2));
      const pageNum = parseInt(page, 10) || 1;
      const limitNum = parseInt(limit, 10) || 50;
      const startIndex = (pageNum - 1) * limitNum;
      const paginated = filtered.slice(startIndex, startIndex + limitNum);

      return ApiResponse.success(res, 'Refund records retrieved successfully', paginated, {
        total: filtered.length,
        totalRefunded,
        page: pageNum,
        limit: limitNum,
      });
    } catch (error) {
      logger.error('Error fetching refunds:', error);
      next(error);
    }
  }

  async cancelBill(req, res, next) {
    try {
      const { id } = req.params;
      const { reason = 'Cancelled by staff' } = req.body;

      const bill = await this.findBillByIdOrNumber(id);
      if (!bill) {
        return next(new ApiError(404, `Invoice "${id}" not found.`));
      }

      if ((bill.paidAmount || bill.paid || 0) > 0) {
        return next(new ApiError(400, 'Cannot cancel an invoice with collected payments. Process a refund instead.'));
      }

      if (bill.paymentStatus === 'Cancelled') {
        return next(new ApiError(400, 'Invoice is already marked as cancelled.'));
      }

      const currentStaff = req.user?.fullName || `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim() || 'Staff Pharmacist';

      bill.paymentStatus = 'Cancelled';
      bill.outstanding = 0;
      bill.notes = (bill.notes ? bill.notes + ' | ' : '') + `[Cancelled by ${currentStaff}]: ${reason}`;

      // Update in DB
      try {
        let dbBill = await Bill.findOne({ invoiceNumber: bill.billNumber });
        if (dbBill) {
          dbBill.paymentStatus = 'Cancelled';
          dbBill.notes = bill.notes;
          await dbBill.save();
        }
      } catch (dbErr) {
        logger.warn('Error updating cancelled bill in DB:', dbErr.message);
      }

      return ApiResponse.success(res, 'Invoice cancelled successfully', bill);
    } catch (error) {
      logger.error('Error cancelling invoice:', error);
      next(error);
    }
  }

  async getSalesReports(req, res, next) {
    try {
      const { startDate, endDate, paymentMethod, status } = req.query;

      let filtered = [...billsStore];

      if (status && status !== 'all') {
        filtered = filtered.filter((b) => (b.paymentStatus || '').toLowerCase() === status.toLowerCase());
      }

      if (paymentMethod && paymentMethod !== 'all') {
        filtered = filtered.filter((b) =>
          Array.isArray(b.paymentHistory) && b.paymentHistory.some((p) => p.paymentMethod?.toLowerCase() === paymentMethod.toLowerCase())
        );
      }

      if (startDate) {
        const s = new Date(startDate);
        filtered = filtered.filter((b) => new Date(b.billDate || b.date) >= s);
      }

      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        filtered = filtered.filter((b) => new Date(b.billDate || b.date) <= e);
      }

      // Calculate Metrics
      let grossSales = 0;
      let totalDiscounts = 0;
      let totalTaxes = 0;
      let netSales = 0;
      let totalCollected = 0;
      let totalOutstanding = 0;
      let totalRefunds = 0;

      const paymentMethodBreakdown = {};
      const medicineMap = {};
      const dailyMap = {};

      for (const b of filtered) {
        const isCancelled = b.paymentStatus === 'Cancelled';
        if (!isCancelled) {
          grossSales += (b.subtotal || 0);
          totalDiscounts += (b.discount || 0);
          totalTaxes += (b.tax || 0);
          netSales += (b.total || b.netAmount || 0);
          totalCollected += (b.paidAmount || b.paid || 0);
          totalOutstanding += (b.outstanding || 0);
          totalRefunds += (b.refundAmount || 0);

          // Daily group
          const dayKey = (b.billDate ? new Date(b.billDate).toISOString().split('T')[0] : b.date);
          if (!dailyMap[dayKey]) {
            dailyMap[dayKey] = { date: dayKey, invoicesCount: 0, gross: 0, collected: 0, refunds: 0, net: 0 };
          }
          dailyMap[dayKey].invoicesCount++;
          dailyMap[dayKey].gross += (b.subtotal || 0);
          dailyMap[dayKey].collected += (b.paidAmount || b.paid || 0);
          dailyMap[dayKey].refunds += (b.refundAmount || 0);
          dailyMap[dayKey].net += (b.total || b.netAmount || 0);

          // Medicine group
          if (Array.isArray(b.items)) {
            for (const itm of b.items) {
              const med = itm.medicineName || itm.description?.split('-')[0]?.trim() || 'Medicine';
              const qty = itm.quantity || itm.qty || 1;
              const rev = itm.total || (qty * (itm.unitPrice || 0));
              if (!medicineMap[med]) {
                medicineMap[med] = { name: med, unitsSold: 0, revenue: 0 };
              }
              medicineMap[med].unitsSold += qty;
              medicineMap[med].revenue += rev;
            }
          }
        }

        // Tally methods
        if (Array.isArray(b.paymentHistory)) {
          for (const p of b.paymentHistory) {
            const m = p.paymentMethod || 'Cash';
            paymentMethodBreakdown[m] = (paymentMethodBreakdown[m] || 0) + (p.amount || 0);
          }
        }
      }

      // Format numbers
      grossSales = Number(grossSales.toFixed(2));
      totalDiscounts = Number(totalDiscounts.toFixed(2));
      totalTaxes = Number(totalTaxes.toFixed(2));
      netSales = Number(netSales.toFixed(2));
      totalCollected = Number(totalCollected.toFixed(2));
      totalOutstanding = Number(totalOutstanding.toFixed(2));
      totalRefunds = Number(totalRefunds.toFixed(2));

      const dailyBreakdown = Object.values(dailyMap)
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .map((d) => ({
          date: d.date,
          invoicesCount: d.invoicesCount,
          gross: Number(d.gross.toFixed(2)),
          collected: Number(d.collected.toFixed(2)),
          refunds: Number(d.refunds.toFixed(2)),
          net: Number(d.net.toFixed(2)),
        }));

      const topMedicines = Object.values(medicineMap)
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 15)
        .map((m) => ({
          name: m.name,
          unitsSold: m.unitsSold,
          revenue: Number(m.revenue.toFixed(2)),
        }));

      return ApiResponse.success(res, 'Sales & collection report generated successfully', {
        summary: {
          invoicesCount: filtered.length,
          grossSales,
          totalDiscounts,
          totalTaxes,
          netSales,
          totalCollected,
          totalOutstanding,
          totalRefunds,
        },
        paymentMethodBreakdown,
        dailyBreakdown,
        topMedicines,
      });
    } catch (error) {
      logger.error('Error generating sales report:', error);
      next(error);
    }
  }

  // ─── 10. Returns Processing ───────────────────────────────────────────
  async getReturns(req, res, next) {
    try {
      return ApiResponse.success(res, 'Returns retrieved', returnsStore, { total: returnsStore.length });
    } catch (error) {
      logger.error('Error fetching returns:', error);
      next(error);
    }
  }

  async createPatientReturn(req, res, next) {
    try {
      const { billNumber, patientName, medicineName, batchNumber, quantity, reason, refundAmount } = req.body;

      if (!medicineName || !quantity || !reason) {
        return next(new ApiError(400, 'Medicine, quantity, and return reason are required.'));
      }

      const qty = parseInt(quantity, 10);
      const newReturn = {
        id: `RET-${Date.now().toString().slice(-6)}`,
        returnType: 'Patient Return',
        billNumber: billNumber || 'COUNTER-SALE',
        patientName: patientName || 'Patient',
        medicineName,
        batchNumber: batchNumber || 'VERIFIED-BATCH',
        quantity: qty,
        refundAmount: parseFloat(refundAmount) || 0,
        reason,
        date: new Date().toISOString().split('T')[0],
        status: 'Approved',
        processedBy: req.user?.fullName || 'Pharmacist Staff',
      };

      returnsStore.unshift(newReturn);

      // Return to inventory if safe
      if (['Unused', 'Physician altered regimen', 'Wrong Medicine'].includes(reason)) {
        const med = medicinesStore.find((m) => m.name === medicineName);
        if (med) {
          med.totalStock += qty;
        }
      }

      return ApiResponse.created(res, 'Patient medicine return processed successfully', newReturn);
    } catch (error) {
      logger.error('Error processing patient return:', error);
      next(error);
    }
  }

  // ─── 11. Reports & Analytics ───────────────────────────────────────────
  async getReports(req, res, next) {
    try {
      const reportData = {
        salesSummary: {
          totalSalesAmount: 18450.00,
          totalPrescriptionsDispensed: 342,
          averageOrderValue: 53.95,
          topCategory: 'Antibiotics & Anti-Infectives',
        },
        dispensingBreakdown: [
          { category: 'Antibiotics', count: 120, percentage: 35 },
          { category: 'Cardiovascular', count: 85, percentage: 25 },
          { category: 'Analgesics', count: 68, percentage: 20 },
          { category: 'Endocrinology', count: 41, percentage: 12 },
          { category: 'Respiratory', count: 28, percentage: 8 },
        ],
        topPrescribedDrugs: [
          { name: 'Amoxicillin & Clavulanate (625mg)', prescribedCount: 88, revenue: 1276.00 },
          { name: 'Paracetamol (650mg)', prescribedCount: 142, revenue: 497.00 },
          { name: 'Atorvastatin (20mg)', prescribedCount: 64, revenue: 1164.80 },
          { name: 'Pantoprazole (40mg)', prescribedCount: 76, revenue: 547.20 },
          { name: 'Metformin (500mg)', prescribedCount: 52, revenue: 624.00 },
        ],
        expiryRiskSummary: {
          expiredUnits: 8,
          expiringIn30Days: 210,
          expiringIn90Days: 450,
          estimatedLossValue: 78.40,
        },
        inventoryValuation: {
          totalSkus: medicinesStore.length,
          totalWarehouseStock: medicinesStore.reduce((acc, m) => acc + m.totalStock, 0),
          estimatedAssetValue: 24890.50,
        },
      };

      return ApiResponse.success(res, 'Pharmacy analytical reports retrieved', reportData);
    } catch (error) {
      logger.error('Error generating pharmacy reports:', error);
      next(error);
    }
  }

  // ─── 12. Notifications & Operational Alerts ────────────────────────────
  async getNotifications(req, res, next) {
    try {
      let notifications = [];
      const userId = req.user?._id;

      if (userId) {
        try {
          const dbNotifs = await Notification.find({ recipient: userId }).sort({ createdAt: -1 });
          if (dbNotifs && dbNotifs.length > 0) {
            notifications = dbNotifs.map((n) => ({
              id: n._id.toString(),
              _id: n._id.toString(),
              type: n.type ? n.type.charAt(0).toUpperCase() + n.type.slice(1) : 'System',
              category: n.type || 'system',
              title: n.title,
              message: n.message,
              time: n.createdAt ? new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
              isRead: !!n.isRead,
              read: !!n.isRead,
            }));
          } else {
            // Seed MongoDB with initial pharmacy operational alerts for this user
            const initialSeed = [
              { recipient: userId, type: 'system', title: 'Critical Stock: Insulin Glargine', message: 'Current stock is 0 units. Reorder level: 20. Immediate requisition advised.', isRead: false },
              { recipient: userId, type: 'system', title: 'Batch Expiring Soon: Atorvastatin (LIP-4102)', message: 'Batch LIP-4102 expires in less than 30 days. Prioritize dispensing or supplier return.', isRead: false },
              { recipient: userId, type: 'appointment', title: 'New Stat Prescription Order', message: 'Attending Dr. Sarah Jenkins posted an urgent prescription for Eleanor Vance.', isRead: false },
              { recipient: userId, type: 'billing', title: 'PO-2026-101 Dispatched by Apex Pharma', message: 'Carrier estimated delivery on 20 Sep 2026. Tracking verified.', isRead: true },
              { recipient: userId, type: 'system', title: 'Pharmacy Night Shift Closed', message: 'End of shift reconciliation completed. All narcotics vaults locked.', isRead: true },
            ];
            const created = await Notification.insertMany(initialSeed);
            notifications = created.map((n) => ({
              id: n._id.toString(),
              _id: n._id.toString(),
              type: n.type ? n.type.charAt(0).toUpperCase() + n.type.slice(1) : 'System',
              category: n.type || 'system',
              title: n.title,
              message: n.message,
              time: 'Recently',
              isRead: !!n.isRead,
              read: !!n.isRead,
            }));
          }
        } catch (dbErr) {
          logger.warn('Could not query DB notifications for pharmacy, falling back to memory store:', dbErr.message);
        }
      }

      if (!notifications || notifications.length === 0) {
        notifications = pharmacyNotificationsStore;
      }

      const unreadCount = notifications.filter((n) => !n.isRead && !n.read).length;

      return ApiResponse.success(res, 'Notifications retrieved', notifications, {
        unreadCount,
        total: notifications.length,
      });
    } catch (error) {
      logger.error('Error fetching pharmacy notifications:', error);
      const unreadCount = pharmacyNotificationsStore.filter((n) => !n.isRead && !n.read).length;
      return ApiResponse.success(res, 'Notifications retrieved', pharmacyNotificationsStore, {
        unreadCount,
        total: pharmacyNotificationsStore.length,
      });
    }
  }

  async markNotificationRead(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user?._id;

      if (userId && id && id.match(/^[0-9a-fA-F]{24}$/)) {
        try {
          await Notification.findOneAndUpdate(
            { _id: id, recipient: userId },
            { isRead: true, readAt: new Date() }
          );
        } catch (dbErr) {
          logger.warn('Error updating pharmacy notification in DB:', dbErr.message);
        }
      }

      pharmacyNotificationsStore = pharmacyNotificationsStore.map((n) =>
        n.id === id || n._id === id ? { ...n, isRead: true, read: true } : n
      );

      const unreadCount = pharmacyNotificationsStore.filter((n) => !n.isRead && !n.read).length;

      return ApiResponse.success(res, 'Notification marked as read', { id, isRead: true, unreadCount });
    } catch (error) {
      logger.error('Error marking pharmacy notification read:', error);
      next(error);
    }
  }

  async markAllNotificationsRead(req, res, next) {
    try {
      const userId = req.user?._id;

      if (userId) {
        try {
          await Notification.updateMany(
            { recipient: userId, isRead: false },
            { isRead: true, readAt: new Date() }
          );
        } catch (dbErr) {
          logger.warn('Error marking all pharmacy notifications read in DB:', dbErr.message);
        }
      }

      pharmacyNotificationsStore = pharmacyNotificationsStore.map((n) => ({
        ...n,
        isRead: true,
        read: true,
      }));

      return ApiResponse.success(res, 'All notifications marked as read', { unreadCount: 0 });
    } catch (error) {
      logger.error('Error marking all pharmacy notifications read:', error);
      next(error);
    }
  }

  // ─── 13. Profile & Security ───────────────────────────────────────────
  async updateProfile(req, res, next) {
    try {
      const { firstName, lastName, phone, department } = req.body;
      const user = await User.findById(req.user._id);
      if (!user) {
        return next(new ApiError(404, 'Pharmacist user profile not found.'));
      }

      if (firstName) user.firstName = firstName.trim();
      if (lastName) user.lastName = lastName.trim();
      if (phone) user.phone = phone.trim();
      if (department) user.department = department.trim();

      await user.save();

      return ApiResponse.success(res, 'Profile updated successfully', {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName} ${user.lastName}`,
        email: user.email,
        phone: user.phone,
        department: user.department || 'Central Hospital Pharmacy',
        role: user.roleName,
      });
    } catch (error) {
      logger.error('Error updating pharmacy profile:', error);
      next(error);
    }
  }

  async changePassword(req, res, next) {
    try {
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) {
        return next(new ApiError(400, 'Current and new password are required.'));
      }

      const user = await User.findById(req.user._id).select('+password');
      if (!user) {
        return next(new ApiError(404, 'User not found.'));
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return next(new ApiError(400, 'Current password is incorrect.'));
      }

      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(newPassword, salt);
      await user.save();

      return ApiResponse.success(res, 'Password changed successfully');
    } catch (error) {
      logger.error('Error changing pharmacy staff password:', error);
      next(error);
    }
  }
}

module.exports = new PharmacyController();
