import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import SearchableSelect from '../components/SearchableSelect.jsx';

import { ReportDateField, displayReportDate, reportDateToIso, todayReportIso } from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getExecutiveDetails, getSaleAgentCommissionStatement } from '../services/sacchidanandApi.js';
import { toExecutiveOptions } from '../utils/executiveOptions.js';
import { companyMetadata as readCompanyMetadata } from './franchiseReportUtils.js';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 10;
const text = v => v == null ? '' : String(v);
const companyNameValue = value => {
 const name=text(value).trim();
 return /^all(?:\s+compan(?:y|ies))?$/i.test(name) ? '' : name;
};
const norm = r => Object.fromEntries(Object.entries(r || {}).map(([k,v]) => [k.toUpperCase(),v]));
// SQL SELECT order for APIs that serialize DataRows as positional arrays.
const executiveFields = ['MEMB_NAME','PANNO_FORMNO','MOBILE_NO'];
const transactionFields = ['TDS_PERC','PROC_PERC','TDATE','ADTIME','CUST_DETAILS','PLOT_DETAILS','REC_NO','CR','BV_AMT','PERC','PAY_AMT','TDS','PROCC','NET_AMT'];
function normalizeRow(row, fields) {
 const r = norm(row);
 const keys = Object.keys(r);
 if (Array.isArray(row) && row.length === 1 && Array.isArray(row[0])) return normalizeRow(row[0], fields);
 if (fields && keys.length === fields.length && fields.every((_,i)=>Object.prototype.hasOwnProperty.call(r,String(i)))) {
   return Object.fromEntries(fields.map((field,i)=>[field,r[i]]));
 }
 return r;
}
const amount = v => { const n = Number(text(v).replace(/[₹,\s]/g,'')); return Number.isFinite(n) ? n : 0; };
const cash = v => amount(v).toLocaleString('en-IN',{minimumFractionDigits:0,maximumFractionDigits:2});
const reportMoney = v => amount(v).toLocaleString('en-IN',{minimumFractionDigits:0,maximumFractionDigits:2,useGrouping:false});
const columns = [
 {key:'TDATE',label:'Date',format:'date'}, {key:'CUST_DETAILS',label:'Customer Name'}, {key:'PLOT_DETAILS',label:'Plot No.'}, {key:'REC_NO',label:'Rec. No.'}, {key:'PERC',label:'Per'},
 ...[['CR','Paid Amt.'],['BV_AMT','BV Amt.'],['PAY_AMT','Amount'],['TDS','TDS'],['PROCC','Oth'],['NET_AMT','Net Total']].map(([key,label])=>({key,label,format:'money'}))
];
const totalKeys = ['CR','BV_AMT','PAY_AMT','TDS','PROCC','NET_AMT'];
function unpack(raw) {
 const d = raw?.data ?? raw;
 if (Array.isArray(d?.tables)) return d;
 if (Array.isArray(d?.Tables)) return {...d,tables:d.Tables};
 if (Array.isArray(d) && d.every(Array.isArray)) return {tables:d};
 throw new Error('Commission API did not return a tables array. Check the API response.');
}
function metadata(d) {
 const list = d?.companyDetails ?? d?.CompanyDetails;
 const row = normalizeRow(Array.isArray(list) ? list[0] : list, ['CPCODE','NAME','FULL_NAME','LOGO','ADDRESS']);
 return {
  company:text(row.FULL_NAME || d?.companyName || d?.CompanyName).trim(),
  address:text(d?.companyAddress ?? d?.CompanyAddress ?? row.ADDRESS).trim()
 };
}
function scalar(t) { const r=t?.[0]; if (!r) return null; const v=r.AMT ?? Object.values(r)[0]; return v==null||v===''?null:amount(v); }

export default function SaleagentcommissionPage({companySelection,menuList=[]}) {
 const cp=text(companySelection?.selected?.code);
 const projectName=text(import.meta.env.VITE_PROJECT_NAME).trim();
 const permission=getPagePermission(menuList,menuId);
 const pageTitle=permission.name || 'Sale Agent Commission';
 const [executives,setExecutives]=useState([]), [memberCode,setMemberCode]=useState('0');
 const [companyMetadata,setCompanyMetadata]=useState({company:'',address:''});
 const [fdate,setFdate]=useState(todayReportIso), [tdate,setTdate]=useState(todayReportIso);
 const [loadingList,setLoadingList]=useState(false), [loading,setLoading]=useState(false);
 const [report,setReport]=useState(null), [error,setError]=useToastState('', 'error'), [notice,setNotice]=useToastState('', 'success');
 const request=useRef(0), active=useRef(null);
 useEffect(()=>{
   request.current++; active.current?.abort(); setReport(null); setMemberCode('0'); setExecutives([]); setCompanyMetadata({company:'',address:''}); setLoading(false); setError(''); setNotice('');
   if (!cp || !permission.canView) {setLoadingList(false);return;}
   const controller=new AbortController(); setLoadingList(true);
   getExecutiveDetails(cp,controller.signal).then(raw=>{
     if(controller.signal.aborted)return;
     const d=raw?.data??raw;
     const list=Array.isArray(d)?d:d?.executives??d?.Executives??d?.tables?.[0]??d?.Tables?.[0];
     if(!Array.isArray(list))throw new Error('Executive list response is invalid.');
     const cached=readCompanyMetadata(companySelection), responseCompany=metadata(d);
     const company=cp==='0'
       ? companyNameValue(responseCompany.company) || projectName || responseCompany.company
       : cached.name || responseCompany.company;
     setCompanyMetadata({ company, address:cached.address || responseCompany.address });
     setExecutives(list);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message||'Unable to load executives.');})
   .finally(()=>{if(!controller.signal.aborted)setLoadingList(false);});
   return ()=>{controller.abort();active.current?.abort();request.current++;};
 },[cp,permission.canView]);
 const options=useMemo(()=>toExecutiveOptions(executives,'Select Executive'),[executives]);
 const rows=report?.tables[1]||[];
 const executive=report?.tables[0]?.[0]||{};
 const totals=useMemo(()=>rows.reduce((a,r)=>{totalKeys.forEach(k=>a[k]+=amount(r[k]));return a;},Object.fromEntries(totalKeys.map(k=>[k,0]))),[rows]);
 const advance=scalar(report?.tables[2]), left=scalar(report?.tables[3]), right=scalar(report?.tables[4]), penalty=scalar(report?.tables[5]);
 const balance=advance===null||penalty===null?null:totals.NET_AMT-advance-penalty;
 function reset(){request.current++;active.current?.abort();setMemberCode('0');setFdate(todayReportIso());setTdate(todayReportIso());setReport(null);setError('');setNotice('');setLoading(false);}
 async function searchReport(e){
   e.preventDefault(); if(!cp||!permission.canView||loading)return;
   const from=reportDateToIso(fdate),to=reportDateToIso(tdate);
   if(!memberCode||memberCode==='0'){setError('Please select executive.');return;}
   if(!from||!to||from>to){setError('Enter valid From and To dates.');return;}
   active.current?.abort();const controller=new AbortController();active.current=controller;const id=++request.current;
   setLoading(true);setError('');setNotice('');setReport(null);
   try{
     const d=unpack(await getSaleAgentCommissionStatement(cp,memberCode,from,to));
     if(id!==request.current)return;
     if(!Array.isArray(d.tables[0])||!Array.isArray(d.tables[1]))throw new Error('Executive details or commission transactions are missing from the API response.');
     const tables=d.tables.map((t,i)=>Array.isArray(t)?t.map(r=>normalizeRow(r,i===0?executiveFields:i===1?transactionFields:['AMT'])):[]);
     const header=tables[0];
     if(header.length && !header.some(r=>'MEMB_NAME' in r || 'MOBILE_NO' in r || 'PANNO_FORMNO' in r)) throw new Error('Unexpected executive details columns: '+Object.keys(header[0]).join(', '));
     const transactions=tables[1];
     if(transactions.length && !transactions.some(r=>'REC_NO' in r && 'CR' in r && 'NET_AMT' in r)) throw new Error('Unexpected commission transaction columns: '+Object.keys(transactions[0]).join(', '));
     tables[1]=transactions.filter(r=>r.REC_NO!=null && r.REC_NO!=='' && r.CR!=null && r.NET_AMT!=null);
     const responseMeta=metadata(d), cachedMeta=readCompanyMetadata(companySelection), warnings=[];
     const allCompanyName=companyNameValue(responseMeta.company)||companyNameValue(companyMetadata.company)||projectName||'All';
     const meta={company:cp==='0'?allCompanyName:cachedMeta.name||responseMeta.company||companyMetadata.company,address:cachedMeta.address||responseMeta.address||companyMetadata.address};
     if(id!==request.current)return;
     if(!meta.company||!meta.address)warnings.push('Selected company display details are incomplete. Refresh company details or verify the COMPANY_NAMELOGO response.');
     if(!header.length)warnings.push('Executive details were not returned. Check MEMB_CODE and CPCODE.');
     if([2,3,4,5].some(i=>scalar(tables[i])===null))warnings.push('Some summary amounts were not returned; missing values are shown as unavailable.');
     setReport({tables,from,to,company:meta.company||text(companySelection?.selected?.name||companySelection?.selected?.label),address:meta.address||text(companySelection?.selected?.address),memberLabel:options.find(o=>text(o.value)===text(memberCode))?.label||memberCode});
     setNotice(warnings.join(' '));
   }catch(err){if(id===request.current)setError(err.message||'Unable to load commission statement.');}
   finally{if(id===request.current)setLoading(false);}
 }
 const show=v=>v===null?'Unavailable':cash(v);
 if(!cp||!permission.canView)return <div className="page-content"><div className="alert alert-warning">{!cp?'Select a company to view Sale Agent Commission.':'You do not have permission to view Sale Agent Commission.'}</div></div>;
 return <div className="page-content sac-page"><style>{`
 .sac-page .sac-meta{width:100%;border-collapse:collapse;margin-bottom:12px;font-size:13px}.sac-meta td{border:1px solid var(--bs-border-color,#ddd);padding:6px 9px}.sac-page .sac-actions{display:flex;gap:8px;align-items:center}.sac-page .sac-actions .btn{min-height:34px}.sac-page .sac-summary{background:#e4e9f7;color:#405189}.sac-page .sac-group{background:#d9eeea;color:#087e70}.sac-page .sac-deduction{background:#fce1df;color:#a32d35}.sac-page .sac-value{font-weight:600;text-align:right}.sac-page .sac-reset{width:36px;flex-shrink:0}.sac-page .table th{white-space:nowrap}.sac-page .table td{vertical-align:middle}
 `}</style><div className="container-fluid">
 <PageHeading title={pageTitle} subtitle="Review sale agent commission statements and balances."/>
 <section className="card">
 <form className="card-body" onSubmit={searchReport}><div className="row g-2 align-items-end">
 <div className="col-lg-4"><SearchableSelect id="sale-agent-executive" label="Executive" options={options} value={memberCode} onChange={setMemberCode} disabled={loadingList||loading}/>{loadingList&&<small className="text-muted">Loading executives...</small>}</div>
 <div className="col-6 col-lg-2"><ReportDateField label="From Date" value={fdate} onChange={setFdate}/></div>
 <div className="col-6 col-lg-2"><ReportDateField label="To Date" value={tdate} onChange={setTdate}/></div>
 <div className="col-lg-3 sac-actions"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={loading||loadingList}>{loading?<span className="spinner-border spinner-border-sm me-2"/>:<i className="ri-search-line me-1"/>}{loading?'Loading...':'Search'}</button><button type="button" className="btn btn-soft-primary btn-sm sac-reset" title="Reset" aria-label="Reset" onClick={reset}><i className="ri-refresh-line"/></button></div>
 </div></form></section>
 {error&&<div className="alert alert-danger py-2" role="alert">{error}</div>}
 {notice&&<div className="alert alert-warning py-2">{notice}</div>}
 {!loadingList&&!error&&!executives.length&&<div className="alert alert-warning py-2">No executives were returned.</div>}
 {loading&&<div className="card"><div className="card-body text-center py-5" role="status"><span className="spinner-border text-primary"/><div className="mt-2">Loading commission statement...</div></div></div>}
 {report && <CommissionReport report={report} executive={executive} rows={rows} totals={totals} advance={advance} penalty={penalty} balance={balance} left={left} right={right}/>}
 </div></div>;
}

const reportCss = `
.sac-sheet {color:#222;background:#fff;font-size:12px;position:relative}
.sac-sheet table {width:100%;border-collapse:collapse;margin:0;table-layout:auto}
.sac-sheet td,.sac-sheet th {border:1px solid #c9cdd2;padding:6px 8px;vertical-align:middle}
.sac-sheet .company {font-size:20px;font-weight:bold;text-align:center}
.sac-sheet .sac-heading {text-align:center;margin-bottom:12px;border:1px solid #ddd;padding:14px;border-radius:8px}
.sac-sheet .sac-heading .company {font-size:20px;font-weight:700;margin-bottom:5px;overflow-wrap:anywhere}
.sac-sheet .sac-heading div {font-size:12px;margin:3px 0}
.sac-sheet .sac-meta {width:100%;margin-bottom:12px;font-size:13px}
.sac-sheet .sac-meta td {padding:8px 10px}
.sac-sheet .center {text-align:center}.sac-sheet .num{text-align:right}
.sac-sheet .total {background:#e5e9ef;color:#20252b;font-weight:bold}
.sac-sheet .ledger th {font-size:11px;white-space:nowrap;cursor:pointer}
.sac-sheet .ledger td {font-size:11px;overflow-wrap:anywhere}
.sac-sheet .group {margin-top:12px;color:#d00000;font-weight:bold;font-size:17px}
.sac-sheet .sign {display:flex;justify-content:space-between;margin-top:32px}
.sac-sheet .watermark,.sac-sheet .print-footer {display:none}
.sac-sheet .sort-btn {border:0;background:none;color:inherit;font:inherit;padding:0;text-align:left;width:100%;cursor:pointer}
.sac-sheet .ledger thead {background:#eef2f5}
.sac-sheet .screen-summary {margin:12px 0}
.sac-sheet .screen-summary td {border-color:#ddd;padding:8px 10px;font-size:13px}
.sac-sheet .screen-summary td:nth-child(even){text-align:right;font-weight:600}
.sac-sheet .screen-summary tr:nth-child(1){background:#e4e9f7;color:#405189}
.sac-sheet .screen-summary tr:nth-child(2){background:#fce1df;color:#a32d35}
.sac-sheet .screen-summary tr:nth-child(3){background:#d9eeea;color:#087e70}
@page {size:A4 portrait;margin:10mm}
@media print {
 body {margin:0;color:#000;background:white}
 .sac-sheet .screen-summary,.sac-sheet .sort-arrow,.sac-sheet .empty-row {display:none!important}
 .sac-sheet tr.print-footer {display:table-row}
 .sac-sheet table.print-footer {display:table}
 .sac-sheet {font-family:'Times New Roman',serif;font-size:11px;color:#000;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .sac-sheet .sac-heading {border:0;border-radius:0;padding:0;margin:0 0 5px}
 .sac-sheet .sac-heading .company {font-size:21px;line-height:1.15;margin:0 0 5px}
 .sac-sheet .sac-heading div {font-size:10px;font-weight:bold;margin:2px 0}
 .sac-sheet .sac-meta {margin:0 0 3px;font-size:16px;table-layout:fixed}
 .sac-sheet .sac-meta td {border:0;padding:2px 0}
 .sac-sheet .sac-meta strong {font-size:12px}
 .sac-sheet .ledger,.sac-sheet .group {border:3px solid #999;border-collapse:separate;border-spacing:2px}
 .sac-sheet .ledger td,.sac-sheet .ledger th {padding:1px 2px;border:1px inset #aaa;font-size:10px;line-height:1.15;white-space:normal}
 .sac-sheet .ledger th {background:#999;text-align:left;font-weight:bold}
 .sac-sheet .ledger .total {background:#999;color:#000}
 .sac-sheet .ledger .total td,.sac-sheet .ledger .print-footer td {font-size:12px}
 .sac-sheet .ledger .payment-footer td {font-size:10px;border:0}
 .sac-sheet .group {font-size:18px;color:red;margin-top:10px;break-inside:avoid}
 .sac-sheet .group td {border:0;padding:1px 3px}
 .sac-sheet thead {display:table-header-group}
 .sac-sheet tr {break-inside:avoid}
 .sac-sheet .sign {margin-top:22px}
 .sac-sheet .watermark {display:block;position:fixed;left:5%;width:90%;text-align:center;transform:rotate(-30deg);font-size:30px;color:rgba(0,0,0,.07);pointer-events:none;z-index:10}
 .sac-sheet .watermark:nth-of-type(1){top:18%}.sac-sheet .watermark:nth-of-type(2){top:48%}.sac-sheet .watermark:nth-of-type(3){top:78%}
}`;
const esc = v => text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function words(value){
 const small=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
 const tens=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
 function say(n){if(n<20)return small[n];if(n<100)return tens[Math.floor(n/10)]+(n%10?' '+say(n%10):'');for(const [v,l] of [[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand'],[100,'Hundred']])if(n>=v)return say(Math.floor(n/v))+' '+l+(n%v?' '+say(n%v):'');}
 if(value==null)return 'Unavailable';const n=Math.round(Math.abs(value));return 'Rs. '+(value<0?'Minus ':'')+say(n)+' Only';
}
function dateKey(r){const v=text(r.TDATE);const m=v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:text(r.ADTIME||v);}
function CommissionReport({report,executive,rows,totals,advance,penalty,balance,left,right}){
 const sheet=useRef(null);const [query,setQuery]=useState('');const [sort,setSort]=useState({key:'',dir:1});const [actionError,setActionError]=useToastState('', 'error');
 const visible=useMemo(()=>{const list=rows.filter(r=>columns.some(c=>text(r[c.key]).toLowerCase().includes(query.toLowerCase())));if(sort.key)list.sort((a,b)=>{const k=sort.key;return sort.dir*(k==='TDATE'?dateKey(a).localeCompare(dateKey(b)):['CUST_DETAILS','PLOT_DETAILS'].includes(k)?text(a[k]).localeCompare(text(b[k]),undefined,{numeric:true}):amount(a[k])-amount(b[k]));});return list;},[rows,query,sort]);
 const period=`${displayReportDate(report.from)} To ${displayReportDate(report.to)}`;
 const show=v=>v==null?'Unavailable':cash(v);
 const cell=(r,c)=>c.format==='date'?displayReportDate(r[c.key]):c.format==='money'?reportMoney(r[c.key]):text(r[c.key]);
 function download(content,type,name){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function matrix(){return [[report.company],[report.address],[`Executive Commision statement Date from ${period}`],[`Executive Name: ${executive.MEMB_NAME||report.memberLabel}`],[`Contact No.: ${text(executive.MOBILE_NO)}`,`PAN No.: ${text(executive.PANNO_FORMNO)}`],columns.map(c=>c.label.toUpperCase()),...visible.map(r=>columns.map(c=>cell(r,c))),[query?'Total (full report)':'Total','','','','',...totalKeys.map(k=>reportMoney(totals[k]))],['Advance','','','','','','','','','',show(advance)],...(penalty===null||penalty>0?[['Penalty','','','','','','','','','',show(penalty)]]:[]),['Balance','','','','','','','','','',show(balance)],[words(balance)],['Paid by Bank/Cash'],['Cheque No.: ____________','Cheque Date: _______________'],['Receiver Sign','Authorized Sign'],['Group Business from '+period],['A Group',show(left)],['B Group',show(right)]];}
 const safe=v=>/^[\s]*[=+@\-]|^[\t\r\n]/.test(text(v))&& !/^-?\d+(\.\d+)?$/.test(text(v))?"'"+text(v):text(v);
 function print(){const w=window.open('','_blank','width=1000,height=800');if(!w){setActionError('Allow pop-ups to print.');return;}const clone=sheet.current.cloneNode(true);clone.querySelectorAll('.sort-btn').forEach(b=>{b.querySelector('.sort-arrow')?.remove();b.replaceWith(document.createTextNode(b.textContent.toUpperCase()));});w.document.write(`<!doctype html><html><head><title>Sale Agent Commission</title><style>${reportCss}</style></head><body>${clone.outerHTML}</body></html>`);w.document.close();w.focus();w.setTimeout(()=>w.print(),150);}
 function excel(){download('\ufeff<html><head><meta charset="utf-8"></head><body>'+matrix().map(r=>'<table><tr>'+r.map(v=>'<td>'+esc(safe(v))+'</td>').join('')+'</tr></table>').join('')+'</body></html>','application/vnd.ms-excel','sale-agent-commission.xls');}
 return <section className="card"><style>{reportCss}</style><div className="card-body">
 <div className="d-flex flex-wrap align-items-center gap-2 mb-3"><h5 className="mb-0">Sale Agent Commission ({visible.length})</h5><input className="form-control form-control-sm mx-lg-auto" style={{maxWidth:260}} placeholder="Search report..." value={query} onChange={e=>setQuery(e.target.value)}/><div className="d-flex gap-1 ms-auto">
 <button type="button" className="btn btn-outline-secondary btn-sm" onClick={()=>navigator.clipboard.writeText(matrix().map(r=>r.map(v=>safe(v).replace(/[\t\r\n]+/g,' ')).join('\t')).join('\n')).catch(()=>setActionError('Copy failed.'))}><i className="ri-file-copy-line me-1"/>Copy</button>
 <button type="button" className="btn btn-outline-secondary btn-sm" onClick={excel}><i className="ri-file-excel-line me-1"/>Excel</button>
 <button type="button" className="btn btn-outline-secondary btn-sm" onClick={()=>download('\ufeff'+matrix().map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8','sale-agent-commission.csv')}><i className="ri-download-line me-1"/>CSV</button>
 <button type="button" className="btn btn-outline-secondary btn-sm" onClick={print}><i className="ri-printer-line me-1"/>Print</button></div></div>
 {actionError&&<div className="alert alert-danger">{actionError}</div>}{query&&<small>Filtered transactions: {visible.length} / {rows.length}. Totals remain for the full report.</small>}
 <div className="table-responsive"><div className="sac-sheet" ref={sheet}>{[0,1,2].map(i=><div className="watermark" key={i}>{report.company}</div>)}
 <div className="sac-heading"><h5 className="company">{report.company}</h5><div>{report.address}</div><div>Executive Commision statement Date from {period}</div></div>
 <table className="sac-meta"><tbody><tr><td colSpan={4}>Executive Name: <strong>{executive.MEMB_NAME||report.memberLabel}</strong></td></tr><tr><td colSpan={2}>Contact No.: <strong>{text(executive.MOBILE_NO)||'Not available'}</strong></td><td colSpan={2}>PAN No.: <strong>{text(executive.PANNO_FORMNO)||'Not available'}</strong></td></tr></tbody></table>
 <table className="screen-summary"><tbody>{[[['Net Commission',totals.NET_AMT],['Balance',balance]],[['Advance',advance],['Penalty',penalty]],[['A Group (Business Amount)',left],['B Group (Business Amount)',right]]].map((pair,i)=><tr key={i}>{pair.map(([label,v])=><React.Fragment key={label}><td>{label}</td><td>{show(v)}</td></React.Fragment>)}</tr>)}</tbody></table>
 <table className="ledger"><thead><tr>{columns.map(c=><th key={c.key} aria-sort={sort.key===c.key?(sort.dir===1?'ascending':'descending'):'none'}><button type="button" className="sort-btn" onClick={()=>setSort(s=>({key:c.key,dir:s.key===c.key?-s.dir:1}))}>{c.label}<span className="sort-arrow"> {sort.key===c.key?(sort.dir===1?'↑':'↓'):'↕'}</span></button></th>)}</tr></thead><tbody>
 {visible.map((r,i)=><tr key={i}>{columns.map((c,j)=><td key={c.key} className={j>=3?'num':''} style={j===10?{fontWeight:'bold'}:undefined}>{cell(r,c)}</td>)}</tr>)}
 {!visible.length&&<tr className="empty-row"><td colSpan={11} className="center">No commission transactions found.</td></tr>}
 <tr className="total"><td colSpan={5} className="num">Total{query?' (full report)':''}</td>{totalKeys.map(k=><td className="num" key={k}>{reportMoney(totals[k])}</td>)}</tr>
 {[['Advance',advance],...(penalty===null||penalty>0?[['Penalty',penalty]]:[]),['Balance',balance]].map(([label,v])=><tr className="print-footer" key={label}><td colSpan={5} className="num"><b>{label}</b></td><td/><td colSpan={4}/><td className="num"><b>{show(v)}</b></td></tr>)}
 <tr className="print-footer payment-footer"><td colSpan={11}><div>{words(balance)}</div><div>Paid by Bank/Cash</div><div>Cheque No.: ____________ Cheque Date : _______________</div><div className="sign"><span>Receiver Sign</span><span>Authorized Sign</span></div></td></tr></tbody></table>
 <table className="group print-footer"><tbody><tr><td colSpan={2} className="center">Group Business from {period}</td></tr>{[['A Group',left],['B Group',right]].map(([label,v])=><tr key={label}><td className="num">{label} <small style={{color:'#666',fontSize:10}}>(BV Amount)</small></td><td className="num" style={{width:'15%'}}>{show(v)}</td></tr>)}</tbody></table>
 </div></div></div></section>;
}
