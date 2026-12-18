'use strict';

const STORAGE_KEY = 'study-guider-state-v1';
const defaultTheme = { color: 'lavender', style: 'soft', season: 'auto' };
const starterState = {
  recentQuestions: [
    {
      question: 'What does a variable mean in algebra?',
      answer: 'A variable is a letter or symbol that stands for a number we do not know yet.',
    },
    {
      question: 'How can I study for a vocabulary quiz?',
      answer: 'Make a short practice list, cover the definitions, and explain each word in your own sentence.',
    },
  ],
  uploads: [],
  theme: defaultTheme,
};

function cloneStarterState() {
  return JSON.parse(JSON.stringify(starterState));
}

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === 'object') {
      return {
        recentQuestions: Array.isArray(saved.recentQuestions) ? saved.recentQuestions : [],
        uploads: Array.isArray(saved.uploads) ? saved.uploads : [],
        theme: {
          color: saved.theme?.color || defaultTheme.color,
          style: saved.theme?.style || defaultTheme.style,
          season: saved.theme?.season || defaultTheme.season,
        },
      };
    }
  } catch {
    // A broken local save should not stop the app from opening.
  }

  const firstState = cloneStarterState();
  writeState(firstState);
  return firstState;
}

function writeState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function addQuestion(question, answer) {
  const state = readState();
  state.recentQuestions.unshift({
    question,
    answer,
    savedAt: new Date().toISOString(),
  });
  state.recentQuestions = state.recentQuestions.slice(0, 8);
  writeState(state);
  return state;
}

function saveUpload(file) {
  const state = readState();
  state.uploads.unshift({
    name: file.name,
    size: file.size,
    type: file.type || 'application/pdf',
    savedAt: new Date().toISOString(),
  });
  state.uploads = state.uploads.slice(0, 8);
  writeState(state);
  return state;
}

function saveTheme(color, style, season) {
  const state = readState();
  state.theme = { color, style, season: season || defaultTheme.season };
  writeState(state);
  return state;
}

window.StudyStorage = {
  readState,
  addQuestion,
  saveUpload,
  saveTheme,
};
