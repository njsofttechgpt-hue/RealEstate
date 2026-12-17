import React, { useEffect, useMemo, useState } from 'react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import { ReportDateField, displayReportDate, reportDateToIso, todayReportIso } from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getExecutiveDetails, getSaleAgentCommissionStatement } from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';

export const menuId = 10;
const text = value => value == null ? '' : String(value);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const amount = value => Number(text(value).replace(/[₹,\s]/g, '')) || 0;
const cash = value => amount(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const columns = [
  { key: 'TDATE', label: 'Date', format: 'date' }, { key: 'CUST_DETAILS', label: 'Customer Name' }, { key: 'PLOT_DETAILS', label: 'Plot No.' },
  { key: 'REC_NO', label: 'Rec. No.' }, { key: 'PERC', label: 'Per', format: 'money' }, { key: 'CR', label: 'Paid Amt.', format: 'money' },
  { key: 'BV_AMT', label: 'BV Amt.', format: 'money' }, { key: 'PAY_AMT', label: 'Amount', format: 'money' }, { key: 'TDS', label: 'TDS', format: 'money' },
  { key: 'PROCC', label: 'Oth', format: 'money' }, { key: 'NET_AMT', label: 'Net Total', format: 'money' }
];

export default function SaleagentcommissionPage({ companySelection, menuList = [] }) {
  const cp = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const [executives, setExecutives] = useState([]), [memberCode, setMemberCode] = useState('0'), [loadingList, setLoadingList] = useState(false);
  const [fdate, setFdate] = useState(todayReportIso), [tdate, setTdate] = useState(todayReportIso);
  const [report, setReport] = useState(null), [loading, setLoading] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!cp || !permission.canView) return;
    const controller = new AbortController(); setExecutives([]); setError(''); setLoadingList(true);
    getExecutiveDetails(cp, controller.signal).then(data => {
      if (!controller.signal.aborted) setExecutives(Array.isArray(data) ? data : []);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load executive list.'); })
      .finally(() => { if (!controller.signal.aborted) setLoadingList(false); });
    return () => controller.abort();
  }, [cp, permission.canView]);
  const executiveOptions = useMemo(() => toExecutiveOptions(executives, 'Select Executive'), [executives]);
  const executive = (report?.tables?.[0] || [])[0] || {};
  const rows = report?.tables?.[1] || [];
  const totals = rows.reduce((result, row) => ({ CR: result.CR + amount(row.CR), BV_AMT: result.BV_AMT + amount(row.BV_AMT), PAY_AMT: result.PAY_AMT + amount(row.PAY_AMT), TDS: result.TDS + amount(row.TDS), PROCC: result.PROCC + amount(row.PROCC), NET_AMT: result.NET_AMT + amount(row.NET_AMT) }), { CR: 0, BV_AMT: 0, PAY_AMT: 0, TDS: 0, PROCC: 0, NET_AMT: 0 });
  async function searchReport(event) {
    event.preventDefault();
    const from = reportDateToIso(fdate), to = reportDateToIso(tdate);
    if (!memberCode || memberCode === '0') { setError('Please select executive.'); setReport(null); return; }
    if (!from || !to || from > to) { setError('Enter valid From and To dates. To Date must be on or after From Date.'); return; }
    setLoading(true); setError('');
    try { const data = await getSaleAgentCommissionStatement(cp, memberCode, from, to); if (!Array.isArray(data.tables) || data.tables.length < 6) throw new Error('Executive payment report data is incomplete.'); setReport({ ...data, tables: data.tables.map(table => (table || []).map(norm)) }); }
    catch (reason) { setError(reason.message || 'Unable to load commission statement.'); setReport(null); }
    finally { setLoading(false); }
  }
  const company = text(report?.companyDetails?.[0]?.FULL_NAME), address = text(report?.companyAddress);
  const advance = amount(report?.tables?.[2]?.[0]?.AMT), businessLeft = amount(Object.values(report?.tables?.[3]?.[0] || {})[0]), businessRight = amount(Object.values(report?.tables?.[4]?.[0] || {})[0]), penalty = amount(report?.tables?.[5]?.[0]?.AMT), balance = totals.NET_AMT - advance - penalty;
  if (!cp || !permission.canView) return <div className="page-content"><div className="alert alert-warning">{!cp ? 'Select a company to view Sale Agent Commission.' : 'You do not have permission to view Sale Agent Commission.'}</div></div>;
  return <div className="page-content"><div className="container-fluid">
    <section className="card"><div className="card-header"><h5 className="card-title mb-0">Sale Agent Commission</h5></div><form className="card-body" onSubmit={searchReport}><div className="row g-2 align-items-end">
      <div className="col-lg-4"><SearchableSelect id="sale-agent-executive" label="Executive" options={executiveOptions} value={memberCode} onChange={setMemberCode} disabled={loadingList}/>{loadingList && <small className="text-muted">Loading executives...</small>}</div>
      <div className="col-6 col-lg-2"><ReportDateField label="From Date" value={fdate} onChange={setFdate}/></div><div className="col-6 col-lg-2"><ReportDateField label="To Date" value={tdate} onChange={setTdate}/></div>
      <div className="col-lg-2"><button className="btn btn-primary btn-sm w-100" type="submit" disabled={loading}>{loading ? <span className="spinner-border spinner-border-sm me-2"/> : <i className="ri-search-line me-1"/>}{loading ? 'Loading...' : 'Search'}</button></div>
    </div></form></section>
    {error && <div className="alert alert-danger py-2">{error}</div>}
    {!loadingList && !error && executives.length === 0 && <div className="alert alert-warning py-2">No executives were returned.</div>}
    {report && <ExecutiveReportTable title="Sale Agent Commission" company={company} address={address} subtitle={`Executive Commission statement Date from ${displayReportDate(fdate)} To ${displayReportDate(tdate)}`} columns={columns} rows={rows} loading={loading} totals={totals} summary={<>
      <div className="row g-2 mb-3"><div className="col-md-4"><div className="border rounded p-2"><b>Executive Name:</b> {text(executive.MEMB_NAME)}<div><b>Contact No.:</b> {text(executive.MOBILE_NO)}</div></div></div><div className="col-md-4"><div className="border rounded p-2"><b>PAN No.:</b> {text(executive.PANNO_FORMNO)}</div></div><div className="col-md-4"><div className="border rounded p-2"><b>Balance:</b> ₹ {cash(balance)}<div><b>Advance:</b> ₹ {cash(advance)}{penalty > 0 && <> &nbsp; <b>Penalty:</b> ₹ {cash(penalty)}</>}</div></div></div></div>
      <div className="row g-2 mb-3"><div className="col-md-6"><div className="alert alert-danger mb-0">A Group (BV Amount): <b>{cash(businessLeft)}</b></div></div><div className="col-md-6"><div className="alert alert-danger mb-0">B Group (BV Amount): <b>{cash(businessRight)}</b></div></div></div>
    </>}/>}
  </div></div>;
}
