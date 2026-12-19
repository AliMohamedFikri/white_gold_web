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
