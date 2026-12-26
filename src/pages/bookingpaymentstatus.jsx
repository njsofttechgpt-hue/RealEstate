import SearchableSelect from '../components/SearchableSelect.jsx';
import { useToastState } from '../utils/toastState.js';
import React, { useEffect, useState, useMemo, useRef, useLayoutEffect } from 'react';
import { CustomerDetailsModal, PlotDetailsModal } from './customerentrymodify.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getBookingPaymentStatusPageData } from '../services/sacchidanandApi.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 53;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const headers = [
  ['SRNOXT', 'Sr/No'], ['PLOT_NO', 'Plot No'], ['NAME_DTL', 'Cust Name'], ['ADMIN_NAME', 'Booked By'],
  ['BOOKING_DATE', 'Booking Date'], ['AGGR_AMT', 'Sale Value'], ['FIRM_NAME', 'FRM'],
  ['TRANSACTION_DATE', 'Payment Date'], ['TRANSACTION_TYPE', 'Payment Type'], ['TRANS_AMOUNT', 'Amount'],
  ['RECEIPT_NO', 'Voucher No'], ['REMARK', 'Payment Remark'], ['CHQ_BANK', 'Bank Name'],
  ['CREDITED', 'Paid Till'], ['BALANCE', 'Remaining'], ['RATE', 'Rate'], ['AREA_SQ_FT', 'SQ/FT']
];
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
const initialFilters = () => { const d = today(); return { projectCode: '0', fdate: d, tdate: d }; };
const apiFilters = filters => ({ ...filters, fdate: dateIso(filters.fdate), tdate: dateIso(filters.tdate) });
function EditableDate({ id, value, onChange }) {
  return <div className="input-group input-group-sm sor-date"><input id={id} className={`form-control${value.length >= 10 && !dateIso(value) ? ' is-invalid' : ''}`} type="text" inputMode="numeric" autoComplete="off" placeholder="DD/MM/YYYY" maxLength={10} value={value} onChange={event => onChange(event.target.value)} onBlur={() => { if (dateIso(value)) onChange(dateDisplay(value)); }}/><span className="input-group-text sor-calendar position-relative" title="Open calendar"><i className="ri-calendar-line" aria-hidden="true"/><input type="date" aria-label={`Calendar for ${id.includes('from') ? 'From Date' : 'To Date'}`} value={dateIso(value)} onClick={event => { try { event.currentTarget.showPicker?.(); } catch {} }} onChange={event => onChange(dateDisplay(event.target.value))}/></span></div>;
}
const styles = `.booking-payment-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.booking-payment-page .card-body{padding:12px 15px}.booking-payment-page .card-header{padding:12px 15px;background:var(--vz-card-bg,var(--bs-body-bg,#fff))}.booking-payment-page .form-label{font-size:12px;font-weight:500;margin-bottom:4px}.booking-payment-page .booking-filter-form{width:100%}.booking-payment-page .booking-table{width:100%;min-width:1500px;font-size:12px;line-height:1.45}.booking-payment-page .booking-table th,.booking-payment-page .booking-table td{padding:7px 9px;vertical-align:middle;white-space:normal;overflow-wrap:anywhere}.booking-payment-page .booking-table th{background:var(--vz-light,#f3f6f9);white-space:nowrap!important}.booking-payment-page .booking-table .booking-start td{border-top:2px solid var(--bs-border-color,#dee2e6)}.booking-payment-page .booking-table td.text-nowrap{white-space:normal!important}.booking-payment-page .booking-table .btn{white-space:normal;margin-top:3px;max-width:100%;line-height:1.2}.booking-payment-page .booking-report-heading{display:flex;align-items:center}.booking-payment-page .booking-report-heading i{flex-shrink:0}.booking-payment-page .booking-search{width:260px;max-width:100%}.booking-payment-page .booking-page-size{width:76px}.booking-payment-page .sor-date{flex-wrap:nowrap}.booking-payment-page .sor-date>.form-control{min-width:0}.booking-payment-page .sor-calendar{min-width:34px;padding:0 9px;display:flex;align-items:center;justify-content:center;overflow:hidden}.booking-payment-page .sor-calendar input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.booking-payment-page .sor-calendar input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.booking-payment-page .sor-calendar:focus-within{outline:2px solid #8091c9;outline-offset:-2px}@media(max-width:767.98px){.booking-payment-page .card-body{padding:10px}.booking-payment-page .booking-search{width:100%}}`;


const numericKeys = ['AGGR_AMT','TRANS_AMOUNT','CREDITED','BALANCE','RATE','AREA_SQ_FT'];
const numberValue = v => { const raw=text(v).trim().replace(/,/g,''); const n=Number(raw); return raw && Number.isFinite(n) ? n : null; };
function compareValues(a,b,k) {
  if(numericKeys.includes(k)) return (numberValue(a) ?? 0)-(numberValue(b) ?? 0);
  if(k.endsWith('DATE')) return dateIso(a).localeCompare(dateIso(b));
  return text(a).localeCompare(text(b),'en-IN',{numeric:true,sensitivity:'base'});
}
function resolveCompany(selected,code) {
  const name=code==='0'?import.meta.env.VITE_PROJECT_NAME:[selected.name,selected.companyName,selected.COMPANY_NAME,selected.CPNAME,selected.cpName,selected.label,selected.NAME].find(v=>text(v).trim()&&!/^all\s+compan/i.test(text(v).trim()));
  return text(name).trim();
}
function safeCell(value) {
  if(typeof value==='number') return String(value);
  const v=text(value).replace(/[\u0000-\u001f\u007f]/g,' ');
  return /^\s*[=+@-]/.test(v)?"'"+v:v;
}
function downloadReport(data,company,ext,type) {
  const href=URL.createObjectURL(new Blob([data],{type})); const a=document.createElement('a');
  a.href=href; a.download=`Booking Payment Status - ${company.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')}.${ext}`;
  document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function printReport(company,metadata,headings,records,footer) {
  const w=window.open('','_blank'); if(!w) throw new Error('Allow popups to print.');
  const d=w.document; d.title='Booking Payment Status';
  const landscape=headings.length>8;
  const style=d.createElement('style'); style.textContent=`@page{size:A4 ${landscape?'landscape':'portrait'};margin:9mm}body{margin:0;font:9px Arial;color:#111}h2,h3,p{margin:0 0 5px}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #bbb;padding:3px;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}tfoot{display:table-row-group}.wm{position:fixed;left:0;width:100%;height:0;text-align:center;z-index:0;pointer-events:none}.wm span{display:inline-block;transform:translateY(-50%) rotate(-30deg);color:#000;opacity:.07;font-weight:bold;white-space:nowrap}.report{position:relative;z-index:1}@media screen{.wm{display:none}}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
  d.head.append(style);
  for(const top of [17,50,83]) {const mark=d.createElement('div');mark.className='wm';mark.style.top=`${top}%`;const span=d.createElement('span');span.textContent=company;span.style.fontSize=`${Math.min(44,Math.max(8,(landscape?320:230)/Math.max(1,company.length)*2))}pt`;mark.append(span);d.body.append(mark);}
  const report=d.createElement('div');report.className='report';d.body.append(report);
  metadata.forEach((v,i)=>{const el=d.createElement(i===0?'h2':i===1?'h3':'p');el.textContent=v;report.append(el);});
  const table=d.createElement('table');const head=table.createTHead().insertRow();headings.forEach(v=>{const th=d.createElement('th');th.textContent=v;head.append(th);});
  const body=table.createTBody();const add=(row,section)=>{const tr=section.insertRow();row.forEach(v=>{const td=tr.insertCell();td.textContent=typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:3}):text(v);if(typeof v==='number')td.style.textAlign='right';});return tr;};
  records.forEach(r=>add(r,body));add(footer,table.createTFoot()).style.fontWeight='bold';report.append(table);w.focus();w.print();
}

export default function BookingpaymentstatusPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Booking Payment Status';
  const [filters, setFilters] = useState(initialFilters);
  const [applied, setApplied] = useState(() => apiFilters(initialFilters()));
  const [projects, setProjects] = useState([]);
  const projectOptions = useMemo(() => [{ value: '0', label: 'All Projects' }, ...projects.map(project => ({ value: text(project.PROJECT_CODE), label: text(project.NAME || project.PROJECT_NAME || project.PROJECT_CODE) }))], [projects]);
  const [rows, setRows] = useState([]);
  const [loadedCompany, setLoadedCompany] = useState(null);
  const [loadedFilters, setLoadedFilters] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  useEffect(() => {
    setRows([]); setLoadedCompany(null); setProjects([]);
    if (!cpCode || !permission.canView) { setProjects([]); setLoading(false); return; }
    const controller = new AbortController(); setLoading(true); setError('');
    getBookingPaymentStatusPageData(cpCode, applied, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setProjects((result.projects || []).map(normalize)); setRows((result.rows || []).map(normalize)); setLoadedCompany(cpCode); setLoadedFilters(applied); } })
      .catch(err => { if (!controller.signal.aborted) { setRows([]); setError(err.message || 'Unable to load booking payment status.'); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, applied]);
  function search(event) {
    event.preventDefault(); setError('');
    const query = apiFilters(filters);
    if ((filters.fdate.trim() && !query.fdate) || (filters.tdate.trim() && !query.tdate) || Boolean(query.fdate) !== Boolean(query.tdate) || (query.fdate && query.fdate > query.tdate)) return setError('Enter a valid From Date and To Date range (DD/MM/YYYY).');
    setApplied(query);
  }
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState('10');
  const [detail, setDetail] = useState(null);
  const customerPermission = getPagePermission(menuList, 15);
  const activeRows = loadedCompany === cpCode && loadedFilters === applied && !loading ? rows : [];
  const bookingFields = ['PLOT_NO','NAME_DTL','ADMIN_NAME','BOOKING_DATE','AGGR_AMT','FIRM_NAME','CREDITED','BALANCE','RATE','AREA_SQ_FT'];
  const [sort, setSort] = useState(null);
  const groups = useMemo(() => { const groups = [];
  for (const row of activeRows) {
    if (Number(row.PARTATION_SRNO) === 1 || !groups.length) groups.push([]);
    groups[groups.length - 1].push(row);
  }
  return groups; }, [activeRows]);
  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = groups.filter(g => g.some(r => headers.some(([k]) => (text(r[k]) + ' ' + (k.endsWith('DATE') ? dateDisplay(r[k]) : '')).toLowerCase().includes(q))));
    if (!sort) return found;
    const { key, direction } = sort;
    const val = g => g[0][key];
    return [...found].sort((a,b) => compareValues(val(a), val(b), key) * direction);
  }, [groups, query, sort]);
  const limit = size === 'All' ? Math.max(1, matching.length) : Number(size);
  const pages = Math.max(1, Math.ceil(matching.length / limit));
  const current = Math.min(page, pages);
  const visible = matching.slice((current-1)*limit, current*limit);
  const count = matching.reduce((n,g)=>n+g.length,0);
  useEffect(() => { setPage(1); setDetail(null); }, [cpCode, applied]);
  const selected = companySelection?.selected || {};
  const company = resolveCompany(selected, cpCode);
  const exportHeaders = headers.slice(1);
  const cell = (row,key) => Number(row.PARTATION_SRNO)>1 && bookingFields.includes(key) ? '' : text(row[key]);
  const displayCell = (row,key) => { const value=cell(row,key); if (!value) return ''; if (['BOOKING_DATE','TRANSACTION_DATE'].includes(key)) return dateDisplay(value); if (['AGGR_AMT','TRANS_AMOUNT','CREDITED','BALANCE','RATE','AREA_SQ_FT'].includes(key)) { const n=Number(value.replace(/,/g,'')); if(Number.isFinite(n)) return n.toLocaleString('en-IN',{maximumFractionDigits:key==='AREA_SQ_FT'?3:2}); } return value; };
  const totals = useMemo(() => {
    const result = { AGGR_AMT: 0, TRANS_AMOUNT: 0, CREDITED: 0, BALANCE: 0 };
    for (const g of matching) {
      for (const k of ['AGGR_AMT','CREDITED','BALANCE']) result[k] += numberValue(g[0][k]) ?? 0;
      for (const r of g) result.TRANS_AMOUNT += numberValue(r.TRANS_AMOUNT) ?? 0;
    }
    return result;
  }, [matching]);
  const exportCols = exportHeaders.filter(([k]) => !['NAME_DTL','REMARK','RECEIPT_NO','CHQ_BANK'].includes(k));
  const ready = Boolean(company && count && !loading && permission.canView && loadedCompany === cpCode && loadedFilters === applied);
  const scope = useRef(null);
  useLayoutEffect(() => { scope.current = ready ? {cpCode, applied, company} : null; return () => { scope.current = null; }; }, [ready, cpCode, applied, company]);
  const [notice, setNotice] = useToastState('', 'success');
  async function exportReport(kind) {
    if (!ready) return;
    const token = scope.current;
    const valid = () => token && scope.current === token;
    const project = projects.find(p => text(p.PROJECT_CODE) === applied.projectCode);
    const metadata = [company, 'Booking Payment Status', `From: ${dateDisplay(applied.fdate) || 'All'} | To: ${dateDisplay(applied.tdate) || 'All'}`, `Project: ${applied.projectCode === '0' ? 'All Projects' : text(project?.NAME || project?.PROJECT_NAME || applied.projectCode)}`, `Search: ${query || 'None'}`, `Generated: ${new Date().toLocaleString('en-IN')} | ${count} records | ${matching.length} bookings`];
    const headings = exportCols.map(([,l])=>l);
    const records = matching.flatMap(g => g.map(r => exportCols.map(([k]) => { const v=cell(r,k); return numericKeys.includes(k) && v !== '' ? numberValue(v) ?? v : displayCell(r,k); })));
    const footer = exportCols.map(([k],i) => i===0 ? 'Total' : totals[k] ?? '');
    const matrix = [...metadata.map(v=>[v]), headings, ...records, footer];
    try {
      setNotice('');
      if (kind==='Copy') { await navigator.clipboard.writeText(matrix.map(r=>r.map(safeCell).join('\t')).join('\n')); if(valid()) setNotice('Report copied.'); }
      if (kind==='CSV') downloadReport('\uFEFF'+matrix.map(r=>r.map(v=>'"'+safeCell(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'), company, 'csv','text/csv;charset=utf-8');
      if (kind==='Excel') {
        const mod=await import('exceljs'); if(!valid()) return;
        const book=new (mod.default||mod).Workbook(); const sheet=book.addWorksheet('Booking Payments');
        matrix.forEach(r=>sheet.addRow(r));
        metadata.forEach((_,i)=>sheet.mergeCells(i+1,1,i+1,headings.length));
        sheet.getRow(1).font={bold:true,size:16}; sheet.getRow(2).font={bold:true,size:13};
        const headerRow=metadata.length+1;
        sheet.getRow(headerRow).font={bold:true,color:{argb:'FFFFFFFF'}};
        sheet.getRow(headerRow).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF405189'}};
        sheet.getRow(matrix.length).font={bold:true};
        sheet.columns.forEach((c,i)=>{c.width= Math.max(14,headings[i].length+4);});
        for(let i=headerRow;i<=matrix.length;i++) sheet.getRow(i).eachCell({includeEmpty:true},(c,j)=>{c.border={bottom:{style:'thin',color:{argb:'FFDDE2E6'}}}; c.alignment={vertical:'middle',wrapText:true}; if(i>headerRow && numericKeys.includes(exportCols[j-1]?.[0])) c.numFmt='#,##0.00';});
        sheet.views=[{state:'frozen',ySplit:headerRow}];
        sheet.pageSetup={paperSize:9,orientation:headings.length>8?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:`${headerRow}:${headerRow}`};
        const buffer=await book.xlsx.writeBuffer(); if(valid()) downloadReport(buffer,company,'xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      }
      if(kind==='Print') printReport(company, metadata, headings, records, footer);
    } catch(err) { if(valid()) setError(err.message || 'Export failed.'); }
  }
  return <div className="page-content sor-page booking-payment-page"><style>{styles}</style><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review booking, payment and balance details." onRefresh={() => setApplied(current => ({ ...current }))} refreshing={loading}/>
    {!cpCode && <div className="alert alert-warning">Select a company to view booking payment status.</div>}
    {cpCode && !permission.canView && <div className="alert alert-warning">You do not have permission to view Booking Payment Status.</div>}
    {cpCode && permission.canView && <>
      <section className="card"><div className="card-body"><form className="row align-items-end g-2 booking-filter-form" onSubmit={search}>
        <div className="col-6 col-lg-2"><label className="form-label" htmlFor="booking-payment-from">From Booking Date</label><EditableDate id="booking-payment-from" value={filters.fdate} onChange={fdate => setFilters(value => ({ ...value, fdate }))}/></div>
        <div className="col-6 col-lg-2"><label className="form-label" htmlFor="booking-payment-to">To Booking Date</label><EditableDate id="booking-payment-to" value={filters.tdate} onChange={tdate => setFilters(value => ({ ...value, tdate }))}/></div>
        <div className="col-12 col-lg-2"><SearchableSelect id="booking-payment-project" label="Select Project" options={projectOptions} value={filters.projectCode} onChange={value => setFilters(current => ({ ...current, projectCode: value }))} placeholder="All Projects"/></div>
        <div className="col-12 col-lg-2 d-grid"><button type="submit" className="btn btn-primary btn-sm" disabled={loading}><i className="ri-search-line me-1"/>Search</button></div>
      </form></div></section>
      
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <section className="card booking-report"><div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2"><h5 className="booking-report-heading card-title mb-0 flex-grow-1"><i className="ri-file-list-3-line text-primary me-2" aria-hidden="true"/>Booking Payment Status <span className="text-muted fs-12 fw-normal">({count} records)</span></h5><div className="d-flex gap-2 flex-wrap">{['Copy','Excel','CSV','Print'].map(k=><button key={k} type="button" className={`btn btn-sm ${k==='Excel'?'btn-soft-success':k==='Print'?'btn-soft-primary':'btn-soft-secondary'}`} disabled={!ready} onClick={()=>exportReport(k)}><i className={`${({Copy:"ri-file-copy-line",Excel:"ri-file-excel-2-line",CSV:"ri-file-text-line",Print:"ri-printer-line"})[k]} me-1`} aria-hidden="true"/>{k === 'CSV' ? 'Export CSV' : k}</button>)}</div></div><div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3"><div className="d-flex align-items-center flex-wrap gap-3"><div className="position-relative booking-search"><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search table" placeholder="Search table..." value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></div><div className="d-flex align-items-center gap-2 flex-shrink-0"><label className="small text-muted text-nowrap mb-0" htmlFor="booking-payment-page-size">Bookings per page</label><select id="booking-payment-page-size" className="form-select form-select-sm booking-page-size" value={size} onChange={e=>{setSize(e.target.value);setPage(1);}}>{['10','25','50','100','All'].map(n=><option key={n}>{n}</option>)}</select></div></div><span className="small text-muted text-nowrap">Showing {matching.length ? (current-1)*limit+1 : 0}–{Math.min(current*limit,matching.length)} of {matching.length} bookings</span></div><div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0 booking-table"><thead className="table-light"><tr>{headers.slice(1).map(([k,l])=><th key={k} aria-sort={sort?.key===k ? (sort.direction===1?'ascending':'descending'):'none'}><button type="button" className="btn p-0 border-0 text-reset text-start fw-semibold" style={{fontSize:'inherit',whiteSpace:'normal'}} onClick={()=>{setSort(prev=>({key:k,direction:prev?.key===k?-prev.direction:1}));setPage(1);}}>{l} <span aria-hidden="true">{sort?.key===k?(sort.direction===1?'↑':'↓'):'↕'}</span></button></th>)}</tr></thead><tbody>{visible.flatMap((g,i)=>g.map((r,j)=><tr key={`${i}-${j}`} className={Number(r.PARTATION_SRNO)===1?'fw-bold booking-start':''}>{headers.slice(1).map(([k])=><td key={k} className={['AGGR_AMT','TRANS_AMOUNT','CREDITED','BALANCE','RATE','AREA_SQ_FT'].includes(k)?'text-end text-nowrap':''} >{displayCell(r,k)}{Number(r.PARTATION_SRNO)===1 && k==='PLOT_NO' && r.PLOT_SRNO && <div><button type="button" className="btn btn-success btn-sm py-0 px-1" style={{fontSize:10}} onClick={()=>setDetail({kind:'plot',row:{...r,SRNO:r.PLOT_SRNO},company:cpCode})}>Plot Details</button></div>}{Number(r.PARTATION_SRNO)===1 && k==='NAME_DTL' && r.CUST_CODE && customerPermission.canView && <div><button type="button" className="btn btn-success btn-sm py-0 px-1" style={{fontSize:10}} onClick={()=>setDetail({kind:'customer',row:{...r,source:'customerdetails'},company:cpCode})}>Customer Details</button></div>}</td>)}</tr>))}{!visible.length && <tr><td colSpan={16} className="text-center text-muted py-4">{loading?'Loading...':query.trim()?'No matching records found.':'No booking or payment records found for this filter.'}</td></tr>}</tbody>{count>0 && <tfoot className="table-light fw-bold"><tr>{headers.slice(1).map(([k],i)=><td key={k} className={i?'text-end':''}>{i===0?'Total':Object.hasOwn(totals,k)?totals[k].toLocaleString('en-IN',{maximumFractionDigits:2}):''}</td>)}</tr></tfoot>}</table></div><div className="d-flex justify-content-end gap-1 mt-2">{[['First',1],['Prev',current-1],...Array.from({length:Math.min(5,pages)},(_,i)=>Math.max(1,Math.min(current-2,pages-4))+i).map(p=>[String(p),p]),['Next',current+1],['Last',pages]].map(([l,p])=><button key={l} type="button" className={`btn btn-sm ${l===String(current)?'btn-primary':'btn-light'}`} aria-current={l===String(current)?"page":undefined} disabled={p<1||p>pages||(p===current&&l!==String(current))} onClick={()=>setPage(p)}>{l}</button>)}</div></div></section>
      {detail?.company===cpCode && loadedCompany===cpCode && loadedFilters===applied && !loading && detail.kind==='plot' && <PlotDetailsModal cpCode={cpCode} entry={detail.row} onClose={()=>setDetail(null)}/>}
      {detail?.company===cpCode && loadedCompany===cpCode && loadedFilters===applied && !loading && detail.kind==='customer' && customerPermission.canView && <CustomerDetailsModal cpCode={cpCode} entry={detail.row} permission={{...customerPermission,canEdit:false}} onClose={()=>setDetail(null)}/> }
    </>}
  </div></div>;
}
