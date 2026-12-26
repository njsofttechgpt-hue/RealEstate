import React, { useEffect, useState } from 'react';

export const todayReportIso = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const reportDateToIso = value => {
  const input = String(value ?? '').trim();
  const match = input.match(/^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[/-](\d{1,2})[/-](\d{4}))$/);
  if (!match) return '';
  const year = Number(match[1] || match[6]);
  const month = Number(match[2] || match[5]);
  const day = Number(match[3] || match[4]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : '';
};

export const displayReportDate = value => {
  const iso = reportDateToIso(value);
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : String(value ?? '');
};

export function ReportDateField({ label, value, onChange, disabled = false }) {
  const [text, setText] = useState(displayReportDate(value));
  useEffect(() => { const displayed = displayReportDate(value); if (displayed) setText(displayed); }, [value]);

  function updateText(next) {
    setText(next);
    const parsed = reportDateToIso(next);
    onChange(parsed);
  }

  function updatePicker(next) {
    setText(displayReportDate(next));
    onChange(next);
  }

  return <div>
    <label className="form-label">{label}</label>
    <div className="input-group input-group-sm">
      <input aria-label={label} type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="DD/MM/YYYY" className="form-control" value={text} disabled={disabled} onChange={event => updateText(event.target.value)} onBlur={() => { const parsed = reportDateToIso(text); if (parsed) setText(displayReportDate(parsed)); }}/>
      <span className="input-group-text position-relative" title={`Choose ${label}`}>
        <i className="ri-calendar-line" aria-hidden="true"/>
        <input aria-label={`${label} calendar`} type="date" value={reportDateToIso(value)} disabled={disabled} onClick={event => { try { event.currentTarget.showPicker?.(); } catch {} }} onChange={event => updatePicker(event.target.value)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}/>
      </span>
    </div>
  </div>;
}
