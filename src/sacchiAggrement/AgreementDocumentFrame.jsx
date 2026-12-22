import React, { useEffect, useRef, useState } from 'react';

export default function AgreementDocumentFrame({ documentHtml, frameRef, onLoad, format }) {
  const [height, setHeight] = useState(600);
  const observer = useRef(null);
  useEffect(() => () => observer.current?.disconnect(), []);
  function handleLoad() {
    observer.current?.disconnect();
    const doc = frameRef.current?.contentDocument;
    if (!doc?.body) return;
    const measure = () => setHeight(Math.max(1, Math.ceil(doc.body.getBoundingClientRect().height)));
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver(measure);
      observer.current.observe(doc.body);
    }
    doc.fonts?.ready.then(measure);
    onLoad?.();
  }
  return <iframe ref={frameRef} title="Agreement preview" data-agreement-format={format} className="w-100 border-0 d-block bg-white" style={{flex:'0 0 auto',height:`${height}px`,minHeight:1}} srcDoc={documentHtml} sandbox="allow-same-origin allow-modals" onLoad={handleLoad}/>;
}
