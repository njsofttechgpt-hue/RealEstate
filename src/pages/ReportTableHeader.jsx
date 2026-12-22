import React from 'react';

export default function ReportTableHeader({ label, sortKey, sort, onSort, className = '' }) {
  const active = sort.key === sortKey;
  const direction = active ? sort.direction : '';
  return <th className={`text-nowrap ${className}`.trim()} aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button className="btn btn-link p-0 text-reset text-decoration-none fw-semibold" type="button" onClick={() => onSort(sortKey)}>
      {label}<i className={`ri-arrow-${direction === 'asc' ? 'up' : direction === 'desc' ? 'down' : 'up-down'}-line ms-1`} aria-hidden="true" />
      <span className="visually-hidden">{active ? `sorted ${direction === 'asc' ? 'ascending' : 'descending'}` : 'sort'}</span>
    </button>
  </th>;
}
