import React, { useEffect, useMemo, useState } from 'react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import { ReportDateField, displayReportDate, reportDateToIso, todayReportIso } from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getExecutiveAdvancePageData, getExecutiveAdvanceReport } from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';

export const menuId = 62;
const text = value => value == null ? '' : String(value);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const amount = value => Number(text(value).replace(/[₹,\s]/g, '')) || 0;
const columns = [
  { key: 'SRNOXT', label: 'Sr/No' }, { key: 'ADV_DATE', label: 'Advance Date', format: 'date' }, { key: 'USERNAME', label: 'Username' },
  { key: 'MEMB_NAME', label: 'Name' }, { key: 'MOBILE_NO', label: 'Mobile No' }, { key: 'TRANS_TYPE', label: 'Type' },
  { key: 'REMARK', label: 'Remark' }, { key: 'DR', label: 'Advance', format: 'money' }
];

export default function ExecutiveadvancedetailsPage({ companySelection, menuList = [] }) {
  const cp = text(companySelection?.selected?.code), permission = getPagePermission(menuList, menuId);
  const [executives, setExecutives] = useState([]), [memberCode, setMemberCode] = useState('0');
  const [fdate, setFdate] = useState(todayReportIso), [tdate, setTdate] = useState(todayReportIso);
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!cp || !permission.canView) return;
    const controller = new AbortController();
    getExecutiveAdvancePageData(cp, controller.signal).then(data => { if (!controller.signal.aborted) setExecutives((data.executives || []).map(norm)); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load executive list.'); });
    return () => controller.abort();
  }, [cp, permission.canView]);
  const options = useMemo(() => toExecutiveOptions(executives, 'All Executive'), [executives]);
  async function load(event) {
    event?.preventDefault();
    const from = reportDateToIso(fdate), to = reportDateToIso(tdate);
    if (!from || !to || from > to) { setError('Enter valid From and To dates. To Date must be on or after From Date.'); return; }
    setLoading(true); setError('');
    try { const data = await getExecutiveAdvanceReport(cp, from, to, memberCode); if (!Array.isArray(data)) throw new Error('Executive advance report data was not returned.'); setRows(data.map(norm)); }
    catch (reason) { setError(reason.message || 'Unable to load Executive Advance Details.'); setRows([]); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (cp && permission.canView) load(); }, [cp, permission.canView]);
  const total = rows.reduce((sum, row) => sum + amount(row.DR), 0);
  const totals = { DR: total };
  if (!cp || !permission.canView) return <div className="page-content"><div className="alert alert-warning">{!cp ? 'Select a company to view Executive Advance Details.' : 'You do not have permission to view Executive Advance Details.'}</div></div>;
  return <div className="page-content"><div className="container-fluid">
    <section className="card"><div className="card-header"><h5 className="card-title mb-0">Executive Advance Details</h5></div><form className="card-body" onSubmit={load}><div className="row g-2 align-items-end">
      <div className="col-lg-4"><SearchableSelect id="executive-advance-member" label="Executive" options={options} value={memberCode} onChange={setMemberCode}/></div>
      <div className="col-6 col-lg-2"><ReportDateField label="From Date" value={fdate} onChange={setFdate}/></div><div className="col-6 col-lg-2"><ReportDateField label="To Date" value={tdate} onChange={setTdate}/></div>
      <div className="col-lg-2"><button className="btn btn-primary btn-sm w-100" type="submit" disabled={loading}>{loading ? <span className="spinner-border spinner-border-sm me-2"/> : <i className="ri-search-line me-1"/>}{loading ? 'Loading...' : 'Search'}</button></div>
    </div></form></section>
    {error && <div className="alert alert-danger py-2">{error}</div>}
    <ExecutiveReportTable title="Executive Advance Details" company={text(companySelection?.selected?.name || companySelection?.selected?.label)} subtitle={`Advance Report from ${displayReportDate(fdate)} to ${displayReportDate(tdate)}`} columns={columns} rows={rows} loading={loading} totals={totals}/>
  </div></div>;
}
