import React, { useEffect, useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import { useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { deleteTokenOrder, getTokenOrderDetailsPageData, getTokenOrderPlotDetails, url } from '../services/sacchidanandApi.js';

export const menuId = 21;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const displayDate = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return raw;
};
const escapeCsv = value => {
  const raw = text(value);
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(raw) ? "'" + raw : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};
const imageUrl = name => {
  const file = text(name).split(/[\\/]/).pop();
  return file ? url(`/Images/${encodeURIComponent(file)}`) : '';
};
const columns = [
  ['SRNOXT', 'Sr/No'], ['BOOKING_DATE', 'Booking Date'], ['EXP_DATESHOW', 'Token Exp. Date'],
  ['AMOUNT', 'Amount'], ['NAME_DTL', 'Customer'], ['MOBILE_NO', 'Mobile No'],
  ['AADHAR_NO', 'Aadhar No'], ['PLOT_NO', 'Plot No [Project Code]'], ['GROUP_NAME', 'Group'], ['PREPARED_BY_NAME', 'Prepared By']
];

function Dialog({ title, onClose, children }) {
  return <><div className="modal-backdrop fade show" onClick={onClose}/><div className="modal show d-block" role="dialog" aria-modal="true" aria-label={title} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}><div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl"><div className="modal-content"><div className="modal-header bg-light-subtle"><h5 className="modal-title">{title}</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose}/></div><div className="modal-body">{children}</div><div className="modal-footer"><button type="button" className="btn btn-light btn-sm" onClick={onClose}>Close</button></div></div></div></div></>;
}

export default function TokendetailsPage({ companySelection, menuList = [] }) {
  const navigate = useNavigate();
  const cpCode = Number(companySelection?.selected?.code) > 0 ? text(companySelection.selected.code) : '';
  const permission = getPagePermission(menuList, menuId);
  const [projects, setProjects] = useState([]);
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState({ projectCode: '0', type: 'N' });
  const [applied, setApplied] = useState({ projectCode: '0', type: 'N' });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [image, setImage] = useState(null);
  const [plot, setPlot] = useState(null);
  const [plotLoading, setPlotLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!cpCode || !permission.canView) { setRows([]); setProjects([]); setLoading(false); return undefined; }
    const controller = new AbortController();
    setLoading(true); setError(''); setRows([]);
    getTokenOrderDetailsPageData(cpCode, applied, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setProjects(result.projects.map(normalize)); setRows(result.rows.map(normalize)); setPage(1);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, applied]);

  const projectOptions = useMemo(() => [{ value: '0', label: 'All Projects' }, ...projects.map(row => ({ value: text(row.PROJECT_CODE), label: text(row.NAME || row.PROJECT_NAME || row.PROJECT_CODE) }))], [projects]);
  const filtered = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return terms.length ? rows.filter(row => terms.every(term => columns.map(([key]) => text(row[key])).join(' ').toLowerCase().includes(term))) : rows;
  }, [rows, query]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function search(event) { event.preventDefault(); setError(''); setNotice(''); setApplied({ ...filters }); setPage(1); }
  async function showPlot(row) {
    setPlotLoading(true); setPlot({ row: null, error: '' });
    try { const result = await getTokenOrderPlotDetails(cpCode, text(row.PROJECT_CODE || row.PROJECT_CODE_DTL || '0'), text(row.PLOT_SRNO), text(row.SRNO)); setPlot({ row: normalize(result?.data ?? result), error: '' }); }
    catch (err) { setPlot({ row: null, error: err.message }); }
    finally { setPlotLoading(false); }
  }
  async function remove(row) {
    if (!permission.canEdit || busy) return;
    if (!window.confirm(`Delete token ${text(row.SRNOXT || row.SRNO)} for ${text(row.NAME_DTL)}?`)) return;
    setBusy(text(row.SRNO)); setError(''); setNotice('');
    try { const result = await deleteTokenOrder(cpCode, text(row.SRNO)); setNotice(result.message || 'Token deleted successfully.'); setApplied(current => ({ ...current })); }
    catch (err) { setError(err.message); }
    finally { setBusy(''); }
  }
  const reportValue = (row, key) => key === 'EXP_DATESHOW' ? displayDate(row.EXP_DATESHOW || row.TOKEN_EXPIRED_DATE) : key.endsWith('DATE') ? displayDate(row[key]) : text(row[key]);
  function printReport() {
    const win = window.open('', '_blank');
    if (!win) { setError('Allow pop-ups to print the report.'); return; }
    const escape = value => text(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
    const headings = columns.map(([,title])=>`<th>${escape(title)}</th>`).join('');
    const body = filtered.map(row=>`<tr>${columns.map(([key])=>`<td>${escape(reportValue(row,key))}</td>`).join('')}</tr>`).join('');
    win.document.open(); win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Token Details</title><style>@page{size:A4 landscape;margin:10mm}body{font:11px Arial,sans-serif;color:#222;background:white;margin:0}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #b9c0cb;padding:5px;text-align:left;overflow-wrap:anywhere;vertical-align:top}th{background:#edf1f6}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}</style></head><body><h2>Token Details</h2><p>Total records: ${filtered.length}</p><table><thead><tr>${headings}</tr></thead><tbody>${body}</tbody></table></body></html>`); win.document.close(); win.focus(); win.print();
  }
  function exportCsv() {
    const csv = [columns.map(([, title]) => escapeCsv(title)).join(','), ...filtered.map(row => columns.map(([key]) => escapeCsv(reportValue(row, key))).join(','))].join('\r\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = 'token-details.csv'; link.click(); URL.revokeObjectURL(link.href);
  }
  async function exportExcel() {
    setExporting(true); setError('');
    try {
      const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('Token Details', {views:[{state:'frozen',ySplit:1}]});
      sheet.addRow(columns.map(([, title]) => title));
      filtered.forEach(row => sheet.addRow(columns.map(([key]) => text(reportValue(row, key)))));
      sheet.getRow(1).font = { bold: true, color:{argb:'FFFFFFFF'} };
      sheet.getRow(1).eachCell(cell => {cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF405189'}};});
      columns.forEach(([, header], index) => { sheet.getColumn(index+1).width = Math.max(14, header.length + 2); });
      const data = await workbook.xlsx.writeBuffer();
      const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); link.download = 'token-details.xlsx'; link.click(); URL.revokeObjectURL(link.href);
    } catch (err) { setError(`Excel export failed: ${err.message}`); }
    finally { setExporting(false); }
  }
  async function copyRows() {
    try {
      const data = [columns.map(([, title]) => title).join('\t'), ...filtered.map(row => columns.map(([key]) => text(reportValue(row, key)).replace(/[\t\r\n]+/g,' ').replace(/^([\s\u0000-\u001f]*[=+@-])/, ch => "'" + ch)).join('\t'))].join('\n');
      await navigator.clipboard.writeText(data); setNotice('Token details copied to clipboard.');
    } catch (err) { setError(`Unable to copy token details: ${err.message}`); }
  }
  if (!permission.canView) return <div className="alert alert-warning">You do not have permission to view Token Details.</div>;

  return <div className="page-content token-details-page"><div className="container-fluid">
    <style>{`.token-details-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.token-details-page .card-header{padding:11px 15px}.token-details-page .card-body{padding:12px 15px}.token-details-page .form-label{font-size:12px;margin-bottom:4px}.token-details-page .form-control,.token-details-page .form-select{font-size:13px;min-height:34px}.token-details-page .table th,.token-details-page .table td{padding:7px 9px;font-size:12px;vertical-align:middle}.token-details-page .table th{white-space:nowrap}.token-details-page .table td:nth-child(5),.token-details-page .table td:nth-child(8),.token-details-page .table td:nth-child(10){min-width:135px}.token-details-page .token-action{flex-shrink:0}.token-details-page .page-size{width:78px}.token-details-page .table-search{max-width:290px}.token-details-page .pagination .page-link{min-width:30px;text-align:center}.token-details-page .report-search{width:260px;max-width:100%}.token-details-page .token-action{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;font-size:16px;margin-left:4px;vertical-align:middle}.token-details-page .table-responsive{max-width:100%;overflow-x:auto}.token-details-page .table thead th{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}.token-details-page .token-detail-value{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9));border:1px solid var(--bs-border-color,#e9ebec);border-radius:5px;padding:9px;height:100%;overflow-wrap:anywhere}.token-details-page .modal-header .btn-close{margin:0}.token-details-page form .form-control,.token-details-page form .form-select,.token-details-page form button{min-height:34px}.token-details-page .row>*{min-width:0}@media(max-width:767.98px){.token-details-page .card-body{padding:10px}.token-details-page .table-search{max-width:none}}`}</style>
    {error && <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2 py-2" role="alert"><span>{error}</span><button type="button" className="btn-close flex-shrink-0 m-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}{notice && <div className="alert alert-success d-flex align-items-center justify-content-between gap-2 py-2" role="status"><span>{notice}</span><button type="button" className="btn-close flex-shrink-0 m-0" aria-label="Dismiss" onClick={() => setNotice('')}/></div>}
    <section className="card"><div className="card-body"><form className="row g-2 align-items-end" onSubmit={search}><div className="col-12 col-md-6"><SearchableSelect id="token-project-filter" label="Select Project" options={projectOptions} value={filters.projectCode} onChange={value => setFilters(current => ({ ...current, projectCode: value }))} placeholder="All Projects"/></div><div className="col-12 col-md-5"><label className="form-label" htmlFor="token-type-filter">Type</label><select id="token-type-filter" className="form-select form-select-sm" value={filters.type} onChange={event => setFilters(current => ({ ...current, type: event.target.value }))}><option value="N">Token Pending</option><option value="E">Token Expired</option><option value="Y">Token Transfer</option><option value="D">Token Deleted</option></select></div><div className="col-12 col-md-1 d-grid"><button className="btn btn-primary btn-sm" type="submit" title="Search" aria-label="Search" disabled={loading}><i className="ri-search-line" aria-hidden="true"/></button></div></form></div></section>
    <section className="card"><div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2"><h5 className="card-title mb-0"><i className="ri-file-list-3-line text-primary me-2"/>Token Details <span className="text-muted fs-13">({filtered.length})</span></h5><div className="d-flex gap-2 flex-wrap">
      <button type="button" className="btn btn-soft-primary btn-sm" title="Refresh" aria-label="Refresh" onClick={() => setApplied(current => ({ ...current }))} disabled={loading}><i className="ri-refresh-line"/></button>
      <button type="button" className="btn btn-soft-secondary btn-sm" onClick={copyRows} disabled={loading || !filtered.length}><i className="ri-file-copy-line me-1"/>Copy</button>
      <button type="button" className="btn btn-soft-success btn-sm" onClick={exportExcel} disabled={loading || !filtered.length || exporting}><i className="ri-file-excel-2-line me-1"/>{exporting ? 'Exporting…' : 'Excel'}</button>
      <button type="button" className="btn btn-soft-secondary btn-sm" onClick={exportCsv} disabled={loading || !filtered.length}>Export CSV</button>
      <button type="button" className="btn btn-soft-primary btn-sm" onClick={printReport} disabled={loading || !filtered.length}><i className="ri-printer-line me-1"/>Print</button></div></div><div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"><div className="d-flex align-items-center flex-wrap gap-2"><div className="position-relative report-search"><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search token records" placeholder="Search table..." value={query} onChange={event => { setQuery(event.target.value); setPage(1); }}/></div><div className="d-flex align-items-center gap-2"><label className="small text-muted text-nowrap mb-0" htmlFor="Search-token-records-size">Rows per page</label><select id="Search-token-records-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10,25,50,100].map(size => <option key={size} value={size}>{size}</option>)}</select></div></div><span className="small text-muted text-nowrap">Showing {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} entries</span></div><div className="table-responsive"><table className="table table-bordered table-striped align-middle mb-0"><thead><tr>{columns.map(([, label]) => <th key={label}>{label}</th>)}<th>Actions</th></tr></thead><tbody>
      {visible.map((row, index) => <tr key={text(row.SRNO) || index}><td>{text(row.SRNOXT)}</td><td>{displayDate(row.BOOKING_DATE)}</td><td>{displayDate(row.EXP_DATESHOW || row.TOKEN_EXPIRED_DATE)}</td><td>{text(row.AMOUNT)}</td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.NAME_DTL)}</span>{row.CUSTOMER_SIGN_IMG && <button className="btn btn-soft-success btn-sm token-action" type="button" title="Customer signature" aria-label="Customer signature" onClick={() => setImage({ title: 'Customer Signature', name: row.CUSTOMER_SIGN_IMG })}><i className="ri-quill-pen-line" aria-hidden="true"/></button>}</div></td><td>{text(row.MOBILE_NO)}</td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.AADHAR_NO)}</span>{row.AADHAR_IMG && <button className="btn btn-soft-info btn-sm token-action" type="button" title="View Aadhar" aria-label="View Aadhar" onClick={() => setImage({ title: 'Aadhar Image', name: row.AADHAR_IMG })}><i className="ri-bank-card-line" aria-hidden="true"/></button>}</div></td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.PLOT_NO)}</span><button className="btn btn-soft-info btn-sm token-action" type="button" title="Plot details" aria-label="Plot details" onClick={() => showPlot(row)}><i className="ri-map-pin-line" aria-hidden="true"/></button></div></td><td>{text(row.GROUP_NAME)}</td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.PREPARED_BY_NAME)}</span>{row.PREPARED_BY_SIGN_IMG && <button className="btn btn-soft-warning btn-sm token-action" type="button" title="View signature" aria-label="View signature" onClick={() => setImage({ title: 'Prepared By Signature', name: row.PREPARED_BY_SIGN_IMG })}><i className="ri-quill-pen-line" aria-hidden="true"/></button>}</div></td><td className="text-nowrap">{row.FLAG === 'Y' ? <strong>{text(row.TRANSFER_DETAILS)}</strong> : row.FLAG === 'D' ? <strong>{text(row.DELETED_DETAILS)}</strong> : permission.canEdit ? <div className="d-flex flex-wrap gap-1"><button className="btn btn-soft-primary btn-sm token-action" title="Transfer" aria-label="Transfer" onClick={() => navigate('/customercreation', { state: { srno: text(row.SRNO), saleType: 'Token' } })}><i className="ri-share-forward-line" aria-hidden="true"/></button><button className="btn btn-soft-warning btn-sm token-action" title="Edit" aria-label="Edit" onClick={() => { try { sessionStorage.setItem('tokenorder-edit', JSON.stringify({ srno: text(row.SRNO), key: 'pending', savedAt: Date.now() })); } catch { } navigate('/tokenorder', { state: { srno: text(row.SRNO) } }); }}><i className="ri-pencil-fill" aria-hidden="true"/></button><button className="btn btn-soft-danger btn-sm token-action" title="Delete" aria-label="Delete" disabled={busy === text(row.SRNO)} onClick={() => remove(row)}>{busy === text(row.SRNO) ? <span className="spinner-border spinner-border-sm"/> : <i className="ri-delete-bin-5-line" aria-hidden="true"/>}</button></div> : <span className="text-muted">View Only</span>}</td></tr>)}
      {!visible.length && <tr><td colSpan={columns.length + 1} className="text-center text-muted py-4">{loading ? 'Loading token details…' : 'No token details found for the selected filters.'}</td></tr>}
      </tbody></table></div><nav className="d-flex justify-content-end mt-3" aria-label="Token Details pages"><ul className="pagination pagination-sm flex-wrap mb-0">
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(1)} disabled={currentPage <= 1}>First</button></li>
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1}>Prev</button></li>
      {firstPage > 1 && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(firstPage - 1)} aria-label="Previous 10 pages">…</button></li>}
      {Array.from({length:lastPage-firstPage+1},(_,i)=>firstPage+i).map(number => <li key={number} className={`page-item ${currentPage === number ? 'active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>)}
      {lastPage < pageCount && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(lastPage + 1)} aria-label="Next 10 pages">…</button></li>}
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount}>Next</button></li>
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(pageCount)} disabled={currentPage >= pageCount}>Last</button></li>
    </ul></nav></div></section>
    {image && <Dialog title={image.title} onClose={() => setImage(null)}><img className="img-fluid d-block mx-auto" src={imageUrl(image.name)} alt={image.title}/></Dialog>}
    {(plot || plotLoading) && <Dialog title="Plot Details" onClose={() => { setPlot(null); setPlotLoading(false); }}>{plotLoading ? <div className="text-center py-4"><span className="spinner-border spinner-border-sm me-2"/>Loading plot details…</div> : plot?.error ? <div className="alert alert-danger mb-0">{plot.error}</div> : <><div className="bg-primary-subtle rounded-3 border p-3 mb-3 d-flex align-items-center gap-3"><span className="avatar-sm flex-shrink-0"><span className="avatar-title bg-primary text-white rounded-3"><i className="ri-map-pin-line fs-20"/></span></span><div><small className="text-muted">Project</small><h5 className="mb-1">{text(plot?.row?.PROJECT_NAME) || '—'}</h5><span>Plot No. <strong>{text(plot?.row?.PLOT_NO) || '—'}</strong></span></div></div><div className="row g-3">{[
      ['Plot Information','ri-ruler-2-line',[['Measurement','MEASUREMENT'],['Area sq.mtr.','AREA_SQ_MTR'],['Area sq.ft.','AREA_SQ_FT'],['Rate','RATE']]],
      ['Payment Details','ri-wallet-3-line',[['Total Cost','TOTAL_COST'],['BV','BV_SHOW'],['Down Payment','DOWN_PAYMENT'],['Balance','BALANCE_AMOUNT'],['Tenure','TENURE'],['EMI Amount','EMI_AMOUNT']]],
      ['Plot Directions','ri-compass-3-line',[['East','EAST'],['West','WEST'],['North','NORTH'],['South','SOUTH']]]
    ].map(([title,icon,fields]) => <div className="col-12 col-lg-6" key={title}><section className="border rounded-3 h-100 overflow-hidden"><div className="bg-light border-bottom px-3 py-2 fw-semibold"><i className={`${icon} text-primary me-2`}/>{title}</div><div className="p-2"><div className="row g-2">{fields.map(([label,key])=><div className="col-6" key={key}><div className="token-detail-value"><small className="text-muted d-block">{label}</small><strong>{text(plot?.row?.[key]) || '—'}</strong></div></div>)}</div></div></section></div>)}</div></>}</Dialog>}
  </div></div>;
}
