import React, { useEffect, useRef, useState } from 'react';
import './company-selector.css';

export default function CompanySelector({ companies = [], selected = null, loading = false, error = '', onSelect, onRetry, compact = false }) {
  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const wrapper = useRef(null);
  const input = useRef(null);
  useEffect(() => {
    const handlePointer = e => { if (!wrapper.current?.contains(e.target)) setOpened(false); };
    const handleKey = e => { if (e.key === 'Escape') setOpened(false); };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('pointerdown', handlePointer); document.removeEventListener('keydown', handleKey); };
  }, []);
  useEffect(() => { if (opened) input.current?.focus(); }, [opened]);
  const filtered = companies.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()) || item.code.toLowerCase().includes(search.trim().toLowerCase()));
  const disabled = loading || busy;
  async function choose(item) {
    setOpened(false); setSearch('');
    if (disabled || item.code === selected?.code) return;
    setBusy(true);
    try { await onSelect?.(item); } finally { setBusy(false); }
  }
  return <div className={`sacchi-company-selector ${compact ? 'sacchi-company-selector-small' : ''}`} ref={wrapper}>
    <label className="form-label text-uppercase fw-semibold mb-1" htmlFor={compact ? 'sacchi-side-company' : 'sacchi-customizer-company'}>Company</label>
    {!compact && <div className="text-muted fs-12 mb-2">Choose company</div>}
    <button type="button" id={compact ? 'sacchi-side-company' : 'sacchi-customizer-company'} className="form-select form-select-sm sacchi-company-trigger" aria-expanded={opened} aria-haspopup="listbox" disabled={disabled} onClick={() => { setSearch(''); setOpened(open => !open); }}>
      <span className="text-truncate">{selected?.name || (loading ? 'Loading companies…' : 'Select Company')}</span>
    </button>
    {opened && <div className="sacchi-company-dropdown shadow-sm" role="listbox" aria-label="Companies">
      <input ref={input} className="form-control form-control-sm" type="search" autoComplete="off" placeholder="Search company..." value={search} onChange={e => setSearch(e.target.value)} aria-label="Search companies" />
      <div className="sacchi-company-options">
        {filtered.map(item => <button type="button" role="option" aria-selected={selected?.code === item.code} key={item.code} className={`sacchi-company-option ${selected?.code === item.code ? 'selected' : ''}`} onClick={() => choose(item)}>{item.name}</button>)}
        {!filtered.length && <div className="text-muted fs-12 p-2">No companies found</div>}
      </div>
    </div>}
    {error && <div className="text-danger fs-12 mt-2">{error} {onRetry && <button type="button" className="btn btn-link btn-sm p-0" onClick={onRetry}>Retry</button>}</div>}
    {!loading && !error && !companies.length && <small className="text-muted d-block mt-1">No available companies</small>}
  </div>;
}
