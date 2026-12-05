// services/chatbotService.js
import axios from 'axios';
import { API_BASE_URL, getAuthHeaders } from '../config/api';

class ChatbotService {
  constructor() {
    this.sessionId = null;
  }

  /**
   * Generate or retrieve session ID
   * Uses userId if available, otherwise generates a unique ID
   */
  getSessionId() {
    if (!this.sessionId) {
      // Try to get user ID from localStorage
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      this.sessionId = user.employeeCode || `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }
    return this.sessionId;
  }

  /**
   * Start a new chat session
   * POST /api/chat/new
   */
  async startNewSession() {
    try {
      const response = await axios.post(
        `${API_BASE_URL}/chat/new`,
        { session_id: this.getSessionId() },
        { headers: getAuthHeaders() }
      );
      return response.data;
    } catch (error) {
      console.error('Error starting new chat session:', error);
      throw new Error(error.response?.data?.error || 'Failed to start new chat session');
    }
  }

  /**
   * Send a message to the chatbot
   * POST /api/chat
   * 
   * @param {string} message - User's message
   * @returns {Promise<string>} - Bot's response
   */
  async sendMessage(message) {
    try {
      const response = await axios.post(
        `${API_BASE_URL}/chat`,
        {
          session_id: this.getSessionId(),
          message: message
        },
        { 
          headers: getAuthHeaders(),
          timeout: 30000 // 30 second timeout for chatbot responses
        }
      );

      if (response.data.error) {
        console.error('[Chatbot] Backend returned error:', response.data.error);
        throw new Error(response.data.error);
      }

      if (!response.data.response) {
        console.error('[Chatbot] Empty response from backend:', response.data);
        throw new Error('Received empty response from chatbot');
      }

      return response.data.response;
    } catch (error) {
      console.error('[Chatbot] Error sending message:', error);
      console.error('[Chatbot] Error details:', {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
      
      // Provide user-friendly error messages
      if (error.code === 'ECONNABORTED') {
        throw new Error('Chatbot is taking too long to respond. Please try a simpler question.');
      }
      
      if (error.response?.status === 503) {
        throw new Error('Chatbot service is currently unavailable. Please try again later.');
      }
      
      if (error.response?.status === 500) {
        throw new Error('Chatbot encountered an internal error. Please try again.');
      }
      
      throw new Error(error.response?.data?.error || error.message || 'Failed to get response from chatbot');
    }
  }

  /**
   * Reset the current session
   */
  async resetSession() {
    return await this.startNewSession();
  }

  /**
   * Check if chatbot service is available
   */
  async checkHealth() {
    try {
      // Health check goes through the proxy
      const response = await axios.get(`${API_BASE_URL}/chat/health`, {
        headers: getAuthHeaders(),
        timeout: 3000
      });
      return response.data.status === 'healthy';
    } catch (error) {
      console.error('Chatbot health check failed:', error);
      return false;
    }
  }
}

// Export singleton instance
const chatbotService = new ChatbotService();
export default chatbotService;
