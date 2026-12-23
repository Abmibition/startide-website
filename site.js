'use strict';

const menu = document.querySelector('#menu');
const toggle = document.querySelector('#menu-toggle');
function showMenu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  menu.classList.toggle('open', open);
}
toggle.addEventListener('click', () => showMenu(!menu.classList.contains('open')));
document.addEventListener('click', e => {
  if (!toggle.contains(e.target)) showMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.classList.contains('open')) {
    showMenu(false);
    toggle.focus();
  }
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('header')) showMenu(false);
});

function activate(tab) {
  for (const t of tab.parentElement.querySelectorAll('[role=tab]')) {
    const active = t === tab;
    t.setAttribute('aria-selected', String(active));
    t.tabIndex = active ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !active;
  }
}
document.querySelectorAll('[role=tablist]').forEach(list => {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', e => {
      const next = {ArrowLeft:(i+tabs.length-1)%tabs.length, ArrowRight:(i+1)%tabs.length, Home:0, End:tabs.length-1}[e.key];
      if (next === undefined) return;
      e.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  });
});
document.querySelectorAll('[data-show]').forEach(link => {
  link.addEventListener('click', () => activate(document.getElementById('tab-' + link.dataset.show)));
});
const android = document.querySelector('.platform.and');
if (android && /Android/i.test(navigator.userAgent)) {
  android.parentElement.prepend(android);
  android.querySelector('a').textContent = '';
  const apk = document.querySelector('#install-and .button');
  android.querySelector('a').append(apk.querySelector('svg').cloneNode(true),'Download APK');
  const win = document.querySelector('.platform.win a');
  win.lastChild.textContent = 'Windows';
  activate(document.querySelector('#tab-install-and'));
}

const modal = document.querySelector('#screenshot');
if (modal) {
  const dest = modal.querySelector('img');
  document.querySelectorAll('.shot').forEach(el => el.addEventListener('click', () => {
    const image = el.querySelector('img');
    dest.src = image.src;
    dest.alt = image.alt;
    modal.showModal();
  }));
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.close();
  });
}
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const code = button.closest('.checksum').querySelector('code');
    const status = document.getElementById('copied');
    const label = button.querySelector('span');
    try {
      await navigator.clipboard.writeText(code.textContent.trim());
      label.textContent = 'Copied';
      status.textContent = 'SHA-256 copied to the clipboard.';
      setTimeout(() => {
        label.textContent = 'Copy';
        status.textContent = '';
      }, 2300);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'The checksum is selected. Use your device’s Copy command.';
    }
  });
}
