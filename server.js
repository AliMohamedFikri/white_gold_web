const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const INDEX_PATH = path.join(ROOT_DIR, 'index.html');

function getPublicFirebaseConfig() {
  return {
    apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyB298HdnPZHMXic0YGbHBPAIJO-7KsDk-A',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'white-gold-494421.firebaseapp.com',
    projectId: process.env.FIREBASE_PROJECT_ID || 'white-gold-494421',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'white-gold-494421.firebasestorage.app',
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '71408342464',
    appId: process.env.FIREBASE_APP_ID || '1:71408342464:web:1ca74bea76b1cbb7562425',
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID ||
      'ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32',
  };
}

function sendIndexWithFirebaseConfig(_req, res) {
  fs.readFile(INDEX_PATH, 'utf8', (err, html) => {
    if (err) {
      return res.status(500).type('text/plain').send('Failed to load application');
    }
    const safeJson = JSON.stringify(getPublicFirebaseConfig()).replace(/</g, '\\u003c');
    const injectScript = `<script>window.__WG_FIREBASE_CONFIG__=${safeJson};</script></head>`;
    const outputHtml = html.includes('</head>') ? html.replace('</head>', injectScript) : html;
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(outputHtml);
  });
}

// Serve static assets from repository root (ignore dotfiles; index.html handled below)
app.use(
  express.static(ROOT_DIR, {
    dotfiles: 'ignore',
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
        res.setHeader('Cache-Control', 'no-store');
      }
    },
  })
);

app.get(['/', '/index.html'], sendIndexWithFirebaseConfig);

// Serve non-secret public Firebase Web client identifiers (override via env vars).
// Never place private server keys, OAuth secrets, or service accounts here.
app.get('/api/firebase-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getPublicFirebaseConfig());
});

// Only fall back to index.html for extensionless client-side navigation routes;
// return 404 for missing scripts/assets (e.g. optional /_sdk/*.js) so the browser
// triggers script.onerror instead of trying to execute HTML as JavaScript.
app.get('*', (req, res) => {
  if (req.path.startsWith('/_sdk/') || path.extname(req.path)) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  sendIndexWithFirebaseConfig(req, res);
});

app.listen(PORT, HOST, () => {
  console.log(`White Gold Web server running at http://${HOST}:${PORT}`);
});
