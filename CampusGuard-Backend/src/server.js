const os = require('os');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');

const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const reportRoutes = require('./routes/reports');
const sosRoutes = require('./routes/sos');
const adminRoutes = require('./routes/admin');
const rideRoutes = require('./routes/rides');
const paperRoutes = require('./routes/papers');

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
  app.use(express.json({ limit: '8mb' }));
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('tiny'));
  }

  const apiInfo = {
    ok: true,
    service: 'campusguard-backend',
    college: config.collegeName,
    collegeCode: config.collegeCode,
    endpoints: {
      health: '/health',
      colleges: 'GET /api/auth/colleges',
      studentSendOtp: 'POST /api/auth/student/send-otp',
      studentVerifyOtp: 'POST /api/auth/student/verify-otp',
      coordinatorLogin: 'POST /api/auth/coordinator/login',
      adminLogin: 'POST /api/auth/admin/login',
      bootstrap: 'GET /api/bootstrap',
      reports: 'POST /api/reports',
      sos: 'POST /api/sos',
      rides: 'GET/POST /api/rides',
      papers: 'GET/POST /api/papers',
    },
  };

  app.get('/', (req, res) => res.json(apiInfo));
  app.get('/api', (req, res) => res.json(apiInfo));

  app.get('/health', (req, res) => {
    res.json({ ok: true, service: 'campusguard-backend', college: config.collegeName });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', studentRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/sos', sosRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/rides', rideRoutes);
  app.use('/api/papers', paperRoutes);

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(config.port, '0.0.0.0', () => {
    const lanIp = getLanIp();
    console.log(`CampusGuard API is running:`);
    console.log(`  Local Browser:    http://localhost:${config.port}/api`);
    console.log(`  Health Check:     http://localhost:${config.port}/health`);
    console.log(`  Android Emulator: http://10.0.2.2:${config.port}/api`);
    if (lanIp) {
      console.log(`  Physical Device:  http://${lanIp}:${config.port}/api`);
    }
  });
}

module.exports = { createApp };
