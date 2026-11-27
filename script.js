const header = document.querySelector('.site-header');
const menu = header.querySelector('.menu-toggle');
const nav = document.getElementById('site-nav');
const navLinks = [...nav.querySelectorAll('a')];
const sections = navLinks.map(link => document.getElementById(link.hash.slice(1)));
const mobile = window.matchMedia('(max-width: 760px)');

function setMenu(open, returnFocus = false) {
  menu.setAttribute('aria-expanded', String(open));
  if (returnFocus) menu.focus({preventScroll: true});
}
function syncMenu() {
  setMenu(false);
  menu.hidden = !mobile.matches;
}
header.classList.add('menu-enabled');
syncMenu();
mobile.addEventListener('change', syncMenu);
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false, true);
  }
});
document.addEventListener('pointerdown', event => {
  if (!header.contains(event.target)) setMenu(false);
});
header.addEventListener('focusout', event => {
  if (!header.contains(event.relatedTarget)) setMenu(false);
});
header.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || !mobile.matches) return;
  const target = document.getElementById(link.hash.slice(1));
  setMenu(false);
  if (target) {
    target.setAttribute('tabindex', '-1');
    target.focus({preventScroll: true});
  }
});
window.addEventListener('hashchange', () => setMenu(false));

let frame = 0;
function updateNavigation() {
  frame = 0;
  const readingLine = header.offsetHeight + Math.min(innerHeight * .15, 112);
  let current = null;
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= readingLine) current = section;
  }
  // A short last section cannot always scroll all the way to the reading line.
  if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2) {
    current = sections.at(-1);
  }
  for (const link of navLinks) {
    if (current && link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
function scheduleNavigation() {
  if (!frame) frame = requestAnimationFrame(updateNavigation);
}
window.addEventListener('scroll', scheduleNavigation, {passive: true});
window.addEventListener('resize', scheduleNavigation);
window.addEventListener('pageshow', scheduleNavigation);
updateNavigation();

document.getElementById('year').textContent = new Date().getFullYear();
const copyButton = document.querySelector('.copy-phone');
const phone = document.querySelector('.phone-link').getAttribute('href').slice(4);
copyButton.hidden = false;
copyButton.addEventListener('click', async () => {
  const status = document.getElementById('copy-status');
  try {
    await navigator.clipboard.writeText(phone);
    status.textContent = '已复制：' + phone;
  } catch {
    status.textContent = '请手动复制：' + phone;
  }
});
