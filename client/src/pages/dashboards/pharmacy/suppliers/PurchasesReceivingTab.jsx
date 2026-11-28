/**
 * Purchases & Goods Receiving (GRN) Management Tab
 * 
 * Production-ready pharmacy procurement workspace:
 * - Full Purchase Order tracking & fulfillment lifecycle
 * - Dynamic status filtering (Ordered, Pending, Partially Received, Received, Cancelled)
 * - Create Purchase Order with line item auto-calculation & ACTIVE vendor validation
 *   (Strict rule: Creating a PO NEVER modifies inventory stock)
 * - Goods Receiving (GRN) intake modal:
 *   (Strict rule: Only ACCEPTED quantities increase inventory stock; damaged quantities are recorded with reasons)
 * - Over-receiving prevention, batch numbers, manufacturing/expiry dates
 * - Print-ready PO inspection modal & audit trail
 * - PO cancellation with audit reason capture
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ClipboardList,
  Search,
  Plus,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertCircle,
  Truck,
  Package,
  X,
  Printer,
  Ban,
  Clock,
  Layers,
  Info,
} from 'lucide-react';
import { pharmacyService } from '../../../../services/pharmacy.service';

export default function PurchasesReceivingTab({ onNavigateSubTab: _onNavigateSubTab, onNavigateTab: _onNavigateTab }) {
  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateRange, setDateRange] = useState('all');

  // Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedPO, setSelectedPO] = useState(null);

  // Create PO Form State
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [poItems, setPoItems] = useState([
    { medicineId: '', medicineName: '', quantity: 100, unitPrice: 10.0 },
  ]);
  const [discount, setDiscount] = useState('0');
  const [poNotes, setPoNotes] = useState('');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');

  // Receive Goods (GRN) Form State
  const [receiptNoteNumber, setReceiptNoteNumber] = useState('');
  const [receiveDate, setReceiveDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [receiveItems, setReceiveItems] = useState([]);
  const [receiveNotes, setReceiveNotes] = useState('');
  const [receiveSubmitting, setReceiveSubmitting] = useState(false);
  const [receiveError, setReceiveError] = useState('');

  // Cancel PO State
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState('');

  // Fetch all initial data
  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [poRes, supRes, medRes] = await Promise.all([
        pharmacyService.getPurchaseOrders({ status: statusFilter !== 'all' ? statusFilter : undefined }),
        pharmacyService.getSuppliers({ limit: 100 }),
        pharmacyService.getMedicines({ limit: 150 }),
      ]);

      const poData = poRes.data?.data || poRes.data || [];
      const supData = supRes.data?.data || supRes.data || [];
      const medData = medRes.data?.data || medRes.data || [];

      setOrders(Array.isArray(poData) ? poData : []);
      setSuppliers(Array.isArray(supData) ? supData : []);
      setMedicines(Array.isArray(medData) ? medData : []);
    } catch (err) {
      console.error('Failed to load purchases data:', err);
      setError('Unable to load purchase orders and vendor catalog.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Active Suppliers list for creating PO
  const activeSuppliers = useMemo(() => {
    return suppliers.filter((s) => s.status === 'Active');
  }, [suppliers]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((po) => {
      // Search
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchPo = po.poNumber?.toLowerCase().includes(q);
        const matchSup = po.supplierName?.toLowerCase().includes(q);
        const matchNotes = po.notes?.toLowerCase().includes(q);
        const matchItem = po.items?.some((i) => i.medicineName?.toLowerCase().includes(q));
        if (!matchPo && !matchSup && !matchNotes && !matchItem) return false;
      }

      // Status Filter
      if (statusFilter !== 'all' && po.status !== statusFilter) {
        return false;
      }

      // Supplier Filter
      if (supplierFilter !== 'all') {
        const matchesSup = po.supplierId === supplierFilter || po.supplierName === supplierFilter;
        if (!matchesSup) return false;
      }

      // Date Range Filter
      if (dateRange !== 'all') {
        const poDate = new Date(po.orderDate || po.createdAt);
        const now = new Date();
        if (dateRange === 'today') {
          if (poDate.toDateString() !== now.toDateString()) return false;
        } else if (dateRange === 'week') {
          const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
          if (poDate < sevenDaysAgo) return false;
        } else if (dateRange === 'month') {
          const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
          if (poDate < thirtyDaysAgo) return false;
        }
      }

      return true;
    });
  }, [orders, searchTerm, statusFilter, supplierFilter, dateRange]);

  // Aggregate KPI summary
  const kpis = useMemo(() => {
    const totalOrders = orders.length;
    let totalOrderedValue = 0;
    let totalReceivedValue = 0;
    let pendingDeliveryValue = 0;
    let pendingCount = 0;
    let receivedCount = 0;

    orders.forEach((po) => {
      const gTotal = po.grandTotal || 0;
      totalOrderedValue += gTotal;

      if (po.status === 'Received') {
        totalReceivedValue += gTotal;
        receivedCount += 1;
      } else if (po.status === 'Partially Received') {
        const totalQty = po.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 1;
        const recQty = po.items?.reduce((s, i) => s + (i.receivedQuantity || 0), 0) || 0;
        const ratio = recQty / totalQty;
        totalReceivedValue += gTotal * ratio;
        pendingDeliveryValue += gTotal * (1 - ratio);
        pendingCount += 1;
      } else if (po.status === 'Ordered' || po.status === 'Pending') {
        pendingDeliveryValue += gTotal;
        pendingCount += 1;
      }
    });

    return {
      totalOrders,
      totalOrderedValue,
      totalReceivedValue,
      pendingDeliveryValue,
      pendingCount,
      receivedCount,
    };
  }, [orders]);

  // Format currency
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(val || 0);
  };

  // Format date helper
  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  // Status Badge Helper
  const getStatusBadge = (status) => {
    switch (status) {
      case 'Received':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#dcfce7', color: '#15803d' }}>
            <CheckCircle2 size={12} /> Received
          </span>
        );
      case 'Partially Received':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#f3e8ff', color: '#7e22ce' }}>
            <Layers size={12} /> Partial
          </span>
        );
      case 'Ordered':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#e0f2fe', color: '#0369a1' }}>
            <Clock size={12} /> Ordered
          </span>
        );
      case 'Pending':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#fef3c7', color: '#b45309' }}>
            <Clock size={12} /> Pending
          </span>
        );
      case 'Cancelled':
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#fee2e2', color: '#b91c1c' }}>
            <Ban size={12} /> Cancelled
          </span>
        );
      default:
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: '#f1f5f9', color: '#475569' }}>
            {status}
          </span>
        );
    }
  };

  // -------------------------------------------------------------
  // CREATE PURCHASE ORDER HANDLERS
  // -------------------------------------------------------------
  const handleOpenCreateModal = () => {
    if (activeSuppliers.length > 0) {
      setSelectedSupplierId(activeSuppliers[0]._id || activeSuppliers[0].supplierId || '');
    } else {
      setSelectedSupplierId('');
    }

    const defaultMed = medicines[0];
    setPoItems([
      {
        medicineId: defaultMed?._id || '',
        medicineName: defaultMed?.name || '',
        quantity: 100,
        unitPrice: defaultMed?.purchasePrice || defaultMed?.price || 10.0,
      },
    ]);
    setDiscount('0');
    setPoNotes('');
    setCreateError('');
    setShowCreateModal(true);
  };

  const handleAddItemRow = () => {
    const med = medicines[0];
    setPoItems([
      ...poItems,
      {
        medicineId: med?._id || '',
        medicineName: med?.name || '',
        quantity: 50,
        unitPrice: med?.purchasePrice || med?.price || 15.0,
      },
    ]);
  };

  const handleRemoveItemRow = (index) => {
    if (poItems.length > 1) {
      setPoItems(poItems.filter((_, i) => i !== index));
    }
  };

  const handleItemChange = (index, field, value) => {
    const updated = [...poItems];
    if (field === 'medicineId') {
      const selected = medicines.find((m) => (m._id || m.id) === value);
      updated[index].medicineId = value;
      if (selected) {
        updated[index].medicineName = selected.name;
        if (selected.purchasePrice) updated[index].unitPrice = selected.purchasePrice;
      }
    } else if (field === 'quantity') {
      updated[index].quantity = Math.max(1, parseInt(value, 10) || 0);
    } else if (field === 'unitPrice') {
      updated[index].unitPrice = Math.max(0, parseFloat(value) || 0);
    } else {
      updated[index][field] = value;
    }
    setPoItems(updated);
  };

  // Calculations for Create PO
  const poSubtotal = poItems.reduce((acc, it) => acc + (it.quantity || 0) * (it.unitPrice || 0), 0);
  const poTax = poSubtotal * 0.05; // 5% GST standard
  const poDiscountVal = Math.min(poSubtotal, Math.max(0, parseFloat(discount) || 0));
  const poGrandTotal = Math.max(0, poSubtotal + poTax - poDiscountVal);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');

    if (!selectedSupplierId) {
      setCreateError('Please select an active supplier.');
      return;
    }

    const supplierObj = suppliers.find(
      (s) => s._id === selectedSupplierId || s.supplierId === selectedSupplierId
    );
    if (!supplierObj) {
      setCreateError('Invalid supplier selected.');
      return;
    }
    if (supplierObj.status !== 'Active') {
      setCreateError('Cannot create purchase order for an Inactive supplier.');
      return;
    }

    if (poItems.length === 0) {
      setCreateError('Please add at least one medicine item.');
      return;
    }

    for (let i = 0; i < poItems.length; i++) {
      const it = poItems[i];
      if (!it.medicineName) {
        setCreateError(`Item #${i + 1} is missing a medicine selection.`);
        return;
      }
      if (!it.quantity || it.quantity <= 0) {
        setCreateError(`Item #${i + 1} (${it.medicineName}) has invalid quantity.`);
        return;
      }
      if (it.unitPrice === undefined || it.unitPrice < 0) {
        setCreateError(`Item #${i + 1} (${it.medicineName}) has invalid unit price.`);
        return;
      }
    }

    setCreateSubmitting(true);
    try {
      const payload = {
        supplierId: supplierObj._id || supplierObj.supplierId,
        supplierName: supplierObj.companyName,
        expectedDate,
        items: poItems.map((it) => ({
          medicineId: it.medicineId,
          medicineName: it.medicineName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
        discount: poDiscountVal,
        notes: poNotes,
      };

      await pharmacyService.createPurchaseOrder(payload);
      setSuccessMsg('Purchase order created successfully! Stock remains unchanged until goods are received.');
      setShowCreateModal(false);
      await loadData();
    } catch (err) {
      console.error('Failed to create purchase order:', err);
      setCreateError(err.response?.data?.message || err.message || 'Failed to create purchase order.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // GOODS RECEIVING (GRN) HANDLERS
  // -------------------------------------------------------------
  const handleOpenReceiveModal = (po) => {
    setSelectedPO(po);
    setReceiptNoteNumber(`DN-${Math.floor(100000 + Math.random() * 900000)}`);
    setReceiveDate(new Date().toISOString().split('T')[0]);
    setReceiveNotes('');
    setReceiveError('');

    // Pre-populate receiving items with default batch and pending qty
    const nextBatchNum = `BCH-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const futureExpiry = new Date();
    futureExpiry.setFullYear(futureExpiry.getFullYear() + 2);

    const initialRecItems = (po.items || []).map((it) => {
      const ordered = it.quantity || 0;
      const rec = it.receivedQuantity || 0;
      const pending = Math.max(0, ordered - rec);

      return {
        medicineId: it.medicineId,
        medicineName: it.medicineName,
        orderedQuantity: ordered,
        previouslyReceived: rec,
        pendingQuantity: pending,
        acceptedQuantity: pending, // default fill pending
        damagedQuantity: 0,
        damageReason: '',
        batchNumber: nextBatchNum,
        manufacturingDate: new Date().toISOString().split('T')[0],
        expiryDate: futureExpiry.toISOString().split('T')[0],
      };
    });

    setReceiveItems(initialRecItems);
    setShowReceiveModal(true);
  };

  const handleReceiveItemChange = (index, field, val) => {
    const updated = [...receiveItems];
    if (field === 'acceptedQuantity' || field === 'damagedQuantity') {
      updated[index][field] = Math.max(0, parseInt(val, 10) || 0);
    } else {
      updated[index][field] = val;
    }
    setReceiveItems(updated);
  };

  const handleReceiveSubmit = async (e) => {
    e.preventDefault();
    setReceiveError('');

    if (!selectedPO) return;

    let hasAnyIntake = false;
    for (let i = 0; i < receiveItems.length; i++) {
      const item = receiveItems[i];
      const acc = item.acceptedQuantity || 0;
      const dam = item.damagedQuantity || 0;
      const pending = item.pendingQuantity || 0;

      if (acc + dam > pending) {
        setReceiveError(
          `Over-receiving error on "${item.medicineName}": Accepted (${acc}) + Damaged (${dam}) exceeds Pending quantity (${pending}).`
        );
        return;
      }

      if (acc > 0 || dam > 0) {
        hasAnyIntake = true;
      }

      if (dam > 0 && !item.damageReason?.trim()) {
        setReceiveError(`Please specify a damage reason for "${item.medicineName}".`);
        return;
      }

      if (acc > 0) {
        if (!item.batchNumber?.trim()) {
          setReceiveError(`Batch number is required for accepted units of "${item.medicineName}".`);
          return;
        }
        if (!item.expiryDate) {
          setReceiveError(`Expiry date is required for "${item.medicineName}".`);
          return;
        }
        const exp = new Date(item.expiryDate);
        if (exp <= new Date()) {
          setReceiveError(`Expiry date for "${item.medicineName}" must be in the future.`);
          return;
        }
      }
    }

    if (!hasAnyIntake) {
      setReceiveError('Please enter at least one accepted or damaged quantity to record receiving.');
      return;
    }

    setReceiveSubmitting(true);
    try {
      const payload = {
        receiptNoteNumber,
        receivedDate: receiveDate,
        notes: receiveNotes,
        items: receiveItems
          .filter((it) => (it.acceptedQuantity || 0) > 0 || (it.damagedQuantity || 0) > 0)
          .map((it) => ({
            medicineId: it.medicineId,
            medicineName: it.medicineName,
            acceptedQuantity: it.acceptedQuantity || 0,
            damagedQuantity: it.damagedQuantity || 0,
            damageReason: it.damageReason || '',
            batchNumber: it.batchNumber,
            manufacturingDate: it.manufacturingDate,
            expiryDate: it.expiryDate,
          })),
      };

      await pharmacyService.receiveGoods(selectedPO._id, payload);
      const stockAddedCount = payload.items.reduce((s, it) => s + it.acceptedQuantity, 0);
      setSuccessMsg(
        `Goods received successfully! ${stockAddedCount} accepted units credited to inventory stock.`
      );
      setShowReceiveModal(false);
      await loadData();
    } catch (err) {
      console.error('Failed to record goods receiving:', err);
      setReceiveError(err.response?.data?.message || err.message || 'Failed to record goods receipt.');
    } finally {
      setReceiveSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // CANCEL PURCHASE ORDER HANDLERS
  // -------------------------------------------------------------
  const handleOpenCancelModal = (po) => {
    setSelectedPO(po);
    setCancelReason('');
    setCancelError('');
    setShowCancelModal(true);
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancelReason.trim()) {
      setCancelError('Please provide a mandatory cancellation reason.');
      return;
    }

    setCancelSubmitting(true);
    try {
      await pharmacyService.cancelPurchaseOrder(selectedPO._id, { reason: cancelReason });
      setSuccessMsg(`Purchase order ${selectedPO.poNumber} cancelled successfully.`);
      setShowCancelModal(false);
      await loadData();
    } catch (err) {
      console.error('Failed to cancel purchase order:', err);
      setCancelError(err.response?.data?.message || err.message || 'Failed to cancel purchase order.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // VIEW DETAILS MODAL
  // -------------------------------------------------------------
  const handleOpenDetails = async (po) => {
    try {
      const res = await pharmacyService.getPurchaseOrderById(po._id);
      setSelectedPO(res.data?.data || res.data || po);
    } catch {
      setSelectedPO(po);
    }
    setShowDetailsModal(true);
  };

  // Auto-clear success message after 5 seconds
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── Top Feedback Banners ── */}
      {successMsg && (
        <div style={{ padding: '0.85rem 1.25rem', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', color: '#065f46', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <CheckCircle2 size={18} color="#059669" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div style={{ padding: '0.85rem 1.25rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#991b1b', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <AlertCircle size={18} color="#dc2626" />
          <span>{error}</span>
        </div>
      )}

      {/* ── Procurement KPI Cards ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)', textTransform: 'uppercase' }}>Total Purchase Orders</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
              <ClipboardList size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)' }}>{kpis.totalOrders}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
            {kpis.receivedCount} completed · {kpis.pendingCount} open
          </div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)', textTransform: 'uppercase' }}>Total Ordered Spend</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#e0e7ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
              <Package size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#4338ca' }}>{formatCurrency(kpis.totalOrderedValue)}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Committed procurement budget</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)', textTransform: 'uppercase' }}>Goods Received Value</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
              <Truck size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#15803d' }}>{formatCurrency(kpis.totalReceivedValue)}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Credited to active inventory</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1.1rem', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)', textTransform: 'uppercase' }}>Pending Deliveries Value</span>
            <div style={{ width: 32, height: 32, borderRadius: '8px', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#b45309' }}>{formatCurrency(kpis.pendingDeliveryValue)}</div>
          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>Outstanding vendor fulfillment</div>
        </div>
      </div>

      {/* ── Filter Bar & Actions ── */}
      <div style={{ background: '#ffffff', borderRadius: '10px', padding: '1rem', border: '1px solid var(--border-color, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', flex: '1', minWidth: '240px', maxWidth: '420px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search PO number, supplier, or items..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem 0.55rem 2.2rem',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '0.85rem',
                outline: 'none',
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button
              type="button"
              className="pharm-btn pharm-btn--primary"
              onClick={handleOpenCreateModal}
            >
              <Plus size={16} />
              <span>Create Purchase Order</span>
            </button>
          </div>
        </div>

        {/* Secondary Filter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9' }}>
          {/* Status Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Status:</span>
            {['all', 'Ordered', 'Pending', 'Partially Received', 'Received', 'Cancelled'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '16px',
                  border: statusFilter === st ? '1px solid #0891b2' : '1px solid #e2e8f0',
                  background: statusFilter === st ? '#e0f2fe' : '#ffffff',
                  color: statusFilter === st ? '#0369a1' : '#475569',
                  fontSize: '0.78rem',
                  fontWeight: statusFilter === st ? 600 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {st === 'all' ? 'All Statuses' : st}
              </button>
            ))}
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {/* Supplier Dropdown */}
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.8rem',
                color: '#334155',
                background: '#ffffff',
                outline: 'none',
              }}
            >
              <option value="all">All Suppliers</option>
              {suppliers.map((sup) => (
                <option key={sup._id || sup.supplierId} value={sup._id || sup.supplierId}>
                  {sup.companyName}
                </option>
              ))}
            </select>

            {/* Date Range Dropdown */}
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.8rem',
                color: '#334155',
                background: '#ffffff',
                outline: 'none',
              }}
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="week">Past 7 Days</option>
              <option value="month">Past 30 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Purchase Orders Table ── */}
      <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 600 }}>
                <th style={{ padding: '0.75rem 1rem' }}>PO Number</th>
                <th style={{ padding: '0.75rem 1rem' }}>Supplier Name</th>
                <th style={{ padding: '0.75rem 1rem' }}>Order Date</th>
                <th style={{ padding: '0.75rem 1rem' }}>Expected Date</th>
                <th style={{ padding: '0.75rem 1rem' }}>Line Items</th>
                <th style={{ padding: '0.75rem 1rem' }}>Fulfillment Progress</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Grand Total</th>
                <th style={{ padding: '0.75rem 1rem' }}>Status</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && orders.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                    <RefreshCw size={24} className="rec-spin" style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                    Loading purchase orders and procurement data...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
                    <ClipboardList size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#94a3b8' }} />
                    No purchase orders found matching your search and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((po) => {
                  const totalItemsQty = po.items?.reduce((s, it) => s + (it.quantity || 0), 0) || 0;
                  const receivedItemsQty = po.items?.reduce((s, it) => s + (it.receivedQuantity || 0), 0) || 0;
                  const progressPct = totalItemsQty > 0 ? Math.min(100, Math.round((receivedItemsQty / totalItemsQty) * 100)) : 0;
                  const canReceive = po.status !== 'Received' && po.status !== 'Cancelled';
                  const canCancel = po.status !== 'Received' && po.status !== 'Partially Received' && po.status !== 'Cancelled';

                  return (
                    <tr
                      key={po._id || po.poNumber}
                      style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s ease' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {po.poNumber}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#334155', fontWeight: 500 }}>
                        {po.supplierName}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {formatDate(po.orderDate || po.createdAt)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {formatDate(po.expectedDate)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#334155' }}>
                        {po.items?.length || 0} items ({totalItemsQty} units)
                      </td>
                      <td style={{ padding: '0.75rem 1rem', minWidth: '150px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '3px' }}>
                          <span style={{ color: '#64748b' }}>{receivedItemsQty} / {totalItemsQty} units</span>
                          <span style={{ fontWeight: 600, color: progressPct === 100 ? '#16a34a' : '#0284c7' }}>{progressPct}%</span>
                        </div>
                        <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${progressPct}%`,
                              height: '100%',
                              background: progressPct === 100 ? '#22c55e' : progressPct > 0 ? '#0284c7' : '#cbd5e1',
                              transition: 'width 0.3s ease',
                            }}
                          />
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        {formatCurrency(po.grandTotal)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        {getStatusBadge(po.status)}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                            onClick={() => handleOpenDetails(po)}
                            title="View PO Details & Receipts"
                          >
                            <Eye size={13} />
                            <span>View</span>
                          </button>

                          {canReceive && (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--primary pharm-btn--sm"
                              onClick={() => handleOpenReceiveModal(po)}
                              title="Goods Receiving (GRN Intake)"
                              style={{ background: '#0891b2', borderColor: '#0891b2' }}
                            >
                              <Truck size={13} />
                              <span>Receive</span>
                            </button>
                          )}

                          {canCancel && (
                            <button
                              type="button"
                              className="pharm-btn pharm-btn--sm"
                              onClick={() => handleOpenCancelModal(po)}
                              title="Cancel Purchase Order"
                              style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca' }}
                            >
                              <Ban size={13} />
                            </button>
                          )}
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

      {/* ────────────────────────────────────────────────────────── */}
      {/* MODAL 1: CREATE PURCHASE ORDER                              */}
      {/* ────────────────────────────────────────────────────────── */}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(15, 23, 42, 0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '820px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', overflow: 'hidden' }}>
            {/* Modal Header */}
            <div style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>Create Purchase Order</h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>Generate a formal procurement requisition for pharmaceutical distributors</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto' }}>
              <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                {createError && (
                  <div style={{ padding: '0.75rem 1rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={16} color="#dc2626" />
                    <span>{createError}</span>
                  </div>
                )}

                {/* Important Inventory Rule Notice */}
                <div style={{ padding: '0.75rem 1rem', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '6px', color: '#0369a1', fontSize: '0.82rem', display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <Info size={16} color="#0284c7" style={{ marginTop: '2px', flexShrink: 0 }} />
                  <div>
                    <strong>Inventory Safety Policy:</strong> Creating this Purchase Order will <em>not</em> increase warehouse stock. Stock is only incremented when goods are physically received and accepted via the Goods Receiving (GRN) workflow.
                  </div>
                </div>

                {/* Top Row: Supplier & Delivery Date */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Pharmaceutical Supplier <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    {activeSuppliers.length === 0 ? (
                      <div style={{ padding: '8px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '0.8rem' }}>
                        No active suppliers found. Please activate or add a vendor in Supplier Management.
                      </div>
                    ) : (
                      <select
                        value={selectedSupplierId}
                        onChange={(e) => setSelectedSupplierId(e.target.value)}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                        required
                      >
                        {activeSuppliers.map((sup) => (
                          <option key={sup._id || sup.supplierId} value={sup._id || sup.supplierId}>
                            {sup.companyName} ({sup.city ? `${sup.city}, ` : ''}{sup.paymentTerms || 'Net 30'})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Expected Delivery Date <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={expectedDate}
                      onChange={(e) => setExpectedDate(e.target.value)}
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                      required
                    />
                  </div>
                </div>

                {/* Line Items Table */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                      Order Line Items <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAddItemRow}
                      style={{ border: 'none', background: 'transparent', color: '#0891b2', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                    >
                      <Plus size={14} /> Add Medicine Line
                    </button>
                  </div>

                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                          <th style={{ padding: '8px 12px' }}>Medicine Name</th>
                          <th style={{ padding: '8px 12px', width: '110px' }}>Quantity</th>
                          <th style={{ padding: '8px 12px', width: '130px' }}>Unit Price (₹)</th>
                          <th style={{ padding: '8px 12px', width: '120px', textAlign: 'right' }}>Total (₹)</th>
                          <th style={{ padding: '8px 8px', width: '40px' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {poItems.map((item, index) => {
                          const lineTotal = (item.quantity || 0) * (item.unitPrice || 0);
                          return (
                            <tr key={index} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '6px 12px' }}>
                                <select
                                  value={item.medicineId}
                                  onChange={(e) => handleItemChange(index, 'medicineId', e.target.value)}
                                  style={{ width: '100%', padding: '5px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.82rem', outline: 'none' }}
                                >
                                  {medicines.map((m) => (
                                    <option key={m._id || m.id} value={m._id || m.id}>
                                      {m.name} ({m.category || 'General'})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td style={{ padding: '6px 12px' }}>
                                <input
                                  type="number"
                                  min="1"
                                  value={item.quantity}
                                  onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                                  style={{ width: '100%', padding: '5px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.82rem', outline: 'none' }}
                                  required
                                />
                              </td>
                              <td style={{ padding: '6px 12px' }}>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={item.unitPrice}
                                  onChange={(e) => handleItemChange(index, 'unitPrice', e.target.value)}
                                  style={{ width: '100%', padding: '5px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.82rem', outline: 'none' }}
                                  required
                                />
                              </td>
                              <td style={{ padding: '6px 12px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                                {formatCurrency(lineTotal)}
                              </td>
                              <td style={{ padding: '6px 4px', textAlign: 'center' }}>
                                {poItems.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItemRow(index)}
                                    style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Bottom Row: Notes & Financial Calculation Summary */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', alignItems: 'flex-start' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Requisition / Delivery Notes
                    </label>
                    <textarea
                      rows="3"
                      placeholder="e.g. Please deliver between 9 AM - 2 PM with temperature-controlled cold chain for insulin."
                      value={poNotes}
                      onChange={(e) => setPoNotes(e.target.value)}
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', outline: 'none', resize: 'vertical' }}
                    />
                  </div>

                  <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '0.85rem 1rem', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                      <span>Subtotal:</span>
                      <span style={{ fontWeight: 600, color: '#0f172a' }}>{formatCurrency(poSubtotal)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                      <span>GST (5%):</span>
                      <span style={{ fontWeight: 600, color: '#0f172a' }}>{formatCurrency(poTax)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b' }}>
                      <span>Discount (₹):</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={discount}
                        onChange={(e) => setDiscount(e.target.value)}
                        style={{ width: '80px', padding: '2px 6px', borderRadius: '4px', border: '1px solid #cbd5e1', textAlign: 'right', fontSize: '0.8rem' }}
                      />
                    </div>
                    <div style={{ height: '1px', background: '#cbd5e1', margin: '4px 0' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', fontWeight: 700, color: '#0891b2' }}>
                      <span>Grand Total:</span>
                      <span>{formatCurrency(poGrandTotal)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', background: '#f8fafc' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setShowCreateModal(false)}
                  disabled={createSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={createSubmitting || activeSuppliers.length === 0}
                >
                  {createSubmitting ? 'Creating PO...' : 'Confirm & Create PO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* MODAL 2: GOODS RECEIVING (GRN) / INTAKE                     */}
      {/* ────────────────────────────────────────────────────────── */}
      {showReceiveModal && selectedPO && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(15, 23, 42, 0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '960px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', overflow: 'hidden' }}>
            {/* Modal Header */}
            <div style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                  Goods Receiving (GRN Intake) — {selectedPO.poNumber}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Supplier: <strong>{selectedPO.supplierName}</strong> · Order Date: {formatDate(selectedPO.orderDate || selectedPO.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiveModal(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleReceiveSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto' }}>
              <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                {receiveError && (
                  <div style={{ padding: '0.75rem 1rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={16} color="#dc2626" />
                    <span>{receiveError}</span>
                  </div>
                )}

                {/* Important Inventory Rule Notice */}
                <div style={{ padding: '0.75rem 1rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', color: '#166534', fontSize: '0.82rem', display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                  <CheckCircle2 size={16} color="#16a34a" style={{ marginTop: '2px', flexShrink: 0 }} />
                  <div>
                    <strong>Inventory Stock Update Notice:</strong> Only <strong>ACCEPTED</strong> quantities will be added to active inventory stock and batch records. Damaged/rejected quantities are recorded in the rejections audit log but will <em>NOT</em> increase usable stock.
                  </div>
                </div>

                {/* Intake Reference Row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Delivery / Invoice Note Ref # <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      value={receiptNoteNumber}
                      onChange={(e) => setReceiptNoteNumber(e.target.value)}
                      placeholder="e.g. DN-829104"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                      Receiving Date <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="date"
                      value={receiveDate}
                      onChange={(e) => setReceiveDate(e.target.value)}
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                      required
                    />
                  </div>
                </div>

                {/* Receiving Items Table */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px', minWidth: '150px' }}>Medicine</th>
                          <th style={{ padding: '8px 8px', width: '70px', textAlign: 'center' }}>Ord</th>
                          <th style={{ padding: '8px 8px', width: '70px', textAlign: 'center' }}>Pend</th>
                          <th style={{ padding: '8px 8px', width: '85px', textAlign: 'center', background: '#f0fdf4', color: '#166534' }}>Accept (Qty)</th>
                          <th style={{ padding: '8px 8px', width: '85px', textAlign: 'center', background: '#fef2f2', color: '#991b1b' }}>Damaged</th>
                          <th style={{ padding: '8px 8px', minWidth: '130px' }}>Damage Reason</th>
                          <th style={{ padding: '8px 8px', width: '110px' }}>Batch #</th>
                          <th style={{ padding: '8px 8px', width: '120px' }}>Expiry Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {receiveItems.map((item, index) => (
                          <tr key={index} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 10px', fontWeight: 600, color: '#0f172a' }}>
                              {item.medicineName}
                            </td>
                            <td style={{ padding: '8px 8px', textAlign: 'center', color: '#64748b' }}>
                              {item.orderedQuantity}
                            </td>
                            <td style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 600, color: item.pendingQuantity > 0 ? '#b45309' : '#16a34a' }}>
                              {item.pendingQuantity}
                            </td>
                            <td style={{ padding: '6px 8px', background: '#f0fdf4' }}>
                              <input
                                type="number"
                                min="0"
                                max={item.pendingQuantity}
                                value={item.acceptedQuantity}
                                onChange={(e) => handleReceiveItemChange(index, 'acceptedQuantity', e.target.value)}
                                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #86efac', textAlign: 'center', fontWeight: 600, fontSize: '0.82rem', outline: 'none' }}
                              />
                            </td>
                            <td style={{ padding: '6px 8px', background: '#fef2f2' }}>
                              <input
                                type="number"
                                min="0"
                                max={item.pendingQuantity}
                                value={item.damagedQuantity}
                                onChange={(e) => handleReceiveItemChange(index, 'damagedQuantity', e.target.value)}
                                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #fca5a5', textAlign: 'center', fontWeight: 600, fontSize: '0.82rem', outline: 'none', color: '#b91c1c' }}
                              />
                            </td>
                            <td style={{ padding: '6px 8px' }}>
                              <input
                                type="text"
                                placeholder={item.damagedQuantity > 0 ? 'Reason required...' : 'Optional...'}
                                value={item.damageReason}
                                onChange={(e) => handleReceiveItemChange(index, 'damageReason', e.target.value)}
                                disabled={item.damagedQuantity === 0}
                                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem', outline: 'none' }}
                              />
                            </td>
                            <td style={{ padding: '6px 8px' }}>
                              <input
                                type="text"
                                placeholder="Batch #"
                                value={item.batchNumber}
                                onChange={(e) => handleReceiveItemChange(index, 'batchNumber', e.target.value)}
                                disabled={item.acceptedQuantity === 0}
                                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem', outline: 'none' }}
                              />
                            </td>
                            <td style={{ padding: '6px 8px' }}>
                              <input
                                type="date"
                                value={item.expiryDate}
                                onChange={(e) => handleReceiveItemChange(index, 'expiryDate', e.target.value)}
                                disabled={item.acceptedQuantity === 0}
                                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem', outline: 'none' }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Receiving Notes */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    Receiving Inspection Remarks / Seal Status
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Tamper-evident seals intact, Cold chain temperature verified at 4°C upon arrival."
                    value={receiveNotes}
                    onChange={(e) => setReceiveNotes(e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', outline: 'none' }}
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', background: '#f8fafc' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setShowReceiveModal(false)}
                  disabled={receiveSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--primary"
                  disabled={receiveSubmitting}
                  style={{ background: '#0891b2', borderColor: '#0891b2' }}
                >
                  {receiveSubmitting ? 'Processing GRN...' : 'Confirm Goods Intake'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* MODAL 3: VIEW PO DETAILS & AUDIT TRAIL                      */}
      {/* ────────────────────────────────────────────────────────── */}
      {showDetailsModal && selectedPO && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(15, 23, 42, 0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '850px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', overflow: 'hidden' }}>
            {/* Modal Header */}
            <div style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                    Purchase Order #{selectedPO.poNumber}
                  </h3>
                  {getStatusBadge(selectedPO.status)}
                </div>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Supplier: <strong>{selectedPO.supplierName}</strong> · Ordered on {formatDate(selectedPO.orderDate || selectedPO.createdAt)}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary pharm-btn--sm"
                  onClick={() => window.print()}
                  title="Print Purchase Order"
                >
                  <Printer size={14} />
                  <span>Print PO</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetailsModal(false)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', overflowY: 'auto' }}>
              {/* Order Metadata Info Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', fontSize: '0.82rem' }}>
                <div style={{ padding: '0.65rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Expected Delivery</span>
                  <strong style={{ color: '#0f172a' }}>{formatDate(selectedPO.expectedDate)}</strong>
                </div>
                <div style={{ padding: '0.65rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Subtotal</span>
                  <strong style={{ color: '#0f172a' }}>{formatCurrency(selectedPO.subtotal)}</strong>
                </div>
                <div style={{ padding: '0.65rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Tax / GST (5%)</span>
                  <strong style={{ color: '#0f172a' }}>{formatCurrency(selectedPO.tax)}</strong>
                </div>
                <div style={{ padding: '0.65rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Grand Total</span>
                  <strong style={{ color: '#0891b2' }}>{formatCurrency(selectedPO.grandTotal)}</strong>
                </div>
              </div>

              {selectedPO.notes && (
                <div style={{ padding: '0.65rem 0.85rem', background: '#f1f5f9', borderRadius: '6px', fontSize: '0.82rem', color: '#334155' }}>
                  <strong>Notes:</strong> {selectedPO.notes}
                </div>
              )}

              {/* Items Line Breakdown */}
              <div>
                <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                  Ordered Line Items & Fulfillment
                </h4>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                        <th style={{ padding: '8px 12px' }}>Medicine Name</th>
                        <th style={{ padding: '8px 12px', textAlign: 'center' }}>Ordered</th>
                        <th style={{ padding: '8px 12px', textAlign: 'center' }}>Received</th>
                        <th style={{ padding: '8px 12px', textAlign: 'center' }}>Pending</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Unit Price</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedPO.items?.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px 12px', fontWeight: 600, color: '#0f172a' }}>{it.medicineName}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'center', color: '#64748b' }}>{it.quantity}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'center', color: '#16a34a', fontWeight: 600 }}>{it.receivedQuantity || 0}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'center', color: (it.quantity - (it.receivedQuantity || 0)) > 0 ? '#b45309' : '#64748b', fontWeight: 600 }}>
                            {Math.max(0, it.quantity - (it.receivedQuantity || 0))}
                          </td>
                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>{formatCurrency(it.unitPrice)}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                            {formatCurrency((it.quantity || 0) * (it.unitPrice || 0))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Goods Receiving Audit Trail */}
              {selectedPO.receivedHistory && selectedPO.receivedHistory.length > 0 && (
                <div>
                  <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                    Goods Receiving Intake History (GRN Log)
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {selectedPO.receivedHistory.map((rec, rIdx) => (
                      <div key={rIdx} style={{ padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: '0.8rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontWeight: 600, color: '#0f172a' }}>
                          <span>GRN Ref: {rec.receiptNoteNumber || 'N/A'}</span>
                          <span style={{ color: '#64748b' }}>{formatDate(rec.receivedDate)}</span>
                        </div>
                        <div style={{ color: '#475569', marginBottom: '4px' }}>
                          Logged by: {rec.receivedBy?.name || rec.receivedBy || 'Pharmacist'}
                        </div>
                        {rec.items && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '4px' }}>
                            {rec.items.map((rit, itemIdx) => (
                              <span key={itemIdx} style={{ padding: '2px 6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.75rem' }}>
                                <strong>{rit.medicineName}</strong>: {rit.acceptedQuantity} accepted
                                {rit.damagedQuantity > 0 && (
                                  <span style={{ color: '#ef4444' }}> ({rit.damagedQuantity} damaged: {rit.damageReason})</span>
                                )}
                                {rit.batchNumber && ` [Batch: ${rit.batchNumber}]`}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '0.9rem 1.4rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', background: '#f8fafc' }}>
              <button
                type="button"
                className="pharm-btn pharm-btn--secondary"
                onClick={() => setShowDetailsModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* MODAL 4: CANCEL PURCHASE ORDER                              */}
      {/* ────────────────────────────────────────────────────────── */}
      {showCancelModal && selectedPO && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(15, 23, 42, 0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: '#ffffff', borderRadius: '12px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', overflow: 'hidden' }}>
            <div style={{ padding: '1.1rem 1.4rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fef2f2' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Ban size={18} color="#dc2626" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#991b1b' }}>Cancel Purchase Order</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCancelSubmit} style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {cancelError && (
                <div style={{ padding: '0.65rem 0.85rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '0.82rem' }}>
                  {cancelError}
                </div>
              )}

              <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155' }}>
                Are you sure you want to cancel purchase order <strong>{selectedPO.poNumber}</strong> with <strong>{selectedPO.supplierName}</strong>?
              </p>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  Mandatory Cancellation Reason <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <textarea
                  rows="3"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Duplicate order placed by department, vendor unable to supply agreed formulations..."
                  style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', outline: 'none' }}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="pharm-btn pharm-btn--secondary"
                  onClick={() => setShowCancelModal(false)}
                  disabled={cancelSubmitting}
                >
                  Go Back
                </button>
                <button
                  type="submit"
                  className="pharm-btn pharm-btn--danger"
                  disabled={cancelSubmitting}
                  style={{ background: '#dc2626', color: '#ffffff', border: 'none' }}
                >
                  {cancelSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

