require('dotenv').config();
const { connectDB } = require('./config/db');
const { createServerApp } = require('./server');

const PORT = Number(process.env.PORT) || 8000;

async function start() {
  try {
    await connectDB();
    const { server } = createServerApp();
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`iMovies Express + MongoDB server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start iMovies Server:', err);
    process.exit(1);
  }
}

start();
