import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getExecutiveRegistrationReport, getRegistrationDownline } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';

export const menuId = 17;
const reportColumns = [['REG_DATE', 'RegDate'], ['USERNAME', 'User ID'], ['MEMB_NAME', 'Member Name'], ['MOBILE_NO', 'Contact Number'], ['BANKAC', 'Account NO'], ['SPNAME', 'Sponsor'], ['PERC', '%']];
const downlineColumns = [['REG_DATE', 'Date'], ['USERNAME', 'Username'], ['MEMB_NAME', 'Name'], ['MOBILE_NO', 'Mobile'], ['COMMPER', 'Commission(%)'], ['PLEFT', 'Group A'], ['PRIGHT', 'Group B']];
const text = value => value == null ? '' : String(value);
const formatDate = date => `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
const parseDate = value => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day) ? date : null;
};
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));

function DownlineTable({ title, rows, loading }) {
  return <section className="card mb-3"><div className="card-header"><h6 className="card-title mb-0">{title} <span className="text-danger">Total - {rows.length}</span></h6></div><div className="card-body"><div className="table-responsive"><table className="table table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead><tr><th>Srno</th>{downlineColumns.map(([, label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={`${row.MEMB_CODE || row.USERNAME || index}`}><td>{index + 1}</td>{downlineColumns.map(([key]) => <td key={key}>{text(row[key])}</td>)}</tr>) : <tr><td colSpan={downlineColumns.length + 1} className="text-center text-muted py-3">{loading ? 'Loading downline...' : 'No downline members found.'}</td></tr>}</tbody></table></div></div></section>;
}

function DownlineModal({ member, downline, loading, error, onClose }) {
  if (!member) return null;
  return <div className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="executive-downline-title" style={{ background: 'rgba(0,0,0,.45)', zIndex: 1090 }} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable"><div className="modal-content border-0">
    <div className="modal-header bg-soft-info"><h5 className="modal-title" id="executive-downline-title">Downline — {text(member.USERNAME || member.MEMB_NAME)}</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>
    <div className="modal-body"><div className="row g-3 mb-3"><div className="col-sm-4"><div className="alert alert-danger py-2 mb-0">Group-A <strong className="float-end">{text(downline?.counts?.PLEFT || '0')}</strong></div></div><div className="col-sm-4"><div className="alert alert-danger py-2 mb-0">Group-B <strong className="float-end">{text(downline?.counts?.PRIGHT || '0')}</strong></div></div><div className="col-sm-4"><div className="alert alert-danger py-2 mb-0">Commission <strong className="float-end">{text(downline?.counts?.COMMPER || '0')}%</strong></div></div></div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}<DownlineTable title="Executive Downline Details (Group-A)" rows={downline?.groupA || []} loading={loading} /><DownlineTable title="Executive Downline Details (Group-B)" rows={downline?.groupB || []} loading={loading} />
    </div><div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={onClose}>Close</button></div>
  </div></div></div>;
}

export default function ExecutivedetailsPage({ companySelection, menuList = [], topLeader = false }) {
  const navigate = useNavigate();
  const cpCode = Number(companySelection?.selected?.code) > 0 ? text(companySelection.selected.code) : '';
  const pageMenuId = topLeader ? 56 : menuId;
  const title = topLeader ? 'Top Leader Executive Details' : 'Executive Details';
  const { canView, canEdit, found } = getPagePermission(menuList, pageMenuId);
  const [fromDate, setFromDate] = useState('01/01/2021');
  const [toDate, setToDate] = useState(() => formatDate(new Date()));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(() => ({ fdate: '01/01/2021', tdate: formatDate(new Date()), search: '' }));
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [member, setMember] = useState(null);
  const [downline, setDownline] = useState(null);
  const [downlineLoading, setDownlineLoading] = useState(false);
  const [downlineError, setDownlineError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    if (!cpCode || !canView) return () => controller.abort();
    setLoading(true); setError('');
    getExecutiveRegistrationReport(cpCode, { ...filters, topLeader }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setRows(result.map(normalize)); })
      .catch(err => { if (!controller.signal.aborted) { setRows([]); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, topLeader, filters, refresh]);

  useEffect(() => {
    if (!member || !cpCode || !canView) return undefined;
    const controller = new AbortController();
    setDownline(null); setDownlineError(''); setDownlineLoading(true);
    getRegistrationDownline(cpCode, text(member.MEMB_CODE), topLeader, controller.signal)
      .then(result => { if (!controller.signal.aborted) setDownline({ ...result, groupA: Array.isArray(result?.groupA) ? result.groupA.map(normalize) : [], groupB: Array.isArray(result?.groupB) ? result.groupB.map(normalize) : [] }); })
      .catch(err => { if (!controller.signal.aborted) setDownlineError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setDownlineLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, member, topLeader]);

  function searchReport(event) {
    event.preventDefault();
    const parsedFromDate = parseDate(fromDate);
    const parsedToDate = parseDate(toDate);
    if (!parsedFromDate || !parsedToDate) { setError('Enter dates in DD/MM/YYYY format.'); return; }
    if (parsedFromDate > parsedToDate) { setError('From Date must be on or before To Date.'); return; }
    setError('');
    setFilters({ fdate: fromDate, tdate: toDate, search });
  }

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a specific company to view executive details.</div></div></div>;
  return <div className="page-content"><div className="container-fluid">
    <div className="row align-items-center mb-3"><div className="col"><h4 className="fs-17 fw-semibold mb-1">{title}</h4></div><div className="col-auto"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setRefresh(value => value + 1)} disabled={loading}><i className="ri-refresh-line me-1" />Refresh</button></div></div>
    {!canView && <div className="alert alert-warning">{!found ? `${title} (menu ID ${pageMenuId}) is not present in your login menu.` : `You do not have permission to view ${title}.`}</div>}
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Retry</button></div>}
    {canView && <><section className="card mb-3"><div className="card-body"><form onSubmit={searchReport}><div className="row align-items-end g-3">
      <div className="col-12 col-md-3"><label className="form-label" htmlFor="executive-report-from">From Date</label><input id="executive-report-from" className="form-control" type="text" inputMode="numeric" placeholder="DD/MM/YYYY" pattern="\d{2}/\d{2}/\d{4}" value={fromDate} onChange={event => setFromDate(event.target.value)} /></div>
      <div className="col-12 col-md-3"><label className="form-label" htmlFor="executive-report-to">To Date</label><input id="executive-report-to" className="form-control" type="text" inputMode="numeric" placeholder="DD/MM/YYYY" pattern="\d{2}/\d{2}/\d{4}" value={toDate} onChange={event => setToDate(event.target.value)} /></div>
      <div className="col-auto d-none d-lg-block pb-2 text-muted">OR</div>
      <div className="col-12 col-md-4"><label className="form-label" htmlFor="executive-report-search">Search By Userid/Name/Mobile</label><input id="executive-report-search" className="form-control" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by User ID, name or mobile" /></div>
      <div className="col-12 col-md-2 d-grid"><button className="btn btn-primary" type="submit" disabled={loading}>{loading ? 'Searching...' : 'Search'}</button></div>
    </div></form></div></section>
    <section className="card"><div className="card-header d-flex align-items-center"><h5 className="card-title mb-0 flex-grow-1">{title} <span className="text-muted fs-13">({rows.length})</span></h5><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => window.print()}>Print</button></div>
      <div className="card-body"><div className="table-responsive"><table className="table table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead><tr><th>Sr/No</th>{reportColumns.map(([, label]) => <th key={label}>{label}</th>)}<th>Team</th>{canEdit && <th>Edit</th>}</tr></thead><tbody>
        {rows.map((row, index) => <tr key={`${row.MEMB_CODE || row.USERNAME || index}`}><td>{row.SRNOXT ?? index + 1}</td>{reportColumns.map(([key]) => <td key={key}>{text(row[key])}</td>)}<td><button type="button" className="btn btn-warning btn-sm" onClick={() => { setMember(row); setDownline(null); setDownlineError(''); }}>View</button></td>{canEdit && <td><button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/createexecutive', { state: { memberCode: text(row.MEMB_CODE) } })}>Edit</button></td>}</tr>)}
        {!rows.length && <tr><td colSpan={reportColumns.length + 2 + (canEdit ? 1 : 0)} className="text-center text-muted py-4">{loading ? 'Loading executive details...' : 'No executive details found.'}</td></tr>}
      </tbody></table></div></div>
    </section></>}
    <DownlineModal member={member} downline={downline} loading={downlineLoading} error={downlineError} onClose={() => { setMember(null); setDownline(null); setDownlineError(''); }} />
  </div></div>;
}
