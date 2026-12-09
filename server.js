const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

app.get('/three.min.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules/three/build/three.min.js'));
});

app.use(express.static(__dirname, { dotfiles: 'ignore', index: 'index.html' }));

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
