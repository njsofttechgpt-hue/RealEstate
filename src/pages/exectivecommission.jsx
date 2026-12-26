import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExecutiveReportTable from '../components/ExecutiveReportTable.jsx';
import { ReportDateField, displayReportDate, reportDateToIso, todayReportIso } from '../components/ReportDateField.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { getExecutiveCommissionStatement } from '../services/sacchidanandApi.js';
import { companyMetadata } from './franchiseReportUtils.js';
import PageHeading from '../components/PageHeading.jsx';
export const menuId = 5;
const text = v => String(v ?? '');
const companyNameValue = value => {
 const name=text(value).trim();
 return /^all(?:\s+compan(?:y|ies))?$/i.test(name) ? '' : name;
};
const keyOf = v => text(v).trim().toUpperCase();
const norm = r => Object.fromEntries(Object.entries(r || {}).map(([k,v]) => [keyOf(k),v]));
const numeric = v => Number(text(v).replace(/[₹,\s]/g,'')) || 0;
const moneyKeys = ['COMMISSION','TDS','OTH','TOTAL','ADVANCE','PENALTY','BALANCE'];
export default function ExectivecommissionPage({companySelection, menuList=[]}) {
 const cp = text(companySelection?.selected?.code);
 const projectName = text(import.meta.env.VITE_PROJECT_NAME).trim();
 const permission = getPagePermission(menuList, menuId);
 const pageTitle = permission.name || 'Executive Commission';
 const [fdate,setFdate] = useState(todayReportIso), [tdate,setTdate] = useState(todayReportIso);
 const [report,setReport] = useState(null), [loading,setLoading] = useState(false), [error,setError] = useToastState('', 'error');
 const request = useRef(0);
 useEffect(()=>{request.current++;setReport(null);setError('');setLoading(false);return ()=>{request.current++;};},[cp,permission.canView]);
 async function load(e){
  e.preventDefault();
  if(!cp || !permission.canView) return;
  const from=reportDateToIso(fdate), to=reportDateToIso(tdate);
  if(!from || !to || from>to){setError('Enter valid From and To dates.');return;}
  const id=++request.current;setLoading(true);setError('');setReport(null);
  try {
   const raw=await getExecutiveCommissionStatement(cp,from,to);
   const data=raw?.data ?? raw;
   if(raw?.success===false) throw new Error(raw.message || 'Report request failed.');
   if(!Array.isArray(data?.rows)||!Array.isArray(data?.columns)) throw new Error('Invalid report response: rows and columns are required.');
   const keys=data.columns.map(c=>keyOf(typeof c==='string'?c:c?.name ?? c?.ColumnName ?? c?.columnName));
   if(keys.some(k=>!k)||new Set(keys).size!==keys.length) throw new Error('Invalid report column names.');
   const rows=data.rows.map(r=>{
    if(Array.isArray(r)){
     if(r.length!==keys.length || r.some(v=>v!==null && typeof v==='object')) throw new Error('API returned nested arrays instead of report values. Update the API serialization.');
     return Object.fromEntries(keys.map((k,i)=>[k,r[i]]));
    }
    const row=norm(r);
    if(!keys.some(k=>Object.prototype.hasOwnProperty.call(row,k)) || Object.values(row).some(v=>v!==null && typeof v==='object')) throw new Error('API row keys or values are invalid. Update the API serialization.');
    return row;
   });
   const company=norm(Array.isArray(data.companyDetails)?data.companyDetails[0]:data.companyDetails), cached=companyMetadata(companySelection);
   const name=cp==='0'
    ? companyNameValue(company.FULL_NAME) || companyNameValue(data.companyName) || projectName || text(company.FULL_NAME || data.companyName)
    : cached.name || text(data.companyName || company.FULL_NAME || companySelection?.selected?.name || companySelection?.selected?.label);
   if(id===request.current) setReport({rows,keys,name,address:cached.address || text(data.companyAddress || company.ADDRESS),from,to});
  }catch(err){if(id===request.current)setError(err.message || 'Unable to load Executive Commission.');}
  finally{if(id===request.current)setLoading(false);}
 }
 const columns=useMemo(()=> (report?.keys || []).map(key=>({key,label:key.replace(/_/g,' '),format:moneyKeys.includes(key)?'money':undefined})),[report]);
 const totals=useMemo(()=>Object.fromEntries(columns.filter(c=>moneyKeys.includes(c.key)).map(c=>[c.key,report.rows.reduce((s,r)=>s+numeric(r[c.key]),0)])),[columns,report]);
 if(!cp || !permission.canView)return <div className="page-content"><div className="alert alert-warning">{!cp?'Select a company to view Executive Commission.':'You do not have permission to view Executive Commission.'}</div></div>;
 return <div className="page-content"><div className="container-fluid">
 <PageHeading title={pageTitle} subtitle="Review executive commission statements and balances."/>
 <section className="card"><form className="card-body" onSubmit={load}><div className="row g-2 align-items-end"><div className="col-6 col-lg-3"><ReportDateField label="From Date" value={fdate} onChange={setFdate}/></div><div className="col-6 col-lg-3"><ReportDateField label="To Date" value={tdate} onChange={setTdate}/></div><div className="col-lg-2"><button className="btn btn-primary btn-sm w-100" disabled={loading} type="submit">{loading?'Loading...':'Search'}</button></div></div></form></section>
 {error && <div className="alert alert-danger">{error}</div>}
 {report && <ExecutiveReportTable title="Executive Commission" company={report.name} address={report.address} subtitle={`Executive Commission Statement ${displayReportDate(report.from)} to ${displayReportDate(report.to)}`} columns={columns} rows={report.rows} totals={totals} printOrientation="landscape"/>}
 </div></div>;
}
