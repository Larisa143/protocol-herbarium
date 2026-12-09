'use strict';

const entries = new Map(catalog.entries.map(entry => [entry.id, entry]));
const groups = new Map(catalog.groups.map(group => [group.id, group]));
const featured = ['HTTP', 'DNS', 'TCP', 'Wi-Fi', 'IP', 'TLS-SSL', 'UDP', 'HTTPS', 'Ethernet'];
const featuredSet = new Set(featured);
const order = [...featured.map(id => entries.get(id)), ...catalog.entries.filter(entry => !featuredSet.has(entry.id))];
const tones = { '01': 'green', '02': 'sand', '03': 'pink', '04': 'sand', '05': 'pink', '06': 'green', '07': 'sand', '08': 'green', '09': 'pink' };
const routes = [
  {
    title: 'Открываем сайт',
    text: 'Устройство подключается к сети, получает настройки, ищет адрес сайта и открывает защищённое соединение.',
    ids: ['Wi-Fi', 'DHCP', 'DNS', 'TCP', 'TLS-SSL', 'HTTPS'],
  },
  {
    title: 'Отправляем письмо',
    text: 'Почтовый сервер находит адресата по записи MX. Получатель открывает доставленное письмо из своего ящика.',
    ids: ['SMTP', 'DNS', 'IMAP', 'POP3'],
  },
  {
    title: 'Начинаем видеозвонок',
    text: 'Браузеры согласуют параметры через сервер сигнализации. Звук и видео идут по защищённому медиаканалу.',
    ids: ['WebSocket', 'WebRTC', 'UDP'],
  },
];

const query = document.querySelector('#query');
const filters = document.querySelector('#filters');
const cards = document.querySelector('#cards');
const resultsTitle = document.querySelector('#results-title');
const resultsCount = document.querySelector('#results-count');
const dialog = document.querySelector('#lesson');
const lessonContent = document.querySelector('#lesson-content');
const more = document.createElement('button');
const batchSize = 9;
let active = 'all';
let limit = batchSize;
let trigger = null;
let lessonOpen = null;

function node(tag, className = '', label = '') {
  const part = document.createElement(tag);
  part.className = className;
  part.textContent = label;
  return part;
}

function normalize(text) {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const indexed = new Map(order.map(entry => {
  const aliases = entry.id === 'Wi-Fi' ? ' wifi вай фай' : '';
  return [entry.id, normalize([entry.id, entry.title, entry.subtitle, entry.summary, entry.flow, entry.details, groups.get(entry.category).name, aliases].join(' '))];
}));

function makeLink(id, label, className = '') {
  const link = node('a', className, label);
  link.href = '#protocol=' + encodeURIComponent(id);
  link.dataset.protocol = id;
  return link;
}

function filterButton(id, label, count) {
  const button = node('button', 'filter');
  button.type = 'button';
  button.dataset.category = id;
  button.setAttribute('aria-pressed', String(id === active));
  button.append(node('span', '', label), node('span', '', String(count)));
  return button;
}

function protocolCard(entry) {
  const card = makeLink(entry.id, '', 'card');
  card.dataset.tone = tones[entry.category];
  card.append(
    node('span', 'card-topic', groups.get(entry.category).name),
    node('span', 'card-name', entry.name),
    node('span', 'card-sub', entry.subtitle),
    node('span', 'card-open', 'Читать конспект'),
  );
  return card;
}

function renderCatalog() {
  const tokens = normalize(query.value).split(' ').filter(Boolean);
  const hits = order.filter(entry => (active === 'all' || entry.category === active) && tokens.every(term => indexed.get(entry.id).includes(term)));
  const label = active === 'all' ? 'Все протоколы' : groups.get(active).name;
  resultsTitle.textContent = label;
  const count = hits.length;
  const displayed = Math.min(count, limit);
  resultsCount.textContent = displayed < count ? `Показано ${displayed} из ${count}` : `Протоколов: ${count}`;
  if (count) {
    cards.replaceChildren(...hits.slice(0, limit).map(protocolCard));
  } else {
    cards.replaceChildren(node('p', 'empty', 'Ничего не найдено. Измените запрос или выберите другую тему.'));
  }
  more.hidden = limit >= count;
}

function renderRoutes() {
  const grid = document.querySelector('#path-grid');
  for (const route of routes) {
    const article = node('article', 'path');
    const links = node('ol', 'path-links');
    links.setAttribute('aria-label', 'Протоколы в сценарии');
    for (const id of route.ids) {
      const item = node('li');
      item.append(makeLink(id, entries.get(id).name));
      links.append(item);
    }
    article.append(node('h3', '', route.title), node('p', '', route.text), links);
    grid.append(article);
  }
}

function lessonPart(heading, text) {
  const section = node('section', 'lesson-part');
  section.append(node('h3', '', heading), node('p', '', text));
  return section;
}

function renderLesson(id) {
  const entry = entries.get(id);
  const title = node('h2', '', entry.name);
  title.id = 'lesson-title';
  title.tabIndex = -1;
  const related = node('section', 'lesson-part');
  const list = node('ul', 'lesson-related');
  for (const link of entry.related) {
    const item = node('li');
    const anchor = makeLink(link.id, '');
    anchor.append(node('strong', '', entries.get(link.id).name), document.createTextNode(' — ' + link.description));
    item.append(anchor);
    list.append(item);
  }
  related.append(node('h3', '', 'Связанные понятия'), list);
  const source = node('a', 'lesson-source', 'Урок на Protocol Explorer');
  source.href = 'https://protocol-explorer-alpha.vercel.app/';
  source.target = '_blank';
  source.rel = 'noopener';
  lessonContent.replaceChildren(
    node('p', 'lesson-category', groups.get(entry.category).name),
    title,
    node('p', 'lesson-title-sub', entry.subtitle),
    lessonPart('Назначение', entry.summary),
    lessonPart('Ход обмена', entry.flow),
    lessonPart('Параметры и стандарты', entry.details),
    related,
    source,
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  title.focus({ preventScroll: true });
}

function syncUrl() {
  const id = new URLSearchParams(location.hash.slice(1)).get('protocol');
  if (entries.has(id)) {
    if (lessonOpen !== id || !dialog.open) {
      lessonOpen = id;
      renderLesson(id);
    }
  } else {
    lessonOpen = null;
    if (dialog.open) dialog.close();
  }
}

filters.append(filterButton('all', 'Все протоколы', order.length));
for (const group of groups.values()) filters.append(filterButton(group.id, group.name, group.count));
filters.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  active = button.dataset.category;
  limit = batchSize;
  for (const filter of filters.children) filter.setAttribute('aria-pressed', String(filter === button));
  renderCatalog();
});

more.type = 'button';
more.className = 'more';
more.textContent = 'Показать ещё';
cards.after(more);
more.addEventListener('click', () => {
  const previous = cards.children.length;
  limit += batchSize;
  renderCatalog();
  cards.children[previous]?.focus({ preventScroll: true });
});

document.querySelector('.search').addEventListener('submit', event => event.preventDefault());
query.addEventListener('input', () => {
  limit = batchSize;
  renderCatalog();
});

document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !dialog.open && !event.target.matches('input, textarea, [contenteditable]')) {
    event.preventDefault();
    query.focus();
  }
});
document.addEventListener('click', event => {
  const link = event.target.closest('[data-protocol]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  if (dialog.open) {
    history.replaceState(history.state, '', link.hash);
  } else {
    trigger = link;
    history.pushState({ openedFromCatalog: true }, '', link.hash);
  }
  syncUrl();
});
dialog.addEventListener('close', () => {
  if (lessonOpen) {
    lessonOpen = null;
    if (history.state?.openedFromCatalog) {
      history.back();
    } else {
      history.replaceState(null, '', '#catalog');
      document.querySelector('#catalog').scrollIntoView();
    }
  }
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  trigger = null;
});
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
window.addEventListener('popstate', syncUrl);
window.addEventListener('hashchange', syncUrl);
renderCatalog();
renderRoutes();
syncUrl();
