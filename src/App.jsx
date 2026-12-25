import React, { Suspense, useEffect, useMemo } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout.jsx';
import manifest from './pages/manifest.json';
import SacchidanandLogin from './pages/SacchidanandLogin.jsx';
import HomePage from './homepage/HomePage.jsx';
import { appLogout, clearCompanyDisplayDetailsCache, getCompanyDisplayDetails, getUserCompaniesDetails, setJwtToken } from './services/sacchidanandApi.js';
import { allowedMenuItem, getPagePermission, resolvePageSlug } from './services/menuRoutes.js';
import { getCompanyMenu, visibleMenus } from './utils/menuAccess.js';
import { confirmAction } from './utils/confirmation.js';
import TemporaryMenuPage from './pages/TemporaryMenuPage.jsx';

const pageModules = import.meta.glob('./pages/*.jsx');
const DEFAULT_PAGE = 'sacchidanand-dashboard';
const COMPANY_DETAILS_CACHE_KEY = 'sacchi-selected-company-details-v1';
const AUTH_PROFILE_KEY = 'sacchi-admin-profile';
const AUTH_TOKEN_KEY = 'sacchi-admin-token';
const AUTH_EXPIRY_KEY = 'sacchi-admin-expires-at';
const LAST_ACTIVITY_KEY = 'sacchi-admin-last-activity';
const AUTH_LOGOUT_KEY = 'sacchi-admin-logout';
const INACTIVITY_TIMEOUT = 60 * 60 * 1000;
function viewOnlyMenus(items) {
  return items.map(item => ({ ...item, canEdit: 'N', canDelete: 'N', submenuItems: viewOnlyMenus(item.submenuItems || []) }));
}
function getAllCompanyMenuPermission(companyMenus, menuId) {
  let canView = false, canEdit = false;
  function visit(items) {
    for (const item of items || []) {
      if (Number(item.id ?? item.Id) === menuId && String(item.canView ?? item.CanView).toUpperCase() === 'Y') {
        canView = true;
        canEdit ||= String(item.canEdit ?? item.CanEdit).toUpperCase() === 'Y';
      }
      visit(item.submenuItems ?? item.SubmenuItems);
    }
  }
  Object.values(companyMenus || {}).forEach(visit);
  return { canView, canEdit };
}
function clearStoredAuth() {
  [AUTH_PROFILE_KEY, AUTH_TOKEN_KEY, AUTH_EXPIRY_KEY, LAST_ACTIVITY_KEY].forEach(key => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
}
function readStoredAuthValue(key) {
  const sharedValue = localStorage.getItem(key);
  if (sharedValue !== null) return sharedValue;
  const legacyValue = sessionStorage.getItem(key);
  if (legacyValue !== null) {
    localStorage.setItem(key, legacyValue);
    sessionStorage.removeItem(key);
  }
  return legacyValue;
}
function restoreAuthSession() {
  try {
    const profile = JSON.parse(readStoredAuthValue(AUTH_PROFILE_KEY) || 'null');
    const token = readStoredAuthValue(AUTH_TOKEN_KEY);
    const expiresAt = Number(readStoredAuthValue(AUTH_EXPIRY_KEY));
    const lastActivity = Number(readStoredAuthValue(LAST_ACTIVITY_KEY));
    const now = Date.now();
    if (!profile?.uname || !token || !Number.isFinite(expiresAt) || expiresAt <= now ||
        !Number.isFinite(lastActivity) || lastActivity > now || now - lastActivity >= INACTIVITY_TIMEOUT) {
      clearStoredAuth();
      setJwtToken(null);
      return null;
    }
    setJwtToken(token);
    return profile;
  } catch {
    clearStoredAuth();
    setJwtToken(null);
    return null;
  }
}
function readCompanyDetailsCache(user, code) {
  try {
    const entry = JSON.parse(localStorage.getItem(COMPANY_DETAILS_CACHE_KEY) || 'null');
    if (entry?.version !== 1 || entry.user !== user || String(entry.code) !== String(code) ||
        String(entry.details?.CPCODE) !== String(code)) return null;
    return entry.details;
  } catch {
    localStorage.removeItem(COMPANY_DETAILS_CACHE_KEY);
    return null;
  }
}
function mergeCompanyDetails(company, details) {
  if (!company || !details) return company;
  return {
    ...company,
    ...details,
    code: String(details.CPCODE ?? company.code),
    shortName: String(details.NAME ?? company.shortName ?? ''),
    fullName: String(details.FULL_NAME ?? company.fullName ?? ''),
    address: String(details.Address ?? company.address ?? ''),
    logo: String(details.LOGO ?? company.logo ?? ''),
    companyDetails: details
  };
}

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
        if (url.endsWith('/sweetalert2.min.js') && window.Swal?.fire) continue;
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
  const [auth, setAuth] = React.useState(restoreAuthSession);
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
      if (oldUser && oldUser !== auth.uname) {
        localStorage.removeItem(COMPANY_DETAILS_CACHE_KEY);
        clearCompanyDisplayDetailsCache();
      }
      const savedCode = oldUser === auth.uname ? localStorage.getItem('SelectedCpCode') : null;
      const chosen = options.find(x => x.code === savedCode) || options.find(x => x.code === auth.defaultCompanyCode) || options[0] || null;
      const cachedDetails = chosen ? readCompanyDetailsCache(auth.uname, chosen.code) : null;
      setSelectedCompany(mergeCompanyDetails(chosen, cachedDetails));
      if (chosen) {
        localStorage.setItem('SelectedCpCode', chosen.code);
        localStorage.setItem('SelectedCpName', chosen.name);
        localStorage.setItem('SelectedCpUser', auth.uname);
      } else {
        localStorage.removeItem('SelectedCpCode');
        localStorage.removeItem('SelectedCpName');
        localStorage.removeItem('SelectedCpUser');
        localStorage.removeItem(COMPANY_DETAILS_CACHE_KEY);
      }
    }).catch(e => { if (!controller.signal.aborted) { setCompanies([]); setCompaniesError(e.message); } })
      .finally(() => { if (!controller.signal.aborted) setCompaniesLoading(false); });
    return () => controller.abort();
  }, [auth?.uname, companyReload]);
  useEffect(() => {
    const code = selectedCompany?.code;
    if (!auth?.uname || code == null || String(code).trim() === '' || String(code) === '0') return;
    const cachedDetails = readCompanyDetailsCache(auth.uname, code);
    if (cachedDetails) {
      setSelectedCompany(current => current?.code === code ? mergeCompanyDetails(current, cachedDetails) : current);
      return;
    }
    let active = true;
    getCompanyDisplayDetails(code).then(data => {
      if (!active) return;
      const raw = data?.companyDetails ?? data?.CompanyDetails;
      const details = Array.isArray(raw) ? raw[0] : raw;
      if (!details || String(details.CPCODE) !== String(code)) throw new Error('Company details did not match the selected company.');
      const safeDetails = Object.fromEntries(['CPCODE', 'NAME', 'FULL_NAME', 'Address', 'LOGO'].filter(key => details[key] != null).map(key => [key, String(details[key])]));
      localStorage.setItem(COMPANY_DETAILS_CACHE_KEY, JSON.stringify({ version: 1, user: auth.uname, code: String(code), details: safeDetails }));
      setSelectedCompany(current => current?.code === code ? mergeCompanyDetails(current, safeDetails) : current);
      window.dispatchEvent(new CustomEvent('sacchi-company-details-updated', { detail: safeDetails }));
    }).catch(error => {
      if (active && error?.name !== 'AbortError') setCompaniesError(error.message || 'Unable to load selected company details.');
    });
    return () => { active = false; };
  }, [auth?.uname, selectedCompany?.code]);
  async function selectCompany(item) {
    const chosen = companies.find(x => x.code === item.code);
    if (!chosen) return false;
    if (selectedCompany?.code === chosen.code) return true;
    const confirmed = await confirmAction(`Are you sure to change company to ${chosen.name}?`, { title: 'Change company?', confirmButtonText: 'Yes, change' });
    if (!confirmed) return false;
    // UI selection only. Old MVC /Admin/changeCompnay signs an MVC cookie, not a JWT.
    localStorage.setItem('SelectedCpCode', chosen.code);
    localStorage.setItem('SelectedCpName', chosen.name);
    localStorage.setItem('SelectedCpUser', auth.uname);
    localStorage.removeItem(COMPANY_DETAILS_CACHE_KEY);
    clearCompanyDisplayDetailsCache();
    setSelectedCompany(chosen);
    setCompaniesError('');
    window.dispatchEvent(new CustomEvent('sacchi-company-changed', { detail: chosen }));
    return true;
  }
  const companySelection = { companies, selected: selectedCompany, loading: companiesLoading, error: companiesError, onSelect: selectCompany, onRetry: () => setCompanyReload(x => x + 1) };
  function completeLogin(profile) {
    const { token, expiresAt, ...userProfile } = profile;
    const safeProfile = { uname: userProfile.uname, name: userProfile.name, ttype: userProfile.ttype, menuList: userProfile.menuList || [], companyMenus: userProfile.companyMenus, defaultCompanyCode: userProfile.defaultCompanyCode, jwtRequired: Boolean(userProfile.jwtRequired) };
    try {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      localStorage.setItem(AUTH_EXPIRY_KEY, String(expiresAt));
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
      localStorage.setItem(AUTH_PROFILE_KEY, JSON.stringify(safeProfile));
    } catch (error) {
      clearStoredAuth();
      setJwtToken(null);
      throw error;
    }
    setAuth(safeProfile);
    setCompanies([]); setSelectedCompany(null);
    const requestedPath = `${location.pathname}${location.search}${location.hash}`;
    navigate(slug === 'login' || slug === 'logout' ? '/' : requestedPath, { replace: true });
  }
  async function completeLogout(broadcast = true) {
    try { await appLogout(); }
    finally {
      clearStoredAuth();
      if (broadcast) localStorage.setItem(AUTH_LOGOUT_KEY, `${Date.now()}-${Math.random()}`);
      localStorage.removeItem(COMPANY_DETAILS_CACHE_KEY);
      localStorage.removeItem('SelectedCpCode');
      localStorage.removeItem('SelectedCpName');
      localStorage.removeItem('SelectedCpUser');
      clearCompanyDisplayDetailsCache();
      setCompanies([]); setSelectedCompany(null); setCompaniesError('');
      setJwtToken(null);
      setAuth(null);
      navigate('/login', { replace: true });
    }
  }
  useEffect(() => {
    function onAuthStorage(event) {
      if (event.key === AUTH_LOGOUT_KEY) {
        void completeLogout(false);
      } else if (event.key === AUTH_PROFILE_KEY && event.newValue) {
        const sharedAuth = restoreAuthSession();
        if (sharedAuth) setAuth(sharedAuth);
      }
    }
    window.addEventListener('storage', onAuthStorage);
    return () => window.removeEventListener('storage', onAuthStorage);
  }, [navigate]);
  const [layout, setLayout] = React.useState(() => {
    try { return localStorage.getItem('vr01-layout') === 'vertical' ? 'vertical' : 'horizontal'; }
    catch { return 'horizontal'; }
  });
  const requestedSlug = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, '')) || DEFAULT_PAGE;
  const slug = resolvePageSlug(requestedSlug);
  const meta = manifest[slug];
  const Page = useMemo(() => {
    const loader = pageModules[`./pages/${slug}.jsx`] || pageModules[`./pages/${slug}App.jsx`];
    return loader ? React.lazy(loader) : null;
  }, [slug]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-layout', layout);
    root.setAttribute('data-layout-position', 'fixed');
    if (layout === 'vertical') {
      root.setAttribute('data-sidebar-size', localStorage.getItem('vr01-sidebar-size') || 'lg');
      root.setAttribute('data-sidebar', localStorage.getItem('velzon-theme') === 'dark' ? 'dark' : 'light');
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
    function applyTheme(theme) {
      root.setAttribute('data-bs-theme', theme);
      if (root.getAttribute('data-layout') === 'vertical') {
        root.setAttribute('data-sidebar', theme === 'dark' ? 'dark' : 'light');
      }
    }
    function syncCustomizer() {
      const settings = document.getElementById('theme-settings-offcanvas');
      if (!settings) return;
      settings.querySelectorAll('input[type="radio"][name^="data-"]').forEach(input => {
        const selectedValue = root.getAttribute(input.name);
        if (selectedValue !== null) input.checked = input.value === selectedValue;
      });
      const pageTopbarToggle = document.getElementById('customizer-page-topbar');
      if (pageTopbarToggle) pageTopbarToggle.checked = localStorage.getItem('vr01-page-topbar') !== 'hidden';
    }
    function onCustomizerOpen(event) {
      if (event.target?.id === 'theme-settings-offcanvas') syncCustomizer();
    }
    root.setAttribute('data-layout-position', 'fixed');
    applyTheme(localStorage.getItem('velzon-theme') === 'dark' ? 'dark' : 'light');
    const pageTopbarVisible = localStorage.getItem('vr01-page-topbar') !== 'hidden';
    if (pageTopbarVisible) root.removeAttribute('data-page-topbar');
    else root.setAttribute('data-page-topbar', 'hidden');
    syncCustomizer();
    function onClick(e) {
      if (e.target.closest?.('.light-dark-mode')) {
        e.preventDefault();
        const theme = root.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(theme);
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
        applyTheme('light');
        root.setAttribute('data-layout-width', 'fluid');
        root.setAttribute('data-topbar', 'light');
        root.removeAttribute('data-page-topbar');
        localStorage.removeItem('vr01-page-topbar');
        const pageTopbarToggle = document.getElementById('customizer-page-topbar');
        if (pageTopbarToggle) pageTopbarToggle.checked = true;
        localStorage.removeItem('velzon-theme');
        localStorage.setItem('vr01-sidebar-size', 'lg');
        root.setAttribute('data-sidebar-size', 'lg');
      }
      if (!e.target.closest?.('.app-search')) document.getElementById('search-dropdown')?.classList.remove('show');
    }
    function onChange(e) {
      const el = e.target;
      if (el.matches?.('#customizer-page-topbar')) {
        const visible = el.checked;
        if (visible) root.removeAttribute('data-page-topbar');
        else root.setAttribute('data-page-topbar', 'hidden');
        localStorage.setItem('vr01-page-topbar', visible ? 'visible' : 'hidden');
        return;
      }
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
        if (el.name === 'data-bs-theme') {
          applyTheme(el.value);
          localStorage.setItem('velzon-theme', el.value);
        } else {
          root.setAttribute(el.name, el.value);
          if (el.name === 'data-sidebar-size') localStorage.setItem('vr01-sidebar-size', el.value);
        }
      }
    }
    function onSearch(e) {
      if (e.target.id !== 'search-options') return;
      document.getElementById('search-dropdown')?.classList.toggle('show', !!e.target.value.trim());
    }
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onSearch);
    document.addEventListener('show.bs.offcanvas', onCustomizerOpen);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('change', onChange);
      document.removeEventListener('input', onSearch);
      document.removeEventListener('show.bs.offcanvas', onCustomizerOpen);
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
    function expired() { void completeLogout(); }
    window.addEventListener('sacchi-session-expired', expired);
    return () => window.removeEventListener('sacchi-session-expired', expired);
  }, [navigate]);
  useEffect(() => {
    if (!auth) return;
    let lastActivityAt = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    let timer;
    function checkSession() {
      const sharedActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
      if (Number.isFinite(sharedActivity) && sharedActivity <= Date.now()) lastActivityAt = Math.max(lastActivityAt, sharedActivity);
      const sharedToken = localStorage.getItem(AUTH_TOKEN_KEY);
      const expiresAt = Number(localStorage.getItem(AUTH_EXPIRY_KEY));
      if (!sharedToken || !Number.isFinite(expiresAt)) {
        void completeLogout(false);
        return;
      }
      const deadline = Math.min(lastActivityAt + INACTIVITY_TIMEOUT, expiresAt);
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        void completeLogout();
        return;
      }
      timer = window.setTimeout(checkSession, remaining);
    }
    function onActivity() {
      const now = Date.now();
      lastActivityAt = now;
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
      window.clearTimeout(timer);
      checkSession();
    }
    function onStorage(event) {
      if (event.key === LAST_ACTIVITY_KEY) {
        window.clearTimeout(timer);
        checkSession();
      }
    }
    function onFocus() {
      window.clearTimeout(timer);
      checkSession();
    }
    const activityEvents = ['pointerdown', 'keydown', 'mousemove', 'scroll', 'touchstart', 'input', 'change'];
    activityEvents.forEach(eventName => document.addEventListener(eventName, onActivity, true));
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    checkSession();
    return () => {
      window.clearTimeout(timer);
      activityEvents.forEach(eventName => document.removeEventListener(eventName, onActivity, true));
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [auth?.uname]);
  const selectedMenu = visibleMenus(getCompanyMenu(auth, selectedCompany?.code));
  const menuList = selectedCompany?.code === '0' ? viewOnlyMenus(selectedMenu) : selectedMenu;
  const plotHoldPermission = getAllCompanyMenuPermission(auth?.companyMenus, 61);
  const sendSmsWhatsAppPermission = getAllCompanyMenuPermission(auth?.companyMenus, 63);
  const registrationPages = ['executiveregisterlist', 'customerregisterlist', 'tokenreceiptreport'];
  const allCompanyRegistrationPermission = registrationPages.includes(slug) ? getPagePermission(auth?.companyMenus && Object.values(auth.companyMenus), slug) : null;
  const allCompanyPlotHold = slug === 'plotholdcontrolpanel' && plotHoldPermission.canView;
  const allCompanySendSmsWhatsApp = slug === 'sendsmswhatsaap' && sendSmsWhatsAppPermission.canView;
  const pageMenuList = slug === 'plotholdcontrolpanel'
    ? [{ id: 61, name: 'Plot Hold Control Panel', page: 'plotholdcontrolpanel', canView: plotHoldPermission.canView ? 'Y' : 'N', canEdit: plotHoldPermission.canEdit ? 'Y' : 'N', canDelete: 'N', submenuItems: [] }]
    : slug === 'sendsmswhatsaap'
      ? [{ id: 63, name: 'Send SMS/Whatsaap', page: 'sendsmswhatsaap', canView: sendSmsWhatsAppPermission.canView ? 'Y' : 'N', canEdit: sendSmsWhatsAppPermission.canEdit ? 'Y' : 'N', canDelete: 'N', submenuItems: [] }]
      : allCompanyRegistrationPermission
        ? [{ id: 0, name: slug, page: slug, canView: allCompanyRegistrationPermission.canView ? 'Y' : 'N', canEdit: allCompanyRegistrationPermission.canEdit ? 'Y' : 'N', canDelete: 'N', submenuItems: [] }]
        : ['transaction', 'transfertransaction', 'customerstatement', 'followupcustomerdetails', 'customerentrymodify'].includes(slug) && selectedCompany?.code === '0' ? selectedMenu : menuList;
  const activeUser = auth ? { ...auth, menuList } : null;
  if (!auth) return location.pathname === '/' ? <HomePage /> : <SacchidanandLogin onSuccess={completeLogin} />;
  if (slug === 'logout') return <div className="page-content p-5">Signing out...</div>;
  if (slug === 'login') return <Navigate to="/" replace />;
  // Menu IDs from AppLogin determine which generated React pages may appear.
  // Actual API authorization still belongs to the ASP.NET Core backend.
  const allCompanyFranchiseDetails = slug === 'franchisecustomerdetails' && selectedCompany?.code === '0';
  if (meta?.sacchidanandMenuId && !allowedMenuItem(menuList, meta.sacchidanandMenuId) && !allCompanyFranchiseDetails && !allCompanyPlotHold && !allCompanySendSmsWhatsApp)
    return <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}><div className="page-content"><div className="container-fluid"><div className="alert alert-warning">This page is not included in your login menu permissions.</div></div></div></MainLayout>;
  const unknownMenu = /^menu\/\d+$/.test(slug) ? allowedMenuItem(menuList, Number(slug.split('/')[1])) : null;
  if (!meta && unknownMenu) return <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}><TemporaryMenuPage menuId={unknownMenu.id} fallbackItem={unknownMenu} /></MainLayout>;
  if (!meta || !Page) return <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}><div className="page-content"><div className="container-fluid"><h3>Page not found</h3><p>That React route does not exist in the provided template.</p></div></div></MainLayout>;
  // Effects are inside Suspense to ensure chart/plugin scripts execute only after the page DOM exists.
  const content = <Suspense fallback={<div className="page-content p-5">Loading page...</div>}><Page key={`${slug}:${selectedCompany?.code || ''}`} companySelection={companySelection} menuList={pageMenuList} user={activeUser} /><PageEffects slug={slug} /></Suspense>;
  return meta.special ? content : <MainLayout layout={layout} user={activeUser} onLogout={completeLogout} companySelection={companySelection}>{content}</MainLayout>;
}
