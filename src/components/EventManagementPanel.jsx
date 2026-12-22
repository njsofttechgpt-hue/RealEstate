import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import EventCreateModal from './EventCreateModal.jsx';
import ReportTable from './ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getEventManagementData } from '../services/sacchidanandApi.js';

const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const styles = `.event-management-page .card{border:1px solid var(--bs-border-color,#e9ebec);border-radius:7px}.event-management-page .card-header{background:var(--vz-card-bg,var(--bs-body-bg,#fff))}`;

export default function EventManagementPanel({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const companyName = text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName || companySelection?.selected?.label || companySelection?.selected?.name);
  const permission = getPagePermission(menuList, 44);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [modalOpen, setModalOpen] = useState(false);

  async function loadEvents() {
    if (!cpCode || !permission.canView) return;
    setLoading(true); setError('');
    try { setEvents((await getEventManagementData(cpCode)).map(normalize)); }
    catch (requestError) { setEvents([]); setError(requestError.message || 'Unable to load events.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { setEvents([]); loadEvents(); }, [cpCode, permission.canView]);

  const columns = useMemo(() => [
    { label: 'No.', key: 'SRNOXT' }, { label: 'Heading', key: 'HEADING' }, { label: 'Event Name', key: 'NAME' },
    { label: 'Fees', key: 'FEES' }, { label: 'Username', key: 'USERNAME' },
    { label: 'Status', key: 'SSTATUS', value: row => text(row.SSTATUS || (text(row.FLAG).toUpperCase() === 'Y' ? 'Active' : 'Inactive')) }
  ], []);

  return <div className="page-content event-management-page"><style>{styles}</style><div className="container-fluid">
    <div className="d-flex align-items-center gap-3 flex-wrap mb-3"><div className="flex-grow-1"><h4 className="mb-1">Create Event</h4><p className="text-muted mb-0">Manage events and their registration details.</p></div>{permission.canEdit && <button type="button" className="btn btn-primary" disabled={!cpCode || loading} onClick={() => { setError(''); setNotice(''); setModalOpen(true); }}><i className="ri-add-line me-1"/>Add Event</button>}</div>
    {!cpCode && <div className="alert alert-warning">Select a company to manage events.</div>}{cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Create Event.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {cpCode && permission.canView && <ReportTable title="Event Details" rows={events} columns={columns} loading={loading} emptyText="No events found." companyName={companyName}/>}
    {modalOpen && <EventCreateModal cpCode={cpCode} onClose={() => setModalOpen(false)} onSaved={async () => { setModalOpen(false); setNotice('Event added successfully.'); await loadEvents(); }}/>}
  </div></div>;
}
