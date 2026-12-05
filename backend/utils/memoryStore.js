/**
 * In-Memory Store (Redis Alternative)
 * Thread-safe in-memory storage with TTL support
 * Use this when Redis is not available
 */

class MemoryStore {
  constructor() {
    this.store = new Map();
    this.timers = new Map();
    
    // Cleanup expired entries every minute (skip in test environment)
    if (process.env.NODE_ENV !== 'test') {
      this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
    }
  }

  /**
   * Set a key-value pair with optional expiration
   * @param {string} key 
   * @param {any} value 
   * @param {object} options - { EX: seconds } for expiration
   */
  async set(key, value, options = {}) {
    try {
      const expiryTime = options.EX ? Date.now() + (options.EX * 1000) : null;
      
      this.store.set(key, {
        value,
        expiresAt: expiryTime
      });

      // Set auto-cleanup timer if expiration specified
      if (expiryTime) {
        if (this.timers.has(key)) {
          clearTimeout(this.timers.get(key));
        }
        
        const timer = setTimeout(() => {
          this.store.delete(key);
          this.timers.delete(key);
        }, options.EX * 1000);
        
        this.timers.set(key, timer);
      }
      
      return true;
    } catch (error) {
      console.error('MemoryStore set error:', error);
      return false;
    }
  }

  /**
   * Get value by key
   * @param {string} key 
   * @returns {any|null}
   */
  async get(key) {
    try {
      const item = this.store.get(key);
      
      if (!item) return null;
      
      // Check if expired
      if (item.expiresAt && Date.now() > item.expiresAt) {
        this.store.delete(key);
        if (this.timers.has(key)) {
          clearTimeout(this.timers.get(key));
          this.timers.delete(key);
        }
        return null;
      }
      
      return item.value;
    } catch (error) {
      console.error('MemoryStore get error:', error);
      return null;
    }
  }

  /**
   * Check if key exists
   * @param {string} key 
   * @returns {number} 1 if exists, 0 if not
   */
  async exists(key) {
    const value = await this.get(key);
    return value !== null ? 1 : 0;
  }

  /**
   * Delete a key
   * @param {string} key 
   * @returns {number} 1 if deleted, 0 if not found
   */
  async del(key) {
    try {
      if (this.timers.has(key)) {
        clearTimeout(this.timers.get(key));
        this.timers.delete(key);
      }
      return this.store.delete(key) ? 1 : 0;
    } catch (error) {
      console.error('MemoryStore del error:', error);
      return 0;
    }
  }

  /**
   * Increment a counter
   * @param {string} key 
   * @returns {number} New value
   */
  async incr(key) {
    try {
      const item = this.store.get(key);
      const currentValue = item ? parseInt(item.value) || 0 : 0;
      const newValue = currentValue + 1;
      
      // Preserve expiration if it exists
      const expiresAt = item?.expiresAt || null;
      
      this.store.set(key, {
        value: newValue.toString(),
        expiresAt
      });
      
      return newValue;
    } catch (error) {
      console.error('MemoryStore incr error:', error);
      return 0;
    }
  }

  /**
   * Set expiration on existing key
   * @param {string} key 
   * @param {number} seconds 
   * @returns {boolean}
   */
  async expire(key, seconds) {
    try {
      const item = this.store.get(key);
      if (!item) return false;
      
      const expiryTime = Date.now() + (seconds * 1000);
      item.expiresAt = expiryTime;
      
      // Clear old timer
      if (this.timers.has(key)) {
        clearTimeout(this.timers.get(key));
      }
      
      // Set new timer
      const timer = setTimeout(() => {
        this.store.delete(key);
        this.timers.delete(key);
      }, seconds * 1000);
      
      this.timers.set(key, timer);
      
      return true;
    } catch (error) {
      console.error('MemoryStore expire error:', error);
      return false;
    }
  }

  /**
   * Clean up expired entries
   */
  cleanup() {
    const now = Date.now();
    let cleaned = 0;
    
    for (const [key, item] of this.store.entries()) {
      if (item.expiresAt && now > item.expiresAt) {
        this.store.delete(key);
        if (this.timers.has(key)) {
          clearTimeout(this.timers.get(key));
          this.timers.delete(key);
        }
        cleaned++;
      }
    }
    
    if (cleaned > 0) {
      console.log(`🧹 MemoryStore cleaned ${cleaned} expired entries`);
    }
  }

  /**
   * Get store stats
   */
  getStats() {
    return {
      totalKeys: this.store.size,
      activeTimers: this.timers.size
    };
  }

  /**
   * Clear all data (use with caution!)
   */
  clear() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.store.clear();
    console.log('⚠️  MemoryStore cleared all data');
  }
}

// Export singleton instance
module.exports = new MemoryStore();
