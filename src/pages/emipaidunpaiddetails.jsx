import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { getEmiPaidUnpaidDetails } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 36;
const text = v => v == null ? '' : String(v);
const norm = row => Object.fromEntries(Object.entries(row || {}).map(([k,v]) => [k.toUpperCase(),v]));
const amount = v => { const n = Number(text(v).replace(/[,$₹]/g,'').trim()); return Number.isFinite(n) ? n : 0; };
const money = v => amount(v).toLocaleString('en-IN',{maximumFractionDigits:2});
const columns = [
 ['SRNOXT','Sr/No','number'], ['BOOKING_DATE','Booking/Agreement Date','date'],
 ['NAME_DTL','Cust Name'], ['MOBILE_NO','Mobile No'], ['PLOT_NO','Plot No[Project Code]'],
 ['EXECTIVE','Executive'], ['AGGREMENT_AMT','Agreement Amt','money'],
 ['DOWN_PAYMENT','Downpayment','money'], ['EMI','EMI Amt','money'], ['EMI_STATUS','Paid EMI/Remaining EMI','status']
];
const raw = (r,k) => k === 'EMI_STATUS' ? `${text(r.EMI_COUNT)}/${text(r.REMANING_EMI)}` : r[k];
const display = (r,c) => c[2] === 'money' ? money(raw(r,c[0])) : text(raw(r,c[0]));
const dateValue = v => { const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text(v).trim()); return m ? Date.UTC(+m[3],+m[2]-1,+m[1]) : Date.parse(v) || 0; };
const compare = (a,b,c) => { const [k,,type] = c; if(type==='money'||type==='number') return amount(a[k])-amount(b[k]); if(type==='date') return dateValue(a[k])-dateValue(b[k]); if(type==='status') return amount(a.EMI_COUNT)-amount(b.EMI_COUNT)||amount(a.REMANING_EMI)-amount(b.REMANING_EMI); return text(a[k]).localeCompare(text(b[k]),undefined,{numeric:true,sensitivity:'base'}); };
const safeCell = v => /^[\s]*[=+\-@\t\r]/.test(text(v)) ? "'"+text(v) : text(v);
function download(blob,name){ const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000); }

export default function EmipaidunpaiddetailsPage({companySelection,menuList=[]}) {
 const cpCode=text(companySelection?.selected?.code);
 const permission=getPagePermission(menuList,menuId);
 const pageTitle=permission.name || 'EMI Paid/Unpaid Details';
 const [emiPay,setEmiPay]=useState('0');
 const [appliedEmi,setAppliedEmi]=useState('0');
 const [rows,setRows]=useState([]), [loading,setLoading]=useState(false), [error,setError]=useToastState('', 'error');
 const [exportError,setExportError]=useToastState('', 'error'), [notice,setNotice]=useToastState('', 'success');
 const [search,setSearch]=useState(''), [size,setSize]=useState('10'), [page,setPage]=useState(1), [sort,setSort]=useState(null);
 const request=useRef(null);
 const loadRows=useCallback(async (filter)=>{
  request.current?.abort(); const controller=new AbortController(); request.current=controller;
  setLoading(true);setError('');setExportError('');setNotice('');setRows([]);setPage(1);setAppliedEmi(filter);
  try { const result=await getEmiPaidUnpaidDetails(cpCode,filter,controller.signal); if(!controller.signal.aborted){ if(!Array.isArray(result)) throw new Error('Invalid EMI details response.'); setRows(result.map(norm)); } }
  catch(e){if(!controller.signal.aborted&&e.name!=='AbortError'){setRows([]);setError(e.message||'Unable to load EMI details.');}}
  finally{if(!controller.signal.aborted)setLoading(false);}
 },[cpCode]);
 const filterRef=useRef(emiPay); filterRef.current=emiPay;
 useEffect(()=>{if(cpCode&&permission.canView)void loadRows(filterRef.current);else {setRows([]);setLoading(false);} return ()=>request.current?.abort();},[cpCode,permission.canView,loadRows]);
 const filtered=useMemo(()=>{const q=search.trim().toLowerCase();const list=rows.filter(r=>!q||columns.some(c=>text(raw(r,c[0])).toLowerCase().includes(q)||display(r,c).toLowerCase().includes(q)));if(sort){const c=columns.find(c=>c[0]===sort.key);list.sort((a,b)=>compare(a,b,c)*(sort.dir==='asc'?1:-1));}return list;},[rows,search,sort]);
 const totals=useMemo(()=>filtered.reduce((t,r)=>({down:t.down+amount(r.DOWN_PAYMENT),emi:t.emi+amount(r.EMI)}),{down:0,emi:0}),[filtered]);
 const limit=size==='All'?Math.max(1,filtered.length):Number(size), pages=Math.max(1,Math.ceil(filtered.length/limit)), current=Math.min(page,pages), start=(current-1)*limit;
 const visible=filtered.slice(start,start+limit);
 const pageNumbers=Array.from({length:Math.min(5,pages)},(_,i)=>Math.max(1,Math.min(pages-4,current-2))+i);
 const totalRow=['','','','','','','Total:',totals.down,totals.emi,''];
 const exportRows=()=>[columns.map(c=>c[1]),...filtered.map(r=>columns.map(c=>c[2]==='money'?amount(raw(r,c[0])):safeCell(raw(r,c[0])))),totalRow];
 async function runExport(kind){setExportError('');setNotice('');try{
  if(kind==='Copy'){await navigator.clipboard.writeText(exportRows().map(r=>r.map(v=>text(v).replace(/[\t\r\n]/g,' ')).join('\t')).join('\n'));setNotice('Copied all filtered records.');}
  if(kind==='Excel'){const wb=new ExcelJS.Workbook();const ws=wb.addWorksheet('EMI Details');exportRows().forEach(r=>ws.addRow(r));ws.getRow(1).font={bold:true};ws.getRow(ws.rowCount).font={bold:true};ws.views=[{state:'frozen',ySplit:1}];ws.columns.forEach((c,i)=>{c.width=[10,25,38,16,26,38,20,20,18,28][i];if([6,7,8].includes(i))c.numFmt='#,##0.00';});download(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'emi-details.xlsx');}
  if(kind==='Export CSV'){const csv=exportRows().map(r=>r.map(v=>'"'+text(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');download(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}),'emi-details.csv');}
  if(kind==='Print'){const w=window.open('','_blank','width=1100,height=750');if(!w)throw new Error('Allow popups to print the report.');w.opener=null;const d=w.document;d.title='EMI Paid/Unpaid Details';const style=d.createElement('style');style.textContent='@page{size:landscape;margin:10mm}body{font:11px Arial;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:5px;text-align:left}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid}';d.head.appendChild(style);const h=d.createElement('h2');h.textContent=`EMI Paid/Unpaid Details (${filtered.length} records) — ${appliedEmi} EMI`;d.body.appendChild(h);const table=d.createElement('table');const head=table.createTHead().insertRow();columns.forEach(c=>{const th=d.createElement('th');th.textContent=c[1];head.appendChild(th);});const body=table.createTBody();filtered.forEach(r=>{const tr=body.insertRow();columns.forEach(c=>tr.insertCell().textContent=display(r,c));});const tr=body.insertRow();totalRow.forEach((v,i)=>{const td=tr.insertCell();td.textContent=[7,8].includes(i)?money(v):text(v);td.style.fontWeight='bold';});d.body.appendChild(table);w.focus();w.print();}
 }catch(e){setExportError(e.message||'Export failed.');}}
 if(!cpCode||!permission.canView)return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">{!cpCode?'Select a company to view EMI details.':'You do not have permission to view EMI Paid/Unpaid Details.'}</div></div></div>;
 return <div className="page-content"><div className="container-fluid">
 <PageHeading title={pageTitle} subtitle="Review EMI payment status, paid and remaining balances." onRefresh={()=>void loadRows(appliedEmi)} refreshing={loading}/>
 <div className="card mb-3"><div className="card-body py-3"><form className="row align-items-end g-2" onSubmit={e=>{e.preventDefault();void loadRows(emiPay);}}><div className="col-lg-3 col-sm-8"><label className="form-label" htmlFor="EMI_PAY">Select EMI Pay</label><select className="form-select" id="EMI_PAY" value={emiPay} onChange={e=>setEmiPay(e.target.value)}>{Array.from({length:31},(_,i)=><option key={i} value={i}>{i} EMI</option>)}</select></div><div className="col-lg-1 col-sm-4 d-grid"><button className="btn btn-primary" disabled={loading} type="submit" aria-label="Search">{loading?<span className="spinner-border spinner-border-sm"/>:<i className="ri-search-line"/>}</button></div></form></div></div>
 <div className="card"><div className="card-header d-flex align-items-center justify-content-end gap-2 flex-wrap"><div className="d-flex gap-2 flex-wrap">{[['Copy','ri-file-copy-line','secondary'],['Excel','ri-file-excel-2-line','success'],['Export CSV','','secondary'],['Print','ri-printer-line','primary']].map(([label,icon,color])=><button key={label} type="button" className={`btn btn-sm btn-soft-${color}`} disabled={loading||!filtered.length} onClick={()=>void runExport(label)}>{icon&&<i className={`${icon} me-1`}/>}{label}</button>)}</div></div>
 <div className="card-body">{error&&<div className="alert alert-danger" role="alert">{error}</div>}{exportError&&<div className="alert alert-danger" role="alert">{exportError}</div>}
 <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"><div className="d-flex align-items-center flex-wrap gap-3"><div className="position-relative" style={{width:260,maxWidth:'100%'}}><i className="ri-search-line position-absolute text-muted" style={{left:10,top:7}}/><input type="search" className="form-control form-control-sm ps-4" placeholder="Search table..." aria-label="Search table" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></div><div className="d-flex align-items-center gap-2"><label className="text-muted small mb-0" htmlFor="emi-size">Rows per page</label><select id="emi-size" className="form-select form-select-sm w-auto" value={size} onChange={e=>{setSize(e.target.value);setPage(1);}}>{['10','25','50','100','All'].map(s=><option key={s}>{s}</option>)}</select></div></div><small className="text-muted">Showing {filtered.length?start+1:0}–{Math.min(start+limit,filtered.length)} of {filtered.length} entries</small></div>
 <div className="table-responsive"><table className="table table-bordered table-striped table-hover align-middle text-nowrap mb-0"><thead className="table-light"><tr>{columns.map(c=><th key={c[0]} scope="col" aria-sort={sort?.key===c[0]?(sort.dir==='asc'?'ascending':'descending'):'none'} className={c[2]==='money'?'text-end':''}><button type="button" className="btn btn-link p-0 text-reset text-decoration-none fw-semibold" onClick={()=>{setSort(s=>({key:c[0],dir:s?.key===c[0]&&s.dir==='asc'?'desc':'asc'}));setPage(1);}}>{c[1]} <span className="text-muted">{sort?.key===c[0]?(sort.dir==='asc'?'↑':'↓'):'↕'}</span></button></th>)}</tr></thead><tbody>{loading?<tr><td colSpan={10} className="text-center p-4"><span className="spinner-border spinner-border-sm me-2"/>Loading EMI details…</td></tr>:visible.length?visible.map((r,i)=><tr key={`${text(r.SRNO||r.SRNOXT)}-${start+i}`}>{columns.map(c=><td key={c[0]} className={c[2]==='money'?'text-end':''}>{display(r,c)}</td>)}</tr>):<tr><td colSpan={10} className="text-center text-muted p-4">{error?'Unable to load records.':search?'No matching records found.':'No EMI details found.'}</td></tr>}</tbody>{!loading&&!error&&filtered.length>0&&<tfoot className="table-light text-danger fw-bold"><tr><td colSpan={7} className="text-end">Total:</td><td className="text-end">{money(totals.down)}</td><td className="text-end">{money(totals.emi)}</td><td/></tr></tfoot>}</table></div>
 <nav className="d-flex justify-content-end mt-3" aria-label="EMI report pages"><ul className="pagination pagination-sm flex-wrap mb-0">{[['First',1,current===1],['Prev',current-1,current===1],...pageNumbers.map(n=>[n,n,false]),['Next',current+1,current===pages],['Last',pages,current===pages]].map(([label,target,disabled])=><li key={label} className={`page-item ${disabled?'disabled':''} ${label===current?'active':''}`}><button type="button" className="page-link" disabled={disabled||loading} aria-current={label===current?'page':undefined} onClick={()=>setPage(target)}>{label}</button></li>)}</ul></nav>
 </div></div></div></div>;
}
