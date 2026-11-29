export const environment = {
  firebaseConfig: {
    apiKey: 'AIzaSyB7O_hkpDS266BbZRQtWFzOrn0jK2y3K6U',
    authDomain: 'authentication-bf2a7.firebaseapp.com',
    projectId: 'authentication-bf2a7',
    storageBucket: 'authentication-bf2a7.appspot.com',
    messagingSenderId: 'undefined',
    appId: '1:375284713381:web:083f88f5ba2a2fab658a4c',
    measurementId: 'G-W89BM4HVZ1',
  },
  production: true,
  useEmulators: false,
};

// export const WEB_APP_URL = 'http://localhost:4200';
// export const SERVER_URL = 'http://localhost:3000';
// export const WEB_SOCKET = 'wss://localhost:3000';
export const WEB_APP_URL = 'https://angular-stock.netlify.app';
// Auth and file storage (node-mongoose-server).
export const SERVER_URL = 'https://node-mongoose-server.onrender.com';
// Stocks, watchlists and live prices (trading-signal-server).
// Still the old server until trading-signal-server is deployed: then set both to its URL.
export const TRADING_URL = 'https://node-mongoose-server.onrender.com';
export const WEB_SOCKET = 'wss://node-mongoose-server.onrender.com';
