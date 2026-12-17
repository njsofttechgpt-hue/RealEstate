import React, { useEffect, useMemo, useState } from 'react';
import { getPagePermission } from '../services/pagePermission.js';
import { getGroupDetails, getGroupDetailsPageData, saveGroupDetails } from '../services/sacchidanandApi.js';

export const menuId = 38;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const blankForm = () => ({ GROUP_CODE: '0', NAME: '', USERNAME: '', MOBILE_NO: '', ADDR: '' });
const cols = [['SRNOXT', 'Sr/No'], ['TDATE', 'Date'], ['NAME', 'Group Name'], ['MOBILE_NO', 'Mobile No'], ['ADDR', 'Address']];

export default function GroupdetailsPage({ companySelection, menuList = [] }) {
  const cpCode = Number(companySelection?.selected?.code) > 0 ? text(companySelection.selected.code) : '';
  const permission = getPagePermission(menuList, menuId);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blankForm);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const editing = text(form.GROUP_CODE) !== '0';

  useEffect(() => {
    if (!cpCode || !permission.canView) { setRows([]); setLoading(false); return undefined; }
    const controller = new AbortController(); setLoading(true); setError('');
    getGroupDetailsPageData(cpCode, controller.signal).then(result => { if (!controller.signal.aborted) { setRows(result.map(normalize)); setPage(1); } })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, reload]);

  const filtered = useMemo(() => {
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return terms.length ? rows.filter(row => terms.every(term => cols.map(([key]) => text(row[key])).concat(text(row.USERNAME)).join(' ').toLowerCase().includes(term))) : rows;
  }, [rows, search]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  function update(event) { setForm(current => ({ ...current, [event.target.name]: event.target.value })); }
  function reset() { setForm(blankForm()); setError(''); setNotice(''); }
  async function edit(groupCode) {
    if (!permission.canEdit || loadingEdit || saving) return;
    setLoadingEdit(true); setError(''); setNotice('');
    try {
      const response = await getGroupDetails(cpCode, groupCode);
      const row = normalize(response?.data ?? response);
      if (text(row.GROUP_CODE) !== text(groupCode)) throw new Error('Group details were not returned for the selected group.');
      setForm({ ...blankForm(), ...Object.fromEntries(Object.keys(blankForm()).map(key => [key, text(row[key] ?? blankForm()[key])])) });
      document.getElementById('group-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { setError(err.message); }
    finally { setLoadingEdit(false); }
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!cpCode || !permission.canEdit) return setError('Select a company and ensure you have edit permission.');
    if (!form.NAME.trim()) return setError('Enter Group Name.');
    if (form.MOBILE_NO && !/^\d{1,10}$/.test(form.MOBILE_NO)) return setError('Enter a valid mobile number (up to 10 digits).');
    const action = editing ? 'update' : 'add';
    if (!window.confirm(`Are you sure to ${action} this group?`)) return;
    const body = new FormData(); Object.entries(form).forEach(([key, value]) => body.append(key, value));
    setSaving(true);
    try { const result = await saveGroupDetails(cpCode, body); reset(); setNotice(result.message || `Group ${editing ? 'updated' : 'added'} successfully.`); setReload(value => value + 1); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  if (!permission.canView) return <div className="alert alert-warning">You do not have permission to view Group Details.</div>;

  return <div className="page-content group-details-page"><div className="container-fluid"><style>{`.group-details-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.group-details-page .card-header{padding:11px 15px}.group-details-page .card-body{padding:12px 15px}.group-details-page .form-label{font-size:12px;margin-bottom:4px}.group-details-page .form-control{font-size:13px;min-height:34px}.group-details-page .table th,.group-details-page .table td{padding:7px 9px;font-size:12px;vertical-align:middle}.group-details-page .table th{white-space:nowrap}.group-details-page .search{max-width:290px}.group-details-page .page-size{width:78px}.group-details-page .row>*{min-width:0}.group-details-page .card{min-width:0}.group-details-page .table-responsive{max-width:100%;overflow-x:auto}.group-details-page .table thead th,.group-details-page .card-header{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}.group-details-page .table td{overflow-wrap:anywhere}.group-details-page .report-search{width:220px;max-width:100%}.group-details-page .group-action{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;font-size:16px}.group-details-page .pagination .page-link{min-width:30px;text-align:center}.group-details-page #group-form{scroll-margin-top:180px}@media(max-width:767.98px){.group-details-page .card-body{padding:10px}.group-details-page .search{max-width:none}}`}</style>
    {error && <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2 py-2" role="alert"><span>{error}</span><button type="button" className="btn-close flex-shrink-0 m-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}{notice && <div className="alert alert-success d-flex align-items-center justify-content-between gap-2 py-2" role="status"><span>{notice}</span><button type="button" className="btn-close flex-shrink-0 m-0" aria-label="Dismiss" onClick={() => setNotice('')}/></div>}
    <div className="row g-2 align-items-start">{permission.canEdit && <div className="col-12 col-lg-4 col-xl-3" id="group-form"><section className="card"><div className="card-header"><h5 className="card-title mb-0"><i className="ri-group-line text-primary me-2"/>{editing ? 'Update Group' : 'Add Group'}</h5></div><div className="card-body"><form onSubmit={submit} autoComplete="off"><input type="hidden" name="GROUP_CODE" value={form.GROUP_CODE}/><input type="hidden" name="USERNAME" value={form.USERNAME}/><div className="mb-2"><label className="form-label" htmlFor="group-name">Group Name<span className="text-danger ms-1">*</span></label><input id="group-name" className="form-control form-control-sm" name="NAME" value={form.NAME} onChange={update} required placeholder="Enter Group Name"/></div><div className="mb-2"><label className="form-label" htmlFor="group-mobile">Mobile No</label><input id="group-mobile" className="form-control form-control-sm" name="MOBILE_NO" value={form.MOBILE_NO} onChange={event => setForm(current => ({ ...current, MOBILE_NO: event.target.value.replace(/\D/g, '').slice(0, 10) }))} inputMode="numeric" maxLength={10} placeholder="Enter Mobile No"/></div><div className="mb-3"><label className="form-label" htmlFor="group-address">Address</label><input id="group-address" className="form-control form-control-sm" name="ADDR" value={form.ADDR} onChange={update} placeholder="Enter Address"/></div><div className="d-flex gap-2"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={saving}><i className="ri-save-line me-1"/>{saving ? 'Saving…' : editing ? 'Update Group' : 'Add Group'}</button>{editing && <button className="btn btn-light btn-sm" type="button" onClick={reset} disabled={saving}>Cancel</button>}</div></form></div></section></div>}
      <div className={permission.canEdit ? 'col-12 col-lg-8 col-xl-9' : 'col-12'}><section className="card"><div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2"><h5 className="card-title mb-0"><i className="ri-group-line text-primary me-2"/>Group Details <span className="text-muted fs-13">({filtered.length})</span></h5><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setReload(value => value + 1)} disabled={loading} title="Refresh" aria-label="Refresh"><i className="ri-refresh-line"/></button></div><div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"><div className="d-flex align-items-center flex-wrap gap-2"><div className="position-relative report-search"><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search groups" placeholder="Search table..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></div><div className="d-flex align-items-center gap-2"><label className="small text-muted text-nowrap mb-0" htmlFor="Search-groups-size">Rows per page</label><select id="Search-groups-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10,25,50,100].map(size => <option key={size} value={size}>{size}</option>)}</select></div></div><span className="small text-muted text-nowrap">Showing {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} entries</span></div><div className="table-responsive"><table className="table table-bordered table-striped align-middle mb-0"><thead><tr>{cols.map(([, title]) => <th key={title}>{title}</th>)}<th>Action</th></tr></thead><tbody>{visible.map((row, index) => <tr key={text(row.GROUP_CODE) || index}>{cols.map(([key]) => <td key={key}>{text(row[key]) || '—'}</td>)}<td>{permission.canEdit ? <button className="btn btn-soft-info btn-sm group-action" title="Edit Group" aria-label="Edit Group" onClick={() => edit(text(row.GROUP_CODE))} disabled={loadingEdit}><i className="ri-pencil-line" aria-hidden="true"/></button> : <span className="text-muted">View Only</span>}</td></tr>)}{!visible.length && <tr><td colSpan={cols.length + 1} className="text-center text-muted py-4">{loading ? 'Loading groups…' : 'No groups found.'}</td></tr>}</tbody></table></div><nav className="d-flex justify-content-end mt-3" aria-label="Group pages"><ul className="pagination pagination-sm flex-wrap mb-0">
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(1)} disabled={currentPage <= 1}>First</button></li>
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1}>Prev</button></li>
      {firstPage > 1 && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(firstPage - 1)} aria-label="Previous 10 pages">…</button></li>}
      {Array.from({length:lastPage-firstPage+1},(_,i)=>firstPage+i).map(number => <li key={number} className={`page-item ${currentPage === number ? 'active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>)}
      {lastPage < pageCount && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(lastPage + 1)} aria-label="Next 10 pages">…</button></li>}
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount}>Next</button></li>
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(pageCount)} disabled={currentPage >= pageCount}>Last</button></li>
    </ul></nav></div></section></div></div>
  </div></div>;
}
