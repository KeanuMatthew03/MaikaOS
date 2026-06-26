/* =====================================================
   CHIKA OS — Anniversary Desktop Experience
   Script: Window Manager, Apps, Audio, Particles
   ===================================================== */

// ===================== HELPERS =====================
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ===================== STATE =====================
const state = {
  apps: {
    letter: { unlocked: true, completed: false, open: false, minimized: false },
    mail:   { unlocked: false, completed: false, open: false, minimized: false },
    memory: { unlocked: false, completed: false, open: false, minimized: false }
  },
  windowZIndex: 100,
  easterClickCount: 0,
  letterTypingStarted: false,
  letterTypingDone: false,
  mailSwapCount: 0,
  mailMaxSwaps: 4,
  currentSlide: 0,
  mailCanYes: false
};

// ===================== ELEMENTS =====================
const el = {
  bootScreen: $('#boot-screen'),
  desktop: $('#desktop'),
  particles: $('#particles'),
  easterHeart: $('#easter-heart'),
  easterPopup: $('#easter-popup'),
  easterClose: $('#easter-close'),
  taskbarTabs: $('#taskbar-tabs'),
  taskbarClock: $('#taskbar-clock'),
  soundBtn: $('#sound-btn'),
  finalScreen: $('#final-screen'),
  finalParticles: $('#final-particles'),
  // Letter
  letterText: $('#letter-text'),
  letterCursor: $('#typewriter-cursor'),
  letterContinue: $('#letter-continue-btn'),
  letterPaper: $('#letter-paper'),
  // Mail
  mailPhaseEnvelope: $('#mail-phase-envelope'),
  mailPhaseQuestion: $('#mail-phase-question'),
  mailPhaseAccepted: $('#mail-phase-accepted'),
  mailEnvelopeImg: $('#mail-envelope-img'),
  mailYes: $('#mail-yes'),
  mailNo: $('#mail-no'),
  mailButtons: $('#mail-buttons'),
  // Memory
  slideshow: $('#slideshow'),
  slideCounter: $('#slide-counter'),
  slidePrev: $('#slide-prev'),
  slideNext: $('#slide-next'),
  memoryFinish: $('#memory-finish-btn')
};

// ===================== AUDIO =====================
const bgMusic = new Audio('music.mp3');
bgMusic.loop = true;

function startMusic() {
  if (bgMusic.paused) {
    bgMusic.play().then(() => {
      el.soundBtn.classList.add('playing');
      removeAutoplayListeners();
    }).catch(err => {
      console.log('Autoplay blocked. Will play on first interaction.');
    });
  }
}

function removeAutoplayListeners() {
  document.removeEventListener('click', startMusic);
  document.removeEventListener('touchstart', startMusic);
}

function toggleSound() {
  if (bgMusic.paused) {
    startMusic();
  } else {
    bgMusic.pause();
    el.soundBtn.classList.remove('playing');
    removeAutoplayListeners();
  }
}

// ===================== CLOCK =====================
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  el.taskbarClock.textContent = `${h}:${m}`;
}

// ===================== BOOT SEQUENCE =====================
function boot() {
  setTimeout(() => {
    el.bootScreen.classList.add('fade-out');
    setTimeout(() => {
      el.bootScreen.style.display = 'none';
      el.desktop.style.display = 'block';
      createParticles();
      updateClock();
      setInterval(updateClock, 30000);
    }, 800);
  }, 1500);
}

// ===================== WINDOW MANAGER =====================
const appNames = {
  letter: '📩 Letter',
  mail: '💌 Mail',
  memory: '🖼️ Memory'
};

function openWindow(appId) {
  const appState = state.apps[appId];
  if (!appState.unlocked) return;

  const win = $(`#window-${appId}`);
  if (!win) return;

  // Restore from minimized
  if (appState.minimized) {
    win.classList.remove('hidden');
    win.classList.add('opening');
    appState.minimized = false;
    updateTaskbarTab(appId, false);
    win.addEventListener('animationend', function handler() {
      win.classList.remove('opening');
      win.removeEventListener('animationend', handler);
    });
    focusWindow(appId);
    return;
  }

  // Already open — just focus
  if (appState.open) {
    focusWindow(appId);
    return;
  }

  // Calculate centered position
  const isMobile = window.innerWidth < 768;
  const winWidth = isMobile
    ? window.innerWidth * 0.92
    : (appId === 'memory' ? 550 : appId === 'mail' ? 460 : 480);
  const winLeft = (window.innerWidth - winWidth) / 2;
  const winTop = Math.max(16, (window.innerHeight - 460) / 2 - 24);

  win.style.width = winWidth + 'px';
  win.style.left = winLeft + 'px';
  win.style.top = winTop + 'px';

  // Show with animation
  win.classList.remove('hidden');
  win.classList.add('opening');
  win.addEventListener('animationend', function handler() {
    win.classList.remove('opening');
    win.removeEventListener('animationend', handler);
  });

  appState.open = true;
  focusWindow(appId);
  addTaskbarTab(appId);

  // App-specific initialization
  if (appId === 'letter' && !state.letterTypingStarted) {
    state.letterTypingStarted = true;
    startTypewriter();
  }
  if (appId === 'memory') {
    initSlideshow();
  }
}

function closeWindow(appId) {
  const win = $(`#window-${appId}`);
  if (!win) return;

  win.classList.add('closing');
  win.addEventListener('animationend', function handler() {
    win.classList.remove('closing');
    win.classList.add('hidden');
    state.apps[appId].open = false;
    state.apps[appId].minimized = false;
    removeTaskbarTab(appId);
    win.removeEventListener('animationend', handler);
  });
}

function minimizeWindow(appId) {
  const win = $(`#window-${appId}`);
  if (!win) return;

  win.classList.add('minimizing');
  win.addEventListener('animationend', function handler() {
    win.classList.remove('minimizing');
    win.classList.add('hidden');
    state.apps[appId].minimized = true;
    updateTaskbarTab(appId, true);
    win.removeEventListener('animationend', handler);
  });
}

function focusWindow(appId) {
  state.windowZIndex++;
  const win = $(`#window-${appId}`);
  if (!win) return;

  $$('.app-window').forEach(w => w.classList.remove('focused'));
  win.style.zIndex = state.windowZIndex;
  win.classList.add('focused');

  // Update taskbar active tab
  $$('.taskbar-tab').forEach(t => t.classList.remove('active'));
  const tab = $(`.taskbar-tab[data-app="${appId}"]`);
  if (tab) tab.classList.add('active');
}

// ===================== DRAG =====================
const drag = { active: false, win: null, offsetX: 0, offsetY: 0 };

function initDrag() {
  // Mouse
  document.addEventListener('mousedown', (e) => {
    const titlebar = e.target.closest('.window-titlebar');
    if (!titlebar || e.target.closest('.win-ctrl-btn')) return;

    const win = titlebar.closest('.app-window');
    drag.active = true;
    drag.win = win;
    drag.offsetX = e.clientX - win.offsetLeft;
    drag.offsetY = e.clientY - win.offsetTop;
    focusWindow(win.dataset.app);
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!drag.active || !drag.win) return;
    const x = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.offsetX));
    const y = Math.max(0, Math.min(window.innerHeight - 80, e.clientY - drag.offsetY));
    drag.win.style.left = x + 'px';
    drag.win.style.top = y + 'px';
  });

  document.addEventListener('mouseup', () => {
    drag.active = false;
    drag.win = null;
  });

  // Touch
  document.addEventListener('touchstart', (e) => {
    const titlebar = e.target.closest('.window-titlebar');
    if (!titlebar || e.target.closest('.win-ctrl-btn')) return;

    const touch = e.touches[0];
    const win = titlebar.closest('.app-window');
    drag.active = true;
    drag.win = win;
    drag.offsetX = touch.clientX - win.offsetLeft;
    drag.offsetY = touch.clientY - win.offsetTop;
    focusWindow(win.dataset.app);
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!drag.active || !drag.win) return;
    const touch = e.touches[0];
    const x = Math.max(0, touch.clientX - drag.offsetX);
    const y = Math.max(0, touch.clientY - drag.offsetY);
    drag.win.style.left = x + 'px';
    drag.win.style.top = y + 'px';
  }, { passive: true });

  document.addEventListener('touchend', () => {
    drag.active = false;
    drag.win = null;
  });
}

// ===================== TASKBAR TABS =====================
function addTaskbarTab(appId) {
  if ($(`.taskbar-tab[data-app="${appId}"]`)) return;

  const tab = document.createElement('div');
  tab.className = 'taskbar-tab active';
  tab.dataset.app = appId;
  tab.textContent = appNames[appId];
  tab.addEventListener('click', () => {
    if (state.apps[appId].minimized) {
      openWindow(appId);
    } else {
      focusWindow(appId);
    }
  });

  el.taskbarTabs.appendChild(tab);

  // Deactivate other tabs
  $$('.taskbar-tab').forEach(t => {
    if (t.dataset.app !== appId) t.classList.remove('active');
  });
}

function removeTaskbarTab(appId) {
  const tab = $(`.taskbar-tab[data-app="${appId}"]`);
  if (tab) tab.remove();
}

function updateTaskbarTab(appId, isMinimized) {
  const tab = $(`.taskbar-tab[data-app="${appId}"]`);
  if (tab) {
    tab.classList.toggle('minimized', isMinimized);
    tab.classList.toggle('active', !isMinimized);
  }
}

// ===================== APP: LETTER =====================
const letterContent =
`Dear Maika,

Happy Anniversary.

It's still kinda weird to think that helping someone carry water could be the start of one of my favorite memories.

We met during the survey days. I still remember that moment. We were buying water, you looked like you were struggling to carry it. I helped you. It felt like such a small thing. Somehow after that, I kept thinking about you.

As time went by I wanted to know you. I looked forward to our conversations. Little moments became important to me. Before I realized it, I started liking you. Then eventually

I fell in love, with you, Chika.

I'm sorry for every moment I didn't get right throughout this past year. I know I'm still far from perfect. But I hope as we keep going, we grow into better versions of ourselves, for each other. More patient, more understanding, more complete together.

Thank you for being here. Thank you for every laugh, every story, every comfort, every moment that became my favorite part of the day, Chika.

Since June 26, 2025 until today. Thank you for choosing us, for choosing me.

Tonight I want to take you, Chika, to dinner. Just us. Because you deserve to be celebrated and I want to celebrate you.`;

let typewriterIndex = 0;
let typewriterTimer = null;

function startTypewriter() {
  typewriterIndex = 0;
  el.letterText.innerHTML = '';
  el.letterCursor.classList.remove('hidden');
  el.letterContinue.classList.add('hidden');
  typeNextChar();
}

function typeNextChar() {
  if (typewriterIndex < letterContent.length) {
    const char = letterContent[typewriterIndex];
    if (char === '\n') {
      el.letterText.innerHTML += '<br>';
    } else {
      el.letterText.innerHTML += char;
    }
    typewriterIndex++;

    // Auto-scroll letter paper
    if (el.letterPaper) {
      el.letterPaper.scrollTop = el.letterPaper.scrollHeight;
    }

    // Variable typing speed for natural feel
    let delay = 40;
    if (char === '\n') delay = 180;
    else if (char === '.' || char === '!' || char === '?') delay = 250;
    else if (char === ',') delay = 120;
    else if (char === ' ') delay = 60;

    typewriterTimer = setTimeout(typeNextChar, delay);
  } else {
    // Typing complete
    state.letterTypingDone = true;
    el.letterCursor.classList.add('hidden');
    el.letterContinue.classList.remove('hidden');
  }
}

function completeLetter() {
  state.apps.letter.completed = true;
  unlockApp('mail');
}

// ===================== APP: MAIL =====================
function initMail() {
  let mailTeaseTimer = null;

  // Envelope click → reveal question
  el.mailEnvelopeImg.addEventListener('click', () => {
    el.mailPhaseEnvelope.classList.add('hidden');
    el.mailPhaseQuestion.classList.remove('hidden');

    state.mailCanYes = false;
    const subtitle = $('#mail-phase-question .mail-subtitle');
    if (subtitle) {
      subtitle.innerHTML = 'Will you go on a date with me?';
    }

    if (mailTeaseTimer) clearTimeout(mailTeaseTimer);
    mailTeaseTimer = setTimeout(() => {
      state.mailCanYes = true;
      if (subtitle) {
        subtitle.innerHTML = 'Will you go on a date with me? <br><small style="color: #ff6b9d; font-size: 14px; display: block; margin-top: 8px;">Okay, I will stop teasing you now! Click YES! ❤️</small>';
      }
      el.mailButtons.classList.remove('swapped');
      el.mailNo.style.transform = 'translate(0px, 0px)';
    }, 25000); // 25 seconds of teasing/jail
  });

  // NO button dodges mouse
  el.mailNo.addEventListener('mouseover', () => {
    const distance = 180;
    const angle = Math.random() * Math.PI * 2;
    const moveX = Math.cos(angle) * distance;
    const moveY = Math.sin(angle) * distance;
    el.mailNo.style.transition = 'transform 0.3s ease';
    el.mailNo.style.transform = `translate(${moveX}px, ${moveY}px)`;
  });

  // YES button swaps positions with NO
  el.mailYes.addEventListener('mouseover', () => {
    if (!state.mailCanYes) {
      el.mailButtons.classList.toggle('swapped');
      el.mailNo.style.transform = 'translate(0px, 0px)';
    }
  });

  // YES click → accept date
  el.mailYes.addEventListener('click', (e) => {
    if (!state.mailCanYes) {
      e.preventDefault();
      el.mailButtons.classList.toggle('swapped');
      el.mailNo.style.transform = 'translate(0px, 0px)';
      return;
    }
    el.mailPhaseQuestion.classList.add('hidden');
    el.mailPhaseAccepted.classList.remove('hidden');
    state.apps.mail.completed = true;
    unlockApp('memory');
  });
}

// ===================== APP: MEMORY =====================
const memorySlides = Array.from({ length: 45 }, (_, i) => ({
  image: `memories/asset (${i + 1}).jpeg`,
  caption: `Our beautiful memory #${i + 1} ♡`
}));

let slideshowInitialized = false;

function initSlideshow() {
  if (slideshowInitialized) return;
  slideshowInitialized = true;

  el.slideshow.innerHTML = '';
  const gradients = [
    '#ffc1cc, #ff9ab5',
    '#c1d4ff, #a5b8ff',
    '#c1ffd4, #a5ffbb',
    '#ffe1c1, #ffc9a5',
    '#e1c1ff, #c9a5ff'
  ];

  memorySlides.forEach((slide, i) => {
    const div = document.createElement('div');
    div.className = `slide${i === 0 ? ' active' : ''}`;
    div.dataset.index = i;
    div.innerHTML = `
      <div class="slide-image-wrapper">
        <img src="${slide.image}" alt="Memory ${i + 1}"
             onload="this.style.display='block'; this.nextElementSibling.style.display='none';"
             onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
             style="display:none;" />
        <div class="slide-image-placeholder" style="background: linear-gradient(135deg, ${gradients[i % gradients.length]});">
          <span>📷</span>
          <small>Add photo: ${slide.image}</small>
        </div>
      </div>
      <p class="slide-caption">${slide.caption}</p>
    `;
    el.slideshow.appendChild(div);
  });

  state.currentSlide = 0;
  updateSlideNav();
}

function showSlide(index) {
  if (index < 0 || index >= memorySlides.length) return;

  state.currentSlide = index;
  $$('.slide').forEach(s => s.classList.remove('active'));
  const slide = $(`.slide[data-index="${index}"]`);
  if (slide) slide.classList.add('active');

  updateSlideNav();

  // Show finish button on last slide
  if (index === memorySlides.length - 1) {
    el.memoryFinish.classList.remove('hidden');
  } else {
    el.memoryFinish.classList.add('hidden');
  }
}

function updateSlideNav() {
  el.slideCounter.textContent = `${state.currentSlide + 1} / ${memorySlides.length}`;
  el.slidePrev.disabled = state.currentSlide === 0;
  el.slideNext.disabled = state.currentSlide === memorySlides.length - 1;
}

// ===================== UNLOCK APP =====================
function unlockApp(appId) {
  state.apps[appId].unlocked = true;
  const icon = $(`.desktop-icon[data-app="${appId}"]`);
  if (!icon) return;

  icon.classList.remove('locked');
  icon.classList.add('unlocking');

  const badge = icon.querySelector('.lock-badge');
  if (badge) badge.style.display = 'none';

  setTimeout(() => icon.classList.remove('unlocking'), 700);
}

// ===================== FINAL SCREEN =====================
function showFinalScreen() {
  el.finalScreen.classList.remove('hidden');
  el.finalScreen.classList.add('showing');
  createFinalParticles();
}

function createFinalParticles() {
  const emojis = ['♥', '♡', '💕', '✨', '💗', '💖', '🌸'];
  for (let i = 0; i < 35; i++) {
    const heart = document.createElement('div');
    heart.className = 'final-heart-particle';
    heart.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    heart.style.left = Math.random() * 100 + '%';
    heart.style.fontSize = (14 + Math.random() * 22) + 'px';
    heart.style.animationDuration = (5 + Math.random() * 9) + 's';
    heart.style.animationDelay = Math.random() * 6 + 's';
    el.finalParticles.appendChild(heart);
  }
}

// ===================== AMBIENT PARTICLES =====================
function createParticles() {
  const colors = [
    'rgba(255, 107, 157, 0.18)',
    'rgba(255, 182, 193, 0.15)',
    'rgba(255, 150, 180, 0.12)'
  ];

  for (let i = 0; i < 18; i++) {
    const heart = document.createElement('div');
    heart.className = 'particle-heart';
    heart.textContent = '♥';
    heart.style.left = Math.random() * 100 + '%';
    heart.style.fontSize = (10 + Math.random() * 14) + 'px';
    heart.style.color = colors[Math.floor(Math.random() * colors.length)];
    heart.style.setProperty('--particle-opacity', (0.08 + Math.random() * 0.12).toFixed(2));
    heart.style.animationDuration = (10 + Math.random() * 15) + 's';
    heart.style.animationDelay = Math.random() * 12 + 's';
    el.particles.appendChild(heart);
  }
}

// ===================== EASTER EGG =====================
function initEasterEgg() {
  if (el.easterHeart) {
    el.easterHeart.addEventListener('click', () => {
      state.easterClickCount++;

      el.easterHeart.classList.remove('clicked');
      // Force reflow to restart animation
      void el.easterHeart.offsetWidth;
      el.easterHeart.classList.add('clicked');

      if (state.easterClickCount >= 5) {
        if (el.easterPopup) el.easterPopup.classList.remove('hidden');
        state.easterClickCount = 0;
      }
    });
  }

  if (el.easterClose) {
    el.easterClose.addEventListener('click', () => {
      if (el.easterPopup) el.easterPopup.classList.add('hidden');
    });
  }
}

// ===================== EVENT SETUP =====================
function initEvents() {
  // Desktop icon click handler
  $$('.desktop-icon').forEach(icon => {
    const appId = icon.dataset.app;

    icon.addEventListener('click', (e) => {
      e.preventDefault();
      openWindow(appId);
    });
  });

  // Window control buttons
  $$('.minimize-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      minimizeWindow(btn.dataset.app);
    });
  });

  $$('.close-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeWindow(btn.dataset.app);
    });
  });

  // Focus window on click
  $$('.app-window').forEach(win => {
    win.addEventListener('mousedown', () => {
      focusWindow(win.dataset.app);
    });
  });

  // Click desktop background → unfocus all
  el.desktop.addEventListener('click', (e) => {
    if (e.target === el.desktop || e.target === el.particles || e.target.classList.contains('particle-heart')) {
      $$('.app-window').forEach(w => w.classList.remove('focused'));
      $$('.taskbar-tab').forEach(t => t.classList.remove('active'));
    }
  });

  // Letter continue button
  el.letterContinue.addEventListener('click', completeLetter);

  // Mail interactions
  initMail();

  // Memory navigation
  el.slidePrev.addEventListener('click', () => showSlide(state.currentSlide - 1));
  el.slideNext.addEventListener('click', () => showSlide(state.currentSlide + 1));
  el.memoryFinish.addEventListener('click', showFinalScreen);

  // Sound toggle
  el.soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSound();
  });

  // Drag system
  initDrag();

  // Easter egg
  initEasterEgg();

  // Tutorial modal start
  const startBtn = $('#tutorial-start-btn');
  const tutorialModal = $('#tutorial-modal');
  if (startBtn && tutorialModal) {
    startBtn.addEventListener('click', () => {
      tutorialModal.classList.add('hidden');
      startMusic();
    });
  }
}

// ===================== INIT =====================
document.addEventListener('DOMContentLoaded', () => {
  try {
    initEvents();
  } catch (err) {
    console.error('Error during initEvents:', err);
  }

  try {
    boot();
  } catch (err) {
    console.error('Error during boot:', err);
  }

  try {
    // Try to play audio immediately, and fall back to playing on first user click/touch
    startMusic();
    document.addEventListener('click', startMusic);
    document.addEventListener('touchstart', startMusic);
  } catch (err) {
    console.error('Error during music init:', err);
  }
});
