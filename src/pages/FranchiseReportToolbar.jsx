import React from 'react';

export default function FranchiseReportToolbar({ title, count, searchValue, onSearch, searchLabel = 'Search report', placeholder = 'Search report...', children }) {
  return <div className="card-header d-flex align-items-center flex-wrap gap-2">
    <h5 className="card-title mb-0">{title} <span className="text-muted fs-12 fw-normal">({count})</span></h5>
    <input type="search" className="form-control form-control-sm" style={{ width: 260, maxWidth: '100%' }} aria-label={searchLabel} placeholder={placeholder} value={searchValue} onChange={event => onSearch(event.target.value)} />
    <div className="d-flex gap-1 flex-wrap ms-auto">{children}</div>
  </div>;
}
