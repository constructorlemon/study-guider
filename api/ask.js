'use strict';

const { askAI, safeErrorMessage } = require('../server/askAI');

function readMessage(request) {
  if (request.body && typeof request.body === 'object') {
    return request.body.message;
  }

  if (typeof request.body === 'string') {
    try {
      return JSON.parse(request.body).message;
    } catch {
      return undefined;
    }
  }

  return undefined;
}

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const answer = await askAI(readMessage(request));
    return response.status(200).json({ answer });
  } catch (error) {
    return response.status(502).json({ error: safeErrorMessage(error) });
  }
};
