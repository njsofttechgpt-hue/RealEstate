import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { getProjectBySrno, getProjectDetails, getProjectPageData, saveProject, url } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import { companyName, exportBranded } from './reportExports.js';
import './projectdetails.css';

export const menuId = 20;
const initial = () => ({ SRNO: '0', BRANCH_CODE: '', PROJECT_CODE: '', NAME: '', MAUJA: '', KHASARA: '', TALUKA: '', DISTRICT: '', PHN: '', PLOTS_QTY: '', BV: '', RERA_NO: '', CP_ACCOUNT_CODE: '', TEMP_TYPE: 'Current', REMARK: '', IMG: '' });
const statuses = ['Current', 'Sold Out', 'Hold Property', 'Inactive'];
const columns = [
  ['SRNOXT', 'Sr.'], ['TDATE', 'Date'], ['COMPANY_NAME', 'Company'], ['PROJECT_CODE', 'Code'], ['NAME', 'Project Name'],
  ['MAUJA', 'Mauja'], ['KHASARA', 'Khasara'], ['TALUKA', 'Taluka / District'], ['PHN', 'Phn'],
  ['PLOTS_QTY', 'Plots'], ['BV', 'BV'], ['RERA_NO', 'RERA No.'], ['BANK_DTL', 'Bank'], ['TEMP_TYPE', 'Status']
];
const imageLink = filename => filename ? url('/Images/' + encodeURIComponent(filename.split('/').pop())) : url('/Content/projectimg.jpg');
const fieldText = v => v == null ? '' : String(v);
const statusClass = v => v === 'Current' ? 'success' : v === 'Inactive' ? 'danger' : v === 'Sold Out' ? 'warning' : 'info';
const countStatus = (rows, type) => rows.filter(r => fieldText(r.TEMP_TYPE).toLowerCase() === type).length;
function FormField({ label, name, value, onChange, required, placeholder, wide, numeric, readOnly }) {
  return <div className="project-field">
    <label className="form-label" htmlFor={'pr-' + name}>{label}{required && <span className="text-danger ms-1">*</span>}</label>
    <input id={'pr-' + name} className="form-control form-control-sm" name={name} type="text" inputMode={numeric ? 'decimal' : 'text'} required={required} placeholder={placeholder || `Enter ${label}`} value={value ?? ''} onChange={onChange} readOnly={readOnly} />
  </div>;
}

export default function ProjectdetailsPage({ companySelection, menuList = [] }) {
  const [formOpen, setFormOpen] = useState(false);
  const dialogRef = useRef(null);
  const selected = companySelection?.selected;
  const cpCode = Number(selected?.code) > 0 ? selected.code : '';
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [exporting, setExporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingLoading, setEditingLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(initial);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [status, setStatus] = useState('Current');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState({ key: 'SRNOXT', desc: false });
  const [refresh, setRefresh] = useState(0);
  const fileRef = useRef(null);
  const formRef = useRef(null);
  const previewObject = useRef(null);
  const { canView, canEdit, found } = getPagePermission(menuList, menuId);
  const hasLoginMenu = Array.isArray(menuList) && menuList.length > 0;
  useEffect(() => { setFormOpen(false); }, [cpCode, canEdit, canView]);
  useEffect(() => { const d = dialogRef.current; if (!d) return; if (formOpen && !d.open) d.showModal(); else if (!formOpen && d.open) d.close(); }, [formOpen, meta, canEdit, canView]);
  const resetPreview = () => { if (previewObject.current) URL.revokeObjectURL(previewObject.current); previewObject.current = null; };
  const resetForm = (projectCode = meta?.nextProjectCode || '') => { resetPreview(); setForm({ ...initial(), PROJECT_CODE: fieldText(projectCode), BRANCH_CODE: fieldText(meta?.branches?.[0]?.BRANCH_CODE) }); setImageFile(null); setImagePreview(''); setEditing(false); if (fileRef.current) fileRef.current.value = ''; };
  const closeForm = () => {
    if (saving) return;
    resetForm();
    setFormOpen(false);
    dialogRef.current?.close();
  };

  useEffect(() => {
    const controller = new AbortController();
    setMeta(null); setRows([]); setError(''); setStatus('Current'); setPage(1); resetForm('');
    if (!cpCode || !canView) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    Promise.all([getProjectPageData(cpCode, controller.signal), getProjectDetails(cpCode, controller.signal)])
      .then(([data, list]) => {
        if (controller.signal.aborted) return;
        setMeta(data); setRows(list);
        setForm({ ...initial(), PROJECT_CODE: fieldText(data?.nextProjectCode), BRANCH_CODE: fieldText(data?.branches?.[0]?.BRANCH_CODE) });
      })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); resetPreview(); };
  }, [cpCode, refresh, canView]);

  const filtered = useMemo(() => {
    let items = rows.filter(x => status === 'All' || fieldText(x.TEMP_TYPE).toLowerCase() === status.toLowerCase());
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      items = items.filter(item => columns.some(([key]) => fieldText(item[key]).toLowerCase().includes(term)) || fieldText(item.DISTRICT).toLowerCase().includes(term));
    }
    return [...items].sort((a, b) => {
      const av = a[order.key], bv = b[order.key];
      const numberA = Number(av), numberB = Number(bv);
      const cmp = av !== '' && bv !== '' && Number.isFinite(numberA) && Number.isFinite(numberB)
        ? numberA - numberB : fieldText(av).localeCompare(fieldText(bv), undefined, { numeric: true, sensitivity: 'base' });
      return order.desc ? -cmp : cmp;
    });
  }, [rows, search, status, order]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);
  async function exportReport(type) {
    if (!canView || loading || !filtered.length || exporting) return;
    setError(''); setNotice(''); setExporting(true);
    try {
      const records = filtered.map(item => columns.map(([key]) => key === 'TALUKA'
        ? [item.TALUKA, item.DISTRICT].filter(Boolean).join(', ')
        : fieldText(item[key])));
      await exportBranded(type, {
        company: companyName(companySelection, cpCode),
        title: 'Project Details',
        filters: `Status: ${status}; Search: ${search.trim() || 'None'}`,
        headers: columns.map(([, label]) => label),
        records
      });
      if (type === 'Copy') setNotice('Project details copied successfully.');
    } catch (err) {
      setError(err.message || 'Unable to export project details.');
    } finally {
      setExporting(false);
    }
  }
  const editField = e => setForm(old => ({ ...old, [e.target.name]: e.target.value }));
  function chooseImage(e) {
    const file = e.target.files?.[0]; if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError('Choose a JPG, PNG or GIF image up to 2 MB.'); e.target.value = ''; return;
    }
    resetPreview(); previewObject.current = URL.createObjectURL(file); setImagePreview(previewObject.current); setImageFile(file); setError('');
  }
  async function startEdit(srno) {
    if (!canEdit) return;
    setEditingLoading(true); setError(''); setNotice('');
    try {
      const response = await getProjectBySrno(cpCode, srno);
      const data = response?.data ?? response;
      const item = Array.isArray(data) ? data[0] : data;
      if (response?.success === false || !item || !item.PROJECT_CODE) throw new Error(response?.message || 'Project details were not found.');
      resetPreview(); setImageFile(null); setImagePreview('');
      setForm({ ...Object.fromEntries(Object.keys(initial()).map(key => [key, fieldText(item[key] ?? initial()[key])])), SRNO: fieldText(srno), BRANCH_CODE: fieldText(item.BRANCH_CODE) });
      setEditing(true); setFormOpen(true); if (fileRef.current) fileRef.current.value = '';
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { setError(err.message); }
    finally { setEditingLoading(false); }
  }
  async function submit(e) {
    e.preventDefault(); setError(''); setNotice('');
    if (!cpCode || !canEdit) return setError('Select a company and ensure you have edit permission.');
    if (!fieldText(form.BRANCH_CODE).trim()) return setError('Please select Branch.');
    for (const key of ['PROJECT_CODE', 'NAME', 'MAUJA', 'KHASARA', 'TALUKA', 'DISTRICT', 'PHN', 'PLOTS_QTY', 'BV', 'CP_ACCOUNT_CODE']) {
      if (!fieldText(form[key]).trim()) return setError(`Please provide ${key.replaceAll('_', ' ').toLowerCase()}.`);
    }
    if ((!editing || !form.IMG) && !imageFile) return setError('Please select a project image (maximum 2 MB).');
    const action = editing ? 'update' : 'add';
    const confirmed = await confirmAction(`Are you sure to ${action} this project?`, { confirmButtonText: `Yes, ${action}`, target: dialogRef.current });
    if (!confirmed) return;
    dialogRef.current?.close();
    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => { if (key !== 'IMG') data.append(key, value ?? ''); });
    data.append('CPCODE', cpCode);
    data.append('txtimage1', form.IMG || '');
    if (imageFile) data.append('img1', imageFile);
    setSaving(true);
    const closeLoading = showLoadingAlert(`${editing ? 'Updating' : 'Saving'} project...`, imageFile ? 'Please wait while the project image is uploading.' : undefined);
    let saved = false;
    try {
      const response = await saveProject(data);
      saved = true;
      setNotice(response?.message || `Project ${editing ? 'updated' : 'added'} successfully.`);
      setFormOpen(false); resetForm(''); setRefresh(x => x + 1);
    } catch (err) { setError(err.message); }
    finally { closeLoading(); setSaving(false); if (!saved && dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal(); }
  }
  const branches = meta?.branches || [];
  const banks = meta?.banks || [];
  const noCompany = !cpCode;

  return <div className="page-content sacchi-project-page"><div className="container-fluid">
    <div className="row align-items-center g-2 mb-2"><div className="col"><h4 className="fs-17 fw-semibold mb-1">Project Details</h4><p className="text-muted mb-0">Manage project master and property records</p></div><div className="col-auto d-flex gap-2 flex-wrap"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setRefresh(x => x + 1)} disabled={loading || saving}><i className="ri-refresh-line me-1"/>Refresh</button>{canView && canEdit && cpCode && meta && <button type="button" className="btn btn-primary btn-sm" disabled={saving || editingLoading} onClick={() => { resetForm(); setFormOpen(true); }}><i className="ri-add-line me-1"/>Add Project</button>}</div></div>
    <div className="sacchi-project-company mb-3"><i className="ri-building-2-line fs-17" /><div className="flex-grow-1"><span className="small text-muted">Selected Company</span><strong>{selected?.name || 'No company selected'}</strong></div>
      <button type="button" className="btn btn-outline-primary btn-sm" data-bs-toggle="offcanvas" data-bs-target="#theme-settings-offcanvas">Change Company</button></div>
    {noCompany && <div className="alert alert-warning py-2">Please select a specific company using Change Company. All Companies is available on the Dashboard only.</div>}
    {companySelection?.error && <div className="alert alert-warning py-2">{companySelection.error}</div>}
    
    {loading && <div className="alert alert-info py-2">Loading project details...</div>}
    {!loading && cpCode && !canView && <div className="alert alert-danger py-3">{!hasLoginMenu ? 'Login menu data is missing. Please sign in again. If this persists, check that menuList is passed to ProjectdetailsPage.' : !found ? 'Project Details (menu ID 20) is not present in your login menu.' : 'You do not have permission to view Project Details.'}</div>}
    {canView && cpCode && meta && <div className="row g-2">
      {canEdit && <dialog ref={dialogRef} className="project-form-dialog" aria-labelledby="project-form-title" onCancel={e => { e.preventDefault(); closeForm(); }}><section ref={formRef} className="card mb-0 project-panel">
        <header className="card-header d-flex align-items-center justify-content-between"><h5 id="project-form-title" className="card-title mb-0">{editing ? 'Edit Project - ' + form.NAME : 'Add Project'}</h5><button type="button" className="btn btn-light btn-sm" disabled={saving} onClick={closeForm} aria-label="Close"><i className="ri-close-line"/></button></header>
<div className="card-body"><form onSubmit={submit} autoComplete="off"><div className="project-form-grid">
           <div className="project-select-field"><SearchableSelect id="pr-branch" label="Branch" options={branches.map(branch => ({ value: fieldText(branch.BRANCH_CODE), label: fieldText(branch.NAME) }))} value={form.BRANCH_CODE} onChange={value => setForm(old => ({ ...old, BRANCH_CODE: value }))} placeholder="Select Branch" required /></div>
           <FormField label="Project Code" name="PROJECT_CODE" value={form.PROJECT_CODE} onChange={editField} readOnly={editing} required />
          <FormField label="Project Name" name="NAME" value={form.NAME} onChange={editField} required />
          <FormField label="Mauja" name="MAUJA" value={form.MAUJA} onChange={editField} required />
          <FormField label="Khasara" name="KHASARA" value={form.KHASARA} onChange={editField} required />
          <FormField label="Taluka" name="TALUKA" value={form.TALUKA} onChange={editField} required />
          <FormField label="District" name="DISTRICT" value={form.DISTRICT} onChange={editField} required />
          <FormField label="Phn" name="PHN" value={form.PHN} onChange={editField} numeric required />
          <FormField label="No. of Plots" name="PLOTS_QTY" value={form.PLOTS_QTY} onChange={editField} numeric required />
          <div className="project-bv"><FormField label="BV Amount (Deduction %)" name="BV" value={form.BV} onChange={editField} wide numeric required /><div className="form-text text-danger">This charge is deducted from commission.</div></div>
          <FormField label="RERA No." name="RERA_NO" value={form.RERA_NO} onChange={editField} />
          <div className="project-select-field"><label className="form-label" htmlFor="pr-status">Sales / Status<span className="text-danger ms-1">*</span></label><select id="pr-status" name="TEMP_TYPE" className="form-select form-select-sm" value={form.TEMP_TYPE} onChange={editField} required>{statuses.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
          <div className="project-bank project-select-field"><SearchableSelect id="pr-bank" label="Select Bank" options={banks.map(bank => ({ value: fieldText(bank.SRNO), label: `${fieldText(bank.ACCOUNT_NAME)} (${fieldText(bank.BANK_NAME)}: ${fieldText(bank.BRANCH_NAME)})` }))} value={form.CP_ACCOUNT_CODE} onChange={value => setForm(old => ({ ...old, CP_ACCOUNT_CODE: value }))} placeholder="Select Bank" required /></div>
          <div className="project-field"><label className="form-label" htmlFor="pr-image">Project Image{(!editing || !form.IMG) && <span className="text-danger ms-1">*</span>}</label><input id="pr-image" ref={fileRef} className="form-control form-control-sm" type="file" accept="image/jpeg,image/png,image/gif" onChange={chooseImage} /><small className="text-muted">JPG / PNG / GIF · Max 2 MB{editing && form.IMG ? " · Optional for update" : ""}</small></div>
          <div className="project-preview-col"><div className="project-image-preview"><img src={imagePreview || imageLink(form.IMG)} alt="Project preview" onError={e => { if (!e.currentTarget.src.endsWith('/Content/projectimg.jpg')) e.currentTarget.src = url('/Content/projectimg.jpg'); }} /><span>{imageFile?.name || (editing ? 'Current project image' : 'Project image preview')}</span></div></div>
          <div className="project-remark"><label className="form-label" htmlFor="pr-remark">Project Details</label><textarea id="pr-remark" rows={2} name="REMARK" className="form-control form-control-sm" value={form.REMARK} onChange={editField} placeholder="Additional information (optional)" /></div>
          <div className="d-flex gap-2 project-form-actions"><button className={`btn ${editing ? 'btn-success' : 'btn-primary'} btn-sm flex-grow-1`} disabled={saving || editingLoading} type="submit"><i className="ri-save-3-line me-1" />{saving ? 'Saving...' : editing ? 'Update Project' : 'Save Project'}</button><button className="btn btn-light btn-sm" type="button" onClick={() => resetForm()} disabled={saving}>Reset</button></div>
        </div></form></div></section></dialog>}
      <div className="col-12"><section className="card project-panel"><header className="card-header bg-transparent d-flex align-items-center justify-content-between flex-wrap gap-2"><h5 className="card-title fs-15 mb-0"><i className="ri-file-list-3-line text-primary me-2" />Project List <span className="text-muted fs-13">({filtered.length} records)</span></h5><div className="d-flex gap-2 flex-wrap"><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => void exportReport('Copy')} disabled={loading || !filtered.length || exporting}><i className="ri-file-copy-line me-1" aria-hidden="true" />Copy</button><button type="button" className="btn btn-soft-success btn-sm" onClick={() => void exportReport('Excel')} disabled={loading || !filtered.length || exporting}><i className="ri-file-excel-2-line me-1" aria-hidden="true" />{exporting ? 'Exporting…' : 'Excel'}</button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => void exportReport('Export CSV')} disabled={loading || !filtered.length || exporting}><i className="ri-file-download-line me-1" aria-hidden="true" />Export CSV</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => void exportReport("Print")} disabled={loading || !filtered.length || exporting}><i className="ri-printer-line me-1" aria-hidden="true" />Print</button></div></header>
        <div className="card-body"><div className="d-flex gap-2 flex-wrap mb-3" role="group" aria-label="Project status filters">{[['Current', 'Active', countStatus(rows, 'current')], ['Inactive', 'Inactive', countStatus(rows, 'inactive')], ['All', 'All', rows.length]].map(([key, label, count]) => <button key={key} type="button" onClick={() => { setStatus(key); setPage(1); }} className={`btn btn-sm ${status === key ? 'btn-primary' : 'btn-soft-primary'}`}>{label} <span className="ms-1">{count}</span></button>)}</div>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"><label className="small text-muted d-flex align-items-center gap-2">Show <select className="form-select form-select-sm project-page-size" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}>{[10, 25, 50, 100].map(x => <option key={x} value={x}>{x}</option>)}</select> entries</label><div className="input-group input-group-sm project-search"><span className="input-group-text"><i className="ri-search-line" /></span><input className="form-control" type="search" aria-label="Search projects" placeholder="Search projects..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></div></div>
          <div className="table-responsive project-table-wrap"><table className="table table-bordered table-hover align-middle mb-0 project-table"><thead><tr>{columns.map(([key, label]) => <th key={key} scope="col" aria-sort={order.key === key ? (order.desc ? 'descending' : 'ascending') : 'none'}><button type="button" onClick={() => setOrder(x => ({ key, desc: x.key === key ? !x.desc : false }))} className="project-sort">{label}<i className={`ms-1 ${order.key === key ? (order.desc ? 'ri-arrow-down-line' : 'ri-arrow-up-line') : 'ri-arrow-up-down-line text-muted'}`} aria-hidden="true" /></button></th>)}<th scope="col">Action</th></tr></thead>
            <tbody>{visible.length ? visible.map((item, index) => <tr key={`${item.SRNO}-${index}`}><td>{item.SRNOXT ?? ((page - 1) * pageSize + index + 1)}</td><td>{fieldText(item.TDATE)}</td><td>{fieldText(item.COMPANY_NAME)}</td><td>{fieldText(item.PROJECT_CODE)}</td><td className="fw-medium">{fieldText(item.NAME)}</td><td>{fieldText(item.MAUJA)}</td><td>{fieldText(item.KHASARA)}</td><td>{[item.TALUKA, item.DISTRICT].filter(Boolean).join(', ')}</td><td>{fieldText(item.PHN)}</td><td>{fieldText(item.PLOTS_QTY)}</td><td>{fieldText(item.BV)}</td><td>{fieldText(item.RERA_NO)}</td><td>{fieldText(item.BANK_DTL)}</td><td><span className={`badge bg-${statusClass(item.TEMP_TYPE)}-subtle text-${statusClass(item.TEMP_TYPE)}`}>{fieldText(item.TEMP_TYPE) || '—'}</span></td><td>{canEdit ? <button type="button" className="btn btn-soft-info btn-sm" onClick={() => startEdit(item.SRNO)} disabled={editingLoading}><i className="ri-pencil-line me-1" />Edit</button> : <span className="text-muted small">View only</span>}</td></tr>) : <tr><td colSpan={columns.length + 1} className="text-center py-4 text-muted">{loading ? 'Loading...' : 'No projects found'}</td></tr>}</tbody>
          </table></div><div className="d-flex flex-wrap justify-content-between align-items-center mt-3 gap-2"><span className="small text-muted">Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} entries</span><div className="btn-group btn-group-sm"><button type="button" className="btn btn-light" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>Previous</button><button type="button" className="btn btn-soft-primary" disabled>{Math.min(page, pages)} / {pages}</button><button type="button" className="btn btn-light" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page >= pages}>Next</button></div></div>
        </div></section></div>
    </div>}
  </div></div>;
}
