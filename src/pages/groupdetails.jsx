import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useToastState } from '../utils/toastState.js';
import ExcelJS from 'exceljs';
import { getPagePermission } from '../services/pagePermission.js';
import { getGroupDetails, getGroupDetailsPageData, saveGroupDetails } from '../services/sacchidanandApi.js';
import { confirmAction, showLoadingAlert } from '../utils/confirmation.js';
import './groupdetails.css';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 38;
const text = value => value == null ? '' : String(value);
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
  const name = code === '0' ? import.meta.env.VITE_PROJECT_NAME : [selected.name, selected.companyName, selected.COMPANY_NAME, selected.CPNAME, selected.CP_NAME, selected.cpName, selected.label, selected.NAME, selected.text].find(v => str(v).trim() && !/^all compan/i.test(str(v).trim()));
  if (!str(name).trim()) throw new Error('Company name is unavailable in the current selection.');
  if (/^all compan/i.test(str(name).trim())) throw new Error('Actual company name is unavailable.');
  return str(name).trim();
}
function download(data, filename, type) {
  const href=URL.createObjectURL(new Blob([data],{type})); const a=document.createElement('a'); a.href=href;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
async function exportBranded(type, {company,title,filters,headers,records,totals,numeric=[],isCurrent=()=>true}) {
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
    if(totals)sheet.getRow(sheet.rowCount).font={bold:true};sheet.views=[{state:'frozen',ySplit:5}];const buffer=await book.xlsx.writeBuffer(); if(isCurrent()) download(buffer,filename+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); return;
  }
  const win=window.open('','_blank');if(!win)throw new Error('Allow pop-ups to print the report.');win.opener=null;
  const font=Math.min(44,Math.max(10,(landscape?800:550)/Math.max(1,company.length)*1.5));
  const row=(r,tag='td')=>'<tr>'+r.map((v,i)=>`<${tag} ${numeric.includes(i)?'class="num"':''}>${html(typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:6}):v)}</${tag}>`).join('')+'</tr>';
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${html(title)}</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:12mm}body{font:11px Arial;margin:0;color:#222}h1{font-size:20px;margin:0}h2{font-size:15px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef1f5}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.num{text-align:right}.marks{display:none}@media print{.marks{display:block;position:fixed;inset:0;pointer-events:none;z-index:10}.mark{position:absolute;left:50%;transform:translate(-50%,-50%) rotate(-30deg);white-space:nowrap;color:#000;opacity:.07;font:bold ${font}px Arial;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><div class="marks">${[20,50,80].map(y=>`<div class="mark" style="top:${y}%">${html(company)}</div>`).join('')}</div><h1>${html(company)}</h1><h2>${html(title)}</h2><p>${html(meta[2][0])}<br>${html(meta[3][0])}</p><table><thead>${row(headers,'th')}</thead><tbody>${records.map(r=>row(r)).join('')}${totals?row(totals,'th'):''}</tbody></table></body></html>`);win.document.close();win.focus();win.print();
}


const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const blankForm = () => ({ GROUP_CODE: '0', NAME: '', USERNAME: '', MOBILE_NO: '', ADDR: '' });
const cols = [['SRNOXT', 'Sr/No'], ['TDATE', 'Date'], ['NAME', 'Group Name'], ['MOBILE_NO', 'Mobile No'], ['ADDR', 'Address']];

export default function GroupdetailsPage({ companySelection, menuList = [] }) {
  const cpCode = text(companySelection?.selected?.code);
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Group Details';
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blankForm);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [notice, setNotice] = useToastState('', 'success');
  const [reload, setReload] = useState(0);
  const [sort, setSort] = useState(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [exporting, setExporting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const dialogRef = useRef(null);
  const requestKey = JSON.stringify([cpCode, permission.canView, reload]);
  const scope = useRef(requestKey);
  scope.current = requestKey;
  useEffect(() => () => { scope.current = null; }, []);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (formOpen && !dialog.open) dialog.showModal();
    else if (!formOpen && dialog.open) dialog.close();
  }, [formOpen]);
  const ready = !!cpCode && permission.canView && loadedKey === requestKey && !loading;
  const editing = text(form.GROUP_CODE) !== '0';

  useEffect(() => {
    scope.current = requestKey;
    setRows([]); setLoadedKey(''); setForm(blankForm()); setFormOpen(false); setLoadingEdit(false); setSaving(false); setExporting(false);
    if (!cpCode || !permission.canView) { setRows([]); setLoading(false); return undefined; }
    const controller = new AbortController(); setLoading(true); setError('');
    getGroupDetailsPageData(cpCode, controller.signal).then(result => { if (!controller.signal.aborted) { setRows(result.map(normalize)); setLoadedKey(requestKey); setPage(1); } })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, reload, requestKey]);

  const reportValue = useCallback((row, key) => key === 'TDATE' ? displayDate(row[key]) : text(row[key]), []);
  const filtered = useMemo(() => {
    if (!ready) return [];
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const result = rows.filter(row => terms.every(term => cols.map(([key]) => reportValue(row,key)).concat(text(row.TDATE),text(row.USERNAME)).join(' ').toLowerCase().includes(term)));
    if (!sort) return result;
    const value = row => {
      const raw = reportValue(row,sort.key);
      if (sort.key === 'TDATE') { const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? Number(m[3])*10000+Number(m[2])*100+Number(m[1]) : 0; }
      return raw;
    };
    return result.sort((a,b) => { const x=value(a),y=value(b); return sort.direction*(typeof x==='number'?x-y:x.localeCompare(y,'en-IN',{numeric:true,sensitivity:'base'})); });
  }, [rows, search, sort, ready, reportValue]);
  const size = pageSize === 'all' ? Math.max(1,filtered.length) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  const currentPage = Math.min(page, pageCount);
  const firstPage = Math.floor((currentPage - 1) / 10) * 10 + 1;
  const lastPage = Math.min(firstPage + 9, pageCount);
  const visible = filtered.slice((currentPage - 1) * size, currentPage * size);
  const runExport = async type => {
    if (!ready || !filtered.length || exporting) return;
    setExporting(true); setError('');
    try {
      const exportCols = cols.filter(([key]) => !['MOBILE_NO','ADDR'].includes(key));
      await exportBranded(type,{company:companyName(companySelection,cpCode),title:'Group Details',isCurrent:()=>scope.current===requestKey,filters:search.trim()?'Table search applied':'All records',headers:exportCols.map(([,label])=>label),records:filtered.map(row=>exportCols.map(([key])=>reportValue(row,key)))});
      if (type==='Copy' && scope.current===requestKey) setNotice('Group details copied.');
    } catch(err) { if(scope.current===requestKey) setError(err.message); }
    finally { if (scope.current === requestKey) setExporting(false); }
  };
  function update(event) { setForm(current => ({ ...current, [event.target.name]: event.target.value })); }
  function reset() { setForm(blankForm()); setError(''); setNotice(''); }
  function closeForm() {
    if (saving) return;
    reset();
    setFormOpen(false);
    dialogRef.current?.close();
  }
  async function edit(groupCode) {
    if (!ready || !permission.canEdit || loadingEdit || saving) return;
    setLoadingEdit(true); setError(''); setNotice('');
    try {
      const response = await getGroupDetails(cpCode, groupCode);
      if (scope.current !== requestKey) return;
      const row = normalize(response?.data ?? response);
      if (text(row.GROUP_CODE) !== text(groupCode)) throw new Error('Group details were not returned for the selected group.');
      setForm({ ...blankForm(), ...Object.fromEntries(Object.keys(blankForm()).map(key => [key, text(row[key] ?? blankForm()[key])])) });
      setFormOpen(true);
    } catch (err) { if (scope.current === requestKey) setError(err.message); }
    finally { if (scope.current === requestKey) setLoadingEdit(false); }
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (!cpCode || !permission.canEdit || !ready || saving || loadingEdit) return setError('Select a company and ensure you have edit permission.');
    if (!form.NAME.trim()) return setError('Enter Group Name.');
    if (form.MOBILE_NO && !/^\d{1,10}$/.test(form.MOBILE_NO)) return setError('Enter a valid mobile number (up to 10 digits).');
    const action = editing ? 'update' : 'add';
    if (!await confirmAction(`Are you sure to ${action} this group?`, {
      confirmButtonText: `Yes, ${action}`,
      target: dialogRef.current,
      width: '420px',
      heightAuto: false,
      customClass: { container: 'group-confirm-container', popup: 'group-confirm-popup' }
    })) return;
    const body = new FormData(); Object.entries(form).forEach(([key, value]) => body.append(key, value));
    setSaving(true);
    const closeLoading = showLoadingAlert(`${editing ? 'Updating' : 'Adding'} group...`);
    try { const result = await saveGroupDetails(cpCode, body); if (scope.current !== requestKey) return; closeForm(); setNotice(result.message || `Group ${editing ? 'updated' : 'added'} successfully.`); setReload(value => value + 1); }
    catch (err) { if (scope.current === requestKey) setError(err.message); }
    finally { closeLoading(); if (scope.current === requestKey) setSaving(false); }
  }
  if (!permission.canView) return <div className="alert alert-warning">You do not have permission to view Group Details.</div>;

  return <div className="page-content group-details-page"><div className="container-fluid"><style>{`.group-details-page .card{margin-bottom:12px;border:1px solid var(--bs-border-color,#e9ebec);border-radius:6px}.group-details-page .card-header{padding:11px 15px}.group-details-page .card-body{padding:12px 15px}.group-details-page .form-label{font-size:12px;margin-bottom:4px}.group-details-page #group-form .btn{min-height:34px}.group-details-page .form-control{font-size:13px;min-height:34px}.group-details-page .table th,.group-details-page .table td{padding:7px 9px;font-size:12px;vertical-align:middle}.group-details-page .table th{white-space:nowrap}.group-details-page .search{max-width:290px}.group-details-page .page-size{width:78px}.group-details-page .row>*{min-width:0}.group-details-page .card{min-width:0}.group-details-page .table-responsive{max-width:100%;overflow-x:auto}.group-details-page .table thead th{background:var(--bs-tertiary-bg,var(--vz-light,#f3f6f9))}.group-details-page .table td{overflow-wrap:anywhere}.group-details-page .report-search{width:220px;max-width:100%}.group-details-page .group-action{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;font-size:16px}.group-details-page .pagination .page-link{min-width:30px;text-align:center}.group-details-page #group-form{scroll-margin-top:180px}@media(max-width:767.98px){.group-details-page .card-body{padding:10px}.group-details-page .search{max-width:none}}`}</style>
    {error && <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2 py-2" role="alert"><span>{error}</span><button type="button" className="btn-close flex-shrink-0 m-0" aria-label="Dismiss" onClick={() => setError('')}/></div>}
    <PageHeading title={pageTitle} subtitle="Manage group master records." onRefresh={() => setReload(value => value + 1)} refreshing={loading} actions={permission.canEdit && <button type="button" className="btn btn-primary btn-sm" disabled={!ready || saving || loadingEdit} onClick={() => { reset(); setFormOpen(true); }}><i className="ri-add-line me-1"/>Add Group</button>}/>
    {permission.canEdit && <dialog ref={dialogRef} className="group-form-dialog" aria-labelledby="group-form-title" onCancel={event => { event.preventDefault(); closeForm(); }}>
      <section className="card mb-0"><div className="card-header d-flex align-items-center justify-content-between"><h5 id="group-form-title" className="card-title mb-0">{editing ? 'Update Group' : 'Add Group'}</h5><button type="button" className="btn btn-light btn-sm" disabled={saving} onClick={closeForm} aria-label="Close"><i className="ri-close-line"/></button></div><div className="card-body"><form onSubmit={submit} autoComplete="off"><input type="hidden" name="GROUP_CODE" value={form.GROUP_CODE}/><input type="hidden" name="USERNAME" value={form.USERNAME}/><div className="mb-2"><label className="form-label" htmlFor="group-name">Group Name<span className="text-danger ms-1">*</span></label><input id="group-name" className="form-control form-control-sm" name="NAME" value={form.NAME} onChange={update} required placeholder="Enter Group Name"/></div><div className="mb-2"><label className="form-label" htmlFor="group-mobile">Mobile No</label><input id="group-mobile" className="form-control form-control-sm" name="MOBILE_NO" value={form.MOBILE_NO} onChange={event => setForm(current => ({ ...current, MOBILE_NO: event.target.value.replace(/\D/g, '').slice(0, 10) }))} inputMode="numeric" maxLength={10} placeholder="Enter Mobile No"/></div><div className="mb-3"><label className="form-label" htmlFor="group-address">Address</label><input id="group-address" className="form-control form-control-sm" name="ADDR" value={form.ADDR} onChange={update} placeholder="Enter Address"/></div><div className="d-flex gap-2"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={saving || loadingEdit || !ready}><i className="ri-save-line me-1"/>{saving ? 'Saving…' : editing ? 'Update Group' : 'Add Group'}</button>{editing && <button className="btn btn-light btn-sm" type="button" onClick={reset} disabled={saving}>Cancel</button>}</div></form></div></section>
    </dialog>}
    <div className="col-12"><section className="card"><div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2"><h5 className="card-title mb-0"><i className="ri-group-line text-primary me-2"/>Group Details <span className="text-muted fs-13">({filtered.length} records)</span></h5><div className="d-flex flex-wrap gap-2"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setReload(value => value + 1)} disabled={loading} title="Refresh" aria-label="Refresh"><i className="ri-refresh-line"/></button>{[["Copy","ri-file-copy-line","secondary"],["Excel","ri-file-excel-2-line","success"],["Export CSV","ri-download-line","secondary"],["Print","ri-printer-line","primary"]].map(([label,icon,color])=><button key={label} type="button" className={`btn btn-soft-${color} btn-sm`} disabled={!ready || !filtered.length || exporting} onClick={()=>runExport(label)}><i className={`${icon} me-1`}/>{label}</button>)}</div></div><div className="card-body"><div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"><div className="d-flex align-items-center flex-wrap gap-2"><div className="position-relative report-search"><i className="ri-search-line position-absolute text-muted" style={{left:10,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}} aria-hidden="true"/><input type="search" className="form-control form-control-sm" style={{paddingLeft:32}} aria-label="Search groups" placeholder="Search table..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></div><div className="d-flex align-items-center gap-2"><label className="small text-muted text-nowrap mb-0" htmlFor="Search-groups-size">Rows per page</label><select id="Search-groups-size" className="form-select form-select-sm w-auto" style={{minWidth:75}} value={pageSize} onChange={event => { setPageSize(event.target.value === 'all' ? 'all' : Number(event.target.value)); setPage(1); }}>{[10,25,50,100,'all'].map(size => <option key={size} value={size}>{size==='all'?'All':size}</option>)}</select></div></div><span className="small text-muted text-nowrap">Showing {filtered.length ? (currentPage - 1) * size + 1 : 0}–{Math.min(currentPage * size, filtered.length)} of {filtered.length} entries</span></div><div className="table-responsive"><table className="table table-sm table-bordered table-striped table-hover align-middle mb-0"><thead><tr>{cols.map(([key, title]) => <th key={key} aria-sort={sort?.key===key?(sort.direction===1?'ascending':'descending'):'none'}><button type="button" className="btn btn-link p-0 text-reset text-decoration-none fw-semibold" style={{fontSize:'inherit'}} onClick={()=>{setSort(old=>({key,direction:old?.key===key?-old.direction:1}));setPage(1);}}>{title} <i className={sort?.key===key?(sort.direction===1?'ri-arrow-up-line':'ri-arrow-down-line'):'ri-arrow-up-down-line text-muted'}/></button></th>)}<th>Action</th></tr></thead><tbody>{visible.map((row, index) => <tr key={text(row.GROUP_CODE) || index}>{cols.map(([key]) => <td key={key}>{reportValue(row,key) || '—'}</td>)}<td>{permission.canEdit ? <button className="btn btn-soft-info btn-sm group-action" title="Edit Group" aria-label="Edit Group" onClick={() => edit(text(row.GROUP_CODE))} disabled={loadingEdit || saving || !ready}><i className="ri-pencil-line" aria-hidden="true"/></button> : <span className="text-muted">View Only</span>}</td></tr>)}{!visible.length && <tr><td colSpan={cols.length + 1} className="text-center text-muted py-4">{!cpCode ? 'Select a company.' : loading ? 'Loading groups…' : search.trim() ? 'No matching records found.' : 'No groups found.'}</td></tr>}</tbody></table></div><nav className="d-flex justify-content-end mt-3" aria-label="Group pages"><ul className="pagination pagination-sm flex-wrap mb-0">
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(1)} disabled={currentPage <= 1}>First</button></li>
      <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage - 1)} disabled={currentPage <= 1}>Prev</button></li>
      {firstPage > 1 && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(firstPage - 1)} aria-label="Previous 10 pages">…</button></li>}
      {Array.from({length:lastPage-firstPage+1},(_,i)=>firstPage+i).map(number => <li key={number} className={`page-item ${currentPage === number ? 'active' : ''}`}><button type="button" className="page-link" aria-current={currentPage === number ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button></li>)}
      {lastPage < pageCount && <li className="page-item"><button type="button" className="page-link" onClick={() => setPage(lastPage + 1)} aria-label="Next 10 pages">…</button></li>}
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount}>Next</button></li>
      <li className={`page-item ${currentPage >= pageCount ? 'disabled' : ''}`}><button type="button" className="page-link" onClick={() => setPage(pageCount)} disabled={currentPage >= pageCount}>Last</button></li>
    </ul></nav></div></section></div>
  </div></div>;
}
