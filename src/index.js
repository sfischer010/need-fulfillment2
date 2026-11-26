import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { AuthProvider } from './AuthContext';

// Every request to our API server goes through here.
// - Pages are written with "http://localhost:5002/api/..." (or 5000). On the live site that would mean the
//   visitor's own computer, so when we're NOT on localhost the address is changed to the site's own
//   address (e.g. https://pilot.need-fulfillment.org/api/...).
// - The login cookie is always included, so the server knows who you are.
const API_ADDRESS = /^http:\/\/localhost:(5000|5002)(?=\/)/;
const ON_LOCALHOST = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const originalFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!API_ADDRESS.test(url)) {
    return originalFetch(input, init);
  }
  const target = ON_LOCALHOST ? url : url.replace(API_ADDRESS, '');
  return originalFetch(target, { ...init, credentials: 'include' });
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);

reportWebVitals();
