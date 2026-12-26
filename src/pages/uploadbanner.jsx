
import React, { useEffect, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { getPagePermission } from '../services/pagePermission.js';
import { getUploadBannerDetails, inactiveUploadBanner, saveUploadBanner, vite_url } from '../services/sacchidanandApi.js';

export const menuId = 26;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const assetUrl = value => {
  const image = text(value).trim();
  if (!image) return '';
  if (/^https?:\/\//i.test(image)) return image;
  const queryIndex = image.indexOf('?');
  const imagePath = queryIndex >= 0 ? image.substring(0, queryIndex) : image;
  const query = queryIndex >= 0 ? image.substring(queryIndex + 1) : '';
  const fileName = imagePath.replace(/\\/g, '/').split('/').pop();
  if (!fileName) return '';
  const base = text(import.meta.env.VITE_PROJECT_URL || vite_url).replace(/\/+$/, '');
  const url = new URL(`${base}/UploadImages/${encodeURIComponent(fileName)}`, window.location.origin);
  if (query) url.searchParams.set('v', query);
  return url.toString();
};
const styles = `
.banner-gallery .gallery-card{height:100%;border:1px solid var(--bs-border-color,#e9ebec);border-radius:10px;overflow:hidden;transition:.2s}
.banner-gallery .gallery-card:hover{box-shadow:0 5px 20px rgba(0,0,0,.08)}
.banner-gallery .image-wrapper{position:relative;background:var(--bs-tertiary-bg,#f5f6f8);overflow:hidden}
.banner-gallery .banner-image{width:100%;height:230px;object-fit:contain;display:block}
.banner-gallery .remove-image{position:absolute;right:10px;top:10px;z-index:2;width:35px;height:35px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#fff;color:#f06548;border:0;box-shadow:0 2px 8px rgba(0,0,0,.15);font-size:18px;transition:.2s}
.banner-gallery .remove-image:hover{background:#f06548;color:#fff}
.banner-gallery .add-card{min-height:295px;width:100%;height:100%;border:2px dashed #c8ced8;border-radius:10px;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;color:inherit;transition:.2s}
.banner-gallery .add-card:hover,.banner-gallery .add-card.dragging{border-color:#405189;background:rgba(64,81,137,.06)}
.banner-gallery .upload-icon{width:65px;height:65px;border-radius:50%;background:rgba(64,81,137,.1);color:#405189;display:flex;align-items:center;justify-content:center;font-size:32px;margin-bottom:15px}
.banner-gallery .image-placeholder{height:230px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#878a99}
.banner-gallery .image-placeholder i{font-size:35px}
.banner-gallery .banner-message{white-space:pre-wrap;overflow-wrap:anywhere}
.banner-gallery .dialog-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px}
.banner-gallery .confirm-dialog{width:100%;max-width:440px;background:var(--vz-card-bg,var(--bs-body-bg,#fff));border-radius:12px;padding:30px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.15);animation:bannerPopup .2s ease}
.banner-gallery .warning-icon{width:75px;height:75px;border:3px solid #f7b84b;border-radius:50%;color:#f7b84b;font-size:45px;display:flex;align-items:center;justify-content:center;margin:0 auto 20px}
.banner-gallery .success-icon{width:75px;height:75px;border:3px solid #0ab39c;border-radius:50%;color:#0ab39c;font-size:45px;display:flex;align-items:center;justify-content:center;margin:0 auto 20px}
.banner-gallery .confirm-preview{width:100%;height:85px;object-fit:contain;background:var(--bs-tertiary-bg,#f5f6f8);border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}
.banner-gallery .preview-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-height:190px;overflow-y:auto;margin:18px 0}
.banner-gallery .loading-spinner{width:55px;height:55px;border-width:4px}
.banner-gallery button:disabled{cursor:not-allowed;opacity:.6}
@keyframes bannerPopup{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:scale(1)}}
@media(max-width:576px){.banner-gallery .banner-image{height:190px}.banner-gallery .add-card{min-height:220px}.banner-gallery .confirm-dialog{padding:22px}}
`;
function BannerImage({ src, title }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  if (!src || failed) return <div className="image-placeholder"><i className="ri-image-line"/><span>Image unavailable</span></div>;
  return <img className="banner-image" src={src} alt={title} loading="lazy" onError={() => setFailed(true)}/>;
}
function FilePreview({ file }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  return url ? <img className="confirm-preview" src={url} alt={file.name} title={file.name}/> : null;
}
export default function UploadbannerPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const canEdit = permission.canView && permission.canEdit;
  const fileInputRef = useRef(null);
  const nextId = useRef(0);
  const requestVersion = useRef(0);
  const operationLock = useRef(false);
  const currentCompany = useRef(cpCode);
  currentCompany.current = cpCode;
  const [rows, setRows] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadConfirm, setUploadConfirm] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [successMessage, setSuccessMessage] = useToastState('', 'success');
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useToastState('', 'error');
  const busy = uploading || removing;
  const percentage = progress.total ? Math.round(progress.current / progress.total * 100) : 0;

  async function loadBanners() {
    if (!cpCode || !permission.canView) return;
    const version = ++requestVersion.current;
    setLoading(true);
    try {
      const response = await getUploadBannerDetails(cpCode);
      if (response?.success === false) throw new Error(response.message || 'Unable to load banners.');
      const data = Array.isArray(response) ? response : response?.data;
      if (!Array.isArray(data)) throw new Error('Invalid banner response.');
      if (version === requestVersion.current) setRows(data.map(normalize).filter(row => text(row.FLAG).trim().toUpperCase() === 'Y'));
    } catch (err) {
      if (version === requestVersion.current) setError(err.message || 'Unable to load banners.');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }
  useEffect(() => {
    setRows([]); setSelectedFiles([]); setUploadConfirm(false); setRemoveTarget(null); setSuccessMessage(''); setError(''); setLoading(false);
    void loadBanners();
    return () => { requestVersion.current++; };
  }, [cpCode, permission.canView]);

  function openFileSelector() {
    if (!cpCode || !canEdit || busy || loading || uploadConfirm || removeTarget || successMessage) return;
    fileInputRef.current?.click();
  }
  function selectImages(fileList) {
    if (!cpCode || !canEdit || busy || loading || uploadConfirm || removeTarget || successMessage) return;
    setError('');
    const validFiles = [], invalidFiles = [];
    Array.from(fileList || []).forEach(file => {
      if (!['image/jpeg', 'image/png', 'image/gif'].includes(file.type) || file.size === 0 || file.size > 2 * 1024 * 1024) {
        invalidFiles.push(file.name);
        return;
      }
      if (!validFiles.some(item => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)) validFiles.push({ id: ++nextId.current, file });
    });
    if (invalidFiles.length) setError(`Invalid images: ${invalidFiles.join(', ')}. Only JPG, PNG and GIF up to 2 MB are allowed.`);
    if (!validFiles.length) return;
    setSelectedFiles(validFiles);
    setUploadConfirm(true);
  }
  function cancelUpload() {
    if (busy) return;
    setSelectedFiles([]);
    setUploadConfirm(false);
    setProgress({ current: 0, total: 0 });
  }
  async function uploadImages() {
    if (!cpCode || !canEdit || busy || loading || operationLock.current || !selectedFiles.length) return;
    operationLock.current = true;
    const uploadCompany = cpCode;
    const queue = [...selectedFiles];
    setUploading(true); setSuccessMessage(''); setProgress({ current: 0, total: queue.length });
    let successCount = 0;
    const failedFiles = [];
    try {
      for (let i = 0; i < queue.length; i++) {
        if (currentCompany.current !== uploadCompany) break;
        const item = queue[i];
        const form = new FormData();
        form.append('cpCode', uploadCompany);
        form.append('message', '');
        form.append('file', item.file);
        try {
          const result = await saveUploadBanner(form);
          if (result?.success === false) throw new Error(result.message || 'Upload failed.');
          successCount++;
        } catch (err) {
          failedFiles.push(`${item.file.name}: ${err.message || 'Upload failed.'}`);
        }
        setProgress({ current: i + 1, total: queue.length });
      }
      if (currentCompany.current === uploadCompany) {
        setSelectedFiles([]);
        setUploadConfirm(false);
        if (failedFiles.length) setError(current => [current, ...failedFiles].filter(Boolean).join('\n'));
        await loadBanners();
        if (currentCompany.current === uploadCompany && successCount) setSuccessMessage(`${successCount} banner image${successCount === 1 ? '' : 's'} uploaded successfully.${failedFiles.length ? ` ${failedFiles.length} failed.` : ''}`);
      }
    } finally {
      setUploading(false);
      operationLock.current = false;
    }
  }
  async function removeBanner() {
    if (!removeTarget || !cpCode || !canEdit || busy || operationLock.current) return;
    operationLock.current = true;
    const target = removeTarget, removeCompany = cpCode;
    setRemoving(true); setError(''); setSuccessMessage('');
    try {
      const result = await inactiveUploadBanner(removeCompany, text(target.SRNO));
      if (result?.success === false) throw new Error(result.message || 'Unable to remove banner.');
      if (currentCompany.current === removeCompany) {
        setRows(current => current.filter(row => text(row.SRNO) !== text(target.SRNO)));
        setRemoveTarget(null);
        await loadBanners();
        if (currentCompany.current === removeCompany) setSuccessMessage(result?.message || 'Banner removed successfully.');
      }
    } catch (err) {
      if (currentCompany.current === removeCompany) {
        setError(err.message || 'Unable to remove banner.');
        setRemoveTarget(null);
      }
    } finally {
      setRemoving(false);
      operationLock.current = false;
    }
  }
  useEffect(() => {
    function handleEscape(event) {
      if (event.key !== 'Escape' || busy) return;
      if (uploadConfirm) cancelUpload();
      else if (removeTarget) setRemoveTarget(null);
      else if (successMessage) setSuccessMessage('');
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [busy, uploadConfirm, removeTarget, successMessage]);

  return <div className="page-content banner-gallery">
    <style>{styles}</style>
    <div className="container-fluid">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <div>
          <h4 className="mb-1">Upload Banner</h4>
          <p className="text-muted mb-0">Manage your application banner images.</p>
        </div>
        {cpCode && permission.canView && <div className="d-flex gap-2">
          <button type="button" className="btn btn-soft-secondary btn-sm" disabled={busy || loading} onClick={() => { setError(''); void loadBanners(); }}>
            <i className="ri-refresh-line me-1"/>Refresh
          </button>
          {canEdit && <button type="button" className="btn btn-primary btn-sm" disabled={busy || loading} onClick={openFileSelector}>
            <i className="ri-add-line me-1"/>Add Images
          </button>}
        </div>}
      </div>
      <input ref={fileInputRef} type="file" multiple accept="image/jpeg,image/png,image/gif" className="d-none" disabled={busy || !canEdit} onChange={event => { selectImages(event.target.files); event.target.value = ''; }}/>
      {!cpCode && <div className="alert alert-warning">Select a company to manage banners.</div>}
      {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view banners.</div>}
      {error && <div className="alert alert-danger alert-dismissible" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
        <i className="ri-error-warning-line me-2"/>{error}
        <button type="button" className="btn-close" aria-label="Close error" onClick={() => setError('')}/>
      </div>}
      {cpCode && permission.canView && <>
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h5 className="mb-0">Banner Gallery</h5>
          <span className="text-muted small">{rows.length} Images</span>
        </div>
        {loading && !rows.length ? <div className="card">
          <div className="card-body text-center py-5">
            <div className="spinner-border text-primary" role="status"/>
            <p className="text-muted mt-3 mb-0">Loading banners...</p>
          </div>
        </div> : <div className="row g-3">
          {rows.map((row, index) => <div className="col-12 col-md-6 col-xl-4" key={text(row.SRNO)}>
            <div className="card gallery-card mb-0">
              <div className="image-wrapper">
                <BannerImage src={assetUrl(row.IMG)} title={`Banner ${index + 1}`}/>
                {canEdit && <button type="button" className="remove-image" title="Remove banner" aria-label={`Remove banner ${index + 1}`} disabled={busy || loading} onClick={() => setRemoveTarget(row)}>
                  <i className="ri-delete-bin-6-line"/>
                </button>}
              </div>
              <div className="card-body py-3">
                <div className="d-flex align-items-center justify-content-between">
                  <h6 className="mb-0">Banner {index + 1}</h6>
                  {assetUrl(row.IMG) && <a href={assetUrl(row.IMG)} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-soft-primary" title="View full image" aria-label="View full image">
                    <i className="ri-eye-line"/>
                  </a>}
                </div>
                {text(row.MSG).trim() && <p className="text-muted banner-message mt-2 mb-0">{text(row.MSG)}</p>}
              </div>
            </div>
          </div>)}
          {canEdit && <div className="col-12 col-md-6 col-xl-4">
            <button type="button" className={`add-card ${dragging ? 'dragging' : ''}`} disabled={busy || loading} onClick={openFileSelector} onDragOver={event => { event.preventDefault(); if (!busy && !loading) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); selectImages(event.dataTransfer.files); }}>
              <div className="upload-icon"><i className="ri-image-add-line"/></div>
              <h5>Add Images</h5>
              <p className="text-muted mb-2">Click or drag images here</p>
              <small className="text-muted">JPG, PNG, GIF</small>
              <small className="text-muted">Maximum 2 MB per image</small>
            </button>
          </div>}
          {!rows.length && !canEdit && <div className="col-12">
            <div className="card">
              <div className="card-body text-center py-5">
                <i className="ri-image-line text-muted" style={{ fontSize: 40 }}/>
                <p className="text-muted mt-2 mb-0">No banner images available.</p>
              </div>
            </div>
          </div>}
        </div>}
      </>}
    </div>
    {(uploadConfirm || uploading) && <div className="dialog-backdrop">
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="upload-banner-title">
        {uploading ? <>
          <div className="spinner-border text-primary loading-spinner mb-4" role="status"/>
          <h4 id="upload-banner-title" className="mb-3">Uploading Images...</h4>
          <p className="text-muted mb-4">Please wait while your banner images are uploaded.</p>
          <div className="d-flex align-items-center justify-content-between mb-2">
            <small className="text-muted">{progress.current} of {progress.total} images processed</small>
            <small className="fw-semibold">{percentage}%</small>
          </div>
          <div className="progress mb-3" style={{ height: 8 }}>
            <div className="progress-bar progress-bar-striped progress-bar-animated" role="progressbar" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} style={{ width: `${percentage}%` }}/>
          </div>
          <small className="text-muted">Please do not close or refresh this page.</small>
        </> : <>
          <div className="warning-icon"><i className="ri-error-warning-line"/></div>
          <h4 id="upload-banner-title" className="mb-3">Are you sure?</h4>
          <p className="text-muted mb-2">Do you want to upload {selectedFiles.length === 1 ? 'this banner image' : `these ${selectedFiles.length} banner images`}?</p>
          <div className="preview-grid">
            {selectedFiles.map(item => <FilePreview key={item.id} file={item.file}/>)}
          </div>
          <div className="d-flex justify-content-center gap-2 mt-4">
            <button type="button" className="btn btn-light" autoFocus onClick={cancelUpload}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={!canEdit || busy || loading} onClick={uploadImages}>
              <i className="ri-upload-cloud-line me-1"/>Yes, Upload
            </button>
          </div>
        </>}
      </div>
    </div>}
    {removeTarget && <div className="dialog-backdrop">
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="remove-banner-title">
        {removing ? <>
          <div className="spinner-border text-danger loading-spinner mb-4" role="status"/>
          <h4 id="remove-banner-title" className="mb-3">Removing Image...</h4>
          <p className="text-muted mb-0">Please wait while the banner is removed.</p>
        </> : <>
          <div className="warning-icon"><i className="ri-error-warning-line"/></div>
          <h4 id="remove-banner-title" className="mb-3">Are you sure?</h4>
          <p className="text-muted">Do you want to remove this banner image? It will no longer appear in the application.</p>
          {assetUrl(removeTarget.IMG) && <img src={assetUrl(removeTarget.IMG)} alt="Banner to remove" className="confirm-preview" style={{ height: 120 }}/>}
          <div className="d-flex justify-content-center gap-2 mt-4">
            <button type="button" className="btn btn-light" autoFocus onClick={() => setRemoveTarget(null)}>Cancel</button>
            <button type="button" className="btn btn-danger" disabled={!canEdit || busy} onClick={removeBanner}>
              <i className="ri-delete-bin-line me-1"/>Yes, Remove
            </button>
          </div>
        </>}
      </div>
    </div>}
    {successMessage && !busy && <div className="dialog-backdrop">
      <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="banner-success-title">
        <div className="success-icon"><i className="ri-check-line"/></div>
        <h4 id="banner-success-title" className="mb-3">Success!</h4>
        <p className="text-muted">{successMessage}</p>
        <button type="button" className="btn btn-success px-4 mt-2" autoFocus onClick={() => setSuccessMessage('')}>OK</button>
      </div>
    </div>}
  </div>;
}
