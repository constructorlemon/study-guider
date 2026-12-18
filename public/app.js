'use strict';

const $ = (selector) => document.querySelector(selector);
let worksheetText = '';
let toastTimer;

function applyTheme(theme) {
  const color = theme.color || 'lavender';
  const style = theme.style || 'soft';
  const seasonChoice = theme.season || 'auto';
  const activeSeason = seasonChoice === 'auto' ? currentSeason() : seasonChoice;
  document.body.dataset.themeColor = color;
  document.body.dataset.themeStyle = style;
  document.body.dataset.themeSeason = activeSeason;
  document.body.dataset.themeSeasonChoice = seasonChoice;

  document.querySelectorAll('.theme-swatch').forEach((button) => {
    const selected = button.dataset.themeColor === color;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-checked', String(selected));
  });
  document.querySelectorAll('.style-option').forEach((button) => {
    const selected = button.dataset.themeStyle === style;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-checked', String(selected));
  });
  document.querySelectorAll('.season-option').forEach((button) => {
    const selected = button.dataset.themeSeason === seasonChoice;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-checked', String(selected));
  });
}

function currentSeason() {
  const month = new Date().getMonth() + 1;
  if (month === 10) return 'halloween';
  if (month === 12) return 'christmas';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'ocean';
  if (month === 9 || month === 11) return 'autumn';
  return 'everyday';
}

function closeThemePanel() {
  const panel = $('#theme-panel');
  panel.hidden = true;
  $('#theme-toggle').setAttribute('aria-expanded', 'false');
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800);
}

function setActiveView(viewName) {
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.classList.toggle('active', item.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach((panel) => {
    const active = panel.dataset.panel === viewName;
    panel.hidden = !active;
    panel.classList.toggle('active-view', active);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderAnswer(container, text) {
  container.replaceChildren();
  text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean).forEach((part) => {
    const heading = part.match(/^#{1,3}\s+(.+)$/);
    const element = document.createElement(heading ? 'h4' : 'p');
    element.textContent = heading ? heading[1] : part;
    container.appendChild(element);
  });
}

function renderRecentQuestions() {
  const recent = $('#recent-questions');
  const state = StudyStorage.readState();
  recent.replaceChildren();

  if (!state.recentQuestions.length) {
    recent.innerHTML = '<p class="empty-state">Your saved questions will appear here.</p>';
    return;
  }

  state.recentQuestions.slice(0, 4).forEach((item) => {
    const card = document.createElement('button');
    card.className = 'recent-item';
    card.type = 'button';
    const question = document.createElement('strong');
    question.textContent = item.question;
    const answer = document.createElement('p');
    answer.textContent = item.answer;
    card.append(question, answer);
    card.addEventListener('click', () => {
      $('#question-input').value = item.question;
      setActiveView('ask');
      $('#question-input').focus();
    });
    recent.appendChild(card);
  });
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function renderUploads() {
  const list = $('#upload-list');
  const state = StudyStorage.readState();
  list.replaceChildren();

  if (!state.uploads.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No PDFs added yet.';
    list.appendChild(empty);
    return;
  }

  state.uploads.forEach((file) => {
    const item = document.createElement('div');
    item.className = 'upload-item';
    item.innerHTML = '<span class="file-icon">▧</span><div></div>';
    const details = item.querySelector('div');
    const name = document.createElement('strong');
    name.textContent = file.name;
    const size = document.createElement('small');
    size.textContent = formatBytes(file.size) + ' · saved locally';
    details.append(name, size);
    list.appendChild(item);
  });
}

async function askServer(message, button, idleLabel) {
  const label = button.querySelector('span');
  button.disabled = true;
  label.textContent = 'Thinking…';

  try {
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.error) {
      throw new Error(body.error || 'I could not answer right now. Check the internet and try again.');
    }
    return body.answer;
  } finally {
    button.disabled = false;
    label.textContent = idleLabel;
  }
}

function buildAskMessage(question) {
  return [
    'The student is in ' + $('#learner-level').value + '.',
    'Use a ' + $('#explanation-style').value.toLowerCase() + ' tone.',
    'Help with this homework question:',
    question,
    'Explain the idea, show a small example when useful, and end with one quick check question.',
  ].join('\n\n');
}

function buildWorksheetMessage(topic, count) {
  return [
    'Create a printable middle-school study worksheet about: ' + topic + '.',
    'Make exactly ' + count + ' numbered practice questions.',
    'Start with the heading WORKSHEET, then the questions.',
    'After the questions, write the heading ANSWER KEY and give a short answer for every numbered question.',
    'Use clear language and safe, correct steps. Do not add unrelated topics.',
  ].join('\n\n');
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelectorAll('.nav-item').forEach((item) => {
  item.addEventListener('click', () => setActiveView(item.dataset.view));
});

document.querySelectorAll('[data-view-jump]').forEach((item) => {
  item.addEventListener('click', () => setActiveView(item.dataset.viewJump));
});

document.querySelectorAll('.idea-button').forEach((button) => {
  button.addEventListener('click', () => {
    $('#question-input').value = button.dataset.example;
    setActiveView('ask');
    $('#question-input').focus();
  });
});

$('#theme-toggle').addEventListener('click', () => {
  const panel = $('#theme-panel');
  panel.hidden = !panel.hidden;
  $('#theme-toggle').setAttribute('aria-expanded', String(!panel.hidden));
});

$('#theme-close').addEventListener('click', closeThemePanel);

document.addEventListener('click', (event) => {
  const panel = $('#theme-panel');
  const toggle = $('#theme-toggle');
  if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) {
    closeThemePanel();
  }
});

document.querySelectorAll('.theme-swatch').forEach((button) => {
  button.addEventListener('click', () => {
    const theme = StudyStorage.saveTheme(
      button.dataset.themeColor,
      document.body.dataset.themeStyle || 'soft',
      document.body.dataset.themeSeasonChoice || 'auto',
    ).theme;
    applyTheme(theme);
    showToast('Color saved.');
  });
});

document.querySelectorAll('.style-option').forEach((button) => {
  button.addEventListener('click', () => {
    const theme = StudyStorage.saveTheme(
      document.body.dataset.themeColor || 'lavender',
      button.dataset.themeStyle,
      document.body.dataset.themeSeasonChoice || 'auto',
    ).theme;
    applyTheme(theme);
    showToast('Style saved.');
  });
});

document.querySelectorAll('.season-option').forEach((button) => {
  button.addEventListener('click', () => {
    const theme = StudyStorage.saveTheme(
      document.body.dataset.themeColor || 'lavender',
      document.body.dataset.themeStyle || 'soft',
      button.dataset.themeSeason,
    ).theme;
    applyTheme(theme);
    showToast(button.dataset.themeSeason === 'auto' ? 'Seasonal mode saved.' : 'Season saved.');
  });
});

$('#ask-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = $('#question-input').value.trim();
  if (!question) {
    showToast('Type a question first.');
    $('#question-input').focus();
    return;
  }

  const button = $('#ask-submit');
  const result = $('#ask-result');
  try {
    const answer = await askServer(buildAskMessage(question), button, 'Explain this');
    renderAnswer($('#ask-answer'), answer);
    result.hidden = false;
    StudyStorage.addQuestion(question, answer);
    renderRecentQuestions();
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    renderAnswer($('#ask-answer'), error.message);
    result.hidden = false;
  }
});

$('#worksheet-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const topic = $('#worksheet-topic').value.trim();
  if (!topic) {
    showToast('Add a skill or topic first.');
    $('#worksheet-topic').focus();
    return;
  }

  const button = $('#worksheet-submit');
  try {
    worksheetText = await askServer(
      buildWorksheetMessage(topic, $('#worksheet-count').value),
      button,
      'Build my worksheet',
    );
    renderAnswer($('#worksheet-answer'), worksheetText);
    $('#worksheet-result').hidden = false;
    $('#worksheet-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Your worksheet is ready.');
  } catch (error) {
    renderAnswer($('#worksheet-answer'), error.message);
    $('#worksheet-result').hidden = false;
  }
});

$('#download-worksheet').addEventListener('click', () => {
  if (worksheetText) downloadText('study-guider-worksheet.txt', worksheetText);
});

$('#download-key').addEventListener('click', () => {
  if (!worksheetText) return;
  const marker = worksheetText.search(/ANSWER KEY/i);
  const answerKey = marker === -1 ? worksheetText : worksheetText.slice(marker);
  downloadText('study-guider-answer-key.txt', answerKey);
});

$('#pdf-input').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    showToast('Please choose a PDF file.');
    event.target.value = '';
    return;
  }

  StudyStorage.saveUpload(file);
  renderUploads();
  showToast('PDF added to your local study shelf.');
  event.target.value = '';
});

applyTheme(StudyStorage.readState().theme);
renderRecentQuestions();
renderUploads();
