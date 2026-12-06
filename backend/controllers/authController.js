// controllers/authController.js
const { User, Role, Setting, RoleSetting } = require('../models');
const sequelize = require('../config/database');
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { google } = require('googleapis');
const nodemailer = require('nodemailer');
const speakeasy = require('speakeasy');
const crypto = require('crypto');
const CryptoJS = require('crypto-js');
const memoryStore = require('../utils/memoryStore');
require('dotenv').config();

// Use in-memory store (alternative to Redis)
const store = memoryStore;
console.log('✓ Using in-memory store for session management');

// Helper function to get the correct redirect URI based on request
const getRedirectUri = (req) => {
  // If request is provided, detect from Host header
  if (req) {
    const protocol = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    return `${protocol}://${host}/api/auth/google/callback`;
  }
  
  // Fallback: use environment variable or localhost
  return process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/google/callback';
};

// Helper function to get the frontend URL based on request
const getFrontendUrl = (req) => {
  // If request is provided, detect from headers
  if (req) {
    const protocol = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    
    // Local development: backend on ANY localhost port (3000, 3001, ...), frontend on
    // FRONTEND_URL (default 5173). Previously only port 3000 was recognised, so with the
    // PORT=3001 from .env.example the Google login redirected back to the backend itself.
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
      return process.env.FRONTEND_URL || 'http://localhost:5173';
    }
    
    // Dev tunnels: backend on 3000, frontend on 5173
    // e.g., backend: fq3kwm48-3000.inc1.devtunnels.ms -> frontend: fq3kwm48-5173.inc1.devtunnels.ms
    if (host.includes('-3000.') && host.includes('devtunnels.ms')) {
      return `${protocol}://${host.replace('-3000.', '-5173.')}`;
    }
    
    // Production: frontend and backend on same domain (reverse proxy setup)
    return `${protocol}://${host}`;
  }
  
  // Fallback: use environment variable or localhost
  return process.env.FRONTEND_URL || 'http://localhost:5173';
};

// Google OAuth2 setup - using dynamic redirect URI
// Note: All possible redirect URIs must be registered in Google Cloud Console
const getOAuthClient = (req = null) => {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    getRedirectUri(req)
  );
};

// Nodemailer transporter setup
const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// Generate alphanumeric verification code
const generateVerificationCode = (length = 6) => {
  let result = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    result += characters[bytes[i] % characters.length];
  }
  return result;
};

// Codes are issued upper-case; people often type them lower-case or with stray spaces.
const normalizeCode = (code) => String(code ?? '').trim().toUpperCase();

// Send verification email
// Local development without SMTP: AUTH_DEV_LOG_CODES=true prints the code to the server log
// instead of emailing it. app.js refuses to start with this switch on in production.
const devLogCodes = () =>
  String(process.env.AUTH_DEV_LOG_CODES).toLowerCase() === 'true' && process.env.NODE_ENV !== 'production';

const sendVerificationEmail = async (email, code) => {
  if (devLogCodes()) {
    console.log(`[dev] verification code for ${email}: ${code}`);
    return true;
  }
  try {
    await transporter.sendMail({
      from: `"FLAME STS" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Your Verification Code',
      html: `
        <h2>FLAME STS Verification Code</h2>
        <p>Your verification code is: <strong>${code}</strong></p>
        <p>This code will expire in 10 minutes.</p>
        <p>If you did not request this, please ignore this email.</p>
      `,
    });
    return true;
  } catch (error) {
    console.error('❌ Email sending error (check EMAIL_USER / EMAIL_PASS in backend/.env):', error);
    return false;
  }
};

// Generate 2FA secret
const generate2FASecret = () => {
  return speakeasy.generateSecret({ length: 20 });
};

// Fetch 2FA setting from RoleSetting based on role_id
const get2FASettingForRole = async (roleId) => {
  const setting = await RoleSetting.findOne({
    where: {
      role_id: roleId,
      setting_key: '2fa_enabled'
    }
  });
  return setting ? setting.setting_value === 'true' : false;
};

// Verify 2FA code
const verify2FACode = (secret, code) => {
  return speakeasy.totp.verify({
    secret: secret.base32,
    encoding: 'base32',
    token: code,
    window: 1,
  });
};

// Device fingerprint hashing function
const getFingerprintHash = (deviceId, userAgent, salt) => {
  const raw = `${deviceId}|${userAgent}|${salt}`;
  return CryptoJS.SHA256(raw).toString();
};

// The device id the client reports: body (login/verify/refresh calls) or x-device-id header.
// req.body can be undefined for some requests, so never dereference it directly.
const getRequestDeviceId = (req) => req.body?.deviceId || req.headers['x-device-id'] || 'unknown';

// Generate encrypted access JWT with fingerprint and expiration.
// deviceIdOverride is used by the Google redirect flow, where the browser's device id
// travels through the OAuth `state` parameter instead of the request body.
const generateEncryptedAccessToken = (user, req, deviceIdOverride) => {
  const deviceId = deviceIdOverride || getRequestDeviceId(req);
  const userAgent = req.headers['user-agent'] || '';
  const fingerprintHash = getFingerprintHash(deviceId, userAgent, user.id.toString());
  const payload = {
    userId: user.id,
    role: user.Role.name,
    fpHash: fingerprintHash
  };
  // Read expiry from env (default 45 minutes)
  const expiryMinutes = parseInt(process.env.ACCESS_TOKEN_EXPIRY) || 45;
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: `${expiryMinutes}m` });
  const decoded = jwt.decode(token);
  const exp = decoded.exp;
  if (!process.env.TOKEN_ENCRYPTION_KEY) {
    throw new Error('TOKEN_ENCRYPTION_KEY is not set');
  }
  const encryptedToken = CryptoJS.AES.encrypt(token, process.env.TOKEN_ENCRYPTION_KEY).toString();
  return { encryptedToken, exp, fingerprintHash };
};

// Generate refresh token
const generateRefreshToken = () => {
  return crypto.randomBytes(64).toString('hex');
};

const refreshTtlDays = () => parseInt(process.env.REFRESH_TOKEN_EXPIRY) || 7;

// Cookie options for the refresh token. Cross-origin HTTPS needs SameSite=None;Secure,
// plain-HTTP local development needs Lax. Used for set AND clear so they always match.
const refreshCookieOptions = (req) => {
  const isSecure = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
  };
};

// Create the access token + refresh token pair, remember the refresh token server-side and
// set it as an httpOnly cookie. Every login path (verify code, 2FA, Google, refresh) uses this
// so they can't drift apart again (the 2FA path used to set a Secure/SameSite=Strict cookie
// that browsers dropped on cross-origin or plain-HTTP setups).
const startSession = async (req, res, user, deviceIdOverride) => {
  const { encryptedToken, exp, fingerprintHash } = generateEncryptedAccessToken(user, req, deviceIdOverride);
  const refreshToken = generateRefreshToken();
  await store.set(
    `refresh:${refreshToken}`,
    JSON.stringify({ userId: user.id, fpHash: fingerprintHash }),
    { EX: refreshTtlDays() * 86400 }
  );
  res.cookie('refreshToken', refreshToken, {
    ...refreshCookieOptions(req),
    maxAge: refreshTtlDays() * 86400 * 1000,
  });
  return { encryptedToken, exp };
};

const publicUser = (user) => ({
  id: user.id,
  username: user.username,
  email: user.email,
  role: user.Role.name,
  counterId: user.CounterId,
});

// Fail early (before emailing a code or burning a one-time code) when the server can't issue tokens.
const authConfigError = () => {
  if (!process.env.JWT_SECRET) return 'JWT_SECRET is missing';
  if (!process.env.TOKEN_ENCRYPTION_KEY) return 'TOKEN_ENCRYPTION_KEY is missing';
  return null;
};

// Valid bcrypt hash used to keep response time constant when the account doesn't exist
// or has no password (e.g. Google-only accounts).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

// Define roles that can use Google Sign-In (all roles can also use email/password)
const googleSignInRoles = ['admin', 'user'];

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_TIME = 7200; // 2 hours in seconds
const MAX_VERIFY_ATTEMPTS = 5;
const VERIFY_LOCK_TIME = 7200; // 2 hours
const MAX_2FA_ATTEMPTS = 5;
const _2FA_LOCK_TIME = 7200; // 2 hours
const PENDING_2FA_TTL = 600; // seconds a user has to finish 2FA after passing the earlier step

// Count a failed attempt and lock the key once the limit is reached.
const recordFailedAttempt = async (attemptKey, lockKey, max, lockTime) => {
  const attempts = await store.incr(attemptKey);
  if (attempts === 1) {
    await store.expire(attemptKey, 3600);
  }
  if (attempts >= max) {
    await store.set(lockKey, 'locked', { EX: lockTime });
    await store.del(attemptKey);
  }
};

const authController = {
  async createAccount(req, res) {
    try {
      const { username, email, password, roleName } = req.body;
      
      // Validation
      if (!username || !email || !password || !roleName) {
        return res.status(400).json({ message: 'All fields are required (username, email, password, roleName)' });
      }
      
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ message: 'Invalid email format' });
      }
      
      if (password.length < 8) {
        return res.status(400).json({ message: 'Password must be at least 8 characters long' });
      }
      
      // Check if user already exists
      const existingUser = await User.findOne({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }
      
      // Validate role
      const role = await Role.findOne({ where: { name: roleName } });
      if (!role) {
        return res.status(400).json({ message: `Invalid role: ${roleName}. Available roles: admin, user, RC` });
      }
      
      // Get next available UserID
      const maxUserIdResult = await User.findOne({
        attributes: [[sequelize.fn('MAX', sequelize.col('UserID')), 'maxUserId']],
        raw: true
      });
      const nextUserId = (maxUserIdResult?.maxUserId || 0) + 1;
      
      // Create user (password is hashed by the User.beforeCreate hook)
      const user = await User.create({
        UserID: nextUserId,
        username,
        email,
        password,
        roleId: role.id
      });
      
      res.status(201).json({ 
        message: 'Account created successfully',
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: roleName
        }
      });
    } catch (error) {
      console.error('Create account error:', error);
      res.status(500).json({ message: 'Error creating account', error: error.message });
    }
  },

  async register(req, res) {
    try {
      const { username, email, password } = req.body;
      if (!username || !email || !password) {
        return res.status(400).json({ message: 'All fields are required' });
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ message: 'Invalid email format' });
      }
      const existingUser = await User.findOne({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ message: 'User already exists' });
      }
      const defaultRole = await Role.findOne({ where: { name: 'user' } });
      if (!defaultRole) {
        return res.status(500).json({ message: 'Default role not found' });
      }
      
      // Get next available UserID
      const maxUserIdResult = await User.findOne({
        attributes: [[sequelize.fn('MAX', sequelize.col('UserID')), 'maxUserId']],
        raw: true
      });
      const nextUserId = (maxUserIdResult?.maxUserId || 0) + 1;
      
      const user = await User.create({
        UserID: nextUserId,
        username,
        email,
        password,
        roleId: defaultRole.id
      });
      res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ message: 'Error registering user', error: error.message });
    }
  },

  async login(req, res) {
    try {
      const { password } = req.body;
      if (!req.body.email || typeof req.body.email !== 'string') {
        return res.status(400).json({ message: 'Email is required' });
      }
      const email = req.body.email.trim();
      if (!email) {
        return res.status(400).json({ message: 'Email is required' });
      }
      const configError = authConfigError();
      if (configError) {
        console.error(`Server configuration error: ${configError}`);
        return res.status(500).json({ message: `Server configuration error: ${configError}` });
      }
      const lockKey = `lock:login:${email.toLowerCase()}`;
      const isLocked = await store.exists(lockKey);
      if (isLocked) {
        return res.status(403).json({ message: 'Account locked due to multiple failed attempts. Please try again in 2 hours.' });
      }
      const user = await User.findOne({
        where: { email },
        include: [{ model: Role }]
      });
      const attemptKey = `attempt:login:${email.toLowerCase()}`;
      if (!user || !user.Role) {
        // Mitigate timing attacks
        await bcrypt.compare('dummy', DUMMY_HASH);
        await recordFailedAttempt(attemptKey, lockKey, MAX_LOGIN_ATTEMPTS, LOGIN_LOCK_TIME);
        return res.status(401).json({ message: 'Invalid credentials' });
      }
      // Allow admin and user roles to use email/password login
      if (user.Role.name === 'admin' || user.Role.name === 'user') {
        if (!password || typeof password !== 'string') {
          return res.status(400).json({ message: 'Password is required for this role' });
        }
        // Accounts without a password (e.g. Google-only) would make bcrypt.compare throw
        // and surface as a 500; treat them as a normal failed login instead.
        const passwordMatches = await bcrypt.compare(password, user.password || DUMMY_HASH);
        if (!user.password || !passwordMatches) {
          await recordFailedAttempt(attemptKey, lockKey, MAX_LOGIN_ATTEMPTS, LOGIN_LOCK_TIME);
          return res.status(401).json({ message: 'Invalid credentials' });
        }
        // Reset attempts on success
        await store.del(attemptKey);
        // Checked after the password so we don't reveal which emails are deactivated.
        if (user.isActive === false) {
          return res.status(403).json({ message: 'This account has been deactivated. Please contact an administrator.' });
        }
        const verificationCode = generateVerificationCode();
        const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);
        const hashedCode = await bcrypt.hash(verificationCode, 10);
        await user.update({
          verificationToken: hashedCode,
          tokenExpires,
        });
        const emailSent = await sendVerificationEmail(email, verificationCode);
        if (!emailSent) {
          return res.status(500).json({ message: 'Failed to send verification email' });
        }
        return res.json({
          message: 'verify',
          email,
          userId: user.id,
        });
      } else {
        return res.status(403).json({ message: 'Unsupported role for this login method' });
      }
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ message: 'Error logging in', error: error.message });
    }
  },

  async verifyCode(req, res) {
    const { userId } = req.body;
    const code = normalizeCode(req.body.code);
    if (!userId || !code) {
      return res.status(400).json({ message: 'User ID and code are required' });
    }
    try {
      // Check before consuming the one-time code, so a config problem doesn't also cost the user their code.
      const configError = authConfigError();
      if (configError) {
        console.error(`Server configuration error: ${configError}`);
        return res.status(500).json({ message: `Server configuration error: ${configError}` });
      }
      const lockKey = `lock:verify:${userId}`;
      const isLocked = await store.exists(lockKey);
      if (isLocked) {
        return res.status(403).json({ message: 'Too many failed attempts. Please try again in 2 hours.' });
      }
      const user = await User.findByPk(userId, { include: [{ model: Role }] });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      const attemptKey = `attempt:verify:${userId}`;
      if (!user.verificationToken || !(await bcrypt.compare(code, user.verificationToken))) {
        await recordFailedAttempt(attemptKey, lockKey, MAX_VERIFY_ATTEMPTS, VERIFY_LOCK_TIME);
        return res.status(401).json({ message: 'Invalid verification code' });
      }
      if (!user.tokenExpires || new Date() > user.tokenExpires) {
        return res.status(401).json({ message: 'Verification code has expired' });
      }
      // Reset attempts on success
      await store.del(attemptKey);
      await user.update({
        verificationToken: null,
        tokenExpires: null,
      });
      if (user.Role.name === 'admin' || user.Role.name === 'user') {
        if (user.isActive === false) {
          return res.status(403).json({ message: 'This account has been deactivated. Please contact an administrator.' });
        }
        const is2FAEnabled = await get2FASettingForRole(user.Role.id);
        if (is2FAEnabled) {
          // Remember that this user passed password + email code, so /verify-2fa can't be
          // called on its own with just a user id and a TOTP code.
          await store.set(`pending:2fa:${user.id}`, '1', { EX: PENDING_2FA_TTL });
          if (!user.two_fa_setup) {
            const secret = generate2FASecret();
            await user.update({ two_fa_secret: secret.base32 });
            return res.json({ message: '2fa_setup', userId: user.id, secret: secret.base32 });
          }
          return res.json({ message: '2fa_required', userId: user.id });
        }
        const { encryptedToken, exp } = await startSession(req, res, user);
        return res.json({
          message: 'success',
          token: encryptedToken,
          expiresAt: exp,
          user: publicUser(user),
        });
      } else {
        return res.status(403).json({ message: 'Unsupported role for this login method' });
      }
    } catch (error) {
      console.error('Verify code error:', error);
      res.status(500).json({ message: 'Error verifying code', error: error.message });
    }
  },

  async resendVerificationCode(req, res) {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ message: 'User ID is required' });
    }
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      const verificationCode = generateVerificationCode();
      const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);
      const hashedCode = await bcrypt.hash(verificationCode, 10);
      await user.update({
        verificationToken: hashedCode,
        tokenExpires,
      });
      const emailSent = await sendVerificationEmail(user.email, verificationCode);
      if (!emailSent) {
        return res.status(500).json({ message: 'Failed to send verification email' });
      }
      return res.json({ message: 'Verification code resent successfully' });
    } catch (error) {
      console.error('Resend verification code error:', error);
      res.status(500).json({ message: 'Error resending verification code', error: error.message });
    }
  },

  async verify2FA(req, res) {
    const { userId } = req.body;
    const code = String(req.body.code ?? '').trim();
    if (!userId || !code) {
      return res.status(400).json({ message: 'User ID and code are required' });
    }
    try {
      const configError = authConfigError();
      if (configError) {
        console.error(`Server configuration error: ${configError}`);
        return res.status(500).json({ message: `Server configuration error: ${configError}` });
      }
      const lockKey = `lock:2fa:${userId}`;
      const isLocked = await store.exists(lockKey);
      if (isLocked) {
        return res.status(403).json({ message: 'Too many failed attempts. Please try again in 2 hours.' });
      }
      // Must have completed password + email-code verification moments ago.
      const pendingKey = `pending:2fa:${userId}`;
      if (!(await store.exists(pendingKey))) {
        return res.status(401).json({ message: 'Your login session has expired. Please log in again.' });
      }
      const user = await User.findByPk(userId, { include: [{ model: Role }] });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      const attemptKey = `attempt:2fa:${userId}`;
      const verified = verify2FACode({ base32: user.two_fa_secret }, code);
      if (!verified) {
        await recordFailedAttempt(attemptKey, lockKey, MAX_2FA_ATTEMPTS, _2FA_LOCK_TIME);
        return res.status(401).json({ message: 'Invalid 2FA code' });
      }
      // Reset attempts on success
      await store.del(attemptKey);
      await store.del(pendingKey);
      if (!user.two_fa_setup) {
        await user.update({ two_fa_setup: true });
      }
      const { encryptedToken, exp } = await startSession(req, res, user);
      return res.json({
        message: 'success',
        token: encryptedToken,
        expiresAt: exp,
        user: publicUser(user),
      });
    } catch (error) {
      console.error('Verify 2FA error:', error);
      res.status(500).json({ message: 'Error verifying 2FA', error: error.message });
    }
  },

  async refresh(req, res) {
    const refreshToken = req.cookies.refreshToken;
    if (!refreshToken) {
      return res.status(400).json({ message: 'Refresh token is required' });
    }
    try {
      const stored = await store.get(`refresh:${refreshToken}`);
      if (!stored) {
        return res.status(401).json({ message: 'Invalid refresh token' });
      }
      const parsed = JSON.parse(stored);
      const userId = parsed.userId;
      const storedFpHash = parsed.fpHash;
      const userAgent = req.headers['user-agent'] || '';
      const recomputedFpHash = getFingerprintHash(getRequestDeviceId(req), userAgent, userId.toString());
      if (recomputedFpHash !== storedFpHash) {
        return res.status(401).json({ message: 'Device mismatch' });
      }
      const user = await User.findByPk(userId, { include: [{ model: Role }] });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      // Rotate: the old refresh token is always consumed.
      await store.del(`refresh:${refreshToken}`);
      if (user.isActive === false) {
        return res.status(403).json({ message: 'This account has been deactivated.' });
      }
      const { encryptedToken, exp } = await startSession(req, res, user);
      return res.json({
        message: 'success',
        token: encryptedToken,
        expiresAt: exp,
        user: publicUser(user),
      });
    } catch (error) {
      console.error('Refresh error:', error);
      res.status(500).json({ message: 'Error refreshing token', error: error.message });
    }
  },

  async googleSignIn(req, res) {
    const oAuth2Client = getOAuthClient(req);
    // The browser can't send a body/header on the redirect back from Google, so the
    // device id rides along in `state` and is used to bind the session in the callback.
    const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId.slice(0, 200) : undefined;
    const authUrl = oAuth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
      ],
      state: JSON.stringify({ googleSignIn: true, deviceId })
    });
    res.json({ url: authUrl });
  },

  async googleCallback(req, res) {
    const { code, state } = req.query;
    if (!code) {
      return res.status(400).json({ message: 'Missing code in callback' });
    }
    try {
      const frontendUrl = getFrontendUrl(req);
      const loginError = (message) => res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(message)}`);

      let deviceId;
      try {
        const parsedState = JSON.parse(state || '{}');
        if (typeof parsedState.deviceId === 'string') {
          deviceId = parsedState.deviceId.slice(0, 200);
        }
      } catch (_) {
        // Malformed state: fall back to the default device id.
      }

      const configError = authConfigError();
      if (configError) {
        console.error(`Server configuration error: ${configError}`);
        return loginError('Server configuration error. Please contact an administrator.');
      }

      const oAuth2Client = getOAuthClient(req);
      const { tokens } = await oAuth2Client.getToken(code);
      oAuth2Client.setCredentials(tokens);
      const oauth2 = google.oauth2({ version: 'v2', auth: oAuth2Client });
      const userInfo = await oauth2.userinfo.get();
      const googleEmail = userInfo.data.email;
      const user = await User.findOne({ where: { email: googleEmail }, include: [{ model: Role }] });
      if (!user) {
        return loginError('Email not found. Please contact administrators for registration');
      }
      if (!user.Role || !googleSignInRoles.includes(user.Role.name)) {
        return loginError('Your role does not support Google Sign-In. Please use email and password to log in.');
      }
      if (user.isActive === false) {
        return loginError('This account has been deactivated. Please contact an administrator.');
      }
      await user.update({
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || null,
        expiry_date: tokens.expiry_date ? new Date(tokens.expiry_date) : null
      });
      const { encryptedToken, exp } = await startSession(req, res, user, deviceId);
      return res.redirect(
        302,
        `${frontendUrl}/login?token=${encodeURIComponent(encryptedToken)}&expiresAt=${exp}&user=${encodeURIComponent(JSON.stringify(publicUser(user)))}`
      );
    } catch (error) {
      console.error('Google callback error:', error);
      res.status(500).json({ message: 'Error in Google callback', error: error.message });
    }
  },

  async logout(req, res) {
    const encryptedToken = req.headers.authorization?.split(' ')[1];
    const refreshToken = req.cookies.refreshToken;
    if (!encryptedToken) {
      return res.status(400).json({ message: 'No token provided' });
    }
    try {
      const bytes = CryptoJS.AES.decrypt(encryptedToken, process.env.TOKEN_ENCRYPTION_KEY);
      const token = bytes.toString(CryptoJS.enc.Utf8);
      if (!token) {
        return res.status(400).json({ message: 'Invalid token' });
      }
      const decoded = jwt.decode(token);
      if (!decoded || !decoded.exp) {
        return res.status(400).json({ message: 'Invalid token' });
      }
      const currentTime = Math.floor(Date.now() / 1000);
      const ttl = decoded.exp - currentTime;
      if (ttl > 0) {
        await store.set(token, 'revoked', { EX: ttl });
      }
      if (refreshToken) {
        await store.del(`refresh:${refreshToken}`);
      }
      // Must use the same attributes the cookie was set with, otherwise browsers keep it.
      res.clearCookie('refreshToken', refreshCookieOptions(req));
      res.json({ message: 'Logged out successfully' });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ message: 'Error logging out', error: error.message });
    }
  },

  async getProfile(req, res) {
    try {
      const user = await User.findByPk(req.user.userId, {
        include: [{ model: Role }],
        attributes: { exclude: ['password', 'access_token', 'refresh_token', 'two_fa_secret', 'verificationToken'] }
      });
      res.json(user);
    } catch (error) {
      console.error('Get profile error:', error);
      res.status(500).json({ message: 'Error fetching profile', error: error.message });
    }
  },

  async forgotPassword(req, res) {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ message: 'Email is required' });
      }
      const lockKey = `lock:forgot:${email.toLowerCase()}`;
      const isLocked = await store.exists(lockKey);
      if (isLocked) {
        return res.status(403).json({ message: 'Too many requests. Please try again later.' });
      }
      const user = await User.findOne({ where: { email } });
      let emailSent = false;
      if (user && user.password) {
        const verificationCode = generateVerificationCode();
        const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);
        const hashedCode = await bcrypt.hash(verificationCode, 10);
        await user.update({
          verificationToken: hashedCode,
          tokenExpires,
        });
        emailSent = await sendVerificationEmail(email, verificationCode);
      }
      if (user && !emailSent) {
        return res.status(500).json({ message: 'Failed to send verification email' });
      }
      // Always return the same message
      return res.json({ message: 'If the email exists, a verification code has been sent', userId: user ? user.id : null });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ message: 'Error processing forgot password request', error: error.message });
    }
  },

  async verifyResetCode(req, res) {
    try {
      const { email } = req.body;
      const code = normalizeCode(req.body.code);
      if (!email || !code) {
        return res.status(400).json({ message: 'Email and code are required' });
      }
      const user = await User.findOne({ where: { email } });
      const attemptKey = `attempt:reset:${email.toLowerCase()}`;
      const lockKey = `lock:reset:${email.toLowerCase()}`;
      const isLocked = await store.exists(lockKey);
      if (isLocked) {
        return res.status(403).json({ message: 'Too many failed attempts. Please try again in 2 hours.' });
      }
      if (!user) {
        await recordFailedAttempt(attemptKey, lockKey, MAX_VERIFY_ATTEMPTS, VERIFY_LOCK_TIME);
        return res.status(401).json({ message: 'Invalid verification code' });
      }
      if (!user.verificationToken || !(await bcrypt.compare(code, user.verificationToken))) {
        await recordFailedAttempt(attemptKey, lockKey, MAX_VERIFY_ATTEMPTS, VERIFY_LOCK_TIME);
        return res.status(401).json({ message: 'Invalid verification code' });
      }
      if (!user.tokenExpires || new Date() > user.tokenExpires) {
        return res.status(401).json({ message: 'Verification code has expired' });
      }
      await store.del(attemptKey);
      await user.update({
        verificationToken: null,
        tokenExpires: null,
      });
      if (user.two_fa_setup) {
        // The reset can only continue through /verify-reset-2fa for the next few minutes,
        // and only for a user who just proved they own the email.
        await store.set(`pending:reset2fa:${user.id}`, '1', { EX: PENDING_2FA_TTL });
        return res.json({ message: '2fa_required', userId: user.id });
      } else {
        const resetToken = crypto.randomBytes(32).toString('hex');
        const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);
        await user.update({
          verificationToken: resetToken,
          tokenExpires,
        });
        return res.json({ message: 'proceed_to_reset', resetToken });
      }
    } catch (error) {
      console.error('Verify reset code error:', error);
      res.status(500).json({ message: 'Error verifying code', error: error.message });
    }
  },

  async verifyReset2FA(req, res) {
    try {
      const { userId } = req.body;
      const code = String(req.body.code ?? '').trim();
      if (!userId || !code) {
        return res.status(400).json({ message: 'User ID and 2FA code are required' });
      }
      const lockKey = `lock:reset2fa:${userId}`;
      const isLocked = await store.exists(lockKey);
      if (isLocked) {
        return res.status(403).json({ message: 'Too many failed attempts. Please try again in 2 hours.' });
      }
      const pendingKey = `pending:reset2fa:${userId}`;
      if (!(await store.exists(pendingKey))) {
        return res.status(401).json({ message: 'Your password reset session has expired. Please start again.' });
      }
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      const attemptKey = `attempt:reset2fa:${userId}`;
      const verified = verify2FACode({ base32: user.two_fa_secret }, code);
      if (!verified) {
        await recordFailedAttempt(attemptKey, lockKey, MAX_2FA_ATTEMPTS, _2FA_LOCK_TIME);
        return res.status(401).json({ message: 'Invalid 2FA code' });
      }
      await store.del(attemptKey);
      await store.del(pendingKey);
      const resetToken = crypto.randomBytes(32).toString('hex');
      const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);
      await user.update({
        verificationToken: resetToken,
        tokenExpires,
      });
      return res.json({ message: 'proceed_to_reset', resetToken });
    } catch (error) {
      console.error('Verify reset 2FA error:', error);
      res.status(500).json({ message: 'Error verifying 2FA', error: error.message });
    }
  },

  async resetPassword(req, res) {
    try {
      const { resetToken, newPassword } = req.body;
      if (!resetToken || !newPassword) {
        return res.status(400).json({ message: 'Reset token and new password are required' });
      }
      const user = await User.findOne({
        where: {
          verificationToken: resetToken,
          tokenExpires: { [Op.gt]: new Date() },
        },
      });
      if (!user) {
        return res.status(401).json({ message: 'Invalid or expired reset token' });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ message: 'Password must be at least 8 characters long' });
      }
      const passwordRegex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*])/;
      if (!passwordRegex.test(newPassword)) {
        return res.status(400).json({ message: 'Password must include letters, numbers, and symbols' });
      }
      // Pass the PLAIN password: the User.beforeUpdate hook hashes it. Hashing here as well
      // meant the stored value was a hash of a hash, so nobody could log in after a reset.
      await user.update({
        password: newPassword,
        verificationToken: null,
        tokenExpires: null,
      });
      // They just proved ownership of the mailbox, so lift any failed-login lockout.
      const emailKey = String(user.email).toLowerCase();
      await store.del(`lock:login:${emailKey}`);
      await store.del(`attempt:login:${emailKey}`);
      return res.json({ message: 'Password reset successfully' });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ message: 'Error resetting password', error: error.message });
    }
  },

  async initiateGoogleSignIn(req, res) {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ message: 'Email is required' });
      }
      const user = await User.findOne({ where: { email }, include: [{ model: Role }] });
      let emailSent = false;
      if (user && googleSignInRoles.includes(user.Role.name)) {
        const verificationCode = generateVerificationCode();
        const tokenExpires = new Date(Date.now() + 10 * 60 * 1000);
        const hashedCode = await bcrypt.hash(verificationCode, 10);
        await user.update({
          verificationToken: hashedCode,
          tokenExpires,
        });
        emailSent = await sendVerificationEmail(email, verificationCode);
      }
      if (user && !emailSent) {
        return res.status(500).json({ message: 'Failed to send verification email' });
      }
      // Always return the same message to prevent enumeration
      return res.json({ message: 'If the email is registered for Google Sign-In, a verification code has been sent', userId: user ? user.id : null });
    } catch (error) {
      console.error('Initiate Google Sign-In error:', error);
      res.status(500).json({ message: 'Error initiating Google Sign-In', error: error.message });
    }
  },

  async verifyGoogleSignInCode(req, res) {
    try {
      const { userId } = req.body;
      const code = normalizeCode(req.body.code);
      if (!userId || !code) {
        return res.status(400).json({ message: 'User ID and code are required' });
      }
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      if (!user.verificationToken || !(await bcrypt.compare(code, user.verificationToken))) {
        return res.status(401).json({ message: 'Invalid verification code' });
      }
      if (!user.tokenExpires || new Date() > user.tokenExpires) {
        return res.status(401).json({ message: 'Verification code has expired' });
      }
      await user.update({
        verificationToken: null,
        tokenExpires: null,
      });
      return res.json({ status: 'proceed' });
    } catch (error) {
      console.error('Verify Google Sign-In code error:', error);
      res.status(500).json({ message: 'Error verifying code', error: error.message });
    }
  }
};

module.exports = authController;
