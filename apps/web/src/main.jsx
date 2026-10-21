import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/styles.css';
import './styles/management.css';
import './styles/documents.css';
import './styles/draft-actions.css';
import './styles/teacher-navigation.css';
import './styles/teacher-pages.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
