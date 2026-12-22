import { companyName, exportBranded } from './reportExports.js';
import { useToastState } from '../utils/toastState.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCompanyBankBySrno, getCompanyBanks, saveCompanyBank, updateCompanyBankStatus, url } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

export const menuId = 51;
const emptyForm = () => ({ SRNO: '0', ACCOUNT_NAME: '', ACCOUNT_NO: '', IFSC: '', BRANCH_NAME: '', BANK_NAME: '', QR_IMG: '' });
const text = value => value == null ? '' : String(value);
const normalizeBank = record => Object.fromEntries(Object.entries(record || {}).map(([key, value]) => [key.toUpperCase(), value]));
const imageUrl = name => {
  const filename = text(name).split(/[\\/]/).pop();
  return filename ? url(`/Images/${encodeURIComponent(filename)}`) : url('/Content/qrimage.png');
};

const bankStatus = row => text(row.FLAG).trim().toUpperCase() === 'Y' ? 'Active' : 'Inactive';
const columns = [['SRNOXT','Sr. No.'],['ACCOUNT_NAME','Account Name'],['ACCOUNT_NO','Account No.'],['IFSC','IFSC'],['BRANCH_NAME','Branch Name'],['BANK_NAME','Bank Name'],['FLAG','Status']];
const display = (row, key) => key === 'FLAG' ? bankStatus(row) : text(row[key]);
const exportValue = (row, key) => key === 'ACCOUNT_NO' ? (text(row[key]) ? '****' + text(row[key]).slice(-4) : '') : display(row,key);
const safeCell = value => /^[\s]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
const csvCell = value => '"' + safeCell(value).replace(/"/g, '""') + '"';
const escapeHtml = value => text(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function downloadFile(data, name, type) {
  const href = URL.createObjectURL(new Blob([data], {type}));
  const a = document.createElement('a'); a.href = href; a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export default function CompanybankmasterPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const { canView, canEdit: menuCanEdit, found } = getPagePermission(menuList, menuId);
  const canEdit = canView && menuCanEdit && cpCode !== '0';
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editingLoading, setEditingLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState('');
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState('10');
  const [sort, setSort] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState(false);
  const formRef = useRef(null);
  const fileRef = useRef(null);
  const previewUrl = useMemo(() => imageFile ? URL.createObjectURL(imageFile) : '', [imageFile]);
  const hasLoginMenu = Array.isArray(menuList) && menuList.length > 0;

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => {
    const controller = new AbortController();
    setRows([]); setError(''); setForm(emptyForm()); setEditing(false); setImageFile(null);
    if (!cpCode || !canView) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    getCompanyBanks(cpCode, controller.signal)
      .then(data => { if (!controller.signal.aborted) setRows((Array.isArray(data) ? data : []).map((row, index) => ({ ...normalizeBank(row), SRNOXT: normalizeBank(row).SRNOXT ?? index + 1 }))); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, refresh]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(row => {
      const active = text(row.FLAG).trim().toUpperCase() === 'Y';
      return (statusFilter === 'All' || (statusFilter === 'Active' ? active : !active)) &&
        (!term || ['SRNOXT', 'ACCOUNT_NAME', 'ACCOUNT_NO', 'IFSC', 'BRANCH_NAME', 'BANK_NAME', 'FLAG'].some(key => (key === 'FLAG' ? bankStatus(row) : text(row[key])).toLowerCase().includes(term)));
    });
  }, [rows, search, statusFilter]);

  const sortedRows = useMemo(() => {
    if (!sort) return filteredRows;
    return [...filteredRows].sort((a,b) => {
      const x = display(a,sort.key), y = display(b,sort.key);
      const result = sort.key === 'SRNOXT' && x.trim() && y.trim() && Number.isFinite(Number(x)) && Number.isFinite(Number(y))
        ? Number(x)-Number(y) : x.localeCompare(y, 'en-IN', {numeric:true, sensitivity:'base'});
      return sort.direction === 'asc' ? result : -result;
    });
  }, [filteredRows, sort]);
  const size = pageSize === 'All' ? Math.max(1, sortedRows.length) : Number(pageSize);
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / size));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * size;
  const visibleRows = sortedRows.slice(start, start + size);
  const firstNumber = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
  const pageNumbers = Array.from({length: Math.min(5,pageCount)}, (_,i) => firstNumber+i);
  useEffect(() => { setPage(1); }, [cpCode, search, statusFilter, pageSize, refresh, sort]);
  useEffect(() => { setPage(p => Math.min(p,pageCount)); }, [pageCount]);
  async function exportReport(type) {
    if (!canView || loading || !sortedRows.length) return;
    setError(''); setNotice('');
    try {
      await exportBranded(type, {company: companyName(companySelection, cpCode), title:'Bank Details', filters:`Status: ${statusFilter}; Search: ${search || 'None'}`, headers:columns.map(([,title])=>title), records:sortedRows.map(row=>columns.map(([key])=>exportValue(row,key)))});
      if(type==='Copy') setNotice('Bank details copied successfully.');
    } catch(err) {setError(err.message || 'Unable to export bank details.');}
  }

  const changeField = event => setForm(previous => ({ ...previous, [event.target.name]: event.target.value }));
  function resetForm() {
    setForm(emptyForm()); setEditing(false); setImageFile(null);
    if (fileRef.current) fileRef.current.value = '';
  }
  function chooseImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError('Choose a JPG, PNG or GIF image up to 2 MB.'); event.target.value = ''; return;
    }
    setError(''); setImageFile(file);
  }
  async function editBank(srno) {
    if (!canEdit || saving || !srno) return;
    setEditingLoading(true); setError(''); setNotice('');
    try {
      const response = await getCompanyBankBySrno(cpCode, srno);
      const item = normalizeBank(response?.data ?? response);
      if (!item.SRNO || text(item.SRNO) !== text(srno)) throw new Error('Bank details were not returned for the selected account.');
      setForm({ ...emptyForm(), ...Object.fromEntries(Object.keys(emptyForm()).map(key => [key, text(item[key] ?? emptyForm()[key])])) });
      setEditing(true); setImageFile(null); if (fileRef.current) fileRef.current.value = '';
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { setError(err.message); }
    finally { setEditingLoading(false); }
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!cpCode || !canEdit) { setError('Select a company and ensure you have edit permission.'); return; }
    if (!form.ACCOUNT_NAME.trim()) { setError('Enter Account Name.'); return; }
    if (form.ACCOUNT_NO.trim().length <= 5) { setError('Enter an Account No. with at least 6 characters.'); return; }
    if (!form.IFSC.trim() || !form.BRANCH_NAME.trim() || !form.BANK_NAME.trim()) { setError('Enter IFSC, Branch Name and Bank Name.'); return; }
    if (!editing && !imageFile) { setError('Please select a QR image (maximum 2 MB).'); return; }
    const action = editing ? 'update' : 'add';
    const confirmed = await confirmAction(`Are you sure to ${action} bank details?`, { confirmButtonText: `Yes, ${action}` });
    if (!confirmed) return;
    const body = new FormData();
    body.append('cpCode', cpCode); body.append('srno', form.SRNO);
    body.append('accountName', form.ACCOUNT_NAME); body.append('accountNo', form.ACCOUNT_NO);
    body.append('ifsc', form.IFSC); body.append('branchName', form.BRANCH_NAME); body.append('bankName', form.BANK_NAME);
    if (imageFile) body.append('img1', imageFile);
    setSaving(true);
    const closeLoading = showLoadingAlert(`${editing ? 'Updating' : 'Saving'} bank details...`, imageFile ? 'Please wait while the QR image is uploading.' : undefined);
    try {
      const result = await saveCompanyBank(body);
      setNotice(result?.message || `Bank details ${editing ? 'updated' : 'added'} successfully.`);
      resetForm(); setRefresh(value => value + 1);
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); }
  }
  async function changeStatus(row) {
    if (!canEdit || statusBusy) return;
    const srno = text(row.SRNO);
    const flag = text(row.FLAG).trim().toUpperCase() === 'Y' ? 'N' : 'Y';
    const account = `${text(row.ACCOUNT_NO)} ${text(row.BANK_NAME)}`.trim();
    const action = flag === 'N' ? 'inactive' : 'active';
    const completion = flag === 'N' ? 'inactivated' : 'activated';
    const confirmed = await confirmAction(`Are you sure you want to ${action} ${account}?`, { icon: flag === 'N' ? 'warning' : 'question', confirmButtonText: flag === 'N' ? 'Yes, inactivate' : 'Yes, activate', confirmButtonColor: flag === 'N' ? '#dc3545' : '#198754' });
    if (!confirmed) return;
    setError(''); setNotice(''); setStatusBusy(srno);
    const closeLoading = showLoadingAlert(`${flag === 'N' ? 'Inactivating' : 'Activating'} bank account...`);
    try {
      const result = await updateCompanyBankStatus(cpCode, srno, flag);
      setNotice(result?.message || `Bank account ${completion} successfully.`); setRefresh(value => value + 1);
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setStatusBusy(''); }
  }


  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to manage bank accounts.</div></div></div>;

  return <div className="page-content"><div className="container-fluid">
    <div className="row align-items-center mb-3"><div className="col"><h4 className="fs-17 fw-semibold mb-1">Company Bank Master</h4><p className="text-muted fs-12 mb-0">Manage company bank accounts and QR images.</p></div><div className="col-auto"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setRefresh(value => value + 1)} disabled={loading}><i className="ri-refresh-line me-1" />Refresh</button></div></div>
    {!canView && <div className="alert alert-warning">{!hasLoginMenu ? 'Login menu data is missing. Please sign in again.' : !found ? 'Company Bank Master (menu ID 51) is not present in your login menu.' : 'You do not have permission to view Company Bank Master.'}</div>}
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Retry</button></div>}
    
    {loading && <div className="alert alert-info py-2">Loading company bank details...</div>}
    {canView && <div className="row g-3 align-items-start">
      {canEdit && <div className="col-12 col-xxl-4" ref={formRef} style={{ scrollMarginTop: 140 }}><section className="card"><div className="card-header d-flex justify-content-between align-items-center"><h5 className="card-title mb-0">{editing ? 'Update Bank Details' : 'Add Bank Details'}</h5>{editing && <button type="button" className="btn btn-light btn-sm" onClick={resetForm} disabled={saving}>Cancel Edit</button>}</div><div className="card-body"><form onSubmit={submit} autoComplete="off"><div className="row g-3">
        <div className="col-12"><label className="form-label" htmlFor="bank-account-name">Account Name<span className="text-danger ms-1">*</span></label><input id="bank-account-name" name="ACCOUNT_NAME" className="form-control form-control-sm" value={form.ACCOUNT_NAME} onChange={changeField} maxLength={100} required /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="bank-account-no">Account No<span className="text-danger ms-1">*</span></label><input id="bank-account-no" name="ACCOUNT_NO" className="form-control form-control-sm" value={form.ACCOUNT_NO} onChange={changeField} minLength={6} maxLength={40} required /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="bank-ifsc">IFSC<span className="text-danger ms-1">*</span></label><input id="bank-ifsc" name="IFSC" className="form-control form-control-sm text-uppercase" value={form.IFSC} onChange={changeField} maxLength={20} required /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="bank-branch">Branch Name<span className="text-danger ms-1">*</span></label><input id="bank-branch" name="BRANCH_NAME" className="form-control form-control-sm" value={form.BRANCH_NAME} onChange={changeField} maxLength={60} required /></div>
        <div className="col-sm-6"><label className="form-label" htmlFor="bank-name">Bank Name<span className="text-danger ms-1">*</span></label><input id="bank-name" name="BANK_NAME" className="form-control form-control-sm" value={form.BANK_NAME} onChange={changeField} maxLength={100} required /></div>
        <div className="col-12"><label className="form-label" htmlFor="bank-qr">QR Image{!editing && <span className="text-danger ms-1">*</span>}</label><input id="bank-qr" ref={fileRef} className="form-control form-control-sm" type="file" accept="image/jpeg,image/png,image/gif" onChange={chooseImage} /><small className="text-muted">JPG / PNG / GIF · Max 2 MB{editing ? ' · Optional when retaining the existing QR image' : ''}</small></div>
        <div className="col-12"><div className="border rounded p-2 text-center"><img src={previewUrl || imageUrl(form.QR_IMG)} alt="Bank QR preview" style={{ maxWidth: '100%', maxHeight: 180, objectFit: 'contain' }} onError={event => { if (!event.currentTarget.src.endsWith('/Content/qrimage.png')) event.currentTarget.src = url('/Content/qrimage.png'); }} /><div className="small text-muted mt-1">{imageFile?.name || (form.QR_IMG ? 'Current QR image' : 'QR image preview')}</div></div></div>
        <div className="col-12 d-flex gap-2"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={saving || editingLoading}>{saving ? 'Saving...' : editing ? 'Update Bank' : 'Save Bank'}</button><button className="btn btn-light btn-sm" type="button" onClick={resetForm} disabled={saving}>Reset</button></div>
      </div></form></div></section></div>}
      <div className={canEdit ? 'col-12 col-xxl-8' : 'col-12'}>
        <section className="card mb-3"><div className="card-body py-2"><div className="d-flex gap-2 flex-wrap align-items-center" role="group" aria-label="Bank status filter">{['All','Active','Inactive'].map(filter => <button key={filter} type="button" aria-pressed={statusFilter === filter} onClick={() => setStatusFilter(filter)} className={`btn btn-sm ${statusFilter === filter ? 'btn-primary' : 'btn-outline-primary'}`}>{filter} ({rows.filter(row => filter === 'All' || bankStatus(row) === filter).length})</button>)}</div></div></section>
        <section className="card"><div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2"><h5 className="card-title mb-0"><i className="ri-file-list-3-line me-2 text-primary"/>Bank Details <small className="text-muted fw-normal">({sortedRows.length} records)</small></h5><div className="d-flex gap-2 flex-wrap">{[['Copy','ri-file-copy-line','info'],['Excel','ri-file-excel-2-line','success'],['Export CSV','','info'],['Print','ri-printer-line','primary']].map(([title,icon,color]) => <button key={title} type="button" className={`btn btn-sm btn-soft-${color}`} disabled={loading || !sortedRows.length} onClick={() => void exportReport(title)}>{icon && <i className={`${icon} me-1`}/>}{title}</button>)}</div></div><div className="card-body">
        <div className="d-flex align-items-center flex-wrap gap-3 mb-3"><div className="search-box" style={{width:250,maxWidth:'100%'}}><input className="form-control form-control-sm" type="search" aria-label="Search table" placeholder="Search table..." value={search} onChange={event => {setSearch(event.target.value);setPage(1);}}/><i className="ri-search-line search-icon"/></div><div className="d-flex align-items-center gap-2"><label className="small text-muted mb-0" htmlFor="bank-page-size">Rows per page</label><select id="bank-page-size" className="form-select form-select-sm" style={{width:85}} value={pageSize} onChange={e=>{setPageSize(e.target.value);setPage(1);}}>{['10','25','50','100','All'].map(v=><option key={v}>{v}</option>)}</select></div><span className="small text-muted ms-auto">Showing {sortedRows.length ? start+1 : 0}–{Math.min(start+size,sortedRows.length)} of {sortedRows.length} entries</span></div>
        <div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead className="table-light"><tr>{columns.map(([key,title])=><th key={key} scope="col" aria-sort={sort?.key===key ? (sort.direction==='asc'?'ascending':'descending'):'none'}><button type="button" className="btn btn-sm p-0 text-reset fw-semibold" onClick={()=>{setSort(old=>({key,direction:old?.key===key && old.direction==='asc'?'desc':'asc'}));setPage(1);}}>{title} <span className="text-muted">{sort?.key===key ? (sort.direction==='asc'?'↑':'↓'):'↕'}</span></button></th>)}<th>Action</th></tr></thead><tbody>
          {visibleRows.length ? visibleRows.map((row, index) => {
            const active = text(row.FLAG).trim().toUpperCase() === 'Y';
            const srno = text(row.SRNO);
            return <tr key={srno || index} className={active ? '' : 'table-danger'}><td>{row.SRNOXT ?? index + 1}</td><td>{text(row.ACCOUNT_NAME)}</td><td>{text(row.ACCOUNT_NO)}</td><td>{text(row.IFSC)}</td><td>{text(row.BRANCH_NAME)}</td><td>{text(row.BANK_NAME)}</td><td><span className={`badge bg-${active ? 'success' : 'danger'}-subtle text-${active ? 'success' : 'danger'}`}>{active ? 'Active' : 'Inactive'}</span></td><td className="d-flex gap-1">{canEdit ? <><button type="button" className="btn btn-soft-info btn-sm" onClick={() => editBank(srno)} disabled={editingLoading || saving || !srno}><i className="ri-pencil-line me-1" />Edit</button><button type="button" className={`btn btn-sm ${active ? 'btn-soft-danger' : 'btn-soft-success'}`} onClick={() => changeStatus(row)} disabled={!!statusBusy || saving}>{statusBusy === srno ? 'Please wait...' : active ? 'Inactive' : 'Activate'}</button></> : <span className="small text-muted">View only</span>}</td></tr>;
          }) : <tr><td colSpan="8" className="text-center py-4 text-muted">{loading ? 'Loading bank details...' : error ? 'Unable to load bank accounts.' : rows.length ? 'No matching bank accounts found.' : 'No bank accounts found.'}</td></tr>}
        </tbody></table></div>
        <nav className="d-flex justify-content-end mt-3" aria-label="Bank list pagination"><ul className="pagination pagination-sm mb-0 flex-wrap">{[['First',1,currentPage===1],['Prev',currentPage-1,currentPage===1],...pageNumbers.map(n=>[String(n),n,false]),['Next',currentPage+1,currentPage===pageCount],['Last',pageCount,currentPage===pageCount]].map(([label,target,disabled])=><li key={label} className={`page-item ${disabled || loading ? 'disabled' : ''} ${label===String(currentPage)?'active':''}`}><button type="button" className="page-link" disabled={disabled || loading} aria-current={label===String(currentPage)?'page':undefined} onClick={()=>setPage(target)}>{label}</button></li>)}</ul></nav>
      </div></section></div>
    </div>}
  </div></div>;
}
