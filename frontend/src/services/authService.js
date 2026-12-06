// services/authService.js
import { load } from '@fingerprintjs/fingerprintjs';
import { ApiError, fetchJson, friendlyStatusMessage } from '../config/http';

const getApiBaseUrl = () => import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api';

// Emails are not case-sensitive and stray spaces from copy-paste are removed (A2 · W1 #1).
// Passwords are left exactly as typed.
export const normaliseEmail = (value) => String(value ?? '').trim().toLowerCase();

class AuthService {
  async getDeviceId() {
    let deviceId = localStorage.getItem('deviceId');
    if (!deviceId) {
      const fp = await load();
      const result = await fp.get();
      deviceId = result.visitorId;
      localStorage.setItem('deviceId', deviceId);
    }
    return deviceId;
  }

  // Persist a successful login/refresh response. The refresh token itself is NOT stored here:
  // the server keeps it in an httpOnly cookie that the browser sends automatically.
  storeSession(data) {
    localStorage.setItem('token', data.token);
    localStorage.setItem('expiresAt', data.expiresAt);
    localStorage.setItem('user', JSON.stringify(data.user));
    // Left over from the older flow where the refresh token was kept in localStorage
    localStorage.removeItem('refreshToken');
  }

  // POST helper used by every auth step: sends the device id + cookie and never throws a raw
  // JSON parse error (see config/http.js). Returns the parsed body on 2xx, throws ApiError otherwise.
  async postAuth(path, payload = {}) {
    const deviceId = await this.getDeviceId();
    return fetchJson(`${getApiBaseUrl()}/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-id': deviceId },
      body: JSON.stringify({ ...payload, deviceId }),
      credentials: 'include',
    });
  }

  /** Quick check used by the login page to tell "server down" apart from "wrong password". */
  async checkServer() {
    try {
      await fetchJson(`${getApiBaseUrl()}/health`, { method: 'GET', cache: 'no-store' });
      return { up: true };
    } catch (error) {
      // 404 = older server without /health; it still answered in JSON, so it's up
      if (error instanceof ApiError && error.status === 404 && error.code !== 'NOT_JSON') return { up: true };
      return { up: false, message: error.message, status: error.status };
    }
  }

  async login(email, password) {
    const data = await this.postAuth('login', { email: normaliseEmail(email), password });
    if (data.message === 'verify' || data.message === 'redirect') return data;
    if (data.message === 'success') {
      this.storeSession(data);
      localStorage.setItem('newLogin', 'true');
      this.setAutoLogout();
      return data;
    }
    throw new ApiError('Sign-in did not complete. Please try again.', { status: 200, code: 'UNEXPECTED' });
  }

  // Step 2 of login: the code that was emailed. Returns '2fa_setup' | '2fa_required' | 'success'.
  async verifyCode(userId, code) {
    const data = await this.postAuth('verify-code', {
      userId,
      code: String(code ?? '').trim().toUpperCase(),
    });
    if (data.message === 'success') {
      this.storeSession(data);
      localStorage.setItem('newLogin', 'true');
      this.setAutoLogout();
    }
    return data;
  }

  // Step 3 of login when 2FA is enabled for the role.
  async verify2FA(userId, code) {
    const data = await this.postAuth('verify-2fa', { userId, code: String(code ?? '').trim() });
    if (data.message === 'success') {
      this.storeSession(data);
      localStorage.setItem('newLogin', 'true');
      this.setAutoLogout();
    }
    return data;
  }

  resendVerificationCode(userId) {
    return this.postAuth('resend-verification-code', { userId });
  }

  // Forgot-password flow
  forgotPassword(email) {
    return this.postAuth('forgot-password', { email: normaliseEmail(email) });
  }
  verifyResetCode(email, code) {
    return this.postAuth('verify-reset-code', { email: normaliseEmail(email), code: String(code ?? '').trim() });
  }
  verifyReset2FA(userId, code) {
    return this.postAuth('verify-reset-2fa', { userId, code: String(code ?? '').trim() });
  }
  resetPassword(resetToken, newPassword) {
    return this.postAuth('reset-password', { resetToken, newPassword });
  }

  async refresh() {
    try {
      // The refresh token travels in the httpOnly cookie; nothing to read from localStorage.
      const data = await this.postAuth('refresh');
      this.storeSession(data);
      this.setAutoLogout();
      return data;
    } catch (error) {
      console.error('Refresh token error:', error);
      throw error;
    }
  }

  async googleSignIn() {
    const deviceId = await this.getDeviceId();
    const data = await fetchJson(`${getApiBaseUrl()}/auth/google?deviceId=${encodeURIComponent(deviceId)}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!data.url) throw new ApiError(friendlyStatusMessage(500), { status: 500 });
    return data.url;
  }

  async logout() {
    // Clear all timers and intervals
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    if (this.logoutTimer) clearTimeout(this.logoutTimer);
    if (this.checkInterval) clearInterval(this.checkInterval);

    const token = localStorage.getItem('token');
    if (token) {
      try {
        const deviceId = await this.getDeviceId();
        await fetch(`${getApiBaseUrl()}/auth/logout`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            'x-device-id': deviceId,
          },
          credentials: 'include',
        });
      } catch (error) {
        console.error('Logout error:', error);
      }
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('expiresAt');
    localStorage.removeItem('refreshToken');
  }

  getCurrentUser() {
    const userStr = localStorage.getItem('user');
    if (!userStr) return null;
    
    try {
      return JSON.parse(userStr);
    } catch (error) {
      console.error('Error parsing user data:', error);
      return null;
    }
  }

  isAuthenticated() {
    const token = localStorage.getItem('token');
    const expiresAt = localStorage.getItem('expiresAt');
    
    if (!token || !expiresAt) {
      return false;
    }
    
    // Check if token is expired
    const exp = parseInt(expiresAt, 10);
    const now = Date.now() / 1000;
    
    if (exp < now) {
      // Token is expired, clear storage
      this.logout();
      return false;
    }
    
    return true;
  }

  hasRole(roles) {
    const user = this.getCurrentUser();
    return user && roles.includes(user.role);
  }

  isTokenExpired() {
    const expiresAt = localStorage.getItem('expiresAt');
    if (!expiresAt) return true;
    return parseInt(expiresAt, 10) < Date.now() / 1000;
  }

  setAutoLogout() {
    // Clear any existing timers
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    if (this.logoutTimer) {
      clearTimeout(this.logoutTimer);
    }

    const expiresAt = localStorage.getItem('expiresAt');
    if (expiresAt) {
      const exp = parseInt(expiresAt, 10);
      const now = Date.now() / 1000;
      const timeLeft = (exp - now) * 1000;
      
      // Refresh token 5 minutes before expiry (or at halfway point if token expires sooner than 10 min)
      const refreshBuffer = Math.min(5 * 60 * 1000, timeLeft / 2);
      const refreshTime = timeLeft - refreshBuffer;
      
      if (refreshTime > 0) {
        this.refreshTimer = setTimeout(async () => {
          try {
            console.log('Proactively refreshing token...');
            await this.refresh();
            console.log('Token proactively refreshed');
          } catch (error) {
            console.error('Proactive refresh failed:', error);
            // Try one more time at expiry
            const retryTime = Math.max(0, timeLeft - 1000); // 1 second before expiry
            this.logoutTimer = setTimeout(async () => {
              try {
                await this.refresh();
              } catch (error) {
                console.error('Final refresh attempt failed, logging out:', error);
                this.logout();
                window.location.href = '/login';
              }
            }, retryTime);
          }
        }, refreshTime);
      } else if (timeLeft > 0) {
        // Token expires very soon, try to refresh immediately
        this.refresh().catch(() => {
          this.logout();
          window.location.href = '/login';
        });
      }
    }
  }

  startTokenCheckInterval() {
    // Clear any existing interval
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }

    // Check token expiry every minute
    this.checkInterval = setInterval(() => {
      const expiresAt = localStorage.getItem('expiresAt');
      if (!expiresAt) {
        return;
      }

      const exp = parseInt(expiresAt, 10);
      const now = Date.now() / 1000;
      const timeLeft = exp - now;

      // If less than 5 minutes until expiry, refresh now
      if (timeLeft > 0 && timeLeft < 300) { // 5 minutes
        console.log('Token expiring soon, refreshing...');
        this.refresh().catch(error => {
          console.error('Interval refresh failed:', error);
        });
      } else if (timeLeft <= 0) {
        // Token already expired, try to refresh
        console.log('Token expired, attempting refresh...');
        this.refresh().catch((error) => {
          console.error('Failed to refresh expired token:', error);
          this.logout();
          window.location.href = '/login';
        });
      }
    }, 60000); // Check every minute
  }

  setupOnlineListener() {
    // Listen for when the browser comes back online
    window.addEventListener('online', async () => {
      console.log('Connection restored, checking token status...');
      const expiresAt = localStorage.getItem('expiresAt');
      
      if (!expiresAt) {
        return;
      }

      const exp = parseInt(expiresAt, 10);
      const now = Date.now() / 1000;
      
      // If token is expired or expiring soon (within 5 min), refresh immediately
      if (exp - now < 300) {
        console.log('Token expired/expiring while offline, refreshing now...');
        try {
          await this.refresh();
          console.log('Token successfully refreshed after coming online');
        } catch (error) {
          console.error('Failed to refresh token after coming online:', error);
          this.logout();
          window.location.href = '/login';
        }
      }
    });

    // Listen for visibility change (tab becomes active again)
    document.addEventListener('visibilitychange', async () => {
      if (!document.hidden) {
        console.log('Tab became visible, checking token status...');
        const expiresAt = localStorage.getItem('expiresAt');
        
        if (!expiresAt) {
          return;
        }

        const exp = parseInt(expiresAt, 10);
        const now = Date.now() / 1000;
        
        // If token expired while tab was hidden, refresh immediately
        if (exp < now) {
          console.log('Token expired while tab was inactive, refreshing now...');
          try {
            await this.refresh();
            console.log('Token successfully refreshed after tab became active');
          } catch (error) {
            console.error('Failed to refresh token after tab became active:', error);
            this.logout();
            window.location.href = '/login';
          }
        }
      }
    });
  }

  async init() {
    await this.getDeviceId(); // Ensure deviceId is generated
    
    // Older builds kept the refresh token in localStorage; it now lives in an httpOnly cookie.
    localStorage.removeItem('refreshToken');

    const expiresAt = localStorage.getItem('expiresAt');
    
    // Only when a session exists (otherwise there's nothing to refresh yet; a later login sets its own timers)
    if (expiresAt) {
      const exp = parseInt(expiresAt, 10);
      const now = Date.now() / 1000;
      const timeLeft = exp - now;
      
      // If token is expired or expiring within 2 minutes, try to refresh immediately
      if (timeLeft < 120) {
        console.log('Token expired or expiring soon on init, refreshing...');
        try {
          await this.refresh();
          console.log('Token successfully refreshed on init');
        } catch (error) {
          console.error('Failed to refresh token on init:', error);
          this.logout();
          return; // Exit early, don't set up timers
        }
      } else {
        // Token is still valid, set up auto-refresh
        this.setAutoLogout();
      }
    }

    // Start periodic token check
    this.startTokenCheckInterval();
    
    // Setup online/visibility listeners
    this.setupOnlineListener();
  }
}

export const authService = new AuthService();
