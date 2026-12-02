const { port, turnstile, serveFrontend, monitoring, emergency, demoMode } = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

(async () => {
  try {
    await connectDB();
    app.listen(port, () => {
      console.log(`API listening on http://localhost:${port}`);
      console.log(`Bot protection (Cloudflare Turnstile): ${turnstile.enabled ? (turnstile.isTestKey ? 'ON with TEST keys (every challenge passes)' : 'ON') : 'OFF'}`);
      console.log(`Security monitoring: ${monitoring.enabled ? 'ON' : 'OFF'} | Emergency access: ${emergency.enabled ? `ON (${emergency.minutes} min, read-only)` : 'OFF'} | Demo mode: ${demoMode.enabled ? 'ON' : 'off'}`);
      if (serveFrontend) console.log('Serving frontend/dist from this server');
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
})();
