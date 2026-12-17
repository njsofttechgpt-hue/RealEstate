import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getPlotBySrno, getPlotData, getPlotPageData, getSoldPlotHover, savePlot } from '../services/sacchidanandApi.js';
import { getPagePermission } from '../services/pagePermission.js';

export const menuId = 18;
const filters = [['TOTAL_PLOTS', 'All', 'TOTAL_PLOTS'], ['AVALIBLE', 'Available', 'AVALIBLE'], ['SOLD', 'Sold', 'SOLD'], ['TOKEN', 'Token', 'TOKEN'], ['CANCELLED', 'Cancelled', 'CANCELLED']];
const columns = [['SRNOXT', 'Sr.'], ['SRNO', 'System Srno'], ['TTYPE', 'Type'], ['PLOT_STATUS', 'Status'], ['PLOT_NO', 'Plot No'], ['MEASUREMENT', 'Measure'], ['AREA_SQ_MTR', 'Area sq.mtr'], ['AREA_SQ_FT', 'Area sq.ft'], ['RATE', 'Rate'], ['DP', 'DP (%)'], ['TENNURE', 'Tenure'], ['PROJECT_NAME', 'Project'], ['TDATE', 'Date']];
const emptyForm = () => ({ SRNO: '0', PLOT_NO: '', MEASUREMENT: '', AREA_SQ_MTR: '', AREA_SQ_FT: '', EAST: '', WEST: '', NORTH: '', SOUTH: '', RATE: '', DP: '', TENNURE: '', FLAG: 'Y', TTYPE: '' });
const text = value => value == null ? '' : String(value);
const count = (data, key) => data?.[key] ?? data?.[key.toLowerCase()] ?? 0;
const isRL = value => text(value).trim().toUpperCase() === 'RL';
const readRecord = value => {
  while (true) {
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return {}; } }
    else if (Array.isArray(value)) value = value[0];
    else if (value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'data')) value = value.data;
    else return value && typeof value === 'object' ? value : {};
  }
};
const readEditRecord = (value, srno) => {
  if (typeof value === 'string') { try { return readEditRecord(JSON.parse(value), srno); } catch { return null; } }
  if (Array.isArray(value)) { for (const item of value) { const record = readEditRecord(item, srno); if (record) return record; } return null; }
  if (!value || typeof value !== 'object') return null;
  const record = Object.fromEntries(Object.entries(value).map(([key, val]) => [key.toUpperCase(), val]));
  if (record.SUCCESS === false || Number(record.RESPONSECODE) === 404 || Number(record.RESPONSECODE) === 555) throw new Error(record.MESSAGE || record.RESPONSEMESSAGE || 'Unable to load plot details.');
  if (record.SRNO != null && text(record.SRNO).trim() === text(srno).trim()) return record;
  return Object.prototype.hasOwnProperty.call(record, 'DATA') ? readEditRecord(record.DATA, srno) : null;
};
const plotRowClass = value => ({sold:'plot-row-sold',available:'plot-row-available',cancelled:'plot-row-cancelled',token:'plot-row-token'}[text(value).trim().toLowerCase()] || '');
const projectField = (project, aliases) => {
  const fields = new Map(Object.entries(project || {}).map(([key, value]) => [key.replace(/[^a-z0-9]/gi, '').toLowerCase(), value]));
  for (const alias of aliases) {
    const value = fields.get(alias.replace(/[^a-z0-9]/gi, '').toLowerCase());
    if (value != null && text(value).trim()) return text(value).trim();
  }
  return '';
};
const normalizeProject = project => ({
  ...project,
  PROJECT_CODE: projectField(project, ['PROJECT_CODE', 'PROJECTCODE', 'PROJECT_CODE_VAL', 'CODE']),
  NAME: projectField(project, ['NAME', 'PROJECT_NAME', 'PROJECTNAME', 'PROJECT'])
});

function Field({ label, name, value, onChange, required = true, type = 'text' }) {
  return <div className="col-sm-6"><label className="form-label" htmlFor={`plot-${name}`}>{label}{required && <span className="text-danger ms-1">*</span>}</label><input id={`plot-${name}`} name={name} type={type} className="form-control form-control-sm" value={value} onChange={onChange} step={type === 'number' ? 'any' : undefined} required={required} /></div>;
}

export default function PlotdetailsPage({ companySelection, menuList = [], adcode }) {
  const showSystemSrno = /^0+$/.test(text(adcode).trim());
  const cpCode = Number(companySelection?.selected?.code) > 0 ? companySelection.selected.code : '';
  const { canView, canEdit, found } = getPagePermission(menuList, menuId);
  const [projects, setProjects] = useState([]);
  const [projectCode, setProjectCode] = useState('');
  const [activeFilter, setActiveFilter] = useState('TOTAL_PLOTS');
  const [rlFilter, setRlFilter] = useState('');
  const [data, setData] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(false);
  const [soldEdit, setSoldEdit] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'SRNOXT', desc: false });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [hoveredBuyer, setHoveredBuyer] = useState(null);
  const [loadingPlot, setLoadingPlot] = useState(false);
  const [editError, setEditError] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const formRef = useRef(null);
  const editRequest = useRef(0);
  const [reload, setReload] = useState(0);
  const [projectReload, setProjectReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    editRequest.current++; setLoadingPlot(false); setEditError(''); setEditTarget(''); setSoldEdit(false); setRlFilter('');
    setProjects([]); setProjectCode(''); setData(null); setError(''); setNotice(''); setForm(emptyForm()); setEditing(false);
    if (!cpCode || !canView) return () => controller.abort();
    getPlotPageData(cpCode, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const sourceProjects = Array.isArray(result?.projects) ? result.projects : [];
      const available = sourceProjects.map(normalizeProject).filter(item => Number(item.PROJECT_CODE) > 0);
      setProjects(available);
      if (sourceProjects.length && !available.length) {
        setError('The project API returned rows without a valid project code.');
        return;
      }
      setProjectCode(text(available[0]?.PROJECT_CODE));
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [cpCode, canView, projectReload]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(''); setHoveredBuyer(null); setPage(1);
    if (!cpCode || !canView || !projectCode) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    getPlotData(cpCode, projectCode, activeFilter, controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, canView, projectCode, activeFilter, reload]);

  const allRows = Array.isArray(data?.plots) ? data.plots : [];
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matches = allRows.filter(row => (!rlFilter || (rlFilter === 'RL' ? isRL(row.TTYPE) : !isRL(row.TTYPE))) && (!term || columns.some(([key]) => text(key === 'TTYPE' ? (isRL(row[key]) ? 'RL' : 'No RL') : row[key]).toLowerCase().includes(term))));
    return [...matches].sort((a, b) => {
      const left = text(a[sort.key]), right = text(b[sort.key]);
      const numeric = Number(left) - Number(right);
      const comparison = left && right && Number.isFinite(numeric) ? numeric : left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
      return sort.desc ? -comparison : comparison;
    });
  }, [allRows, search, sort, rlFilter]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const visible = rows.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize);
  const project = { ...projects.find(item => text(item.PROJECT_CODE) === text(projectCode)), ...readRecord(data?.project) };
  const counts = readRecord(data?.counts);
  const changeField = event => setForm(previous => ({ ...previous, [event.target.name]: event.target.value }));

  function resetForm() { editRequest.current++; setLoadingPlot(false); setEditError(''); setEditTarget(''); setForm(emptyForm()); setEditing(false); setSoldEdit(false); }
  function updateSquareFeet(value) {
    if (!value.trim()) return '';
    const squareMetres = Number.parseFloat(value);
    if (!Number.isFinite(squareMetres)) return '';
    const area = squareMetres * 10.764;
    return Number(form.SRNO) === 0 || Number(form.SRNO) >= 11509 ? String(Math.ceil(area)) : area.toFixed(2);
  }
  async function editPlot(srno) {
    if (!canEdit || saving) return;
    if (!srno) { setEditError('Plot SRNO is missing. Refresh the plot list.'); return; }
    const request = ++editRequest.current;
    setLoadingPlot(true); setEditError(''); setEditTarget(text(srno)); setError(''); setNotice(''); setHoveredBuyer(null); setForm(emptyForm()); setEditing(false); setSoldEdit(false);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const result = await getPlotBySrno(cpCode, projectCode, srno);
      if (request !== editRequest.current) return;
      const record = readEditRecord(result, srno);
      if (!record) throw new Error('GetPlotBySrno did not return a matching plot record. Check the API response for SRNO ' + srno + '.');
      const missing = ['PLOT_NO','MEASUREMENT','AREA_SQ_MTR','AREA_SQ_FT','EAST','WEST','NORTH','SOUTH','RATE','DP','FLAG','TTYPE'].filter(key => !Object.prototype.hasOwnProperty.call(record, key));
      if (!('TENNURE' in record) && !('TENURE' in record)) missing.push('TENURE');
      if (missing.length) throw new Error('Plot details API is missing fields: ' + missing.join(', '));
      const defaults = emptyForm();
      const values = Object.fromEntries(Object.keys(defaults).map(key => [key, text(record[key] ?? (key === 'TENNURE' ? record.TENURE : undefined) ?? defaults[key])]));
      const sold = text(record.PLOT_STATUS ?? allRows.find(row => text(row.SRNO) === text(srno))?.PLOT_STATUS).trim().toLowerCase() === 'sold';
      setForm({ ...values, DP: values.DP.trim() && Number.isFinite(Number(values.DP)) ? String(Number(values.DP)) : values.DP, FLAG: sold ? 'Y' : (values.FLAG.trim().toUpperCase() || 'Y'), TTYPE: isRL(values.TTYPE) ? 'RL' : '' });
      setSoldEdit(sold); setEditing(true);
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      formRef.current?.querySelector('#plot-PLOT_NO')?.focus({ preventScroll: true });
    } catch (err) { if (request === editRequest.current) setEditError(err?.message || 'Unable to load plot details.'); }
    finally { if (request === editRequest.current) setLoadingPlot(false); }
  }
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice('');
    if (loadingPlot || saving || editError || (editTarget && !editing)) return;
    if (!cpCode || !projectCode || !canEdit) { setError('Select a project and ensure you have edit permission.'); return; }
    if (!window.confirm(`Are you sure to ${editing ? 'update' : 'add'} this plot?`)) return;
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    body.append('CPCODE', cpCode); body.append('PROJECT_CODE_VAL', projectCode);
    setSaving(true);
    try {
      const result = await savePlot(body);
      setNotice(result?.message || `Plot ${editing ? 'updated' : 'added'} successfully.`);
      resetForm(); setReload(value => value + 1);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  async function showBuyer(row, event) {
    if (text(row.PLOT_STATUS).toLowerCase() !== 'sold' || !row.SRNO) return;
    const target = event.currentTarget;
    setHoveredBuyer({ srno: row.SRNO, plotNo: row.PLOT_NO, loading: true });
    try {
      const result = await getSoldPlotHover(cpCode, projectCode, row.SRNO);
      if (target.isConnected) setHoveredBuyer({ srno: row.SRNO, plotNo: row.PLOT_NO, buyer: result?.data, missing: !result?.found });
    } catch (err) { if (target.isConnected) setHoveredBuyer({ srno: row.SRNO, plotNo: row.PLOT_NO, error: err.message }); }
  }

  if (!cpCode) return <div className="page-content"><div className="container-fluid"><div className="alert alert-warning">Select a specific company to manage plots.</div></div></div>;
  return <div className="page-content"><div className="container-fluid">
    <div className="row align-items-center mb-3"><div className="col"><h4 className="fs-17 fw-semibold mb-1">Plot Details</h4><p className="text-muted fs-12 mb-0">Manage project plots, availability and plot status.</p></div><div className="col-auto"><button type="button" className="btn btn-soft-primary btn-sm" onClick={() => setReload(value => value + 1)} disabled={loading}><i className="ri-refresh-line me-1"/>Refresh</button></div></div>
    {!canView && <div className="alert alert-warning">{found ? 'You do not have permission to view Plot Details.' : 'Plot Details is not included in your login menu.'}</div>}
    {error && <div className="alert alert-danger" role="alert">{error}<button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => { setProjectReload(value => value + 1); setReload(value => value + 1); }} disabled={loading}>Retry</button></div>}
    {notice && <div className="alert alert-success" role="status">{notice}</div>}
    {canView && <>
      <div className="row g-3 mb-3 align-items-stretch">
        <div className="col-12 col-xxl-4"><div className="card h-100 mb-0"><div className="card-header"><h5 className="card-title mb-0">Select Project</h5></div><div className="card-body"><label htmlFor="plot-project" className="form-label">Project</label><select id="plot-project" className="form-select" value={projectCode} disabled={saving} onChange={event => { setProjectCode(event.target.value); resetForm(); setNotice(''); }}><option value="">Select project</option>{projects.map((item, index) => <option key={`${item.PROJECT_CODE}-${index}`} value={item.PROJECT_CODE}>{item.NAME} ({item.PROJECT_CODE})</option>)}</select><div className="alert alert-success py-2 px-3 mt-3 mb-0"><span className="small d-block">Project Name (No.)</span><strong>{project.NAME ? `${project.NAME} [${project.PROJECT_CODE || projectCode}]` : '---'}</strong></div></div></div></div>
        <div className="col-12 col-xxl-8"><div className="card h-100 mb-0"><div className="card-header"><h5 className="card-title mb-0">Project Details</h5></div><div className="card-body"><div className="row g-2">{[['Total Plots', project.PLOTS_QTY], ['Mauja', project.MAUJA], ['Khasara', project.KHASARA], ['Taluka / District', [project.TALUKA, project.DISTRICT].filter(Boolean).join(', ')]].map(([label,value]) => <div className="col-12 col-sm-6" key={label}><div className="alert alert-success py-2 px-3 mb-0 h-100"><span className="small d-block">{label}</span><strong className="text-break">{(value ?? '') === '' ? '---' : value}</strong></div></div>)}</div></div></div></div>
      </div>
      {projectCode && <div className="row g-3 align-items-start">
        {canEdit && <div className="col-12 col-xxl-4" ref={formRef} style={{scrollMarginTop:140}}><section className="card"><div className="card-header d-flex justify-content-between align-items-center"><h5 className="card-title mb-0">{editing ? `Edit Plot - ${form.PLOT_NO}` : editTarget ? `Edit Plot (SRNO ${editTarget})` : 'Add Plot'}</h5>{(editing || editTarget || editError) && <button className="btn btn-light btn-sm" type="button" onClick={() => { resetForm(); setNotice(''); }}>Cancel</button>}</div><div className="card-body">{loadingPlot && <div className="alert alert-info py-2" role="status">Loading plot details...</div>}{editError && <div className="alert alert-danger py-2" role="alert">{editError}{editTarget && <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => editPlot(editTarget)}>Retry Edit</button>}</div>}<form onSubmit={submit} autoComplete="off"><div className="row g-3">
          <Field label="Plot No." name="PLOT_NO" value={form.PLOT_NO} onChange={changeField}/><Field label="Measurement" name="MEASUREMENT" value={form.MEASUREMENT} onChange={changeField}/>
          <Field label="Area sq.mtr" name="AREA_SQ_MTR" value={form.AREA_SQ_MTR} onChange={event => setForm(old => ({ ...old, AREA_SQ_MTR: event.target.value, AREA_SQ_FT: updateSquareFeet(event.target.value) }))} type="number"/><Field label="Area sq.ft" name="AREA_SQ_FT" value={form.AREA_SQ_FT} onChange={changeField} type="number"/>
          <Field label="East" name="EAST" value={form.EAST} onChange={changeField}/><Field label="West" name="WEST" value={form.WEST} onChange={changeField}/><Field label="North" name="NORTH" value={form.NORTH} onChange={changeField}/><Field label="South" name="SOUTH" value={form.SOUTH} onChange={changeField}/><Field label="Rate" name="RATE" value={form.RATE} onChange={changeField} type="number"/>
          <div className="col-sm-6"><label className="form-label" htmlFor="plot-DP">DP (%)<span className="text-danger ms-1">*</span></label><select id="plot-DP" name="DP" className="form-select form-select-sm" value={form.DP} onChange={changeField} required><option value="">Select DP</option>{(form.DP && !['20','25','30'].includes(form.DP) && editing ? ['20','25','30',form.DP] : ['20','25','30']).map(value => <option key={value} value={value}>{value}%</option>)}</select></div>
          <Field label="Tenure" name="TENNURE" value={form.TENNURE} onChange={changeField}/><div className="col-sm-6"><label className="form-label" htmlFor="plot-FLAG">Status</label><select id="plot-FLAG" name="FLAG" className="form-select form-select-sm" value={form.FLAG} onChange={changeField}>{soldEdit ? <option value="Y">Sold</option> : <><option value="Y">Active</option><option value="N">Inactive</option></>}</select></div>
          <div className="col-sm-6"><label className="form-label" htmlFor="plot-TTYPE">RL Status</label><select id="plot-TTYPE" name="TTYPE" className="form-select form-select-sm" value={form.TTYPE} onChange={changeField}><option value="">No RL</option><option value="RL">RL</option></select></div>
          <div className="col-12 d-flex gap-2"><button className="btn btn-primary btn-sm flex-grow-1" type="submit" disabled={saving || loadingPlot || !!editError || (!!editTarget && !editing)}>{saving ? 'Saving...' : editing || editTarget ? 'Update Plot' : 'Add Plot'}</button><button className="btn btn-light btn-sm" type="button" onClick={() => { resetForm(); setNotice(''); }} disabled={saving}>Reset</button></div>
        </div></form></div></section></div>}
        <div className={canEdit ? 'col-12 col-xxl-8' : 'col-12'}><section className="card"><div className="card-header"><h5 className="card-title mb-0">Plot List</h5></div><div className="card-body">
          <div className="row g-2 mb-3">{filters.map(([type, label, key]) => <div className="col-6 col-md" key={type}><button type="button" className={`btn btn-sm w-100 ${activeFilter === type ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveFilter(type)}>{label} <span className="badge bg-light text-dark ms-1">{count(counts, key)}</span></button></div>)}</div>
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3"><label className="small d-flex align-items-center gap-2">Show <select className="form-select form-select-sm" value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>{[10,25,50,100].map(size => <option key={size}>{size}</option>)}</select> entries</label><div className="d-flex align-items-center gap-2 flex-wrap"><div className="btn-group btn-group-sm" role="group" aria-label="RL status filter">{[['','All Types'],['RL','RL'],['NO_RL','No RL']].map(([value,label]) => <button key={value} type="button" aria-pressed={rlFilter === value} className={`btn ${rlFilter === value ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => { setRlFilter(old => old === value ? '' : value); setPage(1); }}>{label}</button>)}</div><input className="form-control form-control-sm" style={{maxWidth:260}} type="search" aria-label="Search plots" placeholder="Search plots" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></div></div>
          <style>{`.plot-status-table tbody tr.plot-row-sold{--plot-tint:rgba(220,53,69,.065)}.plot-status-table tbody tr.plot-row-available{--plot-tint:rgba(25,135,84,.065)}.plot-status-table tbody tr.plot-row-cancelled{--plot-tint:rgba(217,119,6,.055)}.plot-status-table tbody tr.plot-row-token{--plot-tint:rgba(13,110,253,.055)}.plot-status-table tbody tr:is(.plot-row-sold,.plot-row-available,.plot-row-cancelled,.plot-row-token)>td{box-shadow:inset 0 0 0 9999px var(--plot-tint)}.plot-status-table tbody td{padding:.45rem .55rem}.plot-status-table .plot-action-cell{position:sticky;right:0;z-index:2;background:var(--bs-body-bg,#fff)!important}.plot-status-table thead .plot-action-cell{z-index:3}`}</style><div className="table-responsive"><table className="table table-bordered table-hover align-middle text-nowrap plot-status-table"><thead><tr>{columns.filter(([key]) => showSystemSrno || key !== 'SRNO').map(([key,label]) => <th key={key}><button className="btn btn-link btn-sm p-0 text-nowrap" type="button" onClick={() => setSort(current => ({key,desc:current.key === key ? !current.desc : false}))}>{label}{sort.key === key && <i className={`ms-1 ri-arrow-${sort.desc?'down':'up'}-s-line`}/>}</button></th>)}<th className="bg-body plot-action-cell">Action</th></tr></thead><tbody>{visible.length ? visible.map((row,index) => <tr className={plotRowClass(row.PLOT_STATUS)} key={`${row.SRNO}-${index}`} onMouseEnter={event => showBuyer(row,event)} onMouseLeave={() => setHoveredBuyer(null)}>{columns.filter(([key]) => showSystemSrno || key !== 'SRNO').map(([key]) => <td key={key}>{key === 'TTYPE' ? (isRL(row[key]) ? 'RL' : 'No RL') : key === 'PLOT_STATUS' ? <span className={`badge bg-${text(row[key]).trim().toLowerCase()==='available'?'success':text(row[key]).trim().toLowerCase()==='sold'?'danger':'warning'}-subtle text-${text(row[key]).trim().toLowerCase()==='available'?'success':text(row[key]).trim().toLowerCase()==='sold'?'danger':'warning'}`}>{row[key] || 'Cancelled'}</span> : text(row[key])}</td>)}<td className="bg-body plot-action-cell">{canEdit ? <button className="btn btn-soft-info btn-sm" type="button" onClick={() => editPlot(row.SRNO)} disabled={loadingPlot || saving}><i className="ri-pencil-fill me-1"/>Edit</button> : <span className="text-muted small">View only</span>}</td></tr>) : <tr><td colSpan={columns.filter(([key]) => showSystemSrno || key !== 'SRNO').length + 1} className="text-center py-4 text-muted">{loading ? 'Loading plots...' : 'No plots found'}</td></tr>}</tbody></table></div>
          {hoveredBuyer && <div className="alert alert-light border small" role="status">{hoveredBuyer.loading ? `Loading buyer details for plot ${hoveredBuyer.plotNo}...` : hoveredBuyer.missing ? 'Buyer details were not found.' : hoveredBuyer.error ? hoveredBuyer.error : hoveredBuyer.buyer ? `Sold plot ${hoveredBuyer.plotNo} · Customer: ${hoveredBuyer.buyer.customerName} · Code: ${hoveredBuyer.buyer.customerCode} · Mobile: ${hoveredBuyer.buyer.mobileNo} · Booking: ${hoveredBuyer.buyer.bookingDate} · Agreement: ${hoveredBuyer.buyer.agreementDate}` : ''}</div>}
          <div className="d-flex justify-content-between align-items-center mt-3"><span className="small text-muted">Showing {rows.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, rows.length)} of {rows.length} entries</span><div className="btn-group btn-group-sm"><button type="button" className="btn btn-light" onClick={() => setPage(current => Math.max(1,current-1))} disabled={page<=1}>Previous</button><button type="button" className="btn btn-light" disabled>{Math.min(page,pages)} / {pages}</button><button type="button" className="btn btn-light" onClick={() => setPage(current => Math.min(pages,current+1))} disabled={page>=pages}>Next</button></div></div>
        </div></section></div>
      </div>}
      {loading && <div className="text-muted small mt-2">Loading plot information...</div>}
    </>}
  </div></div>;
}
