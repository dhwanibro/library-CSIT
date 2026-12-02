// middleware/auth.js
const jwt = require('jsonwebtoken');
const CryptoJS = require('crypto-js');
const memoryStore = require('../utils/memoryStore');

// Use in-memory store instead of Redis
const store = memoryStore;


// Device fingerprint hashing function
const getFingerprintHash = (deviceId, userAgent, salt) => {
  const raw = `${deviceId}|${userAgent}|${salt}`;
  return CryptoJS.SHA256(raw).toString();
};

const auth = {
  // Middleware to allow internal service calls (chatbot) to bypass authentication
  async validateTokenOrInternal(req, res, next) {
    // Check if request is from internal service (chatbot on localhost)
    const clientIp = req.ip || req.connection.remoteAddress;
    const isLocalhost = clientIp === '127.0.0.1' || 
                       clientIp === '::1' || 
                       clientIp === '::ffff:127.0.0.1' ||
                       req.headers['x-forwarded-for'] === '127.0.0.1';
    
    // Check for internal service header (set by chatbot proxy)
    const isInternalService = req.headers['x-internal-service'] === 'chatbot';
    
    if (isLocalhost && isInternalService) {
      console.log('✓ Internal service request (chatbot) - bypassing auth');
      // Set a placeholder user for logging purposes
      req.user = { userId: 0, role: 'internal-service' };
      return next();
    }
    
    // Otherwise, require normal authentication
    return auth.validateToken(req, res, next);
  },

  async validateToken(req, res, next) {
    const encryptedToken = req.headers.authorization?.split(' ')[1];
    if (!encryptedToken) {
      console.error('No token provided');
      return res.status(401).json({ message: 'No token provided' });
    }
    try {
      const bytes = CryptoJS.AES.decrypt(encryptedToken, process.env.TOKEN_ENCRYPTION_KEY);
      const token = bytes.toString(CryptoJS.enc.Utf8);
      if (!token) {
        console.error('Invalid encrypted token');
        return res.status(401).json({ message: 'Invalid token' });
      }
      
      // Check if token is revoked (only if Redis is available)
      if (store) {
        const exists = await store.exists(token);
        if (exists) {
          console.error('Token is revoked');
          return res.status(401).json({ message: 'Token has been revoked' });
        }
      }
      
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      console.log('Decoded token:', decoded);
      const deviceId = req.body?.deviceId || req.headers['x-device-id'] || 'unknown'; // Client should send deviceId if available
      const userAgent = req.headers['user-agent'] || '';
      const expectedFingerprint = getFingerprintHash(deviceId, userAgent, decoded.userId.toString());
      if (expectedFingerprint !== decoded.fpHash) {
        console.error('Invalid device fingerprint');
        return res.status(401).json({ message: 'Invalid device fingerprint' });
      }
      req.user = decoded;
      next();
    } catch (error) {
      console.error('Token verification error:', error.message);
      res.status(401).json({ message: 'Invalid token' });
    }
  },

  requireAdmin(req, res, next) {
    if (!req.user || !req.user.role) {
      console.error('Access denied. No user or role found');
      return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
    }
    console.log('User role:', req.user.role);
    if (req.user.role !== 'admin') {
      console.error('Access denied. User role:', req.user.role);
      return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
    }
    next();
  },

  // Lightweight token validation for chatbot (no device fingerprint check)
  async validateTokenForChatbot(req, res, next) {
    const encryptedToken = req.headers.authorization?.split(' ')[1];
    if (!encryptedToken) {
      console.error('No token provided for chatbot');
      return res.status(401).json({ message: 'No token provided' });
    }
    try {
      const bytes = CryptoJS.AES.decrypt(encryptedToken, process.env.TOKEN_ENCRYPTION_KEY);
      const token = bytes.toString(CryptoJS.enc.Utf8);
      if (!token) {
        console.error('Invalid encrypted token');
        return res.status(401).json({ message: 'Invalid token' });
      }
      
      // Check if token is revoked (only if Redis is available)
      if (store) {
        const exists = await store.exists(token);
        if (exists) {
          console.error('Token is revoked');
          return res.status(401).json({ message: 'Token has been revoked' });
        }
      }
      
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      console.log('✓ Chatbot auth - User:', decoded.userId, 'Role:', decoded.role);
      req.user = decoded;
      next();
    } catch (error) {
      console.error('Token verification error for chatbot:', error.message);
      res.status(401).json({ message: 'Invalid token' });
    }
  },
};

module.exports = auth;
