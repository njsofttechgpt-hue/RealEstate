import React from 'react';

export const franchiseSheetCss = `
.fr-report-sheet{position:relative;isolation:isolate;background:#fff;color:#222;font:12px Arial,sans-serif}
.fr-report-sheet .fr-report-header{width:100%;border-collapse:collapse;margin:0 0 5px;table-layout:fixed}
.fr-report-sheet .fr-report-header td{border:1px solid #aaa;padding:2px 5px!important;line-height:1.2!important;vertical-align:middle}
.fr-report-sheet .fr-report-header .fr-company{font-size:20px;font-weight:700;line-height:1.1;text-align:center;padding:2px 5px!important}
.fr-report-sheet .fr-report-header .fr-address{font-size:12px;font-weight:400;line-height:1.2;white-space:pre-line;margin:0}
.fr-report-sheet .fr-report-header .fr-report-title{text-align:center;font-weight:700}
.fr-report-sheet .fr-report-header .fr-details{text-align:left}
.fr-report-sheet .fr-report-table{width:100%;border-collapse:collapse;position:relative;z-index:1;background:transparent}
.fr-report-sheet .fr-report-table th,.fr-report-sheet .fr-report-table td{border:1px solid #aaa;padding:4px 5px!important;line-height:1.2;vertical-align:middle;background:transparent}
.fr-report-sheet .fr-report-table thead th{background:rgba(232,237,243,.65);font-size:11px}
.fr-report-sheet .fr-report-table tfoot td{font-weight:700;background:rgba(232,237,243,.5)}
.fr-report-sheet .fr-watermark{position:absolute;display:flex;align-items:center;justify-content:center;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.fr-report-sheet .fr-watermark span{display:block;transform:rotate(-30deg);font:bold clamp(25px,5vw,58px) Arial,sans-serif;color:rgba(64,81,137,.10);white-space:nowrap;text-align:center}
.fr-report-sheet .fr-report-table tbody tr:nth-of-type(even) td{background:rgba(244,246,249,.25)}
@page{size:A4 landscape;margin:9mm}
@media print{
 body{margin:0!important;background:#fff!important}
 .fr-report-sheet{font-size:10px;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 .fr-report-sheet .fr-report-header .fr-company{font-size:18px}
 .fr-report-sheet .fr-report-table th,.fr-report-sheet .fr-report-table td{padding:2px 4px!important}
 .fr-report-sheet .fr-watermark{position:fixed;inset:0;overflow:visible}
 .fr-report-sheet .fr-watermark span{font-size:52px}
 .fr-report-sheet .fr-report-table thead{display:table-header-group}
 .fr-report-sheet .fr-report-table tr{break-inside:avoid}
 .fr-report-sheet .fr-report-table thead th{background:rgba(232,237,243,.55)}
}
`;

export function FranchiseSheet({ companyName, companyAddress, title, franchiseName, contact, username, watermark, children }) {
  const address = String(companyAddress || '').replace(/<br\s*\/?>/gi, '\n');
  return <div className="fr-report-sheet">
    <style>{franchiseSheetCss}</style>
    <div className="fr-watermark" aria-hidden="true"><span>{watermark || companyName || 'Franchise Report'}</span></div>
    <table className="fr-report-header"><tbody>
      <tr><td colSpan={2} className="fr-company">{companyName || 'Company Name'}{address && <div className="fr-address">{address}</div>}</td></tr>
      <tr><td colSpan={2} className="fr-report-title">{title}</td></tr>
      {franchiseName != null && <tr><td colSpan={2} className="fr-details">Franchise Name: <strong>{franchiseName || '—'}</strong></td></tr>}
      {(contact != null || username != null) && <tr>
        <td width="50%">Contact No.: <strong>{contact || '—'}</strong></td>
        <td width="50%">Username: <strong>{username || '—'}</strong></td>
      </tr>}
    </tbody></table>
    {children}
  </div>;
}

export function printFranchiseSheet(node, title) {
  if (!node) throw new Error('Report is not available to print.');
  const popup = window.open('', '_blank', 'width=1100,height=800');
  if (!popup) throw new Error('Allow pop-ups to print the report.');
  const clone = node.cloneNode(true);
  // Only use markup already escaped by React.
  const safeTitle = String(title || 'Franchise Report').replace(/[&<>"']/g, '');
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>${franchiseSheetCss}</style></head><body>${clone.outerHTML}</body></html>`);
  popup.document.close();
  popup.focus();
  popup.print();
}
