/**
 * SalaryStructureModal Component
 * 
 * Configures or updates employee compensation packages:
 * - Base salary and currency
 * - Itemized allowances (HRA, Medical, Transport, Special, etc.)
 * - Itemized statutory/voluntary deductions (TDS, PF, ESI, etc.)
 * - Employer contributions (separated from employee net pay)
 * - Bank details with payment preference
 * - Revision tracking and effective date boundaries
 */

import { useState, useEffect } from 'react';
import {
  X,
  DollarSign,
  Plus,
  Trash2,
  Building,
  CreditCard,
  Calendar,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  FileText,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function SalaryStructureModal({
  isOpen,
  onClose,
  structure = null,
  onSaved,
}) {
  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    employee: '',
    department: '',
    designation: '',
    structureName: 'Standard Hospital Compensation Plan',
    effectiveFrom: new Date().toISOString().substring(0, 10),
    effectiveTo: '',
    baseSalary: 0,
    currency: 'USD',
    allowances: [
      { name: 'House Rent Allowance (HRA)', amount: 0, isTaxable: true },
      { name: 'Medical Allowance', amount: 0, isTaxable: true },
      { name: 'Transport Allowance', amount: 0, isTaxable: true },
    ],
    deductions: [
      { name: 'Provident Fund (PF)', amount: 0, type: 'statutory' },
      { name: 'Tax Deducted at Source (TDS)', amount: 0, type: 'tax' },
    ],
    employerContributions: [
      { name: 'Employer PF Contribution', amount: 0 },
      { name: 'Hospital Health Coverage', amount: 0 },
    ],
    bankAccount: {
      accountHolderName: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      paymentPreference: 'bank_transfer',
    },
    changeReason: '',
  });

  // Populate data if editing
  useEffect(() => {
    if (!isOpen) return;

    // Fetch employee list for selection
    const fetchStaff = async () => {
      setLoadingEmployees(true);
      try {
        const res = await hrService.getEmployees({ limit: 100, status: 'Active' });
        const payload = res?.data?.data || res?.data || {};
        setEmployees(Array.isArray(payload) ? payload : (payload?.employees || []));
      } catch (err) {
        console.error('Failed to load employees for salary structure:', err);
      } finally {
        setLoadingEmployees(false);
      }
    };
    fetchStaff();

    if (structure) {
      setFormData({
        employee: structure.employee?._id || structure.employee || '',
        department: structure.department || '',
        designation: structure.designation || '',
        structureName: structure.structureName || 'Standard Hospital Compensation Plan',
        effectiveFrom: structure.effectiveFrom ? new Date(structure.effectiveFrom).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10),
        effectiveTo: structure.effectiveTo ? new Date(structure.effectiveTo).toISOString().substring(0, 10) : '',
        baseSalary: structure.baseSalary || 0,
        currency: structure.currency || 'USD',
        allowances: structure.allowances?.length ? structure.allowances : [
          { name: 'House Rent Allowance (HRA)', amount: 0, isTaxable: true },
        ],
        deductions: structure.deductions?.length ? structure.deductions : [
          { name: 'Provident Fund (PF)', amount: 0, type: 'statutory' },
        ],
        employerContributions: structure.employerContributions?.length ? structure.employerContributions : [
          { name: 'Employer PF Contribution', amount: 0 },
        ],
        bankAccount: {
          accountHolderName: structure.bankAccount?.accountHolderName || '',
          bankName: structure.bankAccount?.bankName || '',
          accountNumber: structure.bankAccount?.accountNumber || '',
          ifscCode: structure.bankAccount?.ifscCode || '',
          paymentPreference: structure.bankAccount?.paymentPreference || 'bank_transfer',
        },
        changeReason: '',
      });
    } else {
      // Reset form
      setFormData({
        employee: '',
        department: '',
        designation: '',
        structureName: 'Standard Hospital Compensation Plan',
        effectiveFrom: new Date().toISOString().substring(0, 10),
        effectiveTo: '',
        baseSalary: 0,
        currency: 'USD',
        allowances: [
          { name: 'House Rent Allowance (HRA)', amount: 0, isTaxable: true },
          { name: 'Medical Allowance', amount: 0, isTaxable: true },
          { name: 'Transport Allowance', amount: 0, isTaxable: true },
        ],
        deductions: [
          { name: 'Provident Fund (PF)', amount: 0, type: 'statutory' },
          { name: 'Tax Deducted at Source (TDS)', amount: 0, type: 'tax' },
        ],
        employerContributions: [
          { name: 'Employer PF Contribution', amount: 0 },
          { name: 'Hospital Health Coverage', amount: 0 },
        ],
        bankAccount: {
          accountHolderName: '',
          bankName: '',
          accountNumber: '',
          ifscCode: '',
          paymentPreference: 'bank_transfer',
        },
        changeReason: '',
      });
    }
    setErrorMsg('');
  }, [isOpen, structure]);

  if (!isOpen) return null;

  // Auto-fill dept & designation when employee selected
  const handleEmployeeChange = (empId) => {
    const selected = employees.find((e) => e._id === empId);
    setFormData((prev) => ({
      ...prev,
      employee: empId,
      department: selected?.department || prev.department,
      designation: selected?.designation || prev.designation,
      bankAccount: {
        ...prev.bankAccount,
        accountHolderName: selected ? `${selected.firstName} ${selected.lastName}`.trim() : prev.bankAccount.accountHolderName,
      },
    }));
  };

  // Calculations
  const baseSalary = Number(formData.baseSalary) || 0;
  const totalAllowances = formData.allowances.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  const grossSalary = baseSalary + totalAllowances;
  const totalDeductions = formData.deductions.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  const netSalary = Math.max(0, grossSalary - totalDeductions);
  const totalEmployerContributions = formData.employerContributions.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  const totalEmployerCost = grossSalary + totalEmployerContributions;

  // Row handlers
  const handleAddAllowance = () => {
    setFormData((prev) => ({
      ...prev,
      allowances: [...prev.allowances, { name: '', amount: 0, isTaxable: true }],
    }));
  };

  const handleRemoveAllowance = (idx) => {
    setFormData((prev) => ({
      ...prev,
      allowances: prev.allowances.filter((_, i) => i !== idx),
    }));
  };

  const handleUpdateAllowance = (idx, field, val) => {
    const updated = [...formData.allowances];
    updated[idx] = { ...updated[idx], [field]: val };
    setFormData({ ...formData, allowances: updated });
  };

  const handleAddDeduction = () => {
    setFormData((prev) => ({
      ...prev,
      deductions: [...prev.deductions, { name: '', amount: 0, type: 'statutory' }],
    }));
  };

  const handleRemoveDeduction = (idx) => {
    setFormData((prev) => ({
      ...prev,
      deductions: prev.deductions.filter((_, i) => i !== idx),
    }));
  };

  const handleUpdateDeduction = (idx, field, val) => {
    const updated = [...formData.deductions];
    updated[idx] = { ...updated[idx], [field]: val };
    setFormData({ ...formData, deductions: updated });
  };

  const handleAddEmployerContrib = () => {
    setFormData((prev) => ({
      ...prev,
      employerContributions: [...prev.employerContributions, { name: '', amount: 0 }],
    }));
  };

  const handleRemoveEmployerContrib = (idx) => {
    setFormData((prev) => ({
      ...prev,
      employerContributions: prev.employerContributions.filter((_, i) => i !== idx),
    }));
  };

  const handleUpdateEmployerContrib = (idx, field, val) => {
    const updated = [...formData.employerContributions];
    updated[idx] = { ...updated[idx], [field]: val };
    setFormData({ ...formData, employerContributions: updated });
  };

  // Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.employee) {
      setErrorMsg('Please select an employee.');
      return;
    }
    if (baseSalary <= 0) {
      setErrorMsg('Base salary must be greater than zero.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formData,
        baseSalary,
        totalAllowances,
        grossSalary,
        totalDeductions,
        netSalary,
        totalEmployerContributions,
        totalEmployerCost,
      };

      await hrService.saveSalaryStructure(payload);
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      console.error('Error saving salary structure:', err);
      setErrorMsg(err?.response?.data?.message || 'Failed to save salary structure.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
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
          borderRadius: '14px',
          width: '100%',
          maxWidth: '840px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <DollarSign size={20} style={{ color: '#0891b2' }} />
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                {structure ? 'Update Employee Salary Package' : 'Configure New Salary Package'}
              </h3>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Define base compensation, tax deductions, allowances, and institutional benefits.
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: '0.35rem',
              borderRadius: '6px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {errorMsg && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecdd3',
                color: '#e11d48',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Employee & Identification Section */}
          <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.85rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
              Employee Assignment & Scope
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Select Employee *
                </label>
                <select
                  required
                  disabled={!!structure}
                  value={formData.employee}
                  onChange={(e) => handleEmployeeChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    background: structure ? '#f1f5f9' : '#ffffff',
                  }}
                >
                  <option value="">-- Choose Staff Member --</option>
                  {employees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {emp.firstName} {emp.lastName} ({emp.employeeId || emp.role}) - {emp.department}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Department
                </label>
                <input
                  type="text"
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  placeholder="e.g. Intensive Care Unit"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Designation
                </label>
                <input
                  type="text"
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  placeholder="e.g. Senior Staff Nurse"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Effective Start Date *
                </label>
                <input
                  type="date"
                  required
                  value={formData.effectiveFrom}
                  onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>
            </div>
          </div>

          {/* Base Salary & Currency */}
          <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.85rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
              Base Compensation & Currency
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Monthly Base Salary *
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={formData.baseSalary}
                  onChange={(e) => setFormData({ ...formData, baseSalary: parseFloat(e.target.value) || 0 })}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Currency
                </label>
                <select
                  value={formData.currency}
                  onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Allowances */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Itemized Allowances (+Earnings)
              </h4>
              <button
                type="button"
                onClick={handleAddAllowance}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0.35rem 0.65rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  color: '#0891b2',
                }}
              >
                <Plus size={14} /> Add Allowance
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {formData.allowances.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Allowance title (e.g. HRA)"
                    value={item.name}
                    onChange={(e) => handleUpdateAllowance(idx, 'name', e.target.value)}
                    style={{ flex: 2, padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Amount"
                    value={item.amount}
                    onChange={(e) => handleUpdateAllowance(idx, 'amount', parseFloat(e.target.value) || 0)}
                    style={{ flex: 1, padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveAllowance(idx)}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '0.35rem' }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Deductions */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Itemized Employee Deductions (-Taxes & Statutory)
              </h4>
              <button
                type="button"
                onClick={handleAddDeduction}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '0.35rem 0.65rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  color: '#dc2626',
                }}
              >
                <Plus size={14} /> Add Deduction
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {formData.deductions.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Deduction title (e.g. PF, Health Ins.)"
                    value={item.name}
                    onChange={(e) => handleUpdateDeduction(idx, 'name', e.target.value)}
                    style={{ flex: 2, padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Amount"
                    value={item.amount}
                    onChange={(e) => handleUpdateDeduction(idx, 'amount', parseFloat(e.target.value) || 0)}
                    style={{ flex: 1, padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveDeduction(idx)}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '0.35rem' }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Employer Contributions (Part of CTC, excluded from Net Pay) */}
          <div style={{ background: '#f0fdf4', borderRadius: '10px', padding: '1.25rem', border: '1px solid #bbf7d0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#166534' }}>
                  Employer Contributions & Institutional Benefits
                </h4>
                <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: '#15803d' }}>
                  Hospital contributions form part of Total CTC and will NEVER be deducted from employee net take-home pay.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddEmployerContrib}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: '#ffffff',
                  border: '1px solid #86efac',
                  borderRadius: '6px',
                  padding: '0.35rem 0.65rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  color: '#166534',
                }}
              >
                <Plus size={14} /> Add Benefit
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {formData.employerContributions.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Benefit title (e.g. Employer PF, Hospital Ins.)"
                    value={item.name}
                    onChange={(e) => handleUpdateEmployerContrib(idx, 'name', e.target.value)}
                    style={{ flex: 2, padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Amount"
                    value={item.amount}
                    onChange={(e) => handleUpdateEmployerContrib(idx, 'amount', parseFloat(e.target.value) || 0)}
                    style={{ flex: 1, padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveEmployerContrib(idx)}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '0.35rem' }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Bank Account Details */}
          <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.85rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
              Salary Disbursement Bank Account
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={formData.bankAccount.accountHolderName}
                  onChange={(e) => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, accountHolderName: e.target.value } })}
                  placeholder="e.g. Dr. Johnathan Doe"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Bank Name
                </label>
                <input
                  type="text"
                  value={formData.bankAccount.bankName}
                  onChange={(e) => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, bankName: e.target.value } })}
                  placeholder="e.g. Chase National Bank"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Account Number
                </label>
                <input
                  type="text"
                  value={formData.bankAccount.accountNumber}
                  onChange={(e) => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, accountNumber: e.target.value } })}
                  placeholder="e.g. 987654321012"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Routing / IFSC Code
                </label>
                <input
                  type="text"
                  value={formData.bankAccount.ifscCode}
                  onChange={(e) => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, ifscCode: e.target.value } })}
                  placeholder="e.g. CHASEUS33XXX"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Disbursement Preference
                </label>
                <select
                  value={formData.bankAccount.paymentPreference}
                  onChange={(e) => setFormData({ ...formData, bankAccount: { ...formData.bankAccount, paymentPreference: e.target.value } })}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                >
                  <option value="bank_transfer">Direct Bank Transfer / Wire</option>
                  <option value="cheque">Bank Demand Cheque</option>
                  <option value="cash">Institutional Cash</option>
                </select>
              </div>
            </div>
          </div>

          {/* Change Reason for Auditing */}
          {structure && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Revision Reason / Justification (Audit Log)
              </label>
              <input
                type="text"
                placeholder="e.g. Annual merit increment or promotion"
                value={formData.changeReason}
                onChange={(e) => setFormData({ ...formData, changeReason: e.target.value })}
                style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
              />
            </div>
          )}

          {/* Live Summary Calculation Box */}
          <div
            style={{
              background: '#0f172a',
              color: '#ffffff',
              borderRadius: '10px',
              padding: '1.25rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '1rem',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
            }}
          >
            <div>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block' }}>Base Salary</span>
              <strong style={{ fontSize: '1.15rem' }}>${baseSalary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block' }}>Total Allowances</span>
              <strong style={{ fontSize: '1.15rem', color: '#4ade80' }}>+${totalAllowances.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block' }}>Gross Pay</span>
              <strong style={{ fontSize: '1.15rem' }}>${grossSalary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block' }}>Total Deductions</span>
              <strong style={{ fontSize: '1.15rem', color: '#f87171' }}>-${totalDeductions.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#38bdf8', display: 'block', fontWeight: 600 }}>Net Take-Home</span>
              <strong style={{ fontSize: '1.25rem', color: '#38bdf8' }}>${netSalary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: '#a7f3d0', display: 'block' }}>Employer Cost (CTC)</span>
              <strong style={{ fontSize: '1.15rem', color: '#a7f3d0' }}>${totalEmployerCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
          </div>

          {/* Footer Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.6rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.6rem 1.4rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: saving ? 'not-allowed' : 'pointer',
                boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
              }}
            >
              {saving ? 'Saving...' : structure ? 'Update Compensation Package' : 'Save Salary Package'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

