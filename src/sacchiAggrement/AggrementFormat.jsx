import React, { useEffect, useMemo, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useToastState } from '../utils/toastState.js';
import { getAgreementDetailsForPreview } from '../services/sacchidanandApi.js';
import AggrementFormatStandard from './AggrementFormatStandard.jsx';
import AggrementFormatMVR from './AggrementFormatMVR.jsx';
import AggrementFormatDreamCity from './AggrementFormatDreamCity.jsx';
import AggrementFormatMasala from './AggrementFormatMasala.jsx';
import AgreementDocumentFrame from './AgreementDocumentFrame.jsx';
import { AgreementDocumentStyles } from './agreementDocuments.jsx';

const text = value => value == null ? '' : String(value);
const cleanStatus = value => text(value).trim().replace(/\s*\|\s*(?:success|danger|warning|info|primary|secondary|light|dark)\s*$/i, '').trim();
const normalize = row => Object.fromEntries(Object.entries(row || {}).map(([key, value]) => [key.toUpperCase(), value]));
const formatComponents = {
  mvr: AggrementFormatMVR,
  'dream-city': AggrementFormatDreamCity,
  masala: AggrementFormatMasala,
  standard: AggrementFormatStandard
};
function agreementFormat(data, companyCode) {
  const projectCode = text(data.PROJECT_CODE);
  if (companyCode === '3' || projectCode === '17') return 'mvr';
  if (companyCode === '4' || ['10', '11', '12', '13', '14', '20'].includes(projectCode)) return 'dream-city';
  if (projectCode === '6' || projectCode === '24') return 'masala';
  return 'standard';
}
function agreementHtml(data, format) {
  const Document = formatComponents[format];
  if (!Document) throw new Error('Agreement format is not supported.');
  const content = renderToStaticMarkup(<><AgreementDocumentStyles /><Document data={data} /></>);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Agreement</title></head><body>${content}</body></html>`;
}

export default function AggrementFormat({ cpCode, srno, formatType = 'Agreement', onClose }) {
  const [documentHtml, setDocumentHtml] = useState('');
  const [documentFormat, setDocumentFormat] = useState('standard');
  const [loading, setLoading] = useState(true);
  const [frameReady, setFrameReady] = useState(false);
  const [error, setError] = useToastState('', 'error');
  const frameRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setDocumentHtml(''); setDocumentFormat('standard'); setLoading(true); setFrameReady(false); setError('');
    getAgreementDetailsForPreview(text(cpCode), text(srno), controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const payload = result?.data ?? result;
      const row = Array.isArray(payload?.details) ? payload.details[0] : payload?.details;
      if (!row || typeof row !== 'object' || !Object.keys(row).length) throw new Error('Agreement API returned incomplete details.');
      const data = normalize(row);
      const format = agreementFormat(data, text(payload.companyCode || data.CPCODE));
      setDocumentHtml(agreementHtml(data, format));
      setDocumentFormat(format);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cpCode, srno]);

  const title = useMemo(() => cleanStatus(formatType) || 'Agreement', [formatType]);
  function printAgreement() {
    const frame = frameRef.current;
    if (!frameReady || !frame?.contentWindow) return;
    frame.contentWindow.print();
  }

  return <>
    <div className="modal-backdrop fade show" onClick={onClose} />
    <div className="modal show d-block" role="dialog" aria-modal="true" aria-label={title} tabIndex="-1" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <div className="modal-dialog modal-xl">
        <div className="modal-content border-0 shadow">
          <div className="modal-header bg-soft-primary">
            <h5 className="modal-title">{title}</h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="d-flex justify-content-end gap-2 px-3 pt-3"><button type="button" className="btn btn-primary" onClick={printAgreement} disabled={loading || Boolean(error) || !frameReady}><i className="ri-printer-line me-1"/>Print Agreement</button></div>
          <div className="modal-body p-0 d-flex flex-column" style={{ minHeight: 0, overflow: 'visible' }}>
            {loading && <div className="text-center py-5"><span className="spinner-border spinner-border-sm text-primary me-2" role="status" />Loading agreement details...</div>}
            {error && <div className="alert alert-danger m-3" role="alert">{error}</div>}
            {!loading && !error && documentHtml && <AgreementDocumentFrame documentHtml={documentHtml} frameRef={frameRef} onLoad={() => setFrameReady(true)} format={documentFormat} />}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-light" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  </>;
}
