import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPagePermission } from '../services/pagePermission.js';
import {
  getActiveWhatsAppBatch,
  getSendSmsWhatsAppPageData,
  getWhatsAppBatchStatus,
  processNextWhatsAppBatch,
  startWhatsAppBatch
} from '../services/sacchidanandApi.js';

export const menuId = 63;
const text = value => value == null ? '' : String(value);
const field = (row, key) => row?.[key] ?? row?.[key.toLowerCase()] ?? '';
const truthy = value => value === true || ['1', 'y', 'yes', 'true'].includes(text(value).trim().toLowerCase());
const formatTime = value => {
  const hours = Math.floor(value / 3600), minutes = Math.floor(value % 3600 / 60), seconds = value % 60;
  const two = number => String(number).padStart(2, '0');
  return `${hours ? `${two(hours)}:` : ''}${two(minutes)}:${two(seconds)}`;
};

export default function SendsmswhatsaapPage({ companySelection, menuList = [] }) {
  const cpCode = '0';
  const permission = getPagePermission(menuList, menuId);
  const [templates, setTemplates] = useState([]);
  const [recipients, setRecipients] = useState([]);
  const [selectedRecipient, setSelectedRecipient] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualMobile, setManualMobile] = useState('');
  const [imageSource, setImageSource] = useState('upload');
  const [imageFile, setImageFile] = useState(null);
  const [batch, setBatch] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const running = useRef(false);
  const busy = useRef(false);
  const timer = useRef(null);
  const imagePreview = useMemo(() => imageFile ? URL.createObjectURL(imageFile) : '', [imageFile]);
  const template = templates.find(row => text(field(row, 'TEMPLATE_ID')) === templateId);
  const imageTemplate = text(field(template, 'HTYPE')).toLowerCase() === 'image';
  const templateImage = text(field(template, 'IMAGE_URL')).trim();
  const requiresImage = truthy(field(template, 'IMAGE_REQUIRED'));
  const isManual = selectedRecipient === 'Manual';
  const selectedIndividual = recipients.find(row => `${text(field(row, 'TTYPE'))}|${text(field(row, 'MOBILE_NO'))}` === selectedRecipient);
  const recipientName = isManual ? manualName.trim() || '{{1}}' : text(field(selectedIndividual, 'RECIPIENT_NAME')).trim() || '{{1}}';
  const previewText = text(field(template, 'TEMPLATE_BODY')).replace(/\{\{1\}\}/g, recipientName);
  const storageKey = `sacchidanand_wa_batch_${cpCode}`;

  const loadStatus = useCallback(async batchId => {
    if (!cpCode || !batchId) return null;
    const result = await getWhatsAppBatchStatus(cpCode, batchId);
    const status = result?.data ?? result;
    setBatch(status);
    window.localStorage.setItem(storageKey, batchId);
    return status;
  }, [cpCode, storageKey]);

  useEffect(() => {
    if (!imagePreview) return undefined;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  useEffect(() => {
    if (!cpCode || !permission.canView) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getSendSmsWhatsAppPageData(cpCode, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setTemplates(Array.isArray(data?.templates) ? data.templates : []);
      setRecipients(Array.isArray(data?.recipients) ? data.recipients : []);
    }).catch(requestError => {
      if (!controller.signal.aborted) setError(requestError.message || 'Unable to load WhatsApp templates and recipients.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView]);

  useEffect(() => {
    if (!cpCode || !permission.canView) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const active = await getActiveWhatsAppBatch(cpCode);
        const batchId = text(active?.batchId || window.localStorage.getItem(storageKey)).trim();
        if (batchId && !cancelled) await loadStatus(batchId);
        else if (!cancelled) setBatch(null);
      } catch (requestError) {
        if (!cancelled) setError(requestError.message || 'Unable to check for an active WhatsApp batch.');
      }
    })();
    return () => { cancelled = true; };
  }, [cpCode, permission.canView, loadStatus, storageKey]);

  useEffect(() => {
    if (!sending) return undefined;
    const interval = window.setInterval(() => setElapsed(value => value + 1), 1000);
    return () => window.clearInterval(interval);
  }, [sending]);

  useEffect(() => () => {
    running.current = false;
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const sendNext = useCallback(async batchId => {
    if (!running.current || busy.current) return;
    busy.current = true;
    try {
      const result = await processNextWhatsAppBatch(cpCode, batchId);
      const status = result?.data ?? result;
      setBatch(status);
      if (status.completed) {
        running.current = false;
        setSending(false);
        setNotice(status.review > 0 ? 'Batch finished. Check uncertain messages before retrying.' : 'WhatsApp batch completed.');
        return;
      }
      if (running.current) timer.current = window.setTimeout(() => sendNext(batchId), Number(status.processing) > 0 ? 1200 : 250);
    } catch (requestError) {
      running.current = false;
      setSending(false);
      setError(requestError.message || 'Sending paused. Check the batch progress before resuming; uncertain messages are not automatically resent.');
      try { await loadStatus(batchId); } catch { /* The primary send error is already shown. */ }
    } finally {
      busy.current = false;
    }
  }, [cpCode, loadStatus]);

  async function startBatch(event) {
    event.preventDefault();
    if (!permission.canEdit || loading || sending) return;
    setError('');
    setNotice('');
    if (!selectedRecipient) return setError('Please select a recipient.');
    if (!templateId) return setError('Please select a WhatsApp template.');
    if (isManual) {
      if (!manualName.trim()) return setError('Enter the recipient name.');
      if (!/^[6-9]\d{9}$/.test(manualMobile.trim())) return setError('Enter a valid 10-digit mobile number.');
    }
    if (imageTemplate && imageSource === 'upload' && (!imageFile || imageFile.size === 0 || imageFile.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(imageFile.type)))
      return setError('Upload a valid JPG, PNG or WEBP image under 5 MB.');
    if (batch && !batch.completed && Number(batch.remaining) > 0)
      return setError('Please finish or resume the existing WhatsApp batch first.');
    if (!window.confirm(`Start a WhatsApp batch for ${selectedRecipient === 'Manual' ? 'the manual recipient' : selectedRecipient}?`)) return;

    const form = new FormData();
    form.append('cpCode', cpCode);
    form.append('templateId', templateId);
    form.append('recipient', selectedRecipient);
    form.append('manualName', manualName.trim());
    form.append('manualMobile', manualMobile.trim());
    form.append('imageSource', imageSource);
    if (imageFile) form.append('whatsAppImage', imageFile);
    setLoading(true);
    try {
      const result = await startWhatsAppBatch(form);
      const batchId = text(result?.batchId).trim();
      if (!batchId) throw new Error('The server did not return the created WhatsApp batch.');
      const initial = { batchId, total: Number(result.total) || 0, submitted: 0, failed: 0, remaining: Number(result.total) || 0, processing: 0, review: 0, completed: false };
      setBatch(initial);
      setElapsed(0);
      window.localStorage.setItem(storageKey, batchId);
      running.current = true;
      setSending(true);
      await sendNext(batchId);
    } catch (requestError) {
      setError(requestError.message || 'Unable to start the WhatsApp batch.');
      try {
        const active = await getActiveWhatsAppBatch(cpCode);
        if (active?.batchId) await loadStatus(active.batchId);
      } catch { /* Keep the batch creation error visible. */ }
    } finally {
      setLoading(false);
    }
  }

  async function pauseBatch() {
    running.current = false;
    setSending(false);
    if (batch?.batchId) {
      try { await loadStatus(batch.batchId); }
      catch (requestError) { setError(requestError.message || 'Unable to refresh batch progress.'); }
    }
  }

  function resumeBatch() {
    if (!batch?.batchId || sending || busy.current) return;
    setError('');
    setNotice('');
    running.current = true;
    setSending(true);
    sendNext(batch.batchId);
  }

  function changeTemplate(value) {
    const selected = templates.find(row => text(field(row, 'TEMPLATE_ID')) === value);
    setTemplateId(value);
    setImageFile(null);
    setImageSource(selected && !truthy(field(selected, 'IMAGE_REQUIRED')) && text(field(selected, 'IMAGE_URL')).trim() ? 'template' : 'upload');
  }

  function changeImage(event) {
    const file = event.target.files?.[0] || null;
    if (file && (file.size === 0 || file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      event.target.value = '';
      setImageFile(null);
      setError('Only JPG, PNG or WEBP images up to 5 MB are allowed.');
      return;
    }
    setError('');
    setImageFile(file);
  }

  const batchId = text(field(batch, 'BATCH_ID') || field(batch, 'batchId'));
  const total = Number(field(batch, 'TOTAL') || field(batch, 'total')) || 0;
  const submitted = Number(field(batch, 'SUBMITTED') || field(batch, 'submitted')) || 0;
  const failed = Number(field(batch, 'FAILED') || field(batch, 'failed')) || 0;
  const remaining = Number(field(batch, 'REMAINING') || field(batch, 'remaining')) || 0;
  const review = Number(field(batch, 'REVIEW') || field(batch, 'review')) || 0;
  const completed = truthy(field(batch, 'COMPLETED') || field(batch, 'completed'));
  const percentage = total ? Math.round((submitted + failed + review) * 100 / total) : 0;

  return <div className="page-content"><div className="container-fluid">
    <div className="mb-3"><h4 className="mb-1">Send SMS / WhatsApp</h4><p className="text-muted mb-0">Select recipients and an active template, then track or resume the saved sending batch.</p></div>
    {!permission.canView && <div className="alert alert-warning">You do not have permission to view Send SMS / WhatsApp.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {notice && <div className="alert alert-success py-2" role="status">{notice}</div>}
    {permission.canView && <div className="row justify-content-center"><div className="col-xl-7 col-lg-9">
      {loading && templates.length === 0 && <div className="card"><div className="card-body text-center text-muted">Loading templates and recipients…</div></div>}
      {!loading && templates.length === 0 && <div className="alert alert-warning">No active WhatsApp template found.</div>}
      {templates.length > 0 && <div className="card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-whatsapp-line me-2"/>Send WhatsApp</h5></div><div className="card-body">
        <form onSubmit={startBatch}>
          <div className="mb-3"><label className="form-label" htmlFor="wa-recipient">Select Recipient <span className="text-danger">*</span></label>
            <select id="wa-recipient" className="form-select" value={selectedRecipient} disabled={loading || sending} onChange={event => setSelectedRecipient(event.target.value)}>
              <option value="">-- Select Recipient --</option><option value="All">All (Executive, Customer, Franchise)</option><option value="Exective">All Executives</option><option value="Customer">All Customers</option><option value="Branch">All Franchise / Branch</option><option value="Manual">Other Mobile Number</option>
              {recipients.length > 0 && <optgroup label="Individual Recipients">{recipients.map((row, index) => <option key={`${text(field(row, 'TTYPE'))}-${text(field(row, 'MOBILE_NO'))}-${index}`} value={`${text(field(row, 'TTYPE'))}|${text(field(row, 'MOBILE_NO'))}`}>{text(field(row, 'NDTL')) || `${text(field(row, 'RECIPIENT_NAME'))} (${text(field(row, 'MOBILE_NO'))})`}</option>)}</optgroup>}
            </select>
          </div>
          {isManual && <div className="row"><div className="col-md-6 mb-3"><label className="form-label" htmlFor="wa-manual-name">Recipient Name <span className="text-danger">*</span></label><input id="wa-manual-name" className="form-control" maxLength="150" value={manualName} onChange={event => setManualName(event.target.value)} placeholder="Recipient name" disabled={sending}/></div>
            <div className="col-md-6 mb-3"><label className="form-label" htmlFor="wa-manual-mobile">Mobile Number <span className="text-danger">*</span></label><input id="wa-manual-mobile" className="form-control" type="tel" maxLength="15" value={manualMobile} onChange={event => setManualMobile(event.target.value)} placeholder="10-digit mobile number" disabled={sending}/></div></div>}
          <div className="mb-3"><label className="form-label" htmlFor="wa-template">WhatsApp Template <span className="text-danger">*</span></label>
            <select id="wa-template" className="form-select" value={templateId} disabled={loading || sending} onChange={event => changeTemplate(event.target.value)}><option value="">-- Select Template --</option>{templates.map(row => <option key={text(field(row, 'TEMPLATE_ID'))} value={text(field(row, 'TEMPLATE_ID'))}>{text(field(row, 'TEMPLATE_TITLE'))}</option>)}</select>
          </div>
          {imageTemplate && <div className="mb-3"><label className="form-label">WhatsApp Image{requiresImage ? ' *' : ''}</label>
            {!requiresImage && templateImage && <div className="form-check mb-2"><input className="form-check-input" type="radio" id="wa-image-template" name="wa-image-source" value="template" checked={imageSource === 'template'} onChange={() => { setImageSource('template'); setImageFile(null); }} disabled={sending}/><label className="form-check-label" htmlFor="wa-image-template">Use template image</label></div>}
            <div className="form-check mb-2"><input className="form-check-input" type="radio" id="wa-image-upload" name="wa-image-source" value="upload" checked={imageSource === 'upload'} onChange={() => setImageSource('upload')} disabled={sending}/><label className="form-check-label" htmlFor="wa-image-upload">Upload an image</label></div>
            {imageSource === 'upload' && <><input className="form-control" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={changeImage} disabled={sending}/><small className="text-muted">JPG, PNG or WEBP, maximum 5 MB.</small>{imagePreview && <img src={imagePreview} alt="WhatsApp image preview" className="d-block mt-2 rounded" style={{ maxWidth: 220, maxHeight: 180, objectFit: 'contain' }}/>}</>}
            {imageSource === 'template' && templateImage && <img src={templateImage} alt="Template image preview" className="d-block mt-2 rounded" style={{ maxWidth: 220, maxHeight: 180, objectFit: 'contain' }}/>}</div>}
          <div className="mb-3"><label className="form-label" htmlFor="wa-preview">Message Preview</label><textarea id="wa-preview" className="form-control" rows="7" value={previewText} readOnly placeholder="Select a template"/><small className="text-muted">{'{{1}}'} is replaced with each recipient's name automatically.</small></div>
          {permission.canEdit && <button type="submit" className="btn btn-primary w-100" disabled={loading || sending || (batch && !completed && remaining > 0)}><i className="ri-send-plane-fill me-1"/>{loading ? 'Preparing recipients…' : sending ? 'Sending WhatsApp…' : 'Send WhatsApp'}</button>}
          {!permission.canEdit && <div className="alert alert-warning mb-0">You have view-only access and cannot send WhatsApp messages.</div>}
        </form>
      </div></div>}
      {batch && <div className="card mt-3" aria-live="polite"><div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2"><h5 className="card-title mb-0">Live Sending Progress</h5><small className="text-muted">Sending time: {formatTime(elapsed)} · Batch {batchId.slice(0, 8)}</small></div><div className="card-body">
        <div className="row g-2 text-center"><div className="col-6 col-md-3"><div className="border rounded p-2"><small className="d-block text-muted">Total recipients</small><strong>{total}</strong></div></div><div className="col-6 col-md-3"><div className="border rounded p-2"><small className="d-block text-muted">Submitted</small><strong className="text-success">{submitted}</strong></div></div><div className="col-6 col-md-3"><div className="border rounded p-2"><small className="d-block text-muted">Remaining</small><strong className="text-primary">{remaining}</strong></div></div><div className="col-6 col-md-3"><div className="border rounded p-2"><small className="d-block text-muted">Failed</small><strong className="text-danger">{failed}</strong></div></div></div>
        <div className="small text-warning mt-2">Needs review (uncertain provider result): <strong>{review}</strong></div><div className="d-flex justify-content-between mt-3 mb-1"><small>{completed ? (review > 0 ? 'Finished — uncertain requests need review' : 'Batch completed') : sending ? 'Sending messages…' : 'Paused — ready to resume'}</small><small>{percentage}%</small></div>
        <div className="progress" style={{ height: 10 }}><div className="progress-bar bg-success" role="progressbar" style={{ width: `${percentage}%` }} aria-valuenow={percentage} aria-valuemin="0" aria-valuemax="100"/></div>
        {!completed && <div className="d-flex gap-2 mt-3">{sending ? <button type="button" className="btn btn-outline-secondary flex-fill" onClick={pauseBatch}>Pause</button> : <button type="button" className="btn btn-success flex-fill" disabled={!permission.canEdit || !batchId} onClick={resumeBatch}>Resume Sending</button>}</div>}
        <small className="text-muted d-block mt-2">Progress is saved in SQL Server, so you can resume after refreshing this page. Submitted means accepted by the provider, not confirmed delivered.</small>
      </div></div>}
    </div></div>}
  </div></div>;
}
