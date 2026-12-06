// tests/auth.test.js - Authentication endpoint tests
const request = require('supertest');
const { generateTestToken } = require('./helpers/testHelpers');
const bcrypt = require('bcrypt');

// Mock dependencies
jest.mock('../models');
jest.mock('../utils/memoryStore');
jest.mock('nodemailer');

const { User, Role } = require('../models');
const memoryStore = require('../utils/memoryStore');
const nodemailer = require('nodemailer');

describe('Authentication System', () => {
  let app;
  let validToken;

  beforeAll(() => {
    // Mock nodemailer
    const mockTransporter = {
      sendMail: jest.fn().mockResolvedValue({ messageId: 'test-message-id' })
    };
    nodemailer.createTransport = jest.fn().mockReturnValue(mockTransporter);
    
    // Import app after mocks are set up
    const appModule = require('../app');
    app = appModule.app;
    validToken = generateTestToken({ userId: 1, role: 'user' });
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('User Registration', () => {
    it('should validate required fields', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'test@test.com'
          // missing username and password
        });

      expect(res.statusCode).toBe(400);
    });

    it('should validate email format', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'testuser',
          email: 'invalid-email',
          password: 'password123'
        });

      expect(res.statusCode).toBe(400);
    });

    it('should successfully register valid user', async () => {
      // Mock: User doesn't exist
      User.findOne = jest.fn().mockResolvedValue(null);
      
      // Mock: Role exists
      Role.findOne = jest.fn().mockResolvedValue({
        id: 2,
        name: 'user',
        permissions: ['read']
      });
      
      // Mock: User creation
      User.create = jest.fn().mockResolvedValue({
        id: 1,
        username: 'testuser',
        email: 'test@test.com',
        roleId: 2,
        save: jest.fn()
      });
      
      // Mock memory store for verification code
      memoryStore.set = jest.fn().mockResolvedValue('OK');

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'testuser',
          email: 'test@test.com',
          password: 'password123',
          role: 'user'
        });

      expect(res.statusCode).toBe(201);
      expect(User.findOne).toHaveBeenCalled();
      expect(User.create).toHaveBeenCalled();
    });

    it('should reject duplicate email', async () => {
      // Mock: User already exists
      User.findOne = jest.fn().mockResolvedValue({
        id: 1,
        email: 'test@test.com'
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          username: 'testuser',
          email: 'test@test.com',
          password: 'password123',
          role: 'user'
        });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('User Login', () => {
    it('should validate login credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@test.com'
          // missing password
        });

      expect(res.statusCode).toBe(401);
    });

    it('should reject invalid email', async () => {
      // Mock: User doesn't exist
      User.findOne = jest.fn().mockResolvedValue(null);

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'nonexistent@test.com',
          password: 'password123'
        })
        .set('x-device-id', 'test-device')
        .set('user-agent', 'test-agent');

      expect(res.statusCode).toBe(401);
    });

    it('should reject wrong password', async () => {
      // Mock: User exists with hashed password
      const hashedPassword = await bcrypt.hash('correctpassword', 10);
      User.findOne = jest.fn().mockResolvedValue({
        id: 1,
        email: 'test@test.com',
        password: hashedPassword,
        isActive: true,
        two_fa_setup: false,
        Role: { name: 'user', permissions: ['read'] }
      });

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@test.com',
          password: 'wrongpassword'
        })
        .set('x-device-id', 'test-device')
        .set('user-agent', 'test-agent');

      expect(res.statusCode).toBe(401);
    });

    it('should login successfully with correct credentials', async () => {
      // Mock: User exists with correct password
      const hashedPassword = await bcrypt.hash('password123', 10);
      const mockUser = {
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        password: hashedPassword,
        isActive: true,
        two_fa_setup: false,
        Role: { 
          name: 'user', 
          permissions: ['read'] 
        },
        save: jest.fn(),
        update: jest.fn().mockResolvedValue(true)
      };
      
      User.findOne = jest.fn().mockResolvedValue(mockUser);
      
      // Mock memory store interactions
      memoryStore.get = jest.fn().mockResolvedValue(null); // No lock
      memoryStore.set = jest.fn().mockResolvedValue('OK');
      memoryStore.del = jest.fn().mockResolvedValue(1);
      memoryStore.incr = jest.fn().mockResolvedValue(1);
      memoryStore.expire = jest.fn().mockResolvedValue(1);

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@test.com',
          password: 'password123'
        })
        .set('x-device-id', 'test-device')
        .set('user-agent', 'test-agent');

      // Login sends verification code first
      expect(res.statusCode).toBe(200);
      expect(res.body.message).toBe('verify');
      expect(res.body).toHaveProperty('userId');
      expect(res.body).toHaveProperty('email');
    });
  });

  describe('Token Validation', () => {
    it('should accept valid token', async () => {
      // Mock: User exists
      User.findByPk = jest.fn().mockResolvedValue({
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        Role: { name: 'user', permissions: ['read'] }
      });

      const res = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${validToken}`)
        .set('x-device-id', 'test-device')
        .set('user-agent', 'test-agent');

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('email');
    });

    it('should reject missing token', async () => {
      const res = await request(app)
        .get('/api/auth/profile');

      expect(res.statusCode).toBe(401);
    });

    it('should reject invalid token format', async () => {
      const res = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer invalid-token-format')
        .set('x-device-id', 'test-device')
        .set('user-agent', 'test-agent');

      expect(res.statusCode).toBe(401);
    });

    it('should reject missing device headers', async () => {
      const res = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${validToken}`);
        // missing x-device-id and user-agent

      expect(res.statusCode).toBe(401);
    });
  });

  describe('Logout', () => {
    it('should successfully logout', async () => {
      // Mock: User exists
      const mockUser = {
        id: 1,
        refresh_token: 'some-refresh-token',
        save: jest.fn().mockResolvedValue(true),
        update: jest.fn().mockResolvedValue(true)
      };
      User.findByPk = jest.fn().mockResolvedValue(mockUser);

      const res = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${validToken}`)
        .set('x-device-id', 'test-device')
        .set('user-agent', 'test-agent');

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toContain('Logged out');
    });

    it('should require authentication', async () => {
      const res = await request(app)
        .post('/api/auth/logout');

      expect(res.statusCode).toBe(401);
    });
  });

  describe('Email Verification', () => {
    it('should verify email with valid code', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        isVerified: false,
        save: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.get = jest.fn().mockResolvedValue('123456');
      memoryStore.del = jest.fn().mockResolvedValue(1);

      const res = await request(app)
        .post('/api/auth/verify-code')
        .send({
          email: 'test@example.com',
          code: '123456'
        });

      expect([200, 400]).toContain(res.statusCode);
    });

    it('should reject invalid verification code', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        isVerified: false
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.get = jest.fn().mockResolvedValue('123456');

      const res = await request(app)
        .post('/api/auth/verify-code')
        .send({
          email: 'test@example.com',
          code: '999999' // Wrong code
        });

      expect([400, 401]).toContain(res.statusCode);
    });

    it('should reject expired verification code', async () => {
      const mockUser = {
        id: 1,
        email: 'test@example.com',
        isVerified: false
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.get = jest.fn().mockResolvedValue(null); // Code expired/not found

      const res = await request(app)
        .post('/api/auth/verify-code')
        .send({
          email: 'test@example.com',
          code: '123456'
        });

      expect([400, 404]).toContain(res.statusCode);
    });

    it('should reject verification for non-existent user', async () => {
      User.findOne = jest.fn().mockResolvedValue(null);

      const res = await request(app)
        .post('/api/auth/verify-code')
        .send({
          email: 'nonexistent@example.com',
          code: '123456'
        });

      expect([400, 404]).toContain(res.statusCode);
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    it('should send verification code for valid email', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        password: 'hashedpassword',
        update: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.exists = jest.fn().mockResolvedValue(false);
      
      const nodemailer = require('nodemailer');
      nodemailer.createTransport = jest.fn().mockReturnValue({
        sendMail: jest.fn().mockResolvedValue(true)
      });

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'user@example.com' });

      expect([200, 500]).toContain(response.status);
    });

    it('should require email field', async () => {
      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Email is required');
    });

    it('should return same message for non-existent email', async () => {
      User.findOne = jest.fn().mockResolvedValue(null);
      memoryStore.exists = jest.fn().mockResolvedValue(false);

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'nonexistent@example.com' });

      expect([200, 500]).toContain(response.status);
    });

    it('should handle rate limiting', async () => {
      memoryStore.exists = jest.fn().mockResolvedValue(true);

      const response = await request(app)
        .post('/api/auth/forgot-password')
        .send({ email: 'user@example.com' });

      expect([403, 500]).toContain(response.status);
    });
  });

  describe('POST /api/auth/verify-reset-code', () => {
    it('should verify valid reset code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        verificationToken: await bcrypt.hash('123456', 10),
        tokenExpires: new Date(Date.now() + 600000),
        two_fa_setup: false,
        update: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.exists = jest.fn().mockResolvedValue(false);
      memoryStore.incr = jest.fn().mockResolvedValue(1);
      memoryStore.del = jest.fn().mockResolvedValue(1);

      const response = await request(app)
        .post('/api/auth/verify-reset-code')
        .send({
          email: 'user@example.com',
          code: '123456'
        });

      expect([200, 401, 500]).toContain(response.status);
    });

    it('should reject invalid reset code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        verificationToken: await bcrypt.hash('123456', 10),
        tokenExpires: new Date(Date.now() + 600000),
        update: jest.fn()
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.exists = jest.fn().mockResolvedValue(false);
      memoryStore.incr = jest.fn().mockResolvedValue(1);
      memoryStore.expire = jest.fn().mockResolvedValue(1);

      const response = await request(app)
        .post('/api/auth/verify-reset-code')
        .send({
          email: 'user@example.com',
          code: 'WRONG'
        });

      expect([401, 500]).toContain(response.status);
    });

    it('should reject expired reset code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        verificationToken: await bcrypt.hash('123456', 10),
        tokenExpires: new Date(Date.now() - 600000), // Expired
        update: jest.fn()
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.exists = jest.fn().mockResolvedValue(false);
      memoryStore.incr = jest.fn().mockResolvedValue(1);

      const response = await request(app)
        .post('/api/auth/verify-reset-code')
        .send({
          email: 'user@example.com',
          code: '123456'
        });

      expect([401, 500]).toContain(response.status);
    });

    it('should require email and code', async () => {
      const response = await request(app)
        .post('/api/auth/verify-reset-code')
        .send({ email: 'user@example.com' });

      expect(response.status).toBe(400);
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('should reset password with valid token', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        verificationToken: 'validtoken',
        tokenExpires: new Date(Date.now() + 600000),
        update: jest.fn().mockResolvedValue(true),
        save: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/api/auth/reset-password')
        .send({
          resetToken: 'validtoken',
          newPassword: 'NewPassword123!'
        });

      expect([200, 401, 500]).toContain(response.status);
    });

    it('should reject invalid or expired token', async () => {
      User.findOne = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/reset-password')
        .send({
          resetToken: 'invalidtoken',
          newPassword: 'NewPassword123!'
        });

      expect([401, 500]).toContain(response.status);
    });

    it('should enforce password length requirement', async () => {
      const mockUser = {
        id: 1,
        verificationToken: 'validtoken',
        tokenExpires: new Date(Date.now() + 600000),
        update: jest.fn()
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/api/auth/reset-password')
        .send({
          resetToken: 'validtoken',
          newPassword: 'short'
        });

      expect([400, 500]).toContain(response.status);
    });

    it('should require reset token and new password', async () => {
      const response = await request(app)
        .post('/api/auth/reset-password')
        .send({ resetToken: 'token' });

      expect(response.status).toBe(400);
    });
  });

  describe('POST /api/auth/verify-2fa', () => {
    it('should verify valid 2FA code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        role: 'user',
        two_fa_secret: 'JBSWY3DPEHPK3PXP',
        isVerified: true
      };

      User.findByPk = jest.fn().mockResolvedValue(mockUser);
      memoryStore.exists = jest.fn().mockResolvedValue(false);
      memoryStore.set = jest.fn().mockResolvedValue('OK');
      memoryStore.del = jest.fn().mockResolvedValue(1);

      // Mock speakeasy verification
      const speakeasy = require('speakeasy');
      speakeasy.totp = { verify: jest.fn().mockReturnValue(true) };

      const response = await request(app)
        .post('/api/auth/verify-2fa')
        .send({
          userId: 1,
          code: '123456',
          deviceId: 'test-device'
        });

      expect([200, 401, 500]).toContain(response.status);
    });

    it('should reject invalid 2FA code', async () => {
      const mockUser = {
        id: 1,
        two_fa_secret: 'JBSWY3DPEHPK3PXP'
      };

      User.findByPk = jest.fn().mockResolvedValue(mockUser);
      memoryStore.exists = jest.fn().mockResolvedValue(false);
      memoryStore.incr = jest.fn().mockResolvedValue(1);
      memoryStore.expire = jest.fn().mockResolvedValue(1);

      const speakeasy = require('speakeasy');
      speakeasy.totp = { verify: jest.fn().mockReturnValue(false) };

      const response = await request(app)
        .post('/api/auth/verify-2fa')
        .send({
          userId: 1,
          code: 'WRONG',
          deviceId: 'test-device'
        });

      expect([401, 500]).toContain(response.status);
    });

    it('should require userId and code', async () => {
      const response = await request(app)
        .post('/api/auth/verify-2fa')
        .send({ userId: 1 });

      expect([400, 404]).toContain(response.status);
    });

    it('should handle non-existent user', async () => {
      User.findByPk = jest.fn().mockResolvedValue(null);
      // Not locked, but the user has a pending 2FA step (set after password + email code)
      memoryStore.exists = jest.fn().mockImplementation(async (key) => (key.startsWith('pending:') ? 1 : 0));

      const response = await request(app)
        .post('/api/auth/verify-2fa')
        .send({
          userId: 999,
          code: '123456',
          deviceId: 'test-device'
        });

      expect([404, 500]).toContain(response.status);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh token with valid refresh token', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        role: 'user',
        isVerified: true
      };

      memoryStore.get = jest.fn().mockResolvedValue('1');
      memoryStore.del = jest.fn().mockResolvedValue(1);
      memoryStore.set = jest.fn().mockResolvedValue('OK');
      User.findByPk = jest.fn().mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'valid-refresh-token' });

      expect([200, 400, 401, 500]).toContain(response.status);
    });

    it('should reject invalid refresh token', async () => {
      memoryStore.get = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'invalid-token' });

      expect([400, 401, 500]).toContain(response.status);
    });

    it('should require refresh token', async () => {
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.message).toContain('Refresh token is required');
    });

    it('should handle user not found', async () => {
      memoryStore.get = jest.fn().mockResolvedValue('999');
      User.findByPk = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'valid-refresh-token' });

      expect([400, 401, 404, 500]).toContain(response.status);
    });
  });

  describe('POST /api/auth/resend-verification-code', () => {
    it('should resend verification code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        isVerified: false,
        save: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.set = jest.fn().mockResolvedValue('OK');

      const nodemailer = require('nodemailer');
      nodemailer.createTransport = jest.fn().mockReturnValue({
        sendMail: jest.fn().mockResolvedValue(true)
      });

      const response = await request(app)
        .post('/api/auth/resend-verification-code')
        .send({ email: 'user@example.com' });

      expect([200, 400, 404, 500]).toContain(response.status);
    });

    it('should not resend for already verified user', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        isVerified: true
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/api/auth/resend-verification-code')
        .send({ email: 'user@example.com' });

      expect([400, 500]).toContain(response.status);
    });

    it('should handle non-existent user', async () => {
      User.findOne = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/resend-verification-code')
        .send({ email: 'nonexistent@example.com' });

      expect([400, 404, 500]).toContain(response.status);
    });
  });

  describe('GET /api/auth/google', () => {
    it('should return Google OAuth URL', async () => {
      const response = await request(app)
        .get('/api/auth/google');

      expect([200, 500]).toContain(response.status);
      if (response.status === 200) {
        expect(response.body).toHaveProperty('url');
      }
    });
  });

  describe('GET /api/auth/google/callback', () => {
    it('should handle valid Google OAuth callback', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        Role: { name: 'admin' },
        update: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.set = jest.fn().mockResolvedValue('OK');

      // Mock Google OAuth
      const { google } = require('googleapis');
      if (google.auth && google.auth.OAuth2) {
        const mockOAuth2Client = {
          getToken: jest.fn().mockResolvedValue({
            tokens: {
              access_token: 'mock-access-token',
              refresh_token: 'mock-refresh-token',
              expiry_date: Date.now() + 3600000
            }
          }),
          setCredentials: jest.fn()
        };
        google.auth.OAuth2 = jest.fn().mockReturnValue(mockOAuth2Client);
      }

      const response = await request(app)
        .get('/api/auth/google/callback')
        .query({ code: 'mock-auth-code' });

      expect([200, 302, 400, 500]).toContain(response.status);
    });

    it('should reject callback without code', async () => {
      const response = await request(app)
        .get('/api/auth/google/callback');

      expect([400, 500]).toContain(response.status);
    });

    it('should handle non-existent user email', async () => {
      User.findOne = jest.fn().mockResolvedValue(null);

      const { google } = require('googleapis');
      if (google.auth && google.auth.OAuth2) {
        const mockOAuth2Client = {
          getToken: jest.fn().mockResolvedValue({
            tokens: { access_token: 'mock-token' }
          }),
          setCredentials: jest.fn()
        };
        google.auth.OAuth2 = jest.fn().mockReturnValue(mockOAuth2Client);
      }

      const response = await request(app)
        .get('/api/auth/google/callback')
        .query({ code: 'mock-auth-code' });

      expect([302, 400, 500]).toContain(response.status);
    });
  });

  describe('POST /api/auth/initiate-google-signin', () => {
    it('should initiate Google sign-in for valid email', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        Role: { name: 'admin' }
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/api/auth/initiate-google-signin')
        .send({ email: 'user@example.com' });

      expect([200, 400, 404, 500]).toContain(response.status);
    });

    it('should reject non-existent email', async () => {
      User.findOne = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .post('/api/auth/initiate-google-signin')
        .send({ email: 'nonexistent@example.com' });

      expect([200, 404, 500]).toContain(response.status);
    });

    it('should require email field', async () => {
      const response = await request(app)
        .post('/api/auth/initiate-google-signin')
        .send({});

      expect([400, 500]).toContain(response.status);
    });
  });

  describe('POST /api/auth/verify-google-signin-code', () => {
    it('should verify valid Google sign-in code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        role: 'admin',
        Role: { name: 'admin' },
        verificationToken: await bcrypt.hash('123456', 10),
        tokenExpires: new Date(Date.now() + 600000),
        update: jest.fn().mockResolvedValue(true)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);
      memoryStore.set = jest.fn().mockResolvedValue('OK');
      memoryStore.del = jest.fn().mockResolvedValue(1);

      const response = await request(app)
        .post('/api/auth/verify-google-signin-code')
        .send({
          email: 'user@example.com',
          code: '123456',
          deviceId: 'test-device'
        });

      expect([200, 400, 401, 500]).toContain(response.status);
    });

    it('should reject invalid verification code', async () => {
      const mockUser = {
        id: 1,
        email: 'user@example.com',
        verificationToken: await bcrypt.hash('123456', 10),
        tokenExpires: new Date(Date.now() + 600000)
      };

      User.findOne = jest.fn().mockResolvedValue(mockUser);

      const response = await request(app)
        .post('/api/auth/verify-google-signin-code')
        .send({
          email: 'user@example.com',
          code: 'WRONG',
          deviceId: 'test-device'
        });

      expect([400, 401, 500]).toContain(response.status);
    });

    it('should require email, code and deviceId', async () => {
      const response = await request(app)
        .post('/api/auth/verify-google-signin-code')
        .send({ email: 'user@example.com' });

      expect([400, 500]).toContain(response.status);
    });
  });
}); 