import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { useLocation, useNavigate } from 'react-router-dom';
import { getPagePermission } from '../services/pagePermission.js';
import { getFranchiseByCode, getFranchiseMasterPageData, saveFranchise } from '../services/sacchidanandApi.js';
import { copyReport, exportCsv, exportExcel, printReport, projectNameFromRows, sortReportRows, text } from './franchiseReportUtils.js';
import FranchiseReportToolbar from './FranchiseReportToolbar.jsx';
import ReportTableHeader from './ReportTableHeader.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 33;
const emptyForm = () => ({ BRANCH_CODE: '0', NAME: '', USERNAME: '', MOBILE_NO: '', ADDR: '' });
// Accept the API envelope, unwrapped data, or JSON text.
function extractFranchiseRows(response) {
  let value = response;
  for (let i = 0; i < 6; i++) {
    if (typeof value === 'string') { value = JSON.parse(value); continue; }
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') {
      if (value.success === false) throw new Error(value.message || 'Unable to load franchises.');
      if ('rows' in value) { value = value.rows; continue; }
      if ('data' in value) { value = value.data; continue; }
    }
    break;
  }
  throw new Error('Franchise list response is invalid.');
}
function scalar(value) {
  if (value == null) return '';
  if (Array.isArray(value)) return value.length === 1 ? scalar(value[0]) : '';
  if (typeof value === 'object') return scalar(value.value ?? value.Value);
  return String(value);
}
function normalizeFranchiseRow(raw) {
  const columns = ['SRNOXT', 'TDATE', 'BRANCH_CODE', 'NAME', 'ADDR', 'USERNAME', 'MPWD', 'MOBILE_NO'];
  if (typeof raw === 'string') raw = JSON.parse(raw);
  const positional = Array.isArray(raw) || (raw && Object.prototype.hasOwnProperty.call(raw, '0'));
  const source = positional
    ? Object.fromEntries(columns.map((key, index) => [key, raw[index]]))
    : Object.fromEntries(Object.entries(raw || {}).map(([key, value]) => [key.trim().toUpperCase(), value]));
  return Object.fromEntries(columns.filter(key => key !== 'MPWD').map(key => [key, scalar(source[key])]));
}
function normalizeFranchiseRows(response) {
  const mapped = extractFranchiseRows(response).map(normalizeFranchiseRow);
  if (mapped.some(row => !row.BRANCH_CODE || !row.NAME)) {
    throw new Error('Franchise API returned invalid branch fields. Configure Newtonsoft JSON output in Program.cs and restart the API.');
  }
  return mapped;
}
export default function FranchisemasterPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code), permission = getPagePermission(menuList, menuId), allowed = Boolean(cpCode && permission.canView);
  const pageTitle = permission.name || 'Franchise Master';
  const location = useLocation(), navigate = useNavigate();
  const [rows, setRows] = useState([]), [form, setForm] = useState(emptyForm), [editing, setEditing] = useState(false), [search, setSearch] = useState(''), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false), [loadingEdit, setLoadingEdit] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useToastState('', 'error'), [notice, setNotice] = useToastState('', 'success'), [retry, setRetry] = useState(0), [sort, setSort] = useState({ key: '', direction: '' });
  useEffect(() => {
    setRows([]); setPage(1); setForm(emptyForm()); setEditing(false); setError(''); setNotice('');
    if (!allowed) { setLoading(false); return; }
    const controller = new AbortController(); setLoading(true);
    getFranchiseMasterPageData(cpCode, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setRows(normalizeFranchiseRows(data));
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load franchises.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, allowed, retry]);
  const requestedBranch = new URLSearchParams(location.search).get('branchCode') || '';
  useEffect(() => {
    if (!allowed || !requestedBranch) return;
    const existing = rows.find(row => text(row.BRANCH_CODE) === requestedBranch);
    if (existing) {
      setForm({ BRANCH_CODE: text(existing.BRANCH_CODE), NAME: text(existing.NAME), USERNAME: text(existing.USERNAME), MOBILE_NO: text(existing.MOBILE_NO), ADDR: text(existing.ADDR) });
      setEditing(true);
      setLoadingEdit(false);
      return;
    }
    const controller = new AbortController(); setLoadingEdit(true); setError('');
    getFranchiseByCode(cpCode, requestedBranch, controller.signal).then(data => {
      
      if (controller.signal.aborted) return;
      const franchise = Array.isArray(data) ? data[0] : data;
      if (!franchise || typeof franchise !== 'object') throw new Error('Franchise details were not returned.');
      const item = normalizeFranchiseRow(franchise);
      if (!item.NAME) throw new Error("Franchise details contain missing values.");
      setForm({ BRANCH_CODE: text(item.BRANCH_CODE || requestedBranch), NAME: text(item.NAME), USERNAME: text(item.USERNAME), MOBILE_NO: text(item.MOBILE_NO), ADDR: text(item.ADDR) }); setEditing(true);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message || 'Unable to load franchise for update.'); })
      .finally(() => { if (!controller.signal.aborted) setLoadingEdit(false); });
    return () => controller.abort();
  }, [cpCode, allowed, requestedBranch, rows]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(row => !term || ['SRNOXT', 'TDATE', 'NAME', 'USERNAME', 'MOBILE_NO', 'ADDR'].some(key => text(row[key]).toLowerCase().includes(term)));
  }, [rows, search]);
  const sortedRows = useMemo(() => sortReportRows(filtered, sort.key, sort.direction), [filtered, sort]);
  const pages = Math.max(1, Math.ceil(sortedRows.length / pageSize)), visible = sortedRows.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);
  const currentPage = Math.min(page, pages);
  const pageNumbers = Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - currentPage) <= 2);
  const selectedCompany = companySelection?.selected;
  const projectName = text(selectedCompany?.name || selectedCompany?.label || selectedCompany?.companyName || selectedCompany?.projectName || selectedCompany?.NAME || selectedCompany?.CP_NAME || projectNameFromRows(rows) || 'Sacchidanand');
  function toggleSort(key) { setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' })); setPage(1); }
  const headers = ['Srno', 'Date', 'Franchise Name', 'Username', 'Mobile No', 'Address'];
  const reportRows = rows.map((row, index) => [text(row.SRNOXT || index + 1), text(row.TDATE), text(row.NAME), text(row.USERNAME), text(row.MOBILE_NO), text(row.ADDR)]);
  async function copy() { try { await copyReport(headers, reportRows, projectName); setError(''); } catch (reason) { setError(reason.message || 'Copy failed.'); } }
  async function excel() { try { await exportExcel('Franchise Details', [], headers, reportRows, 'franchise-details.xlsx', projectName); setError(''); } catch (reason) { setError(reason.message || 'Excel export failed.'); } }
  function csv() { exportCsv('franchise-details.csv', headers, reportRows, projectName); }
  function print() { try { printReport('Franchise Details', '', '', '', headers, reportRows, projectName); setError(''); } catch (reason) { setError(reason.message || 'Print failed.'); } }
  function updateField(event) { setForm(current => ({ ...current, [event.target.name]: event.target.value })); }
  function clearForm(updateUrl = true) { setForm(emptyForm()); setEditing(false); setError(''); setNotice(''); if (updateUrl) navigate('/franchisemaster', { replace: true }); }
  function edit(branchCode) {
    if (!permission.canEdit) return;
    setError(''); setNotice('');
    navigate(`/franchisemaster?branchCode=${encodeURIComponent(branchCode)}`, { replace: true });
    document.getElementById('franchise-master-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function submit(event) {
    event.preventDefault(); if (!permission.canEdit || saving) return;
    const name = form.NAME.trim(), username = form.USERNAME.trim(), mobile = form.MOBILE_NO.trim();
    if (!name) { setError('Enter Franchise Name.'); return; }
    if (!username) { setError('Enter Username.'); return; }
    if (mobile.length > 10) { setError('Mobile number cannot exceed 10 characters.'); return; }
    const action = form.BRANCH_CODE === '0' ? 'add' : 'update';
    const confirmed = await confirmAction(`Are you sure to ${action} franchise?`, { confirmButtonText: `Yes, ${action}` });
    if (!confirmed) return;
    setSaving(true); setError(''); setNotice('');
    const closeLoading = showLoadingAlert(`${action === 'add' ? 'Saving' : 'Updating'} franchise...`);
    try {
      const result = await saveFranchise({ cpCode, branchCode: form.BRANCH_CODE, name, username, mobile, address: form.ADDR.trim() });
      const successMessage = result?.message || `Franchise ${action === 'add' ? 'added' : 'updated'} successfully.`;
      clearForm(); setNotice(successMessage);
      try {
        const refreshed = await getFranchiseMasterPageData(cpCode);
        setRows(normalizeFranchiseRows(refreshed));
      } catch (refreshError) { setError(`Franchise saved, but the list could not be refreshed: ${refreshError.message}`); }
    } catch (reason) { setError(reason.message || 'Unable to save franchise.'); }
    finally { closeLoading(); setSaving(false); }
  }
  if (!allowed) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode ? 'Select a company to manage franchises.' : 'You do not have permission to view this page.'}</div></div></div>;
  return <div className="page-content"><div className="container-fluid"><PageHeading title={pageTitle} subtitle="Manage franchise master records."/><div className="row g-3">{permission.canEdit && <div className="col-xxl-4" id="franchise-master-form"><div className="card"><div className="card-header d-flex align-items-center"><h5 className="card-title mb-0">{editing ? 'Update Franchise' : 'Add Franchise'}</h5>{editing && <button className="btn btn-sm btn-soft-secondary ms-auto" type="button" onClick={() => clearForm()}><i className="ri-add-line me-1"/>New</button>}</div><form className="card-body" onSubmit={submit}><div className="mb-3"><label className="form-label" htmlFor="franchise-name">Franchise Name <span className="text-danger">*</span></label><input id="franchise-name" name="NAME" className="form-control" value={form.NAME} onChange={updateField} maxLength={150} required disabled={saving}/></div><div className="row"><div className="col-md-6 mb-3"><label className="form-label" htmlFor="franchise-username">Username <span className="text-danger">*</span></label><input id="franchise-username" name="USERNAME" className="form-control" value={form.USERNAME} onChange={updateField} required disabled={saving}/></div><div className="col-md-6 mb-3"><label className="form-label" htmlFor="franchise-mobile">Mobile No</label><input id="franchise-mobile" name="MOBILE_NO" className="form-control" value={form.MOBILE_NO} onChange={updateField} maxLength={10} disabled={saving}/></div></div><div className="mb-3"><label className="form-label" htmlFor="franchise-address">Address</label><input id="franchise-address" name="ADDR" className="form-control" value={form.ADDR} onChange={updateField} disabled={saving}/></div>{error && <div className="alert alert-danger">{error}</div>}<div className="d-flex gap-2"><button className="btn btn-primary flex-grow-1" type="submit" disabled={saving || loadingEdit}>{saving ? 'Please wait...' : editing ? 'Update' : 'Submit'}</button>{editing && <button className="btn btn-light" type="button" disabled={saving} onClick={() => clearForm()}>Cancel</button>}</div></form></div></div>}
    <div className={permission.canEdit ? 'col-xxl-8' : 'col-12'}><div className="card"><FranchiseReportToolbar title="Franchise Details" count={filtered.length} searchValue={search} onSearch={value => { setSearch(value); setPage(1); }} searchLabel="Search franchises" placeholder="Search report..."><button className="btn btn-soft-secondary btn-sm" type="button" onClick={copy} disabled={!reportRows.length}><i className="ri-file-copy-line me-1"/>Copy</button><button className="btn btn-soft-success btn-sm" type="button" onClick={excel} disabled={!reportRows.length}><i className="ri-file-excel-2-line me-1"/>Excel</button><button className="btn btn-soft-secondary btn-sm" type="button" onClick={csv} disabled={!reportRows.length}><i className="ri-download-2-line me-1"/>Export CSV</button><button className="btn btn-soft-primary btn-sm" type="button" onClick={print} disabled={!reportRows.length}><i className="ri-printer-line me-1"/>Print</button></FranchiseReportToolbar><div className="card-body">{error && !permission.canEdit && <div className="alert alert-danger" role="alert">{error}<button className="btn btn-sm btn-outline-danger ms-2" type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}<div className="d-flex gap-2 align-items-center mb-3"><select className="form-select form-select-sm" style={{ width: 90 }} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }} aria-label="Rows per page">{[10, 25, 50, 100].map(value => <option key={value} value={value}>{value}</option>)}</select></div>{loading && <div className="text-center py-4" role="status"><span className="spinner-border spinner-border-sm me-2"/>Loading franchises...</div>}<div className="table-responsive"><table className="table table-sm table-bordered table-striped align-middle"><thead className="table-primary"><tr>{[['Srno', 'SRNOXT'], ['Date', 'TDATE'], ['Franchise Name', 'NAME'], ['Username', 'USERNAME'], ['Mobile No', 'MOBILE_NO'], ['Address', 'ADDR']].map(([label, key]) => <ReportTableHeader key={key} label={label} sortKey={key} sort={sort} onSort={toggleSort} />)}<th className="text-nowrap">Action</th></tr></thead><tbody>{visible.map((row, index) => <tr key={text(row.BRANCH_CODE || index)}><td>{text(row.SRNOXT || ((Math.min(page, pages) - 1) * pageSize + index + 1))}</td><td>{text(row.TDATE)}</td><td>{text(row.NAME)}</td><td>{text(row.USERNAME)}</td><td>{text(row.MOBILE_NO)}</td><td>{text(row.ADDR)}</td><td>{permission.canEdit ? <button className="btn btn-info btn-sm" type="button" disabled={loadingEdit || !row.BRANCH_CODE} onClick={() => edit(text(row.BRANCH_CODE))}><i className="ri-pencil-fill me-1"/>Edit</button> : <span className="text-muted">View Only</span>}</td></tr>)}{!loading && !visible.length && <tr><td colSpan="7" className="text-center text-muted">No franchise records found.</td></tr>}</tbody></table></div><div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
  <small className="text-muted">Showing {visible.length ? (currentPage - 1) * pageSize + 1 : 0} to {visible.length ? (currentPage - 1) * pageSize + visible.length : 0} of {filtered.length} entries</small>
  <nav aria-label="Franchise pagination"><ul className="pagination pagination-sm mb-0 flex-wrap">
    <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button></li>
    {pageNumbers.map((number, index) => <React.Fragment key={number}>
      {index > 0 && number - pageNumbers[index - 1] > 1 && <li className="page-item disabled"><span className="page-link">…</span></li>}
      <li className={`page-item ${number === currentPage ? 'active' : ''}`}><button type="button" className="page-link" aria-current={number === currentPage ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>
    </React.Fragment>)}
    <li className={`page-item ${currentPage >= pages ? 'disabled' : ''}`}><button type="button" className="page-link" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</button></li>
  </ul></nav>
</div></div></div></div>
  </div></div></div>;
}
