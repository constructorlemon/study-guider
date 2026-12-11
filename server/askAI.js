'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  getKey,
  getFreshKeyAfterOpenAIRejection,
} = require('./getKey');

function projectFile(fileName) {
  const candidates = [
    path.join(process.cwd(), fileName),
    path.join(__dirname, '..', fileName),
  ];
  return candidates.find((filePath) => fs.existsSync(filePath)) || candidates[0];
}

function readAiInstructions() {
  const brief = fs.readFileSync(projectFile('BRIEF.md'), 'utf8');
  const heading = '## My AI’s instructions';
  const start = brief.indexOf(heading);
  if (start === -1) {
    throw new Error('The AI instructions are missing from BRIEF.md.');
  }

  const section = brief.slice(start);
  const nextHeading = section.slice(heading.length).search(/\n##\s/);
  return (nextHeading === -1 ? section : section.slice(0, heading.length + nextHeading)).trim();
}

function readModelName() {
  const notes = fs.readFileSync(projectFile('NOTES.md'), 'utf8');
  const match = notes.match(/^OpenAI model:\s*(\S+)\s*$/m);
  if (!match) {
    throw new Error('The OpenAI model is missing from NOTES.md.');
  }
  return match[1];
}

async function readJson(response) {
  return response.json().catch(() => ({}));
}

function wasKeyRejected(response, body) {
  const code = body?.error?.code;
  return response.status === 401
    || response.status === 403
    || code === 'invalid_api_key'
    || code === 'authentication_error';
}

async function callOpenAI(apiKey, userMessage) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: readModelName(),
      messages: [
        { role: 'system', content: readAiInstructions() },
        { role: 'user', content: userMessage },
      ],
    }),
  });

  return { response, body: await readJson(response) };
}

async function askAI(userMessage) {
  if (typeof userMessage !== 'string' || !userMessage.trim()) {
    throw new Error('Please type a question first.');
  }

  let result = await callOpenAI(await getKey(), userMessage.trim());
  if (wasKeyRejected(result.response, result.body)) {
    result = await callOpenAI(
      await getFreshKeyAfterOpenAIRejection(),
      userMessage.trim(),
    );
  }

  if (!result.response.ok) {
    const error = new Error(
      result.body?.error?.message || 'The AI could not answer that right now.',
    );
    error.fix = result.body?.error?.fix || 'Check the internet connection and try again.';
    throw error;
  }

  const answer = result.body?.choices?.[0]?.message?.content;
  if (!answer) {
    throw new Error('The AI returned an empty answer.');
  }
  return answer;
}

function safeErrorMessage(error) {
  if (error?.fix) console.error(error.fix);
  return error?.message || 'I could not answer right now. Check the internet and try again.';
}

module.exports = {
  askAI,
  safeErrorMessage,
};
