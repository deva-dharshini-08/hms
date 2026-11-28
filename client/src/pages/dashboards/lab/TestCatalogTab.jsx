/**
 * Laboratory Diagnostics — Diagnostic Test Catalog Tab
 * 
 * Production-quality master test catalog manager:
 * - 7 live database KPI summary cards with click-to-filter
 * - Worklist table with multi-criteria search, categories, departments, price range, and sorting
 * - Full Add / Edit Test & Panel form with multi-tab layout (Basic Info, Specimen Logistics, Pricing & TAT, Panel Bundling, Clinical Parameter Builder)
 * - Interactive slide-over Test Dossier Drawer
 * - Safe test deactivation with order impact warning
 * - Full pricing audit trail history
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Layers,
  Search,
  Plus,
  Edit2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Trash2,
  Eye,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  History,
  Clock,
  DollarSign,
  Package,
  Activity,
  FileText,
  AlertCircle,
  Copy,
  ExternalLink,
  ShieldCheck,
  Power,
  ChevronDown,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import './TestCatalogTab.css';

export default function TestCatalogTab({ user = null, _onNavigateTab = null }) {
  // ── Worklist & Data State ──
  const [tests, setTests] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    categories: 0,
    categoriesList: [],
    panels: 0,
    specialHandling: 0,
    recentlyAdded: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // ── Filter & Search State ──
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [testTypeFilter, setTestTypeFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('all');
  const [specialHandlingFilter, setSpecialHandlingFilter] = useState('all');
  const [priceRangeFilter, setPriceRangeFilter] = useState('all');
  const [activeKpiFilter, setActiveKpiFilter] = useState('all');

  // ── Sorting & Pagination State ──
  const [sortBy, setSortBy] = useState('code');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // ── Catalog Metadata (Categories, Departments, Containers) ──
  const [metadata, setMetadata] = useState({
    categories: [
      'Hematology',
      'Biochemistry',
      'Microbiology',
      'Immunology',
      'Pathology',
      'Urinalysis',
      'Molecular Diagnostics',
      'Cytology',
      'General',
    ],
    sampleTypes: [
      'Whole Blood',
      'Serum',
      'Plasma',
      'Urine (Clean-Catch Midstream)',
      '24-Hour Urine',
      'Stool',
      'Cerebrospinal Fluid (CSF)',
      'Sputum',
      'Swab',
      'Biopsy Tissue',
    ],
    containers: [
      'EDTA Vacutainer (Lavender top)',
      'SST Gel Separator (Yellow top)',
      'Sodium Heparin (Green top)',
      'Sodium Citrate 3.2% (Light Blue top)',
      'Sodium Fluoride (Grey top)',
      'Plain Red Tube (No additive)',
      'Sterile Universal Screw-Cap Container',
    ],
    departments: [
      'Central Diagnostic Laboratory',
      'Central Hematology Lab',
      'Clinical Biochemistry Lab',
      'Microbiology & Serology Lab',
      'Histopathology & Cytology Lab',
    ],
    specialHandlingOptions: [
      'None',
      'Keep on wet ice (0-4°C)',
      'Protect from light (Amber wrap)',
      'Centrifuge & separate within 30 min',
      'Centrifuge & freeze immediately (-20°C)',
      'Maintain body temperature (37°C)',
      'Prompt delivery (< 1 hr to lab)',
    ],
    storageOptions: [
      'Room Temperature (15-25°C)',
      'Refrigerate (2-8°C)',
      'Freeze (-20°C)',
      'Deep Freeze (-80°C)',
    ],
  });

  // ── Selected / Modal States ──
  const [selectedTest, setSelectedTest] = useState(null); // Drawer view
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview' | 'specimen' | 'parameters' | 'panel' | 'pricing'

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [modalTab, setModalTab] = useState('basic'); // 'basic' | 'specimen' | 'pricing' | 'panel' | 'parameters'

  // Status Confirmation Modal State
  const [statusConfirmTest, setStatusConfirmTest] = useState(null);
  const [statusActionLoading, setStatusActionLoading] = useState(false);

  // Form Field State
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formCategory, setFormCategory] = useState('Biochemistry');
  const [formTestType, setFormTestType] = useState('Individual');
  const [formPanelTests, setFormPanelTests] = useState([]);
  const [formDepartment, setFormDepartment] = useState('Central Diagnostic Laboratory');
  const [formDescription, setFormDescription] = useState('');
  const [formSampleType, setFormSampleType] = useState('Serum');
  const [formSampleContainer, setFormSampleContainer] = useState('SST Gel Separator (Yellow top)');
  const [formRequiredQuantity, setFormRequiredQuantity] = useState('3 mL');
  const [formFastingRequired, setFormFastingRequired] = useState(false);
  const [formCollectionRequirements, setFormCollectionRequirements] = useState('');
  const [formSpecialHandling, setFormSpecialHandling] = useState('None');
  const [formStorageRequirements, setFormStorageRequirements] = useState('Refrigerate (2-8°C)');
  const [formTurnaroundTimeHours, setFormTurnaroundTimeHours] = useState(4);
  const [formPrice, setFormPrice] = useState(500);
  const [formPriceChangeReason, setFormPriceChangeReason] = useState('');
  const [formVerificationRequired, setFormVerificationRequired] = useState(true);
  const [formIsActive, setFormIsActive] = useState(true);
  const [formParameters, setFormParameters] = useState([
    {
      name: '',
      unit: '',
      dataType: 'Numeric',
      referenceRange: '',
      criticalLow: '',
      criticalHigh: '',
      gender: 'Both',
      ageGroup: 'All Ages',
    },
  ]);

  // Load Metadata once
  useEffect(() => {
    labService.getCatalogCategories?.()
      .then((res) => {
        if (res?.data) {
          setMetadata((prev) => ({
            ...prev,
            ...res.data,
          }));
        }
      })
      .catch((err) => {
        console.warn('Could not load catalog metadata:', err?.message);
      });
  }, []);

  // Fetch Catalog Tests
  const fetchTests = useCallback(() => {
    setLoading(true);
    const params = {
      search: search.trim() || undefined,
      category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
      testType: testTypeFilter !== 'ALL' ? testTypeFilter : undefined,
      department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      specialHandling: specialHandlingFilter !== 'all' ? specialHandlingFilter : undefined,
      priceRange: priceRangeFilter !== 'all' ? priceRangeFilter : undefined,
      sortBy,
      sortOrder,
      page,
      limit: pageSize,
    };

    labService.getTests(params)
      .then((res) => {
        setTests(res.data || []);
        if (res.summary) setSummary(res.summary);
        if (res.total != null) setTotalCount(res.total);
        if (res.totalPages != null) setTotalPages(res.totalPages);
      })
      .catch((err) => {
        console.error('Failed to load test catalog:', err);
        setFeedback({
          type: 'error',
          message: err?.response?.data?.message || 'Unable to load test catalog records.',
        });
      })
      .finally(() => {
        setLoading(false);
      });
  }, [
    search,
    categoryFilter,
    testTypeFilter,
    departmentFilter,
    statusFilter,
    specialHandlingFilter,
    priceRangeFilter,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTests();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchTests]);

  // Quick KPI Card Filter Handler
  const handleKpiCardClick = (filterType) => {
    setPage(1);
    setActiveKpiFilter(filterType);
    switch (filterType) {
      case 'active':
        setStatusFilter('active');
        setTestTypeFilter('ALL');
        setSpecialHandlingFilter('all');
        break;
      case 'inactive':
        setStatusFilter('inactive');
        setTestTypeFilter('ALL');
        setSpecialHandlingFilter('all');
        break;
      case 'panels':
        setTestTypeFilter('Panel');
        setStatusFilter('all');
        setSpecialHandlingFilter('all');
        break;
      case 'special':
        setSpecialHandlingFilter('required');
        setStatusFilter('all');
        setTestTypeFilter('ALL');
        break;
      case 'recent':
        setSortBy('recent');
        setSortOrder('desc');
        setStatusFilter('all');
        setTestTypeFilter('ALL');
        setSpecialHandlingFilter('all');
        break;
      default:
        // 'all' / reset
        setStatusFilter('all');
        setTestTypeFilter('ALL');
        setSpecialHandlingFilter('all');
        setCategoryFilter('ALL');
        setPriceRangeFilter('all');
        setSearch('');
        break;
    }
  };

  // Header Sort Toggle
  const handleSortToggle = (colKey) => {
    if (sortBy === colKey) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(colKey);
      setSortOrder('asc');
    }
    setPage(1);
  };

  // Open Drawer for Single Test Details
  const handleOpenDrawer = (test) => {
    setSelectedTest(test);
    setDrawerTab('overview');
    setDrawerOpen(true);
    // Optionally fetch full single dossier if panel tests or order counts needed
    if (test._id) {
      labService.getTestById?.(test._id)
        .then((res) => {
          if (res?.data) setSelectedTest(res.data);
        })
        .catch(() => null);
    }
  };

  // Open Add Test Modal
  const openAddModal = () => {
    setEditingTest(null);
    setFormCode('');
    setFormName('');
    setFormDisplayName('');
    setFormCategory('Biochemistry');
    setFormTestType('Individual');
    setFormPanelTests([]);
    setFormDepartment('Central Diagnostic Laboratory');
    setFormDescription('');
    setFormSampleType('Serum');
    setFormSampleContainer('SST Gel Separator (Yellow top)');
    setFormRequiredQuantity('3 mL');
    setFormFastingRequired(false);
    setFormCollectionRequirements('');
    setFormSpecialHandling('None');
    setFormStorageRequirements('Refrigerate (2-8°C)');
    setFormTurnaroundTimeHours(4);
    setFormPrice(500);
    setFormPriceChangeReason('');
    setFormVerificationRequired(true);
    setFormIsActive(true);
    setFormParameters([
      {
        name: '',
        unit: '',
        dataType: 'Numeric',
        referenceRange: '',
        criticalLow: '',
        criticalHigh: '',
        gender: 'Both',
        ageGroup: 'All Ages',
      },
    ]);
    setModalTab('basic');
    setModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (test) => {
    setEditingTest(test);
    setFormCode(test.testCode || '');
    setFormName(test.testName || '');
    setFormDisplayName(test.displayName || '');
    setFormCategory(test.category || 'General');
    setFormTestType(test.testType || 'Individual');
    setFormPanelTests(test.panelTests ? test.panelTests.map((t) => t._id || t) : []);
    setFormDepartment(test.department || 'Central Diagnostic Laboratory');
    setFormDescription(test.description || '');
    setFormSampleType(test.sampleType || 'Serum');
    setFormSampleContainer(test.sampleContainer || 'Standard Container');
    setFormRequiredQuantity(test.requiredQuantity || '3 mL');
    setFormFastingRequired(Boolean(test.fastingRequired));
    setFormCollectionRequirements(test.collectionRequirements || '');
    setFormSpecialHandling(test.specialHandling || 'None');
    setFormStorageRequirements(test.storageRequirements || 'Refrigerate (2-8°C)');
    setFormTurnaroundTimeHours(test.turnaroundTimeHours || 4);
    setFormPrice(test.price || 0);
    setFormPriceChangeReason('');
    setFormVerificationRequired(test.verificationRequired !== false);
    setFormIsActive(test.isActive !== false);
    setFormParameters(
      test.parameters && test.parameters.length > 0
        ? test.parameters.map((p) => ({
            name: p.name || '',
            unit: p.unit || '',
            dataType: p.dataType || 'Numeric',
            referenceRange: p.referenceRange || '',
            criticalLow: p.criticalLow != null ? p.criticalLow : '',
            criticalHigh: p.criticalHigh != null ? p.criticalHigh : '',
            gender: p.gender || 'Both',
            ageGroup: p.ageGroup || 'All Ages',
          }))
        : [
            {
              name: '',
              unit: '',
              dataType: 'Numeric',
              referenceRange: '',
              criticalLow: '',
              criticalHigh: '',
              gender: 'Both',
              ageGroup: 'All Ages',
            },
          ]
    );
    setModalTab('basic');
    setModalOpen(true);
  };

  // Parameter Builder Helpers
  const handleAddParam = () => {
    setFormParameters([
      ...formParameters,
      {
        name: '',
        unit: '',
        dataType: 'Numeric',
        referenceRange: '',
        criticalLow: '',
        criticalHigh: '',
        gender: 'Both',
        ageGroup: 'All Ages',
      },
    ]);
  };

  const handleRemoveParam = (index) => {
    setFormParameters(formParameters.filter((_, idx) => idx !== index));
  };

  const handleParamChange = (index, field, val) => {
    const updated = [...formParameters];
    updated[index][field] = val;
    setFormParameters(updated);
  };

  // Toggle Component Test in Panel selection
  const handleTogglePanelTest = (testId) => {
    if (formPanelTests.includes(testId)) {
      setFormPanelTests(formPanelTests.filter((id) => id !== testId));
    } else {
      setFormPanelTests([...formPanelTests, testId]);
    }
  };

  // Calculate sum of component prices for panels
  const panelComponentsSum = useMemo(() => {
    if (formTestType !== 'Panel' || formPanelTests.length === 0) return 0;
    return tests
      .filter((t) => formPanelTests.includes(t._id))
      .reduce((acc, curr) => acc + (curr.price || 0), 0);
  }, [formTestType, formPanelTests, tests]);

  // Form Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formCode.trim()) {
      setFeedback({ type: 'error', message: 'Test Code is mandatory.' });
      setModalTab('basic');
      return;
    }
    if (!formName.trim()) {
      setFeedback({ type: 'error', message: 'Test Name is mandatory.' });
      setModalTab('basic');
      return;
    }
    if (!formSampleType.trim()) {
      setFeedback({ type: 'error', message: 'Specimen Type is mandatory.' });
      setModalTab('specimen');
      return;
    }
    if (formTestType === 'Panel' && formPanelTests.length === 0) {
      setFeedback({ type: 'error', message: 'Please bundle at least one component test into this panel.' });
      setModalTab('panel');
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        testCode: formCode.trim().toUpperCase(),
        testName: formName.trim(),
        displayName: formDisplayName.trim(),
        category: formCategory,
        testType: formTestType,
        panelTests: formTestType === 'Panel' ? formPanelTests : [],
        department: formDepartment,
        description: formDescription,
        sampleType: formSampleType.trim(),
        sampleContainer: formSampleContainer.trim(),
        requiredQuantity: formRequiredQuantity.trim(),
        fastingRequired: formFastingRequired,
        collectionRequirements: formCollectionRequirements,
        specialHandling: formSpecialHandling,
        storageRequirements: formStorageRequirements,
        turnaroundTimeHours: Number(formTurnaroundTimeHours) || 4,
        price: Number(formPrice) || 0,
        priceChangeReason: formPriceChangeReason,
        verificationRequired: formVerificationRequired,
        isActive: formIsActive,
        parameters: formTestType === 'Individual'
          ? formParameters.filter((p) => p.name && p.name.trim())
          : [],
      };

      if (editingTest) {
        await labService.updateTest(editingTest._id, payload);
        setFeedback({
          type: 'success',
          message: `Diagnostic test '${payload.testName}' (${payload.testCode}) updated successfully.`,
        });
      } else {
        await labService.createTest(payload);
        setFeedback({
          type: 'success',
          message: `New diagnostic test '${payload.testName}' (${payload.testCode}) successfully added to catalog.`,
        });
      }

      setModalOpen(false);
      fetchTests();
    } catch (err) {
      console.error('Catalog save error:', err);
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Failed to save diagnostic test configuration.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Safe Status Toggle Action
  const handleConfirmToggleStatus = async () => {
    if (!statusConfirmTest) return;
    setStatusActionLoading(true);
    try {
      const target = !statusConfirmTest.isActive;
      const res = await labService.toggleTestStatus(statusConfirmTest._id, {
        isActive: target,
        reason: target ? 'Re-activated by staff' : 'Deactivated from catalog worklist',
      });
      setFeedback({
        type: 'success',
        message: res.message || `Test '${statusConfirmTest.testName}' status updated.`,
      });
      setStatusConfirmTest(null);
      fetchTests();
      if (selectedTest && selectedTest._id === statusConfirmTest._id) {
        setSelectedTest((prev) => ({ ...prev, isActive: target }));
      }
    } catch (err) {
      console.error('Failed to toggle status:', err);
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Failed to update test status.',
      });
    } finally {
      setStatusActionLoading(false);
    }
  };

  // Helper: Category badge styling
  const getCategoryClass = (cat) => {
    const c = (cat || '').toLowerCase();
    if (c.includes('hemat')) return 'cat-hematology';
    if (c.includes('bioch') || c.includes('chem')) return 'cat-biochemistry';
    if (c.includes('micro')) return 'cat-microbiology';
    if (c.includes('immuno') || c.includes('sero')) return 'cat-immunology';
    if (c.includes('patho') || c.includes('histo')) return 'cat-pathology';
    if (c.includes('urin')) return 'cat-urinalysis';
    if (c.includes('molec') || c.includes('dna')) return 'cat-molecular';
    return 'cat-general';
  };

  // Active filter count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (search.trim()) count++;
    if (categoryFilter !== 'ALL') count++;
    if (testTypeFilter !== 'ALL') count++;
    if (departmentFilter !== 'ALL') count++;
    if (statusFilter !== 'all') count++;
    if (specialHandlingFilter !== 'all') count++;
    if (priceRangeFilter !== 'all') count++;
    return count;
  }, [search, categoryFilter, testTypeFilter, departmentFilter, statusFilter, specialHandlingFilter, priceRangeFilter]);

  const clearAllFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setTestTypeFilter('ALL');
    setDepartmentFilter('ALL');
    setStatusFilter('all');
    setSpecialHandlingFilter('all');
    setPriceRangeFilter('all');
    setActiveKpiFilter('all');
    setPage(1);
  };

  return (
    <div className="test-catalog-page">
      {/* ── Breadcrumb Navigation ── */}
      <div className="test-catalog-breadcrumb">
        <span>Laboratory Diagnostics</span>
        <span>/</span>
        <span className="test-catalog-breadcrumb__active">Test Catalog</span>
      </div>

      {/* ── Page Header ── */}
      <div className="test-catalog-header">
        <div>
          <h1 className="test-catalog-title">Diagnostic Test Catalog</h1>
          <p className="test-catalog-subtitle">
            Master repository of clinical diagnostic investigations, specimen collection protocols,
            reference ranges, turnaround times, and audit-tracked departmental pricing.
          </p>
        </div>
        <div className="test-catalog-actions">
          <button
            type="button"
            className="test-catalog-btn test-catalog-btn--primary"
            onClick={openAddModal}
          >
            <Plus size={16} />
            <span>+ Add Diagnostic Test / Panel</span>
          </button>
        </div>
      </div>

      {/* ── Feedback Notification ── */}
      {feedback && (
        <div className={`test-catalog-alert test-catalog-alert--${feedback.type}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} />
            ) : feedback.type === 'error' ? (
              <AlertTriangle size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            className="test-catalog-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── 7 Live Database KPI Summary Cards ── */}
      <div className="test-catalog-kpi-grid">
        {/* 1. Total Tests */}
        <div
          className={`test-catalog-kpi-card ${activeKpiFilter === 'all' ? 'test-catalog-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('all')}
          title="Click to view all registered diagnostic tests"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Total Tests</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
              <Layers size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.total}</div>
          <div className="test-catalog-kpi-sub">In central catalog</div>
        </div>

        {/* 2. Active Tests */}
        <div
          className={`test-catalog-kpi-card ${activeKpiFilter === 'active' ? 'test-catalog-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('active')}
          title="Click to filter active diagnostic tests"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Active Tests</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#dcfce7', color: '#16a34a' }}>
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.active}</div>
          <div className="test-catalog-kpi-sub">Available for orders</div>
        </div>

        {/* 3. Inactive Tests */}
        <div
          className={`test-catalog-kpi-card ${activeKpiFilter === 'inactive' ? 'test-catalog-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('inactive')}
          title="Click to filter archived / inactive tests"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Inactive Tests</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#f1f5f9', color: '#64748b' }}>
              <Power size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.inactive}</div>
          <div className="test-catalog-kpi-sub">Deactivated / archived</div>
        </div>

        {/* 4. Test Categories */}
        <div
          className="test-catalog-kpi-card"
          onClick={() => {
            setCategoryFilter('ALL');
            setActiveKpiFilter('categories');
          }}
          title="Clinical disciplines configured"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Test Categories</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#ede9fe', color: '#7c3aed' }}>
              <Package size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.categories}</div>
          <div className="test-catalog-kpi-sub">Disciplines configured</div>
        </div>

        {/* 5. Test Panels / Profiles */}
        <div
          className={`test-catalog-kpi-card ${activeKpiFilter === 'panels' ? 'test-catalog-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('panels')}
          title="Click to filter bundled diagnostic test panels"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Test Panels</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
              <Activity size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.panels}</div>
          <div className="test-catalog-kpi-sub">Bundled profile packages</div>
        </div>

        {/* 6. Special Specimen Handling */}
        <div
          className={`test-catalog-kpi-card ${activeKpiFilter === 'special' ? 'test-catalog-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('special')}
          title="Click to filter tests requiring special cold chain or light protection"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Special Handling</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#ffedd5', color: '#ea580c' }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.specialHandling}</div>
          <div className="test-catalog-kpi-sub">Cold chain / light protect</div>
        </div>

        {/* 7. Recently Added Tests */}
        <div
          className={`test-catalog-kpi-card ${activeKpiFilter === 'recent' ? 'test-catalog-kpi-card--active' : ''}`}
          onClick={() => handleKpiCardClick('recent')}
          title="Click to sort by newest catalog additions"
        >
          <div className="test-catalog-kpi-header">
            <span className="test-catalog-kpi-label">Recently Added</span>
            <div className="test-catalog-kpi-icon" style={{ background: '#ccfbf1', color: '#0f766e' }}>
              <Clock size={18} />
            </div>
          </div>
          <div className="test-catalog-kpi-count">{summary.recentlyAdded}</div>
          <div className="test-catalog-kpi-sub">Past 30 days</div>
        </div>
      </div>

      {/* ── Filters & Search Toolbar ── */}
      <div className="test-catalog-toolbar">
        <div className="test-catalog-toolbar-row">
          {/* Search Box */}
          <div className="test-catalog-search-wrap">
            <Search size={16} className="test-catalog-search-icon" />
            <input
              type="text"
              className="test-catalog-search-input"
              placeholder="Search by Test Name, Code, Department, Specimen Type..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            {search && (
              <button
                type="button"
                className="test-catalog-search-clear"
                onClick={() => setSearch('')}
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="test-catalog-filter-group">
            <label className="test-catalog-filter-label">Category:</label>
            <select
              className="test-catalog-select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Categories</option>
              {metadata.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Test Type Filter */}
          <div className="test-catalog-filter-group">
            <label className="test-catalog-filter-label">Type:</label>
            <select
              className="test-catalog-select"
              value={testTypeFilter}
              onChange={(e) => {
                setTestTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Types</option>
              <option value="Individual">Individual Test</option>
              <option value="Panel">Test Panel / Profile</option>
            </select>
          </div>

          {/* Department Filter */}
          <div className="test-catalog-filter-group">
            <label className="test-catalog-filter-label">Department:</label>
            <select
              className="test-catalog-select"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Departments</option>
              {metadata.departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="test-catalog-filter-group">
            <label className="test-catalog-filter-label">Status:</label>
            <select
              className="test-catalog-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          {/* Price Range Filter */}
          <div className="test-catalog-filter-group">
            <label className="test-catalog-filter-label">Price:</label>
            <select
              className="test-catalog-select"
              value={priceRangeFilter}
              onChange={(e) => {
                setPriceRangeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Prices</option>
              <option value="under-50">Under $50</option>
              <option value="50-100">$50 - $100</option>
              <option value="100-250">$100 - $250</option>
              <option value="above-250">Above $250</option>
            </select>
          </div>
        </div>

        {/* Active Filter Badges */}
        {activeFiltersCount > 0 && (
          <div className="test-catalog-active-chips">
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
              Active Filters ({activeFiltersCount}):
            </span>
            {search && (
              <span className="test-catalog-chip">
                <span>Keyword: &quot;{search}&quot;</span>
                <button type="button" onClick={() => setSearch('')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {categoryFilter !== 'ALL' && (
              <span className="test-catalog-chip">
                <span>Category: {categoryFilter}</span>
                <button type="button" onClick={() => setCategoryFilter('ALL')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {testTypeFilter !== 'ALL' && (
              <span className="test-catalog-chip">
                <span>Type: {testTypeFilter}</span>
                <button type="button" onClick={() => setTestTypeFilter('ALL')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {departmentFilter !== 'ALL' && (
              <span className="test-catalog-chip">
                <span>Dept: {departmentFilter}</span>
                <button type="button" onClick={() => setDepartmentFilter('ALL')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {statusFilter !== 'all' && (
              <span className="test-catalog-chip">
                <span>Status: {statusFilter.toUpperCase()}</span>
                <button type="button" onClick={() => setStatusFilter('all')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {specialHandlingFilter !== 'all' && (
              <span className="test-catalog-chip">
                <span>Special Handling: Required</span>
                <button type="button" onClick={() => setSpecialHandlingFilter('all')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {priceRangeFilter !== 'all' && (
              <span className="test-catalog-chip">
                <span>Price: {priceRangeFilter}</span>
                <button type="button" onClick={() => setPriceRangeFilter('all')}>
                  <X size={12} />
                </button>
              </span>
            )}
            <button
              type="button"
              className="test-catalog-chip test-catalog-chip--clear"
              onClick={clearAllFilters}
            >
              Reset All Filters
            </button>
          </div>
        )}
      </div>

      {/* ── Test Catalog Worklist Table ── */}
      <div className="test-catalog-card">
        <div className="test-catalog-table-wrap">
          {loading ? (
            <div className="test-catalog-loading-state">
              <div className="test-catalog-spinner" />
              <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>
                Querying live laboratory test catalog...
              </p>
            </div>
          ) : tests.length === 0 ? (
            <div className="test-catalog-empty-state">
              <Layers size={44} color="#94a3b8" />
              <h3 className="test-catalog-empty-title">No Diagnostic Tests Found</h3>
              <p className="test-catalog-empty-desc">
                No catalog tests match your active criteria. Try broadening your search or click below to register a new diagnostic test.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="test-catalog-btn test-catalog-btn--secondary test-catalog-btn--sm"
                  onClick={clearAllFilters}
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  className="test-catalog-btn test-catalog-btn--primary test-catalog-btn--sm"
                  onClick={openAddModal}
                >
                  <Plus size={14} />
                  <span>Create Diagnostic Test</span>
                </button>
              </div>
            </div>
          ) : (
            <table className="test-catalog-table">
              <thead>
                <tr>
                  <th
                    className="test-catalog-th-sortable"
                    onClick={() => handleSortToggle('code')}
                    title="Sort by Test Code"
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Test Code</span>
                      <ArrowUpDown size={13} opacity={sortBy === 'code' ? 1 : 0.4} />
                    </div>
                  </th>
                  <th
                    className="test-catalog-th-sortable"
                    onClick={() => handleSortToggle('name')}
                    title="Sort by Test Name"
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Test Name</span>
                      <ArrowUpDown size={13} opacity={sortBy === 'name' ? 1 : 0.4} />
                    </div>
                  </th>
                  <th>Category</th>
                  <th>Test Type</th>
                  <th>Specimen & Tube</th>
                  <th>Department</th>
                  <th
                    className="test-catalog-th-sortable"
                    onClick={() => handleSortToggle('price')}
                    title="Sort by Price"
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Price</span>
                      <ArrowUpDown size={13} opacity={sortBy === 'price' ? 1 : 0.4} />
                    </div>
                  </th>
                  <th
                    className="test-catalog-th-sortable"
                    onClick={() => handleSortToggle('tat')}
                    title="Sort by Turnaround Time"
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>TAT</span>
                      <ArrowUpDown size={13} opacity={sortBy === 'tat' ? 1 : 0.4} />
                    </div>
                  </th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => {
                  const isPanel = t.testType === 'Panel';
                  const hasSpecial = t.specialHandling && t.specialHandling !== 'None' && t.specialHandling !== '';

                  return (
                    <tr key={t._id}>
                      {/* 1. Test Code */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span className={`test-code-badge ${isPanel ? 'test-code-badge--panel' : ''}`}>
                            {t.testCode}
                          </span>
                        </div>
                      </td>

                      {/* 2. Test Name & Subtitle */}
                      <td>
                        <div className="test-name-cell">
                          <span className="test-name-primary">{t.testName}</span>
                          {t.displayName && t.displayName !== t.testName && (
                            <span style={{ fontSize: '0.725rem', color: '#0891b2', fontWeight: 600 }}>
                              Alias: {t.displayName}
                            </span>
                          )}
                          <span className="test-name-secondary">
                            {t.description || `${t.parameters?.length || 0} configured parameter(s)`}
                          </span>
                        </div>
                      </td>

                      {/* 3. Category */}
                      <td>
                        <span className={`test-category-pill ${getCategoryClass(t.category)}`}>
                          {t.category || 'General'}
                        </span>
                      </td>

                      {/* 4. Test Type */}
                      <td>
                        {isPanel ? (
                          <span className="test-type-pill test-type-pill--panel">
                            <Activity size={12} />
                            <span>Panel ({t.panelTests?.length || 0} tests)</span>
                          </span>
                        ) : (
                          <span className="test-type-pill test-type-pill--individual">
                            <span>Individual ({t.parameters?.length || 0} params)</span>
                          </span>
                        )}
                      </td>

                      {/* 5. Specimen & Container */}
                      <td>
                        <div className="specimen-cell">
                          <span className="specimen-primary">{t.sampleType || 'Whole Blood'}</span>
                          <span className="specimen-container-pill" title={t.sampleContainer}>
                            {t.sampleContainer || 'Standard Container'}
                          </span>
                          {hasSpecial && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                color: '#ea580c',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                                fontWeight: 600,
                              }}
                              title={t.specialHandling}
                            >
                              <AlertTriangle size={11} />
                              <span>Special Handling</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 6. Department */}
                      <td>
                        <span style={{ fontSize: '0.8125rem', color: '#475569' }}>
                          {t.department || 'Central Lab'}
                        </span>
                      </td>

                      {/* 7. Price */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span className="test-price-tag">
                            ${Number(t.price || 0).toLocaleString()}
                          </span>
                          {t.priceHistory && t.priceHistory.length > 1 && (
                            <span style={{ fontSize: '0.675rem', color: '#64748b' }}>
                              {t.priceHistory.length} revisions
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 8. Turnaround Time */}
                      <td>
                        <span className="test-tat-pill">
                          <Clock size={12} />
                          <span>{t.turnaroundTimeHours || 4} hrs</span>
                        </span>
                      </td>

                      {/* 9. Status */}
                      <td>
                        <span
                          className={`test-status-pill ${
                            t.isActive ? 'test-status-pill--active' : 'test-status-pill--inactive'
                          }`}
                        >
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: t.isActive ? '#16a34a' : '#94a3b8',
                            }}
                          />
                          <span>{t.isActive ? 'Active' : 'Inactive'}</span>
                        </span>
                      </td>

                      {/* 10. Actions */}
                      <td>
                        <div className="test-table-actions">
                          <button
                            type="button"
                            className="test-table-icon-btn"
                            title="View Full Test Dossier"
                            onClick={() => handleOpenDrawer(t)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            className="test-table-icon-btn"
                            title="Edit Configuration & Pricing"
                            onClick={() => openEditModal(t)}
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            type="button"
                            className={`test-table-icon-btn ${
                              t.isActive ? 'test-table-icon-btn--danger' : ''
                            }`}
                            title={t.isActive ? 'Deactivate Test' : 'Activate Test'}
                            onClick={() => setStatusConfirmTest(t)}
                          >
                            <Power size={14} color={t.isActive ? '#dc2626' : '#16a34a'} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Table Pagination Bar ── */}
        {!loading && tests.length > 0 && (
          <div className="test-catalog-pagination">
            <div>
              Showing <strong>{(page - 1) * pageSize + 1}</strong> to{' '}
              <strong>{Math.min(page * pageSize, totalCount)}</strong> of{' '}
              <strong>{totalCount}</strong> diagnostic tests
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.775rem', color: '#64748b' }}>Page size:</span>
                <select
                  className="test-catalog-select"
                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.775rem' }}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                >
                  <option value={10}>10 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>

              <div className="test-catalog-pagination-pages">
                <button
                  type="button"
                  className="test-catalog-page-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ padding: '0 0.4rem', fontWeight: 600, color: '#334155' }}>
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  className="test-catalog-page-btn"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Slide-Over Drawer: Test Details Dossier ── */}
      {drawerOpen && selectedTest && (
        <div className="test-drawer-overlay" onClick={() => setDrawerOpen(false)}>
          <div className="test-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="test-drawer__header">
              <div className="test-drawer__title-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span className={`test-code-badge ${selectedTest.testType === 'Panel' ? 'test-code-badge--panel' : ''}`}>
                    {selectedTest.testCode}
                  </span>
                  <span
                    className={`test-status-pill ${
                      selectedTest.isActive ? 'test-status-pill--active' : 'test-status-pill--inactive'
                    }`}
                  >
                    {selectedTest.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <h2 className="test-drawer__title">{selectedTest.testName}</h2>
                {selectedTest.displayName && (
                  <span style={{ fontSize: '0.8rem', color: '#0891b2', fontWeight: 600 }}>
                    Alias: {selectedTest.displayName}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="test-catalog-btn test-catalog-btn--secondary test-catalog-btn--xs"
                  onClick={() => {
                    setDrawerOpen(false);
                    openEditModal(selectedTest);
                  }}
                >
                  <Edit2 size={13} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  className="test-drawer__close"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Quick Stats Ribbon */}
            <div className="test-drawer__stats-ribbon">
              <div className="test-stat-box">
                <span className="test-stat-label">Price</span>
                <span className="test-stat-value" style={{ color: '#0891b2' }}>
                  ${Number(selectedTest.price || 0).toLocaleString()}
                </span>
              </div>
              <div className="test-stat-box">
                <span className="test-stat-label">Turnaround</span>
                <span className="test-stat-value">{selectedTest.turnaroundTimeHours || 4} hrs</span>
              </div>
              <div className="test-stat-box">
                <span className="test-stat-label">Specimen</span>
                <span className="test-stat-value" style={{ fontSize: '0.875rem' }}>
                  {selectedTest.sampleType}
                </span>
              </div>
              <div className="test-stat-box">
                <span className="test-stat-label">Type</span>
                <span className="test-stat-value" style={{ fontSize: '0.875rem' }}>
                  {selectedTest.testType || 'Individual'}
                </span>
              </div>
            </div>

            {/* Drawer Tabs */}
            <div className="test-drawer__tabs">
              <button
                type="button"
                className={`test-drawer__tab-btn ${drawerTab === 'overview' ? 'test-drawer__tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('overview')}
              >
                Overview & Specimen
              </button>
              {selectedTest.testType === 'Panel' ? (
                <button
                  type="button"
                  className={`test-drawer__tab-btn ${drawerTab === 'panel' ? 'test-drawer__tab-btn--active' : ''}`}
                  onClick={() => setDrawerTab('panel')}
                >
                  Included Tests ({selectedTest.panelTests?.length || 0})
                </button>
              ) : (
                <button
                  type="button"
                  className={`test-drawer__tab-btn ${drawerTab === 'parameters' ? 'test-drawer__tab-btn--active' : ''}`}
                  onClick={() => setDrawerTab('parameters')}
                >
                  Parameters ({selectedTest.parameters?.length || 0})
                </button>
              )}
              <button
                type="button"
                className={`test-drawer__tab-btn ${drawerTab === 'pricing' ? 'test-drawer__tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('pricing')}
              >
                Pricing History ({selectedTest.priceHistory?.length || 1})
              </button>
              <button
                type="button"
                className={`test-drawer__tab-btn ${drawerTab === 'audit' ? 'test-drawer__tab-btn--active' : ''}`}
                onClick={() => setDrawerTab('audit')}
              >
                Audit & Metadata
              </button>
            </div>

            {/* Drawer Content */}
            <div className="test-drawer__content">
              {drawerTab === 'overview' && (
                <>
                  {/* Basic Specifications */}
                  <div className="test-section-card">
                    <h4 className="test-section-heading">
                      <FileText size={16} color="#0891b2" />
                      <span>Clinical Overview</span>
                    </h4>
                    <div className="test-spec-grid">
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Category</span>
                        <span className="test-spec-item__val">{selectedTest.category || 'General'}</span>
                      </div>
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Processing Department</span>
                        <span className="test-spec-item__val">{selectedTest.department || 'Central Lab'}</span>
                      </div>
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Pathologist Verification</span>
                        <span className="test-spec-item__val">
                          {selectedTest.verificationRequired !== false ? 'Required' : 'Standard Routine'}
                        </span>
                      </div>
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Fasting Requirement</span>
                        <span className="test-spec-item__val">
                          {selectedTest.fastingRequired ? 'Fasting Required (8-12 hours)' : 'None (Random draw)'}
                        </span>
                      </div>
                    </div>
                    {selectedTest.description && (
                      <div style={{ marginTop: '0.5rem', background: '#f8fafc', padding: '0.75rem', borderRadius: 8, fontSize: '0.85rem', color: '#475569', lineHeight: 1.5 }}>
                        <strong>Description: </strong>
                        {selectedTest.description}
                      </div>
                    )}
                  </div>

                  {/* Specimen Logistics */}
                  <div className="test-section-card">
                    <h4 className="test-section-heading">
                      <Package size={16} color="#0891b2" />
                      <span>Specimen & Pre-Analytical Logistics</span>
                    </h4>
                    <div className="test-spec-grid">
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Specimen Type</span>
                        <span className="test-spec-item__val">{selectedTest.sampleType}</span>
                      </div>
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Collection Container</span>
                        <span className="test-spec-item__val">{selectedTest.sampleContainer}</span>
                      </div>
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Minimum Draw Quantity</span>
                        <span className="test-spec-item__val">{selectedTest.requiredQuantity || '2 mL'}</span>
                      </div>
                      <div className="test-spec-item">
                        <span className="test-spec-item__label">Storage Conditions</span>
                        <span className="test-spec-item__val">{selectedTest.storageRequirements || 'Refrigerate (2-8°C)'}</span>
                      </div>
                      <div className="test-spec-item" style={{ gridColumn: '1 / -1' }}>
                        <span className="test-spec-item__label">Special Handling Instructions</span>
                        <span className="test-spec-item__val" style={{ color: selectedTest.specialHandling && selectedTest.specialHandling !== 'None' ? '#ea580c' : '#334155' }}>
                          {selectedTest.specialHandling || 'None (Standard specimen handling protocol)'}
                        </span>
                      </div>
                      {selectedTest.collectionRequirements && (
                        <div className="test-spec-item" style={{ gridColumn: '1 / -1' }}>
                          <span className="test-spec-item__label">Collection Instructions</span>
                          <span className="test-spec-item__val">{selectedTest.collectionRequirements}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {drawerTab === 'parameters' && (
                <div className="test-section-card">
                  <h4 className="test-section-heading">
                    <Activity size={16} color="#0891b2" />
                    <span>Configured Clinical Parameters ({selectedTest.parameters?.length || 0})</span>
                  </h4>
                  {(!selectedTest.parameters || selectedTest.parameters.length === 0) ? (
                    <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                      No individual parameters configured for this test.
                    </p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="test-params-table">
                        <thead>
                          <tr>
                            <th>Parameter Name</th>
                            <th>Unit</th>
                            <th>Data Type</th>
                            <th>Reference Interval</th>
                            <th>Critical Panic Range</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedTest.parameters.map((param, pIdx) => (
                            <tr key={pIdx}>
                              <td>
                                <strong style={{ color: '#0f172a' }}>{param.name}</strong>
                              </td>
                              <td>{param.unit || '—'}</td>
                              <td>{param.dataType || 'Numeric'}</td>
                              <td>
                                <span style={{ fontWeight: 600, color: '#047857' }}>
                                  {param.referenceRange || '—'}
                                </span>
                              </td>
                              <td>
                                {param.criticalLow != null || param.criticalHigh != null ? (
                                  <span className="test-panic-chip">
                                    &lt; {param.criticalLow ?? '—'} / &gt; {param.criticalHigh ?? '—'}
                                  </span>
                                ) : (
                                  <span style={{ color: '#94a3b8' }}>None</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'panel' && (
                <div className="test-section-card">
                  <h4 className="test-section-heading">
                    <Activity size={16} color="#0891b2" />
                    <span>Bundled Component Tests ({selectedTest.panelTests?.length || 0})</span>
                  </h4>
                  {(!selectedTest.panelTests || selectedTest.panelTests.length === 0) ? (
                    <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                      No component tests linked to this panel profile.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {selectedTest.panelTests.map((subTest, sIdx) => (
                        <div
                          key={sIdx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.75rem 1rem',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <span className="test-code-badge">{subTest.testCode}</span>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.875rem', color: '#0f172a' }}>
                                {subTest.testName}
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {subTest.category} • {subTest.sampleType}
                              </div>
                            </div>
                          </div>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>
                            ${Number(subTest.price || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'pricing' && (
                <div className="test-section-card">
                  <h4 className="test-section-heading">
                    <DollarSign size={16} color="#0891b2" />
                    <span>Pricing History & Audit Trail</span>
                  </h4>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', background: '#f0fdfa', borderRadius: '8px', border: '1px solid #ccfbf1', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f766e' }}>
                      Current Standard Price:
                    </span>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f766e' }}>
                      ${Number(selectedTest.price || 0).toLocaleString()} {selectedTest.currency || 'USD'}
                    </span>
                  </div>

                  {(!selectedTest.priceHistory || selectedTest.priceHistory.length === 0) ? (
                    <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No historical price revisions recorded.</p>
                  ) : (
                    <div className="test-price-history-list">
                      {selectedTest.priceHistory.map((ph, phIdx) => (
                        <div key={phIdx} className="test-price-history-row">
                          <div>
                            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>
                              ${Number(ph.price).toLocaleString()}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                              {ph.reason || 'Catalog price modification'}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.775rem', color: '#475569' }}>
                              {new Date(ph.changedAt || ph.effectiveDate).toLocaleDateString()}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                              By {ph.changedByName || 'Administrator'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'audit' && (
                <div className="test-section-card">
                  <h4 className="test-section-heading">
                    <ShieldCheck size={16} color="#0891b2" />
                    <span>System Record & Audit</span>
                  </h4>
                  <div className="test-spec-grid">
                    <div className="test-spec-item">
                      <span className="test-spec-item__label">Created At</span>
                      <span className="test-spec-item__val">
                        {selectedTest.createdAt ? new Date(selectedTest.createdAt).toLocaleString() : '—'}
                      </span>
                    </div>
                    <div className="test-spec-item">
                      <span className="test-spec-item__label">Last Updated</span>
                      <span className="test-spec-item__val">
                        {selectedTest.updatedAt ? new Date(selectedTest.updatedAt).toLocaleString() : '—'}
                      </span>
                    </div>
                    <div className="test-spec-item">
                      <span className="test-spec-item__label">Created By</span>
                      <span className="test-spec-item__val">
                        {selectedTest.createdBy
                          ? `${selectedTest.createdBy.firstName || ''} ${selectedTest.createdBy.lastName || ''}`.trim()
                          : 'System Seed / Admin'}
                      </span>
                    </div>
                    <div className="test-spec-item">
                      <span className="test-spec-item__label">Total Patient Orders Linked</span>
                      <span className="test-spec-item__val" style={{ color: '#0891b2' }}>
                        {selectedTest.orderCount != null ? `${selectedTest.orderCount} order(s)` : 'Available'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Add / Edit Diagnostic Test Definition ── */}
      {modalOpen && (
        <div className="test-modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="test-modal" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="test-modal__header">
              <div>
                <h3 className="test-modal__title">
                  {editingTest ? `Edit Diagnostic Test: ${editingTest.testCode}` : 'Create Diagnostic Test Definition'}
                </h3>
                <p className="test-modal__sub">
                  Configure investigation protocols, specimen criteria, clinical parameters, and test pricing.
                </p>
              </div>
              <button
                type="button"
                className="test-drawer__close"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form Tabs */}
            <div className="test-modal__tabs">
              <button
                type="button"
                className={`test-modal__tab-btn ${modalTab === 'basic' ? 'test-modal__tab-btn--active' : ''}`}
                onClick={() => setModalTab('basic')}
              >
                1. Basic Info
              </button>
              <button
                type="button"
                className={`test-modal__tab-btn ${modalTab === 'specimen' ? 'test-modal__tab-btn--active' : ''}`}
                onClick={() => setModalTab('specimen')}
              >
                2. Specimen Logistics
              </button>
              <button
                type="button"
                className={`test-modal__tab-btn ${modalTab === 'pricing' ? 'test-modal__tab-btn--active' : ''}`}
                onClick={() => setModalTab('pricing')}
              >
                3. Pricing & TAT
              </button>
              {formTestType === 'Panel' ? (
                <button
                  type="button"
                  className={`test-modal__tab-btn ${modalTab === 'panel' ? 'test-modal__tab-btn--active' : ''}`}
                  onClick={() => setModalTab('panel')}
                >
                  4. Panel Components ({formPanelTests.length})
                </button>
              ) : (
                <button
                  type="button"
                  className={`test-modal__tab-btn ${modalTab === 'parameters' ? 'test-modal__tab-btn--active' : ''}`}
                  onClick={() => setModalTab('parameters')}
                >
                  4. Parameters & Ranges ({formParameters.length})
                </button>
              )}
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div className="test-modal__body">
                {/* ── Tab 1: Basic Info ── */}
                {modalTab === 'basic' && (
                  <div className="test-form-grid">
                    <div className="test-form-group">
                      <label className="test-label">Unique Test Code *</label>
                      <input
                        type="text"
                        className="test-input"
                        placeholder="e.g. CBC-01, LFT-02, CMP-05"
                        value={formCode}
                        onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                        required
                      />
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Test Name *</label>
                      <input
                        type="text"
                        className="test-input"
                        placeholder="e.g. Complete Blood Count (CBC) with Differential"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Display Alias / Short Name</label>
                      <input
                        type="text"
                        className="test-input"
                        placeholder="e.g. CBC, Hemogram"
                        value={formDisplayName}
                        onChange={(e) => setFormDisplayName(e.target.value)}
                      />
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Test Category</label>
                      <select
                        className="test-select-input"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                      >
                        {metadata.categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Test Type</label>
                      <div style={{ display: 'flex', gap: '1rem', marginTop: '0.4rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                          <input
                            type="radio"
                            name="testType"
                            value="Individual"
                            checked={formTestType === 'Individual'}
                            onChange={() => setFormTestType('Individual')}
                          />
                          <span>Individual Test</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                          <input
                            type="radio"
                            name="testType"
                            value="Panel"
                            checked={formTestType === 'Panel'}
                            onChange={() => setFormTestType('Panel')}
                          />
                          <span>Test Panel / Profile</span>
                        </label>
                      </div>
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Processing Department</label>
                      <select
                        className="test-select-input"
                        value={formDepartment}
                        onChange={(e) => setFormDepartment(e.target.value)}
                      >
                        {metadata.departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="test-form-group test-form-group--full">
                      <label className="test-label">Clinical Description & Indications</label>
                      <textarea
                        className="test-textarea"
                        placeholder="Brief summary of clinical indications, diagnosis utility, and physician ordering notes..."
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                      />
                    </div>

                    <div className="test-form-group test-form-group--full">
                      <label className="test-switch-label">
                        <div
                          className={`test-switch ${formIsActive ? 'test-switch--checked' : ''}`}
                          onClick={() => setFormIsActive(!formIsActive)}
                        />
                        <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                          Test is Active & Available for Clinical Orders
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                {/* ── Tab 2: Specimen Logistics ── */}
                {modalTab === 'specimen' && (
                  <div className="test-form-grid">
                    <div className="test-form-group">
                      <label className="test-label">Primary Specimen Type *</label>
                      <select
                        className="test-select-input"
                        value={formSampleType}
                        onChange={(e) => setFormSampleType(e.target.value)}
                        required
                      >
                        {metadata.sampleTypes.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Collection Tube / Container</label>
                      <select
                        className="test-select-input"
                        value={formSampleContainer}
                        onChange={(e) => setFormSampleContainer(e.target.value)}
                      >
                        {metadata.containers.map((cnt) => (
                          <option key={cnt} value={cnt}>
                            {cnt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Minimum Draw Quantity</label>
                      <input
                        type="text"
                        className="test-input"
                        placeholder="e.g. 2 mL, 5 mL, 1 tube"
                        value={formRequiredQuantity}
                        onChange={(e) => setFormRequiredQuantity(e.target.value)}
                      />
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Storage Conditions</label>
                      <select
                        className="test-select-input"
                        value={formStorageRequirements}
                        onChange={(e) => setFormStorageRequirements(e.target.value)}
                      >
                        {metadata.storageOptions.map((so) => (
                          <option key={so} value={so}>
                            {so}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="test-form-group test-form-group--full">
                      <label className="test-label">Special Handling Protocols</label>
                      <select
                        className="test-select-input"
                        value={formSpecialHandling}
                        onChange={(e) => setFormSpecialHandling(e.target.value)}
                      >
                        {metadata.specialHandlingOptions.map((sho) => (
                          <option key={sho} value={sho}>
                            {sho}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="test-form-group test-form-group--full">
                      <label className="test-label">Collection Requirements & Patient Instructions</label>
                      <input
                        type="text"
                        className="test-input"
                        placeholder="e.g. Fasting 8-12 hours prior to draw, Morning clean-catch urine"
                        value={formCollectionRequirements}
                        onChange={(e) => setFormCollectionRequirements(e.target.value)}
                      />
                    </div>

                    <div className="test-form-group test-form-group--full">
                      <label className="test-switch-label">
                        <div
                          className={`test-switch ${formFastingRequired ? 'test-switch--checked' : ''}`}
                          onClick={() => setFormFastingRequired(!formFastingRequired)}
                        />
                        <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                          Strict Overnight Fasting Required (8-12 Hours)
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                {/* ── Tab 3: Pricing & TAT ── */}
                {modalTab === 'pricing' && (
                  <div className="test-form-grid">
                    <div className="test-form-group">
                      <label className="test-label">Standard Test Price ($) *</label>
                      <input
                        type="number"
                        className="test-input"
                        min="0"
                        step="0.01"
                        placeholder="e.g. 350.00"
                        value={formPrice}
                        onChange={(e) => setFormPrice(e.target.value)}
                        required
                      />
                    </div>

                    <div className="test-form-group">
                      <label className="test-label">Turnaround Time (Hours) *</label>
                      <input
                        type="number"
                        className="test-input"
                        min="1"
                        max="720"
                        placeholder="e.g. 4"
                        value={formTurnaroundTimeHours}
                        onChange={(e) => setFormTurnaroundTimeHours(e.target.value)}
                        required
                      />
                    </div>

                    {editingTest && Number(formPrice) !== Number(editingTest.price) && (
                      <div className="test-form-group test-form-group--full">
                        <label className="test-label" style={{ color: '#0891b2' }}>
                          Reason for Price Revision (Audit Log)
                        </label>
                        <input
                          type="text"
                          className="test-input"
                          placeholder="e.g. Reagent cost adjustment Q4, Institutional catalog update"
                          value={formPriceChangeReason}
                          onChange={(e) => setFormPriceChangeReason(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="test-form-group test-form-group--full">
                      <label className="test-switch-label">
                        <div
                          className={`test-switch ${formVerificationRequired ? 'test-switch--checked' : ''}`}
                          onClick={() => setFormVerificationRequired(!formVerificationRequired)}
                        />
                        <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                          Senior Pathologist Verification Required Prior to Report Release
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                {/* ── Tab 4: Component Tests (Only if Test Panel) ── */}
                {modalTab === 'panel' && formTestType === 'Panel' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a' }}>
                          Bundled Component Selection ({formPanelTests.length} selected)
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          Total Individual Tests Sum: <strong>${panelComponentsSum}</strong> vs Package Price: <strong>${formPrice}</strong>
                          {panelComponentsSum > formPrice && (
                            <span style={{ color: '#16a34a', marginLeft: 8, fontWeight: 700 }}>
                              ({Math.round(((panelComponentsSum - formPrice) / panelComponentsSum) * 100)}% Package Discount)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ maxHeight: '350px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', border: '1px solid #e2e8f0', borderRadius: 8, padding: '0.5rem' }}>
                      {tests
                        .filter((t) => t.testType !== 'Panel' && (!editingTest || t._id !== editingTest._id))
                        .map((subTest) => {
                          const isChecked = formPanelTests.includes(subTest._id);
                          return (
                            <label
                              key={subTest._id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '0.6rem 0.85rem',
                                background: isChecked ? '#f0fdfa' : '#ffffff',
                                border: `1px solid ${isChecked ? '#99f6e4' : '#e2e8f0'}`,
                                borderRadius: 6,
                                cursor: 'pointer',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleTogglePanelTest(subTest._id)}
                                />
                                <span className="test-code-badge">{subTest.testCode}</span>
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: '0.825rem', color: '#0f172a' }}>
                                    {subTest.testName}
                                  </div>
                                  <div style={{ fontSize: '0.725rem', color: '#64748b' }}>
                                    {subTest.category} • {subTest.sampleType}
                                  </div>
                                </div>
                              </div>
                              <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>
                                ${subTest.price}
                              </div>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* ── Tab 5: Parameters & Reference Intervals (For Individual Tests) ── */}
                {modalTab === 'parameters' && formTestType === 'Individual' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a' }}>
                          Clinical Parameters & Normal Reference Intervals
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          Define parameter names, units of measure, expected ranges, and critical alert panic levels.
                        </div>
                      </div>
                      <button
                        type="button"
                        className="test-catalog-btn test-catalog-btn--outline test-catalog-btn--xs"
                        onClick={handleAddParam}
                      >
                        <Plus size={13} />
                        <span>Add Parameter</span>
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {formParameters.map((param, pIdx) => (
                        <div key={pIdx} className="param-builder-row">
                          <input
                            type="text"
                            className="test-input"
                            style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }}
                            placeholder="Parameter Name (e.g. Hemoglobin) *"
                            value={param.name}
                            onChange={(e) => handleParamChange(pIdx, 'name', e.target.value)}
                            required
                          />
                          <input
                            type="text"
                            className="test-input"
                            style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }}
                            placeholder="Unit (e.g. g/dL)"
                            value={param.unit}
                            onChange={(e) => handleParamChange(pIdx, 'unit', e.target.value)}
                          />
                          <input
                            type="text"
                            className="test-input"
                            style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }}
                            placeholder="Ref Range (e.g. 13.0 - 17.5)"
                            value={param.referenceRange}
                            onChange={(e) => handleParamChange(pIdx, 'referenceRange', e.target.value)}
                          />
                          <input
                            type="number"
                            className="test-input"
                            style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }}
                            placeholder="Panic Low"
                            value={param.criticalLow}
                            onChange={(e) => handleParamChange(pIdx, 'criticalLow', e.target.value)}
                          />
                          <input
                            type="number"
                            className="test-input"
                            style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem' }}
                            placeholder="Panic High"
                            value={param.criticalHigh}
                            onChange={(e) => handleParamChange(pIdx, 'criticalHigh', e.target.value)}
                          />
                          {formParameters.length > 1 && (
                            <button
                              type="button"
                              className="test-table-icon-btn test-table-icon-btn--danger"
                              style={{ width: 34, height: 34 }}
                              title="Remove parameter"
                              onClick={() => handleRemoveParam(pIdx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="test-modal__footer">
                <button
                  type="button"
                  className="test-catalog-btn test-catalog-btn--secondary"
                  onClick={() => setModalOpen(false)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {modalTab !== 'basic' && (
                    <button
                      type="button"
                      className="test-catalog-btn test-catalog-btn--secondary"
                      onClick={() => {
                        if (modalTab === 'specimen') setModalTab('basic');
                        else if (modalTab === 'pricing') setModalTab('specimen');
                        else if (modalTab === 'panel' || modalTab === 'parameters') setModalTab('pricing');
                      }}
                    >
                      Back
                    </button>
                  )}
                  {modalTab !== (formTestType === 'Panel' ? 'panel' : 'parameters') ? (
                    <button
                      type="button"
                      className="test-catalog-btn test-catalog-btn--primary"
                      onClick={() => {
                        if (modalTab === 'basic') setModalTab('specimen');
                        else if (modalTab === 'specimen') setModalTab('pricing');
                        else if (modalTab === 'pricing') setModalTab(formTestType === 'Panel' ? 'panel' : 'parameters');
                      }}
                    >
                      Next Step &rarr;
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="test-catalog-btn test-catalog-btn--primary"
                      disabled={actionLoading}
                    >
                      {actionLoading ? (
                        <>
                          <RefreshCw size={14} className="lab-spin" />
                          <span>Saving Test...</span>
                        </>
                      ) : (
                        <>
                          <Check size={15} />
                          <span>{editingTest ? 'Save Changes' : 'Create Diagnostic Test'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Status Toggle Confirmation Modal ── */}
      {statusConfirmTest && (
        <div className="test-modal-overlay" onClick={() => setStatusConfirmTest(null)}>
          <div className="test-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="test-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Power size={18} color={statusConfirmTest.isActive ? '#dc2626' : '#16a34a'} />
                <h3 className="test-modal__title">
                  {statusConfirmTest.isActive ? 'Deactivate Test' : 'Activate Test'}
                </h3>
              </div>
              <button
                type="button"
                className="test-drawer__close"
                onClick={() => setStatusConfirmTest(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="test-modal__body" style={{ padding: '1.25rem', fontSize: '0.875rem', lineHeight: 1.5, color: '#334155' }}>
              <p style={{ margin: '0 0 0.75rem' }}>
                Are you sure you want to {statusConfirmTest.isActive ? 'deactivate' : 'activate'}{' '}
                <strong>{statusConfirmTest.testName}</strong> ({statusConfirmTest.testCode})?
              </p>
              {statusConfirmTest.isActive && (
                <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: 8, padding: '0.75rem', fontSize: '0.8rem', color: '#92400e' }}>
                  <AlertTriangle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Deactivating this test will prevent doctors from placing new orders for it. Any active, in-progress patient orders will complete normally.
                </div>
              )}
            </div>
            <div className="test-modal__footer">
              <button
                type="button"
                className="test-catalog-btn test-catalog-btn--secondary"
                onClick={() => setStatusConfirmTest(null)}
                disabled={statusActionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`test-catalog-btn ${statusConfirmTest.isActive ? 'test-catalog-btn--danger' : 'test-catalog-btn--primary'}`}
                onClick={handleConfirmToggleStatus}
                disabled={statusActionLoading}
              >
                {statusActionLoading ? (
                  <>
                    <RefreshCw size={14} className="lab-spin" />
                    <span>Updating Status...</span>
                  </>
                ) : (
                  <span>Confirm {statusConfirmTest.isActive ? 'Deactivation' : 'Activation'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
