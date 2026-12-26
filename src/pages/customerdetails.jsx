import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { CustomerDialog } from './customercreation.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getCustomerDetailsReport } from '../services/sacchidanandApi.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 15;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const two = value => String(value).padStart(2, '0');
const today = () => { const d = new Date(); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
const dateIso = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/);
  const local = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!iso && !local) return '';
  const [year, month, day] = (iso ? [iso[1], iso[2], iso[3]] : [local[3], local[2], local[1]]).map(Number);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return '';
  const date = new Date(0); date.setFullYear(year, month - 1, day); date.setHours(12, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}` : '';
};
const dateDisplay = value => { const iso = dateIso(value); return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : text(value); };
const dateForApi = value => { const iso = dateIso(value); return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''; };
const cell = value => text(value).replace(/<\s*br\s*\/?\s*>/gi, ', ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const columns = ['Sr/No', 'RegDate', 'Cust Name', 'Mobile No', 'City', 'Plot'];
const reportRow = (row, index) => [text(row.SRNOXT) || String(index + 1), dateDisplay(row.REG_DATE), cell(row.NAME_DTL), cell(row.MOBILE_NO), cell(row.CITY), cell(row.PLOT_HTML || row.PLOT_NO)];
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
async function exportBranded(type, {company,title,filters,headers,records,totals,numeric=[],isCurrent=()=>true}) {
  const date=new Date().toLocaleDateString('en-GB');
  const meta=[[company],[title],[`Filters: ${filters}`],[`Generated: ${date} | Records: ${records.length}`]];
  const data=[...meta,headers,...records,...(totals?[totals]:[])];
  const widths=headers.map((h,i)=>Math.min(38,Math.max(10,str(h).length+2,...records.slice(0,200).map(r=>str(r[i]).length+2))));
  const landscape=widths.reduce((a,b)=>a+b,0)>105;
  const filename=`${company}-${title}`.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_');
  if(type==='Copy') {
    const content=data.map(r=>r.map(v=>safe(v).replace(/[\t\r\n]/g,' ')).join('\t')).join('\r\n');
    try { await navigator.clipboard.writeText(content); } catch { const input=document.createElement('textarea'); input.value=content; input.style.cssText='position:fixed;left:-9999px'; document.body.append(input); try { input.select(); if(!document.execCommand('copy')) throw new Error('Clipboard access denied.'); } finally { input.remove(); } } return;
  }
  if(type==='Export CSV') return brandedDownload('\uFEFF'+data.map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),filename+'.csv','text/csv;charset=utf-8');
  if(type==='Excel') {
    const {default: ExcelJS}=await import('exceljs'); const book=new ExcelJS.Workbook();const sheet=book.addWorksheet('Report',{pageSetup:{paperSize:9,orientation:landscape?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'5:5'}});
    sheet.addRows(data); widths.forEach((w,i)=>sheet.getColumn(i+1).width=w);
    for(let i=1;i<=4;i++){sheet.mergeCells(i,1,i,headers.length);sheet.getRow(i).font={bold:i<=2,size:i===1?18:12};}
    sheet.getRow(5).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(5).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF405189'}};
    for(let i=5;i<=sheet.rowCount;i++) for(let j=1;j<=headers.length;j++){const c=sheet.getCell(i,j);c.border={top:{style:'thin',color:{argb:'FFDDE2E8'}},bottom:{style:'thin',color:{argb:'FFDDE2E8'}},left:{style:'thin',color:{argb:'FFDDE2E8'}},right:{style:'thin',color:{argb:'FFDDE2E8'}}};if(i>5&&numeric.includes(j-1)&&typeof c.value==='number')c.numFmt='#,##0.######';}
    if(totals)sheet.getRow(sheet.rowCount).font={bold:true};sheet.views=[{state:'frozen',ySplit:5}];const buffer=await book.xlsx.writeBuffer(); if(!isCurrent()) throw new Error('Report selection changed. Export cancelled.'); return brandedDownload(buffer,filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  const win=window.open('','_blank');if(!win)throw new Error('Allow pop-ups to print the report.');win.opener=null;
  const font=Math.min(44,Math.max(5,(landscape?650:440)/Math.max(1,company.length)));
  const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag} ${numeric.includes(i)?'class="num"':''}>${html(typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:6}):v)}</${tag}>`).join('')+'</tr>';
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${html(title)}</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}body{font:11px Arial;margin:0;color:#222}h1{font-size:20px;margin:0}h2{font-size:15px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.num{text-align:right}.marks{display:none}@media print{.marks{display:block;position:fixed;inset:0;pointer-events:none;z-index:10}.mark{position:absolute;left:50%;transform:translate(-50%,-50%) rotate(-30deg);white-space:nowrap;color:#000;opacity:.07;font:bold ${font}px Arial;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="marks">${[20,50,80].map(y=>`<div class="mark" style="top:${y}%">${html(company)}</div>`).join('')}</div><h1>${html(company)}</h1><h2>${html(title)}</h2><p>${html(meta[2][0])}<br>${html(meta[3][0])}</p><table><thead>${row(headers,'th')}</thead><tbody>${records.map(r=>row(r)).join('')}${totals?row(totals,'th'):''}</tbody></table></body></html>`);win.document.close();win.focus();win.print();
}

const initialFilters = () => { const date = today(); return { fdate: date, tdate: date, search: '' }; };
const styles = `
.cud-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}
.cud-page .card-body{padding:12px 15px}.cud-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}
.cud-page .form-label{font-size:12px;font-weight:500;margin-bottom:4px;line-height:1.4}.cud-page .cud-filters .form-control,.cud-page .cud-filters button{min-height:34px;font-size:13px}
.cud-page .cud-table th,.cud-page .cud-table td{padding:7px 9px;font-size:12px;vertical-align:middle}.cud-page .cud-table th{white-space:nowrap}.cud-page .cud-table td:nth-child(3){min-width:170px}.cud-page .cud-table td:nth-child(4),.cud-page .cud-table td:nth-child(2){white-space:nowrap}
.cud-page .cud-filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 42px minmax(0,1fr) minmax(150px,.66fr);gap:10px;align-items:end;margin:0}
.cud-page .cud-filter-or{display:flex;justify-content:center;align-items:center;height:36px}
.cud-page .cud-filter-actions{display:flex;gap:8px;align-items:center;min-width:0}
.cud-page .cud-filter-actions .cud-submit{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.cud-page .cud-filter-actions .cud-reset{flex:0 0 36px;width:36px;padding:0;display:grid;place-items:center;font-size:16px}
.cud-page .cud-filters .form-control,.cud-page .cud-filter-actions button,.cud-page .cud-date-icon{height:36px}
.cud-page .cud-date-icon{position:relative;cursor:pointer;overflow:hidden;padding:0;width:34px;display:grid;place-items:center}
.cud-page .cud-native-date{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;padding:0;border:0}
.cud-page .cud-date-icon:focus-within{outline:2px solid var(--bs-primary,#405189);outline-offset:-2px}
.cud-page .cud-action{width:30px;height:28px;display:inline-flex;align-items:center;justify-content:center;padding:0}
.cud-page .cud-loading{min-height:160px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}
@media(max-width:991.98px){.cud-page .cud-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.cud-page .cud-filter-or{grid-column:1/-1;height:auto}.cud-page .cud-filter-actions{align-self:end}}
@media(max-width:575.98px){.cud-page .cud-filter-name,.cud-page .cud-filter-actions{grid-column:1/-1}}
.cud-page .cud-search{max-width:290px;min-width:160px}.cud-page .pagination .page-link{min-width:30px;text-align:center}
@media(max-width:767.98px){.cud-page .card-body{padding:10px}.cud-page .cud-search{max-width:none;width:100%}}
`;

function EditableDate({ id, label, value, onChange }) {
  const pickerRef = useRef(null);

  function openCalendar() {
    const picker = pickerRef.current;
    if (!picker || typeof picker.showPicker !== 'function') return;
    try { picker.showPicker(); } catch { /* Native icon remains available. */ }
  }

  return (
    <div className="cud-date-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <div className="input-group input-group-sm">
        <input
          id={id}
          className={`form-control${value.length >= 10 && !dateIso(value) ? ' is-invalid' : ''}`}
          type="text"
          inputMode="text"
          autoComplete="off"
          placeholder="DD/MM/YYYY"
          maxLength={10}
          value={value}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' && event.altKey) {
              event.preventDefault();
              openCalendar();
            }
          }}
          onChange={event => onChange(event.target.value)}
          onBlur={() => { if (dateIso(value)) onChange(dateDisplay(value)); }}
        />
        <span className="input-group-text cud-date-icon" title={`Open ${label} calendar`}>
          <i className="ri-calendar-line" aria-hidden="true" />
          <input
            ref={pickerRef}
            type="date"
            className="cud-native-date"
            aria-label={`Open calendar for ${label}`}
            value={dateIso(value)}
            onClick={openCalendar}
            onChange={event => onChange(dateDisplay(event.target.value))}
          />
        </span>
      </div>
    </div>
  );
}

export default function CustomerdetailsPage({ companySelection, menuList = [] }) {
  const selectedCompanyCode = text(companySelection?.selected?.code);
  const cpCode = selectedCompanyCode === '0' ? '0' : Number(selectedCompanyCode) > 0 ? selectedCompanyCode : '';
  const pagePermission = getPagePermission(menuList, menuId);
  const permission = cpCode === '0' ? { ...pagePermission, canEdit: false, canDelete: false } : pagePermission;
  const pageTitle = pagePermission.name || 'Customer Details';
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [loaded, setLoaded] = useState(null);
  const [sort, setSort] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(cpCode && permission.canView));
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [customerEntry, setCustomerEntry] = useState(null);

  const requestKey = JSON.stringify([cpCode, permission.canView, applied]);
  const rows = useMemo(() => loaded?.key === requestKey && permission.canView ? loaded.rows : [], [loaded, requestKey, permission.canView]);
  const currentExport = useRef(null);
  useLayoutEffect(() => { currentExport.current = { requestKey, loaded, companySelection }; return () => { currentExport.current = null; }; }, [requestKey, loaded, companySelection]);

  useEffect(() => {
    setCustomerEntry(null);
    setNotice('');
  }, [cpCode, permission.canView]);

  useEffect(() => {
    if (!cpCode || !permission.canView) { setLoaded(null); setLoading(false); return undefined; }
    const controller = new AbortController();
    setLoading(true); setError(''); setLoaded(null); setPage(1);
    getCustomerDetailsReport(cpCode, { fdate: dateForApi(applied.fdate), tdate: dateForApi(applied.tdate), search: applied.search.trim() }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setLoaded({ key: requestKey, rows: result.map(normalize).map((row,index)=>({...row, SRNOXT: text(row.SRNOXT) || String(index+1)})) }); })
      .catch(err => { if (!controller.signal.aborted) { setLoaded(null); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, applied, requestKey]);

  const filteredRows = useMemo(() => {
    const terms = tableSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matching = terms.length ? rows.filter((row,index)=>terms.every(term=>reportRow(row,index).join(' ').toLowerCase().includes(term))) : rows;
    if (!sort) return matching;
    return [...matching].sort((a,b)=>{
      let x=reportRow(a,0)[sort.index], y=reportRow(b,0)[sort.index];
      if(sort.index===1){x=dateIso(x);y=dateIso(y);}
      return sort.direction*x.localeCompare(y,'en-IN',{numeric:true,sensitivity:'base'});
    });
  }, [rows, tableSearch, sort]);
  const effectiveSize = pageSize || Math.max(1,filteredRows.length);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / effectiveSize));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const pageNumbers = Array.from({ length: lastPage - firstPage + 1 }, (_, index) => firstPage + index);
  const start = (currentPage - 1) * effectiveSize;
  const visibleRows = filteredRows.slice(start, start + effectiveSize);
  const disabled = loading || exporting || !filteredRows.length || loaded?.key !== requestKey;
  const changeSort = useCallback(index => { setSort(old=>({index,direction:old?.index===index?-old.direction:1})); setPage(1); }, []);

  function search(event) {
    event.preventDefault();
    if (loading) return;
    setError(''); setNotice('');
    const from = filters.fdate.trim(), to = filters.tdate.trim();
    if (from && !dateIso(from)) return setError('Enter a valid From Date in DD/MM/YYYY format.');
    if (to && !dateIso(to)) return setError('Enter a valid To Date in DD/MM/YYYY format.');
    if (Boolean(from) !== Boolean(to)) return setError('Enter both From Date and To Date, or leave both blank.');
    if (from && dateIso(from) > dateIso(to)) return setError('From Date cannot be later than To Date.');
    setFilters(current => ({ ...current, fdate: from ? dateDisplay(from) : '', tdate: to ? dateDisplay(to) : '' }));
    setLoading(true); setTableSearch(''); setPage(1); setApplied({ ...filters, fdate: from ? dateDisplay(from) : '', tdate: to ? dateDisplay(to) : '' });
  }
  function resetFilters() {
    if (loading) return;
    const next = initialFilters();
    setLoading(true); setError(''); setNotice(''); setFilters(next); setApplied(next); setTableSearch(''); setPage(1);
  }
  async function runExport(type) {
    if (disabled || !permission.canView) return;
    setError(''); setNotice(''); setExporting(true);
    const snapshot = currentExport.current;
    try {
      const company = companyName(companySelection, cpCode);
      const records = filteredRows.map((row,index)=>reportRow(row,index).filter((_,i)=>i!==3));
      await exportBranded(type, { company, title:'Customer Details', headers:columns.filter((_,i)=>i!==3), records,
        filters:`From: ${applied.fdate || 'All dates'} | To: ${applied.tdate || 'All dates'} | Name/Mobile search: ${applied.search.trim()?'Applied':'None'} | Table search: ${tableSearch.trim()?'Applied':'None'}`,
        isCurrent:()=>currentExport.current===snapshot });
      if(type==='Copy') setNotice(`${records.length} records copied.`);
    } catch(err) { setError(err.message || 'Unable to export report.'); }
    finally { setExporting(false); }
  }

  const pageLink = (label, target, isDisabled, active = false, ariaLabel = label) => <li key={ariaLabel} className={`page-item${isDisabled ? ' disabled' : ''}${active ? ' active' : ''}`}><button type="button" className="page-link" aria-label={ariaLabel} aria-current={active ? 'page' : undefined} disabled={isDisabled} onClick={() => setPage(target)}>{label}</button></li>;
  function openCustomer(row, startEditing = false) {
    if (!permission.canView || (startEditing && !permission.canEdit)) return;
    const customerCode = text(row.CUST_CODE).trim();
    if (!customerCode) { setError('Customer code is missing.'); return; }
    setError(''); setNotice('');
    setCustomerEntry({ ...row, CUST_CODE: customerCode, source: 'customerdetails', startEditing });
  }

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to view customer details.</div></div></div>;
  return <div className="page-content cud-page"><style>{styles}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review customer registration records and details." onRefresh={() => setApplied(current => ({ ...current }))} refreshing={loading} actions={permission.canEdit && <button type="button" className="btn btn-primary btn-sm" onClick={() => setCustomerEntry({ CUST_CODE: '', source: 'customerdetails', startEditing: true })}><i className="ri-user-add-line me-1"/>Add Customer</button>}/>
    {!permission.canView && <div className="alert alert-warning">{permission.found ? 'You do not have permission to view Customer Details.' : `Customer Details (menu ID ${menuId}) is not present in your login menu.`}</div>}
    {permission.canView && <>
      <section className="card">
        <div className="card-body">
          <form className="cud-filters" onSubmit={search} aria-busy={loading}>
            <EditableDate id="customer-details-from" label="From Date" value={filters.fdate} onChange={value => setFilters(current => ({ ...current, fdate: value }))} />
            <EditableDate id="customer-details-to" label="To Date" value={filters.tdate} onChange={value => setFilters(current => ({ ...current, tdate: value }))} />
            <div className="cud-filter-or"><span className="small fw-semibold text-muted">OR</span></div>
            <div className="cud-filter-name">
              <label className="form-label" htmlFor="customer-details-search">Search By Name/Mobile</label>
              <input id="customer-details-search" className="form-control form-control-sm" maxLength={100} placeholder="Search By Name/Mobile" value={filters.search} onChange={event => setFilters(current => ({ ...current, search: event.target.value }))} />
            </div>
            <div className="cud-filter-actions">
              <button className="btn btn-primary btn-sm cud-submit" type="submit" disabled={loading}>
                {loading ? <span className="spinner-border spinner-border-sm" aria-hidden="true" /> : <i className="ri-search-line" aria-hidden="true" />}
                <span>{loading ? 'Loading...' : 'Search'}</span>
              </button>
              <button className="btn btn-soft-secondary btn-sm cud-reset" type="button" onClick={resetFilters} disabled={loading} title="Reset filters to today" aria-label="Reset filters">
                <i className="ri-refresh-line" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </section>
      {error && <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2 py-2" role="alert"><span>{error}</span><button type="button" className="btn-close m-0 flex-shrink-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}
      
      <section className="card"><div className="card-header d-flex align-items-center flex-wrap gap-2"><h5 className="card-title mb-0 flex-grow-1"><i className="ri-folder-user-line text-primary me-2" aria-hidden="true"/>Customer Details <span className="text-muted fs-12 fw-normal">({loading ? 'Loading...' : `${filteredRows.length} records`})</span></h5><div className="d-flex gap-2 flex-wrap"><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Copy')} disabled={disabled}><i className="ri-file-copy-line me-1" aria-hidden="true"/>Copy</button><button type="button" className="btn btn-soft-success btn-sm" onClick={() => runExport('Excel')} disabled={disabled}><i className="ri-file-excel-2-line me-1" aria-hidden="true"/>Excel</button><button type="button" className="btn btn-soft-secondary btn-sm" onClick={() => runExport('Export CSV')} disabled={disabled}><i className="ri-download-2-line me-1" aria-hidden="true"/>Export CSV</button><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => runExport('Print')} disabled={disabled}><i className="ri-printer-line me-1" aria-hidden="true"/>Print</button></div></div>
        <div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3"><div className="d-flex align-items-center flex-wrap gap-3"><div className="position-relative" style={{width:260,maxWidth:'100%'}}><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} disabled={loading} aria-label="Search customer details table" placeholder="Search table..." value={tableSearch} onChange={event => { setTableSearch(event.target.value); setPage(1); }}/></div><div className="d-flex align-items-center gap-2 flex-shrink-0"><label className="small text-muted text-nowrap mb-0" htmlFor="customer-details-page-size">Rows per page</label><select id="customer-details-page-size" disabled={loading} className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10,25,50,100,0].map(size => <option key={size} value={size}>{size || 'All'}</option>)}</select></div></div><span className="small text-muted text-nowrap">{loading ? 'Loading data...' : `Showing ${filteredRows.length ? start + 1 : 0}–${Math.min(start + effectiveSize, filteredRows.length)} of ${filteredRows.length} entries${filteredRows.length !== rows.length ? ` (filtered from ${rows.length})` : ''}`}</span></div>
          <div className="table-responsive"><table aria-busy={loading} className="table table-sm table-bordered table-striped table-hover align-middle mb-0 cud-table"><thead className="table-light"><tr>{columns.map((label,index)=><th key={label} scope="col" aria-sort={sort?.index===index?(sort.direction===1?'ascending':'descending'):'none'}><button type="button" className="btn btn-link text-reset p-0 text-decoration-none fw-semibold" style={{fontSize:'inherit'}} onClick={()=>changeSort(index)}>{label} <i className={sort?.index===index?(sort.direction===1?'ri-arrow-up-line':'ri-arrow-down-line'):'ri-arrow-up-down-line'} aria-hidden="true"/></button></th>)}<th scope="col">Edit/View</th></tr></thead><tbody>{!loading && visibleRows.map((row,index)=><tr key={`${text(row.SRNO)}-${start+index}`}>{reportRow(row,start+index).map((value,i)=><td key={i}>{value}</td>)}<td><div className="d-flex gap-1 flex-nowrap"><button type="button" className="btn btn-soft-primary btn-sm cud-action" onClick={()=>openCustomer(row)} title="View customer" aria-label={`View ${cell(row.NAME_DTL)}`}><i className="ri-eye-line" aria-hidden="true"/></button>{permission.canEdit&&<button type="button" className="btn btn-soft-warning btn-sm cud-action" onClick={()=>openCustomer(row, true)} title="Edit customer" aria-label={`Edit ${cell(row.NAME_DTL)}`}><i className="ri-edit-2-line" aria-hidden="true"/></button>}</div></td></tr>)}{loading ? <tr><td colSpan="7"><div className="cud-loading text-muted" role="status" aria-live="polite"><span className="spinner-border text-primary" aria-hidden="true"/><span>Loading customer details...</span></div></td></tr> : !visibleRows.length && <tr><td colSpan="7" className="text-center text-muted py-4">{error ? 'Unable to load customer details.' : tableSearch.trim() && rows.length ? 'No matching customers found.' : 'No customer details returned for the selected filters.'}</td></tr>}</tbody></table></div>
          {!loading && <nav className="d-flex justify-content-end align-items-center flex-wrap gap-2 mt-3" aria-label="Customer details pagination"><ul className="pagination pagination-sm flex-wrap mb-0">{pageLink('First',1,currentPage===1,false,'First page')}{pageLink('Prev',currentPage-1,currentPage===1,false,'Previous page')}{firstPage>1 && pageLink("…",firstPage-1,false,false,"Previous 10 pages")}{pageNumbers.map(n=>pageLink(n,n,false,currentPage===n,`Page ${n}`))}{lastPage<pageCount && pageLink("…",lastPage+1,false,false,"Next 10 pages")}{pageLink('Next',currentPage+1,currentPage===pageCount,false,'Next page')}{pageLink('Last',pageCount,currentPage===pageCount,false,'Last page')}</ul></nav>}
        </div></section>
    </>}
    {customerEntry && <CustomerDialog key={`${cpCode}-${customerEntry.CUST_CODE || ''}-${customerEntry.SRNO || ''}`} cpCode={cpCode} profilePermission={permission} masters={null} customerCode={customerEntry.CUST_CODE} onClose={()=>setCustomerEntry(null)} onSaved={message=>{setCustomerEntry(null);setNotice(message);setLoading(true);setApplied(current=>({...current}));}} />}
  </div></div>;
}
