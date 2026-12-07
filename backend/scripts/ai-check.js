#!/usr/bin/env node
// scripts/ai-check.js — `npm run ai:check`: asks Gemini one test question with the settings in
// backend/.env and says whether it works. Never prints the API key.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { generate, geminiConfig } = require('../services/ai/gemini');

(async () => {
  const cfg = geminiConfig();
  if (!cfg.configured) {
    console.log('❌ GEMINI_API_KEY is not set in backend/.env (get a free key at https://aistudio.google.com/apikey)');
    process.exitCode = 1;
    return;
  }
  console.log(`Model: ${cfg.model}`);
  try {
    const { text } = await generate({ system: 'Answer in one short sentence.', prompt: 'Say hello to the FLAME library team.', maxOutputTokens: 60 }, cfg);
    console.log(`✅ Gemini answered: ${text}`);
  } catch (e) {
    console.log(`❌ ${e.message}`);
    process.exitCode = 1;
  }
})();
