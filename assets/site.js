(() => {
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const lang = document.documentElement.lang;
  const copy = JSON.parse($('#strings')?.textContent || '{}');
  const bar = 2.5;

  function initLanguages() {
    // Relative directory links work directly when previewing local files too.
    if (location.protocol === 'file:') {
      for (const link of all('a[href]')) {
        const next = new URL(link.href);
        if (next.protocol !== 'file:' || !next.pathname.endsWith('/')) continue;
        next.pathname += 'index.html';
        link.href = next;
      }
    }
    // Only carry an anchor to a translation containing the same section.
    const localeLinks = all('.choices a, .languages a');
    const article = document.querySelector('.guide, .story');
    function syncSection() {
      const hash = location.hash;
      const section = document.getElementById(hash.slice(1));
      for (const link of localeLinks) {
        const sameTemplate = !article || link.dataset.home === undefined;
        link.hash = sameTemplate && section && section.closest('main') ? hash : '';
      }
    }
    syncSection();
    window.addEventListener('hashchange', syncSection);
    const picker = $('#language');
    if (!picker) return;
    document.addEventListener('click', e => {
      if (!picker.contains(e.target) || e.target.closest('a')) picker.open = false;
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && picker.open) {
        picker.open = false;
        picker.querySelector('summary').focus();
      }
    });
    picker.addEventListener('focusout', e => {
      if (e.relatedTarget && !picker.contains(e.relatedTarget)) picker.open = false;
    });
  }

  function openQuestion() {
    const question = document.getElementById(location.hash.slice(1));
    if (question?.matches('.faq details')) question.open = true;
  }
  openQuestion();
  window.addEventListener('hashchange', openQuestion);

  function initMenu() {
    const menu = $('#menu');
    const mobileNav = $('#mobile-nav');
    if (!menu || !mobileNav) return;
    function toggleMenu(open) {
      menu.setAttribute('aria-expanded', String(open));
      mobileNav.hidden = !open;
    }
    menu.onclick = () => toggleMenu(mobileNav.hidden);
    document.addEventListener('click', e => {
      if (!menu.contains(e.target)) toggleMenu(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !mobileNav.hidden) {
        toggleMenu(false);
        menu.focus();
      }
    });
  }

  function initTabs() {
    function setImage(image, name) {
      image.dataset.art = name;
      image.src = copy.root + 'assets/' + lang + '/' + name + '.webp';
      if (image.hasAttribute('data-panel')) {
        const article = image.closest('article');
        image.alt = article.querySelector('h3').textContent + ' · ' + article.querySelector('[aria-pressed=true]').textContent;
      }
    }
    all('[data-view]').forEach(button => {
      button.onclick = () => {
        for (const option of button.parentNode.children) option.setAttribute('aria-pressed', option === button);
        setImage(button.closest('article').querySelector('[data-panel]'), button.dataset.view);
      };
    });
  }

  function initViewer() {
    const viewer = $('#viewer');
    const close = $('#close');
    const image = viewer?.querySelector('img');
    if (!viewer?.showModal || !close || !image) return;
    const monthAudio = $('#month-audio');
    const calendar = $('#calendar');
    close.onclick = () => { monthAudio?.pause(); viewer.close(); };
    viewer.onclick = e => { if (e.target === viewer) viewer.close(); };
    viewer.onclose = () => monthAudio?.pause();
    function show(src, alt, monthly = false) {
      image.src = src;
      image.alt = alt;
      viewer.setAttribute('aria-label', alt);
      if (monthAudio) monthAudio.hidden = !monthly;
      if (calendar) calendar.hidden = !monthly;
      viewer.showModal();
    }
    all('.display, [data-zoom]').forEach(button => {
      button.onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const panel = button.querySelector('[data-panel],img:only-child');
        if (!panel) return;
        event.preventDefault();
        show(panel.src, panel.alt);
      };
    });
    initMonth(show, monthAudio, calendar);
  }

  function initMonth(show, monthAudio, calendar) {
    const monthly = $('#monthly');
    if (!monthly || !monthAudio || !calendar) return;
    monthly.onclick = () => {
      $('#audio')?.pause();
      show(copy.root + 'assets/' + lang + '/album0.webp', copy.monthly, true);
      monthAudio.play().catch(() => {}); // Native controls remain available.
    };
    all('[data-month]').forEach(button => { button.onclick = monthly.onclick; });
    function followMonth() {
      const day = Math.min(29, Math.floor(monthAudio.currentTime / bar));
      // The six sample albums use the same Sunday-first calendar grid.
      calendar.style.left = (12.8 + 12.4 * (day % 7)) + '%';
      calendar.style.top = (32.1 + 12.9 * Math.floor(day / 7)) + '%';
    }
    monthAudio.addEventListener('timeupdate', followMonth);
    monthAudio.addEventListener('seeked', followMonth);
    followMonth();
  }

  function initWeek() {
    // One bar per day, rendered with the iPhone app's BeatRhythm at 96 bpm.
    // Each entry contains its clock time, brand color and position on the staff.
    const week = [
      [['08:00','luckin',14]],
      [['10:20','starbucks',29], ['15:00','cotti',69]],
      [['09:30','dunkin',23]],
      [['12:10','blue_bottle',48]],
      [['08:48','cotti',14], ['16:00','luckin',69]],
      [['11:12','manner',29]],
      [['14:20','starbucks',69]]
    ];
    const audio = $('#audio');
    if (!audio || !$('#score') || !copy.days) return;
    const sounds = all('[data-sound]');
    const plays = all('[data-play]');
    const record = $('.record-control');
    const prompt = $('#record-prompt');
    if (record) record.hidden = false;
    let offset = 0;
    let frame;
    let lastCup;
    let lastSecond;
    const cups = [];
    week.forEach((entries, i) => {
      const day = document.createElement('div');
      day.className = 'day';
      const name = copy.days[i];
      day.innerHTML = '<span>' + name + '</span>';
      entries.forEach(([time, color, height], j) => {
        const button = document.createElement('button');
        const start = (i + j / entries.length) * bar;
        button.className = 'cup';
        button.type = 'button';
        button.title = name + ' · ' + time;
        button.setAttribute('aria-label', copy.play + ' · ' + name + ' ' + time);
        button.style.top = height + 'px';
        button.innerHTML = '<img alt="" src="' + copy.root + 'assets/cups/' + color + '.png">';
        button.onclick = () => { seek(start); play(); };
        day.append(button);
        cups.push({button, day, start});
      });
      $('#score').append(day);
    });

    function seek(time) {
      offset = time;
      if (audio.readyState) audio.currentTime = time;
      update();
    }
    function update() {
      const t = audio.readyState ? audio.currentTime : offset;
      const second = Math.round(t);
      if (second !== lastSecond) {
        $('#elapsed').textContent = '0:' + String(second).padStart(2, '0');
        lastSecond = second;
      }
      let active;
      if ((!audio.paused || t > 0) && !audio.ended) {
        for (const cup of cups) if (cup.start <= t) active = cup;
      }
      if (active === lastCup) return;
      lastCup?.button.classList.remove('active');
      lastCup?.day.classList.remove('active');
      active?.button.classList.add('active');
      active?.day.classList.add('active');
      lastCup = active;
    }
    function tick() {
      update();
      if (!audio.paused) frame = requestAnimationFrame(tick);
    }
    function state() {
      const playing = !audio.paused && !audio.ended;
      if (playing && prompt) prompt.hidden = true;
      const label = playing ? copy.pause : copy.play;
      document.body.classList.toggle('playing', playing);
      all('[data-play-label]').forEach(el => el.textContent = label);
      for (const button of plays) {
        const showPrompt = button === record && prompt && !prompt.hidden;
        button.setAttribute('aria-label', showPrompt ? prompt.textContent : label);
        button.querySelector('use').setAttribute('href', playing ? '#pause' : '#play');
      }
      cancelAnimationFrame(frame);
      tick();
    }
    const error = $('#error');
    function play(onEntry = false) {
      error.hidden = true;
      audio.play().catch(e => {
        if (e.name === 'AbortError') return;
        if (onEntry && prompt) {
          // A browser can decline sound until the listener presses Play.
          prompt.hidden = false;
          state();
          return;
        }
        error.textContent = copy.error;
        error.hidden = false;
        state();
      });
    }
    plays.forEach(button => {
      button.onclick = () => {
        if (!audio.paused) audio.pause();
        else {
          if (audio.ended) seek(0);
          play();
        }
      };
    });
    for (const button of sounds) {
      button.onclick = () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        const resume = !audio.paused;
        const position = audio.ended ? 0 : (audio.readyState ? audio.currentTime : offset);
        audio.pause();
        for (const option of sounds) option.setAttribute('aria-pressed', option === button);
        audio.src = copy.root + 'assets/audio/' + button.dataset.sound + '.wav';
        seek(position);
        if (resume) play();
      };
    }
    for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, state);
    audio.addEventListener('loadedmetadata', () => {
      if (offset > 0) audio.currentTime = offset;
    });
    audio.addEventListener('seeked', update);
    state();

    // The record appears only on homepages. Never restart on pause or tab return.
    if (record) {
      function startPreview() {
        if (document.hidden) return;
        document.removeEventListener('visibilitychange', startPreview);
        if (audio.paused && !audio.ended && !audio.currentTime && !offset && !$('#viewer')?.open) play(true);
      }
      if (document.hidden) document.addEventListener('visibilitychange', startPreview);
      else startPreview();
    }
  }

  initLanguages();
  initMenu();
  initTabs();
  initWeek();
  initViewer();
})();
