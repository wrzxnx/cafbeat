(() => {
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const url = new URL(location.href);
  function language(tag) {
    if (!tag) return;
    const code = tag.toLowerCase().replaceAll('_', '-');
    if (/^zh-(hant|tw|hk|mo)/.test(code)) return 'zh-Hant';
    if (/^zh/.test(code)) return 'zh-Hans';
    const base = code.split('-')[0];
    if (['en','ja','ko','th'].includes(base)) return base;
  }
  const lang = language(url.searchParams.get('lang')) || language(navigator.language) || 'en';
  const copy = translations[lang];
  document.documentElement.lang = lang;
  if (copy.title) {
    document.title = copy.title;
    $('meta[name=description]').content = copy.intro;
  }
  all('[data-i]').forEach(node => {
    if (copy[node.dataset.i]) node.textContent = copy[node.dataset.i];
  });
  for (const key of ['terms','privacy']) {
    const link = $('[data-i=' + key + ']');
    link.search = '?lang=' + lang;
  }
  const picker = $('#language');
  picker.value = lang;
  picker.setAttribute('aria-label', copy.language);
  $('#language-name').textContent = picker.selectedOptions[0].textContent;
  picker.onchange = () => {
    const next = new URL(location.href);
    next.searchParams.set('lang', picker.value);
    location.assign(next);
  };

  const menu = $('#menu');
  const mobileNav = $('#mobile-nav');
  menu.setAttribute('aria-label', copy.menu);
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

  function setImage(image, name) {
    image.dataset.art = name;
    image.src = 'assets/' + lang + '/' + name + '.webp';
    if (image.hasAttribute('data-panel')) {
      const article = image.closest('article');
      image.alt = article.querySelector('h3').textContent + ' · ' + article.querySelector('[aria-pressed=true]').textContent;
    }
  }
  all('[data-art]').forEach(image => setImage(image, image.dataset.art));
  $('[data-art=score]').alt = $('[data-i=listen]').textContent;
  all('[data-view]').forEach(button => {
    button.onclick = () => {
      for (const option of button.parentNode.children) option.setAttribute('aria-pressed', option === button);
      setImage(button.closest('article').querySelector('[data-panel]'), button.dataset.view);
    };
  });
  // Use the monthly album to follow the recording one day at a time.
  const viewer = $('#viewer');
  const monthAudio = $('#month-audio');
  const calendar = $('#calendar');
  const close = $('#close');
  close.setAttribute('aria-label', copy.close);
  close.onclick = () => viewer.close();
  viewer.onclick = e => { if (e.target === viewer) viewer.close(); };
  viewer.onclose = () => monthAudio.pause();
  function showImage(src, alt, monthly = false) {
    const image = viewer.querySelector('img');
    image.src = src;
    image.alt = alt;
    viewer.setAttribute('aria-label', alt);
    monthAudio.hidden = calendar.hidden = !monthly;
    viewer.showModal();
  }
  all('.display').forEach(button => {
    button.onclick = () => {
      const panel = button.querySelector('[data-panel]');
      showImage(panel.src, panel.alt);
    };
  });
  $('#monthly').onclick = () => {
    audio.pause();
    showImage('assets/' + lang + '/album0.webp', copy.monthly, true);
    // If autoplay is unavailable the dialog still has the native audio controls.
    monthAudio.play().catch(() => {});
  };
  function followMonth() {
    const day = Math.min(29, Math.floor(monthAudio.currentTime / bar));
    // The six sample albums use the same Sunday-first calendar grid.
    calendar.style.left = (12.8 + 12.4 * (day % 7)) + '%';
    calendar.style.top = (32.1 + 12.9 * Math.floor(day / 7)) + '%';
  }
  monthAudio.addEventListener('timeupdate', followMonth);
  monthAudio.addEventListener('seeked', followMonth);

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
  const bar = 2.5;
  followMonth();
  const audio = $('#audio');
  const sounds = all('[data-sound]');
  const plays = all('[data-play]');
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
      button.innerHTML = '<img alt="" src="assets/cups/' + color + '.png">';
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
    const playing = !audio.paused;
    const label = playing ? copy.pause : copy.play;
    document.body.classList.toggle('playing', playing);
    $('[data-play-label]').textContent = label;
    for (const button of plays) {
      button.setAttribute('aria-label', label);
      button.querySelector('use').setAttribute('href', playing ? '#pause' : '#play');
    }
    cancelAnimationFrame(frame);
    tick();
  }
  const error = $('#error');
  function play() {
    error.hidden = true;
    audio.play().catch(e => {
      if (e.name === 'AbortError') return;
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
      audio.src = 'assets/audio/' + button.dataset.sound + '.wav';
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
})();
