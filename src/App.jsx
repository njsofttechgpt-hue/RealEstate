import React, { Suspense, useEffect, useMemo } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout.jsx';
import manifest from './pages/manifest.json';
import SacchidanandLogin from './pages/SacchidanandLogin.jsx';
import { appLogout, getUserCompaniesDetails, setJwtToken } from './services/sacchidanandApi.js';
import { allowedMenuItem, resolvePageSlug } from './services/menuRoutes.js';
import { getCompanyMenu, visibleMenus } from './utils/menuAccess.js';
import TemporaryMenuPage from './pages/TemporaryMenuPage.jsx';

const pageModules = import.meta.glob('./pages/*.jsx');
const DEFAULT_PAGE = 'sacchidanand-dashboard';

function PageEffects({ slug }) {
  const meta = manifest[slug];
  useEffect(() => {
    if (!meta) return;
    document.title = meta.title;
    const sheets = meta.css.map(url => {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = url;
      document.head.appendChild(link);
      return link;
    });
    let cancelled = false;
    const scripts = [];
    async function loadScripts() {
      for (const url of meta.js) {
        if (cancelled) return;
        await new Promise(resolve => {
          const script = document.createElement('script');
          script.src = url; script.async = false;
          script.onload = resolve; script.onerror = resolve;
          scripts.push(script); document.body.appendChild(script);
        });
      }
      if (!cancelled && window.feather) window.feather.replace();
    }
    loadScripts();
    return () => {
      cancelled = true;
      sheets.forEach(x => x.remove());
      scripts.forEach(x => x.remove());
      if (slug === 'layouts-horizontal') window.onresize = null;
    };
  }, [slug]);
  return null;
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [auth, setAuth] = React.useState(null); // A reload requires login because the JWT is memory-only.
  const [companies, setCompanies] = React.useState([]);
  const [selectedCompany, setSelectedCompany] = React.useState(null);
  const [companiesLoading, setCompaniesLoading] = React.useState(false);
  const [companiesError, setCompaniesError] = React.useState('');
  const [companyReload, setCompanyReload] = React.useState(0);
  useEffect(() => {
    const menuList = visibleMenus(getCompanyMenu(auth, selectedCompany?.code));
  const activeUser = auth ? { ...auth, menuList } : null;
  if (!auth) return;
    const controller = new AbortController();
    setCompaniesLoading(true); setCompaniesError('');
    getUserCompaniesDetails(controller.signal).then(options => {
      if (controller.signal.aborted) return;
      setCompanies(options);
      const oldUser = localStorage.getItem('SelectedCpUser');
      const savedCode = oldUser === auth.uname ? localStorage.getItem('SelectedCpCode') : null;
      const saved = options.find(x => x.code === savedCode);
      setSelectedCompany(saved || options.find(x => x.code === auth.defaultCompanyCode) || options[0] || null);
      if (!saved) {
        localStorage.removeItem('SelectedCpCode');
        localStorage.removeItem('SelectedCpName');
        localStorage.removeItem('SelectedCpUser');
      }
    }).catch(e => { if (!controller.signal.aborted) { setCompanies([]); setCompaniesError(e.message); } })
      .finally(() => { if (!controller.signal.aborted) setCompaniesLoading(false); });
    return () => controller.abort();
  }, [auth?.uname, companyReload]);
  async function selectCompany(item) {
    const chosen = companies.find(x => x.code === item.code);
    if (!chosen) return false;
    if (selectedCompany?.code === chosen.code) return true;
    let confirmed;
    if (window.Swal?.fire) {
      const result = await window.Swal.fire({ title: 'Change company?', text: chosen.name, icon: 'question', showCancelButton: true, confirmButtonText: 'Yes, I am sure!' });
      confirmed = result.isConfirmed;
    } else confirmed = window.confirm(`Are you sure to change company to ${chosen.name}?`);
    if (!confirmed) return false;
    // UI selection only. Old MVC /Admin/changeCompnay signs an MVC cookie, not a JWT.
    localStorage.setItem('SelectedCpCode', chosen.code);
    localStorage.setItem('SelectedCpName', chosen.name);
    localStorage.setItem('SelectedCpUser', auth.uname);
    setSelectedCompany(chosen);
    window.dispatchEvent(new CustomEvent('sacchi-company-changed', { detail: chosen }));
    return true;
  }
  const companySelection = { companies, selected: selectedCompany, loading: companiesLoading, error: companiesError, onSelect: selectCompany, onRetry: () => setCompanyReload(x => x + 1) };
  function completeLogin(profile) {
    // Store only non-secret UI profile data; the server keeps the HttpOnly cookies.
    const safeProfile = { uname: profile.uname, name: profile.name, ttype: profile.ttype, menuList: profile.menuList || [], companyMenus: profile.companyMenus, defaultCompanyCode: profile.defaultCompanyCode, jwtRequired: Boolean(profile.jwtRequired) };
    sessionStorage.setItem('sacchi-admin-profile', JSON.stringify(safeProfile));
    setAuth(safeProfile);
    setCompanies([]); setSelectedCompany(null);
    navigate('/', { replace: true });
  }
  async function completeLogout() {
    await appLogout();
    // Always clear React's menu and in-memory token, even if a legacy MVC logout redirect fails.
    sessionStorage.removeItem('sacchi-admin-profile');
    // Remember the non-secret company choice for this same user; never persist the JWT.
    setCompanies([]); setSelectedCompany(null); setCompaniesError('');
    setJwtToken(null);
    setAuth(null);
    navigate('/login', { replace: true });
  }
  const [layout, setLayout] = React.useState(() => {
    try { return localStorage.getItem('vr01-layout') === 'vertical' ? 'vertical' : 'horizontal'; }
    catch { return 'horizontal'; }
  });
  const requestedSlug = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, '')) || DEFAULT_PAGE;
  const slug = resolvePageSlug(requestedSlug);
  const meta = manifest[slug];
  const Page = useMemo(() => {
    const loader = pageModules[`./pages/${slug}.jsx`];
    return loader ? React.lazy(loader) : null;
  }, [slug]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-layout', layout);
    root.setAttribute('data-layout-position', 'fixed');
    if (layout === 'vertical') {
      root.setAttribute('data-sidebar-size', localStorage.getItem('vr01-sidebar-size') || 'lg');
      if (!root.getAttribute('data-sidebar')) root.setAttribute('data-sidebar', 'light');
    } else {
      root.removeAttribute('data-layout-style');
    }
    localStorage.setItem('vr01-layout', layout);
    document.body.classList.remove('react-nav-open', 'menu');
    document.querySelector('.hamburger-icon')?.classList.remove('open');
    const radio = document.querySelector(`#theme-settings-offcanvas input[name="data-layout"][value="${layout}"]`);
    if (radio) radio.checked = true;
  }, [layout]);

  useEffect(() => {
    // All default HTML-page links become React Router links without full reloads.
    function onPageLink(e) {
      const a = e.target.closest?.('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === '_blank') return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      const linkedSlug = href.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
      if (!manifest[resolvePageSlug(linkedSlug)]) return;
      e.preventDefault();
      navigate(href);
      window.scrollTo({ top: 0 });
    }
    document.addEventListener('click', onPageLink);
    return () => document.removeEventListener('click', onPageLink);
  }, [navigate]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-layout-position', 'fixed');
    root.setAttribute('data-bs-theme', localStorage.getItem('velzon-theme') === 'dark' ? 'dark' : 'light');
    function onClick(e) {
      if (e.target.closest?.('.light-dark-mode')) {
        e.preventDefault();
        const theme = root.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-bs-theme', theme);
        localStorage.setItem('velzon-theme', theme);
      }
      if (e.target.closest?.('[data-toggle="fullscreen"]')) {
        e.preventDefault();
        if (document.fullscreenElement) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.();
      }
      if (e.target.closest?.('#topnav-hamburger-icon')) {
        if (root.getAttribute('data-layout') === 'vertical' && window.innerWidth >= 1024) {
          const size = root.getAttribute('data-sidebar-size') === 'sm' ? 'lg' : 'sm';
          root.setAttribute('data-sidebar-size', size);
          localStorage.setItem('vr01-sidebar-size', size);
        } else {
          const open = document.body.classList.toggle('menu');
          document.body.classList.toggle('react-nav-open', open);
          document.querySelector('.hamburger-icon')?.classList.toggle('open', open);
        }
      }
      if (e.target.closest?.('.vertical-overlay')) {
        document.body.classList.remove('menu', 'react-nav-open');
        document.querySelector('.hamburger-icon')?.classList.remove('open');
      }
      if (e.target.closest?.('#reset-layout')) {
        setLayout('horizontal');
        root.setAttribute('data-bs-theme', 'light');
        root.setAttribute('data-layout-width', 'fluid');
        root.setAttribute('data-topbar', 'light');
        localStorage.removeItem('velzon-theme');
        localStorage.setItem('vr01-sidebar-size', 'lg');
        root.setAttribute('data-sidebar-size', 'lg');
      }
      if (!e.target.closest?.('.app-search')) document.getElementById('search-dropdown')?.classList.remove('show');
    }
    function onChange(e) {
      const el = e.target;
      if (el.matches?.('#theme-settings-offcanvas input[name^="data-"]') && el.checked) {
        // Only the purchased horizontal and vertical layouts are implemented in VR01.
        if (el.name === 'data-layout') {
          if (el.value === 'horizontal' || el.value === 'vertical') setLayout(el.value);
          else {
            const radio = document.querySelector(`#theme-settings-offcanvas input[name="data-layout"][value="${root.getAttribute('data-layout')}"]`);
            if (radio) radio.checked = true;
          }
          return;
        }
        root.setAttribute(el.name, el.value);
        if (el.name === 'data-bs-theme') localStorage.setItem('velzon-theme', el.value);
      }
    }
    function onSearch(e) {
      if (e.target.id !== 'search-options') return;
      document.getElementById('search-dropdown')?.classList.toggle('show', !!e.target.value.trim());
    }
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onSearch);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('change', onChange);
      document.removeEventListener('input', onSearch);
    };
  }, []);

  useEffect(() => { document.body.classList.remove('react-nav-open', 'menu'); }, [location.pathname]);
  useEffect(() => {
    if (auth && slug === 'logout') void completeLogout();
  }, [auth, slug]);
  useEffect(() => {
    const memberEdit = /^admin\/createmember\/(\d+)$/i.exec(requestedSlug);
    const searchParams = new URLSearchParams(location.search);
    const queryMemberId = slug === 'createexecutive' ? searchParams.get('id') : null;
    if (requestedSlug !== slug || queryMemberId) {
      const memberCode = memberEdit?.[1] || queryMemberId;
      if (queryMemberId) searchParams.delete('id');
      const target = slug === DEFAULT_PAGE ? '/' : `/${slug}`;
      const query = searchParams.toString();
      navigate(`${target}${query ? `?${query}` : ''}${location.hash}`, {
        replace: true,
        state: memberCode ? { ...location.state, memberCode } : location.state
      });
    }
  }, [requestedSlug, slug, location.search, location.hash, location.state, navigate]);
  useEffect(() => {
    function expired() { sessionStorage.removeItem('sacchi-admin-profile'); setJwtToken(null); setAuth(null); navigate('/login', { replace: true }); }
    window.addEventListener('sacchi-session-expired', expired);
    return () => window.removeEventListener('sacchi-session-expired', expired);
  }, [navigate]);
  const menuList = visibleMenus(getCompanyMenu(auth, selectedCompany?.code));
  const activeUser = auth ? { ...auth, menuList } : null;
  if (!auth) return <SacchidanandLogin onSuccess={completeLogin} />;
  if (slug === 'logout') return <div className="page-content p-5">Signing out...</div>;
  if (slug === 'login') return <Navigate to="/" replace />;
  // Menu IDs from AppLogin determine which generated React pages may appear.
  // Actual API authorization still belongs to the ASP.NET Core backend.
  if (meta?.sacchidanandMenuId && !allowedMenuItem(menuList, meta.sacchidanandMenuId))
    return <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}><div className="page-content"><div className="container-fluid"><div className="alert alert-warning">This page is not included in your login menu permissions.</div></div></div></MainLayout>;
  const unknownMenu = /^menu\/\d+$/.test(slug) ? allowedMenuItem(menuList, Number(slug.split('/')[1])) : null;
  if (!meta && unknownMenu) return <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}><TemporaryMenuPage menuId={unknownMenu.id} fallbackItem={unknownMenu} /></MainLayout>;
  if (!meta || !Page) return <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}><div className="page-content"><div className="container-fluid"><h3>Page not found</h3><p>That React route does not exist in the provided template.</p></div></div></MainLayout>;
  // Effects are inside Suspense to ensure chart/plugin scripts execute only after the page DOM exists.
  const content = <Suspense fallback={<div className="page-content p-5">Loading page...</div>}><Page key={`${slug}:${selectedCompany?.code || ''}`} companySelection={companySelection} menuList={menuList} /><PageEffects slug={slug} /></Suspense>;
  return meta.special ? content : <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}>{content}</MainLayout>;
}
