import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';
import ReportTable from '../components/ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { deleteUploadDocument, getUploadDocumentPageData, getUploadDocumentReport, saveUploadDocument, vite_url } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 46;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const two = value => String(value).padStart(2, '0');
const today = () => { const d = new Date(); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
const dateIso = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/);
  const local = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const digits = raw.match(/^(\d{2})(\d{2})(\d{4})$/);
  const m = local || digits;
  if (!iso && !m) return '';
  const [y, month, day] = (iso ? [iso[1], iso[2], iso[3]] : [m[3], m[2], m[1]]).map(Number);
  if (y < 1 || y > 9999 || month < 1 || month > 12 || day < 1) return '';
  const d = new Date(0); d.setFullYear(y, month - 1, day); d.setHours(12, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== month - 1 || d.getDate() !== day) return '';
  return `${String(y).padStart(4, '0')}-${two(month)}-${two(day)}`;
};
const dateDisplay = value => { const iso = dateIso(value); return iso ? `${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}` : text(value); };
const initialFilters = () => { const d = today(); return { fdate: d, tdate: d, search: '' }; };
const apiFilters = filters => ({ ...filters, fdate: dateIso(filters.fdate), tdate: dateIso(filters.tdate), search: filters.search.trim() || 'All' });
function EditableDate({ id, value, onChange }) {
  return <div className="input-group input-group-sm sor-date"><input id={id} className={`form-control${value.length >= 10 && !dateIso(value) ? ' is-invalid' : ''}`} type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10} value={value} onChange={event => onChange(event.target.value)} onBlur={() => { if (dateIso(value)) onChange(dateDisplay(value)); }}/><span className="input-group-text sor-calendar position-relative" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true"/><input type="date" aria-label={`Calendar for ${id.includes('from') ? 'From Date' : 'To Date'}`} value={dateIso(value)} onClick={event => { try { event.currentTarget.showPicker?.(); } catch {} }} onChange={event => onChange(dateDisplay(event.target.value))}/></span></div>;
}
const styles = `.sor-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.sor-page .card-body{padding:12px 15px}.sor-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}.sor-page .form-label{font-size:12px;font-weight:500;margin-bottom:4px}.sor-page .notice-preview{white-space:pre-line;line-height:1.6;font-size:13px}.sor-page .sor-date{flex-wrap:nowrap}.sor-page .sor-date>.form-control{min-width:0}.sor-calendar{min-width:34px;padding:0 9px;display:flex;align-items:center;justify-content:center;overflow:hidden}.sor-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.sor-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.sor-calendar:focus-within{outline:2px solid #8091c9;outline-offset:-2px}`;
const makeNotice = name => `Dear ${name || 'Customer'},\n\nSubject: Notice Regarding Outstanding EMI Payments for Your Purchased Plot\n\nThis is to formally inform you that, as per our records, certain EMI instalments towards the plot purchased by you in our layout remain outstanding.\n\nPlease find attached the notice detailing the outstanding amount, applicable payment terms, and the further course of action.\n\nYou are requested to review the attached notice and take the necessary action within the specified time period.\n\nPlease treat this matter as URGENT and IMPORTANT.\n\nRegards,\nJAI SACCHIDANAND REALITIES`;

export default function UploaddocumentPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Upload Document';
  const [customers, setCustomers] = useState([]);
  const [rows, setRows] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [type, setType] = useState('Document');
  const [remark, setRemark] = useState('');
  const [file, setFile] = useState(null);
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(() => apiFilters(initialFilters()));
  const [preview, setPreview] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadError, setUploadError] = useToastState('', 'error');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const customerOptions = useMemo(() => customers.map(row => ({ value: `${text(row.CUST_CODE)}|${text(row.PLOT_SRNO)}`, label: text(row.CUST_DETAILS) })), [customers]);
  const currentCustomer = useMemo(() => customers.find(row => `${text(row.CUST_CODE)}|${text(row.PLOT_SRNO)}` === selectedCustomer), [customers, selectedCustomer]);
  useEffect(() => {
    if (!cpCode || !permission.canView) { setCustomers([]); setRows([]); return; }
    const controller = new AbortController(); setError(''); setLoading(true);
    const initial = initialFilters(); const query = apiFilters(initial); setFilters(initial); setApplied(query); setCustomers([]); setRows([]);
    Promise.all([getUploadDocumentPageData(cpCode, controller.signal), getUploadDocumentReport(cpCode, query, controller.signal)])
      .then(([customerRows, documentRows]) => { if (!controller.signal.aborted) { setCustomers(customerRows.map(normalize)); setRows(documentRows.map(normalize)); } })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || 'Unable to load document data.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView]);
  useEffect(() => {
    setUploadOpen(false); setPreview(null); setSelectedCustomer(''); setType('Document'); setFile(null); setRemark(''); setUploadError('');
  }, [cpCode, permission.canView, permission.canEdit]);
  function openUpload() {
    setSelectedCustomer(''); setType('Document'); setFile(null); setRemark(''); setUploadError(''); setUploadOpen(true);
  }
  function closeUpload() { if (!busy) { setUploadOpen(false); setFile(null); setUploadError(''); } }
  useEffect(() => {
    if (!uploadOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = event => { if (event.key === 'Escape' && !busy) setUploadOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKey); };
  }, [uploadOpen, busy]);
  const accept = type === 'Notice' ? '.jpg,.jpeg,.png' : type === 'NoticePdf' ? '.pdf' : '.jpg,.jpeg,.png,.pdf';
  function selectType(value) {
    setType(value); setFile(null);
    if (value === 'Notice' || value === 'NoticePdf') setRemark(currentCustomer ? makeNotice(text(currentCustomer.CUST_DETAILS).replace(/\s*\[.*?\]/g, '').trim()) : '');
  }
  function selectCustomer(value) {
    setSelectedCustomer(value);
    if (type === 'Notice' || type === 'NoticePdf') {
      const customer = customers.find(row => `${text(row.CUST_CODE)}|${text(row.PLOT_SRNO)}` === value);
      setRemark(customer ? makeNotice(text(customer.CUST_DETAILS).replace(/\s*\[.*?\]/g, '').trim()) : '');
    }
  }
  async function searchReport(event) {
    event.preventDefault(); setError(''); setNotice('');
    const query = apiFilters(filters);
    if (!query.fdate || !query.tdate || query.fdate > query.tdate) return setError('Enter a valid From Date and To Date range (DD/MM/YYYY).');
    setApplied(query); setLoading(true);
    try { setRows((await getUploadDocumentReport(cpCode, query)).map(normalize)); }
    catch (err) { setError(err.message || 'Unable to load document details.'); }
    finally { setLoading(false); }
  }
  async function submitDocument(event) {
    event.preventDefault(); setUploadError(''); setError(''); setNotice('');
    if (!cpCode || !permission.canView || !permission.canEdit || busy) return;
    if (!currentCustomer) return setUploadError('Select a customer first.');
    if (!file) return setUploadError('Select an attachment.');
    if (!remark.trim()) return setUploadError('Please add a remark.');
    const allowed = type === 'Notice' ? ['jpg', 'jpeg', 'png'] : type === 'NoticePdf' ? ['pdf'] : ['jpg', 'jpeg', 'png', 'pdf'];
    if (!allowed.includes(file.name.split('.').pop().toLowerCase())) return setUploadError('The attachment file type does not match the selected type.');
    if (file.size > 3 * 1024 * 1024) return setUploadError('File must be less than 3 MB.');
    const body = new FormData(); body.append('cpCode', cpCode); body.append('customerCode', text(currentCustomer.CUST_CODE)); body.append('plotSrno', text(currentCustomer.PLOT_SRNO)); body.append('type', type); body.append('remark', remark.trim()); body.append('file', file);
    setBusy(true);
    try {
      const result = await saveUploadDocument(body); setNotice(result.message); setFile(null); setRemark(''); setUploadOpen(false);
      try { setRows((await getUploadDocumentReport(cpCode, applied)).map(normalize)); }
      catch (err) { setError(err.message || 'Document saved, but report refresh failed.'); }
    } catch (err) { setUploadError(err.message || 'Unable to upload the document.'); }
    finally { setBusy(false); }
  }
  async function removeDocument(row) {
    if (!permission.canDelete || !await confirmAction('Delete this document record?', { confirmButtonText: 'Yes, Delete' })) return;
    setBusy(true); setError('');
    const closeLoading = showLoadingAlert('Deleting...', 'Please wait while the document is being deleted.');
    try { const result = await deleteUploadDocument(cpCode, text(row.SRNO)); setNotice(result.message); setRows((await getUploadDocumentReport(cpCode, applied)).map(normalize)); }
    catch (err) { setError(err.message || 'Unable to delete this document.'); }
    finally { closeLoading(); setBusy(false); }
  }
  function fileUrl(row) {
    const path = text(row.DOWNLOAD_LINK || (row.IMG ? `/Images/Document/${row.IMG}` : ''));
    return /^https?:\/\//i.test(path) ? path : `${vite_url}/${path.replace(/^\/+/, '')}`;
  }
  const columns = [
    { label: 'Sr/No', key: 'SRNOXT' }, { label: 'Date', key: 'TDATE' }, { label: 'Name', key: 'NAME' },
    { label: 'Plot No.', key: 'PLOT_NO' }, { label: 'Mobile No', key: 'MOBILE_NO' },
    { label: 'Document', key: 'TTYPE', render: row => <button type="button" className={`btn btn-sm ${row.TTYPE === 'Notice' || row.TTYPE === 'NoticePdf' ? 'btn-soft-success' : 'btn-soft-primary'}`} onClick={() => setPreview(row)}><i className="ri-file-text-line me-1"/>{row.TTYPE === 'NoticePdf' ? 'Notice PDF' : row.TTYPE === 'Notice' ? 'Notice' : 'Document'}</button> },
    { label: 'Action', key: 'SRNO', render: row => permission.canDelete ? <button type="button" className="btn btn-sm btn-soft-danger" aria-label="Delete document" disabled={busy} onClick={() => removeDocument(row)}><i className="ri-delete-bin-line"/></button> : <span className="text-muted">View only</span> }
  ];
  return <div className="page-content sor-page"><style>{styles}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Upload and review customer documents and notices." onRefresh={() => setApplied(current => ({ ...current }))} refreshing={loading} actions={permission.canEdit && <button type="button" className="btn btn-primary btn-sm" disabled={busy || loading} onClick={openUpload}><i className="ri-add-line me-1"/>Upload Document</button>}/>
    {!cpCode && <div className="alert alert-warning">Select a company to manage documents.</div>}
    {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Upload Document.</div>}
    {cpCode && permission.canView && <>
      <section className="card"><div className="card-body"><form className="row align-items-end g-2" onSubmit={searchReport}>
        <div className="col-6 col-lg-2"><label className="form-label" htmlFor="document-from-date">From Date</label><EditableDate id="document-from-date" value={filters.fdate} onChange={date => setFilters(value => ({ ...value, fdate: date }))}/></div>
        <div className="col-6 col-lg-2"><label className="form-label" htmlFor="document-to-date">To Date</label><EditableDate id="document-to-date" value={filters.tdate} onChange={date => setFilters(value => ({ ...value, tdate: date }))}/></div>
        <div className="col-12 col-lg-5"><label className="form-label" htmlFor="document-search">Search by Plot No / Name / Mobile</label><input id="document-search" className="form-control form-control-sm" value={filters.search} onChange={event => setFilters(value => ({ ...value, search: event.target.value }))} maxLength={100}/></div>
        <div className="col-12 col-lg-2 d-grid"><button className="btn btn-primary btn-sm" type="submit" disabled={loading}>Search</button></div>
      </form></div></section>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <ReportTable title="Documents Details" rows={rows} columns={columns} loading={loading} emptyText="No documents found."/>
    </>}
    {cpCode && permission.canView && permission.canEdit && uploadOpen && <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="upload-document-title" style={{ background: 'rgba(0,0,0,.45)' }}><div className="modal-dialog modal-dialog-centered modal-lg"><div className="modal-content"><div className="modal-header"><h5 className="modal-title" id="upload-document-title">Upload Document</h5><button type="button" className="btn-close" aria-label="Close" disabled={busy} onClick={closeUpload}/></div><div className="modal-body">{uploadError && <div className="alert alert-danger py-2" role="alert">{uploadError}</div>}<form className="row g-3" onSubmit={submitDocument}>
        <div className="col-12 col-md-6"><SearchableSelect id="document-customer" label="Select Customer / Plot No *" options={customerOptions} value={selectedCustomer} onChange={selectCustomer} disabled={busy || loading} placeholder="Search or select customer"/></div>
        <div className="col-12 col-md-6"><label className="form-label" htmlFor="document-type">Type <span className="text-danger">*</span></label><select id="document-type" className="form-select form-select-sm" value={type} onChange={event => selectType(event.target.value)} disabled={busy}><option value="Document">Document</option><option value="Notice">Notice (Image)</option><option value="NoticePdf">Notice (PDF)</option></select></div>
        <div className="col-12"><label className="form-label" htmlFor="document-file">Attachment <span className="text-danger">*</span></label><input key={type} id="document-file" type="file" className="form-control form-control-sm" accept={accept} onChange={event => setFile(event.target.files?.[0] || null)} disabled={busy}/><small className="text-muted">Maximum size 3 MB.</small></div>
        {type !== 'Document' && <div className="col-12"><label className="form-label">Notice Preview</label><div className="notice-preview border rounded bg-light p-3">{remark || 'Select a customer to generate the notice.'}</div><small className="text-muted">Notice is saved with the document; WhatsApp delivery is not performed from this React page.</small></div>}
        <div className="col-12">{type === 'Document' && <><label className="form-label" htmlFor="document-remark">Remark <span className="text-danger">*</span></label><textarea id="document-remark" className="form-control form-control-sm" rows="3" value={remark} onChange={event => setRemark(event.target.value)} maxLength={4000} disabled={busy}/></>}</div>
        <div className="col-12 d-flex justify-content-end gap-2"><button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={closeUpload}>Close</button><button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Please wait…' : type === 'Document' ? 'Upload Document' : 'Save Notice'}</button></div>
      </form></div></div></div></div>}
    {preview && <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Document preview" style={{ background: 'rgba(0,0,0,.45)' }}><div className="modal-dialog modal-dialog-centered modal-lg"><div className="modal-content"><div className="modal-header"><h5 className="modal-title">{text(preview.TTYPE)} — {text(preview.NAME)}</h5><button type="button" className="btn-close" aria-label="Close" onClick={() => setPreview(null)}/></div><div className="modal-body p-2">{/\.pdf(?:$|[?#])/i.test(fileUrl(preview)) ? <iframe title="PDF preview" src={fileUrl(preview)} style={{ width: '100%', height: '65vh', border: 0 }}/> : <div className="text-center"><img src={fileUrl(preview)} alt="Document preview" style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain' }}/></div>}<div className="mt-3 p-3 border rounded bg-light" style={{ whiteSpace: 'pre-line' }}><strong>Remark</strong><div>{text(preview.REMARK)}</div></div></div><div className="modal-footer"><a href={fileUrl(preview)} className="btn btn-primary" target="_blank" rel="noreferrer" download><i className="ri-download-2-line me-1"/>Download</a><button type="button" className="btn btn-light" onClick={() => setPreview(null)}>Close</button></div></div></div></div>}
  </div></div>;
}
