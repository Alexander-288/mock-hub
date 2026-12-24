const list = document.getElementById('list');
const frame = document.getElementById('frame');
const empty = document.getElementById('empty');
const toggle = document.getElementById('toggle');
const scroller = list.parentElement;
const layer = list.querySelector('.liquid');
const liquid = Liquid.create(layer);
const phone = matchMedia('(max-width: 760px)');
let mocks = [];
let shown = '';
let active = null;

function setClosed(closed, save = true) {
  document.body.classList.toggle('closed', closed);
  toggle.setAttribute('aria-expanded', String(!closed));
  toggle.setAttribute('aria-label', closed ? 'Show sidebar' : 'Hide sidebar');
  if (save && !phone.matches) localStorage.setItem('sidebarClosed', closed ? '1' : '');
}

const linkTo = (mock, page) => `#/${encodeURIComponent(mock.name)}/${encodeURIComponent(page.file)}`;

// Reads "#/mock-name/page.html"
function current() {
  const [, name, file] = location.hash.split('/').map(decodeURIComponent);
  const mock = mocks.find((m) => m.name === name);
  return { name, mock, page: mock?.pages.find((p) => p.file === file) ?? mock?.pages[0] };
}

function addLink(text, href, className) {
  const a = document.createElement('a');
  a.textContent = text;
  a.href = href;
  a.className = className;
  list.append(a);
}

function buildList() {
  list.replaceChildren(layer);
  active = null;
  let group;
  for (const m of mocks) {
    if (m.group !== group) {
      group = m.group;
      const label = document.createElement('span');
      label.className = 'fl-sidenav-group';
      label.textContent = group;
      list.append(label);
    }
    addLink(m.title, linkTo(m, m.pages[0]), '');
    for (const p of m.pages.slice(1)) addLink(p.title, linkTo(m, p), 'page');
  }
}

const rectOf = (el) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });

// The drop pours to the picked link
function mark(href) {
  const link = [...list.querySelectorAll('a')].find((a) => a.getAttribute('href') === href) ?? null;
  if (link === active) return;
  active?.removeAttribute('aria-current');
  link?.setAttribute('aria-current', 'page');
  if (link && active) liquid.pour(rectOf(link), { intensity: 0.8 });
  else if (link) liquid.set(rectOf(link));
  layer.hidden = !link;
  active = link;
  link?.scrollIntoView({ block: 'nearest' });
}

// Soft fades at the ends while there is more to scroll
function edges() {
  scroller.classList.toggle('is-start', scroller.scrollTop > 2);
  scroller.classList.toggle('is-end', scroller.scrollTop < scroller.scrollHeight - scroller.clientHeight - 2);
}

function render() {
  const { name, mock, page } = current();
  mark(mock ? linkTo(mock, page) : null);

  const src = mock ? new URL(`mocks/${encodeURIComponent(mock.name)}/${encodeURIComponent(page.file)}`, document.baseURI).href : '';
  if (src !== shown) {
    shown = src;
    // replace() keeps the back button clean
    frame.contentWindow.location.replace(src || 'about:blank');
  }
  frame.hidden = !mock;
  empty.hidden = Boolean(mock);
  document.title = mock ? `${mock.title} - Mock Hub` : 'Mock Hub';
  if (!mocks.length) empty.textContent = 'No mocks yet. Open a new session in this project and describe one. It will show up here.';
  else if (name) empty.textContent = `There is no mock called "${name}". Pick one from the sidebar.`;
  else empty.textContent = 'Pick a mock from the sidebar.';
}

async function load() {
  const data = await (await fetch('mocks.json')).json();
  mocks = data.mocks;
  buildList();
  render();
  edges();
  return data;
}

toggle.addEventListener('click', () => setClosed(!document.body.classList.contains('closed')));
addEventListener('hashchange', render);
list.addEventListener('click', (e) => {
  if (phone.matches && e.target.closest('a')) setClosed(true);
});

scroller.addEventListener('scroll', edges, { passive: true });
const resized = new ResizeObserver(() => {
  if (active) liquid.set(rectOf(active));
  edges();
});
resized.observe(list);
resized.observe(scroller);

// Refresh on save, only when the local server is running
function watch() {
  const events = new EventSource('events');
  // Also runs after a reconnect, so nothing is missed
  events.onopen = () => load();
  events.onmessage = async (e) => {
    const changed = JSON.parse(e.data);
    if (changed.includes('/site')) return location.reload();
    const before = shown;
    await load();
    if (shown && shown === before && changed.includes(current().name)) frame.contentWindow.location.reload();
  };
}

setClosed(phone.matches || localStorage.getItem('sidebarClosed') === '1', false);
if ((await load()).live) watch();
