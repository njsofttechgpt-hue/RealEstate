import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getAgreementPreview } from '../services/sacchidanandApi.js';

const text = value => value == null ? '' : String(value);
const cleanStatus = value => text(value).trim().replace(/\s*\|\s*(?:success|danger|warning|info|primary|secondary|light|dark)\s*$/i, '').trim();

function getAgreementDocument(markup) {
  const parsed = new DOMParser().parseFromString(markup, 'text/html');
  const agreement = parsed.getElementById('GFG');
  if (!agreement) throw new Error('Agreement template did not include its printable agreement content.');
  const agreementStyles = Array.from(parsed.querySelectorAll('style')).map(style => style.outerHTML).join('');
  const applicationStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map(link => `<link rel="stylesheet" href="${link.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`).join('');
  const applicationInlineStyles = Array.from(document.querySelectorAll('style')).map(style => style.outerHTML).join('');
  return `<!doctype html><html><head><meta charset="utf-8">${applicationStyles}${applicationInlineStyles}${agreementStyles}<style>.text-center{text-align:center}</style></head><body>${agreement.outerHTML}</body></html>`;
}

export default function AggrementFormat({ cpCode, srno, formatType = 'Agreement', onClose }) {
  const [documentHtml, setDocumentHtml] = useState('');
  const [loading, setLoading] = useState(true);
  const [frameReady, setFrameReady] = useState(false);
  const [error, setError] = useState('');
  const frameRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setDocumentHtml(''); setLoading(true); setFrameReady(false); setError('');
    getAgreementPreview(text(cpCode), text(srno), formatType, controller.signal).then(markup => {
      if (!controller.signal.aborted) setDocumentHtml(getAgreementDocument(markup));
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, srno, formatType]);

  const title = useMemo(() => `${cleanStatus(formatType) || 'Agreement'} Preview`, [formatType]);
  function printAgreement() {
    const frame = frameRef.current;
    if (!frameReady || !frame?.contentWindow) return;
    frame.contentWindow.print();
  }

  return <>
    <div className="modal-backdrop fade show" onClick={onClose} />
    <div className="modal show d-block" role="dialog" aria-modal="true" aria-label={title} tabIndex="-1" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <div className="modal-dialog modal-fullscreen">
        <div className="modal-content border-0 shadow">
          <div className="modal-header bg-soft-primary">
            <h5 className="modal-title">{title}</h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body p-0 d-flex flex-column" style={{ minHeight: 0, overflow: 'hidden' }}>
            {loading && <div className="text-center py-5"><span className="spinner-border spinner-border-sm text-primary me-2" role="status" />Loading the existing agreement template...</div>}
            {error && <div className="alert alert-danger m-3" role="alert">{error}</div>}
            {!loading && !error && documentHtml && <iframe ref={frameRef} title="Agreement preview" className="w-100 border-0 d-block bg-white" style={{ flex: '1 1 0', minHeight: 0, height: '100%' }} srcDoc={documentHtml} sandbox="allow-same-origin allow-modals" onLoad={() => setFrameReady(true)} />}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-light" onClick={onClose}>Close</button>
            <button type="button" className="btn btn-primary" onClick={printAgreement} disabled={loading || Boolean(error) || !frameReady}><i className="ri-printer-line me-1" aria-hidden="true" />Print Agreement</button>
          </div>
        </div>
      </div>
    </div>
  </>;
}
