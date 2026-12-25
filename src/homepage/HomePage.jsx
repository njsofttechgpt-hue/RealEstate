import React from 'react';

// Public landing page. Lives in /public/homepage (self-contained template folder)
// and is shown in an iframe so its CSS never clashes with the admin theme.
export default function HomePage() {
  return (
    <iframe
      title="Jai Sacchidanand Realities"
      src="/homepage/index.html"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, background: '#fff' }}
    />
  );
}
