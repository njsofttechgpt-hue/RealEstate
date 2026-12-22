import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ToastNotifications } from './components/ToastNotifications.jsx';
import './styles/overrides.css';

createRoot(document.getElementById('root')).render(<BrowserRouter><><App /><ToastNotifications /></></BrowserRouter>);
