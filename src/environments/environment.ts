const isLocalHost = typeof window !== 'undefined'
  ? window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  : true;

const localBackend = typeof window !== 'undefined' && window.location.port === '4212' ? 'http://localhost:18120' : 'http://localhost:18088';
const productionBackend = 'https://urec-live-backend.onrender.com';

export const environment = {
  production: false,
  apiUrl: `${isLocalHost ? localBackend : productionBackend}/api`,
  wsUrl: `${isLocalHost ? localBackend : productionBackend}/ws`
};
