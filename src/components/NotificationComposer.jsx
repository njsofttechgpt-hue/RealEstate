import React, { useEffect, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { getNotificationPageData, sendAdminNotification } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';

const emptyForm = { recipient: '', title: '', body: '' };
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));

export default function NotificationComposer({ cpCode, canEdit, modal = false, onClose, onSent }) {
  const [recipients, setRecipients] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getNotificationPageData(cpCode).then(data => {
      if (active) setRecipients((data?.recipients || []).map(normalize));
    }).catch(requestError => {
      if (active) setError(requestError.message || 'Unable to load notification recipients.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [cpCode]);

  useEffect(() => {
    if (!image) { setPreview(''); return undefined; }
    const imageUrl = URL.createObjectURL(image);
    setPreview(imageUrl);
    return () => URL.revokeObjectURL(imageUrl);
  }, [image]);

  async function submit(event) {
    event.preventDefault();
    if (saving || !canEdit) return;
    const title = form.title.trim();
    const body = form.body.trim();
    if (!form.recipient) return setError('Select a recipient.');
    if (!title) return setError('Enter a notification title.');
    if (title.length > 40) return setError('Title must be 40 characters or fewer.');
    if (body.length < 2) return setError('Enter a notification message of at least 2 characters.');
    if (image && (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 5 * 1024 * 1024))
      return setError('Choose a JPG, PNG or WEBP image under 5 MB.');
    if (!await confirmAction(`Send this notification to ${form.recipient === 'All' || ['Exective', 'Customer', 'Branch'].includes(form.recipient) ? form.recipient : 'the selected recipient'}?`, { confirmButtonText: 'Yes, Send' })) return;

    setSaving(true); setError('');
    const closeLoading = showLoadingAlert('Sending...', 'Please wait while the notification is being sent.');
    try {
      const payload = new FormData();
      payload.append('cpCode', cpCode);
      payload.append('recipient', form.recipient);
      payload.append('title', title);
      payload.append('body', body);
      if (image) payload.append('notificationImage', image);
      const result = await sendAdminNotification(payload);
      setForm(emptyForm); setImage(null);
      if (onSent) await onSent(result);
    } catch (requestError) {
      setError(requestError.message || 'Unable to send notification.');
    } finally { closeLoading(); setSaving(false); }
  }

  const content = <>
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {loading ? <div className="text-center text-muted py-4" role="status">Loading recipients…</div> : <form onSubmit={submit}>
      <fieldset disabled={!canEdit || saving} className="border-0 p-0 m-0">
        <div className="mb-3">
          <label className="form-label" htmlFor="notification-recipient">Send to <span className="text-danger">*</span></label>
          <select id="notification-recipient" className="form-select" value={form.recipient} onChange={event => setForm(current => ({ ...current, recipient: event.target.value }))} required>
            <option value="">Select recipients</option>
            <option value="All">All users</option>
            <option value="Exective">All executives</option>
            <option value="Customer">All customers</option>
            <option value="Branch">All branches</option>
            {recipients.length > 0 && <optgroup label="Individual users">{recipients.map((row, index) => {
              const mobile = text(row.MOBILE_NO).trim();
              return mobile ? <option key={`${mobile}-${index}`} value={mobile}>{text(row.NDTL || row.RECIPIENT_NAME || row.NAME || mobile)}</option> : null;
            })}</optgroup>}
          </select>
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="notification-title">Title <span className="text-danger">*</span></label>
          <input id="notification-title" className="form-control" maxLength={40} value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} placeholder="Enter a short notification title" required />
          <small className="text-muted">{form.title.length}/40 characters</small>
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="notification-body">Message <span className="text-danger">*</span></label>
          <textarea id="notification-body" className="form-control" rows={5} maxLength={2000} value={form.body} onChange={event => setForm(current => ({ ...current, body: event.target.value }))} placeholder="Write the notification message" required />
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="notification-image">Image <span className="text-muted fw-normal">(optional)</span></label>
          <input id="notification-image" type="file" className="form-control" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={event => setImage(event.target.files?.[0] || null)} />
          <small className="text-muted">JPG, PNG or WEBP; maximum 5 MB.</small>
          {preview && <img src={preview} alt="Notification preview" className="img-fluid d-block rounded border mt-2" style={{ maxHeight: 220 }} />}
        </div>
      </fieldset>
      {!canEdit && <div className="alert alert-warning mb-0">You have view-only access and cannot send notifications.</div>}
      {canEdit && <div className="d-flex justify-content-end gap-2">
        {modal && <button type="button" className="btn btn-light" onClick={onClose} disabled={saving}>Cancel</button>}
        <button type="submit" className="btn btn-primary" disabled={saving || loading}>
          {saving ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"/>Sending…</> : <><i className="ri-send-plane-fill me-1" aria-hidden="true"/>Send Notification</>}
        </button>
      </div>}
    </form>}
  </>;

  if (modal) return <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="notification-compose-title" style={{ background: 'rgba(0,0,0,.5)', zIndex: 1055 }}>
    <div className="modal-dialog modal-dialog-centered modal-lg"><div className="modal-content">
      <div className="modal-header"><div><h5 className="modal-title" id="notification-compose-title">Send Notification</h5><small className="text-muted">Compose and deliver an app notification.</small></div><button type="button" className="btn-close" aria-label="Close" onClick={onClose} disabled={saving}/></div>
      <div className="modal-body">{content}</div>
    </div></div>
  </div>;

  return <section className="card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-notification-3-line me-2 text-primary"/>Send Notification</h5></div><div className="card-body">{content}</div></section>;
}
