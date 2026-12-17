import React, { useEffect, useMemo, useState } from 'react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getSaleAgentCommission2Details, getSaleAgentCommission2PageData } from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';

export const menuId = 25;
const text = value => value == null ? '' : String(value);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const amount = value => Number(text(value).replace(/[₹,\s]/g, '')) || 0;
const columns = [
  { key: 'TOKEN_DATE', label: 'Token Date' }, { key: 'NAME_DTL', label: 'Customer Name' }, { key: 'PLOT_NO', label: 'P/F No.' },
  { key: 'AREA_SQ_FT', label: 'Area', format: 'money' }, { key: 'TOTAL_COST', label: 'Cost', format: 'money' },
  { key: 'PERC', label: 'Sale Per(%)', format: 'money' }, { key: 'PERC_AMT', label: 'Sale Amt', format: 'money' }, { key: 'SQ_FT_RS', label: 'Sq.ft (Rs)', format: 'money' },
  { key: 'REC_AMT', label: 'Rec. Amt.', format: 'money' }, { key: 'COMMISSION', label: 'Earn Commission', format: 'money' }, { key: 'BALANCE', label: 'Balance', format: 'money' }
];

export default function Saleagentcommission2Page({ companySelection, menuList = [] }) {
  const cp = text(companySelection?.selected?.code), permission = getPagePermission(menuList, menuId);
  const [executives, setExecutives] = useState([]), [memberCode, setMemberCode] = useState('0'), [report, setReport] = useState(null);
  const [loadingList, setLoadingList] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!cp || !permission.canView) return;
    const controller = new AbortController(); setLoadingList(true);
    getSaleAgentCommission2PageData(cp, controller.signal).then(data => { if (!controller.signal.aborted) setExecutives((data.executives || []).map(norm)); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load executives.'); })
      .finally(() => { if (!controller.signal.aborted) setLoadingList(false); });
    return () => controller.abort();
  }, [cp, permission.canView]);
  const options = useMemo(() => toExecutiveOptions(executives, 'Select Executive'), [executives]);
  useEffect(() => {
    if (!cp || !permission.canView || !memberCode || memberCode === '0') { setReport(null); return; }
    const controller = new AbortController(); setLoading(true); setError('');
    getSaleAgentCommission2Details(cp, memberCode, controller.signal).then(data => {
      if (!controller.signal.aborted) setReport({ rows: (data.details || []).map(norm), executive: (data.executiveDetails || []).map(norm)[0] || {}, company: (data.companyDetails || []).map(norm)[0] || {}, address: text(data.companyAddress) });
    }).catch(reason => { if (!controller.signal.aborted) { setError(reason.message || 'Unable to load executive plot commission.'); setReport(null); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cp, memberCode, permission.canView]);
  const rows = report?.rows || [];
  const totals = rows.reduce((result, row) => ({ REC_AMT: result.REC_AMT + amount(row.REC_AMT), COMMISSION: result.COMMISSION + amount(row.COMMISSION), BALANCE: result.BALANCE + amount(row.BALANCE) }), { REC_AMT: 0, COMMISSION: 0, BALANCE: 0 });
  if (!cp || !permission.canView) return <div className="page-content"><div className="alert alert-warning">{!cp ? 'Select a company to view Sale Agent Commission 2.' : 'You do not have permission to view Sale Agent Commission 2.'}</div></div>;
  return <div className="page-content"><div className="container-fluid">
    <section className="card"><div className="card-header"><h5 className="card-title mb-0">Sale Agent Commission 2</h5></div><div className="card-body"><div className="row justify-content-center"><div className="col-lg-5"><SearchableSelect id="sale-agent-plot-executive" label="Executive" options={options} value={memberCode} onChange={setMemberCode} disabled={loadingList}/></div></div></div></section>
    {error && <div className="alert alert-danger py-2">{error}</div>}
    {report && <ExecutiveReportTable title="Sale Agent Commission 2" company={text(report.company.FULL_NAME)} address={report.address} columns={columns} rows={rows} loading={loading} totals={totals} summary={<div className="row g-2 mb-3"><div className="col-md-4"><div className="border rounded p-2"><b>Executive Name:</b> {text(report.executive.USERDTL || report.executive.MEMB_NAME)}</div></div><div className="col-md-4"><div className="border rounded p-2"><b>Contact No.:</b> {text(report.executive.MOBILE_NO)}</div></div><div className="col-md-4"><div className="border rounded p-2"><b>PAN No.:</b> {text(report.executive.PANNO_FORMNO)}</div></div></div>}/>}
  </div></div>;
}
