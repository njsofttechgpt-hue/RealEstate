import React, { useCallback, useEffect, useMemo, useState } from 'react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { showToast } from '../components/ToastNotifications.jsx';
import { getPagePermission } from '../services/pagePermission.js';
import { changePlotHoldStatus, getPlotHoldPageData, getPlotHoldProjectData } from '../services/sacchidanandApi.js';
import { confirmAction } from '../utils/confirmation.js';
import { useToastState } from '../utils/toastState.js';
import { exportBranded } from './reportExports.js';
import './plotdetails.css';
import PageHeading from '../components/PageHeading.jsx';

export const menuId = 61;
const text = value => value == null ? '' : String(value);
const truthy = value => value === true || ['1', 'y', 'yes', 'true'].includes(text(value).trim().toLowerCase());
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const number = value => {
  const parsed = Number(text(value).replace(/[,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const formatNumber = value => number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const compareValue = (leftValue, rightValue, key) => {
  const left = text(leftValue).trim();
  const right = text(rightValue).trim();
  if (!left || !right) return left.localeCompare(right);
  if (key === 'TDATE') {
    const dateNumber = value => {
      const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
      return match ? Number(`${match[3]}${match[2].padStart(2, '0')}${match[1].padStart(2, '0')}`) : NaN;
    };
    const leftDate = dateNumber(left);
    const rightDate = dateNumber(right);
    if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) return leftDate - rightDate;
  }
  const leftNumber = Number(left.replace(/[,\s]/g, ''));
  const rightNumber = Number(right.replace(/[,\s]/g, ''));
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
};
const filters = [
  { key: 'TOTAL_PLOTS', label: 'All', count: 'TOTAL_PLOTS' },
  { key: 'AVALIBLE', label: 'Available', count: 'AVALIBLE' },
  { key: 'SOLD', label: 'Sold', count: 'SOLD' },
  { key: 'HOLD', label: 'Hold', count: 'HOLD' },
  { key: 'TOKEN', label: 'Token', count: 'TOKEN' },
  { key: 'CANCELLED', label: 'Cancelled', count: 'CANCELLED' }
];
const columns = [
  ['SRNOXT', 'Sr No'], ['TDATE', 'Date'], ['PROJECT_NAME', 'Project'], ['PLOT_NO', 'Plot No'],
  ['MEASUREMENT', 'Measure'], ['AREA_SQ_MTR', 'Area sq.mtr'], ['AREA_SQ_FT', 'Area sq.ft'],
  ['RATE', 'Rate'], ['DP', 'DP (%)'], ['TENNURE', 'Tenure'], ['PLOT_STATUS', 'Status']
];

export default function PlotholdcontrolpanelPage({ menuList = [] }) {
  const cpCode = '0';
  const permission = getPagePermission(menuList, menuId);
  const pageTitle = permission.name || 'Plot Hold Control Panel';
  const [projects, setProjects] = useState([]);
  const [projectCode, setProjectCode] = useState('');
  const [projectCompanyCode, setProjectCompanyCode] = useState('');
  const [activeType, setActiveType] = useState('TOTAL_PLOTS');
  const [project, setProject] = useState(null);
  const [counts, setCounts] = useState({});
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: '', desc: false });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [changingPlot, setChangingPlot] = useState('');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const [, setNotice] = useToastState('', 'success');
  const showError = useCallback(message => setError(message), [setError]);
  useEffect(() => {
    if (!permission.canView) showToast('warning', 'You do not have permission to view Plot Hold Control Panel in any company.');
  }, [permission.canView]);

  useEffect(() => {
    setProjects([]);
    setProjectCode('');
    setProjectCompanyCode('');
    setProject(null);
    setCounts({});
    setRows([]);
    setLoadingProjects(false);
    setLoadingRows(false);
    setActiveType('TOTAL_PLOTS');
    setSearch('');
    setError('');
    if (!cpCode || !permission.canView) return undefined;
    const controller = new AbortController();
    setLoadingProjects(true);
    getPlotHoldPageData(cpCode, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      const list = data?.projects;
      if (!Array.isArray(list)) throw new Error('Project list response is invalid.');
      setProjects(list.map(normalize));
    }).catch(requestError => {
      if (!controller.signal.aborted) showError(requestError.message || 'Unable to load projects.');
    }).finally(() => { if (!controller.signal.aborted) setLoadingProjects(false); });
    return () => controller.abort();
  }, [cpCode, permission.canView, showError]);

  const loadProjectData = useCallback(async (signal, selectedProject = projectCode, selectedCompany = projectCompanyCode, selectedType = activeType) => {
    if (!selectedCompany || !selectedProject || !permission.canView) return;
    setLoadingRows(true);
    setError('');
    try {
      const data = await getPlotHoldProjectData(selectedCompany, selectedProject, selectedType, signal);
      if (signal?.aborted) return;
      if (!Array.isArray(data?.project) || !Array.isArray(data?.counts) || !Array.isArray(data?.rows))
        throw new Error('Plot details response is invalid.');
      setProject(normalize(data.project[0] || {}));
      setCounts(normalize(data.counts[0] || {}));
      setRows(data.rows.map(normalize));
    } catch (requestError) {
      if (!signal?.aborted) {
        setProject(null);
        setCounts({});
        setRows([]);
        showError(requestError.message || 'Unable to load plot details.');
      }
    } finally {
      if (!signal?.aborted) setLoadingRows(false);
    }
  }, [projectCode, projectCompanyCode, activeType, permission.canView, showError]);

  useEffect(() => {
    if (!projectCode || !projectCompanyCode || !permission.canView) {
      setProject(null);
      setCounts({});
      setRows([]);
      return undefined;
    }
    const controller = new AbortController();
    loadProjectData(controller.signal);
    return () => controller.abort();
  }, [projectCode, projectCompanyCode, activeType, permission.canView, loadProjectData]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = query ? rows.filter(row => columns.some(([key]) => text(row[key]).toLowerCase().includes(query))) : rows;
    if (!sort.key) return filtered;
    return [...filtered].sort((left, right) => {
      const comparison = compareValue(left[sort.key], right[sort.key], sort.key);
      return sort.desc ? -comparison : comparison;
    });
  }, [rows, search, sort]);
  const size = pageSize === 'All' ? Math.max(1, filteredRows.length) : pageSize;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / size));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((currentPage - 1) * size, currentPage * size);
  const pageNumbers = Array.from({ length: Math.min(5, pageCount) }, (_, index) => Math.max(1, Math.min(currentPage - 2, pageCount - 4)) + index);
  const totals = useMemo(() => Object.fromEntries(['AREA_SQ_MTR', 'AREA_SQ_FT'].map(key => [
    key,
    filteredRows.reduce((sum, row) => sum + number(row[key]), 0)
  ])), [filteredRows]);
  const projectOptions = projects.map(row => ({
    value: `${text(row.COMPANY_CODE)}|${text(row.PROJECT_CODE)}`,
    label: `${text(row.NAME || row.PROJECT_NAME)} [${text(row.PROJECT_CODE)}] · Company ${text(row.COMPANY_CODE)}`
  })).filter(option => option.value !== '|');

  async function changeHold(row) {
    if (!permission.canEdit || changingPlot) return;
    const status = text(row.PLOT_STATUS).trim().toLowerCase();
    const nextStatus = status === 'hold' ? 'UnHold' : status === 'active' ? 'Hold' : '';
    if (!nextStatus) return;
    const action = nextStatus === 'Hold' ? 'hold this plot' : 'unhold this plot';
    if (!await confirmAction(`Are you sure you want to ${action}?`, { confirmButtonText: 'Yes, confirm' })) return;
    const srno = text(row.SRNO);
    setChangingPlot(srno);
    setError('');
    try {
      const result = await changePlotHoldStatus(projectCompanyCode, projectCode, srno, nextStatus);
      setNotice(result?.message || 'Status updated successfully.');
      await loadProjectData();
    } catch (requestError) {
      showError(requestError.message || 'Plot status could not be updated.');
    } finally {
      setChangingPlot('');
    }
  }

  async function exportReport(kind) {
    if (!filteredRows.length) return showError('There are no plot records to export.');
    const companyName = `Company ${projectCompanyCode}`;
    const header = columns.map(([, label]) => label);
    const records = filteredRows.map(row => columns.map(([key]) => text(row[key])));
    setExporting(true);
    setError('');
    try {
      await exportBranded(kind, {
        company: companyName,
        title: 'Plot Hold Details',
        filters: `${text(project?.NAME || project?.PROJECT_NAME)} [${projectCode}] · ${filters.find(item => item.key === activeType)?.label || 'All'}`,
        headers: header,
        records
      });
    } catch (exportError) {
      showError(exportError.message || 'Unable to export plot details.');
    } finally {
      setExporting(false);
    }
  }

  function selectType(type) {
    if (activeType === type) return;
    setActiveType(type);
    setSearch('');
    setPage(1);
  }

  return <div className="page-content"><div className="container-fluid">
    <PageHeading title={pageTitle} subtitle="Review plot availability and hold or unhold active plots." onRefresh={() => loadProjectData()} refreshing={loadingRows || exporting}/>
    {permission.canView && <>
      <div className="card mb-2"><div className="card-body py-2"><div className="row g-2 align-items-center">
        <div className="col-12 col-lg-4"><SearchableSelect id="plot-hold-project" label="Select Project" options={projectOptions} value={projectCompanyCode && projectCode ? `${projectCompanyCode}|${projectCode}` : ''} onChange={value => { const [company, selectedProject] = value.split('|'); setProjectCompanyCode(company); setProjectCode(selectedProject); setSearch(''); setPage(1); setError(''); }} placeholder={loadingProjects ? 'Loading projects…' : 'Select project'} disabled={loadingProjects}/>
          {!loadingProjects && !projects.length && !error && <div className="small text-muted mt-1">No projects are available in your authorized companies.</div>}
        </div>
        {[['Total Plots', project?.PLOTS_QTY], ['Mauja', project?.MAUJA], ['Khasara', project?.KHASARA], ['Taluka / District', [project?.TALUKA, project?.DISTRICT].filter(Boolean).join(', ')]].map(([label, value]) => <div className="col-6 col-lg-2" key={label}><div className="small text-muted">{label}</div>{loadingRows ? <span className="plot-skeleton plot-skeleton-summary" aria-hidden="true"/> : <strong className="text-success text-break">{projectCode ? text(value) || '---' : '---'}</strong>}</div>)}
      </div></div></div>

      <div className="card"><div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2"><h5 className="card-title mb-0"><i className="ri-file-list-3-line me-2 text-primary"/>Plot List <small className="text-muted fw-normal">({filteredRows.length} records)</small></h5><div className="d-flex flex-wrap gap-2">{[['Copy','ri-file-copy-line','secondary'],['Excel','ri-file-excel-2-line','success'],['PDF','ri-file-pdf-2-line','danger'],['Export CSV','ri-file-download-line','primary'],['Print','ri-printer-line','info']].map(([kind,icon,color]) => <button type="button" key={kind} className={`btn btn-sm btn-soft-${color}`} disabled={exporting || loadingRows || !filteredRows.length} onClick={() => exportReport(kind)}><i className={`${icon} me-1`}/>{exporting ? 'Preparing…' : kind}</button>)}</div></div><div className="card-body">
        <div className="d-flex flex-wrap align-items-center gap-1 mb-2">{filters.map(item => <button type="button" key={item.key} aria-pressed={activeType === item.key} className={`btn btn-sm ${activeType === item.key ? 'btn-primary' : 'btn-outline-primary'}`} disabled={!projectCode || loadingRows} onClick={() => selectType(item.key)}>{item.label} <span className="ms-1">{number(counts[item.count])}</span></button>)}</div>
        <div className="d-flex align-items-center flex-wrap gap-2 mb-2"><div className="search-box" style={{width:250,maxWidth:'100%'}}><input id="plot-hold-search" type="search" aria-label="Search table" className="form-control form-control-sm" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} disabled={!projectCode} placeholder="Search table..."/><i className="ri-search-line search-icon"/></div><label className="small text-muted d-flex align-items-center gap-2" htmlFor="plot-hold-page-size">Rows per page <select id="plot-hold-page-size" className="form-select form-select-sm w-auto" value={pageSize} onChange={event => { setPageSize(event.target.value === 'All' ? 'All' : Number(event.target.value)); setPage(1); }}>{[10,25,50,100,'All'].map(value => <option key={value} value={value}>{value}</option>)}</select></label><span className="small text-muted ms-auto">Showing {filteredRows.length ? (currentPage - 1) * size + 1 : 0}–{Math.min(currentPage * size, filteredRows.length)} of {filteredRows.length} entries</span></div>
        <div className="table-responsive"><table className="table table-bordered table-striped table-hover table-sm align-middle text-nowrap mb-0" style={{ minWidth: 1150 }}><thead className="table-light"><tr>{columns.map(([key, label]) => <th key={key} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}><button type="button" className="btn btn-link btn-sm p-0 text-nowrap text-body fw-semibold text-decoration-none" onClick={() => { setSort(current => ({ key, desc: current.key === key ? !current.desc : false })); setPage(1); }}>{label}<i className={`ms-1 ${sort.key === key ? `ri-arrow-${sort.desc ? 'down' : 'up'}-s-line` : 'ri-arrow-up-down-line text-muted'}`}/></button></th>)}<th>Action</th></tr></thead><tbody>
          {loadingRows && Array.from({ length: 5 }, (_, rowIndex) => <tr key={`loading-${rowIndex}`} aria-hidden="true">{columns.map(([key]) => <td key={key}><span className={`plot-skeleton plot-skeleton-cell ${key === 'PLOT_STATUS' ? 'plot-skeleton-status' : ''}`}/></td>)}<td><span className="plot-skeleton plot-skeleton-action"/></td></tr>)}
          {!loadingRows && !projectCode && <tr><td colSpan={12} className="text-center text-muted py-4">Select a project to view plot details.</td></tr>}
          {!loadingRows && projectCode && !filteredRows.length && <tr><td colSpan={12} className="text-center text-muted py-4">{rows.length ? 'No plots match your search.' : 'No plots found for this status.'}</td></tr>}
          {!loadingRows && visibleRows.map((row, index) => {
            const status = text(row.PLOT_STATUS).trim();
            const normalizedStatus = status.toLowerCase();
            const isHold = normalizedStatus === 'hold';
            const canChange = normalizedStatus === 'active' || isHold;
            const badgeClass = normalizedStatus === 'available' || normalizedStatus === 'active' ? 'bg-success-subtle text-success' : isHold ? 'bg-warning-subtle text-warning' : normalizedStatus === 'token' ? 'bg-info-subtle text-info' : 'bg-danger-subtle text-danger';
            const rowClass = isHold ? 'table-warning' : normalizedStatus === 'sold' ? 'table-danger' : normalizedStatus === 'token' ? 'table-info' : normalizedStatus === 'active' || normalizedStatus === 'available' ? 'table-success' : '';
            return <tr className={rowClass} key={text(row.SRNO) || `${text(row.PLOT_NO)}-${index}`}><td>{text(row.SRNOXT)}</td><td>{text(row.TDATE)}</td><td>{text(row.PROJECT_NAME)}</td><td>{text(row.PLOT_NO)}</td><td>{text(row.MEASUREMENT)}</td><td className="text-end">{formatNumber(row.AREA_SQ_MTR)}</td><td className="text-end">{formatNumber(row.AREA_SQ_FT)}</td><td className="text-end">{formatNumber(row.RATE)}</td><td className="text-end">{text(row.DP)}</td><td className="text-end">{text(row.TENNURE)}</td><td><span className={`badge ${badgeClass}`}>{status || 'Cancelled'}</span></td><td>{canChange && permission.canEdit && truthy(row.CAN_EDIT) ? <button type="button" className={`btn btn-sm ${isHold ? 'btn-warning' : 'btn-soft-danger'}`} disabled={Boolean(changingPlot)} onClick={() => changeHold(row)}>
<i className={`${isHold ? 'ri-lock-unlock-line' : 'ri-lock-line'} me-1`}/>{changingPlot === text(row.SRNO) ? 'Please wait…' : isHold ? 'UnHold' : 'Hold'}</button> : <span className="text-muted">—</span>}</td></tr>;
          })}
        </tbody>{!loadingRows && filteredRows.length > 0 && <tfoot className="table-light fw-semibold"><tr>{columns.map(([key], index) => <td key={key} className={['AREA_SQ_MTR','AREA_SQ_FT'].includes(key) ? 'text-end' : undefined}>{index === 0 ? 'Total' : key === 'AREA_SQ_MTR' || key === 'AREA_SQ_FT' ? formatNumber(totals[key]) : ''}</td>)}<td/></tr></tfoot>}</table></div>
        {projectCode && filteredRows.some(row => !truthy(row.CAN_EDIT)) && <small className="text-muted d-block mt-2">Some selected-company plots are view-only for your account.</small>}
        <nav className="d-flex justify-content-end mt-3" aria-label="Plot pagination"><div className="d-flex flex-wrap gap-1">{[['First',1,currentPage===1],['Prev',currentPage-1,currentPage===1],...pageNumbers.map(value=>[value,value,false]),['Next',currentPage+1,currentPage===pageCount],['Last',pageCount,currentPage===pageCount]].map(([label,target,disabled])=><button key={label} type="button" className={`btn btn-sm ${label===currentPage?'btn-primary':'btn-light border'}`} aria-current={label===currentPage?'page':undefined} disabled={disabled||loadingRows} onClick={()=>setPage(target)}>{label}</button>)}</div></nav>
      </div></div>
    </>}
  </div></div>;
}
