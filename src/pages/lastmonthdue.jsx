import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ReportTable from '../components/ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getLastMonthDuePageData, getLastMonthDueReport } from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';

export const menuId = 49;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const amount = value => { const number = Number(text(value).replace(/[₹,\s]/g, '')); return Number.isFinite(number) ? number : 0; };
const lastMonthRange = () => {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = new Date(now.getFullYear(), now.getMonth(), 0);
  const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { fromDate: iso(first), toDate: iso(last) };
};
const styles = `.last-month-due-page .card{border:1px solid var(--bs-border-color,#e9ebec);border-radius:7px}.last-month-due-page .card-header{background:var(--vz-card-bg,var(--bs-body-bg,#fff))}.last-month-due-page .form-label{font-size:12px;font-weight:500;margin-bottom:4px}.last-month-due-page .due-stat{border:1px solid #e8ebf0;border-radius:8px;padding:12px 15px;background:var(--vz-card-bg,#fff)}.last-month-due-page .due-stat strong{font-size:19px;display:block}`;

export default function LastmonthduePage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const companyName = text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName || companySelection?.selected?.label || companySelection?.selected?.name);
  const permission = getPagePermission(menuList, menuId);
  const [executives, setExecutives] = useState([]);
  const [memberCode, setMemberCode] = useState('');
  const [dates, setDates] = useState(lastMonthRange);
  const [rows, setRows] = useState([]);
  const [projectName, setProjectName] = useState('');
  const [loadingPage, setLoadingPage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    setRows([]); setExecutives([]); setMemberCode(''); setHasSearched(false); setError(''); setDates(lastMonthRange());
    if (!cpCode || !permission.canView) return;
    const controller = new AbortController();
    setLoadingPage(true);
    getLastMonthDuePageData(cpCode, controller.signal).then(data => {
      if (!controller.signal.aborted) setExecutives((data.executives || []).map(normalize));
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load executives.'); })
      .finally(() => { if (!controller.signal.aborted) setLoadingPage(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView]);

  const options = useMemo(() => toExecutiveOptions(executives, 'Select Executive').filter(option => String(option.value) !== '0'), [executives]);
  const dueCount = rows.filter(row => amount(row.LAST_MONTH_PAID_EMI) <= 0).length;
  const received = rows.length - dueCount;
  const columns = useMemo(() => [
    { label: 'No.', key: 'SRNOXT' }, { label: 'Name', key: 'CUST_DETAILS' }, { label: 'Plot No.', key: 'PLOT_DETAILS' },
    { label: 'EMI Amount', key: 'EMI_AMOUNT' }, { label: 'Last Month Paid', key: 'LAST_MONTH_PAID_EMI' }, { label: 'Contact No.', key: 'MOBILE_NO' }
  ], []);

  async function search(event) {
    event?.preventDefault();
    if (!memberCode) return setError('Please select an executive.');
    if (!dates.fromDate || !dates.toDate || dates.fromDate > dates.toDate) return setError('Select a valid date range.');
    setLoading(true); setError(''); setHasSearched(true);
    try {
      const report = await getLastMonthDueReport(cpCode, memberCode, dates.fromDate, dates.toDate);
      setRows((report.rows || []).map(normalize)); setProjectName(text(report.projectName));
    } catch (reason) { setRows([]); setProjectName(''); setError(reason.message || 'Unable to load last month due details.'); }
    finally { setLoading(false); }
  }

  return <div className="page-content last-month-due-page"><style>{styles}</style><div className="container-fluid">
    <div className="d-flex align-items-center mb-3"><div><h4 className="mb-1">Last Month Due</h4><p className="text-muted mb-0">Review executive-wise EMI collections for the selected period.</p></div></div>
    {!cpCode && <div className="alert alert-warning">Select a company to view last month due.</div>}{cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Last Month Due.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {cpCode && permission.canView && <>
      <section className="card mb-3"><div className="card-body"><form className="row align-items-end g-3" onSubmit={search}>
        <div className="col-12 col-md-4"><label className="form-label" htmlFor="last-due-executive">Executive</label><select id="last-due-executive" className="form-select form-select-sm" value={memberCode} onChange={event => setMemberCode(event.target.value)} disabled={loadingPage || loading}><option value="">Select Executive</option>{options.map(option => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}</select></div>
        <div className="col-6 col-md-3"><label className="form-label" htmlFor="last-due-from">From Date</label><input id="last-due-from" type="date" className="form-control form-control-sm" value={dates.fromDate} onChange={event => setDates(current => ({ ...current, fromDate: event.target.value }))} disabled={loading}/></div>
        <div className="col-6 col-md-3"><label className="form-label" htmlFor="last-due-to">To Date</label><input id="last-due-to" type="date" className="form-control form-control-sm" value={dates.toDate} onChange={event => setDates(current => ({ ...current, toDate: event.target.value }))} disabled={loading}/></div>
        <div className="col-12 col-md-2 d-grid"><button type="submit" className="btn btn-primary btn-sm" disabled={loading || loadingPage}>{loading ? 'Loading…' : <><i className="ri-search-line me-1"/>Search</>}</button></div>
      </form></div></section>
      {hasSearched && <><div className="row g-2 mb-3"><div className="col-6 col-lg-3"><div className="due-stat"><small className="text-muted">Customers</small><strong>{rows.length}</strong></div></div><div className="col-6 col-lg-3"><div className="due-stat"><small className="text-muted">Paid</small><strong className="text-success">{received}</strong></div></div><div className="col-6 col-lg-3"><div className="due-stat"><small className="text-muted">Not Paid</small><strong className="text-danger">{dueCount}</strong></div></div><div className="col-6 col-lg-3"><div className="due-stat"><small className="text-muted">Project</small><strong className="fs-6 text-truncate" title={projectName}>{projectName || '—'}</strong></div></div></div><ReportTable title="Last Month Due" rows={rows} columns={columns} loading={loading} emptyText="No due records found for this executive and period." companyName={companyName}/></>}
    </>}
  </div></div>;
}
