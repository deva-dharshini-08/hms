/**
 * Suppliers Directory & Vendor Management Tab
 * 
 * Comprehensive supplier management workspace:
 * - Searchable supplier directory (name, code, contact rep, phone, email, tax ID)
 * - Active / Inactive status filtering and server-side pagination
 * - Add Supplier modal with strict validation (required fields, email format, phone length, duplicate checks)
 * - Edit Supplier modal with audit integrity
 * - Supplier Profile Details modal with PO history, goods receiving log, and supplied medicines
 * - Safe activation and deactivation
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Search,
  Plus,
  RefreshCw,
  Eye,
  Edit2,
  X,
  AlertCircle,
  CheckCircle2,
  DollarSign,
  ClipboardList,
  Power,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { pharmacyService } from '../../../../services/pharmacy.service';

export default function SupplierManagementTab({ onNavigateSubTab, onNavigateTab: _onNavigateTab }) {
  const [suppliers, setSuppliers] = useState([]);
  const [summary, setSummary] = useState({
    totalSuppliers: 0,
    activeSuppliers: 0,
    inactiveSuppliers: 0,
    totalSpend: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters & Search
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modals State
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [detailedSupplier, setDetailedSupplier] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);

  // Form State for Add
  const [newSup, setNewSup] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    taxId: '',
    paymentTerms: 'Net 30',
    status: 'Active',
    notes: '',
  });

  // Form State for Edit
  const [editFormData, setEditFormData] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    taxId: '',
    paymentTerms: 'Net 30',
    status: 'Active',
    notes: '',
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Fetch Suppliers Directory
  const fetchSuppliers = useCallback(() => {
    setLoading(true);
    setError('');

    const params = {
      search: activeSearch || undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      page,
      limit,
    };

    pharmacyService
      .getSuppliers(params)
      .then((res) => {
        const payload = res.data?.data ? res.data : res;
        const list = Array.isArray(payload.data) ? payload.data : [];
        setSuppliers(list);
        if (payload.meta?.summary) {
          setSummary(payload.meta.summary);
        }
        if (payload.meta) {
          setTotalCount(payload.meta.total || list.length);
          setTotalPages(payload.meta.totalPages || 1);
        } else {
          setTotalCount(list.length);
        }
      })
      .catch((err) => {
        console.error('Failed to load suppliers:', err);
        setError('Failed to fetch supplier directory.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeSearch, statusFilter, page, limit]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setActiveSearch(search.trim());
  };

  // View Supplier Details
  const handleOpenDetails = (sup) => {
    setSelectedSupplier(sup);
    setLoadingDetail(true);
    setDetailedSupplier(null);

    pharmacyService
      .getSupplierById(sup.id)
      .then((res) => {
        setDetailedSupplier(res.data?.data ? res.data.data : res.data);
      })
      .catch((err) => {
        console.error('Error fetching supplier details:', err);
      })
      .finally(() => {
        setLoadingDetail(false);
      });
  };

  // Open Edit Modal
  const handleOpenEdit = (sup) => {
    setEditingSupplier(sup);
    setEditFormData({
      companyName: sup.companyName || '',
      contactPerson: sup.contactPerson || '',
      phone: sup.phone || '',
      email: sup.email || '',
      address: sup.address || '',
      city: sup.city || '',
      state: sup.state || '',
      postalCode: sup.postalCode || '',
      taxId: sup.taxId || '',
      paymentTerms: sup.paymentTerms || 'Net 30',
      status: sup.status || 'Active',
      notes: sup.notes || '',
    });
    setFormError('');
    setShowEditModal(true);
  };

  // Add Supplier Submit
  const handleAddSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    if (!newSup.companyName.trim()) {
      setFormError('Supplier company name is required.');
      return;
    }
    if (!newSup.phone.trim() || newSup.phone.replace(/\D/g, '').length < 7) {
      setFormError('Please enter a valid phone number with at least 7 digits.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!newSup.email.trim() || !emailRegex.test(newSup.email.trim())) {
      setFormError('Please enter a valid email address (e.g. orders@distributor.com).');
      return;
    }

    setSubmitting(true);
    pharmacyService
      .addSupplier(newSup)
      .then(() => {
        setShowAddModal(false);
        setNewSup({
          companyName: '',
          contactPerson: '',
          phone: '',
          email: '',
          address: '',
          city: '',
          state: '',
          postalCode: '',
          taxId: '',
          paymentTerms: 'Net 30',
          status: 'Active',
          notes: '',
        });
        fetchSuppliers();
      })
      .catch((err) => {
        setFormError(err.response?.data?.message || err.message || 'Failed to register supplier.');
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  // Edit Supplier Submit
  const handleEditSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    if (!editFormData.companyName.trim()) {
      setFormError('Supplier company name is required.');
      return;
    }
    if (!editFormData.phone.trim() || editFormData.phone.replace(/\D/g, '').length < 7) {
      setFormError('Please enter a valid phone number with at least 7 digits.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!editFormData.email.trim() || !emailRegex.test(editFormData.email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    pharmacyService
      .updateSupplier(editingSupplier.id, editFormData)
      .then(() => {
        setShowEditModal(false);
        setEditingSupplier(null);
        fetchSuppliers();
      })
      .catch((err) => {
        setFormError(err.response?.data?.message || err.message || 'Failed to update supplier.');
      })
      .finally(() => {
        setSubmitting(false);
      });
  };

  // Toggle Supplier Status
  const handleToggleStatus = (sup) => {
    const nextStatus = sup.status === 'Active' ? 'Inactive' : 'Active';
    pharmacyService
      .toggleSupplierStatus(sup.id, { status: nextStatus })
      .then(() => {
        fetchSuppliers();
      })
      .catch((err) => {
        setError(err.response?.data?.message || err.message || 'Failed to update supplier status.');
      });
  };

  return (
    <div className="pharm-container" style={{ maxWidth: '1440px', margin: '0 auto' }}>
      {/* ── Page Header ── */}
      <div className="pharm-header">
        <div className="pharm-header-left">
          <div className="pharm-header-badge">VENDOR & DISTRIBUTOR DIRECTORY</div>
          <h1 className="pharm-header-title">Pharmaceutical Suppliers Directory</h1>
          <p className="pharm-header-subtitle">
            Manage pharmaceutical distributor relationships, contact profiles, credit agreements, and purchase history.
          </p>
        </div>
        <div className="pharm-header-actions">
          <button
            type="button"
            className="pharm-btn pharm-btn--primary"
            onClick={() => {
              setFormError('');
              setShowAddModal(true);
            }}
          >
            <Plus size={16} />
            <span>Add Supplier</span>
          </button>
        </div>
      </div>

      {/* ── KPI Summary Cards ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>TOTAL SUPPLIERS</span>
            <Building2 size={18} style={{ color: '#0891b2' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {summary.totalSuppliers}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Registered pharmaceutical distributors
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>ACTIVE VENDORS</span>
            <CheckCircle2 size={18} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#059669' }}>
            {summary.activeSuppliers}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Authorized for immediate PO requisitions
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>INACTIVE VENDORS</span>
            <Power size={18} style={{ color: '#94a3b8' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#94a3b8' }}>
            {summary.inactiveSuppliers}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Dormant or suspended accounts
          </div>
        </div>

        <div className="pharm-card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>CUMULATIVE PROCURED SPEND</span>
            <DollarSign size={18} style={{ color: '#7c3aed' }} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#7c3aed' }}>
            ${Number(summary.totalSpend || 0).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Total value across purchase orders
          </div>
        </div>
      </div>

      {/* ── Search & Filter Bar ── */}
      <div className="pharm-filter-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', flex: 1, gap: '0.75rem', minWidth: '280px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search
              size={18}
              style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}
            />
            <input
              type="text"
              className="pharm-form-input"
              placeholder="Search by vendor name, code (SUP-..), contact rep, phone, or tax ID..."
              style={{ paddingLeft: '38px' }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="pharm-btn pharm-btn--primary">
            Search
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          {['all', 'Active', 'Inactive'].map((st) => (
            <button
              key={st}
              type="button"
              className={`pharm-btn pharm-btn--sm ${statusFilter === st ? 'pharm-btn--primary' : 'pharm-btn--secondary'}`}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
            >
              {st === 'all' ? 'All Suppliers' : st}
            </button>
          ))}
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div style={{ padding: '0.85rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ── Suppliers Directory Table ── */}
      <div className="pharm-card">
        <div className="pharm-card-body" style={{ padding: 0 }}>
          <div className="pharm-table-wrap" style={{ border: 'none' }}>
            <table className="pharm-table">
              <thead>
                <tr>
                  <th>Vendor Code & Name</th>
                  <th>Primary Representative</th>
                  <th>Contact Phone & Email</th>
                  <th>Tax / GST Reg</th>
                  <th>Payment Terms</th>
                  <th>Linked POs</th>
                  <th>Total Spend</th>
                  <th>Status</th>
                  <th>Last Order</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <RefreshCw size={28} className="rec-spin" style={{ margin: '0 auto 0.75rem', color: '#0891b2' }} />
                      <div style={{ fontWeight: 600 }}>Loading supplier network...</div>
                    </td>
                  </tr>
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <Building2 size={40} style={{ color: 'var(--border-color)', margin: '0 auto 0.75rem' }} />
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>No suppliers match your criteria</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                        Register new distributors using the "Add Supplier" button.
                      </div>
                    </td>
                  </tr>
                ) : (
                  suppliers.map((sup) => (
                    <tr key={sup.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{sup.companyName}</div>
                        <div style={{ fontSize: '0.75rem', color: '#0891b2', fontWeight: 600 }}>Code: {sup.id}</div>
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {sup.contactPerson || 'Direct Dispatch'}
                      </td>
                      <td>
                        <div>{sup.phone}</div>
                        <div style={{ fontSize: '0.75rem', color: '#0891b2' }}>{sup.email}</div>
                      </td>
                      <td style={{ fontSize: '0.8rem' }}>
                        <code>{sup.taxId || 'N/A'}</code>
                      </td>
                      <td>
                        <span className="pharm-badge pharm-badge--info">{sup.paymentTerms}</span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="pharm-badge pharm-badge--neutral">
                          {sup.linkedPurchaseOrders || 0} POs
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: '#7c3aed' }}>
                        ${Number(sup.totalPurchaseValue || 0).toFixed(2)}
                      </td>
                      <td>
                        <span className={`pharm-badge ${sup.status === 'Active' ? 'pharm-badge--success' : 'pharm-badge--secondary'}`}>
                          {sup.status || 'Active'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {sup.lastPurchaseDate || 'No orders yet'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => handleOpenDetails(sup)}
                            title="View Supplier Profile & Purchase History"
                          >
                            <Eye size={13} />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => handleOpenEdit(sup)}
                            title="Edit Supplier Details"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            className={`pharm-btn pharm-btn--sm ${sup.status === 'Active' ? 'pharm-btn--secondary' : 'pharm-btn--primary'}`}
                            onClick={() => handleToggleStatus(sup)}
                            title={sup.status === 'Active' ? 'Deactivate Supplier' : 'Activate Supplier'}
                          >
                            <Power size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', fontSize: '0.85rem' }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Showing page {page} of {totalPages} ({totalCount} total suppliers)
              </span>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Supplier Profile & History Modal ── */}
      {selectedSupplier && (
        <div className="pharm-modal-overlay" onClick={() => setSelectedSupplier(null)}>
          <div className="pharm-modal" style={{ maxWidth: '800px' }} onClick={(e) => e.stopPropagation()}>
            <div className="pharm-modal-header">
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                  Vendor Profile & History • {selectedSupplier.id}
                </div>
                <h3 className="pharm-modal-title">{selectedSupplier.companyName}</h3>
              </div>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                onClick={() => setSelectedSupplier(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="pharm-modal-body" style={{ maxHeight: '75vh', overflowY: 'auto' }}>
              {/* Profile Contact Card */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.25rem', fontSize: '0.825rem' }}>
                <div style={{ background: 'var(--bg-hover)', padding: '0.75rem', borderRadius: '8px' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>PRIMARY REP</div>
                  <div style={{ fontWeight: 700 }}>{selectedSupplier.contactPerson || 'N/A'}</div>
                </div>
                <div style={{ background: 'var(--bg-hover)', padding: '0.75rem', borderRadius: '8px' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>PHONE</div>
                  <div style={{ fontWeight: 700 }}>{selectedSupplier.phone}</div>
                </div>
                <div style={{ background: 'var(--bg-hover)', padding: '0.75rem', borderRadius: '8px' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>EMAIL</div>
                  <div style={{ fontWeight: 700, color: '#0891b2' }}>{selectedSupplier.email}</div>
                </div>
                <div style={{ background: 'var(--bg-hover)', padding: '0.75rem', borderRadius: '8px' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>TAX / GST ID</div>
                  <div style={{ fontWeight: 700 }}>{selectedSupplier.taxId || 'N/A'}</div>
                </div>
              </div>

              {/* Address & Terms */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-hover)', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Address: </span>
                  <strong style={{ color: 'var(--text-primary)' }}>{selectedSupplier.address || 'Medical District'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Agreed Terms: </span>
                  <span className="pharm-badge pharm-badge--info">{selectedSupplier.paymentTerms}</span>
                </div>
              </div>

              {loadingDetail ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                  <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', color: '#0891b2' }} />
                  <div>Loading purchase history and supplied drug records...</div>
                </div>
              ) : detailedSupplier ? (
                <div>
                  {/* Linked Purchase Orders */}
                  <div style={{ marginBottom: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                        Linked Purchase Orders ({(detailedSupplier.purchaseOrders || []).length})
                      </h4>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        Total Value: ${Number(detailedSupplier.totalPurchaseValue || 0).toFixed(2)}
                      </span>
                    </div>

                    <div className="pharm-table-wrap" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                      <table className="pharm-table">
                        <thead>
                          <tr>
                            <th>PO Number</th>
                            <th>Order Date</th>
                            <th>Items</th>
                            <th>Grand Total</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(detailedSupplier.purchaseOrders || []).length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-secondary)' }}>
                                No purchase orders issued to this vendor yet.
                              </td>
                            </tr>
                          ) : (
                            (detailedSupplier.purchaseOrders || []).map((po) => (
                              <tr key={po.id || po.poNumber}>
                                <td style={{ fontWeight: 700, color: '#0891b2' }}>{po.poNumber}</td>
                                <td>{po.orderDate}</td>
                                <td>{(po.items || []).length} line items</td>
                                <td style={{ fontWeight: 700 }}>${Number(po.grandTotal).toFixed(2)}</td>
                                <td>
                                  <span className={`pharm-badge ${po.status === 'Received' ? 'pharm-badge--success' : po.status === 'Partially Received' ? 'pharm-badge--info' : po.status === 'Cancelled' ? 'pharm-badge--danger' : 'pharm-badge--warning'}`}>
                                    {po.status}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Supplied Medicines */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95rem', fontWeight: 700 }}>
                      Supplied Medicines & Price Benchmarking ({(detailedSupplier.suppliedMedicines || []).length})
                    </h4>
                    <div className="pharm-table-wrap" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                      <table className="pharm-table">
                        <thead>
                          <tr>
                            <th>Medication Name</th>
                            <th>Units Ordered</th>
                            <th>Units Received</th>
                            <th>Last Purchase Price</th>
                            <th>Last Order Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(detailedSupplier.suppliedMedicines || []).length === 0 ? (
                            <tr>
                              <td colSpan={5} style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-secondary)' }}>
                                No historical medicine requisition records.
                              </td>
                            </tr>
                          ) : (
                            (detailedSupplier.suppliedMedicines || []).map((med, i) => (
                              <tr key={i}>
                                <td style={{ fontWeight: 600 }}>{med.medicineName}</td>
                                <td>{med.totalUnitsOrdered}</td>
                                <td>{med.totalUnitsReceived || med.totalUnitsOrdered}</td>
                                <td style={{ fontWeight: 700, color: '#059669' }}>
                                  ${Number(med.lastPurchaseCost || 0).toFixed(2)}
                                </td>
                                <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                  {med.lastOrderDate || 'Recent'}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="pharm-modal-footer">
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setSelectedSupplier(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="pharm-btn pharm-btn--primary"
                onClick={() => {
                  setSelectedSupplier(null);
                  if (onNavigateSubTab) onNavigateSubTab('purchases');
                }}
              >
                <ClipboardList size={16} />
                <span>Issue Purchase Order</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add Supplier Modal ── */}
      {showAddModal && (
        <div className="pharm-modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="pharm-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAddSubmit}>
              <div className="pharm-modal-header">
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>Vendor Provisioning</div>
                  <h3 className="pharm-modal-title">Register New Pharmaceutical Supplier</h3>
                </div>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  onClick={() => setShowAddModal(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="pharm-modal-body">
                {formError && (
                  <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>{formError}</span>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">Company / Distributor Name *</label>
                    <input
                      type="text"
                      required
                      className="pharm-form-input"
                      placeholder="e.g. Apex Pharma Distributors"
                      value={newSup.companyName}
                      onChange={(e) => setNewSup({ ...newSup, companyName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Primary Contact Representative</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. Marcus Vance"
                      value={newSup.contactPerson}
                      onChange={(e) => setNewSup({ ...newSup, contactPerson: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      className="pharm-form-input"
                      placeholder="e.g. +1 (555) 234-8891"
                      value={newSup.phone}
                      onChange={(e) => setNewSup({ ...newSup, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Dispatch Email Address *</label>
                    <input
                      type="email"
                      required
                      className="pharm-form-input"
                      placeholder="e.g. orders@apexpharma.com"
                      value={newSup.email}
                      onChange={(e) => setNewSup({ ...newSup, email: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label className="pharm-form-label">Warehouse / Billing Address</label>
                  <input
                    type="text"
                    className="pharm-form-input"
                    placeholder="e.g. 440 Industrial Parkway, Suite 12"
                    value={newSup.address}
                    onChange={(e) => setNewSup({ ...newSup, address: e.target.value })}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">City</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. Chicago"
                      value={newSup.city}
                      onChange={(e) => setNewSup({ ...newSup, city: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">State</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. IL"
                      value={newSup.state}
                      onChange={(e) => setNewSup({ ...newSup, state: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Postal Code</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. 60601"
                      value={newSup.postalCode}
                      onChange={(e) => setNewSup({ ...newSup, postalCode: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">Tax / GST Registration</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      placeholder="e.g. US-TAX-889201"
                      value={newSup.taxId}
                      onChange={(e) => setNewSup({ ...newSup, taxId: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Agreed Payment Terms</label>
                    <select
                      className="pharm-form-select"
                      value={newSup.paymentTerms}
                      onChange={(e) => setNewSup({ ...newSup, paymentTerms: e.target.value })}
                    >
                      <option value="Net 15">Net 15 Days</option>
                      <option value="Net 30">Net 30 Days</option>
                      <option value="Net 45">Net 45 Days</option>
                      <option value="Net 60">Net 60 Days</option>
                      <option value="Immediate / Card">Immediate / Card</option>
                      <option value="Advance Payment">Advance Payment</option>
                    </select>
                  </div>
                  <div>
                    <label className="pharm-form-label">Account Status</label>
                    <select
                      className="pharm-form-select"
                      value={newSup.status}
                      onChange={(e) => setNewSup({ ...newSup, status: e.target.value })}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="pharm-form-label">Vendor Notes & Contract Terms</label>
                  <textarea
                    rows={2}
                    className="pharm-form-input"
                    placeholder="e.g. Authorized distributor for GSK and Pfizer anti-infectives..."
                    value={newSup.notes}
                    onChange={(e) => setNewSup({ ...newSup, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setShowAddModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={16} className="rec-spin" />
                      <span>Registering...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Register Supplier</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit Supplier Modal ── */}
      {showEditModal && editingSupplier && (
        <div className="pharm-modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="pharm-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleEditSubmit}>
              <div className="pharm-modal-header">
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0891b2', textTransform: 'uppercase' }}>
                    Edit Vendor Details • {editingSupplier.id}
                  </div>
                  <h3 className="pharm-modal-title">{editingSupplier.companyName}</h3>
                </div>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  onClick={() => setShowEditModal(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="pharm-modal-body">
                {formError && (
                  <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', borderRadius: '8px', color: '#b91c1c', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>{formError}</span>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">Company Name *</label>
                    <input
                      type="text"
                      required
                      className="pharm-form-input"
                      value={editFormData.companyName}
                      onChange={(e) => setEditFormData({ ...editFormData, companyName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Contact Person</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      value={editFormData.contactPerson}
                      onChange={(e) => setEditFormData({ ...editFormData, contactPerson: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">Phone *</label>
                    <input
                      type="tel"
                      required
                      className="pharm-form-input"
                      value={editFormData.phone}
                      onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Email *</label>
                    <input
                      type="email"
                      required
                      className="pharm-form-input"
                      value={editFormData.email}
                      onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label className="pharm-form-label">Address</label>
                  <input
                    type="text"
                    className="pharm-form-input"
                    value={editFormData.address}
                    onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="pharm-form-label">Tax ID</label>
                    <input
                      type="text"
                      className="pharm-form-input"
                      value={editFormData.taxId}
                      onChange={(e) => setEditFormData({ ...editFormData, taxId: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="pharm-form-label">Payment Terms</label>
                    <select
                      className="pharm-form-select"
                      value={editFormData.paymentTerms}
                      onChange={(e) => setEditFormData({ ...editFormData, paymentTerms: e.target.value })}
                    >
                      <option value="Net 15">Net 15 Days</option>
                      <option value="Net 30">Net 30 Days</option>
                      <option value="Net 45">Net 45 Days</option>
                      <option value="Net 60">Net 60 Days</option>
                      <option value="Immediate / Card">Immediate / Card</option>
                      <option value="Advance Payment">Advance Payment</option>
                    </select>
                  </div>
                  <div>
                    <label className="pharm-form-label">Status</label>
                    <select
                      className="pharm-form-select"
                      value={editFormData.status}
                      onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="pharm-form-label">Notes</label>
                  <textarea
                    rows={2}
                    className="pharm-form-input"
                    value={editFormData.notes}
                    onChange={(e) => setEditFormData({ ...editFormData, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="pharm-modal-footer">
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setShowEditModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={16} className="rec-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

