const redis = require('redis');
require('dotenv').config();

let redisClient = null;
let isConnected = false;

// Only initialize Redis if configuration is provided
if (process.env.REDIS_HOST && process.env.REDIS_PORT) {
  try {
    redisClient = redis.createClient({
      url: `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`,
      password: process.env.REDIS_PASSWORD || undefined,
    });

    redisClient.on('error', (err) => {
      console.error('Redis Client Error:', err.message);
      isConnected = false;
    });

    redisClient.on('connect', () => {
      console.log('✅ Connected to Redis');
      isConnected = true;
    });

    // Connect to Redis
    redisClient.connect().catch(err => {
      console.error('❌ Failed to connect to Redis:', err.message);
      console.warn('⚠️  Continuing without Redis cache...');
      redisClient = null;
      isConnected = false;
    });
  } catch (err) {
    console.error('❌ Redis initialization failed:', err.message);
    console.warn('⚠️  Continuing without Redis cache...');
    redisClient = null;
    isConnected = false;
  }
} else {
  console.warn('⚠️  Redis configuration not found in environment. Continuing without cache...');
}

// Safe wrapper for Redis operations
const safeRedisGet = async (key) => {
  if (!redisClient || !isConnected) return null;
  try {
    return await redisClient.get(key);
  } catch (err) {
    console.error(`Redis GET error for key ${key}:`, err.message);
    return null;
  }
};

const safeRedisSet = async (key, value, expirySeconds) => {
  if (!redisClient || !isConnected) return false;
  try {
    if (expirySeconds) {
      await redisClient.setEx(key, expirySeconds, value);
    } else {
      await redisClient.set(key, value);
    }
    return true;
  } catch (err) {
    console.error(`Redis SET error for key ${key}:`, err.message);
    return false;
  }
};

const safeRedisDel = async (key) => {
  if (!redisClient || !isConnected) return false;
  try {
    await redisClient.del(key);
    return true;
  } catch (err) {
    console.error(`Redis DEL error for key ${key}:`, err.message);
    return false;
  }
};

module.exports = {
  redisClient,
  isConnected: () => isConnected,
  safeRedisGet,
  safeRedisSet,
  safeRedisDel
};
