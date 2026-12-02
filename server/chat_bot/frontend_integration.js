/**
 * Library Assistant Chatbot - Frontend Integration
 * 
 * This file provides ready-to-use functions for integrating the chatbot
 * into your React/Vue/vanilla JS frontend.
 */

const CHATBOT_API_BASE = 'http://localhost:5001/api';

/**
 * Generate a unique session ID for the user
 * You can use user ID from authentication or generate a UUID
 */
function generateSessionId() {
  // Option 1: Use authenticated user ID
  // return getCurrentUserId();
  
  // Option 2: Generate UUID
  return 'session-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

/**
 * Chat Service Class
 */
class LibraryChatService {
  constructor() {
    this.sessionId = null;
    this.baseUrl = CHATBOT_API_BASE;
  }

  /**
   * Initialize a new chat session
   */
  async startNewSession() {
    this.sessionId = generateSessionId();
    
    try {
      const response = await fetch(`${this.baseUrl}/chat/new`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          session_id: this.sessionId
        })
      });

      const data = await response.json();
      
      if (data.success || data.status === 'success') {
        console.log('New chat session created:', this.sessionId);
        return true;
      } else {
        throw new Error(data.error || 'Failed to create session');
      }
    } catch (error) {
      console.error('Error starting new session:', error);
      throw error;
    }
  }

  /**
   * Send a message to the chatbot
   * @param {string} message - User's message
   * @returns {Promise<string>} - Bot's response
   */
  async sendMessage(message) {
    if (!this.sessionId) {
      await this.startNewSession();
    }

    try {
      const response = await fetch(`${this.baseUrl}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          session_id: this.sessionId,
          message: message
        })
      });

      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error);
      }

      return data.response;
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  /**
   * Reset the current session (like "New Chat" button)
   */
  async resetSession() {
    return await this.startNewSession();
  }

  /**
   * Check if chatbot service is healthy
   */
  async checkHealth() {
    try {
      const response = await fetch('http://localhost:5001/health');
      const data = await response.json();
      return data.status === 'healthy';
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }
}

// ============================================================================
// REACT INTEGRATION EXAMPLE
// ============================================================================

/**
 * React Hook for Library Chatbot
 * 
 * Usage:
 * ```jsx
 * function ChatComponent() {
 *   const { messages, sendMessage, startNewChat, isLoading } = useLibraryChat();
 *   
 *   return (
 *     <div>
 *       {messages.map((msg, i) => (
 *         <div key={i} className={msg.role}>
 *           {msg.content}
 *         </div>
 *       ))}
 *       <button onClick={() => sendMessage("How many people in library?")}>
 *         Send
 *       </button>
 *       <button onClick={startNewChat}>New Chat</button>
 *     </div>
 *   );
 * }
 * ```
 */
function useLibraryChat() {
  const [messages, setMessages] = React.useState([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const chatService = React.useRef(new LibraryChatService());

  const sendMessage = async (userMessage) => {
    if (!userMessage.trim()) return;

    // Add user message to UI
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      // Get bot response
      const botResponse = await chatService.current.sendMessage(userMessage);
      
      // Add bot response to UI
      setMessages(prev => [...prev, { role: 'assistant', content: botResponse }]);
    } catch (error) {
      // Add error message
      setMessages(prev => [...prev, { 
        role: 'error', 
        content: 'Sorry, I encountered an error. Please try again.' 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewChat = async () => {
    setIsLoading(true);
    try {
      await chatService.current.resetSession();
      setMessages([]);
    } catch (error) {
      console.error('Error starting new chat:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Initialize session on mount
  React.useEffect(() => {
    chatService.current.startNewSession();
  }, []);

  return { messages, sendMessage, startNewChat, isLoading };
}

// ============================================================================
// VUE INTEGRATION EXAMPLE
// ============================================================================

/**
 * Vue 3 Composable for Library Chatbot
 * 
 * Usage:
 * ```vue
 * <script setup>
 * import { useLibraryChat } from './chatService';
 * 
 * const { messages, sendMessage, startNewChat, isLoading } = useLibraryChat();
 * </script>
 * 
 * <template>
 *   <div>
 *     <div v-for="msg in messages" :key="msg.id" :class="msg.role">
 *       {{ msg.content }}
 *     </div>
 *     <button @click="sendMessage('How many people?')">Send</button>
 *     <button @click="startNewChat">New Chat</button>
 *   </div>
 * </template>
 * ```
 */
function useLibraryChatVue() {
  const messages = Vue.ref([]);
  const isLoading = Vue.ref(false);
  const chatService = new LibraryChatService();

  const sendMessage = async (userMessage) => {
    if (!userMessage.trim()) return;

    messages.value.push({ role: 'user', content: userMessage });
    isLoading.value = true;

    try {
      const botResponse = await chatService.sendMessage(userMessage);
      messages.value.push({ role: 'assistant', content: botResponse });
    } catch (error) {
      messages.value.push({ 
        role: 'error', 
        content: 'Sorry, I encountered an error. Please try again.' 
      });
    } finally {
      isLoading.value = false;
    }
  };

  const startNewChat = async () => {
    isLoading.value = true;
    try {
      await chatService.resetSession();
      messages.value = [];
    } catch (error) {
      console.error('Error starting new chat:', error);
    } finally {
      isLoading.value = false;
    }
  };

  Vue.onMounted(() => {
    chatService.startNewSession();
  });

  return { messages, sendMessage, startNewChat, isLoading };
}

// ============================================================================
// VANILLA JS EXAMPLE
// ============================================================================

/**
 * Simple vanilla JS implementation
 */
class LibraryChatUI {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.chatService = new LibraryChatService();
    this.init();
  }

  async init() {
    await this.chatService.startNewSession();
    this.render();
    this.attachEventListeners();
  }

  render() {
    this.container.innerHTML = `
      <div class="chat-container">
        <div class="chat-header">
          <h3>Library Assistant</h3>
          <button id="new-chat-btn">New Chat</button>
        </div>
        <div id="messages-container" class="messages"></div>
        <div class="chat-input">
          <input type="text" id="message-input" placeholder="Ask about library data...">
          <button id="send-btn">Send</button>
        </div>
      </div>
    `;
  }

  attachEventListeners() {
    const sendBtn = document.getElementById('send-btn');
    const input = document.getElementById('message-input');
    const newChatBtn = document.getElementById('new-chat-btn');

    sendBtn.addEventListener('click', () => this.handleSend());
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.handleSend();
    });
    newChatBtn.addEventListener('click', () => this.handleNewChat());
  }

  async handleSend() {
    const input = document.getElementById('message-input');
    const message = input.value.trim();
    
    if (!message) return;

    // Add user message
    this.addMessage('user', message);
    input.value = '';

    // Get bot response
    try {
      const response = await this.chatService.sendMessage(message);
      this.addMessage('assistant', response);
    } catch (error) {
      this.addMessage('error', 'Sorry, I encountered an error.');
    }
  }

  async handleNewChat() {
    await this.chatService.resetSession();
    document.getElementById('messages-container').innerHTML = '';
  }

  addMessage(role, content) {
    const messagesContainer = document.getElementById('messages-container');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;
    messageDiv.textContent = content;
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }
}

// ============================================================================
// EXAMPLE QUERIES
// ============================================================================

const EXAMPLE_QUERIES = [
  "How many people are in the library right now?",
  "Show me the top 5 users from last week",
  "What's the peak hour today?",
  "Compare male vs female usage this month",
  "Show me hourly entry pattern for today",
  "What's the capacity utilization for the last 30 days?",
  "Which batch uses the library most?",
  "Show me duration distribution for November",
  "What was the busiest day last week?",
  "How many UGLE2023 students visited yesterday?"
];

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LibraryChatService,
    useLibraryChat,
    useLibraryChatVue,
    LibraryChatUI,
    EXAMPLE_QUERIES
  };
}
