// services/authService.js
import { load } from '@fingerprintjs/fingerprintjs';

const getApiBaseUrl = () => import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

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

  // POST helper used by the login steps: always sends the device id and the cookie.
  async postAuth(path, payload) {
    const deviceId = await this.getDeviceId();
    const response = await fetch(`${getApiBaseUrl()}/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-device-id': deviceId },
      body: JSON.stringify({ ...payload, deviceId }),
      credentials: 'include',
    });
    let data = {};
    try {
      data = await response.json();
    } catch {
      throw new Error('Server did not return a valid response');
    }
    return { response, data };
  }

  async login(email, password) {
    try {
      const { response, data } = await this.postAuth('login', { email, password });
      console.log('Server response:', data);

      if (response.ok) {
        if (data.message === 'verify' || data.message === 'redirect') {
          return data;
        } else if (data.message === 'success') {
          this.storeSession(data);
          localStorage.setItem('newLogin', 'true');
          this.setAutoLogout();
          return data;
        } else {
          throw new Error('Login failed: No token received');
        }
      } else {
        throw new Error(data.message || 'Login failed');
      }
    } catch (error) {
      if (error.message === 'Failed to fetch') {
        throw new Error('Network error, please check your connection');
      } else {
        throw error;
      }
    }
  }

  // Step 2 of login: the code that was emailed. Returns the server response:
  // '2fa_setup' | '2fa_required' | 'success'. Throws with the server's message on failure.
  async verifyCode(userId, code) {
    const { response, data } = await this.postAuth('verify-code', {
      userId,
      code: String(code ?? '').trim().toUpperCase(),
    });
    if (!response.ok) {
      throw new Error(data.message || 'Error verifying code');
    }
    if (data.message === 'success') {
      this.storeSession(data);
      localStorage.setItem('newLogin', 'true');
      this.setAutoLogout();
    }
    return data;
  }

  // Step 3 of login when 2FA is enabled for the role.
  async verify2FA(userId, code) {
    const { response, data } = await this.postAuth('verify-2fa', {
      userId,
      code: String(code ?? '').trim(),
    });
    if (!response.ok) {
      throw new Error(data.message || 'Error verifying 2FA');
    }
    if (data.message === 'success') {
      this.storeSession(data);
      localStorage.setItem('newLogin', 'true');
      this.setAutoLogout();
    }
    return data;
  }

  async refresh() {
    try {
      const deviceId = await this.getDeviceId();
      // The refresh token travels in the httpOnly cookie; nothing to read from localStorage.
      const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-device-id': deviceId
        },
        body: JSON.stringify({ deviceId }),
        credentials: 'include',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Refresh failed');
      }
      
      // Update stored tokens and user data
      this.storeSession(data);
      
      // Restart the auto-refresh timer with new expiry time
      this.setAutoLogout();
      
      console.log('Token refreshed successfully. New expiry:', new Date(data.expiresAt * 1000).toLocaleString());
      
      return data;
    } catch (error) {
      console.error('Refresh token error:', error);
      throw error;
    }
  }

  async googleSignIn() {
    try {
      const deviceId = await this.getDeviceId();
      const response = await fetch(`${getApiBaseUrl()}/auth/google?deviceId=${encodeURIComponent(deviceId)}`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to initiate Google Sign-In');
      }
      const data = await response.json();
      return data.url;
    } catch (error) {
      throw error;
    }
  }

  async logout() {
    // Clear all timers and intervals
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    if (this.logoutTimer) {
      clearTimeout(this.logoutTimer);
    }
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }

    const token = localStorage.getItem('token');
    if (token) {
      try {
        const deviceId = await this.getDeviceId();
        await fetch(`${getApiBaseUrl()}/auth/logout`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'x-device-id': deviceId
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
