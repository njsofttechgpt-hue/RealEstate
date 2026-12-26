import React, { useEffect, useRef, useState } from 'react';
import { useToastState } from '../utils/toastState.js';
import { getDashboardPageData, getDashboardData, unpack } from '../services/sacchidanandApi.js';
import './sacchidanand-dashboard.css';
import { getPagePermission } from '../services/pagePermission.js';
import { localRouteForMenu, menuLeafItems } from '../services/menuRoutes.js';
import { Link } from 'react-router-dom';

let apexPromise;
function ensureApex() {
  if (window.ApexCharts) return Promise.resolve(window.ApexCharts);
  if (!apexPromise) apexPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/assets/libs/apexcharts/apexcharts.min.js';
    script.onload = () => window.ApexCharts ? resolve(window.ApexCharts) : reject(new Error('ApexCharts unavailable'));
    script.onerror = () => reject(new Error('Unable to load local ApexCharts library'));
    document.body.appendChild(script);
  });
  return apexPromise;
}
const money = value => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`;
const totalFor = (list, keyword) => (Array.isArray(list) ? list : []).filter(item => (item.name || '').toLowerCase().includes(keyword)).reduce((sum, item) => sum + (item.data || []).reduce((s, n) => s + (Number(n) || 0), 0), 0);
const normalize = value => { const v = unpack(value); return Array.isArray(v) ? v : Array.isArray(v?.data) ? v.data : []; };
function Select({ label, value, onChange, options, disabled }) {
  return <div className="col-12 col-md-4"><label className="form-label mb-1">{label}</label><select className="form-select" value={value} onChange={e => onChange(e.target.value)} disabled={disabled}>{options.map((x, i) => <option key={`${x.value}-${i}`} value={x.value}>{x.label}</option>)}</select></div>;
}
function renderBar(ApexCharts, element, data) {
  const series = Array.isArray(data.ChartData) ? data.ChartData : [];
  const colors = series.map((s, i) => /sale|sold/i.test(s.name || '') ? '#f7b84b' : ['#f06548', '#405189', '#0ab39c', '#299cdb'][i % 4]);
  const chart = new ApexCharts(element, { chart: { type: 'bar', height: 350, toolbar: { show: false }, fontFamily: 'Poppins, sans-serif' }, series,
    plotOptions: { bar: { columnWidth: '45%', borderRadius: 3 } }, dataLabels: { enabled: false },
    xaxis: { categories: Array.isArray(data.Months) ? data.Months : [] }, yaxis: { title: { text: 'Rs (Business)' } },
    grid: { borderColor: '#e9ebec' }, colors, legend: { position: 'bottom' },
    noData: { text: 'No chart data for these filters' } });
  chart.render(); return chart;
}
function renderPie(ApexCharts, element, data) {
  const series = (data.qtyData || []).map(v => Number(v) || 0);
  const chart = new ApexCharts(element, { chart: { type: 'pie', height: 360, fontFamily: 'Poppins, sans-serif' }, series,
    labels: data.Type || [], colors: ['#405189', '#0ab39c', '#f7b84b', '#f06548', '#299cdb'],
    legend: { position: 'bottom' }, dataLabels: { dropShadow: { enabled: false } },
    noData: { text: 'No plot data for these filters' } });
  chart.render(); return chart;
}

export default function SacchidanandDashboard({ companySelection, menuList = [], user = null }) {
  const barEl = useRef(null), pieEl = useRef(null), chartsRef = useRef([]);
  const company = companySelection?.selected?.code ?? '';
  const companyLabel = companySelection?.selected?.name || 'Select Company';
  const { canView } = getPagePermission(menuList, 4);
  const isAgent = String(user?.ttype || '').trim().toUpperCase() === 'AGENT';
  const [metaLoading, setMetaLoading] = useState(false), [metaError, setMetaError] = useToastState('', 'error');
  const companies = (companySelection?.companies || []).map(x => ({ value: x.code, label: x.name }));
  const [projects, setProjects] = useState([{ value: '0', label: 'All Project' }]);
  const [executives, setExecutives] = useState([{ value: '0', label: 'All Executive' }]);
  const links = menuLeafItems(menuList).map(item => ({ name: item.name, href: localRouteForMenu(item) })).filter(item => item.href && item.href !== '/');
  const [project, setProject] = useState('0'), [executive, setExecutive] = useState('0');
  const [period, setPeriod] = useState('CurrentYear'), [business, setBusiness] = useState(null), [plots, setPlots] = useState(null);
  const [loading, setLoading] = useState(true), [error, setError] = useToastState('', 'error');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    if (isAgent || !company || !canView) return () => controller.abort();
    setMetaLoading(true); setMetaError('');
    getDashboardPageData(company, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setProjects([{ value: '0', label: 'All Project' }, ...normalize(data.projects).map(p => ({ value: String(p.PROJECT_CODE), label: String(p.NAME || p.PROJECT_NAME || p.PROJECT_CODE) }))]);
      setExecutives([{ value: '0', label: 'All Executive' }, ...normalize(data.executives).filter(x => String(x.MEMB_CODE) !== '0').map(x => ({ value: String(x.MEMB_CODE), label: String(x.USERDTL || x.MEMB_NAME || x.MEMB_CODE) }))]);
    }).catch(e => { if (!controller.signal.aborted) setMetaError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setMetaLoading(false); });
    return () => controller.abort();
  }, [company, canView, refresh, isAgent]);
  useEffect(() => {
    const controller = new AbortController();
    setBusiness(null); setPlots(null); setError('');
    if (isAgent || !company || !canView) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    getDashboardData(company, project, executive, period, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setBusiness(data.business); setPlots(data.plots); } })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [project, executive, period, company, canView, refresh, isAgent]);

  useEffect(() => {
    chartsRef.current.forEach(chart => { try { chart.destroy(); } catch {} }); chartsRef.current = [];
    if (!business || !plots || !barEl.current || !pieEl.current) return;
    let cancelled = false;
    ensureApex().then(ApexCharts => {
      if (cancelled) return;
      chartsRef.current = [renderBar(ApexCharts, barEl.current, business), renderPie(ApexCharts, pieEl.current, plots)];
    }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; chartsRef.current.forEach(chart => { try { chart.destroy(); } catch {} }); chartsRef.current = []; };
  }, [business, plots]);

  async function selectCompany(next) {
    const choice = companySelection?.companies?.find(c => c.code === next);
    if (choice) await companySelection.onSelect(choice);
  }
  const series = business?.ChartData || [];
  const summary = [
    ['Chart Amount', money(series.reduce((sum, item) => sum + (item.data || []).reduce((n, value) => n + (Number(value) || 0), 0), 0)), 'text-primary'],
    ['Chart Series', String(series.length), 'text-warning'],
    ['Periods', String(business?.Months?.length || 0), 'text-success'],
    ['Plots', String((plots?.qtyData || []).reduce((sum, value) => sum + (Number(value) || 0), 0)), 'text-primary']
  ];
  return <div className="page-content sacchi-dashboard"><div className="container-fluid">
    <div className="row align-items-center mb-3"><div className="col"><h4 className="mb-0 fw-semibold">Sacchidanand Dashboard</h4><small className="text-muted">{companyLabel} </small></div><div className="col-auto"><img src="/sacchidanand/logo.png" className="sacchi-logo" alt="Sacchidanand Group" /></div></div>
    {!isAgent && <div className="card mb-3"><div className="card-body"><div className="row g-3">
      <Select label="Company" value={company} onChange={selectCompany} options={[{ value: "", label: "Select Company" }, ...companies]} disabled={companySelection?.loading} />
      <Select label="Project" value={project} onChange={setProject} options={projects} disabled={metaLoading || !canView} />
      <Select label="Executive" value={executive} onChange={setExecutive} options={executives} disabled={metaLoading || !canView} />
    </div></div></div>}
    {!canView && <div className="alert alert-warning">Dashboard is not permitted for the selected company.</div>}
    {metaError && <div className="alert alert-warning">{metaError}</div>}
    {error && <div className="alert alert-warning" role="alert">{error}<div className="small mt-1">Check backend connectivity and the API response format.</div></div>}
    {!isAgent && <div className="row g-3"><div className="col-xl-8"><div className="card h-100">
      <div className="card-header d-flex align-items-center justify-content-between flex-wrap gap-2"><h5 className="card-title mb-0">Business Chart ({companyLabel})</h5><div className="btn-group btn-group-sm" role="group" aria-label="Period filter">{[['All','All'],['Previous Year','PreviousYear'],['Current Year','CurrentYear']].map(([label, value]) => <button type="button" key={value} className={`btn ${period === value ? 'btn-primary' : 'btn-soft-primary'}`} onClick={() => setPeriod(value)}>{label}</button>)}</div></div>
      <div className="card-body"><div className="row mb-3 g-2">{summary.map(([label, value, cls]) => <div className="col-6 col-md-3 text-center" key={label}><div className={`fw-medium fs-12 ${cls}`}>{label}</div>{loading ? <span className="dashboard-skeleton dashboard-skeleton-value" aria-hidden="true"/> : <div className="fw-semibold">{value}</div>}</div>)}</div>{loading ? <div className="dashboard-chart-skeleton" role="status" aria-label="Loading dashboard charts"><div className="dashboard-chart-skeleton-bars" aria-hidden="true">{[52, 76, 44, 88, 64, 96, 58].map((height, index) => <span key={index} style={{ height: `${height}%` }}/>)}</div><span className="visually-hidden">Loading dashboard charts…</span></div> : <div ref={barEl} aria-label="Business amounts by period" />}</div>
    </div></div><div className="col-xl-4"><div className="card h-100"><div className="card-header"><h5 className="card-title mb-0">Plots Details Chart ({companyLabel})</h5></div><div className="card-body d-flex justify-content-center align-items-center">{loading ? <div className="dashboard-chart-skeleton dashboard-chart-skeleton-pie" role="status" aria-label="Loading plot chart"><span className="dashboard-pie-skeleton" aria-hidden="true"/><span className="visually-hidden">Loading plot chart…</span></div> : <div ref={pieEl} className="w-100" aria-label="Plots by status" />}</div></div></div></div>}
    {links.length > 0 && <div className="row mt-3 g-3">{links.map((link, idx) => <div className="col-6 col-md-4 col-xl-3" key={`${link.href}-${idx}`}><Link className="card sacchi-quick-link" to={link.href}><div className="card-body text-center fw-medium">{link.name || 'Open Page'}</div></Link></div>)}</div>}
    {!isAgent && <button className="btn btn-soft-primary btn-sm mt-3" disabled={loading || metaLoading || !canView} onClick={() => setRefresh(x => x + 1)}>Refresh Dashboard</button>}
  </div></div>;
}
