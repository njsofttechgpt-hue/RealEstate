import React, { useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';

const text = v => String(v ?? '');
const number = v => Number(text(v).replace(/[₹,\s]/g, '')) || 0;
const money = v => number(v).toLocaleString('en-IN', {useGrouping:false, maximumFractionDigits:2});
const esc = v => text(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe = v => /^[\s]*[=+@-]/.test(text(v)) && !/^-?\d+(\.\d+)?$/.test(text(v)) ? "'"+text(v) : text(v);
const dateKey = v => text(v).replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
const displayDate = v => text(v).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');
const cell = (r,c) => c.format === 'money' ? money(r[c.key]) : c.format === 'date' ? displayDate(r[c.key]) : text(r[c.key]);
const css = `
.er-sheet table{width:100%;border-collapse:collapse;font-size:12px}
.er-sheet th,.er-sheet td{border:1px solid #c9cdd2;padding:6px 8px;vertical-align:middle}
.er-sheet th{background:#eef2f5;color:#20252b;white-space:nowrap}
.er-sheet .er-num{text-align:right;white-space:nowrap}
.er-sheet .er-total{background:#e5e9ef;font-weight:bold}
.er-sheet .er-heading{text-align:center;margin-bottom:12px;border:1px solid #ddd;padding:14px;border-radius:8px}.er-sheet .er-heading h5{font-size:20px;font-weight:700;margin-bottom:5px;overflow-wrap:anywhere}.er-sheet .er-heading div{font-size:12px;margin:3px 0}
.er-sheet .er-watermark,.er-sheet .er-footer{display:none}
.er-sheet .er-sort{border:0;background:none;color:inherit;font:inherit;font-weight:bold;padding:0;cursor:pointer}
@page{size:A4 portrait;margin:10mm}
@media print{
 body{margin:0;color:#111;background:white;font-family:'Times New Roman',serif}
 .er-sheet{font-family:'Times New Roman',serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .er-sheet table{font-size:9px;table-layout:auto}
 .er-sheet th,.er-sheet td{padding:3px;border:1px solid #777;white-space:normal;overflow-wrap:anywhere}
 .er-sheet thead{display:table-header-group}.er-sheet tr{break-inside:avoid}
 .er-sheet .er-heading{padding:4px;margin-bottom:4px}
 .er-sheet .er-footer{display:block}
 .er-sheet .er-watermark{display:block;position:fixed;top:50%;left:50%;width:90%;transform:translate(-50%,-50%) rotate(-32deg);text-align:center;font:bold 32px Arial;color:rgba(80,80,80,.12);z-index:100;pointer-events:none;overflow-wrap:anywhere}
}`;
export default function ExecutiveReportTable({title,company,address,subtitle,columns=[],rows=[],totals={},summary,footer,loading=false,printOrientation="portrait"}) {
 const [search,setSearch]=useState('');
 const [sort,setSort]=useState({key:'',dir:1});
 const [error,setError]=useToastState('', 'error');
 const sheet=useRef(null);
 const visible=useMemo(()=>{
  const list=rows.filter(r=>r && !Array.isArray(r) && Object.values(r).some(v=>v!=null&&v!=='')).filter(r=>columns.some(c=>cell(r,c).toLowerCase().includes(search.toLowerCase().trim())));
  const c=columns.find(c=>c.key===sort.key);
  if(c) list.sort((a,b)=>sort.dir*(c.format==='money'?number(a[c.key])-number(b[c.key]):(c.format==='date'||/DATE$/.test(c.key)?dateKey(a[c.key]).localeCompare(dateKey(b[c.key])):text(a[c.key]).localeCompare(text(b[c.key]),undefined,{numeric:true,sensitivity:'base'}))));
  return list;
 },[rows,columns,search,sort]);
 const totalRow=columns.map((c,i)=>i===0?'Total':Object.prototype.hasOwnProperty.call(totals || {},c.key)?money(visible.reduce((s,r)=>s+number(r[c.key]),0)):'');
 function cloneReport(){
  const clone=sheet.current.cloneNode(true);
  clone.querySelectorAll('.er-sort').forEach(b=>b.replaceWith(document.createTextNode(b.dataset.label)));
  return clone;
 }
 function exportHtml(){
  const clone=cloneReport();clone.querySelector('.er-watermark')?.remove();
  clone.querySelectorAll('.er-footer').forEach(e=>e.style.display='block');
  clone.querySelectorAll('table').forEach(t=>{t.style.borderCollapse='collapse';t.style.width='100%';});
  clone.querySelectorAll('td,th').forEach(t=>{t.style.border='1px solid #999';t.style.padding='4px';if(!t.children.length)t.textContent=safe(t.textContent);});
  const mark=document.createElement('div');mark.style.cssText='color:#777;font-size:18px;font-weight:bold;text-align:center';mark.textContent=text(company);clone.append(mark);
  return clone.outerHTML;
 }
 function matrix(){return [[company],[address],[subtitle||title],...(summary?[[sheet.current.querySelector('.er-summary')?.innerText||'']]:[]),columns.map(c=>c.label),...visible.map(r=>columns.map(c=>cell(r,c))),totalRow,...(footer?[[sheet.current.querySelector('.er-footer')?.textContent||'']]:[]),['Company: '+text(company)]];}
 function download(content,type,ext){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=(title||'report').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function copy(){setError('');try{const plain=matrix().map(r=>r.map(safe).join('\t')).join('\n');if(navigator.clipboard.write&&typeof ClipboardItem!=='undefined'){await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([exportHtml()],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]);}else await navigator.clipboard.writeText(plain);}catch(e){setError('Copy failed. Check clipboard permissions.');}}
 function print(){setError('');const w=window.open('','_blank','width=1000,height=800');if(!w){setError('Allow pop-ups to print.');return;}w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css.replace("A4 portrait", printOrientation === "landscape" ? "A4 landscape" : "A4 portrait")}</style></head><body>${cloneReport().outerHTML}</body></html>`);w.document.close();w.focus();w.print();}
 function excel(){download('\ufeff<html><head><meta charset="utf-8"></head><body>'+exportHtml()+'</body></html>','application/vnd.ms-excel','.xls');}
 function csv(){download('\ufeff'+matrix().map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8','.csv');}
 return <section className="card"><style>{css}</style><div className="card-body">
 <div className="d-flex flex-wrap align-items-center gap-2 mb-3"><h5 className="mb-0">{title} ({visible.length})</h5><input className="form-control form-control-sm mx-lg-auto" style={{maxWidth:260}} placeholder="Search report..." value={search} onChange={e=>setSearch(e.target.value)}/><div className="d-flex gap-1 ms-auto">{[['Copy','ri-file-copy-line',copy],['Excel','ri-file-excel-line',excel],['CSV','ri-download-line',csv],['Print','ri-printer-line',print]].map(([label,icon,fn])=><button key={label} type="button" className="btn btn-outline-secondary btn-sm" disabled={loading} onClick={fn}><i className={icon+' me-1'}/>{label}</button>)}</div></div>
 {error&&<div className="alert alert-danger">{error}</div>}
 <div className="table-responsive"><div className="er-sheet" ref={sheet}><div className="er-watermark">{company}</div><div className="er-heading"><h5>{company}</h5><div>{address}</div><div>{subtitle||title}</div></div><div className="er-summary">{summary}</div>
 <table><thead><tr>{columns.map(c=><th key={c.key} aria-sort={sort.key===c.key?(sort.dir===1?'ascending':'descending'):'none'}><button type="button" className="er-sort" data-label={c.label} onClick={()=>setSort(s=>({key:c.key,dir:s.key===c.key?-s.dir:1}))}>{c.label} {sort.key===c.key?(sort.dir===1?'↑':'↓'):'↕'}</button></th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={i}>{columns.map(c=><td key={c.key} className={c.format==='money'?'er-num':''}>{cell(r,c)}</td>)}</tr>)}{!visible.length&&<tr><td colSpan={columns.length} className="text-center">{loading?'Loading...':'No records found'}</td></tr>}<tr className="er-total">{totalRow.map((v,i)=><td key={i} className={i?'er-num':''}>{v}</td>)}</tr></tbody></table>{footer&&<div className="er-footer">{footer}</div>}</div></div></div></section>;
}
