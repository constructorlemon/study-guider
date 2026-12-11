'use strict';

const fs = require('node:fs');
const path = require('node:path');

loadEnvFile(path.join(__dirname, '..', '.env'));

let cachedApiKey = null;
let cachedExpiresAt = 0;
let requestInFlight = null;

class MindDoKeyError extends Error {
  constructor(message, fix) {
    super(message || 'MindDo could not provide an AI key.');
    this.name = 'MindDoKeyError';
    this.fix = fix || 'Check KEYGEN_URL and KEYGEN_TOKEN, then try again.';
  }
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;

    const separator = text.indexOf('=');
    if (separator < 1) continue;

    const name = text.slice(0, separator).trim();
    let value = text.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(name in process.env)) process.env[name] = value;
  }
}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value || value === 'paste-here') {
    throw new MindDoKeyError(`Missing ${name}.`, `Fill in ${name} in .env, then restart the server.`);
  }
  return value;
}

function expiryTimestamp(expiresAt) {
  const timestamp = typeof expiresAt === 'number' ? expiresAt : Date.parse(expiresAt);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function hasUsableCachedKey() {
  return Boolean(cachedApiKey) && cachedExpiresAt > Date.now();
}

async function requestNewKey() {
  const url = `${requiredEnv('KEYGEN_URL').replace(/\/+$/, '')}/api/lookup-key`;
  const token = requiredEnv('KEYGEN_TOKEN');

  let response;
  let body;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    body = await response.json();
  } catch (error) {
    throw new MindDoKeyError('Could not reach MindDo.', error.message);
  }

  if (!response.ok || body?.error) {
    throw new MindDoKeyError(body?.error?.message || `MindDo returned HTTP ${response.status}.`, body?.error?.fix);
  }

  if (!body?.apiKey || !body?.expiresAt || !expiryTimestamp(body.expiresAt)) {
    throw new MindDoKeyError('MindDo returned an incomplete AI key response.', 'Check the lookup-key response and expiresAt value.');
  }

  return body;
}

async function getKey({ forceRefresh = false } = {}) {
  if (!forceRefresh && hasUsableCachedKey()) return cachedApiKey;

  if (!requestInFlight) {
    requestInFlight = requestNewKey()
      .then(({ apiKey, expiresAt }) => {
        cachedApiKey = apiKey;
        cachedExpiresAt = expiryTimestamp(expiresAt);
        return cachedApiKey;
      })
      .finally(() => {
        requestInFlight = null;
      });
  }

  return requestInFlight;
}

function invalidateKey() {
  cachedApiKey = null;
  cachedExpiresAt = 0;
}

async function getFreshKeyAfterOpenAIRejection() {
  invalidateKey();
  return getKey({ forceRefresh: true });
}

function showKeygenError(error) {
  const message = error?.message || 'The AI is temporarily unavailable.';
  if (error?.fix) console.error(error.fix);
  return { error: message };
}

module.exports = {
  getKey,
  getFreshKeyAfterOpenAIRejection,
  invalidateKey,
  showKeygenError,
  MindDoKeyError,
};
