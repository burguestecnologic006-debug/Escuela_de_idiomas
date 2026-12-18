'use strict';
const { createApp } = require('./src/app');

const { app } = createApp();
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');
app.listen(port, host, () => console.log(`International Languages Center escuchando en http://${host}:${port}`));
