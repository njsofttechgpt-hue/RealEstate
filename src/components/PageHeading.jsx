import React from 'react';

export default function PageHeading({ title, subtitle, onRefresh, refreshing = false, actions = null }) {
  const refresh = onRefresh || (() => window.location.reload());
  return <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
    <div>
      <h4 className="fs-17 fw-semibold mb-1">{title}</h4>
      <p className="text-muted mb-0">{subtitle}</p>
    </div>
    <div className="d-flex align-items-center gap-2 flex-wrap">
      <button type="button" className="btn btn-soft-primary btn-sm" onClick={refresh} disabled={refreshing}>
        <i className="ri-refresh-line me-1" aria-hidden="true" />Refresh
      </button>
      {actions}
    </div>
  </div>;
}
