import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import AggrementFormat from '../components/AggrementFormat.jsx';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getPlotOrderDetailsPageData } from '../services/sacchidanandApi.js';

export const menuId = 19;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const orderTypes = ['Agreement', 'Cancelled', 'Token', 'All'];
const typeParts = value => {
  const raw = text(value).trim();
  const match = raw.match(/^(.*?)(?:\||-)(success|danger|warning|info|primary|secondary|light|dark)$/i);
  const label = (match ? match[1] : raw).replace(/<\s*\/?\s*br\s*\/?\s*>/gi, ' ').replace(/\s+/g, ' ').trim() || 'Agreement';
  const style = /^cancelled/i.test(label) ? 'danger' : match ? match[2].toLowerCase() : 'primary';
  const formatType = /^token\b/i.test(label) ? 'Token/Agreement' : /^agreement\b/i.test(label) ? 'Agreement' : label;
  return { label, style, formatType };
};
const two = value => String(value).padStart(2, '0');
const today = () => { const d = new Date(); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
const dateIso = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/);
  const local = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const digits = raw.match(/^(\d{2})(\d{2})(\d{4})$/);
  const m = local || digits;
  if (!iso && !m) return '';
  const [y, month, day] = (iso ? [iso[1], iso[2], iso[3]] : [m[3], m[2], m[1]]).map(Number);
  if (y < 1 || y > 9999 || month < 1 || month > 12 || day < 1) return '';
  const d = new Date(0); d.setFullYear(y, month - 1, day); d.setHours(12, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== month - 1 || d.getDate() !== day) return '';
  return `${String(y).padStart(4, '0')}-${two(month)}-${two(day)}`;
};
const dateDisplay = value => { const iso = dateIso(value); return iso ? `${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}` : text(value); };
const initialFilters = () => { const d = today(); return { projectCode: '0', type: 'Agreement', fdate: d, tdate: d }; };
// Preserve the ISO date arguments previously produced by the native date inputs.
const apiFilters = filters => ({ ...filters, fdate: dateIso(filters.fdate), tdate: dateIso(filters.tdate) });
const headers = ['Sr/No', 'Entry Date', 'Customer', 'Mobile No', 'Project', 'Plot No [Project Code]', 'Type'];
const reportRow = (row, index) => [text(row.SRNOXT) || String(index + 1), dateDisplay(row.REG_DATE), text(row.NAME_DTL), text(row.MOBILE_NO), text(row.PROJECT_NAME), text(row.PLOT_NO), typeParts(row.TTYPE).label];
const safeCell = value => /^[\s\u0000-\u001f]*[=+@-]/.test(text(value)) ? "'" + text(value) : text(value);
const escapeHtml = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const download = (blob, filename) => { const href = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = href; link.download = filename; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(href), 1000); };

function EditableDate({ id, value, onChange }) {
  return <div className="input-group input-group-sm sor-date"><input id={id} className={`form-control${value.length >= 10 && !dateIso(value) ? ' is-invalid' : ''}`} type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10} value={value} onChange={event => onChange(event.target.value)} onBlur={() => { if (dateIso(value)) onChange(dateDisplay(value)); }}/><span className="input-group-text sor-calendar position-relative" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true"/><input type="date" aria-label={`Calendar for ${id.includes('from') ? 'From Date' : 'To Date'}`} value={dateIso(value)} onClick={event => { try { event.currentTarget.showPicker?.(); } catch {} }} onChange={event => onChange(dateDisplay(event.target.value))}/></span></div>;
}
const styles = `
.sor-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}
.sor-page .sor-filter-card{margin-top:-8px}.sor-page .card-body{padding:12px 15px}.sor-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}
.sor-page .form-label,.sor-page .sor-filters label{font-size:12px;font-weight:500;margin-bottom:4px;line-height:1.4}
.sor-page .sor-filters .form-control,.sor-page .sor-filters .form-select,.sor-page .sor-filters button[aria-haspopup]{min-height:34px;font-size:13px}
.sor-page .sor-date{flex-wrap:nowrap}.sor-page .sor-date>.form-control{min-width:0}.sor-calendar{min-width:34px;padding:0 9px;display:flex;align-items:center;justify-content:center;overflow:hidden}.sor-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.sor-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.sor-calendar:focus-within{outline:2px solid #8091c9;outline-offset:-2px}
.sor-page .sor-icon-button{width:34px;height:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}.sor-page .sor-search-button{height:34px;min-width:44px;width:100%}
.sor-page .sor-table th,.sor-page .sor-table td{padding:7px 9px;font-size:12px;vertical-align:middle}.sor-page .sor-table th{white-space:nowrap}.sor-page .sor-table td:nth-child(3){min-width:170px}.sor-page .sor-table td:nth-child(4),.sor-page .sor-table td:nth-child(2){white-space:nowrap}.sor-page .sor-table-search{max-width:290px;min-width:160px}.sor-page .sor-page-size{width:76px}.sor-page .pagination .page-link{min-width:30px;text-align:center}
@media(max-width:767.98px){.sor-page .sor-filter-card{margin-top:0}.sor-page .card-body{padding:10px}.sor-page .sor-table-search{max-width:none;width:100%}}
`;

export default function PlotorderdetailsPage({ companySelection, menuList = [] }) {
  const cpCode = Number(companySelection?.selected?.code) > 0 ? text(companySelection.selected.code) : '';
  const permission = getPagePermission(menuList, menuId);
  const [projects, setProjects] = useState([]);
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(() => apiFilters(initialFilters()));
  const [agreement, setAgreement] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!cpCode || !permission.canView) { setRows([]); setProjects([]); setLoading(false); return undefined; }
    const controller = new AbortController();
    setLoading(true); setError(''); setRows([]); setPage(1); setAgreement(null);
    getPlotOrderDetailsPageData(cpCode, applied, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setProjects(result.projects.map(normalize));
      setRows(result.rows.map(normalize));
    }).catch(err => { if (!controller.signal.aborted) { setRows([]); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, applied]);

  const projectOptions = useMemo(() => [{ value: '0', label: 'All Projects' }, ...projects.map(project => ({ value: text(project.PROJECT_CODE), label: text(project.NAME || project.PROJECT_NAME || project.PROJECT_CODE) }))], [projects]);
  const filteredRows = useMemo(() => {
    const terms = tableSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return terms.length ? rows.filter((row, index) => { const source = reportRow(row, index).join(' ').toLowerCase(); return terms.every(term => source.includes(term)); }) : rows;
  }, [rows, tableSearch]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const pageNumbers = Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index);
  const start = (currentPage - 1) * pageSize;
  const visibleRows = filteredRows.slice(start, start + pageSize);
  const records = () => filteredRows.map(reportRow);
  const exportDisabled = loading || exporting || !filteredRows.length;
  function search(event) {
    event.preventDefault(); setError(''); setNotice('');
    const next = apiFilters(filters);
    if (!next.fdate || !next.tdate) return setError('Enter valid From Date and To Date in DD/MM/YYYY format.');
    if (next.fdate > next.tdate) return setError('From Date cannot be later than To Date.');
    setFilters(current => ({ ...current, fdate: dateDisplay(next.fdate), tdate: dateDisplay(next.tdate) }));
    setTableSearch(''); setPage(1); setApplied(next);
  }
  function exportCsv() {
    const csv = [headers, ...records()].map(line => line.map(value => `"${safeCell(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    download(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'sale-order-report.csv');
  }
  async function copyReport() {
    setError(''); setNotice('');
    const all = records();
    const content = [headers, ...all].map(line => line.map(value => safeCell(value).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\r\n');
    try {
      try { if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(content); }
      catch { const input = document.createElement('textarea'); input.value = content; input.style.cssText = 'position:fixed;left:-9999px;top:0'; input.readOnly = true; document.body.appendChild(input); try { input.select(); if (!document.execCommand('copy')) throw new Error('Clipboard access denied.'); } finally { input.remove(); } }
      setNotice(`${all.length} records copied.`);
    } catch (err) { setError(err.message || 'Unable to copy report.'); }
  }
  async function exportExcel() {
    setError(''); setNotice(''); setExporting(true);
    const all = records();
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Sale Order Report', { views: [{ state: 'frozen', ySplit: 1 }] });
      sheet.addRow(headers); sheet.addRows(all);
      [9, 17, 44, 18, 28, 26, 26].forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
      sheet.getRow(1).eachCell(cell => { cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF405189' } }; });
      sheet.getRow(1).height = 24; sheet.autoFilter = 'A1:G1'; sheet.getColumn(4).numFmt = '@';
      sheet.eachRow(row => { row.alignment = { vertical: 'middle', wrapText: true }; });
      const buffer = await workbook.xlsx.writeBuffer();
      download(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'sale-order-report.xlsx');
    } catch (err) { setError(err.message || 'Unable to export Excel.'); }
    finally { setExporting(false); }
  }
  function printReport() {
    setError('');
    const all = records(); const printWindow = window.open('', '_blank');
    if (!printWindow) return setError('Allow pop-ups to print the report.');
    const heading = headers.map(value => `<th>${escapeHtml(value)}</th>`).join('');
    const body = all.map(row => `<tr>${row.map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('');
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Sale Order Report</title><style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{margin:0;background:#fff;color:#222;font:11px Arial,sans-serif}h2{margin:0 0 6px;font-size:19px}p{margin:0 0 12px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #aeb6c1;padding:6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e8edf6}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th:nth-child(1){width:5%}th:nth-child(2){width:11%}th:nth-child(3){width:25%}th:nth-child(4){width:13%}th:nth-child(5){width:16%}th:nth-child(6){width:17%}th:nth-child(7){width:13%}</style></head><body><h2>Sale Order Report</h2><p>${escapeHtml(dateDisplay(applied.fdate))} to ${escapeHtml(dateDisplay(applied.tdate))} · ${all.length} records</p><table><thead><tr>${heading}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    printWindow.document.close(); printWindow.focus(); printWindow.print();
  }
  const pageLink = (label, target, disabled, active = false, ariaLabel = label) => <li key={ariaLabel} className={`page-item${disabled ? ' disabled' : ''}${active ? ' active' : ''}`}><button type="button" className="page-link" aria-label={ariaLabel} aria-current={active ? 'page' : undefined} disabled={disabled} onClick={() => setPage(target)}>{label}</button></li>;

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a specific company to view plot orders.</div></div></div>;
  return <div className="page-content sor-page"><style>{styles}</style><div className="container-fluid">
    {!permission.canView && <div className="alert alert-warning">{permission.found ? 'You do not have permission to view Plot Order Details.' : `Plot Order Details (menu ID ${menuId}) is not present in your login menu.`}</div>}
    {permission.canView && <>
      <section className="card sor-filter-card"><div className="card-body"><form className="row align-items-end g-2 sor-filters" onSubmit={search}>
        <div className="col-6 col-lg-2"><label className="form-label" htmlFor="plot-order-from-date">From Date</label><EditableDate id="plot-order-from-date" value={filters.fdate} onChange={value => setFilters(current => ({ ...current, fdate: value }))}/></div>
        <div className="col-6 col-lg-2"><label className="form-label" htmlFor="plot-order-to-date">To Date</label><EditableDate id="plot-order-to-date" value={filters.tdate} onChange={value => setFilters(current => ({ ...current, tdate: value }))}/></div>
        <div className="col-12 col-md-6 col-lg-4"><SearchableSelect id="plot-order-project" label="Select Project" options={projectOptions} value={filters.projectCode} onChange={value => setFilters(current => ({ ...current, projectCode: value }))} placeholder="All Projects"/></div>
        <div className="col-9 col-md-4 col-lg-3"><label className="form-label" htmlFor="plot-order-type">Type</label><select id="plot-order-type" className="form-select form-select-sm" value={filters.type} onChange={event => setFilters(current => ({ ...current, type: event.target.value }))}>{orderTypes.map(type => <option key={type} value={type}>{type}</option>)}</select></div>
        <div className="col-3 col-md-2 col-lg-1 d-grid"><button type="submit" className="btn btn-primary btn-sm sor-search-button" title="Search" aria-label="Search" disabled={loading}><i className={loading ? 'ri-loader-4-line' : 'ri-search-line'} aria-hidden="true"/></button></div>
      </form></div></section>
      {error && <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2 py-2" role="alert"><span>{error}</span><button type="button" className="btn-close m-0 flex-shrink-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}
      {notice && <div className="alert alert-success d-flex align-items-center justify-content-between gap-2 py-2" role="status"><span>{notice}</span><button type="button" className="btn-close m-0 flex-shrink-0" aria-label="Dismiss" onClick={() => setNotice('')}/></div>}
      <section className="card"><div className="card-header d-flex align-items-center flex-wrap gap-2"><h5 className="card-title mb-0 flex-grow-1"><i className="ri-file-list-3-line text-primary me-2" aria-hidden="true"/>Sale Order Report <span className="text-muted fs-12 fw-normal">({filteredRows.length} records)</span></h5><div className="d-flex gap-2 flex-wrap"><button type="button" className="btn btn-soft-secondary btn-sm" onClick={copyReport} disabled={exportDisabled}><i className="ri-file-copy-line me-1" aria-hidden="true"/>Copy</button><button type="button" className="btn btn-soft-success btn-sm" onClick={exportExcel} disabled={exportDisabled}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>Excel</button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={exportCsv} disabled={exportDisabled}>Export CSV</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={printReport} disabled={exportDisabled}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button></div></div>
      <div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3">
        <div className="d-flex align-items-center flex-wrap gap-3">
          <div className="position-relative" style={{width:'260px',maxWidth:'100%'}}><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search sale order table" placeholder="Search table..." value={tableSearch} onChange={event => { setTableSearch(event.target.value); setPage(1); }}/></div>
          <div className="d-flex align-items-center gap-2 flex-shrink-0"><label className="small text-muted text-nowrap mb-0" htmlFor="sale-order-page-size">Rows per page</label><select id="sale-order-page-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10,25,50,100].map(size => <option key={size} value={size}>{size}</option>)}</select></div>
        </div><span className="small text-muted text-nowrap">Showing {filteredRows.length ? start + 1 : 0}–{Math.min(start + pageSize, filteredRows.length)} of {filteredRows.length} entries{filteredRows.length !== rows.length ? ` (filtered from ${rows.length})` : ''}</span></div>
        <div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0 sor-table"><thead className="table-light"><tr>{headers.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{visibleRows.map((row, index) => {
          const status = typeParts(row.TTYPE);
          const cancelled = ['2', '3'].includes(text(row.PURCHASE_CODE)) || /^cancelled/i.test(status.label);
          return <tr key={`${text(row.SRNO)}-${start + index}`}>{reportRow(row, start + index).slice(0,6).map((value, i) => <td key={i}>{value}</td>)}<td>{cancelled ? <span className="badge bg-danger-subtle text-danger">{status.label}</span> : <div className="d-flex align-items-start flex-column gap-1"><button type="button" className={`btn btn-sm btn-soft-${status.style} text-nowrap`} title={`View ${status.formatType}`} disabled={!text(row.SRNO).trim()} onClick={() => setAgreement({ SRNO: text(row.SRNO).trim(), TTYPE: status.formatType })}><i className="ri-file-text-line me-1" aria-hidden="true"/>{status.formatType === 'Token/Agreement' ? 'Token' : status.formatType}</button>{status.label !== status.formatType && !/^token$/i.test(status.label) && <span className="small text-muted">{status.label}</span>}</div>}</td></tr>;
        })}{!visibleRows.length && <tr><td colSpan="7" className="text-center text-muted py-4">{loading ? 'Loading plot orders...' : tableSearch.trim() && rows.length ? 'No matching plot orders found.' : 'No plot orders returned for the selected date range, project and type.'}</td></tr>}</tbody></table></div>
        <nav className="d-flex justify-content-end mt-3" aria-label="Sale order report pages"><ul className="pagination pagination-sm flex-wrap mb-0">{pageLink('First', 1, currentPage === 1)}{pageLink('Prev', currentPage - 1, currentPage === 1)}{firstPage > 1 && pageLink('…', firstPage - 1, false, false, 'Previous 10 pages')}{pageNumbers.map(number => pageLink(number, number, false, currentPage === number, `Page ${number}`))}{lastPage < pageCount && pageLink('…', lastPage + 1, false, false, 'Next 10 pages')}{pageLink('Next', currentPage + 1, currentPage === pageCount)}{pageLink('Last', pageCount, currentPage === pageCount)}</ul></nav>
      </div></section>
    </>}
    {agreement && permission.canView && cpCode && createPortal(<AggrementFormat key={`${cpCode}-${agreement.SRNO}-${agreement.TTYPE}`} cpCode={cpCode} srno={agreement.SRNO} formatType={agreement.TTYPE} onClose={() => setAgreement(null)}/>, document.body)}
  </div></div>;
}
