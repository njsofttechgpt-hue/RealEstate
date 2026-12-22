import React, { useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { saveEvent } from '../services/sacchidanandApi.js';

const initial = { heading: '', name: '', address: '', fees: '', status: 'Y', username: '', password: '' };
const supportedTypes = ['image/jpeg', 'image/png', 'image/gif'];

export default function EventCreateModal({ cpCode, onClose, onSaved }) {
  const [values, setValues] = useState(initial);
  const [files, setFiles] = useState({ banner: null, poster: null, paymentQr: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const update = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  const updateFile = (name, file) => {
    setError('');
    if (file && (!supportedTypes.includes(file.type) || file.size > 4 * 1024 * 1024)) {
      setFiles(current => ({ ...current, [name]: null }));
      setError('Choose a JPG, JPEG, PNG or GIF image no larger than 4 MB.');
      return;
    }
    setFiles(current => ({ ...current, [name]: file || null }));
  };

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (Object.values(values).some(value => !String(value).trim())) return setError('Complete all required event fields.');
    if (!Number.isFinite(Number(values.fees)) || Number(values.fees) < 0) return setError('Enter a valid event fee.');
    if (!files.banner || !files.poster || !files.paymentQr) return setError('Choose a banner, poster, and payment QR image.');
    setBusy(true); setError('');
    const form = new FormData();
    form.append('cpCode', cpCode);
    Object.entries(values).forEach(([key, value]) => form.append(key, value));
    form.append('banner', files.banner); form.append('poster', files.poster); form.append('paymentQr', files.paymentQr);
    try { await saveEvent(form); await onSaved(); }
    catch (requestError) { setError(requestError.message || 'Unable to save the event.'); }
    finally { setBusy(false); }
  }

  return <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Create Event" style={{ background: 'rgba(0,0,0,.5)', zIndex: 1080 }}>
    <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div className="modal-content">
      <div className="modal-header"><div><h5 className="modal-title mb-1">Create Event</h5><small className="text-muted">Add event details, media, and registration login.</small></div><button type="button" className="btn-close" aria-label="Close" disabled={busy} onClick={onClose}/></div>
      <form onSubmit={submit}><div className="modal-body">
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        <div className="row g-3">
          <div className="col-12 col-md-6"><label className="form-label" htmlFor="event-heading">Event Heading *</label><input id="event-heading" name="heading" className="form-control" maxLength={150} value={values.heading} onChange={update} disabled={busy}/></div>
          <div className="col-12 col-md-6"><label className="form-label" htmlFor="event-name">Event Name *</label><input id="event-name" name="name" className="form-control" maxLength={150} value={values.name} onChange={update} disabled={busy}/></div>
          <div className="col-12"><label className="form-label" htmlFor="event-address">Event Address *</label><textarea id="event-address" name="address" className="form-control" rows="2" value={values.address} onChange={update} disabled={busy}/></div>
          <div className="col-12 col-md-4"><label className="form-label" htmlFor="event-fees">Event Fees *</label><input id="event-fees" name="fees" type="number" min="0" step="0.01" className="form-control" value={values.fees} onChange={update} disabled={busy}/></div>
          <div className="col-12 col-md-4"><label className="form-label" htmlFor="event-status">Status</label><select id="event-status" name="status" className="form-select" value={values.status} onChange={update} disabled={busy}><option value="Y">Active</option><option value="N">Inactive</option></select></div>
          <div className="col-12 col-md-4"><label className="form-label" htmlFor="event-username">Registration Username *</label><input id="event-username" name="username" className="form-control" maxLength={100} value={values.username} onChange={update} disabled={busy}/></div>
          <div className="col-12 col-md-6"><label className="form-label" htmlFor="event-password">Registration Password *</label><input id="event-password" name="password" type="password" className="form-control" maxLength={100} value={values.password} onChange={update} disabled={busy}/></div>
          {[['banner', 'Event Banner'], ['poster', 'Event Poster'], ['paymentQr', 'Payment QR']].map(([key, label]) => <div className="col-12 col-md-6" key={key}><label className="form-label" htmlFor={`event-${key}`}>{label} *</label><input id={`event-${key}`} type="file" className="form-control" accept=".jpg,.jpeg,.png,.gif" disabled={busy} onChange={event => { updateFile(key, event.target.files?.[0]); event.target.value = ''; }}/><small className="text-muted">JPG, PNG or GIF · maximum 4 MB</small></div>)}
        </div>
      </div><div className="modal-footer"><button type="button" className="btn btn-light" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <><i className="ri-loader-4-line me-1"/>Saving…</> : <><i className="ri-calendar-event-line me-1"/>Create Event</>}</button></div></form>
    </div></div>
  </div>;
}
