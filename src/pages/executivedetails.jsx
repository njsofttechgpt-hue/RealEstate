import React, { useEffect, useMemo, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { useNavigate } from 'react-router-dom';
import { getExecutiveRegistrationReport, getRegistrationDownline } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';

const str = v => String(v ?? '');
const html = v => str(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe = v => typeof v === 'number' ? String(v) : (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(str(v)) ? "'" : '') + str(v);
function companyName(selection, code) {
  const selected = selection?.selected || {};
  const name = code === '0' ? import.meta.env.VITE_PROJECT_NAME : selected.name ?? selected.companyName ?? selected.COMPANY_NAME ?? selected.CPNAME ?? selected.cpName ?? selected.label ?? selected.NAME;
  if (!str(name).trim() || /^all compan/i.test(str(name).trim())) throw new Error('Company name is unavailable in the current selection.');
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
  const font=Math.min(44,(landscape?800:550)/Math.max(1,company.length));
  const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag} ${numeric.includes(i)?'class="num"':''}>${html(typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:6}):v)}</${tag}>`).join('')+'</tr>';
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${html(title)}</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}body{font:11px Arial;margin:0;color:#222}h1{font-size:20px;margin:0}h2{font-size:15px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.num{text-align:right}.marks{display:none}@media print{.marks{display:block;position:fixed;inset:0;pointer-events:none;z-index:10}.mark{position:absolute;left:50%;transform:translate(-50%,-50%) rotate(-30deg);white-space:nowrap;color:#000;opacity:.07;font:bold ${font}px Arial;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="marks">${[20,50,80].map(y=>`<div class="mark" style="top:${y}%">${html(company)}</div>`).join('')}</div><h1>${html(company)}</h1><h2>${html(title)}</h2><p>${html(meta[2][0])}<br>${html(meta[3][0])}</p><table><thead>${row(headers,'th')}</thead><tbody>${records.map(r=>row(r)).join('')}${totals?row(totals,'th'):''}</tbody></table></body></html>`);win.document.close();win.focus();win.print();
}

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

const dateValue = value => {
  const s = text(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return parseDate(iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : s);
};
const display = (row, key) => key === 'REG_DATE' && dateValue(row[key]) ? formatDate(dateValue(row[key])) : text(row[key]);
const allColumns = [['SRNOXT', 'Sr/No'], ...reportColumns];
const exportColumns = allColumns.filter(([key]) => !['BANKAC', 'MOBILE_NO'].includes(key));
const compare = (a, b, key) => {
  if (key === 'REG_DATE') return (dateValue(a[key])?.getTime() ?? 0) - (dateValue(b[key])?.getTime() ?? 0);
  if (['SRNOXT', 'PERC'].includes(key)) return (Number(text(a[key]).replace(/[,%]/g, '')) || 0) - (Number(text(b[key]).replace(/[,%]/g, '')) || 0);
  return text(a[key]).localeCompare(text(b[key]), undefined, { numeric: true, sensitivity: 'base' });
};

function DownlineTable({ title, rows, loading }) {
  return <section className="card mb-3"><div className="card-header"><h6 className="card-title mb-0">{title} <span className="text-danger">Total - {rows.length}</span></h6></div><div className="card-body"><div className="table-responsive"><table className="table table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead><tr><th>Srno</th>{downlineColumns.map(([, label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={`${row.MEMB_CODE || row.USERNAME || index}`}><td>{index + 1}</td>{downlineColumns.map(([key]) => <td key={key}>{display(row, key)}</td>)}</tr>) : <tr><td colSpan={downlineColumns.length + 1} className="text-center text-muted py-3">{loading ? 'Loading downline...' : 'No downline members found.'}</td></tr>}</tbody></table></div></div></section>;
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
  const selectedCompanyCode = text(companySelection?.selected?.code);
  const cpCode = selectedCompanyCode === '0' ? '0' : Number(selectedCompanyCode) > 0 ? selectedCompanyCode : '';
  const pageMenuId = topLeader ? 56 : menuId;
  const pagePermission = getPagePermission(menuList, pageMenuId);
  const title = pagePermission.name || (topLeader ? 'Top Leader Executive Details' : 'Executive Details');
  const { canView, found } = pagePermission;
  const canEdit = cpCode !== '0' && pagePermission.canEdit;
  const [fromDate, setFromDate] = useState('01/01/2021');
  const [toDate, setToDate] = useState(() => formatDate(new Date()));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(() => ({ fdate: '01/01/2021', tdate: formatDate(new Date()), search: '' }));
  const [rows, setRows] = useState([]);
  const [tableSearch, setTableSearch] = useState('');
  const [pageSize, setPageSize] = useState('10');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(null);
  const [loadedScope, setLoadedScope] = useState(null);
  const [exportError, setExportError] = useToastState('', 'error');
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [refresh, setRefresh] = useState(0);
  const scope = useMemo(() => ({ cpCode, canView, topLeader, filters, refresh }), [cpCode, canView, topLeader, filters, refresh]);
  const [member, setMember] = useState(null);
  const [downline, setDownline] = useState(null);
  const [downlineLoading, setDownlineLoading] = useState(false);
  const [downlineError, setDownlineError] = useToastState('', 'error');

  useEffect(() => {
    const controller = new AbortController();
    if (!cpCode || !canView) return () => controller.abort();
    setLoading(true); setLoadedScope(null); setError(''); setRows([]); setPage(1); setExportError('');
    getExecutiveRegistrationReport(cpCode, { ...filters, topLeader }, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setRows(result.map((row, index) => ({ ...normalize(row), SRNOXT: normalize(row).SRNOXT ?? index + 1 }))); setLoadedScope(scope); } })
      .catch(err => { if (!controller.signal.aborted) { setRows([]); setError(err.message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [scope]);

  useEffect(() => {
    if (!member || member.scope !== scope || !cpCode || !canView) return undefined;
    const controller = new AbortController();
    setDownline(null); setDownlineError(''); setDownlineLoading(true);
    getRegistrationDownline(cpCode, text(member.MEMB_CODE), topLeader, controller.signal)
      .then(result => { if (!controller.signal.aborted) setDownline({ ...result, groupA: Array.isArray(result?.groupA) ? result.groupA.map(normalize) : [], groupB: Array.isArray(result?.groupB) ? result.groupB.map(normalize) : [] }); })
      .catch(err => { if (!controller.signal.aborted) setDownlineError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setDownlineLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, member, topLeader, scope]);

  useEffect(() => { setMember(null); setDownline(null); setDownlineError(''); }, [cpCode, canView, topLeader]);
  const ready = loadedScope === scope && canView && Boolean(cpCode) && !loading;
  const filtered = useMemo(() => {
    if (!ready) return [];
    const terms = tableSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const result = rows.filter(row => terms.every(term => allColumns.some(([key]) => display(row, key).toLowerCase().includes(term))));
    return sort ? result.sort((a,b) => compare(a,b,sort.key) * sort.direction) : result;
  }, [ready, rows, tableSearch, sort]);
  const size = pageSize === 'All' ? Math.max(1, filtered.length) : Number(pageSize);
  const last = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, last);
  const start = (current - 1) * size;
  const visible = filtered.slice(start, start + size);
  const pages = Array.from({length: Math.min(5,last)}, (_,i) => Math.max(1, Math.min(current-2,last-4))+i);
  function changeSort(key) { setSort(old => ({key, direction: old?.key === key ? -old.direction : 1})); setPage(1); }
  async function runExport(type) {
    if (!ready || !filtered.length || exporting) return;
    setExportError(''); setExporting(true);
    try {
      await exportBranded(type, { company: companyName(companySelection, cpCode), title,
        filters: `From: ${filters.fdate} | To: ${filters.tdate} | API search: ${filters.search ? 'Applied' : 'None'} | Table search: ${tableSearch ? 'Applied' : 'None'}`,
        headers: exportColumns.map(([,label]) => label),
        records: filtered.map(row => exportColumns.map(([key]) => ['PERC','SRNOXT'].includes(key) && text(row[key]).trim() && Number.isFinite(Number(text(row[key]).replace(/%/g,''))) ? Number(text(row[key]).replace(/%/g,'')) : display(row,key))),
        numeric: exportColumns.map(([key],i) => ['PERC','SRNOXT'].includes(key) ? i : -1).filter(i => i >= 0) });
    } catch (err) { setExportError(err.message || 'Export failed.'); }
    finally { setExporting(false); }
  }

  function searchReport(event) {
    event.preventDefault();
    const parsedFromDate = parseDate(fromDate);
    const parsedToDate = parseDate(toDate);
    if (!parsedFromDate || !parsedToDate) { setError('Enter dates in DD/MM/YYYY format.'); return; }
    if (parsedFromDate > parsedToDate) { setError('From Date must be on or before To Date.'); return; }
    setError('');
    setFilters({ fdate: fromDate, tdate: toDate, search });
  }

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a company to view executive details.</div></div></div>;
  return <div className="page-content"><div className="container-fluid">
    <div className="row align-items-center mb-3"><div className="col"><h4 className="fs-17 fw-semibold mb-1">{title}</h4><p className="text-muted mb-0">{topLeader ? 'Review top leader executive registration records and team details.' : 'Review executive registration records and team details.'}</p></div><div className="col-auto"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setRefresh(value => value + 1)} disabled={loading}><i className="ri-refresh-line me-1" />Refresh</button></div></div>
    {!canView && <div className="alert alert-warning">{!found ? `${title} (menu ID ${pageMenuId}) is not present in your login menu.` : `You do not have permission to view ${title}.`}</div>}
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Retry</button></div>}
    {canView && <><section className="card mb-3"><div className="card-body"><form onSubmit={searchReport}><div className="row align-items-end g-3">
      <div className="col-12 col-sm-6 col-lg-2"><label className="form-label" htmlFor="executive-report-from">From Date</label><input id="executive-report-from" className="form-control form-control-sm" type="text" inputMode="numeric" placeholder="DD/MM/YYYY" pattern="\d{2}/\d{2}/\d{4}" value={fromDate} onChange={event => setFromDate(event.target.value)} /></div>
      <div className="col-12 col-sm-6 col-lg-2"><label className="form-label" htmlFor="executive-report-to">To Date</label><input id="executive-report-to" className="form-control form-control-sm" type="text" inputMode="numeric" placeholder="DD/MM/YYYY" pattern="\d{2}/\d{2}/\d{4}" value={toDate} onChange={event => setToDate(event.target.value)} /></div>
      <div className="col-auto d-none d-lg-block pb-2 text-muted">OR</div>
      <div className="col-12 col-lg"><label className="form-label" htmlFor="executive-report-search">Search By Userid/Name/Mobile</label><input id="executive-report-search" className="form-control form-control-sm" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by User ID, name or mobile" /></div>
      <div className="col-12 col-lg-auto d-grid"><button style={{ minWidth: 110 }} className="btn btn-primary btn-sm" type="submit" disabled={loading}>{loading ? 'Searching...' : 'Search'}</button></div>
    </div></form></div></section>
         <section className="card"><div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2"><h5 className="card-title mb-0">{title} <span className="text-muted fs-13">({filtered.length} records)</span></h5><div className="d-flex flex-wrap gap-2">{[['Copy','ri-file-copy-line','primary'],['Excel','ri-file-excel-2-line','success'],['Export CSV','ri-download-line','primary'],['Print','ri-printer-line','secondary']].map(([label,icon,color]) => <button key={label} type="button" className={`btn btn-soft-${color} btn-sm`} disabled={!ready || !filtered.length || exporting} onClick={() => void runExport(label)}><i className={`${icon} me-1`} />{label}</button>)}</div></div>
      <div className="card-body">
      {exportError && <div className="alert alert-danger" role="alert">{exportError}</div>}
      <div className="d-flex align-items-center flex-wrap gap-2 mb-3"><div className="search-box"><input type="search" className="form-control form-control-sm" aria-label="Search table" placeholder="Search table..." value={tableSearch} onChange={e => {setTableSearch(e.target.value);setPage(1);}}/><i className="ri-search-line search-icon" /></div><label className="d-flex align-items-center gap-2 mb-0">Rows per page<select className="form-select form-select-sm w-auto" value={pageSize} onChange={e => {setPageSize(e.target.value);setPage(1);}}>{['10','25','50','100','All'].map(v => <option key={v}>{v}</option>)}</select></label><span className="ms-auto text-muted small">Showing {filtered.length ? start+1 : 0}–{Math.min(start+size,filtered.length)} of {filtered.length} entries</span></div>
      <div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead className="table-light"><tr>{allColumns.map(([key,label]) => <th key={key} aria-sort={sort?.key === key ? sort.direction === 1 ? 'ascending' : 'descending' : 'none'}><button type="button" className="btn btn-link text-reset text-decoration-none p-0 fw-semibold" onClick={() => changeSort(key)}>{label} <i className={sort?.key === key ? sort.direction === 1 ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line' : 'ri-arrow-up-down-line text-muted'} /></button></th>)}<th>Team</th>{canEdit && <th>Edit</th>}</tr></thead><tbody>
        {visible.map((row,index) => <tr key={`${row.MEMB_CODE || row.USERNAME}-${row.SRNOXT}-${index}`}>{allColumns.map(([key]) => <td key={key} className={key === 'PERC' ? 'text-end' : ''}>{display(row,key)}</td>)}<td><button type="button" className="btn btn-warning btn-sm" onClick={() => { setMember({ ...row, scope }); setDownline(null); setDownlineError(''); }}>View</button></td>{canEdit && <td><button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/createexecutive', { state: { memberCode: text(row.MEMB_CODE) } })}>Edit</button></td>}</tr>)}
        {!visible.length && <tr><td colSpan={allColumns.length+1+(canEdit?1:0)} className="text-center text-muted py-4">{loading ? 'Loading executive details...' : error ? 'Unable to load executive details.' : 'No matching executive details found.'}</td></tr>}
      </tbody></table></div><nav className="mt-3" aria-label="Report pagination"><ul className="pagination pagination-sm justify-content-end flex-wrap mb-0">{[['First',1,current===1],['Prev',current-1,current===1],...pages.map(n=>[String(n),n,false]),['Next',current+1,current===last],['Last',last,current===last]].map(([label,target,disabled]) => <li key={label} className={`page-item ${disabled?'disabled':''} ${label===String(current)?'active':''}`}><button type="button" className="page-link" disabled={disabled} onClick={()=>setPage(target)}>{label}</button></li>)}</ul></nav></div>
</section></>}
    <DownlineModal member={member?.scope === scope && canView ? member : null} downline={downline} loading={downlineLoading} error={downlineError} onClose={() => { setMember(null); setDownline(null); setDownlineError(''); }} />
  </div></div>;
}
