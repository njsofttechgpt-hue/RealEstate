import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { deleteTokenOrder, getTokenOrderDetailsPageData, getTokenOrderPlotDetails, url } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 21;
const text = value => value == null ? '' : String(value);
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const displayDate = value => {
  const raw = text(value).trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return raw;
};
const str = v => String(v ?? '');
const html = v => str(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe = v => typeof v === 'number' ? String(v) : (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(str(v)) ? "'" : '') + str(v);
function companyName(selection, code) {
  const selected = selection?.selected || {};
  const name = code === '0' ? import.meta.env.VITE_PROJECT_NAME : selected.name ?? selected.companyName ?? selected.COMPANY_NAME ?? selected.CPNAME ?? selected.cpName ?? selected.label ?? selected.NAME;
  if (!str(name).trim()) throw new Error('Company name is unavailable in the current selection.');
  if (/^all compan/i.test(str(name).trim())) throw new Error('Actual company name is unavailable.');
  return str(name).trim();
}
function download(data, filename, type) {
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
  if(type==='Export CSV') return download('\uFEFF'+data.map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),filename+'.csv','text/csv;charset=utf-8');
  if(type==='Excel') {
    const book=new ExcelJS.Workbook();const sheet=book.addWorksheet('Report',{pageSetup:{paperSize:9,orientation:landscape?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'5:5'}});
    sheet.addRows(data); widths.forEach((w,i)=>sheet.getColumn(i+1).width=w);
    for(let i=1;i<=4;i++){sheet.mergeCells(i,1,i,headers.length);sheet.getRow(i).font={bold:i<=2,size:i===1?18:12};}
    sheet.getRow(5).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(5).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF405189'}};
    for(let i=5;i<=sheet.rowCount;i++) for(let j=1;j<=headers.length;j++){const c=sheet.getCell(i,j);c.border={top:{style:'thin',color:{argb:'FFDDE2E8'}},bottom:{style:'thin',color:{argb:'FFDDE2E8'}},left:{style:'thin',color:{argb:'FFDDE2E8'}},right:{style:'thin',color:{argb:'FFDDE2E8'}}};if(i>5&&numeric.includes(j-1)&&typeof c.value==='number')c.numFmt='#,##0.######';}
    if(totals)sheet.getRow(sheet.rowCount).font={bold:true};sheet.views=[{state:'frozen',ySplit:5}];return download(await book.xlsx.writeBuffer(),filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  const win=window.open('','_blank');if(!win)throw new Error('Allow pop-ups to print the report.');win.opener=null;
  const font=Math.min(44,Math.max(10,(landscape?800:550)/Math.max(1,company.length)*1.5));
  const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag} ${numeric.includes(i)?'class="num"':''}>${html(typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:6}):v)}</${tag}>`).join('')+'</tr>';
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${html(title)}</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}body{font:11px Arial;margin:0;color:#222}h1{font-size:20px;margin:0}h2{font-size:15px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.num{text-align:right}.marks{display:none}@media print{.marks{display:block;position:fixed;inset:0;pointer-events:none;z-index:10}.mark{position:absolute;left:50%;transform:translate(-50%,-50%) rotate(-30deg);white-space:nowrap;color:#000;opacity:.07;font:bold ${font}px Arial;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="marks">${[20,50,80].map(y=>`<div class="mark" style="top:${y}%">${html(company)}</div>`).join('')}</div><h1>${html(company)}</h1><h2>${html(title)}</h2><p>${html(meta[2][0])}<br>${html(meta[3][0])}</p><table><thead>${row(headers,'th')}</thead><tbody>${records.map(r=>row(r)).join('')}${totals?row(totals,'th'):''}</tbody></table></body></html>`);win.document.close();win.focus();win.print();
}

const imageUrl = name => {
  const file = text(name).split(/[\\/]/).pop();
  return file ? url(`/Images/${encodeURIComponent(file)}`) : '';
};
const amount = v => { const n=Number(text(v).replace(/,/g,'')); return Number.isFinite(n)?n:0; };
const money = v => amount(v).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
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
  const selectedCompanyCode = text(companySelection?.selected?.code);
  const cpCode = selectedCompanyCode === '0' ? '0' : Number(selectedCompanyCode) > 0 ? selectedCompanyCode : '';
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Token Details';
  const canEdit = cpCode !== '0' && permission.canEdit;
  const [projects, setProjects] = useState([]);
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState({ projectCode: '0', type: 'N' });
  const [applied, setApplied] = useState({ projectCode: '0', type: 'N' });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(null);
  const [loadedKey, setLoadedKey] = useState('');
  const plotRequest = useRef(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [image, setImage] = useState(null);
  const [plot, setPlot] = useState(null);
  const [plotLoading, setPlotLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const requestKey = JSON.stringify([cpCode, applied, permission.canView]);
  const scopeRef = useRef(requestKey);
  scopeRef.current = requestKey;
  useEffect(() => {
    plotRequest.current++; setPlot(null); setPlotLoading(false); setImage(null);
    setLoadedKey('');
    if (!cpCode || !permission.canView) { setRows([]); setProjects([]); setLoading(false); return undefined; }
    const controller = new AbortController();
    setLoading(true); setError(''); setRows([]);
    getTokenOrderDetailsPageData(cpCode, applied, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setProjects(result.projects.map(normalize)); setRows(result.rows.map(normalize)); setLoadedKey(requestKey); setPage(1);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, applied, requestKey]);

  const projectOptions = useMemo(() => [{ value: '0', label: 'All Projects' }, ...projects.map(row => ({ value: text(row.PROJECT_CODE), label: text(row.NAME || row.PROJECT_NAME || row.PROJECT_CODE) }))], [projects]);
  const ready = !!cpCode && permission.canView && loadedKey === requestKey && !loading;
  const reportValue = useCallback((row, key) => key === 'EXP_DATESHOW' ? displayDate(row.EXP_DATESHOW || row.TOKEN_EXPIRED_DATE) : key.endsWith('DATE') ? displayDate(row[key]) : text(row[key]), []);
  const filtered = useMemo(() => {
    if (!ready) return [];
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const result = rows.filter(row => terms.every(term => columns.map(([key]) => reportValue(row,key)).join(' ').toLowerCase().includes(term)));
    if (!sort) return result;
    const value = row => {
      const raw = reportValue(row, sort.key);
      if (sort.key === 'AMOUNT' || sort.key === 'SRNOXT') return Number(raw.replace(/,/g,'')) || 0;
      if (sort.key.includes('DATE')) { const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? Number(m[3])*10000+Number(m[2])*100+Number(m[1]) : 0; }
      return raw;
    };
    return result.sort((a,b) => { const x=value(a), y=value(b); return sort.direction * (typeof x === 'number' ? x-y : x.localeCompare(y, 'en-IN', {numeric:true,sensitivity:'base'})); });
  }, [rows, query, sort, ready, reportValue]);
  const total = useMemo(() => filtered.reduce((sum,row)=>sum+amount(row.AMOUNT),0), [filtered]);
  const size = pageSize === 'All' ? Math.max(1,filtered.length) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const visible = filtered.slice((currentPage - 1) * size, currentPage * size);

  function search(event) { event.preventDefault(); setError(''); setNotice(''); setApplied({ ...filters }); setPage(1); }
  async function showPlot(row) {
    const id = ++plotRequest.current; const scope = requestKey;
    setPlotLoading(true); setPlot({ row: null, error: '' });
    try { const result = await getTokenOrderPlotDetails(cpCode, text(row.PROJECT_CODE || row.PROJECT_CODE_DTL || '0'), text(row.PLOT_SRNO), text(row.SRNO)); if (id === plotRequest.current && scope === scopeRef.current) setPlot({ row: normalize(result?.data ?? result), error: '' }); }
    catch (err) { if (id === plotRequest.current && scope === scopeRef.current) setPlot({ row: null, error: err.message }); }
    finally { if (id === plotRequest.current && scope === scopeRef.current) setPlotLoading(false); }
  }
  async function remove(row) {
    if (!canEdit || busy) return;
    if (!await confirmAction(`Delete token ${text(row.SRNOXT || row.SRNO)} for ${text(row.NAME_DTL)}?`, { confirmButtonText: 'Yes, Delete' })) return;
    setBusy(text(row.SRNO)); setError(''); setNotice('');
    const closeLoading = showLoadingAlert('Deleting token...');
    try { const result = await deleteTokenOrder(cpCode, text(row.SRNO)); setNotice(result.message || 'Token deleted successfully.'); setApplied(current => ({ ...current })); }
    catch (err) { setError(err.message); }
    finally { closeLoading(); setBusy(''); }
  }
  async function runExport(type) {
    if (!ready || !filtered.length || exporting) return;
    setError(''); setExporting(true);
    try {
      const company = companyName(companySelection, cpCode);
      const safeColumns = columns.filter(([key]) => !['MOBILE_NO','AADHAR_NO'].includes(key));
      const headers = safeColumns.map(([,label])=>label);
      const records = filtered.map(row=>safeColumns.map(([key])=>key==='AMOUNT'?amount(row[key]):reportValue(row,key)));
      const totals = headers.map((_,i)=>i===0?'Total':i===3?total:'');
      const project = projectOptions.find(p=>p.value===applied.projectCode)?.label || applied.projectCode;
      const status = ({N:'Token Pending',E:'Token Expired',Y:'Token Transfer',D:'Token Deleted'})[applied.type] || applied.type;
      await exportBranded(type,{company,title:'Token Details',filters:`Project: ${project} | Type: ${status} | Table search: ${query.trim()?'Applied':'None'}`,headers,records,totals,numeric:[3]});
      if(type==='Copy') setNotice('Token details copied to clipboard.');
    } catch(err) { setError(err.message); } finally { setExporting(false); }
  }
  const copyRows = () => runExport('Copy');
  const exportExcel = () => runExport('Excel');
  const exportCsv = () => runExport('Export CSV');
  const printReport = () => runExport('Print');
  if (!permission.canView) return <div className="alert alert-warning">You do not have permission to view Token Details.</div>;

  return <div className="page-content token-details-page"><div className="container-fluid">
    <style>{`.token-details-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.token-details-page .card-header{padding:11px 15px}.token-details-page .card-body{padding:12px 15px}.token-details-page .form-label{font-size:12px;margin-bottom:4px}.token-details-page .form-control,.token-details-page .form-select{font-size:13px;min-height:34px}.token-details-page .table th,.token-details-page .table td{padding:7px 9px;font-size:12px;vertical-align:middle}.token-details-page .table th{white-space:nowrap}.token-details-page .table td:nth-child(5),.token-details-page .table td:nth-child(8),.token-details-page .table td:nth-child(10){min-width:135px}.token-details-page .token-action{flex-shrink:0}.token-details-page .page-size{width:78px}.token-details-page .table-search{max-width:290px}.token-details-page .pagination .page-link{min-width:30px;text-align:center}.token-details-page .report-search{width:260px;max-width:100%}.token-details-page .token-action{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;font-size:16px;margin-left:4px;vertical-align:middle}.token-details-page .table-responsive{max-width:100%;overflow-x:auto}.token-details-page .table thead th{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}.token-details-page .token-detail-value{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9));border:1px solid var(--bs-border-color,#e9ebec);border-radius:5px;padding:9px;height:100%;overflow-wrap:anywhere}.token-details-page .modal-header .btn-close{margin:0}.token-details-page form .form-control,.token-details-page form .form-select,.token-details-page form button{min-height:34px}.token-details-page .row>*{min-width:0}@media(max-width:767.98px){.token-details-page .card-body{padding:10px}.token-details-page .table-search{max-width:none}}`}</style>
    <PageHeading title={pageTitle} subtitle="Review token orders, expiry dates and customer details." onRefresh={() => setApplied(current => ({ ...current }))} refreshing={loading}/>
    {error && <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2 py-2" role="alert"><span>{error}</span><button type="button" className="btn-close flex-shrink-0 m-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}
    <section className="card"><div className="card-body"><form className="row g-2 align-items-end" onSubmit={search}><div className="col-12 col-md-5"><SearchableSelect id="token-project-filter" label="Select Project" options={projectOptions} value={filters.projectCode} onChange={value => setFilters(current => ({ ...current, projectCode: value }))} placeholder="All Projects"/></div><div className="col-12 col-md-5"><label className="form-label" htmlFor="token-type-filter">Type</label><select id="token-type-filter" className="form-select form-select-sm" value={filters.type} onChange={event => setFilters(current => ({ ...current, type: event.target.value }))}><option value="N">Token Pending</option><option value="E">Token Expired</option><option value="Y">Token Transfer</option><option value="D">Token Deleted</option></select></div><div className="col-12 col-md-2 d-grid"><button className="btn btn-primary btn-sm" type="submit" title="Search" aria-label="Search" disabled={loading}><i className="ri-search-line me-1" aria-hidden="true"/>Search</button></div></form></div></section>
    <section className="card"><div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2"><h5 className="card-title mb-0"><i className="ri-file-list-3-line text-primary me-2"/>Token Details <span className="text-muted fs-13">({filtered.length} records)</span></h5><div className="d-flex gap-2 flex-wrap">
      <button type="button" className="btn btn-soft-primary btn-sm" title="Refresh" aria-label="Refresh" onClick={() => setApplied(current => ({ ...current }))} disabled={loading}><i className="ri-refresh-line"/></button>
      <button type="button" className="btn btn-soft-secondary btn-sm" onClick={copyRows} disabled={!ready || !filtered.length || exporting}><i className="ri-file-copy-line me-1"/>Copy</button>
      <button type="button" className="btn btn-soft-success btn-sm" onClick={exportExcel} disabled={!ready || !filtered.length || exporting}><i className="ri-file-excel-2-line me-1"/>{exporting ? 'Exporting…' : 'Excel'}</button>
      <button type="button" className="btn btn-soft-secondary btn-sm" onClick={exportCsv} disabled={!ready || !filtered.length || exporting}>Export CSV</button>
      <button type="button" className="btn btn-soft-primary btn-sm" onClick={printReport} disabled={!ready || !filtered.length || exporting}><i className="ri-printer-line me-1"/>Print</button></div></div><div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"><div className="d-flex align-items-center flex-wrap gap-2"><div className="position-relative report-search"><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search token records" placeholder="Search table..." value={query} onChange={event => { setQuery(event.target.value); setPage(1); }}/></div><div className="d-flex align-items-center gap-2"><label className="small text-muted text-nowrap mb-0" htmlFor="Search-token-records-size">Rows per page</label><select id="Search-token-records-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(event.target.value === 'All' ? 'All' : Number(event.target.value)); setPage(1); }}>{[10,25,50,100,'All'].map(size => <option key={size} value={size}>{size}</option>)}</select></div></div><span className="small text-muted text-nowrap">Showing {filtered.length ? (currentPage - 1) * size + 1 : 0}–{Math.min(currentPage * size, filtered.length)} of {filtered.length} entries</span></div><div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0"><thead><tr>{columns.map(([key, label]) => <th key={key} className={key==='AMOUNT'?'text-end':''} aria-sort={sort?.key===key?(sort.direction===1?'ascending':'descending'):'none'}><button type="button" className="btn btn-link text-reset p-0 fw-semibold text-decoration-none" onClick={()=>{setSort(previous=>({key,direction:previous?.key===key?-previous.direction:1}));setPage(1);}}>{label} <i className={sort?.key===key?(sort.direction===1?'ri-arrow-up-line':'ri-arrow-down-line'):'ri-arrow-up-down-line text-muted'}/></button></th>)}<th>Actions</th></tr></thead><tbody>
      {visible.map((row, index) => <tr key={text(row.SRNO) || index}><td>{text(row.SRNOXT)}</td><td>{displayDate(row.BOOKING_DATE)}</td><td>{displayDate(row.EXP_DATESHOW || row.TOKEN_EXPIRED_DATE)}</td><td className="text-end">{money(row.AMOUNT)}</td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.NAME_DTL)}</span>{row.CUSTOMER_SIGN_IMG && <button className="btn btn-soft-success btn-sm token-action" type="button" title="Customer signature" aria-label="Customer signature" onClick={() => setImage({ title: 'Customer Signature', name: row.CUSTOMER_SIGN_IMG })}><i className="ri-quill-pen-line" aria-hidden="true"/></button>}</div></td><td>{text(row.MOBILE_NO)}</td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.AADHAR_NO)}</span>{row.AADHAR_IMG && <button className="btn btn-soft-info btn-sm token-action" type="button" title="View Aadhar" aria-label="View Aadhar" onClick={() => setImage({ title: 'Aadhar Image', name: row.AADHAR_IMG })}><i className="ri-bank-card-line" aria-hidden="true"/></button>}</div></td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.PLOT_NO)}</span><button className="btn btn-soft-info btn-sm token-action" type="button" title="Plot details" aria-label="Plot details" onClick={() => showPlot(row)}><i className="ri-map-pin-line" aria-hidden="true"/></button></div></td><td>{text(row.GROUP_NAME)}</td><td><div className="d-flex align-items-center justify-content-between gap-1"><span>{text(row.PREPARED_BY_NAME)}</span>{row.PREPARED_BY_SIGN_IMG && <button className="btn btn-soft-warning btn-sm token-action" type="button" title="View signature" aria-label="View signature" onClick={() => setImage({ title: 'Prepared By Signature', name: row.PREPARED_BY_SIGN_IMG })}><i className="ri-quill-pen-line" aria-hidden="true"/></button>}</div></td><td className="text-nowrap">{row.FLAG === 'Y' ? <strong>{text(row.TRANSFER_DETAILS)}</strong> : row.FLAG === 'D' ? <strong>{text(row.DELETED_DETAILS)}</strong> : canEdit ? <div className="d-flex flex-wrap gap-1"><button className="btn btn-soft-primary btn-sm token-action" title="Transfer" aria-label="Transfer" onClick={() => navigate('/customercreation', { state: { srno: text(row.SRNO), saleType: 'Token' } })}><i className="ri-share-forward-line" aria-hidden="true"/></button><button className="btn btn-soft-warning btn-sm token-action" title="Edit" aria-label="Edit" onClick={() => { try { sessionStorage.setItem('tokenorder-edit', JSON.stringify({ srno: text(row.SRNO), key: 'pending', savedAt: Date.now() })); } catch { } navigate('/tokenorder', { state: { srno: text(row.SRNO) } }); }}><i className="ri-pencil-fill" aria-hidden="true"/></button><button className="btn btn-soft-danger btn-sm token-action" title="Delete" aria-label="Delete" disabled={busy === text(row.SRNO)} onClick={() => remove(row)}>{busy === text(row.SRNO) ? <span className="spinner-border spinner-border-sm"/> : <i className="ri-delete-bin-5-line" aria-hidden="true"/>}</button></div> : <span className="text-muted">View Only</span>}</td></tr>)}
      {!visible.length && <tr><td colSpan={columns.length + 1} className="text-center text-muted py-4">{loading ? 'Loading token details…' : query.trim() ? 'No matching records found.' : 'No token details found for the selected filters.'}</td></tr>}
      </tbody>{filtered.length>0 && <tfoot className="table-light fw-semibold"><tr><td colSpan={3}>Total</td><td className="text-end">{money(total)}</td><td colSpan={columns.length-3}/></tr></tfoot>}</table></div><nav className="d-flex justify-content-end mt-3" aria-label="Token Details pages"><ul className="pagination pagination-sm flex-wrap mb-0">
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(1)} disabled={currentPage <= 1}>First</button></li>
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1}>Prev</button></li>
      {firstPage > 1 && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(firstPage - 1)} aria-label="Previous 10 pages">…</button></li>}
      {Array.from({length:lastPage-firstPage+1},(_,i)=>firstPage+i).map(number => <li key={number} className={`page-item ${currentPage === number ? 'active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>)}
      {lastPage < pageCount && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(lastPage + 1)} aria-label="Next 10 pages">…</button></li>}
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount}>Next</button></li>
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(pageCount)} disabled={currentPage >= pageCount}>Last</button></li>
    </ul></nav></div></section>
    {image && <Dialog title={image.title} onClose={() => setImage(null)}><img className="img-fluid d-block mx-auto" src={imageUrl(image.name)} alt={image.title}/></Dialog>}
    {(plot || plotLoading) && <Dialog title="Plot Details" onClose={() => { plotRequest.current++; setPlot(null); setPlotLoading(false); }}>{plotLoading ? <div className="text-center py-4"><span className="spinner-border spinner-border-sm me-2"/>Loading plot details…</div> : plot?.error ? <div className="alert alert-danger mb-0">{plot.error}</div> : <><div className="bg-primary-subtle rounded-3 border p-3 mb-3 d-flex align-items-center gap-3"><span className="avatar-sm flex-shrink-0"><span className="avatar-title bg-primary text-white rounded-3"><i className="ri-map-pin-line fs-20"/></span></span><div><small className="text-muted">Project</small><h5 className="mb-1">{text(plot?.row?.PROJECT_NAME) || '—'}</h5><span>Plot No. <strong>{text(plot?.row?.PLOT_NO) || '—'}</strong></span></div></div><div className="row g-3">{[
      ['Plot Information','ri-ruler-2-line',[['Measurement','MEASUREMENT'],['Area sq.mtr.','AREA_SQ_MTR'],['Area sq.ft.','AREA_SQ_FT'],['Rate','RATE']]],
      ['Payment Details','ri-wallet-3-line',[['Total Cost','TOTAL_COST'],['BV','BV_SHOW'],['Down Payment','DOWN_PAYMENT'],['Balance','BALANCE_AMOUNT'],['Tenure','TENURE'],['EMI Amount','EMI_AMOUNT']]],
      ['Plot Directions','ri-compass-3-line',[['East','EAST'],['West','WEST'],['North','NORTH'],['South','SOUTH']]]
    ].map(([title,icon,fields]) => <div className="col-12 col-lg-6" key={title}><section className="border rounded-3 h-100 overflow-hidden"><div className="bg-light border-bottom px-3 py-2 fw-semibold"><i className={`${icon} text-primary me-2`}/>{title}</div><div className="p-2"><div className="row g-2">{fields.map(([label,key])=><div className="col-6" key={key}><div className="token-detail-value"><small className="text-muted d-block">{label}</small><strong>{text(plot?.row?.[key]) || '—'}</strong></div></div>)}</div></div></section></div>)}</div></>}</Dialog>}
  </div></div>;
}
