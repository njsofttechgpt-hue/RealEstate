import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { localRouteForMenu } from '../services/menuRoutes.js';
import './sacchidanand-menu.css';
import CompanySelector from './CompanySelector.jsx';

const MAX_MAIN = 7;
const mainItemLimit = width => width <= 479 ? 2 : width <= 639 ? 3 : width <= 767 ? 4 : width <= 1023 ? 5 : width <= 1199 ? 6 : MAX_MAIN;
const validPath = value => typeof value === 'string' && /^\/(?!\/)[a-zA-Z0-9/_?&=.%#-]*$/.test(value);
const validIcon = value => /^ri-[a-z0-9-]+$/.test(value || '') ? value : 'ri-menu-line';
const isLogout = item => item?.url?.toLowerCase() === '/login/logout';
const isDashboard = item => item?.url?.toLowerCase() === '/admin/dashboard';
const itemChildren = item => Array.isArray(item?.submenuItems) ? item.submenuItems : [];
const itemKey = item => String(item?.id ?? item?.name ?? 'menu');

// Keep the API's ordering, IDs, icon names, URLs and permission-scoped children.
// Each leaf opens a local React route. Original MVC URLs are reference metadata only.
export default function HorizontalMenu({ layout = 'horizontal', menuList = [], onLogout, companySelection }) {
  const navigate = useNavigate();
  const location = useLocation();
  const items = useMemo(() => Array.isArray(menuList) ? menuList.filter(x => x && x.name) : [], [menuList]);
  const [expanded, setExpanded] = useState({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreFlyoutLeft, setMoreFlyoutLeft] = useState(false);
  const [smallFlyoutTop, setSmallFlyoutTop] = useState(8);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const isHorizontal = layout === 'horizontal';
  const visibleMainCount = mainItemLimit(viewportWidth);
  const main = isHorizontal ? items.slice(0, visibleMainCount) : items;
  const more = isHorizontal ? items.slice(visibleMainCount) : [];
  const toggle = key => setExpanded(prev => ({ ...prev, [key]: !prev[key] }));
  const show = key => setExpanded(prev => ({ ...prev, [key]: true }));
  const hide = key => setExpanded(prev => ({ ...prev, [key]: false }));

  useEffect(() => { setExpanded({}); setMoreOpen(false); setMoreFlyoutLeft(false); }, [layout, location.pathname]);
  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', updateViewportWidth);
    return () => window.removeEventListener('resize', updateViewportWidth);
  }, []);
  const activateMore = (e, key) => {
    const panel = e.currentTarget.closest('.vr03-more-dropdown');
    if (panel) setMoreFlyoutLeft(panel.getBoundingClientRect().right + 236 > window.innerWidth - 12);
    setExpanded({ [key]: true });
  };
  function follow(e, item) {
    e.preventDefault();
    if (isLogout(item)) { onLogout?.(); return; }
    const localPath = localRouteForMenu(item);
    if (localPath) { navigate(localPath); setMoreOpen(false); setExpanded({}); window.scrollTo({ top: 0, behavior: 'instant' }); }
    // Original MVC URLs are metadata only; never leave the React application.
  }
  const pathFor = item => localRouteForMenu(item) || '#';
  function submenu(item, key, extraClass = '') {
    const smallIconFlyout = !isHorizontal &&
      document.documentElement.getAttribute('data-sidebar-size') === 'sm' &&
      expanded[key];
    const flyoutStyle = smallIconFlyout ? {
      position: 'fixed',
      top: `${smallFlyoutTop}px`,
      left: 'var(--vz-vertical-menu-width-sm, 70px)',
      width: '220px',
      maxHeight: `calc(100vh - ${smallFlyoutTop}px - 8px)`,
      overflowY: 'auto',
      zIndex: 1090
    } : undefined;
    return <div id={`sacchi-sub-${key}`} className={`collapse menu-dropdown vr03-submenu ${smallIconFlyout ? 'vr03-small-sidebar-flyout' : ''} ${expanded[key] ? 'show' : ''} ${extraClass}`} style={flyoutStyle}>
      <ul className="nav nav-sm flex-column">
        {itemChildren(item).map(sub => <li className="nav-item" key={itemKey(sub)}>
          <a className="nav-link" href={pathFor(sub)} onClick={e => follow(e, sub)} title={sub.name}>
            <span>{sub.name}</span>
          </a>
        </li>)}
      </ul>
    </div>;
  }
  function navItem(item, inMore = false) {
    const key = itemKey(item);
    const children = itemChildren(item);
    const hasChildren = children.length > 0;
    const active = isDashboard(item) && (location.pathname === '/' || location.pathname === '/sacchidanand-dashboard');
    return <li className={`nav-item vr03-nav-item ${inMore ? 'vr03-overflow-item' : ''}`} key={key}
      onMouseEnter={e => {
        if (window.innerWidth < 1024) return;
        if (isHorizontal) {
          if (inMore) { if (hasChildren) activateMore(e, key); else setExpanded({}); }
          else if (hasChildren) show(key);
          return;
        }
        const sidebarSize = document.documentElement.getAttribute('data-sidebar-size');
        if (hasChildren && (sidebarSize === 'sm' || sidebarSize === 'sm-hover')) {
          if (sidebarSize === 'sm') {
            const rect = e.currentTarget.getBoundingClientRect();
            const desiredHeight = Math.min(children.length * 34 + 12, window.innerHeight - 16);
            setSmallFlyoutTop(Math.max(8, Math.min(rect.top, window.innerHeight - desiredHeight - 8)));
          }
          setExpanded({ [key]: true });
        }
      }}
      onMouseLeave={() => {
        if (window.innerWidth < 1024 || !hasChildren) return;
        if (isHorizontal && !inMore) hide(key);
        else if (!isHorizontal) {
          const sidebarSize = document.documentElement.getAttribute('data-sidebar-size');
          if (sidebarSize === 'sm' || sidebarSize === 'sm-hover') hide(key);
        }
      }}>
      {hasChildren
        ? <a href={`#sacchi-sub-${key}`} role="button" className={`nav-link menu-link ${expanded[key] ? 'active' : ''}`}
            aria-expanded={!!expanded[key]} aria-controls={`sacchi-sub-${key}`}
            onClick={e => { e.preventDefault(); toggle(key); }}>
            <i className={validIcon(item.icon)} />
            <span>{item.name}</span>
            <i className={`${inMore ? 'ri-arrow-right-s-line' : 'ri-arrow-down-s-line'} vr03-parent-caret`} aria-hidden="true" />
          </a>
        : <a className={`nav-link menu-link ${active ? 'active' : ''}`} href={pathFor(item)} onClick={e => follow(e, item)}>
            <i className={validIcon(item.icon)} />
            <span>{item.name}</span>
          </a>}
      {hasChildren && submenu(item, key, inMore ? 'vr03-nested-submenu' : '')}
    </li>;
  }

  return <div className="app-menu navbar-menu vr03-sacchi-menu">
    <div className="navbar-brand-box">
      <a href="/" className="logo logo-dark" onClick={e => { e.preventDefault(); navigate('/'); }}>
        <span className="logo-sm"><img src="/sacchidanand/logo.png" alt="Sacchidanand" height="30" /></span>
        <span className="logo-lg"><img src="/sacchidanand/logo.png" alt="Sacchidanand" height="47" /></span>
      </a>
      <a href="/" className="logo logo-light" onClick={e => { e.preventDefault(); navigate('/'); }}>
        <span className="logo-sm"><img src="/sacchidanand/logo.png" alt="Sacchidanand" height="30" /></span>
        <span className="logo-lg"><img src="/sacchidanand/logo.png" alt="Sacchidanand" height="47" /></span>
      </a>
      <button type="button" className="btn btn-sm p-0 fs-20 header-item float-end btn-vertical-sm-hover" id="vertical-hover"><i className="ri-record-circle-line" /></button>
    </div>
    <div id="scrollbar"><div className="container-fluid"><div id="two-column-menu" />
      {!isHorizontal && <CompanySelector compact {...companySelection} />}
      <ul className="navbar-nav" id="navbar-nav">
        {!isHorizontal && <li className="menu-title"><span>Menu</span></li>}
        {main.map(item => navItem(item))}
        {more.length > 0 && <li className="nav-item vr03-more" onMouseEnter={() => { if (window.innerWidth >= 1024) setMoreOpen(true); }} onMouseLeave={() => { if (window.innerWidth >= 1024) { setMoreOpen(false); setExpanded({}); } }}>
          <a href="#sacchi-more-menu" role="button" className={`nav-link menu-link ${moreOpen ? 'active' : ''}`}
            aria-expanded={moreOpen} aria-controls="sacchi-more-menu"
            onClick={e => { e.preventDefault(); setMoreOpen(open => !open); }}>
            <i className="ri-briefcase-2-line" /><span>More</span><i className="ri-arrow-down-s-line vr03-parent-caret" aria-hidden="true" />
          </a>
          <div id="sacchi-more-menu" className={`collapse menu-dropdown vr03-submenu vr03-more-dropdown vr05-more-dropdown ${moreFlyoutLeft ? 'vr05-flyout-left' : ''} ${moreOpen ? 'show' : ''}`}>
            <ul className="nav nav-sm flex-column">{more.map(item => navItem(item, true))}</ul>
          </div>
        </li>}
      </ul>
    </div></div>
    <div className="sidebar-background" />
  </div>;
}
