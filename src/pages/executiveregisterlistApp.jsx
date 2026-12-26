import React, { useEffect, useMemo, useState } from 'react';
import PageHeading from '../components/PageHeading.jsx';
import ReportTable from '../components/ReportTable.jsx';
import { ReportDateField } from '../components/ReportDateField.jsx';
import { getExecutiveRegisterReport, updateExecutiveRegisterStatus } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import { useToastState } from '../utils/toastState.js';

export const menuId = 0;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const formatDate = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const slash = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  return slash ? `${slash[1].padStart(2,'0')}/${slash[2].padStart(2,'0')}/${slash[3]}` : raw || '-';
};
function findPermission(items) {
  let result = { canView: false, canEdit: false };
  const visit = rows => { for (const item of rows || []) { const page = text(item.page || item.Page).toLowerCase().replace(/app$/, ''); const url = text(item.url || item.Url).toLowerCase().split('?')[0].replace(/\/+$/, ''); if (page === 'executiveregisterlist' || url.endsWith('/executiveregisterlist')) { if (text(item.canView || item.CanView).toUpperCase() === 'Y') { result.canView = true; result.canEdit ||= text(item.canEdit || item.CanEdit).toUpperCase() === 'Y'; } } visit(item.submenuItems || item.SubmenuItems); } };
  visit(items); return result;
}

function DetailModal({ row, onClose }) {
  if (!row) return null;
  const fields = [
    ['Applicant Name','MEMB_NAME'],['Mobile Number','MOBILE_NO'],['Date of Birth','DOB'],['PIN Code','PINCODE'],['State','STATE'],['City','CITY'],['Area','AREA'],['Address','ADDRESS'],
    ['Account Holder Name','ACCOUNT_NAME'],['Bank Account Number','BANKAC'],['IFSC Code','IFSC'],['Bank Name','BANK_NAME'],['Bank Branch','BANK_BRANCH'],['PAN Card Number','PAN_CARD_NO'],['Aadhaar Number','AADHAR_CARD_NO'],['Nominee Name','NOMINEE_NAME'],
    ['Nominee Relation','NOMINEE_RELATION'],['Nominee Age','NOMINEE_AGE'],['Submitted By Executive','EXECUTIVE_NAME'],['Executive Mobile','EXECUTIVE_MOBILE_NO'],['Executive Username','EXECUTIVE_USERNAME']
  ];
  return <><div className="modal-backdrop fade show" onClick={onClose}/><div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Executive registration details"><div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable"><div className="modal-content"><div className="modal-header bg-light"><h5 className="modal-title"><i className="ri-user-line me-2"/>Complete Executive Registration Details</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose}/></div><div className="modal-body"><div className="row g-2">{fields.map(([label,key]) => <div className="col-12 col-md-6 col-xl-3" key={key}><div className="border rounded p-2 h-100"><small className="text-muted d-block">{label}</small><strong>{text(row[key]) || '-'}</strong></div></div>)}</div></div><div className="modal-footer"><button type="button" className="btn btn-light" onClick={onClose}>Close</button></div></div></div></div></>;
}

export default function ExecutiveregisterlistApp({ menuList = [] }) {
  const permission = findPermission(menuList);
  const [status, setStatus] = useState('N');
  const [dateMode, setDateMode] = useState('ALL');
  const [fromDate, setFromDate] = useState(today());
  const [toDate, setToDate] = useState(today());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [detail, setDetail] = useState(null);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [refresh, setRefresh] = useState(0);

  async function load() {
    if (!permission.canView) return;
    setLoading(true); setError('');
    try {
      const fdate = dateMode === 'RANGE' ? fromDate : '';
      const tdate = dateMode === 'RANGE' ? toDate : '';
      if (fdate && tdate && fdate > tdate) throw new Error('From Date cannot be greater than To Date');
      const result = await getExecutiveRegisterReport(fdate, tdate, status);
      setRows((Array.isArray(result) ? result : []).map(normalize));
    } catch (requestError) { setRows([]); setError(requestError.message || 'Unable to load executive registration records.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [permission.canView, refresh]);

  async function changeStatus(row, decision) {
    if (!permission.canEdit) return;
    if (!await confirmAction(decision === 'Y' ? 'Confirm this executive registration?' : 'Reject this executive registration?', { confirmButtonText: decision === 'Y' ? 'Yes, Confirm' : 'Yes, Reject' })) return;
    setBusy(text(row.SRNO)); setError(''); setNotice('');
    const closeLoading = showLoadingAlert(decision === 'Y' ? 'Confirming registration...' : 'Rejecting registration...');
    try { const result = await updateExecutiveRegisterStatus(text(row.SRNO), decision); setNotice(result?.ResponseMessage || result?.message || 'Executive registration updated successfully.'); await load(); }
    catch (requestError) { setError(requestError.message || 'Unable to update registration.'); }
    finally { closeLoading(); setBusy(''); }
  }

  const columns = useMemo(() => [
    { label: 'Sr/No', key: 'SRNO' }, { label: 'Registration Date', key: 'CREATED_DATE', render: row => formatDate(row.CREATED_DATE) },
    { label: 'Applicant Details', key: 'MEMB_NAME', render: row => <><strong>{text(row.MEMB_NAME) || '-'}</strong><div className="small text-muted"><i className="ri-phone-line me-1"/> {text(row.MOBILE_NO) || '-'}</div></> },
    { label: 'Location', key: 'CITY', render: row => <><strong>{text(row.CITY) || '-'}</strong><div className="small text-muted">{text(row.STATE)} - {text(row.PINCODE)}</div></> },
    { label: 'Nominee Details', key: 'NOMINEE_NAME', render: row => <><strong>{text(row.NOMINEE_NAME) || '-'}</strong><div className="small text-muted">{text(row.NOMINEE_RELATION) || '-'}</div></> },
    { label: 'Executive Details', key: 'EXECUTIVE_NAME', render: row => <><strong>{text(row.EXECUTIVE_NAME) || '-'}</strong><div className="small text-muted">{text(row.EXECUTIVE_MOBILE_NO)} | {text(row.EXECUTIVE_USERNAME)}</div></> },
    { label: 'Status', key: 'FLAG', render: row => { const flag=text(row.FLAG).toUpperCase(); return flag==='Y' ? <span className="badge bg-success">Confirmed</span> : flag==='R' ? <span className="badge bg-danger">Rejected</span> : <span className="badge bg-warning text-dark">Pending</span>; } },
    { label: 'Action', key: 'SRNO', render: row => <div className="d-flex gap-1 flex-wrap"><button type="button" className="btn btn-sm btn-soft-primary" onClick={() => setDetail(row)}><i className="ri-eye-line me-1"/>View</button>{text(row.FLAG).toUpperCase()==='N' && permission.canEdit && <><button type="button" className="btn btn-sm btn-success" disabled={busy===text(row.SRNO)} onClick={() => changeStatus(row,'Y')}>Confirm</button><button type="button" className="btn btn-sm btn-outline-danger" disabled={busy===text(row.SRNO)} onClick={() => changeStatus(row,'R')}>Reject</button></>}</div> }
  ], [permission.canEdit, busy]);

  if (!permission.canView) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">You do not have permission to view Executive Register List.</div></div></div>;
  return <div className="page-content"><div className="container-fluid"><PageHeading title="Executive Register List" subtitle="View and manage executive registration requests." onRefresh={() => setRefresh(value=>value+1)} refreshing={loading}/><div className="card mb-3"><div className="card-body"><form className="row g-2 align-items-end" onSubmit={event => { event.preventDefault(); load(); }}>
    <div className="col-12 col-md-2"><label className="form-label" htmlFor="ex-status">Status</label><select id="ex-status" className="form-select form-select-sm" value={status} onChange={event => setStatus(event.target.value)}><option value="N">Pending</option><option value="Y">Confirmed</option><option value="R">Rejected</option><option value="ALL">All Status</option></select></div>
    <div className="col-12 col-md-2"><label className="form-label" htmlFor="ex-date-mode">Date Filter</label><select id="ex-date-mode" className="form-select form-select-sm" value={dateMode} onChange={event => setDateMode(event.target.value)}><option value="ALL">All Dates</option><option value="RANGE">Date Range</option></select></div>
    <div className="col-12 col-md-2"><ReportDateField label="From Date" value={fromDate} disabled={dateMode==='ALL'} onChange={setFromDate}/></div>
    <div className="col-12 col-md-2"><ReportDateField label="To Date" value={toDate} disabled={dateMode==='ALL'} onChange={setToDate}/></div>
    <div className="col-6 col-md-2 d-grid"><button type="submit" className="btn btn-primary btn-sm" disabled={loading}><i className="ri-search-line me-1"/>Search</button></div>
  </form></div></div>{error && <div className="alert alert-danger py-2" role="alert">{error}</div>}{notice && <div className="alert alert-success py-2" role="status">{notice}</div>}
  <ReportTable title="Registration Requests" rows={rows} columns={columns} loading={loading} emptyText="No executive registrations found" companyName="" rowKey="SRNO"/>{detail && <DetailModal row={detail} onClose={() => setDetail(null)}/>}</div></div>;
}
