import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { getFollowUpReportDetails } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 52;
const text = v => v == null ? '' : String(v);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([k,v]) => [k.toUpperCase(),v]));
const columns = [['SRNOXT','Sr/No'],['TDATE','Date'],['ADMIN_NAME','By'],['CUST_DETAILS','Name'],['MOBILE_NO','Mobile No'],['PLOT_DETAILS','Plot No'],['REMARK','Follow up']];
function isoDate(value) {
  const s = text(value).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(s);
  let parts = m ? [m[1],m[2],m[3]] : null;
  if (!parts) { m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:$|[T ])/.exec(s); if (m) parts = [m[3],m[2].padStart(2,'0'),m[1].padStart(2,'0')]; }
  if (!parts) return '';
  const iso = parts.join('-'); const d = new Date(iso+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === iso ? iso : '';
}
const displayDate = v => { const iso = isoDate(v); return iso ? iso.split('-').reverse().join('/') : text(v); };
const cell = (row,key) => key === 'TDATE' ? displayDate(row[key]) : text(row[key]);
const safe = v => /^[\s]*[=+\-@]|^[\t\r\n]/.test(text(v)) ? "'"+text(v) : text(v);
const csvCell = v => '"'+safe(v).replace(/"/g,'""')+'"';
function download(content,type,name) { const url = URL.createObjectURL(new Blob([content],{type})); const a = document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
const collator = new Intl.Collator('en-IN',{numeric:true,sensitivity:'base'});
export default function Followupdetails52Page({companySelection,menuList=[]}) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList,menuId);
  const {canView} = permission;
  const pageTitle = permission.name || 'Followup Details';
  const [date,setDate] = useState('');
  const [search,setSearch] = useState('');
  const [tableSearch,setTableSearch] = useState('');
  const [rows,setRows] = useState([]);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useToastState('', 'error');
  const [notice,setNotice] = useToastState('', 'success');
  const [pageSize,setPageSize] = useState('10');
  const [page,setPage] = useState(1);
  const [sort,setSort] = useState(null);
  const request = useRef(null);
  const picker = useRef(null);
  const loadRows = useCallback(async (dateValue='',query='') => {
    if (!cpCode || !canView) return;
    request.current?.abort();
    const controller = new AbortController(); request.current=controller;
    setLoading(true); setError(''); setNotice(''); setRows([]); setPage(1);
    try {
      const result = await getFollowUpReportDetails(cpCode,dateValue,query.trim(),controller.signal);
      if (!controller.signal.aborted) setRows((Array.isArray(result)?result:[]).map(norm));
    } catch(e) { if (!controller.signal.aborted && e?.name !== 'AbortError') setError(e.message || 'Unable to load follow-up details.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  },[cpCode,canView]);
  useEffect(()=>{ setRows([]); setTableSearch(''); setDate(''); setSearch(''); setPage(1); setLoading(false); if(cpCode && canView) void loadRows(); return ()=>request.current?.abort(); },[cpCode,canView,loadRows]);
  const filtered = useMemo(()=>{
    const terms=tableSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const result=rows.filter(row=>terms.every(term=>columns.some(([key])=>cell(row,key).toLowerCase().includes(term))));
    if(sort) result.sort((a,b)=>{ const key=sort.key; const x=key==='TDATE'?isoDate(a[key])||cell(a,key):cell(a,key); const y=key==='TDATE'?isoDate(b[key])||cell(b,key):cell(b,key); return collator.compare(x,y)*(sort.direction==='asc'?1:-1); });
    return result;
  },[rows,tableSearch,sort]);
  const size=pageSize==='All'?Math.max(1,filtered.length):Number(pageSize);
  const pageCount=Math.max(1,Math.ceil(filtered.length/size));
  const current=Math.min(page,pageCount), start=(current-1)*size;
  const visible=filtered.slice(start,start+size);
  const numbers=Array.from({length:Math.min(5,pageCount)},(_,i)=>Math.max(1,Math.min(current-2,pageCount-4))+i);
  const exportRows=()=>[columns.map(([,title])=>title),...filtered.map(row=>columns.map(([key])=>cell(row,key)))];
  async function copyRows(){try{await navigator.clipboard.writeText(exportRows().map(row=>row.map(v=>safe(v).replace(/[\t\r\n]+/g,' ')).join('\t')).join('\n'));setNotice('Follow-up details copied to clipboard.');}catch{setError('Clipboard access is unavailable in this browser.');}}
  function downloadCsv(){download('\uFEFF'+exportRows().map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8','follow-up-details.csv');}
  async function downloadExcel(){try{const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet('Follow-Up Details');sheet.columns=columns.map(([key,title])=>({header:title,key,width:key==='REMARK'?55:key==='CUST_DETAILS'?36:20}));filtered.forEach(row=>sheet.addRow(columns.map(([key])=>cell(row,key))));sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];download(await workbook.xlsx.writeBuffer(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','follow-up-details.xlsx');}catch(e){setError(e.message||'Unable to export the follow-up report.');}}
  function printReport(){const w=window.open('','_blank');if(!w){setError('Allow pop-ups to print the report.');return;}const d=w.document;d.title='Followup Details';const style=d.createElement('style');style.textContent='body{font:12px Arial;color:#222}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px;text-align:left;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}';d.head.appendChild(style);const h=d.createElement('h2');h.textContent=`Followup Details (${filtered.length} records)`;d.body.appendChild(h);const table=d.createElement('table');const head=table.createTHead().insertRow();columns.forEach(([,title])=>{const th=d.createElement('th');th.textContent=title;head.appendChild(th);});const body=table.createTBody();filtered.forEach(row=>{const tr=body.insertRow();columns.forEach(([key])=>{tr.insertCell().textContent=cell(row,key);});});d.body.appendChild(table);w.focus();w.print();}
  function submit(e){e.preventDefault();const iso=isoDate(date);if(date.trim()&&!iso){setError('Enter a valid date in DD/MM/YYYY format.');return;}setTableSearch('');void loadRows(iso,search);}
  if(!cpCode||!canView)return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode?'Select a company to view follow-up details.':'You do not have permission to view Followup Details.'}</div></div></div>;
  const disabled=loading||!filtered.length;
  return <div className="page-content"><div className="container-fluid">
    <PageHeading
      title={pageTitle}
      subtitle="Review follow-up records and customer discussion history."
      onRefresh={() => void loadRows(isoDate(date), search)}
      refreshing={loading}
    />
    <div className="card mb-3"><div className="card-body py-3"><form className="row g-2 align-items-end" onSubmit={submit}>
      <div className="col-lg-3"><label className="form-label" htmlFor="fdate">Date</label><div className="input-group"><input id="fdate" name="fdate" className="form-control" placeholder="DD/MM/YYYY" value={date} maxLength={10} onChange={e=>setDate(e.target.value)} autoComplete="off"/><div className="position-relative"><input ref={picker} type="date" aria-label="Choose date" value={isoDate(date)} onChange={e=>setDate(displayDate(e.target.value))} style={{position:'absolute',width:1,height:1,opacity:0,bottom:0,right:0}} tabIndex={-1}/><button type="button" className="btn btn-light h-100 border" aria-label="Open calendar" onClick={()=>{try{picker.current.showPicker();}catch{picker.current.focus();}}}><i className="ri-calendar-line"/></button></div></div></div>
      <div className="col-lg-1 text-center pb-2">OR</div><div className="col-lg-6"><label className="form-label" htmlFor="search">Search (Plot No/Project/Customer Name/Mobile No)</label><input id="search" name="search" type="search" className="form-control" value={search} maxLength={150} placeholder="Plot No/Project/Customer Name/Mobile No" onChange={e=>setSearch(e.target.value)}/></div>
      <div className="col-lg-2 d-grid"><button id="btnSearch" type="submit" className="btn btn-primary" disabled={loading}><i className="ri-search-line me-1"/>{loading?'Loading…':'Search'}</button></div>
    </form></div></div>
    <div className="card"><div className="card-header d-flex align-items-center justify-content-end flex-wrap gap-2"><div className="d-flex gap-2 flex-wrap" role="group" aria-label="Report actions"><button type="button" className="btn btn-soft-primary btn-sm" disabled={disabled} onClick={copyRows}><i className="ri-file-copy-line me-1"/>Copy</button><button type="button" className="btn btn-soft-success btn-sm" disabled={disabled} onClick={downloadExcel}><i className="ri-file-excel-2-line me-1"/>Excel</button><button type="button" className="btn btn-soft-primary btn-sm" disabled={disabled} onClick={downloadCsv}>Export CSV</button><button type="button" className="btn btn-soft-secondary btn-sm" disabled={disabled} onClick={printReport}><i className="ri-printer-line me-1"/>Print</button></div></div>
    <div className="card-body">{error&&<div className="alert alert-danger" role="alert">{error}</div>}
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3"><div className="d-flex align-items-center flex-wrap gap-3"><div className="position-relative" style={{width:260,maxWidth:'100%'}}><i className="ri-search-line position-absolute text-muted" style={{left:10,top:7}}/><input type="search" className="form-control form-control-sm" style={{paddingLeft:30}} placeholder="Search table..." aria-label="Search table" value={tableSearch} onChange={e=>{setTableSearch(e.target.value);setPage(1);}}/></div><div className="d-flex align-items-center gap-2"><label htmlFor="f52-size" className="small text-muted mb-0">Rows per page</label><select id="f52-size" className="form-select form-select-sm w-auto" value={pageSize} onChange={e=>{setPageSize(e.target.value);setPage(1);}}>{['10','25','50','100','All'].map(v=><option key={v}>{v}</option>)}</select></div></div><span className="small text-muted">Showing {filtered.length?start+1:0}–{Math.min(start+size,filtered.length)} of {filtered.length} entries</span></div>
      <div className="table-responsive"><table id="example1" className="table table-bordered table-striped table-hover table-sm align-middle mb-0"><thead className="table-light"><tr>{columns.map(([key,title])=><th key={key} scope="col" className="text-nowrap" aria-sort={sort?.key===key?(sort.direction==='asc'?'ascending':'descending'):'none'}><button type="button" className="btn btn-link btn-sm p-0 text-reset text-decoration-none fw-semibold" onClick={()=>{setSort(s=>({key,direction:s?.key===key&&s.direction==='asc'?'desc':'asc'}));setPage(1);}}>{title} <span className="text-muted">{sort?.key===key?(sort.direction==='asc'?'↑':'↓'):'↕'}</span></button></th>)}</tr></thead><tbody>{loading?<tr><td colSpan={7} className="text-center py-4"><span className="spinner-border spinner-border-sm me-2"/>Loading follow-up details…</td></tr>:visible.length?visible.map((row,i)=><tr key={`${text(row.SRNO||row.SRNOXT)}-${start+i}`}>{columns.map(([key])=><td key={key} className={key==='REMARK'?'':'text-nowrap'} style={key==='REMARK'?{minWidth:220,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}:undefined}>{cell(row,key)}</td>)}</tr>):<tr><td colSpan={7} className="text-center text-muted py-4">{tableSearch?'No matching records found.':'No follow-up details found.'}</td></tr>}</tbody></table></div>
      <nav className="d-flex justify-content-end mt-3" aria-label="Report pages"><ul className="pagination pagination-sm flex-wrap mb-0">{[['First',1,current===1],['Prev',current-1,current===1],...numbers.map(n=>[n,n,false]),['Next',current+1,current===pageCount],['Last',pageCount,current===pageCount]].map(([label,target,off])=><li key={label} className={`page-item ${off?'disabled':''} ${typeof label==='number'&&label===current?'active':''}`}><button type="button" className="page-link" disabled={off} aria-current={typeof label==='number'&&label===current?'page':undefined} onClick={()=>setPage(target)}>{label}</button></li>)}</ul></nav>
    </div></div>
  </div></div>;
}
