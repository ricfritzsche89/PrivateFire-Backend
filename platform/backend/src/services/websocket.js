// PrivateFire – WebSocket Service
// Channel-basiertes Pub/Sub mit Authentifizierung und App-Isolation.

const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const config = require('../config');

// Aktive Verbindungen: Map<ws, { userId, channels: Set }>
const connections = new Map();
// Channels: Map<channelName, Set<ws>>
const channels = new Map();

let wss = null;

/**
 * WebSocket-Server initialisieren
 */
function initialize(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    handleConnection(ws, req);
  });

  console.log('[WS] WebSocket-Server gestartet auf /ws');
  return wss;
}

/**
 * Neue Verbindung verarbeiten
 */
function handleConnection(ws, req) {
  // Token aus Query-Parameter oder Header extrahieren
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token') || extractBearerToken(req);

  let userId = null;

  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwt.secret);
      userId = decoded.id;
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: 'Ungültiger Token' }));
      ws.close(4001, 'Ungültiger Token');
      return;
    }
  }

  // Verbindung registrieren
  connections.set(ws, { userId, channels: new Set() });

  ws.send(JSON.stringify({
    type: 'connected',
    message: 'Verbindung hergestellt',
    userId,
  }));

  // Nachrichten verarbeiten
  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data.toString());
      handleMessage(ws, message);
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: 'Ungültiges JSON' }));
    }
  });

  // Verbindung beenden
  ws.on('close', () => {
    const conn = connections.get(ws);
    if (conn) {
      // Aus allen Channels entfernen
      conn.channels.forEach((ch) => {
        const channelSet = channels.get(ch);
        if (channelSet) {
          channelSet.delete(ws);
          if (channelSet.size === 0) channels.delete(ch);
        }
      });
      connections.delete(ws);
    }
  });

  ws.on('error', (err) => {
    console.error('[WS] Fehler:', err.message);
  });
}

/**
 * Nachricht verarbeiten
 */
function handleMessage(ws, message) {
  const { type, channel, data } = message;

  switch (type) {
    case 'subscribe':
      subscribe(ws, channel);
      break;

    case 'unsubscribe':
      unsubscribe(ws, channel);
      break;

    case 'publish':
      publish(channel, data, ws);
      break;

    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      break;

    default:
      ws.send(JSON.stringify({ type: 'error', message: `Unbekannter Typ: ${type}` }));
  }
}

/**
 * Channel abonnieren
 */
function subscribe(ws, channelName) {
  if (!channelName) return;

  if (!channels.has(channelName)) {
    channels.set(channelName, new Set());
  }
  channels.get(channelName).add(ws);

  const conn = connections.get(ws);
  if (conn) conn.channels.add(channelName);

  ws.send(JSON.stringify({
    type: 'subscribed',
    channel: channelName,
  }));
}

/**
 * Channel abbestellen
 */
function unsubscribe(ws, channelName) {
  const channelSet = channels.get(channelName);
  if (channelSet) {
    channelSet.delete(ws);
    if (channelSet.size === 0) channels.delete(channelName);
  }

  const conn = connections.get(ws);
  if (conn) conn.channels.delete(channelName);

  ws.send(JSON.stringify({
    type: 'unsubscribed',
    channel: channelName,
  }));
}

/**
 * Nachricht an alle Abonnenten eines Channels senden
 */
function publish(channelName, data, senderWs = null) {
  const channelSet = channels.get(channelName);
  if (!channelSet) return;

  const senderConn = senderWs ? connections.get(senderWs) : null;
  const payload = JSON.stringify({
    type: 'message',
    channel: channelName,
    data,
    senderId: senderConn?.userId || null,
    timestamp: Date.now(),
  });

  channelSet.forEach((ws) => {
    if (ws !== senderWs && ws.readyState === 1) {
      ws.send(payload);
    }
  });
}

/**
 * Broadcast an alle verbundenen Clients
 */
function broadcast(data) {
  const payload = JSON.stringify({
    type: 'broadcast',
    data,
    timestamp: Date.now(),
  });

  connections.forEach((_, ws) => {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  });
}

/**
 * Bearer-Token aus Request extrahieren
 */
function extractBearerToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.substring(7);
  }
  return null;
}

/**
 * Statistik
 */
function getStats() {
  return {
    connections: connections.size,
    channels: channels.size,
    channelList: Array.from(channels.entries()).map(([name, set]) => ({
      name,
      subscribers: set.size,
    })),
  };
}

module.exports = {
  initialize,
  publish,
  broadcast,
  getStats,
};
