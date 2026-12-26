import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToastState } from '../utils/toastState.js';
import { createPortal } from 'react-dom';
import AggrementFormat from '../sacchiAggrement/AggrementFormat.jsx';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getPlotOrderDetailsPageData } from '../services/sacchidanandApi.js';
import PageHeading from '../components/PageHeading.jsx';
import { CustomerDialog } from './customercreation.jsx';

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
const str = v => String(v ?? '');
const html = v => str(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe = v => typeof v === 'number' ? String(v) : (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(str(v)) ? "'" : '') + str(v);
function companyName(selection, code) {
  const selected = selection?.selected || {};
  const name = code === '0' ? import.meta.env.VITE_PROJECT_NAME : [selected.name, selected.companyName, selected.COMPANY_NAME, selected.CPNAME, selected.cpName, selected.label, selected.NAME].find(v => str(v).trim() && !/^all\s+compan/i.test(str(v).trim()));
  if (!str(name).trim() || /^all\s+compan/i.test(str(name).trim())) throw new Error('Company name is unavailable in the current selection.');
  return str(name).trim();
}
function brandedDownload(data, filename, type) {
  const href=URL.createObjectURL(new Blob([data],{type})); const a=document.createElement('a'); a.href=href;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
async function exportBranded(type, {company,title,filters,headers,records,totals,numeric=[]}) {
  const date=new Date().toLocaleDateString('en-GB');
  const meta=[[company],[title],[`Filters: ${filters}`],[`Generated: ${date} | Records: ${records.length}`]];
  const data=[...meta,headers,...records,...(totals?[totals]:[])];
  const widths=headers.map((h,i)=>Math.min(38,Math.max(10,str(h).length+2,...records.slice(0,200).map(r=>str(r[i]).length+2))));
  const landscape=widths.reduce((a,b)=>a+b,0)>105;
  const filename=`${company}-${title}`.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_');
  if(type==='Copy') return navigator.clipboard.writeText(data.map(r=>r.map(v=>safe(v).replace(/[\t\r\n]/g,' ')).join('\t')).join('\n'));
  if(type==='Export CSV') return brandedDownload('\uFEFF'+data.map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),filename+'.csv','text/csv;charset=utf-8');
  if(type==='Excel') {
    const {default: ExcelJS}=await import('exceljs'); const book=new ExcelJS.Workbook();const sheet=book.addWorksheet('Report',{pageSetup:{paperSize:9,orientation:landscape?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'5:5'}});
    sheet.addRows(data); widths.forEach((w,i)=>sheet.getColumn(i+1).width=w);
    for(let i=1;i<=4;i++){sheet.mergeCells(i,1,i,headers.length);sheet.getRow(i).font={bold:i<=2,size:i===1?18:12};}
    sheet.getRow(5).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(5).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF405189'}};
    for(let i=5;i<=sheet.rowCount;i++) for(let j=1;j<=headers.length;j++){const c=sheet.getCell(i,j);c.border={top:{style:'thin',color:{argb:'FFDDE2E8'}},bottom:{style:'thin',color:{argb:'FFDDE2E8'}},left:{style:'thin',color:{argb:'FFDDE2E8'}},right:{style:'thin',color:{argb:'FFDDE2E8'}}};if(i>5&&numeric.includes(j-1)&&typeof c.value==='number')c.numFmt='#,##0.######';}
    if(totals)sheet.getRow(sheet.rowCount).font={bold:true};sheet.views=[{state:'frozen',ySplit:5}];return brandedDownload(await book.xlsx.writeBuffer(),filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  const win=window.open('','_blank');if(!win)throw new Error('Allow pop-ups to print the report.');win.opener=null;
  const font=Math.min(44,Math.max(5,(landscape?650:440)/Math.max(1,company.length)));
  const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag} ${numeric.includes(i)?'class="num"':''}>${html(typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:6}):v)}</${tag}>`).join('')+'</tr>';
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${html(title)}</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}body{font:11px Arial;margin:0;color:#222}h1{font-size:20px;margin:0}h2{font-size:15px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.num{text-align:right}.marks{display:none}@media print{.marks{display:block;position:fixed;inset:0;pointer-events:none;z-index:10}.mark{position:absolute;left:50%;transform:translate(-50%,-50%) rotate(-30deg);white-space:nowrap;color:#000;opacity:.07;font:bold ${font}px Arial;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="marks">${[20,50,80].map(y=>`<div class="mark" style="top:${y}%">${html(company)}</div>`).join('')}</div><h1>${html(company)}</h1><h2>${html(title)}</h2><p>${html(meta[2][0])}<br>${html(meta[3][0])}</p><table><thead>${row(headers,'th')}</thead><tbody>${records.map(r=>row(r)).join('')}${totals?row(totals,'th'):''}</tbody></table></body></html>`);win.document.close();win.focus();win.print();
}

function EditableDate({ id, value, onChange }) {
  return <div className="input-group input-group-sm sor-date"><input id={id} className={`form-control${value.length >= 10 && !dateIso(value) ? ' is-invalid' : ''}`} type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10} value={value} onChange={event => onChange(event.target.value)} onBlur={() => { if (dateIso(value)) onChange(dateDisplay(value)); }}/><span className="input-group-text sor-calendar position-relative" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true"/><input type="date" aria-label={`Calendar for ${id.includes('from') ? 'From Date' : 'To Date'}`} value={dateIso(value)} onClick={event => { try { event.currentTarget.showPicker?.(); } catch {} }} onChange={event => onChange(dateDisplay(event.target.value))}/></span></div>;
}
const styles = `
.sor-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}
.sor-page .sor-filter-card{margin-top:0}.sor-page .card-body{padding:12px 15px}.sor-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}
.sor-page .form-label,.sor-page .sor-filters label{font-size:12px;font-weight:500;margin-bottom:4px;line-height:1.4}
.sor-page .sor-filters .form-control,.sor-page .sor-filters .form-select,.sor-page .sor-filters button[aria-haspopup]{min-height:34px;font-size:13px}
.sor-page .sor-date{flex-wrap:nowrap}.sor-page .sor-date>.form-control{min-width:0}.sor-calendar{min-width:34px;padding:0 9px;display:flex;align-items:center;justify-content:center;overflow:hidden}.sor-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.sor-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.sor-calendar:focus-within{outline:2px solid #8091c9;outline-offset:-2px}
.sor-page .sor-icon-button{width:34px;height:32px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}.sor-page .sor-search-button{height:34px;min-width:44px;width:100%}
.sor-page .sor-table th,.sor-page .sor-table td{padding:7px 9px;font-size:12px;vertical-align:middle}.sor-page .sor-table th{white-space:nowrap}.sor-page .sor-table td:nth-child(3){min-width:170px}.sor-page .sor-table td:nth-child(4),.sor-page .sor-table td:nth-child(2){white-space:nowrap}.sor-page .sor-table-search{max-width:290px;min-width:160px}.sor-page .sor-page-size{width:76px}.sor-page .pagination .page-link{min-width:30px;text-align:center}
@media(max-width:767.98px){.sor-page .sor-filter-card{margin-top:0}.sor-page .card-body{padding:10px}.sor-page .sor-table-search{max-width:none;width:100%}}
`;

export default function PlotorderdetailsPage({ companySelection, menuList = [] }) {
  const navigate = useNavigate();
  const selectedCompanyCode = text(companySelection?.selected?.code);
  const cpCode = selectedCompanyCode === '0' ? '0' : Number(selectedCompanyCode) > 0 ? selectedCompanyCode : '';
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Plot Order Details';
  const customerPermission = getPagePermission(menuList, 15);
  const [projects, setProjects] = useState([]);
  const [loaded, setLoaded] = useState(null);
  const [sort, setSort] = useState(null);
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(() => apiFilters(initialFilters()));
  const [agreement, setAgreement] = useState(null);
  const [customerDialog, setCustomerDialog] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const requestKey = JSON.stringify([cpCode, applied, permission.canView]);
  const rows = loaded?.key === requestKey && permission.canView ? loaded.rows : [];
  useEffect(() => {
    if (!cpCode || !permission.canView) { setLoaded(null); setProjects([]); setLoading(false); return undefined; }
    const controller = new AbortController();
    setLoading(true); setError(''); setLoaded(null); setPage(1); setAgreement(null);
    getPlotOrderDetailsPageData(cpCode, applied, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setProjects(result.projects.map(normalize));
      setLoaded({key: requestKey, rows: result.rows.map(normalize).map((row, index) => ({...row, SRNOXT: text(row.SRNOXT) || String(index + 1)}))});
    }).catch(err => { if (!controller.signal.aborted) { setLoaded(null); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, applied, requestKey]);

  const projectOptions = useMemo(() => [{ value: '0', label: 'All Projects' }, ...projects.map(project => ({ value: text(project.PROJECT_CODE), label: text(project.NAME || project.PROJECT_NAME || project.PROJECT_CODE) }))], [projects]);
  const filteredRows = useMemo(() => {
    const terms = tableSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matching = terms.length ? rows.filter((row, index) => { const source = reportRow(row, index).join(' ').toLowerCase(); return terms.every(term => source.includes(term)); }) : rows;
    if (!sort) return matching;
    return [...matching].sort((a,b) => {
      let x = reportRow(a,0)[sort.index], y = reportRow(b,0)[sort.index];
      if (sort.index === 1) { x = dateIso(x); y = dateIso(y); }
      return sort.direction * x.localeCompare(y, 'en-IN', {numeric: true, sensitivity: 'base'});
    });
  }, [rows, tableSearch, sort]);
  const effectiveSize = pageSize === 0 ? Math.max(1, filteredRows.length) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / effectiveSize));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const pageNumbers = Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index);
  const start = (currentPage - 1) * effectiveSize;
  const visibleRows = filteredRows.slice(start, start + effectiveSize);
  const exportDisabled = loading || exporting || !filteredRows.length || loaded?.key !== requestKey;
  function changeSort(index) { setSort(previous => ({index, direction: previous?.index === index ? -previous.direction : 1})); setPage(1); }
  function search(event) {
    event.preventDefault(); setError(''); setNotice('');
    const next = apiFilters(filters);
    if (!next.fdate || !next.tdate) return setError('Enter valid From Date and To Date in DD/MM/YYYY format.');
    if (next.fdate > next.tdate) return setError('From Date cannot be later than To Date.');
    setFilters(current => ({ ...current, fdate: dateDisplay(next.fdate), tdate: dateDisplay(next.tdate) }));
    setTableSearch(''); setPage(1); setApplied(next);
  }
  async function runExport(type) {
    if (exportDisabled || !permission.canView) return;
    setError(''); setNotice(''); setExporting(true);
    try {
      const company = companyName(companySelection, cpCode);
      const project = projectOptions.find(option => option.value === applied.projectCode)?.label || applied.projectCode;
      const exportHeaders = headers.filter((_, index) => index !== 3);
      const records = filteredRows.map((row,index) => reportRow(row,index).filter((_, column) => column !== 3));
      await exportBranded(type, {company, title:'Sale Order Report', headers:exportHeaders, records,
        filters: `${dateDisplay(applied.fdate)} to ${dateDisplay(applied.tdate)} | Project: ${project} | Type: ${applied.type} | Table search: ${tableSearch.trim() ? 'Applied' : 'None'}`});
      if (type === 'Copy') setNotice(`${records.length} records copied.`);
    } catch (err) { setError(err.message || 'Unable to export report.'); }
    finally { setExporting(false); }
  }
  const pageLink = (label, target, disabled, active = false, ariaLabel = label) => <li key={ariaLabel} className={`page-item${disabled ? ' disabled' : ''}${active ? ' active' : ''}`}><button type="button" className="page-link" aria-label={ariaLabel} aria-current={active ? 'page' : undefined} disabled={disabled} onClick={() => setPage(target)}>{label}</button></li>;

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to view plot orders.</div></div></div>;
  return <div className="page-content sor-page"><style>{styles}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review plot orders by date, project and order type." onRefresh={() => setApplied(current => ({ ...current }))} refreshing={loading} actions={permission.canEdit && <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/customercreation')}><i className="ri-add-line me-1"/>Add Entry</button>}/>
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
      
      <section className="card"><div className="card-header d-flex align-items-center flex-wrap gap-2"><h5 className="card-title mb-0 flex-grow-1"><i className="ri-file-list-3-line text-primary me-2" aria-hidden="true"/>Sale Order Report <span className="text-muted fs-12 fw-normal">({filteredRows.length} records)</span></h5><div className="d-flex gap-2 flex-wrap"><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Copy')} disabled={exportDisabled}><i className="ri-file-copy-line me-1" aria-hidden="true"/>Copy</button><button type="button" className="btn btn-soft-success btn-sm" onClick={() => runExport('Excel')} disabled={exportDisabled}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>Excel</button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Export CSV')} disabled={exportDisabled}>Export CSV</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => runExport('Print')} disabled={exportDisabled}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button></div></div>
      <div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3">
        <div className="d-flex align-items-center flex-wrap gap-3">
          <div className="position-relative" style={{width:'260px',maxWidth:'100%'}}><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search sale order table" placeholder="Search table..." value={tableSearch} onChange={event => { setTableSearch(event.target.value); setPage(1); }}/></div>
          <div className="d-flex align-items-center gap-2 flex-shrink-0"><label className="small text-muted text-nowrap mb-0" htmlFor="sale-order-page-size">Rows per page</label><select id="sale-order-page-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10,25,50,100,0].map(size => <option key={size} value={size}>{size || 'All'}</option>)}</select></div>
        </div><span className="small text-muted text-nowrap">Showing {filteredRows.length ? start + 1 : 0}–{Math.min(start + effectiveSize, filteredRows.length)} of {filteredRows.length} entries{filteredRows.length !== rows.length ? ` (filtered from ${rows.length})` : ''}</span></div>
        <div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0 sor-table"><thead className="table-light"><tr>{headers.map((label,index) => <th key={label} scope="col" aria-sort={sort?.index === index ? (sort.direction === 1 ? 'ascending' : 'descending') : 'none'}><button type="button" className="btn btn-link text-reset p-0 text-decoration-none fw-semibold" style={{fontSize:'inherit'}} onClick={() => changeSort(index)}>{label} <i className={sort?.index === index ? (sort.direction === 1 ? 'ri-arrow-up-line' : 'ri-arrow-down-line') : 'ri-arrow-up-down-line'} aria-hidden="true"/></button></th>)}</tr></thead><tbody>{visibleRows.map((row, index) => {
          const status = typeParts(row.TTYPE);
          const cancelled = ['2', '3'].includes(text(row.PURCHASE_CODE)) || /^cancelled/i.test(status.label);
          return <tr key={`${text(row.SRNO)}-${start + index}`}>{reportRow(row, start + index).slice(0,6).map((value, i) => <td key={i}>{i === 2 && customerPermission.canView && text(row.CUST_CODE) ? <div className="d-flex align-items-center justify-content-between gap-2"><span>{value}</span><button type="button" className="btn btn-soft-success btn-sm" title="View customer" aria-label="View customer" onClick={() => setCustomerDialog({ customerCode: text(row.CUST_CODE) })}><i className="ri-user-3-line" aria-hidden="true"/></button></div> : value}</td>)}<td>{cancelled ? <span className="badge bg-danger-subtle text-danger">{status.label}</span> : <div className="d-flex align-items-start flex-column gap-1"><button type="button" className={`btn btn-sm btn-soft-${status.style} text-nowrap`} title={`View ${status.formatType}`} disabled={!text(row.SRNO).trim()} onClick={() => setAgreement({ SRNO: text(row.SRNO).trim(), TTYPE: status.formatType })}><i className="ri-file-text-line me-1" aria-hidden="true"/>{status.formatType === 'Token/Agreement' ? 'Token' : status.formatType}</button>{status.label !== status.formatType && !/^token$/i.test(status.label) && <span className="small text-muted">{status.label}</span>}</div>}</td></tr>;
        })}{!visibleRows.length && <tr><td colSpan="7" className="text-center text-muted py-4">{loading ? 'Loading plot orders...' : tableSearch.trim() && rows.length ? 'No matching plot orders found.' : 'No plot orders returned for the selected date range, project and type.'}</td></tr>}</tbody></table></div>
        <nav className="d-flex justify-content-end mt-3" aria-label="Sale order report pages"><ul className="pagination pagination-sm flex-wrap mb-0">{pageLink('First', 1, currentPage === 1)}{pageLink('Prev', currentPage - 1, currentPage === 1)}{firstPage > 1 && pageLink('…', firstPage - 1, false, false, 'Previous 10 pages')}{pageNumbers.map(number => pageLink(number, number, false, currentPage === number, `Page ${number}`))}{lastPage < pageCount && pageLink('…', lastPage + 1, false, false, 'Next 10 pages')}{pageLink('Next', currentPage + 1, currentPage === pageCount)}{pageLink('Last', pageCount, currentPage === pageCount)}</ul></nav>
      </div></section>
    </>}
    {agreement && loaded?.key === requestKey && permission.canView && cpCode && createPortal(<AggrementFormat key={`${cpCode}-${agreement.SRNO}-${agreement.TTYPE}`} cpCode={cpCode} srno={agreement.SRNO} formatType={agreement.TTYPE} onClose={() => setAgreement(null)}/>, document.body)}
    {customerDialog && <CustomerDialog cpCode={cpCode} profilePermission={customerPermission} masters={null} customerCode={customerDialog.customerCode} onClose={() => setCustomerDialog(null)} onSaved={message => { setCustomerDialog(null); setNotice(message); setApplied(current => ({ ...current })); }} />}
  </div></div>;
}
