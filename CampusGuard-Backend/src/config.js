const path = require('path');

module.exports = {
  port: parseInt(process.env.PORT || '4000', 10),
  jwtSecret: process.env.JWT_SECRET || 'campusguard-vits-production-jwt-secret-change-in-prod',
  collegeCode: process.env.COLLEGE_CODE || 'CAMPUS01',
  collegeName: process.env.COLLEGE_NAME || 'Vignan Institute of Technology and Science',
  dbPath: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'campusguard.db'),
  otpDebugEcho: process.env.OTP_DEBUG_ECHO !== 'false',
};
