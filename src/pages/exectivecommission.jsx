import React, { useMemo, useState } from 'react';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import { ReportDateField, displayReportDate, reportDateToIso, todayReportIso } from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getExecutiveCommissionStatement } from '../services/sacchidanandApi.js';

export const menuId = 5;
const text = value => value == null ? '' : String(value);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const amount = value => Number(text(value).replace(/[₹,\s]/g, '')) || 0;

export default function ExectivecommissionPage({ companySelection, menuList = [] }) {
  const cp = text(companySelection?.selected?.code), permission = getPagePermission(menuList, menuId);
  const [fdate, setFdate] = useState(todayReportIso), [tdate, setTdate] = useState(todayReportIso);
  const [report, setReport] = useState(null), [loading, setLoading] = useState(false), [error, setError] = useState('');
  async function load(event) {
    event?.preventDefault();
    const from = reportDateToIso(fdate), to = reportDateToIso(tdate);
    if (!from || !to || from > to) { setError('Enter valid From and To dates. To Date must be on or after From Date.'); return; }
    setLoading(true); setError('');
    try { const data = await getExecutiveCommissionStatement(cp, from, to); if (!Array.isArray(data.rows) || !Array.isArray(data.columns)) throw new Error('Executive commission report data was not returned.'); setReport({ rows: data.rows.map(norm), columns: data.columns.map(key => text(key).toUpperCase()), company: (data.companyDetails || []).map(norm)[0] || {}, address: text(data.companyAddress) }); }
    catch (reason) { setError(reason.message || 'Unable to load Executive Commission.'); setReport(null); }
    finally { setLoading(false); }
  }
  const columns = useMemo(() => {
    const keys = report?.columns || Object.keys(report?.rows?.[0] || {});
    return keys.map(key => ({ key, label: key.replace(/_/g, ' '), format: /^(COMMISSION|TDS|OTH|TOTAL|ADVANCE|PENALTY|BALANCE)$/i.test(key) ? 'money' : undefined }));
  }, [report]);
  const totals = useMemo(() => {
    if (!report?.rows?.length || !columns.length) return null;
    const sumKeys = ['COMMISSION', 'TDS', 'OTH', 'TOTAL', 'ADVANCE', 'PENALTY', 'BALANCE'];
    return Object.fromEntries(columns.filter(column => sumKeys.includes(column.key)).map(column => [column.key, report.rows.reduce((sum, row) => sum + amount(row[column.key]), 0)]));
  }, [report, columns]);
  if (!cp || !permission.canView) return <div className="page-content"><div className="alert alert-warning">{!cp ? 'Select a company to view Executive Commission.' : 'You do not have permission to view Executive Commission.'}</div></div>;
  return <div className="page-content"><div className="container-fluid">
    <section className="card"><div className="card-header"><h5 className="card-title mb-0">Executive Commission</h5></div><form className="card-body" onSubmit={load}><div className="row g-2 align-items-end"><div className="col-6 col-lg-3"><ReportDateField label="From Date" value={fdate} onChange={setFdate}/></div><div className="col-6 col-lg-3"><ReportDateField label="To Date" value={tdate} onChange={setTdate}/></div><div className="col-lg-2"><button className="btn btn-primary btn-sm w-100" type="submit" disabled={loading}>{loading ? <span className="spinner-border spinner-border-sm me-2"/> : <i className="ri-search-line me-1"/>}{loading ? 'Loading...' : 'Search'}</button></div></div></form></section>
    {error && <div className="alert alert-danger py-2">{error}</div>}
    {report && <ExecutiveReportTable title="Executive Commission" company={text(report.company.FULL_NAME)} address={report.address} subtitle={`Executive Commission Statement ${displayReportDate(fdate)} to ${displayReportDate(tdate)}`} columns={columns} rows={report.rows} loading={loading} totals={totals} emptyText="No data found."/>}
  </div></div>;
}
