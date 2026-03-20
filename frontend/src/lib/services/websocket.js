import { issPosition, connectionStatus, orbitTrail } from '../stores/iss.js';
import { api } from './api.js';

const WS_URL = import.meta.env.VITE_WS_URL || 'wss://iss.jimchristian.net/ws';
const MAX_RECONNECT_ATTEMPTS = 10;
const INITIAL_BACKOFF_MS = 1000;

let ws = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
let restPollTimer = null;
let usingRestFallback = false;

export function connect() {
  if (ws?.readyState === WebSocket.OPEN) return;
  connectionStatus.set('connecting');

  try {
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      reconnectAttempts = 0;
      connectionStatus.set('ws');
      stopRestPolling();
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'position') {
        handlePositionUpdate(msg.data);
      }
    };

    ws.onclose = () => {
      ws = null;
      attemptReconnect();
    };

    ws.onerror = () => {
      ws?.close();
    };
  } catch {
    attemptReconnect();
  }
}

function attemptReconnect() {
  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    connectionStatus.set('rest');
    startRestPolling();
    return;
  }
  reconnectAttempts++;
  connectionStatus.set('reconnecting');
  const backoff = Math.min(INITIAL_BACKOFF_MS * 2 ** (reconnectAttempts - 1), 30000);
  reconnectTimer = setTimeout(connect, backoff);
}

function startRestPolling() {
  if (usingRestFallback) return;
  usingRestFallback = true;
  restPollTimer = setInterval(async () => {
    try {
      const data = await api.getPosition();
      handlePositionUpdate(data);
      connectionStatus.set('rest');
    } catch {
      connectionStatus.set('offline');
    }
  }, 2000);
}

function stopRestPolling() {
  usingRestFallback = false;
  if (restPollTimer) {
    clearInterval(restPollTimer);
    restPollTimer = null;
  }
}

function handlePositionUpdate(data) {
  issPosition.set(data);
  orbitTrail.update(trail => {
    const newTrail = [...trail, [data.latitude, data.longitude]];
    return newTrail.length > 300 ? newTrail.slice(-300) : newTrail;
  });
}

export function disconnect() {
  clearTimeout(reconnectTimer);
  stopRestPolling();
  ws?.close();
  ws = null;
}

// Visibility API: disconnect when tab hidden, reconnect when visible
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      disconnect();
    } else {
      reconnectAttempts = 0; // reset on visibility restore
      connect();
    }
  });
}
