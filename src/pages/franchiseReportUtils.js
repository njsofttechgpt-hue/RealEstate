export const text = value => value == null ? '' : String(value);
export const normalizeRow = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
export const normalizeRows = rows => Array.isArray(rows) ? rows.map(normalizeRow) : [];
export const amount = value => {
  const parsed = Number(text(value).replace(/[₹,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
export const money = value => amount(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function projectNameFromRows(rows) {
  const names = [...new Set((rows || []).map(row => {
    const values = Object.entries(row || {}).filter(([key]) => ['PROJECT_NAME', 'PROJECT_DTL', 'PROJECTNAME'].includes(key.toUpperCase())).map(([, value]) => text(value).trim()).filter(Boolean);
    return values[0] || '';
  }).filter(Boolean))];
  return names.length === 1 ? names[0] : names.length > 1 ? 'Multiple Projects' : '';
}
export function sortReportRows(rows, key, direction, getValue = row => row?.[key]) {
  if (!key || !direction) return rows;
  const factor = direction === 'asc' ? 1 : -1;
  const dateValue = value => {
    const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    const localized = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (!iso && !localized) return NaN;
    const year = Number(iso ? iso[1] : localized[3]);
    const month = Number(iso ? iso[2] : localized[2]);
    const day = Number(iso ? iso[3] : localized[1]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.getTime() : NaN;
  };
  return rows.map((row, index) => ({ row, index })).sort((left, right) => {
    const a = text(getValue(left.row)).trim(), b = text(getValue(right.row)).trim();
    const dateA = dateValue(a), dateB = dateValue(b);
    const numericA = a !== '' ? Number(a.replace(/[₹,\s]/g, '')) : NaN;
    const numericB = b !== '' ? Number(b.replace(/[₹,\s]/g, '')) : NaN;
    const comparison = Number.isFinite(dateA) && Number.isFinite(dateB) ? dateA - dateB : Number.isFinite(numericA) && Number.isFinite(numericB) ? numericA - numericB : a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    return comparison === 0 ? left.index - right.index : comparison * factor;
  }).map(item => item.row);
}
export const companyMetadata = selection => ({
  name: text(selection?.selected?.FULL_NAME || selection?.selected?.fullName || selection?.selected?.name).trim(),
  address: text(selection?.selected?.Address || selection?.selected?.address).trim(),
  logo: text(selection?.selected?.LOGO || selection?.selected?.logo).trim()
});
export const escapeHtml = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const safeCell = value => /^[\s]*[=+@-]/.test(text(value)) && !/^-?\d+(\.\d+)?$/.test(text(value)) ? `'${text(value)}` : text(value);
function download(blob, filename) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export async function copyReport(headers, rows, projectName = '') {
  const watermark = projectName ? [[`Project Name: ${projectName}`], []] : [];
  const content = [...watermark, headers, ...rows].map(row => row.map(value => safeCell(value).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\r\n');
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(content);
  const input = document.createElement('textarea'); input.value = content; input.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(input);
  try { input.select(); if (!document.execCommand('copy')) throw new Error('Clipboard access denied.'); } finally { input.remove(); }
}
export function exportCsv(filename, headers, rows, projectName = '') {
  const metadata = projectName ? [[`Project Name: ${projectName}`], []] : [];
  const csv = [...metadata, headers, ...rows].map(row => row.map(value => `"${safeCell(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  download(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), filename);
}
export async function exportExcel(sheetName, headingRows, headers, rows, filename, projectName = '') {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  const reportHeadings = projectName ? [`Project Name: ${projectName}`, ...headingRows] : headingRows;
  reportHeadings.forEach(value => { const row = sheet.addRow([text(value)]); sheet.mergeCells(row.number, 1, row.number, headers.length); row.font = { bold: row.number === 1 }; row.alignment = { horizontal: 'center', wrapText: true }; });
  const header = sheet.addRow(headers); header.font = { bold: true, color: { argb: 'FFFFFFFF' } }; header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF405189' } };
  rows.forEach(row => sheet.addRow(row.map(safeCell)));
  sheet.views = [{ state: 'frozen', ySplit: header.number }];
  if (projectName) sheet.headerFooter.oddFooter = `&CProject Name: ${text(projectName).replace(/[&]/g, '&&')}`;
  sheet.columns.forEach((column, index) => { column.width = index === 0 ? 14 : 22; column.alignment = { vertical: 'middle', wrapText: true }; });
  download(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}
export function printReport(title, company, address, subtitle, headers, rows, projectName = '') {
  const popup = window.open('', '_blank', 'width=1100,height=800');
  if (!popup) throw new Error('Allow pop-ups to print or save this report as PDF.');
  const head = headers.map(value => `<th>${escapeHtml(value)}</th>`).join('');
  const body = rows.map(row => `<tr>${row.map(value => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('');
  popup.document.open();
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page{size:landscape;margin:10mm}body{position:relative;font:11px Arial;color:#222}h2,p{text-align:center;margin:5px;position:relative;z-index:1}table{position:relative;z-index:1;width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:5px;vertical-align:top}th{background:#e8edf3}tr{break-inside:avoid}.project-watermark{position:fixed;inset:38% 0 auto;z-index:0;text-align:center;font:bold 56px Arial;color:rgba(64,81,137,.09);transform:rotate(-30deg);pointer-events:none;white-space:nowrap}</style></head><body>${projectName ? `<div class="project-watermark">${escapeHtml(projectName)}</div><p><strong>Project Name: ${escapeHtml(projectName)}</strong></p>` : ''}${company ? `<h2>${escapeHtml(company)}</h2>` : ''}${address ? `<p>${escapeHtml(address)}</p>` : ''}<h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
  popup.document.close(); popup.focus(); popup.print();
}
