import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import NotificationComposer from '../components/NotificationComposer.jsx';
import ReportTable from '../components/ReportTable.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getNotificationReport } from '../services/sacchidanandApi.js';

export const menuId = 42;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '');

export default function NotificationlistPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const companyName = text(companySelection?.selected?.FULL_NAME || companySelection?.selected?.fullName || companySelection?.selected?.label || companySelection?.selected?.name);
  const permission = getPagePermission(menuList, menuId);
  const sendMenuPermission = getPagePermission(menuList, 41);
  const sendPermission = sendMenuPermission.found ? sendMenuPermission : permission;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [fromDate, setFromDate] = useState(`${today.slice(0, 8)}01`);
  const [toDate, setToDate] = useState(today);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [modalOpen, setModalOpen] = useState(false);
  const columns = useMemo(() => [
    { label: 'No.', key: 'SRNOXT' }, { label: 'Send Date', key: 'SENDDATE' }, { label: 'Title', key: 'TITLE' },
    { label: 'Description', key: 'TDESCRIPTION' }, { label: 'Send To', key: 'TTYPE' }, { label: 'Admin', key: 'ADMINUSER' }
  ], []);

  async function loadReport() {
    if (!cpCode || !permission.canView) return;
    if (!validDate(fromDate) || !validDate(toDate) || fromDate > toDate) { setError('Select a valid date range.'); return; }
    setLoading(true); setError('');
    try { setRows((await getNotificationReport(cpCode, fromDate, toDate)).map(normalize)); }
    catch (requestError) { setRows([]); setError(requestError.message || 'Unable to load notifications.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { setRows([]); setError(''); setNotice(''); loadReport(); }, [cpCode, permission.canView]);

  return <div className="page-content"><div className="container-fluid">
    <div className="d-flex align-items-center gap-3 flex-wrap mb-3"><div className="flex-grow-1"><h4 className="mb-1">Notification List</h4><p className="text-muted mb-0">Review notifications sent to app users.</p></div>
      {sendPermission.canView && <button type="button" className="btn btn-primary btn-sm" disabled={!cpCode || modalOpen} onClick={() => { setError(''); setModalOpen(true); }}><i className="ri-notification-3-line me-1"/>Send Notification</button>}
    </div>
    {!cpCode && <div className="alert alert-warning">Select a company to view notifications.</div>}
    {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Notification List.</div>}
    {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
    {cpCode && permission.canView && <>
      <section className="card mb-3"><div className="card-body"><form className="row align-items-end g-3" onSubmit={event => { event.preventDefault(); loadReport(); }}>
        <div className="col-12 col-md-4"><label className="form-label" htmlFor="notification-from-date">From Date</label><input id="notification-from-date" type="date" className="form-control" value={fromDate} max={toDate || today} onChange={event => setFromDate(event.target.value)} /></div>
        <div className="col-12 col-md-4"><label className="form-label" htmlFor="notification-to-date">To Date</label><input id="notification-to-date" type="date" className="form-control" value={toDate} min={fromDate} max={today} onChange={event => setToDate(event.target.value)} /></div>
        <div className="col-12 col-md-3 d-grid"><button type="submit" className="btn btn-primary" disabled={loading}>{loading ? 'Loading…' : <><i className="ri-search-line me-1"/>Search</>}</button></div>
      </form></div></section>
      <ReportTable title="Notification Report" rows={rows} columns={columns} loading={loading} emptyText="No notifications found for the selected dates." companyName={companyName}/>
    </>}
    {modalOpen && <NotificationComposer cpCode={cpCode} canEdit={sendPermission.canEdit} modal onClose={() => setModalOpen(false)} onSent={async result => { setModalOpen(false); setNotice(result?.message || 'Notification sent successfully.'); await loadReport(); }} />}
  </div></div>;
}
