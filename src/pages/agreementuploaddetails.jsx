import React, { useEffect, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ReportTable from '../components/ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { deleteAgreementUploadImage, getAgreementUploadDetails, getAgreementUploadImages, getAgreementUploadPreview, saveAgreementUploadImage, vite_url } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 37;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const assetUrl = value => {
  const path = text(value);
  if (/^https?:\/\//i.test(path)) return path;
  return `${vite_url}/${(path.includes('/') ? path : `UploadImages/Product/${path}`).replace(/^\/+/, '')}`;
};
const styles = `.sor-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.sor-page .card-body{padding:12px 15px}.sor-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}.sor-page .form-label{font-size:12px;font-weight:500;margin-bottom:4px}.sor-page .image-card{border:1px solid #e9ebec;border-radius:6px;padding:12px}.sor-page .image-card img{height:170px;width:100%;object-fit:contain;background:#f8f9fa}`;

export default function AgreementuploaddetailsPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Agreement Upload Details';
  const [status, setStatus] = useState('1');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [images, setImages] = useState([]);
  const [target, setTarget] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fileByPage, setFileByPage] = useState({});
  const loadRows = async () => {
    if (!cpCode || !permission.canView) return;
    setLoading(true); setError('');
    try { setRows((await getAgreementUploadDetails(cpCode, status)).map(normalize)); }
    catch (err) { setRows([]); setError(err.message || 'Unable to load agreement details.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { setRows([]); loadRows(); }, [cpCode, permission.canView, status]);
  async function showImages(row) {
    setTarget(row); setImages([]); setError(''); setBusy(true);
    try { setImages((await getAgreementUploadImages(cpCode, text(row.SRNO))).map(normalize)); }
    catch (err) { setError(err.message || 'Unable to load agreement images.'); }
    finally { setBusy(false); }
  }
  async function showPreview(row) {
    setError(''); setBusy(true); setPreview({ row, html: '' });
    try { setPreview({ row, html: await getAgreementUploadPreview(cpCode, text(row.SRNO)) }); }
    catch (err) { setPreview(null); setError(err.message || 'Unable to load agreement preview.'); }
    finally { setBusy(false); }
  }
  async function uploadImage(itemCode) {
    const file = fileByPage[itemCode];
    if (!file) return setError('Choose an image before uploading.');
    const form = new FormData(); form.append('cpCode', cpCode); form.append('srno', text(target.SRNO)); form.append('itemCode', String(itemCode)); form.append('file', file);
    setBusy(true); setError(''); setNotice('');
    const closeLoading = showLoadingAlert('Uploading...', 'Please wait while the image is uploading.');
    try { const result = await saveAgreementUploadImage(form); setNotice(result.message); setFileByPage(value => ({ ...value, [itemCode]: null })); setImages((await getAgreementUploadImages(cpCode, text(target.SRNO))).map(normalize)); }
    catch (err) { setError(err.message || 'Unable to save agreement image.'); }
    finally { closeLoading(); setBusy(false); }
  }
  async function removeImage(itemCode) {
    if (!await confirmAction('Delete this agreement page image?', { confirmButtonText: 'Yes, Delete' })) return;
    setBusy(true); setError('');
    const closeLoading = showLoadingAlert('Deleting...', 'Please wait while the agreement image is being deleted.');
    try { await deleteAgreementUploadImage(cpCode, text(target.SRNO), text(itemCode)); setImages((await getAgreementUploadImages(cpCode, text(target.SRNO))).map(normalize)); setNotice('Agreement image deleted successfully.'); }
    catch (err) { setError(err.message || 'Unable to delete agreement image.'); }
    finally { closeLoading(); setBusy(false); }
  }
  const columns = [
    { label: 'Sr/No', key: 'SRNOXT' }, { label: 'Booking/Agreement Date', key: 'BOOKING_DATE' },
    { label: 'Customer', key: 'NAME_DTL' }, { label: 'Mobile No', key: 'MOBILE_NO' },
    { label: 'Plot No [Project Code]', key: 'PLOT_NO' }, { label: 'Executive', key: 'EXECTIVE' },
    { label: 'Agreement', key: 'SRNO', render: row => <button type="button" className="btn btn-sm btn-soft-primary" onClick={() => showPreview(row)}><i className="ri-file-text-line me-1"/>View Agreement</button> },
    { label: 'Update', key: 'SRNO', render: row => permission.canEdit ? <button type="button" className="btn btn-sm btn-soft-primary" onClick={() => showImages(row)}><i className="ri-upload-2-line me-1"/>Upload</button> : <span className="text-muted">View only</span> }
  ];
  return <div className="page-content sor-page"><style>{styles}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review agreement records and upload agreement page images." onRefresh={() => void loadRows()} refreshing={loading}/>
    {!cpCode && <div className="alert alert-warning">Select a company to view agreement uploads.</div>}
    {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Agreement Upload Details.</div>}
    {cpCode && permission.canView && <>
      <section className="card"><div className="card-body"><form className="row align-items-end g-2" onSubmit={event => { event.preventDefault(); loadRows(); }}>
        <div className="col-12 col-md-4"><label className="form-label" htmlFor="agreement-upload-status">Type</label><select id="agreement-upload-status" className="form-select form-select-sm" value={status} onChange={event => setStatus(event.target.value)}><option value="0">All Customers</option><option value="1">Not Updated Customers</option><option value="2">Updated Customers</option></select></div>
        <div className="col-12 col-md-2 d-grid"><button type="submit" className="btn btn-primary btn-sm" disabled={loading}><i className={loading ? 'ri-loader-4-line me-1' : 'ri-search-line me-1'}/>Search</button></div>
      </form></div></section>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <ReportTable title="Agreement Upload Details" rows={rows} columns={columns} loading={loading} emptyText="No agreement records found for this status."/>
    </>}
    {target && <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Agreement images" style={{ background: 'rgba(0,0,0,.45)' }}><div className="modal-dialog modal-dialog-centered modal-lg"><div className="modal-content"><div className="modal-header"><h5 className="modal-title">Agreement Images — {text(target.NAME_DTL)}</h5><button type="button" className="btn-close" aria-label="Close" disabled={busy} onClick={() => setTarget(null)}/></div><div className="modal-body"><div className="row g-3">{images.map(image => <div className="col-12 col-md-6" key={text(image.RCODE)}><div className="image-card"><div className="d-flex justify-content-between align-items-center mb-2"><strong>Page {text(image.RCODE)}</strong>{permission.canEdit && <button type="button" className="btn btn-sm btn-soft-danger" disabled={busy} onClick={() => removeImage(image.RCODE)}><i className="ri-delete-bin-line me-1"/>Delete</button>}</div><a href={assetUrl(image.IMG)} target="_blank" rel="noreferrer"><img src={assetUrl(image.IMG)} alt={`Agreement page ${text(image.RCODE)}`}/></a></div></div>)}
      {permission.canEdit && <div className="col-12 col-md-6"><div className="image-card"><label className="form-label" htmlFor="agreement-image">Add Agreement Page</label><input id="agreement-image" type="file" className="form-control form-control-sm" accept=".jpg,.jpeg,.png,.gif" disabled={busy} onChange={event => setFileByPage(value => ({ ...value, [Math.max(1, ...images.map(image => Number(image.RCODE) || 0)) + 1]: event.target.files?.[0] || null }))}/><button type="button" className="btn btn-primary btn-sm mt-2" disabled={busy || !Object.values(fileByPage).some(Boolean)} onClick={() => uploadImage(Math.max(1, ...images.map(image => Number(image.RCODE) || 0)) + 1)}>{busy ? 'Please wait…' : 'Upload Image'}</button><small className="d-block text-muted mt-2">JPG, PNG or GIF · maximum 2 MB</small></div></div>}
      </div>{busy && <div className="text-center text-muted mt-3">Please wait…</div>}</div><div className="modal-footer"><button type="button" className="btn btn-light" disabled={busy} onClick={() => setTarget(null)}>Close</button></div></div></div></div>}
    {preview && <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Agreement preview" style={{ background: 'rgba(0,0,0,.45)' }}><div className="modal-dialog modal-dialog-centered modal-xl" style={{ maxWidth: '95vw' }}><div className="modal-content" style={{ height: '90vh' }}><div className="modal-header"><h5 className="modal-title">Agreement — {text(preview.row.NAME_DTL)}</h5><button type="button" className="btn-close" aria-label="Close" onClick={() => setPreview(null)}/></div><div className="modal-body p-0" style={{ minHeight: 0 }}>{busy ? <div className="p-4 text-center">Loading agreement…</div> : <iframe title="Agreement preview" srcDoc={preview.html} sandbox="allow-same-origin" style={{ width: '100%', height: '100%', border: 0 }}/>}</div><div className="modal-footer"><button type="button" className="btn btn-primary" onClick={() => document.querySelector('iframe[title="Agreement preview"]')?.contentWindow?.print()}><i className="ri-printer-line me-1"/>Print Agreement</button><button type="button" className="btn btn-light" onClick={() => setPreview(null)}>Close</button></div></div></div></div>}
  </div></div>;
}
