import React, { useEffect, useRef, useState } from 'react';
import './searchable-select.css';

export default function SearchableSelect({ id, label, options = [], value = '', onChange, placeholder = 'Select...', searchPlaceholder, disabled = false, required = false }) {
  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState('');
  const wrapper = useRef(null);
  const input = useRef(null);
  const selected = options.find(option => String(option.value) === String(value));
  const filtered = options.filter(option => String(option.label).toLowerCase().includes(search.trim().toLowerCase()));

  useEffect(() => {
    const handlePointer = event => {
      if (!wrapper.current?.contains(event.target)) setOpened(false);
    };
    const handleKey = event => {
      if (event.key === 'Escape') setOpened(false);
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (opened) input.current?.focus();
  }, [opened]);

  function choose(option) {
    onChange(option.value);
    setOpened(false);
    setSearch('');
  }

  return <div className="sacchi-searchable-select" ref={wrapper}>
    <label className="form-label" htmlFor={id}>{label}{required && <span className="text-danger ms-1">*</span>}</label>
    <button type="button" id={id} className="form-select form-select-sm sacchi-searchable-select-trigger" aria-haspopup="listbox" aria-expanded={opened} aria-required={required} disabled={disabled} onClick={() => { setSearch(''); setOpened(open => !open); }}>
      <span className={selected ? '' : 'text-muted'}>{selected?.label || placeholder}</span>
    </button>
    {opened && <div className="sacchi-searchable-select-menu shadow-sm" role="listbox" aria-label={`${label} options`}>
      <input ref={input} className="form-control form-control-sm" type="search" autoComplete="off" placeholder={searchPlaceholder || `Search ${label.replace(/\*$/, '')}...`} value={search} onChange={event => setSearch(event.target.value)} aria-label={`Search ${label.replace(/\*$/, '')}`} />
      <div className="sacchi-searchable-select-options">
        {filtered.map(option => <button type="button" role="option" aria-selected={String(option.value) === String(value)} key={option.value} className={`sacchi-searchable-select-option${String(option.value) === String(value) ? ' selected' : ''}`} onClick={() => choose(option)}>{option.label}</button>)}
        {!filtered.length && <div className="text-muted fs-12 p-2">No options found</div>}
      </div>
    </div>}
  </div>;
}
