import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import EventCreateModal from '../components/EventCreateModal.jsx';
import ReportTable from '../components/ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import { getEventManagementData, getEventRegistrationReport, updateEventRegistrationStatus, vite_url } from '../services/sacchidanandApi.js';

export const menuId = 45;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const imageUrl = value => `${vite_url}/Images/Event/${encodeURIComponent(text(value).replace(/^.*[\\/]/, ''))}`;

export default function EventuserslistPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const companyName = text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName || companySelection?.selected?.label || companySelection?.selected?.name);
  const permission = getPagePermission(menuList, menuId);
  const eventPermission = getPagePermission(menuList, 44);
  const [events, setEvents] = useState([]);
  const [rows, setRows] = useState([]);
  const [eventCode, setEventCode] = useState('0');
  const [status, setStatus] = useState('N');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [modalOpen, setModalOpen] = useState(false);
  const [receipt, setReceipt] = useState(null);

  async function loadEvents() {
    if (!cpCode || !permission.canView) return;
    try { setEvents((await getEventManagementData(cpCode)).map(normalize)); }
    catch (requestError) { setError(requestError.message || 'Unable to load events.'); }
  }
  async function loadRegistrations() {
    if (!cpCode || !permission.canView) return;
    setLoading(true); setError('');
    try { setRows((await getEventRegistrationReport(cpCode, eventCode, status)).map(normalize)); }
    catch (requestError) { setRows([]); setError(requestError.message || 'Unable to load event registrations.'); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    setRows([]); setEvents([]); setEventCode('0'); setStatus('N'); setError(''); setNotice('');
    if (!cpCode || !permission.canView) return;
    loadEvents();
  }, [cpCode, permission.canView]);
  useEffect(() => { loadRegistrations(); }, [cpCode, permission.canView, eventCode, status]);

  async function action(row, nextStatus) {
    const label = nextStatus === 'Y' ? 'confirm' : 'reject';
    if (!await confirmAction(`Are you sure you want to ${label} this registration?`, { confirmButtonText: `Yes, ${label}` })) return;
    const id = text(row.SRNO);
    setBusy(id); setError(''); setNotice('');
    const closeLoading = showLoadingAlert(`${label === 'confirm' ? 'Confirming' : 'Rejecting'} registration...`);
    try {
      const result = await updateEventRegistrationStatus(cpCode, id, nextStatus);
      setNotice(result?.message || `Registration ${label}ed successfully.`);
      await loadRegistrations();
    } catch (requestError) { setError(requestError.message || 'Unable to update registration.'); }
    finally { closeLoading(); setBusy(''); }
  }

  const columns = useMemo(() => [
    { label: 'No.', key: 'SRNOXT' }, { label: 'Registered', key: 'TTIME' }, { label: 'Event', key: 'EVENT_DTL' },
    { label: 'Name', key: 'NAME' }, { label: 'Mobile', key: 'MOBILE_NO' }, { label: 'Address', key: 'ADDR' },
    { label: 'City', key: 'CITY' }, { label: 'Group', key: 'GROUP_DTL' },
    { label: 'Receipt', key: 'RECEIPT_IMG', render: row => row.RECEIPT_IMG ? <button type="button" className="btn btn-sm btn-soft-primary" onClick={() => setReceipt({ name: text(row.NAME), file: text(row.RECEIPT_IMG) })}>View Receipt</button> : <span className="text-muted">—</span> },
    { label: 'Remark', key: 'REMARK' },
    { label: 'Status / Action', key: 'SSTATUS', render: row => {
      const flag = text(row.FLAG).toUpperCase();
      if (flag === 'Y') return <span className="badge bg-success-subtle text-success">{text(row.SSTATUS || 'Confirmed')}</span>;
      if (flag === 'R') return <span className="badge bg-danger-subtle text-danger">{text(row.SSTATUS || 'Rejected')}</span>;
      return permission.canEdit ? <div className="d-flex gap-1"><button type="button" className="btn btn-sm btn-success" disabled={Boolean(busy)} onClick={() => action(row, 'Y')}>Confirm</button><button type="button" className="btn btn-sm btn-outline-danger" disabled={Boolean(busy)} onClick={() => action(row, 'R')}>Reject</button></div> : <span className="badge bg-warning-subtle text-warning">Pending</span>;
    } }
  ], [permission.canEdit, busy, cpCode]);

  return <div className="page-content"><div className="container-fluid">
    <div className="d-flex align-items-center gap-3 flex-wrap mb-3"><div className="flex-grow-1"><h4 className="mb-1">Event Users List</h4><p className="text-muted mb-0">Review event registrations and update their status.</p></div>{eventPermission.canEdit && <button type="button" className="btn btn-primary" disabled={!cpCode || Boolean(busy)} onClick={() => { setError(''); setModalOpen(true); }}><i className="ri-add-line me-1"/>Add Event</button>}</div>
    {!cpCode && <div className="alert alert-warning">Select a company to view event registrations.</div>}{cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Event Users List.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {cpCode && permission.canView && <><section className="card mb-3"><div className="card-body"><form className="row align-items-end g-3" onSubmit={event => { event.preventDefault(); loadRegistrations(); }}>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="event-users-status">Status</label><select id="event-users-status" className="form-select form-select-sm" value={status} onChange={event => setStatus(event.target.value)}><option value="A">All Users</option><option value="N">Pending Users</option><option value="Y">Confirmed Users</option><option value="R">Rejected Users</option></select></div>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="event-users-event">Event</label><select id="event-users-event" className="form-select form-select-sm" value={eventCode} onChange={event => setEventCode(event.target.value)}><option value="0">All Events</option>{events.map(row => <option key={text(row.SRNO)} value={text(row.SRNO)}>{text(row.NAME || row.HEADING)}</option>)}</select></div>
      <div className="col-12 col-md-2 d-grid"><button type="submit" className="btn btn-primary btn-sm" disabled={loading}>{loading ? 'Loading…' : <><i className="ri-search-line me-1"/>Refresh</>}</button></div>
    </form></div></section><ReportTable title="Event Registrations" rows={rows} columns={columns} loading={loading} emptyText="No registrations match the selected filters." companyName={companyName}/></>}
    {modalOpen && <EventCreateModal cpCode={cpCode} onClose={() => setModalOpen(false)} onSaved={async () => { setModalOpen(false); setNotice('Event added successfully.'); await loadEvents(); }}/ >}
    {receipt && <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Receipt image" style={{ background: 'rgba(0,0,0,.5)', zIndex: 1090 }}><div className="modal-dialog modal-dialog-centered modal-lg"><div className="modal-content"><div className="modal-header"><h5 className="modal-title">Receipt — {receipt.name}</h5><button type="button" className="btn-close" aria-label="Close" onClick={() => setReceipt(null)}/></div><div className="modal-body text-center"><img src={imageUrl(receipt.file)} alt={`Receipt from ${receipt.name}`} className="img-fluid" style={{ maxHeight: '70vh' }}/></div></div></div></div>}
  </div></div>;
}
