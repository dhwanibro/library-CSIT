// config/api.js
// Central API configuration for all services
import axios from 'axios';
import { ApiError, friendlyStatusMessage } from './http';

// Get API base URL from environment or use localhost for development
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

// Get WebSocket URL from environment or use localhost for development
export const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL || 'http://localhost:3000';

// Get full server URL for file downloads/uploads
export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';

// The server binds every access token to the device id it was issued for and checks it on each
// request (x-device-id header). authService stores the id in localStorage at login.
export const getDeviceIdHeader = () => {
  try {
    const deviceId = localStorage.getItem('deviceId');
    return deviceId ? { 'x-device-id': deviceId } : {};
  } catch {
    return {};
  }
};

// Helper function to get auth headers
export const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  if (!token) return {};
  return { 
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...getDeviceIdHeader()
  };
};

// Safety net: any axios request (even one that builds its own headers) carries the device id
axios.interceptors.request.use((config) => {
  const deviceHeader = getDeviceIdHeader();
  if (deviceHeader['x-device-id'] && config.headers && !config.headers['x-device-id']) {
    config.headers['x-device-id'] = deviceHeader['x-device-id'];
  }
  return config;
});

// Setup axios interceptor for automatic token refresh
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  
  failedQueue = [];
};

// An /api call that comes back as an HTML page (server down behind Apache, or the SPA's
// index.html) is turned into a readable error instead of being handed to the UI as data.
axios.interceptors.response.use(
  (response) => {
    const type = String(response.headers?.['content-type'] || '');
    const isApiCall = String(response.config?.url || '').includes('/api/');
    if (isApiCall && response.config?.responseType !== 'blob' && (type.includes('text/html') || (typeof response.data === 'string' && /^\s*</.test(response.data)))) {
      return Promise.reject(new ApiError(friendlyStatusMessage(503), { status: 503, code: 'NOT_JSON' }));
    }
    return response;
  },
  (error) => {
    const type = String(error.response?.headers?.['content-type'] || '');
    if (error.response && type.includes('text/html')) {
      const friendly = friendlyStatusMessage(error.response.status);
      error.message = friendly;
      error.response.data = { message: friendly };
    } else if (!error.response && error.code === 'ERR_NETWORK') {
      error.message = friendlyStatusMessage(0);
    }
    return Promise.reject(error);
  }
);

axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    
    // Check if error is 401 and we haven't already tried to refresh
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // If already refreshing, queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          originalRequest.headers['Authorization'] = 'Bearer ' + token;
          return axios(originalRequest);
        }).catch(err => {
          return Promise.reject(err);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Import authService dynamically to avoid circular dependency
        const { authService } = await import('../services/authService');
        
        console.log('401 error detected, attempting to refresh token...');
        
        // Try to refresh the token
        const data = await authService.refresh();
        
        const newToken = data.token;
        localStorage.setItem('token', newToken);
        localStorage.setItem('expiresAt', data.expiresAt);
        
        // Update authorization header
        axios.defaults.headers.common['Authorization'] = 'Bearer ' + newToken;
        originalRequest.headers['Authorization'] = 'Bearer ' + newToken;
        
        processQueue(null, newToken);
        isRefreshing = false;
        
        console.log('Token refreshed via interceptor, retrying original request');
        return axios(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        isRefreshing = false;
        
        console.error('Token refresh failed in interceptor:', refreshError);
        
        // Import authService dynamically to avoid circular dependency
        const { authService } = await import('../services/authService');
        authService.logout();
        
        // Redirect to login
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }
    
    // Handle network errors (server down)
    if (!error.response && error.code === 'ERR_NETWORK') {
      console.warn('Network error detected - server may be down');
      // Don't logout immediately on network errors, user might come back online
      return Promise.reject(error);
    }
    
    return Promise.reject(error);
  }
);

export default {
  API_BASE_URL,
  WS_BASE_URL,
  SERVER_URL,
  getAuthHeaders,
  getDeviceIdHeader
};
