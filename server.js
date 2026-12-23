const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

// Serve static assets from repository root (ignore dotfiles)
app.use(
  express.static(ROOT_DIR, {
    dotfiles: 'ignore',
    index: 'index.html',
  })
);

// Serve non-secret public Firebase Web client identifiers (override via env vars).
// Never place private server keys, OAuth secrets, or service accounts here.
app.get('/api/firebase-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyB298HdnPZHMXic0YGbHBPAIJO-7KsDk-A',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || 'white-gold-494421.firebaseapp.com',
    projectId: process.env.FIREBASE_PROJECT_ID || 'white-gold-494421',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'white-gold-494421.firebasestorage.app',
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '71408342464',
    appId: process.env.FIREBASE_APP_ID || '1:71408342464:web:1ca74bea76b1cbb7562425',
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID ||
      'ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32',
  });
});

// Only fall back to index.html for extensionless client-side navigation routes;
// return 404 for missing scripts/assets (e.g. optional /_sdk/*.js) so the browser
// triggers script.onerror instead of trying to execute HTML as JavaScript.
app.get('*', (req, res) => {
  if (req.path.startsWith('/_sdk/') || path.extname(req.path)) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`White Gold Web server running at http://${HOST}:${PORT}`);
});
