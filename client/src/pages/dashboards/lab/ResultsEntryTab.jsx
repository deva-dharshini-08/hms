/**
 * Laboratory Results Entry Workstation Tab
 * 
 * Parameterized clinical findings entry:
 * - Real-time critical threshold detection
 * - Reference range validation & flags (Normal, Low, High, Critical, Abnormal)
 * - Automated critical alert generation for physician
 * - Forwarding to clinical verification workstation
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Plus,
  Trash2,
  X,
  ShieldAlert,
  User,
  FlaskConical,
  Clock,
  Send,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';

/**
 * Pure helper to build initial parameter rows for an investigation
 * from previously entered results or the standardized catalog definition.
 */
function buildParametersForTest(test, catalogList = []) {
  if (!test) return [];

  // 1. If test already has entered/drafted results, map those
  if (Array.isArray(test.results) && test.results.length > 0) {
    return test.results.map((r) => ({
      parameter: r.parameter || '',
      result: r.result != null ? String(r.result) : '',
      unit: r.unit || '',
      referenceRange: r.referenceRange || '',
      flag: r.flag || 'Normal',
      method: r.method || '',
      minValue: r.minValue != null ? r.minValue : null,
      maxValue: r.maxValue != null ? r.maxValue : null,
      criticalLow: r.criticalLow != null ? r.criticalLow : null,
      criticalHigh: r.criticalHigh != null ? r.criticalHigh : null,
    }));
  }

  // 2. Try finding matching test definition in catalog to prefill parameters
  const matchedCatalog = catalogList.find((c) => {
    if (test.testCode && c.testCode && c.testCode.toUpperCase() === test.testCode.toUpperCase()) {
      return true;
    }
    if (test.testName && c.testName && c.testName.toLowerCase() === test.testName.toLowerCase()) {
      return true;
    }
    return false;
  });

  if (matchedCatalog && Array.isArray(matchedCatalog.parameters) && matchedCatalog.parameters.length > 0) {
    return matchedCatalog.parameters.map((p) => {
      let refRange = p.referenceRange || '';
      if (!refRange && (p.minValue != null || p.maxValue != null)) {
        refRange = `${p.minValue != null ? p.minValue : ''} - ${p.maxValue != null ? p.maxValue : ''}`.trim();
      }
      return {
        parameter: p.name || 'Parameter',
        result: '',
        unit: p.unit || '',
        referenceRange: refRange,
        flag: 'Normal',
        method: '',
        minValue: p.minValue != null ? p.minValue : null,
        maxValue: p.maxValue != null ? p.maxValue : null,
        criticalLow: p.criticalLow != null ? p.criticalLow : null,
        criticalHigh: p.criticalHigh != null ? p.criticalHigh : null,
      };
    });
  }

  // 3. Fallback: single default parameter row
  return [
    {
      parameter: test.testName || 'Primary Assay',
      result: '',
      unit: '',
      referenceRange: '',
      flag: 'Normal',
      method: '',
      minValue: null,
      maxValue: null,
      criticalLow: null,
      criticalHigh: null,
    },
  ];
}

export default function ResultsEntryTab({ activeTest, onNavigateTab }) {
  const [pendingTests, setPendingTests] = useState([]);
  const [catalogTests, setCatalogTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Active investigation selected for results entry
  const [selectedTest, setSelectedTest] = useState(activeTest || null);
  const [actionLoading, setActionLoading] = useState(false);

  // Form State
  const [parameters, setParameters] = useState([]);
  const [technicianNotes, setTechnicianNotes] = useState('');
  const [hasCriticalFlag, setHasCriticalFlag] = useState(false);

  // Concurrency and lifecycle guards
  const isMountedRef = useRef(true);
  const isFetchingRef = useRef(false);
  const catalogRef = useRef([]);

  const checkCriticalState = (paramsList) => {
    const critical = paramsList.some((p) => p.flag === 'Critical');
    setHasCriticalFlag(critical);
  };

  /**
   * Applies selection of a test and populates the entry form.
   * Completely decoupled from the fetch cycle using stable catalog reference.
   */
  const selectTest = useCallback((test, catalogOverride = null) => {
    if (!test) {
      setSelectedTest(null);
      setParameters([]);
      setTechnicianNotes('');
      setHasCriticalFlag(false);
      return;
    }

    const catalogs = catalogOverride || catalogRef.current;
    setSelectedTest(test);
    setTechnicianNotes(test.technicianNotes || '');

    const initialParams = buildParametersForTest(test, catalogs);
    setParameters(initialParams);
    checkCriticalState(initialParams);
  }, []);

  /**
   * Fetches the pending results queue and the test catalog in parallel.
   * Guaranteed to terminate loading and immune to dependency loop triggers.
   */
  const fetchPendingResults = useCallback(async (isManualRefresh = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);
    setFetchError(null);

    try {
      const [resPending, resCatalog] = await Promise.all([
        labService.getResultsPending(),
        labService.getTests(),
      ]);

      if (!isMountedRef.current) return;

      const rawPending = resPending?.data ?? resPending;
      const tests = Array.isArray(rawPending) ? rawPending : [];

      const rawCatalog = resCatalog?.data ?? resCatalog;
      const catalog = Array.isArray(rawCatalog) ? rawCatalog : [];

      catalogRef.current = catalog;
      setCatalogTests(catalog);
      setPendingTests(tests);

      // Determine appropriate selection
      setSelectedTest((prevSelected) => {
        let candidate = null;

        if (activeTest) {
          candidate = tests.find((t) => t._id === activeTest._id || t.requestId === activeTest.requestId) || activeTest;
        } else if (prevSelected) {
          candidate = tests.find((t) => t._id === prevSelected._id) || (tests.length > 0 ? tests[0] : null);
        } else if (tests.length > 0) {
          candidate = tests[0];
        }

        // Schedule form state initialization cleanly outside updater
        if (candidate) {
          setTimeout(() => {
            if (isMountedRef.current) {
              selectTest(candidate, catalog);
            }
          }, 0);
        }

        return candidate;
      });

      if (isManualRefresh) {
        setFeedback({
          type: 'success',
          message: `Queue refreshed (${tests.length} pending record${tests.length === 1 ? '' : 's'}).`,
        });
      }
    } catch (err) {
      console.error('Failed to load pending results:', err);
      if (isMountedRef.current) {
        const errorMsg =
          err?.response?.data?.message ||
          err?.message ||
          'Unable to load results entry queue. Please check server connectivity.';
        setFetchError(errorMsg);
        setFeedback({ type: 'error', message: errorMsg });
      }
    } finally {
      isFetchingRef.current = false;
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [activeTest, selectTest]);

  // Initial load on mount
  useEffect(() => {
    isMountedRef.current = true;
    fetchPendingResults();

    return () => {
      isMountedRef.current = false;
    };
  }, [fetchPendingResults]);

  // Handle activeTest prop changes from parent tabs
  useEffect(() => {
    if (activeTest) {
      selectTest(activeTest);
    }
  }, [activeTest, selectTest]);

  const handleParamChange = (index, field, val) => {
    const updated = [...parameters];
    updated[index] = { ...updated[index], [field]: val };

    // Real-time flag auto-detection if numeric result
    if (field === 'result') {
      const numVal = parseFloat(val);
      const paramDef = updated[index];

      if (!isNaN(numVal)) {
        let min = paramDef.minValue != null ? paramDef.minValue : null;
        let max = paramDef.maxValue != null ? paramDef.maxValue : null;

        // Parse min-max range string if min/max not explicitly provided
        if (min == null && max == null && paramDef.referenceRange) {
          const match = paramDef.referenceRange.match(/([0-9.]+)\s*-\s*([0-9.]+)/);
          if (match) {
            min = parseFloat(match[1]);
            max = parseFloat(match[2]);
          }
        }

        const critLow = paramDef.criticalLow != null ? paramDef.criticalLow : (min != null ? min * 0.5 : null);
        const critHigh = paramDef.criticalHigh != null ? paramDef.criticalHigh : (max != null ? max * 1.8 : null);

        if (critLow != null && numVal <= critLow) {
          updated[index].flag = 'Critical';
        } else if (critHigh != null && numVal >= critHigh) {
          updated[index].flag = 'Critical';
        } else if (min != null && numVal < min) {
          updated[index].flag = 'Low';
        } else if (max != null && numVal > max) {
          updated[index].flag = 'High';
        } else if (min != null || max != null) {
          updated[index].flag = 'Normal';
        }
      }
    }

    setParameters(updated);
    checkCriticalState(updated);
  };

  const handleAddParam = () => {
    const updated = [
      ...parameters,
      {
        parameter: '',
        result: '',
        unit: '',
        referenceRange: '',
        flag: 'Normal',
        method: '',
        minValue: null,
        maxValue: null,
        criticalLow: null,
        criticalHigh: null,
      },
    ];
    setParameters(updated);
  };

  const handleRemoveParam = (index) => {
    const updated = parameters.filter((_, idx) => idx !== index);
    setParameters(updated);
    checkCriticalState(updated);
  };

  const handleSubmitResults = async (e) => {
    e.preventDefault();
    if (!selectedTest) return;

    // Validate parameters
    const validParams = parameters.filter((p) => p.parameter && p.parameter.trim() && p.result && p.result.trim());
    if (validParams.length === 0) {
      setFeedback({ type: 'error', message: 'Please enter at least one complete parameter result.' });
      return;
    }

    setActionLoading(true);
    try {
      const res = await labService.enterResults({
        id: selectedTest._id,
        results: validParams,
        technicianNotes,
      });

      setFeedback({
        type: 'success',
        message: res.message || 'Results successfully recorded and forwarded to Verification.',
      });

      // Refresh queue after successful submission
      fetchPendingResults(false);

      // Forward to verification tab if caller callback is provided
      if (typeof onNavigateTab === 'function') {
        onNavigateTab('verification', res.data);
      }
    } catch (err) {
      console.error('Results entry error:', err);
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to record test results.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="lab-container">
      {/* ── Page Header ── */}
      <div className="lab-header">
        <div className="lab-header-left">
          <div className="lab-header-badge">
            <FileText size={13} />
            <span>DIAGNOSTIC RESULTS RECORDING</span>
          </div>
          <h1 className="lab-header-title">Results Entry Workstation</h1>
          <p className="lab-header-subtitle">
            Enter clinical parameter findings, verify against normal reference ranges, and flag critical alerts.
          </p>
        </div>
        <div className="lab-header-actions">
          </div>
      </div>

      {feedback && (
        <div className={`lab-alert lab-alert--${feedback.type}`} style={{ marginBottom: '1rem' }}>
          {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{feedback.message}</span>
          <button
            type="button"
            className="lab-alert-close"
            onClick={() => setFeedback(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── Dual Workspace Layout ── */}
      <div className="lab-grid-3col-aside">
        {/* Left Column: Pending Queue List */}
        <div className="lab-card lab-card--aside">
          <div className="lab-card__header">
            <div className="lab-card__title-group">
              <FileText size={16} className="lab-color-purple" />
              <h3 className="lab-card__title">Pending Results</h3>
              <span className="lab-count-badge">{pendingTests.length}</span>
            </div>
          </div>

          <div className="lab-card__body lab-card__body--flush">
            {loading ? (
              <div className="lab-loading-block" style={{ padding: '2.5rem 1rem' }}>
                <div className="lab-spinner" />
                <span>Loading queue...</span>
              </div>
            ) : fetchError ? (
              <div className="lab-empty-state" style={{ padding: '2rem 1rem' }}>
                <AlertTriangle size={32} style={{ color: '#ef4444', marginBottom: '0.5rem' }} />
                <p className="lab-empty-title" style={{ color: '#991b1b' }}>Failed to Load Queue</p>
                <p className="lab-empty-desc" style={{ color: '#64748b' }}>{fetchError}</p>
                <button
                  type="button"
                  className="lab-btn lab-btn--sm lab-btn--secondary"
                  onClick={() => fetchPendingResults(true)}
                  style={{ marginTop: '0.75rem' }}
                >
                  <RefreshCw size={13} />
                  <span>Retry</span>
                </button>
              </div>
            ) : pendingTests.length === 0 ? (
              <div className="lab-empty-state" style={{ padding: '2rem 1rem' }}>
                <CheckCircle2 size={32} className="lab-empty-icon lab-color-green" />
                <p className="lab-empty-title">No Pending Results</p>
                <p className="lab-empty-desc">No pending results available.</p>
              </div>
            ) : (
              <div className="lab-queue-list">
                {pendingTests.map((t) => {
                  const isSelected = selectedTest?._id === t._id;
                  const patientFullName = t.patient
                    ? `${t.patient.firstName || ''} ${t.patient.lastName || ''}`.trim()
                    : 'Direct Patient';
                  const patientIdentifier =
                    t.patient?.patientId ||
                    (t.patient?._id ? String(t.patient._id).slice(-6) : 'N/A');

                  return (
                    <div
                      key={t._id}
                      className={`lab-queue-item ${isSelected ? 'lab-queue-item--active' : ''}`}
                      onClick={() => selectTest(t)}
                    >
                      <div className="lab-queue-item__top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span className="lab-code-chip">{t.requestId || 'REQ'}</span>
                          <span className="lab-sub-text" style={{ fontSize: '0.72rem', background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                            {t.sampleId || 'Specimen Pending'}
                          </span>
                        </div>
                        <span className={`lab-priority-pill lab-priority-pill--${(t.priority || 'Routine').toLowerCase()}`}>
                          {t.priority || 'Routine'}
                        </span>
                      </div>

                      <div className="lab-queue-item__name">{t.testName}</div>

                      <div className="lab-queue-item__meta" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: '0.78rem' }}>
                          <span style={{ fontWeight: 600, color: '#334155' }}>{patientFullName}</span>
                          <span className="lab-sub-text" style={{ fontSize: '0.72rem' }}>ID: {patientIdentifier}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                          <span className="lab-status-badge lab-status-badge--blue" style={{ fontSize: '0.68rem', padding: '2px 6px' }}>
                            {t.status || 'Result Pending'}
                          </span>
                          {t.specimenType && (
                            <span className="lab-sub-text" style={{ fontSize: '0.7rem' }}>
                              {t.specimenType}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Parameter Entry Form */}
        <div className="lab-card lab-card--main">
          {selectedTest ? (
            <form onSubmit={handleSubmitResults}>
              <div className="lab-card__header">
                <div>
                  <div className="lab-header-badge">RECORDING RESULTS FOR</div>
                  <h2 className="lab-card__title" style={{ fontSize: '1.25rem' }}>
                    {selectedTest.testName}
                  </h2>
                  <div className="lab-card__subtext" style={{ marginTop: '0.35rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                    <span>
                      <strong>Patient:</strong>{' '}
                      {selectedTest.patient
                        ? `${selectedTest.patient.firstName || ''} ${selectedTest.patient.lastName || ''}`.trim()
                        : 'Direct Patient'}{' '}
                      ({selectedTest.patient?.patientId || (selectedTest.patient?._id ? String(selectedTest.patient._id).slice(-6) : 'N/A')})
                    </span>
                    <span>|</span>
                    <span><strong>Request ID:</strong> {selectedTest.requestId || 'N/A'}</span>
                    <span>|</span>
                    <span><strong>Sample ID:</strong> {selectedTest.sampleId || 'N/A'}</span>
                    <span>|</span>
                    <span><strong>Priority:</strong> {selectedTest.priority || 'Routine'}</span>
                    <span>|</span>
                    <span><strong>Status:</strong> {selectedTest.status || 'Processing Completed'}</span>
                  </div>
                </div>
              </div>

              <div className="lab-card__body">
                {/* Critical Value Alert Banner */}
                {hasCriticalFlag && (
                  <div className="lab-alert lab-alert--critical" style={{ marginBottom: '1.25rem' }}>
                    <ShieldAlert size={20} />
                    <div>
                      <strong>CRITICAL VALUE DETECTED:</strong> One or more parameters are flagged as Critical.
                      Upon saving, this finding will immediately alert the ordering physician.
                    </div>
                  </div>
                )}

                {/* Parameters Table */}
                <div className="lab-table-wrap">
                  <table className="lab-table">
                    <thead>
                      <tr>
                        <th style={{ width: '28%' }}>Parameter *</th>
                        <th style={{ width: '20%' }}>Result Value *</th>
                        <th style={{ width: '12%' }}>Unit</th>
                        <th style={{ width: '20%' }}>Reference Range</th>
                        <th style={{ width: '15%' }}>Clinical Flag</th>
                        <th className="lab-col-right" style={{ width: '5%' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {parameters.map((p, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              type="text"
                              className="lab-input lab-input--sm"
                              placeholder="Parameter"
                              value={p.parameter}
                              onChange={(e) => handleParamChange(idx, 'parameter', e.target.value)}
                              required
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className={`lab-input lab-input--sm ${p.flag === 'Critical' ? 'lab-input--critical' : p.flag === 'High' || p.flag === 'Low' ? 'lab-input--abnormal' : ''}`}
                              placeholder="e.g. 14.2"
                              value={p.result}
                              onChange={(e) => handleParamChange(idx, 'result', e.target.value)}
                              required
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="lab-input lab-input--sm"
                              placeholder="Unit"
                              value={p.unit}
                              onChange={(e) => handleParamChange(idx, 'unit', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="lab-input lab-input--sm"
                              placeholder="Ref Range"
                              value={p.referenceRange}
                              onChange={(e) => handleParamChange(idx, 'referenceRange', e.target.value)}
                            />
                          </td>
                          <td>
                            <select
                              className={`lab-select lab-select--sm lab-flag-select--${p.flag.toLowerCase()}`}
                              value={p.flag}
                              onChange={(e) => handleParamChange(idx, 'flag', e.target.value)}
                            >
                              <option value="Normal">Normal</option>
                              <option value="Low">Low</option>
                              <option value="High">High</option>
                              <option value="Critical">Critical</option>
                              <option value="Abnormal">Abnormal</option>
                            </select>
                          </td>
                          <td className="lab-col-right">
                            {parameters.length > 1 && (
                              <button
                                type="button"
                                className="lab-action-btn lab-action-btn--danger"
                                onClick={() => handleRemoveParam(idx)}
                                title="Remove parameter row"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-start' }}>
                  <button
                    type="button"
                    className="lab-btn lab-btn--xs lab-btn--secondary"
                    onClick={handleAddParam}
                  >
                    <Plus size={13} />
                    <span>Add Parameter Row</span>
                  </button>
                </div>

                {/* Technician Notes */}
                <div className="lab-form-group" style={{ marginTop: '1.25rem' }}>
                  <label className="lab-form-label">Technician Laboratory Notes / Smear Observations</label>
                  <textarea
                    className="lab-textarea"
                    rows={3}
                    placeholder="e.g. Analyzed on automated hematology counter. Smear examined under oil immersion; platelets confirmed in clusters..."
                    value={technicianNotes}
                    onChange={(e) => setTechnicianNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="lab-card__footer">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span className="lab-sub-text">Status will advance to:</span>
                  <span className="lab-status-badge lab-status-badge--purple">Awaiting Verification</span>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button
                    type="submit"
                    className={`lab-btn ${hasCriticalFlag ? 'lab-btn--danger' : 'lab-btn--primary'}`}
                    disabled={actionLoading}
                  >
                    <CheckCircle2 size={16} />
                    <span>{hasCriticalFlag ? 'Save with STAT Critical Flag' : 'Save & Forward to Verification'}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="lab-empty-state" style={{ padding: '4rem 2rem' }}>
              <FileText size={48} className="lab-empty-icon" />
              <p className="lab-empty-title">Select an Investigation</p>
              <p className="lab-empty-desc">Choose a test from the pending queue on the left to record its parameter findings.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
