import React from 'react';
import { useNavigate } from 'react-router-dom';
import { menuPageById } from '../services/menuRoutes.js';
import './sacchidanand-placeholder.css';

/** Shared temporary page body. Individual menu files define their own menu ID. */
export default function TemporaryMenuPage({ menuId, fallbackItem }) {
  const navigate = useNavigate();
  const meta = menuPageById.get(Number(menuId)) || fallbackItem || {};
  const title = fallbackItem?.name || meta.name || 'New Menu Page';
  const icon = fallbackItem?.icon || meta.icon || 'ri-file-list-3-line';
  const originalUrl = meta.mvcUrl || fallbackItem?.url || '';
  const filename = meta.slug ? `${meta.slug}.jsx` : 'Dynamic placeholder';
  return <div className="page-content"><div className="container-fluid">
    <div className="row align-items-center mb-3">
      <div className="col-sm-8"><h4 className="fs-17 fw-semibold mb-1">{title}</h4><p className="text-muted mb-0 fs-12">Sacchidanand · React frontend</p></div>
      <div className="col-sm-4"><nav aria-label="breadcrumb" className="d-flex justify-content-sm-end mt-2 mt-sm-0"><button type="button" className="btn btn-link btn-sm text-decoration-none p-0" onClick={() => navigate('/')}>Dashboard</button><span className="text-muted mx-2">/</span><span className="text-muted fs-12">{title}</span></nav></div>
    </div>
    <div className="card border-0 shadow-sm sacchi-placeholder">
      <div className="card-header bg-transparent d-flex align-items-center gap-2 py-3"><i className={`${/^ri-[a-z0-9-]+$/.test(icon) ? icon : 'ri-file-list-3-line'} fs-20 text-primary`} /><h5 className="card-title mb-0 fs-15">{title}</h5><span className="badge bg-primary-subtle text-primary ms-auto">UI Placeholder</span></div>
      <div className="card-body py-4">
        <div className="sacchi-placeholder-mark mb-3"><i className="ri-layout-2-line" /></div>
        <h5 className="mb-2">Page created and ready for integration</h5>
        <p className="text-muted fs-13 mb-4">This is a temporary React page. Forms, API calls, and database-connected content will be added when this module is developed.</p>
        <div className="row g-3 text-start">
          <div className="col-12 col-md-4"><div className="sacchi-placeholder-detail"><small>Menu ID</small><strong>{menuId}</strong></div></div>
          <div className="col-12 col-md-4"><div className="sacchi-placeholder-detail"><small>React component</small><strong>{filename}</strong></div></div>
          <div className="col-12 col-md-4"><div className="sacchi-placeholder-detail"><small>Original MVC action (reference)</small><strong className="text-break">{originalUrl || '—'}</strong></div></div>
        </div>
      </div>
    </div>
  </div></div>;
}
