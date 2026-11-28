import React from 'react';
import { createRoot } from 'react-dom/client';
import { App, LAST_USER_KEY } from './App';
import { zuletztGewaehltesAnwenden } from './lib/useFarbschema';
import './styles.css';

zuletztGewaehltesAnwenden(localStorage.getItem(LAST_USER_KEY));

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
