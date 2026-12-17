import React, { useEffect, useRef, useState } from 'react';
import { getPaymentReceipt, projectData, vite_url } from '../services/sacchidanandApi.js';

const text = value => value == null ? '' : String(value);
const firstText = (...values) => values.map(value => text(value).trim()).find(Boolean) || '';
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const number = value => Number(text(value).replace(/,/g, ''));
const numeric = value => Number.isFinite(number(value)) ? number(value) : 0;
const escapeHtml = value => text(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function displayDate(value) {
  const source = text(value).trim();
  let match = source.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T|\s|$)/);
  if (match) return `${match[3].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[1]}`;
  match = source.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s|$)/);
  if (match) return `${match[1].padStart(2, '0')}/${match[2].padStart(2, '0')}/${match[3]}`;
  match = source.match(/^\/?Date\((-?\d+)(?:[+-]\d{4})?\)\/?$/);
  if (match) {
    const date = new Date(Number(match[1]));
    if (Number.isFinite(date.getTime())) return `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;
  }
  return source;
}

function amountWords(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e12) return '';
  const ones = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const words = value => {
    if (value < 20) return ones[value];
    if (value < 100) return tens[Math.floor(value / 10)] + (value % 10 ? ` ${words(value % 10)}` : '');
    for (const [unit, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']]) {
      if (value >= unit) return `${words(Math.floor(value / unit))} ${label}${value % unit ? ` ${words(value % unit)}` : ''}`;
    }
    return '';
  };
  const paise = Math.round(amount * 100);
  const rupees = Math.floor(paise / 100), remainder = paise % 100;
  return `${words(rupees)} Rupees${remainder ? ` and ${words(remainder)} Paise` : ''} Only`;
}

function applicationLogo() {
  const image = document.querySelector('.navbar-brand-box .logo-lg img, .navbar-header .logo-lg img, .app-menu .logo-lg img, .navbar-brand-box .logo img, header img[alt*="Sacchidanand" i], img[alt*="Sacchidanand" i]');
  return image?.currentSrc || image?.src || '';
}

function assetUrl(value, base = '') {
  const path = text(value).trim();
  if (!path) return '';
  if (!/^(https?:\/\/|\/|\.\.?\/|data:image\/)/i.test(path) && !path.includes('/')) return '';
  if (/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(path)) return path;
  try {
    const fallbackBase = `${vite_url.replace(/\/+$/, '')}/`;
    const resolved = new URL(path, base || fallbackBase);
    return ['http:', 'https:'].includes(resolved.protocol) ? resolved.href : '';
  } catch { return ''; }
}

const receiptNotes = [
  'Valid on Realisation of Cheque.',
  'Plot Should be cancelled if installment is not paid upto 3 months.',
  'After Payment of Token Agreement should be made within 07 days is necessity.',
  'Plot will be cancelled 40% will be deduct from plot paid amount by account transfer.',
  'Plot cancellation amount will be paid within 40 days.',
  'Phonepe, Google pay accepted.',
  'Plot should not be cancelled after the full payment/EMI is completed.',
  'Plot Registration is required within a month after the full payment/EMI is completed.',
];

const receiptStyles = `
.payment-receipt-sheet{position:relative;isolation:isolate;box-sizing:border-box;width:100%;background:#fff;color:#484d51;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;font-weight:400;text-align:left;overflow-wrap:anywhere}
.payment-receipt-sheet *{box-sizing:border-box}
.payment-receipt-sheet .rc-watermark{position:absolute;inset:0;z-index:-1;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:20px;color:rgba(64,81,137,.12);font-size:clamp(28px,7vw,64px);font-weight:700;line-height:1.1;text-align:center;overflow-wrap:anywhere;transform:rotate(-32deg);pointer-events:none;user-select:none}
.payment-receipt-sheet .rc-head{display:grid;grid-template-columns:minmax(0,36%) minmax(0,64%);align-items:center;gap:0;padding:2px 0 12px;border-bottom:1px solid #aaa}
.payment-receipt-sheet .rc-logo{display:block;width:94%;height:auto;max-height:116px;object-fit:contain;object-position:left center}
.payment-receipt-sheet .rc-invocation{text-align:center;font-size:18px;line-height:1.25;margin:0 0 7px;font-weight:400}
.payment-receipt-sheet .rc-office{background:#008000;color:white;font-size:12px;font-weight:600;line-height:1.35;padding:7px 9px}
.payment-receipt-sheet .rc-meta{display:flex;justify-content:space-between;gap:8px;margin:12px 0 5px}
.payment-receipt-sheet .rc-number{color:red}
.payment-receipt-sheet .rc-lines{margin:0;line-height:1.55}
.payment-receipt-sheet .rc-amount{display:flex;align-items:stretch;gap:3px;margin:9px 0 15px;font-size:16px;line-height:1.2}
.payment-receipt-sheet .rc-rupee{background:#008000;color:#fff;border:1px solid #aaa;padding:9px 13px;display:flex;align-items:center;justify-content:center}
.payment-receipt-sheet .rc-value{border:1px solid #999;padding:9px 14px;min-width:100px;text-align:center;color:#222}
.payment-receipt-sheet .rc-bottom{border-top:1px solid #aaa;padding-top:14px;display:grid;grid-template-columns:minmax(0,38%) minmax(0,21%) minmax(0,41%);align-items:center;gap:0}
.payment-receipt-sheet .rc-note{font-size:8px;line-height:1.18;padding-right:8px;text-align:left}
.payment-receipt-sheet .rc-qr{text-align:center;align-self:start;font-size:12px;font-weight:700;color:#222}
.payment-receipt-sheet .rc-qr img{display:block;width:100%;max-width:142px;max-height:190px;height:auto;object-fit:contain;margin:14px auto 0}
.payment-receipt-sheet .rc-bank{padding-left:18px;font-size:14px;line-height:1.27}
.payment-receipt-sheet .rc-missing{color:#777;font-size:11px;font-weight:400}
@media screen and (max-width:520px){.payment-receipt-sheet .rc-head{grid-template-columns:1fr}.payment-receipt-sheet .rc-logo{width:180px;margin:0 auto 10px}.payment-receipt-sheet .rc-bottom{grid-template-columns:1fr 1fr;gap:12px}.payment-receipt-sheet .rc-note{grid-column:1/-1}.payment-receipt-sheet .rc-bank{padding-left:0}}
@media print{.payment-receipt-sheet{font-size:14px;color:#000;line-height:1.55;font-weight:600;print-color-adjust:exact;-webkit-print-color-adjust:exact}.payment-receipt-sheet .rc-head{padding:0 0 22px;min-height:142px}.payment-receipt-sheet .rc-invocation{font-size:15px;font-weight:700;margin-bottom:20px}.payment-receipt-sheet .rc-meta{margin:10px 0 40px}.payment-receipt-sheet .rc-lines{line-height:1.55}.payment-receipt-sheet .rc-amount{margin:22px 0 10px;font-weight:400}.payment-receipt-sheet .rc-bottom{padding-top:10px;break-inside:avoid}.payment-receipt-sheet .rc-note,.payment-receipt-sheet .rc-bank{font-weight:600}.payment-receipt-sheet .rc-missing{display:none}}
`;

function receiptModel(row, statement, plot, options) {
  const get = (...keys) => firstText(...keys.map(key => row[key]));
  const property = (...keys) => firstText(...[row, statement, plot].flatMap(source => keys.map(key => source?.[key])));
  const baseSource = firstText(options.assetBaseUrl, get('LOGO_URL'), /^https?:\/\//i.test(get('LOGO')) ? get('LOGO') : '', options.logoUrl);
  let base = `${vite_url.replace(/\/+$/, '')}/`;
  try { if (baseSource) base = `${new URL(baseSource, base).origin}/`; } catch { /* Keep the configured API origin. */ }
  const fallbackLogo = assetUrl(applicationLogo(), base) || assetUrl('/sacchidanand/logo.png', window.location.origin);
  const logo = assetUrl(get('LOGO_URL', 'LOGO', 'CP_LOGO', 'COMPANY_LOGO'), base) || assetUrl(options.logoUrl, base) || fallbackLogo;
  const qr = assetUrl(get('QR_URL', 'QR_IMAGE_URL', 'QR_IMG_URL', 'QR_IMG', 'QR_CODE', 'QRCODE', 'QR_IMAGE'), base)
    || assetUrl(options.configuredQrUrl, base) || assetUrl('/Content/qr-code.png', base);
  const amount = numeric(get('AMT', 'PAY_AMOUNT', 'AMOUNT', 'CR'));
  const words = firstText(get('AMOUNT_IN_WORDS', 'AMT_IN_WORDS', 'AMT_WORDS', 'AMT_WORD', 'AMT_IN_WORD', 'AMOUNT_WORDS', 'AMOUNT_WORD', 'IN_WORDS', 'WORDS'), amountWords(amount).replace(/ Rupees(?= and | Only)/, ''));
  const company = firstText(options.companyName, get('FULL_NAME', 'COMPANY_NAME', 'COMPANY_DTL'), 'Jai Sacchidanand');
  const office = firstText(get('ADDR', 'COMPANY_ADDRESS', 'CP_ADDRESS', 'CPADDR'), options.companyAddress, 'Shop No 3, Sanchayani Complex, Trimurti Nagar, Nr. NIT Garden Ring Road, Nagpur-440022')
    .replace(/<br\s*\/?\s*>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
  return {
    logo, qr, company, number: get('NRECEIPT_NO', 'RECEIPT_NO'),
    date: displayDate(get('TDATE', 'SHOW_DATE', 'BOOKING_DATE', 'TRAN_DATE', 'ADTIME', 'RECEIPT_DATE')),
    name: property('NAME_DTL', 'CUST_DETAILS', 'CUST_NAME', 'CUSTOMER_NAME', 'FULL_CUSTOMER_NAME', 'NAME'),
    words, payBy: get('PAY_BY', 'PAYMENT_MODE'), reference: get('UTR_NO', 'CHEQUE_NO', 'CHQ_NO'), payerBank: get('CHQ_BANK', 'PAY_BY_BANK'),
    project: property('PROJECT_NAME', 'PROJECT_DTL'), plot: property('PLOT_NO'), against: get('AGAINST', 'PAYMENT_AGAINST') || '----------',
    mauja: property('MAUJA', 'MOUZA'), khasara: property('KHASARA', 'KHASRA'),
    amount: get('AMT', 'PAY_AMOUNT', 'AMOUNT', 'CR') && Number.isFinite(amount) ? amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
    office, phone: firstText(get('COMPANY_PHONE', 'CP_PHONE', 'OFFICE_PHONE'), options.companyPhone, '8805012333'),
    website: firstText(get('WEBSITE', 'COMPANY_WEBSITE'), options.companyWebsite, 'jaisacchidanand.co.in'),
    accountName: get('ACCOUNT_NAME', 'AC_NAME', 'BANK_ACCOUNT_NAME'), accountNo: get('ACCOUNT_NO', 'ACCOUNT_NUMBER', 'BANK_ACCOUNT_NO', 'BANKAC', 'AC_NO'),
    ifsc: get('IFSC', 'IFSC_CODE', 'IFSCCODE'), bank: get('AC_BANK_NAME', 'BANK_NAME', 'BANKNAME', 'ACCOUNT_BANK'),
    branch: get('AC_BRANCH_NAME', 'BRANCH_NAME', 'BANK_BRANCH', 'BANKBRANCH'),
  };
}

function ReceiptImage({ src, alt, className, missing }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <span className="rc-missing">{missing}</span>;
  return <img className={className} src={src} alt={alt} onError={() => setFailed(true)} />;
}

function ReceiptSheet({ row, statement, plot, options }) {
  const receipt = receiptModel(row, statement, plot, options);
  return <div className="payment-receipt-sheet">
    <div className="rc-watermark" aria-hidden="true">{receipt.company}</div>
    <div className="rc-head"><div><ReceiptImage src={receipt.logo} className="rc-logo" alt="Company logo" missing="Company logo not available" /></div><div>
      <div className="rc-invocation">|| {receipt.company} ||</div>
      <div className="rc-office">Corporate Off. : {receipt.office}<br />Ph. No. {receipt.phone} | Log on to : {receipt.website}</div>
    </div></div>
    <div className="rc-meta"><span>Sr. No. <span className="rc-number">{receipt.number}</span></span><span>Date - {receipt.date}</span></div>
    <div className="rc-lines">
      <div>Received with thanks from {receipt.name}</div>
      <div>The sum of Rs. In Words {receipt.words}</div>
      <div>By {receipt.payBy} / Cheque No {receipt.reference} Drawn on Bank {receipt.payerBank}</div>
      <div>Project - {receipt.project}</div>
      <div>Plot No. {receipt.plot} Against {receipt.against}</div>
      <div>Mauza {receipt.mauja} Khasra No. {receipt.khasara}</div>
    </div>
    <div className="rc-amount"><span className="rc-rupee">₹</span><span className="rc-value">{receipt.amount}</span></div>
    <div className="rc-bottom">
      <div className="rc-note">Note{receiptNotes.map((note, index) => <div key={index}>{index + 1}) {note}</div>)}</div>
      <div className="rc-qr">SCAN &amp; PAY<ReceiptImage src={receipt.qr} alt="Company payment QR code" missing="Payment QR image not available" /></div>
      <div className="rc-bank">{receipt.accountName && <div>Account Name : {receipt.accountName}</div>}{receipt.accountNo && <div>Account No. : {receipt.accountNo}</div>}{receipt.ifsc && <div>IFSC Code : {receipt.ifsc}</div>}{receipt.bank && <div>Bank : {receipt.bank}</div>}{receipt.branch && <div>Branch : {receipt.branch}</div>}{!receipt.accountNo && <span className="rc-missing">Company bank details not available.</span>}</div>
    </div>
  </div>;
}

async function printReceipt(source) {
  if (!source) throw new Error('Receipt is not ready.');
  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Please allow pop-ups to print the receipt.');
  printWindow.opener = null;
  printWindow.document.open();
  printWindow.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Payment Receipt</title></head><body></body></html>');
  printWindow.document.close();
  const style = printWindow.document.createElement('style');
  style.textContent = '@page{size:A4 portrait;margin:12mm}body{margin:0;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact}@media screen{body{max-width:740px;margin:20px auto;padding:10px}}' + receiptStyles;
  printWindow.document.head.appendChild(style);
  const clone = printWindow.document.importNode(source, true);
  [...clone.querySelectorAll('img')].forEach((image, index) => {
    const original = source.querySelectorAll('img')[index];
    image.src = original.currentSrc || original.src;
  });
  printWindow.document.body.appendChild(clone);
  try {
    await Promise.all([...printWindow.document.images].map(image => new Promise((resolve, reject) => {
      if (image.complete) { image.naturalWidth ? resolve() : reject(new Error('Receipt image could not load.')); return; }
      const timer = setTimeout(() => reject(new Error('Receipt image loading timed out. Please try again.')), 10000);
      image.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
      image.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Receipt image could not load.')); }, { once: true });
    })));
    if (printWindow.document.fonts?.ready) await printWindow.document.fonts.ready;
    if (!printWindow.closed) { printWindow.focus(); printWindow.print(); }
  } catch (error) {
    if (!printWindow.closed) printWindow.close();
    throw error;
  }
}

export default function PaymentReceiptModal({ open, cpCode, srno, statement = {}, plot = {}, logoUrl = '', companyName = '', companyAddress = '', companyPhone = '', companyWebsite = '', assetBaseUrl = '', configuredQrUrl = '', onClose, onLoadingChange }) {
  const [row, setRow] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [printing, setPrinting] = useState(false);
  const sheet = useRef(null);
  const closeButton = useRef(null);
  const callbacks = useRef({ onClose, onLoadingChange });
  callbacks.current = { onClose, onLoadingChange };

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    let active = true;
    setRow(null);
    setError('');
    setLoading(true);
    callbacks.current.onLoadingChange?.(true);
    Promise.resolve().then(() => getPaymentReceipt(cpCode, text(srno), controller.signal)).then(response => {
      if (!active) return;
      const result = projectData(response);
      const record = Array.isArray(result) ? result[0] : result;
      if (!record || typeof record !== 'object' || !Object.keys(record).length) throw new Error('Receipt details not found.');
      setRow(normalize(record));
    }).catch(requestError => {
      if (active && requestError.name !== 'AbortError') setError(requestError.message || 'Unable to load receipt.');
    }).finally(() => {
      if (active) {
        setLoading(false);
        callbacks.current.onLoadingChange?.(false);
      }
    });
    const handleKey = event => { if (event.key === 'Escape') callbacks.current.onClose?.(); };
    document.addEventListener('keydown', handleKey);
    closeButton.current?.focus();
    return () => {
      active = false;
      controller.abort();
      callbacks.current.onLoadingChange?.(false);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, cpCode, srno]);

  if (!open) return null;
  const options = { logoUrl, companyName, companyAddress, companyPhone, companyWebsite, assetBaseUrl, configuredQrUrl };
  async function handlePrint() {
    setPrinting(true);
    setError('');
    try { await printReceipt(sheet.current); }
    catch (printError) { setError(printError.message || 'Unable to print receipt.'); }
    finally { setPrinting(false); }
  }

  return <>
    <style>{receiptStyles}</style>
    <div className="modal-backdrop show" />
    <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="Payment Receipt" tabIndex={-1}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
        <div className="modal-content">
          <div className="modal-header"><h5 className="modal-title">Receipt</h5><button ref={closeButton} type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>
          <div className="modal-body">
            {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
            {loading ? <div className="text-center text-muted py-5" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading receipt...</div> : row && <div ref={sheet}><ReceiptSheet row={row} statement={statement} plot={plot} options={options} /></div>}
          </div>
          <div className="modal-footer"><button type="button" className="btn btn-dark" onClick={handlePrint} disabled={!row || loading || printing}><i className="ri-printer-line me-1" />{printing ? 'Preparing...' : 'Print Receipt'}</button><button type="button" className="btn btn-secondary" onClick={onClose}>Close</button></div>
        </div>
      </div>
    </div>
  </>;
}
