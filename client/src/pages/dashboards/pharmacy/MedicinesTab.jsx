/**
 * Medicine Catalog Tab Component
 * 
 * Comprehensive hospital pharmaceutical formulary management:
 * - Real-time metrics: Total Medicines, Active, Inactive, and Medicines with Inventory
 * - Search by Name, Generic Name, Brand, Strength, or Code
 * - Filters by Category, Dosage Form, and Catalog Status
 * - Full CRUD & Lifecycle: View Details, Add Medicine, Edit Master Record, Toggle Active/Inactive
 * - Clear separation of catalog formulary master from physical inventory batches
 * - Role-based authorization restricted to Pharmacists and Admins
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Layers,
  Search,
  Plus,
  RefreshCw,
  Eye,
  Package,
  X,
  AlertCircle,
  Edit,
  CheckCircle,
  AlertTriangle,
  Pill,
  ChevronRight,
  ShieldAlert,
  Power,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../../context/useAuth';
import { pharmacyService } from '../../../services/pharmacy.service';
import './MedicinesTab.css';

const DOSAGE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Inhaler',
  'Ointment',
  'Drops',
  'Suspension',
  'IV Infusion',
];

const CATEGORIES = [
  'Antibiotics',
  'Cardiovascular',
  'Endocrinology / Diabetes',
  'Analgesics & Antipyretics',
  'Gastroenterology',
  'Respiratory / Pulmonology',
  'Neurology / Psychiatric',
  'Emergency & Resuscitation',
  'Dermatology',
  'General Medicine',
];

export default function MedicinesTab({ onNavigateTab }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('q') || '';

  // Role permissions: Pharmacist and Admins have write permissions
  const canManage = useMemo(() => {
    const role = (user?.role || '').toLowerCase();
    return ['pharmacist', 'super_admin', 'hospital_admin', 'admin'].includes(role);
  }, [user]);

  // Data & KPI state
  const [medicines, setMedicines] = useState([]);
  const [summary, setSummary] = useState({
    totalMedicines: 0,
    activeMedicines: 0,
    inactiveMedicines: 0,
    medicinesWithInventory: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filter state
  const [search, setSearch] = useState(urlSearch);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dosageFormFilter, setDosageFormFilter] = useState('all');
  const [catalogStatusFilter, setCatalogStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');

  // Modals state
  const [selectedMed, setSelectedMed] = useState(null);
  const [detailedMed, setDetailedMed] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMed, setEditingMed] = useState(null);
  const [statusConfirmMed, setStatusConfirmMed] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Add Form state
  const initialFormState = {
    name: '',
    genericName: '',
    brand: '',
    strength: '',
    dosageForm: 'Tablet',
    category: 'Antibiotics',
    manufacturer: '',
    unit: 'Box of 100',
    unitPrice: '',
    reorderLevel: '30',
    initialStock: '0',
    catalogStatus: 'Active',
    description: '',
  };
  const [formData, setFormData] = useState(initialFormState);

  // Fetch medicines and summary from backend
  const fetchMedicines = useCallback(() => {
    setLoading(true);
    setError('');

    const params = {
      search: search.trim() || undefined,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      dosageForm: dosageFormFilter !== 'all' ? dosageFormFilter : undefined,
      catalogStatus: catalogStatusFilter !== 'all' ? catalogStatusFilter : undefined,
      sortBy,
      sortOrder,
    };

    pharmacyService.getMedicines(params)
      .then((res) => {
        const list = res.data?.medicines || res.data || [];
        const items = Array.isArray(list) ? list : [];
        setMedicines(items);

        // Extract summary metrics from response meta or calculate robustly
        if (res.meta?.summary) {
          setSummary(res.meta.summary);
        } else {
          setSummary({
            totalMedicines: items.length,
            activeMedicines: items.filter((m) => (m.catalogStatus || 'Active') === 'Active').length,
            inactiveMedicines: items.filter((m) => m.catalogStatus === 'Inactive').length,
            medicinesWithInventory: items.filter((m) => m.inventorySummary?.hasInventory).length,
          });
        }
      })
      .catch((err) => {
        console.error('Failed to load medicine catalog:', err);
        setError(err.response?.data?.message || err.message || 'Unable to load medicine catalog records.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [search, categoryFilter, dosageFormFilter, catalogStatusFilter, sortBy, sortOrder]);

  // Debounced search / filter fetch
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchMedicines();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchMedicines]);

  // Clear all filters
  const handleClearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setDosageFormFilter('all');
    setCatalogStatusFilter('all');
    setSortBy('name');
    setSortOrder('asc');
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
    categoryFilter !== 'all' ||
    dosageFormFilter !== 'all' ||
    catalogStatusFilter !== 'all' ||
    sortBy !== 'name'
  );

  // View Details Modal Handler
  const handleOpenDetails = (med) => {
    setSelectedMed(med);
    setDetailedMed(med);
    setDetailsLoading(true);

    pharmacyService.getMedicineById(med.id)
      .then((res) => {
        if (res.data) {
          setDetailedMed(res.data);
        }
      })
      .catch((err) => {
        console.warn('Could not fetch in-depth medicine details:', err);
      })
      .finally(() => {
        setDetailsLoading(false);
      });
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setFormData(initialFormState);
    setFormErrors({});
    setError('');
    setShowAddModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (med) => {
    setEditingMed(med);
    setFormData({
      name: med.name || '',
      genericName: med.genericName || '',
      brand: med.brand || med.name || '',
      strength: med.strength || '',
      dosageForm: med.dosageForm || 'Tablet',
      category: med.category || 'General Medicine',
      manufacturer: med.manufacturer || '',
      unit: med.unit || 'Box of 100',
      unitPrice: med.unitPrice !== undefined ? String(med.unitPrice) : '',
      reorderLevel: med.reorderLevel !== undefined ? String(med.reorderLevel) : '30',
      initialStock: '0',
      catalogStatus: med.catalogStatus || 'Active',
      description: med.description || '',
    });
    setFormErrors({});
    setError('');
  };

  // Form Field Validation
  const validateForm = () => {
    const errors = {};
    if (!formData.name.trim()) errors.name = 'Medicine name is required.';
    if (!formData.genericName.trim()) errors.genericName = 'Generic / active ingredient is required.';
    if (!formData.strength.trim()) errors.strength = 'Strength is required (e.g. 500 mg, 10 ml).';
    if (!formData.dosageForm.trim()) errors.dosageForm = 'Dosage formulation is required.';
    if (!formData.category.trim()) errors.category = 'Therapeutic category is required.';
    if (!formData.unit.trim()) errors.unit = 'Dispensing unit is required.';

    if (formData.unitPrice && isNaN(parseFloat(formData.unitPrice))) {
      errors.unitPrice = 'Unit price must be a valid number.';
    }
    if (formData.reorderLevel && isNaN(parseInt(formData.reorderLevel, 10))) {
      errors.reorderLevel = 'Reorder level must be an integer.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Add Medicine
  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    setError('');

    pharmacyService.addMedicine({
      ...formData,
      name: formData.name.trim(),
      genericName: formData.genericName.trim(),
      brand: formData.brand.trim() || formData.name.trim(),
      strength: formData.strength.trim(),
      manufacturer: formData.manufacturer.trim(),
      unit: formData.unit.trim(),
      unitPrice: parseFloat(formData.unitPrice) || 0,
      reorderLevel: parseInt(formData.reorderLevel, 10) || 30,
      initialStock: parseInt(formData.initialStock, 10) || 0,
      description: formData.description.trim(),
    })
      .then((res) => {
        setShowAddModal(false);
        setSuccessMsg(`Medicine "${res.data?.name || formData.name}" registered successfully.`);
        setTimeout(() => setSuccessMsg(''), 4000);
        fetchMedicines();
      })
      .catch((err) => {
        const msg = err.response?.data?.message || err.message || 'Failed to add medicine.';
        setError(msg);
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  // Submit Edit Medicine
  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (!validateForm() || !editingMed) return;

    setSubmitting(true);
    setError('');

    pharmacyService.updateMedicine(editingMed.id, {
      name: formData.name.trim(),
      genericName: formData.genericName.trim(),
      brand: formData.brand.trim(),
      strength: formData.strength.trim(),
      dosageForm: formData.dosageForm,
      category: formData.category,
      manufacturer: formData.manufacturer.trim(),
      unit: formData.unit.trim(),
      unitPrice: parseFloat(formData.unitPrice) || 0,
      reorderLevel: parseInt(formData.reorderLevel, 10) || 30,
      catalogStatus: formData.catalogStatus,
      description: formData.description.trim(),
    })
      .then((res) => {
        setEditingMed(null);
        setSuccessMsg(`Medicine "${res.data?.name || formData.name}" updated successfully.`);
        setTimeout(() => setSuccessMsg(''), 4000);
        fetchMedicines();
      })
      .catch((err) => {
        const msg = err.response?.data?.message || err.message || 'Failed to update medicine catalog.';
        setError(msg);
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  // Toggle Medicine Catalog Status
  const handleConfirmToggleStatus = () => {
    if (!statusConfirmMed) return;

    setSubmitting(true);
    const newStatus = statusConfirmMed.catalogStatus === 'Inactive' ? 'Active' : 'Inactive';

    pharmacyService.toggleMedicineStatus(statusConfirmMed.id, { catalogStatus: newStatus })
      .then(() => {
        setSuccessMsg(`Medicine "${statusConfirmMed.name}" status changed to ${newStatus}.`);
        setTimeout(() => setSuccessMsg(''), 4000);
        setStatusConfirmMed(null);
        fetchMedicines();
      })
      .catch((err) => {
        const msg = err.response?.data?.message || err.message || 'Failed to update status.';
        setError(msg);
        setStatusConfirmMed(null);
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  return (
    <div className="med-catalog-container">
      {/* ── 1. Page Header ── */}
      <div className="med-catalog-header">
        <div className="med-catalog-header__left">
          <div className="med-catalog-header__breadcrumbs">
            <span>Pharmacy Management</span>
            <ChevronRight size={13} />
            <span className="active">Medicine Catalog</span>
          </div>
          <h1 className="med-catalog-header__title">Medicine Catalog</h1>
          <p className="med-catalog-header__desc">
            Manage medicine information and catalog records.
          </p>
        </div>

        <div className="med-catalog-header__actions">
          {canManage && (
            <button
              type="button"
              className="med-action-btn med-action-btn--primary"
              onClick={handleOpenAdd}
            >
              <Plus size={16} />
              <span>Add Medicine</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Alerts & Feedback ── */}
      {error && (
        <div className="med-alert med-alert--error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>{error}</div>
        </div>
      )}

      {successMsg && (
        <div className="med-alert med-alert--success">
          <CheckCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>{successMsg}</div>
        </div>
      )}

      {/* ── 2. Summary Cards ── */}
      <div className="med-catalog-summary-grid">
        <div className="med-catalog-summary-card">
          <div className="med-catalog-summary-card__icon" style={{ background: '#f0f9ff', color: '#0891b2' }}>
            <Layers size={22} />
          </div>
          <div className="med-catalog-summary-card__info">
            <span className="med-catalog-summary-card__label">Total Medicines</span>
            <span className="med-catalog-summary-card__value">{summary.totalMedicines}</span>
            <span className="med-catalog-summary-card__sub">Distinct catalog entries</span>
          </div>
        </div>

        <div className="med-catalog-summary-card">
          <div className="med-catalog-summary-card__icon" style={{ background: '#ecfdf5', color: '#059669' }}>
            <CheckCircle size={22} />
          </div>
          <div className="med-catalog-summary-card__info">
            <span className="med-catalog-summary-card__label">Active Medicines</span>
            <span className="med-catalog-summary-card__value" style={{ color: '#047857' }}>
              {summary.activeMedicines}
            </span>
            <span className="med-catalog-summary-card__sub">Approved formulary items</span>
          </div>
        </div>

        <div className="med-catalog-summary-card">
          <div className="med-catalog-summary-card__icon" style={{ background: '#f8fafc', color: '#64748b' }}>
            <Power size={22} />
          </div>
          <div className="med-catalog-summary-card__info">
            <span className="med-catalog-summary-card__label">Inactive Medicines</span>
            <span className="med-catalog-summary-card__value" style={{ color: '#64748b' }}>
              {summary.inactiveMedicines}
            </span>
            <span className="med-catalog-summary-card__sub">Deactivated / retired</span>
          </div>
        </div>

        <div className="med-catalog-summary-card">
          <div className="med-catalog-summary-card__icon" style={{ background: '#fdf4ff', color: '#a21caf' }}>
            <Package size={22} />
          </div>
          <div className="med-catalog-summary-card__info">
            <span className="med-catalog-summary-card__label">With Inventory</span>
            <span className="med-catalog-summary-card__value" style={{ color: '#a21caf' }}>
              {summary.medicinesWithInventory}
            </span>
            <span className="med-catalog-summary-card__sub">Tracked physical stock</span>
          </div>
        </div>
      </div>

      {/* ── 3. Search & Filter Bar ── */}
      <div className="med-catalog-filter-bar">
        <div className="med-catalog-search-wrap">
          <Search size={16} />
          <input
            type="text"
            className="med-catalog-search-input"
            placeholder="Search by Medicine Name, Generic Name, Brand, Strength, or Code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="med-catalog-filters-group">
          <select
            className="med-catalog-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            title="Filter by Therapeutic Category"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <select
            className="med-catalog-select"
            value={dosageFormFilter}
            onChange={(e) => setDosageFormFilter(e.target.value)}
            title="Filter by Dosage Form"
          >
            <option value="all">All Dosage Forms</option>
            {DOSAGE_FORMS.map((form) => (
              <option key={form} value={form}>{form}</option>
            ))}
          </select>

          <select
            className="med-catalog-select"
            value={catalogStatusFilter}
            onChange={(e) => setCatalogStatusFilter(e.target.value)}
            title="Filter by Catalog Status"
          >
            <option value="all">All Catalog Statuses</option>
            <option value="Active">Active Formulary</option>
            <option value="Inactive">Inactive</option>
          </select>

          <select
            className="med-catalog-select"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(':');
              setSortBy(sb);
              setSortOrder(so);
            }}
            title="Sort records"
          >
            <option value="name:asc">Name (A → Z)</option>
            <option value="name:desc">Name (Z → A)</option>
            <option value="category:asc">Category (A → Z)</option>
            <option value="strength:asc">Strength (A → Z)</option>
            <option value="unitPrice:asc">Price (Low → High)</option>
            <option value="unitPrice:desc">Price (High → Low)</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              className="med-catalog-clear-btn"
              onClick={handleClearFilters}
              title="Reset all search filters"
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 4. Medicine Catalog Table ── */}
      <div className="med-catalog-card">
        <div className="med-catalog-table-wrap">
          <table className="med-catalog-table">
            <thead>
              <tr>
                <th style={{ minWidth: '180px' }}>Medicine Name</th>
                <th style={{ minWidth: '150px' }}>Generic Name</th>
                <th style={{ minWidth: '130px' }}>Brand / Manufacturer</th>
                <th>Strength</th>
                <th>Dosage Form</th>
                <th>Category</th>
                <th>Pack Info</th>
                <th>Catalog Status</th>
                <th style={{ minWidth: '160px' }}>Inventory Summary</th>
                <th style={{ textAlign: 'right', minWidth: '180px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                    <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                    <div style={{ fontWeight: 600 }}>Loading medicine catalog records...</div>
                  </td>
                </tr>
              ) : medicines.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                    <Pill size={40} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                    <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                      No medicine records found
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                      {hasActiveFilters
                        ? 'No catalog items match your search and filter criteria.'
                        : 'No pharmaceutical entries registered in this catalog yet.'}
                    </div>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        className="med-action-btn"
                        style={{ marginTop: '1rem', display: 'inline-flex' }}
                        onClick={handleClearFilters}
                      >
                        <RotateCcw size={14} />
                        <span>Clear Filters</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                medicines.map((m) => {
                  const inv = m.inventorySummary || {};
                  const isCatalogActive = (m.catalogStatus || 'Active') === 'Active';

                  return (
                    <tr key={m.id}>
                      <td>
                        <div className="med-catalog-name-cell">
                          <span className="med-catalog-name-text">{m.name}</span>
                          <span className="med-catalog-code-text">{m.id}</span>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{m.genericName || '—'}</td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {m.brand || m.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                          {m.manufacturer || 'Standard'}
                        </div>
                      </td>
                      <td style={{ fontWeight: 700 }}>{m.strength}</td>
                      <td>
                        <span className="med-badge med-badge--dosage">
                          {m.dosageForm}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{m.category}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{m.unit || 'Strip'}</div>
                        <div style={{ fontSize: '0.74rem', color: '#059669', fontWeight: 700 }}>
                          ₹{Number(m.unitPrice || 0).toFixed(2)}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`med-badge ${isCatalogActive ? 'med-badge--active' : 'med-badge--inactive'}`}
                        >
                          {isCatalogActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        {inv.hasInventory ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <span
                              className={`med-badge ${
                                inv.status === 'In Stock'
                                  ? 'med-badge--instock'
                                  : inv.status === 'Low Stock'
                                  ? 'med-badge--lowstock'
                                  : 'med-badge--outofstock'
                              }`}
                            >
                              {inv.status}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {inv.text}
                            </span>
                          </div>
                        ) : (
                          <span className="med-badge med-badge--norecord">
                            No inventory record
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="med-action-btn-group">
                          <button
                            type="button"
                            className="med-action-btn"
                            onClick={() => handleOpenDetails(m)}
                            title="View Full Formulary Profile"
                          >
                            <Eye size={13} />
                            <span>View</span>
                          </button>

                          {canManage && (
                            <button
                              type="button"
                              className="med-action-btn"
                              onClick={() => handleOpenEdit(m)}
                              title="Edit Catalog Master Information"
                            >
                              <Edit size={13} />
                              <span>Edit</span>
                            </button>
                          )}

                          {canManage && (
                            <button
                              type="button"
                              className={`med-action-btn ${isCatalogActive ? 'med-action-btn--warn' : 'med-action-btn--success'}`}
                              onClick={() => setStatusConfirmMed(m)}
                              title={isCatalogActive ? 'Deactivate from formulary' : 'Activate in formulary'}
                            >
                              <Power size={13} />
                              <span>{isCatalogActive ? 'Deactivate' : 'Activate'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="med-action-btn"
                            onClick={() => {
                              if (typeof onNavigateTab === 'function') {
                                onNavigateTab('inventory');
                              }
                            }}
                            title="View Stock and Batches in Inventory Module"
                          >
                            <Package size={13} />
                            <span>Inventory</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 5. View Details Modal ── */}
      {selectedMed && detailedMed && (
        <div className="med-modal-overlay" onClick={() => setSelectedMed(null)}>
          <div className="med-modal" onClick={(e) => e.stopPropagation()}>
            <div className="med-modal-header">
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                  Formulary Master Details
                </div>
                <h3 className="med-modal-title">{detailedMed.name}</h3>
              </div>
              <button
                type="button"
                className="med-action-btn"
                onClick={() => setSelectedMed(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="med-modal-body">
              {detailsLoading && (
                <div style={{ textAlign: 'center', padding: '1rem', color: '#0891b2' }}>
                  <RefreshCw size={20} className="rec-spin" style={{ margin: '0 auto' }} />
                </div>
              )}

              <div className="med-details-grid">
                <div className="med-details-item">
                  <div className="med-details-item__label">Medicine ID / Code</div>
                  <div className="med-details-item__val">{detailedMed.id}</div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Generic / Active Ingredient</div>
                  <div className="med-details-item__val">{detailedMed.genericName || '—'}</div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Brand / Trade Name</div>
                  <div className="med-details-item__val">{detailedMed.brand || detailedMed.name}</div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Strength & Formulation</div>
                  <div className="med-details-item__val">{detailedMed.strength} • {detailedMed.dosageForm}</div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Therapeutic Category</div>
                  <div className="med-details-item__val">{detailedMed.category}</div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Manufacturer</div>
                  <div className="med-details-item__val">{detailedMed.manufacturer || 'Standard Pharmaceuticals'}</div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Dispensing Unit & Price</div>
                  <div className="med-details-item__val">
                    {detailedMed.unit} • ₹{Number(detailedMed.unitPrice || 0).toFixed(2)}
                  </div>
                </div>

                <div className="med-details-item">
                  <div className="med-details-item__label">Catalog Status</div>
                  <div className="med-details-item__val">
                    <span className={`med-badge ${detailedMed.catalogStatus === 'Inactive' ? 'med-badge--inactive' : 'med-badge--active'}`}>
                      {detailedMed.catalogStatus || 'Active'}
                    </span>
                  </div>
                </div>
              </div>

              {detailedMed.description && (
                <div style={{ background: 'var(--bg-surface)', padding: '0.85rem', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.84rem' }}>
                  <strong>Clinical Notes & Administration:</strong> {detailedMed.description}
                </div>
              )}

              {/* Linked Physical Batches Section */}
              <div style={{ marginTop: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                    Linked Inventory & Batches
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Separate physical lot records
                  </span>
                </div>

                {Array.isArray(detailedMed.batches) && detailedMed.batches.length > 0 ? (
                  <table className="med-batches-table">
                    <thead>
                      <tr>
                        <th>Batch #</th>
                        <th>Expiry Date</th>
                        <th>Available Qty</th>
                        <th>Supplier</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailedMed.batches.map((b) => (
                        <tr key={b.id || b.batchNumber}>
                          <td style={{ fontWeight: 600 }}>{b.batchNumber}</td>
                          <td>{b.expiryDate}</td>
                          <td style={{ fontWeight: 700, color: b.availableQuantity === 0 ? '#dc2626' : 'var(--text-primary)' }}>
                            {b.availableQuantity !== undefined ? b.availableQuantity : b.quantity}
                          </td>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{b.supplierName || '—'}</td>
                          <td>
                            <span className={`med-badge ${b.status === 'Valid' ? 'med-badge--instock' : 'med-badge--lowstock'}`}>
                              {b.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ padding: '1rem', background: 'var(--bg-surface)', borderRadius: '8px', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    No physical inventory batches recorded for this medicine.
                  </div>
                )}
              </div>
            </div>

            <div className="med-modal-footer">
              <button
                type="button"
                className="med-action-btn"
                onClick={() => setSelectedMed(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="med-action-btn med-action-btn--primary"
                onClick={() => {
                  setSelectedMed(null);
                  if (typeof onNavigateTab === 'function') {
                    onNavigateTab('inventory');
                  }
                }}
              >
                <Package size={15} />
                <span>View in Inventory & Expiry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 6. Add Medicine Modal ── */}
      {showAddModal && (
        <div className="med-modal-overlay" onClick={() => !submitting && setShowAddModal(false)}>
          <div className="med-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAddSubmit}>
              <div className="med-modal-header">
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                    Formulary Registration
                  </div>
                  <h3 className="med-modal-title">Add Medicine to Catalog</h3>
                </div>
                <button
                  type="button"
                  className="med-action-btn"
                  onClick={() => setShowAddModal(false)}
                  disabled={submitting}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="med-modal-body">
                {error && (
                  <div className="med-alert med-alert--error">
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <div>{error}</div>
                  </div>
                )}

                <div className="med-form-grid">
                  <div className="med-form-group">
                    <label className="med-form-label">
                      Medicine / Product Name <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      placeholder="e.g. Augmentin 625 Duo"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                    {formErrors.name && <div className="med-field-error">{formErrors.name}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Generic Name / Active Ingredient <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      placeholder="e.g. Amoxicillin + Potassium Clavulanate"
                      value={formData.genericName}
                      onChange={(e) => setFormData({ ...formData, genericName: e.target.value })}
                    />
                    {formErrors.genericName && <div className="med-field-error">{formErrors.genericName}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Brand / Trade Name</label>
                    <input
                      type="text"
                      className="med-form-input"
                      placeholder="e.g. Augmentin"
                      value={formData.brand}
                      onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Strength <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      placeholder="e.g. 625 mg, 500 mg, 10 mg/ml"
                      value={formData.strength}
                      onChange={(e) => setFormData({ ...formData, strength: e.target.value })}
                    />
                    {formErrors.strength && <div className="med-field-error">{formErrors.strength}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Dosage Form <span className="req">*</span>
                    </label>
                    <select
                      className="med-form-select"
                      value={formData.dosageForm}
                      onChange={(e) => setFormData({ ...formData, dosageForm: e.target.value })}
                    >
                      {DOSAGE_FORMS.map((form) => (
                        <option key={form} value={form}>{form}</option>
                      ))}
                    </select>
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Therapeutic Category <span className="req">*</span>
                    </label>
                    <select
                      className="med-form-select"
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Manufacturer</label>
                    <input
                      type="text"
                      className="med-form-input"
                      placeholder="e.g. GlaxoSmithKline"
                      value={formData.manufacturer}
                      onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Dispensing Unit / Pack <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      placeholder="e.g. Strip of 10, Bottle of 100ml"
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    />
                    {formErrors.unit && <div className="med-field-error">{formErrors.unit}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Unit Retail Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="med-form-input"
                      placeholder="e.g. 180.00"
                      value={formData.unitPrice}
                      onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })}
                    />
                    {formErrors.unitPrice && <div className="med-field-error">{formErrors.unitPrice}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Reorder Level Threshold</label>
                    <input
                      type="number"
                      className="med-form-input"
                      placeholder="e.g. 30"
                      value={formData.reorderLevel}
                      onChange={(e) => setFormData({ ...formData, reorderLevel: e.target.value })}
                    />
                    {formErrors.reorderLevel && <div className="med-field-error">{formErrors.reorderLevel}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Catalog Formulary Status</label>
                    <select
                      className="med-form-select"
                      value={formData.catalogStatus}
                      onChange={(e) => setFormData({ ...formData, catalogStatus: e.target.value })}
                    >
                      <option value="Active">Active (Prescribable)</option>
                      <option value="Inactive">Inactive (Deactivated)</option>
                    </select>
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Initial Stock (Units, Optional)</label>
                    <input
                      type="number"
                      className="med-form-input"
                      placeholder="0"
                      value={formData.initialStock}
                      onChange={(e) => setFormData({ ...formData, initialStock: e.target.value })}
                    />
                  </div>
                </div>

                <div className="med-form-group">
                  <label className="med-form-label">Description / Clinical Indications</label>
                  <textarea
                    rows={2}
                    className="med-form-textarea"
                    placeholder="Brief clinical notes, precautions, or indications..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="med-modal-footer">
                <button
                  type="button"
                  className="med-action-btn"
                  onClick={() => setShowAddModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="med-action-btn med-action-btn--primary"
                  disabled={submitting}
                >
                  {submitting ? <RefreshCw size={14} className="rec-spin" /> : <Plus size={14} />}
                  <span>{submitting ? 'Registering...' : 'Add Medicine'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 7. Edit Medicine Modal ── */}
      {editingMed && (
        <div className="med-modal-overlay" onClick={() => !submitting && setEditingMed(null)}>
          <div className="med-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleEditSubmit}>
              <div className="med-modal-header">
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                    Edit Master Information
                  </div>
                  <h3 className="med-modal-title">Edit {editingMed.name}</h3>
                </div>
                <button
                  type="button"
                  className="med-action-btn"
                  onClick={() => setEditingMed(null)}
                  disabled={submitting}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="med-modal-body">
                {error && (
                  <div className="med-alert med-alert--error">
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <div>{error}</div>
                  </div>
                )}

                <div style={{ padding: '0.75rem', background: '#f0f9ff', borderRadius: '8px', border: '1px solid #bae6fd', color: '#0369a1', fontSize: '0.78rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <ShieldAlert size={16} style={{ flexShrink: 0 }} />
                  <span>
                    Note: Editing master details only updates formulary properties. Physical stock quantities, batches, and historical prescriptions remain strictly preserved.
                  </span>
                </div>

                <div className="med-form-grid">
                  <div className="med-form-group">
                    <label className="med-form-label">
                      Medicine / Product Name <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                    {formErrors.name && <div className="med-field-error">{formErrors.name}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Generic Name / Active Ingredient <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      value={formData.genericName}
                      onChange={(e) => setFormData({ ...formData, genericName: e.target.value })}
                    />
                    {formErrors.genericName && <div className="med-field-error">{formErrors.genericName}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Brand / Trade Name</label>
                    <input
                      type="text"
                      className="med-form-input"
                      value={formData.brand}
                      onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">
                      Strength <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="med-form-input"
                      value={formData.strength}
                      onChange={(e) => setFormData({ ...formData, strength: e.target.value })}
                    />
                    {formErrors.strength && <div className="med-field-error">{formErrors.strength}</div>}
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Dosage Form</label>
                    <select
                      className="med-form-select"
                      value={formData.dosageForm}
                      onChange={(e) => setFormData({ ...formData, dosageForm: e.target.value })}
                    >
                      {DOSAGE_FORMS.map((form) => (
                        <option key={form} value={form}>{form}</option>
                      ))}
                    </select>
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Therapeutic Category</label>
                    <select
                      className="med-form-select"
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Manufacturer</label>
                    <input
                      type="text"
                      className="med-form-input"
                      value={formData.manufacturer}
                      onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Dispensing Unit / Pack</label>
                    <input
                      type="text"
                      className="med-form-input"
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Unit Retail Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="med-form-input"
                      value={formData.unitPrice}
                      onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Reorder Level Threshold</label>
                    <input
                      type="number"
                      className="med-form-input"
                      value={formData.reorderLevel}
                      onChange={(e) => setFormData({ ...formData, reorderLevel: e.target.value })}
                    />
                  </div>

                  <div className="med-form-group">
                    <label className="med-form-label">Catalog Formulary Status</label>
                    <select
                      className="med-form-select"
                      value={formData.catalogStatus}
                      onChange={(e) => setFormData({ ...formData, catalogStatus: e.target.value })}
                    >
                      <option value="Active">Active (Prescribable)</option>
                      <option value="Inactive">Inactive (Deactivated)</option>
                    </select>
                  </div>
                </div>

                <div className="med-form-group">
                  <label className="med-form-label">Description / Clinical Indications</label>
                  <textarea
                    rows={2}
                    className="med-form-textarea"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="med-modal-footer">
                <button
                  type="button"
                  className="med-action-btn"
                  onClick={() => setEditingMed(null)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="med-action-btn med-action-btn--primary"
                  disabled={submitting}
                >
                  {submitting ? <RefreshCw size={14} className="rec-spin" /> : <Edit size={14} />}
                  <span>{submitting ? 'Updating...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 8. Status Toggle Confirmation Dialog ── */}
      {statusConfirmMed && (
        <div className="med-modal-overlay" onClick={() => !submitting && setStatusConfirmMed(null)}>
          <div className="med-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="med-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={20} color="#b45309" />
                <h3 className="med-modal-title">
                  {statusConfirmMed.catalogStatus === 'Inactive' ? 'Activate Medicine?' : 'Deactivate Medicine?'}
                </h3>
              </div>
              <button
                type="button"
                className="med-action-btn"
                onClick={() => setStatusConfirmMed(null)}
                disabled={submitting}
              >
                <X size={16} />
              </button>
            </div>

            <div className="med-modal-body">
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                Are you sure you want to change the formulary status of{' '}
                <strong>{statusConfirmMed.name} ({statusConfirmMed.strength})</strong> to{' '}
                <strong style={{ color: statusConfirmMed.catalogStatus === 'Inactive' ? '#047857' : '#b91c1c' }}>
                  {statusConfirmMed.catalogStatus === 'Inactive' ? 'Active' : 'Inactive'}
                </strong>?
              </p>
              <div style={{ marginTop: '0.75rem', padding: '0.65rem 0.85rem', background: 'var(--bg-surface)', borderRadius: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {statusConfirmMed.catalogStatus === 'Inactive'
                  ? 'Activating this medicine will make it selectable in the prescription ordering workflow.'
                  : 'Deactivating this medicine prevents new prescriptions from selecting it while safely preserving historical dispensing records, bills, and physical inventory batches.'}
              </div>
            </div>

            <div className="med-modal-footer">
              <button
                type="button"
                className="med-action-btn"
                onClick={() => setStatusConfirmMed(null)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`med-action-btn ${statusConfirmMed.catalogStatus === 'Inactive' ? 'med-action-btn--success' : 'med-action-btn--warn'}`}
                onClick={handleConfirmToggleStatus}
                disabled={submitting}
              >
                {submitting ? <RefreshCw size={14} className="rec-spin" /> : <Power size={14} />}
                <span>
                  {submitting ? 'Updating...' : statusConfirmMed.catalogStatus === 'Inactive' ? 'Confirm Activation' : 'Confirm Deactivation'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
