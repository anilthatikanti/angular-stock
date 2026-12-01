// Used by `ng build --configuration tunnel` (trading-signal-server: npm run pipeline).
// The app and both servers share one address, so every URL is relative to it.
export { environment } from './environment.local';

const origin = window.location.origin;
export const WEB_APP_URL = origin;
export const SERVER_URL = `${origin}/api-auth`; // node-mongoose-server: auth, files
export const TRADING_URL = `${origin}/api-trade`; // trading-signal-server: stocks
export const WEB_SOCKET = `${origin.replace(/^http/, 'ws')}/api-trade`; // live prices
