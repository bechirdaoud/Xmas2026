const trips = [
  { date: '2030-04-12', display: '12 Apr', title: 'Arrive by the Douro', place: 'Porto', country: 'Portugal', xy: [-8.61, 41.15], plan: ['Arrive and leave your bags at the hotel.', 'Walk through Ribeira and cross the river.', 'Choose a riverside spot for dinner.'], room: 'Douro Guesthouse', costs: [['Station transfer', 22], ['Room', 115], ['Meals', 58]] },
  { date: '2030-04-13', display: '13 Apr', title: 'On to Galicia', place: 'Vigo', country: 'Spain', xy: [-8.72, 42.24], plan: ['Take an illustrative morning train north.', 'Walk the waterfront and stop for lunch.', 'Check into the sample harbour guesthouse.'], room: 'Harbour Guesthouse', costs: [['Train for two', 54], ['Room', 98], ['Meals', 64]] },
  { date: '2030-04-14', display: '14 Apr', title: 'Stone lanes of Santiago', place: 'Santiago de Compostela', country: 'Spain', xy: [-8.54, 42.88], plan: ['Head to Santiago after breakfast.', 'Explore the streets around Praza do Obradoiro.', 'Have dinner in the old town.'], room: 'Old Town Guesthouse', costs: [['Train for two', 28], ['Room', 112], ['Meals', 70], ['Museum option', 18]] },
  { date: '2030-04-15', display: '15 Apr', title: 'The last morning', place: 'Santiago de Compostela', country: 'Spain', xy: [-8.54, 42.88], plan: ['Have coffee in the old town.', 'Continue to the station with time to spare.', 'Return home.'], room: 'Home', costs: [['Departure transfer', 26], ['Meals', 44]] },
];

const photos = {
  Porto: {
    file: 'porto.webp', caption: 'Ribeira, Porto', credit: 'Paula Santos',
    url: 'https://commons.wikimedia.org/wiki/File:Porto_Ribeira.jpg',
    license: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  'Santiago de Compostela': {
    file: 'santiago.webp', caption: 'Praza do Obradoiro, Santiago', credit: 'LANOEL',
    url: 'https://commons.wikimedia.org/wiki/File:Catedral_de_Santiago_de_Compostela_y_Plaza_del_Obradoiro_-_panoramio.jpg',
    license: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
};

const site = document.getElementById('main');
const tabs = [...document.querySelectorAll('.bar nav a')];
const stops = trips.slice(0, 3);
const eur = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const total = day => day.costs.reduce((sum, [, amount]) => sum + amount, 0);
const mapsLink = place => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
const dayLink = day => '#/day/' + day.date;
const point = ([lon, lat]) => [Number(((lon + 11) * 77).toFixed(1)), Number(((44 - lat) * 82).toFixed(1))];
const markerStyle = stop => {
  const [x, y] = point(stop.xy);
  return 'left:' + x / 5.8 + '%;top:' + y / 4.5 + '%';
};
const countries = fetch('./map.json').then(response => response.ok ? response.json() : []).catch(() => []);
let outlines = [];
void countries.then(value => {
  outlines = value;
  paintLand();
});

function paintLand() {
  const land = site.querySelector('.land');
  if (!land) return;
  land.replaceChildren(...outlines.map(path => {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    shape.setAttribute('d', path);
    return shape;
  }));
}

function photo(place) {
  const image = photos[place];
  if (!image) return '<p class="photo-fallback">Photo discovery is available through the map listing.</p>';
  return `<figure><img src="./images/${image.file}" alt="${image.caption}" width="760" height="510"><figcaption>${image.caption} ·
  <a href="${image.url}" target="_blank" rel="noreferrer">${image.credit}</a> · <a href="${image.license}" target="_blank" rel="noreferrer">CC BY-SA 3.0</a></figcaption></figure>`;
}

function mapMarkup(dayIndex = 0) {
  const line = stops.map(stop => point(stop.xy).join(',')).join(' ');
  return `<section class="map-card" aria-label="Route across Portugal and Spain">
    <div class="map-shell"><svg viewBox="0 0 580 450" aria-hidden="true"><g class="land"></g>
    <polyline points="${line}" class="route-line"/><text x="356" y="310">PORTUGAL</text><text x="399" y="110">SPAIN</text></svg>
    ${stops.map((stop, index) => `<button class="pin" style="${markerStyle(stop)}" data-stop="${index}" type="button" aria-label="${stop.place}" aria-pressed="${index === dayIndex}"><span>${index + 1}</span> ${stop.place}</button>`).join('')}</div>
    <div class="map-details" aria-live="polite"></div></section>`;
}

function selectStop(index) {
  const day = stops[index];
  if (!day) return;
  site.querySelectorAll('[data-stop]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.stop === String(index))));
  site.querySelectorAll('[data-select]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.select === String(index))));
  site.querySelector('.map-details').innerHTML = `<div><p class="label">${day.display} · ${day.country}</p><h3>${day.place}</h3></div><div class="actions">
    <a href="${dayLink(day)}">View day</a><a href="${mapsLink(day.place)}" target="_blank" rel="noreferrer">Directions</a></div>`;
}

function costRows(day) {
  return day.costs.map(([label, amount]) => `<li><span>${label}</span><b>${eur.format(amount)}</b></li>`).join('');
}

function heading(title, label, intro) {
  return `<section class="title"><p class="label">${label}</p><h1>${title}</h1><p>${intro}</p></section>`;
}

function overview() {
  return `<section class="hero"><div class="hero-copy"><p class="label">Fictional sample · 12–15 Apr 2030</p>
    <h1>Atlantic<br>Weekend</h1><p>A short example journey from the Douro waterfront to Santiago’s stone lanes.</p></div>
    <div class="photographs">${photo('Porto')}${photo('Santiago de Compostela')}</div></section>
    <div class="trip-measures"><div><strong>4</strong> days</div><div><strong>3</strong> nights</div><div><strong>2</strong> countries</div></div>
    <div class="journey"><h2>Journey plan</h2><div class="split"><div class="stack">
      ${trips.map((day, index) => `<article class="card"><p class="label">${day.display} · ${day.place}</p><h3><a href="${dayLink(day)}">${day.title}</a></h3><p>${day.plan[1]}</p>
      <div class="actions"><a href="${dayLink(day)}">Open daily plan</a>${index < stops.length ? `<button type="button" class="link-button" data-select="${index}" aria-pressed="${index === 0}">On map</button>` : ''}</div></article>`).join('')}
    </div>${mapMarkup()}</div></div>`;
}

function daily(day, index) {
  return heading(day.title, 'Sample day ' + (index + 1) + ' · ' + day.display, day.place + ', ' + day.country) +
    `<div class="split"><article class="card"><h2>Daily plan</h2>${day.plan.map((item, i) => `<div class="period"><h3>${['Morning', 'Afternoon', 'Evening'][i]}</h3><p>${item}</p></div>`).join('')}
    <div class="period"><h3>Overnight</h3><p>${day.room}</p></div>
    <details><summary>Daily estimate · ${eur.format(total(day))}</summary><ul class="costs">${costRows(day)}</ul></details></article>${mapMarkup(Math.min(index, stops.length - 1))}</div>
    <div class="day-nav"><a href="${index ? dayLink(trips[index - 1]) : '#/'}">${index ? 'Previous day' : 'Full plan'}</a><a href="${index + 1 < trips.length ? dayLink(trips[index + 1]) : '#/'}">${index + 1 < trips.length ? 'Next day' : 'Full plan'}</a></div>`;
}

function stays() {
  return heading('Where to stay', 'Fictional sample', 'Example guesthouses with destination photos and map links.') +
    `<div class="stay-grid">${stops.map(day => `<article class="card stay"><div>${photo(day.place)}</div><div class="stay-text">
    <p class="label">${day.display} · 1 night</p><h2>${day.room}</h2><p>${day.place}</p><div class="actions"><a href="${dayLink(day)}">View day</a>
    <a href="${mapsLink(day.place)}" target="_blank" rel="noreferrer">Destination map</a></div></div></article>`).join('')}</div>`;
}

function budget() {
  const tripTotal = trips.reduce((sum, current) => sum + total(current), 0);
  return heading('Trip budget', 'Illustrative estimate', 'Follow the example allowances by day.') +
    `<div class="budget-readout"><strong id="budget-amount">${eur.format(tripTotal)}</strong><label><input type="checkbox" id="contingency"> Add 10% contingency</label></div>
    <div class="stack">${trips.map(day => `<details class="card"><summary>${day.display} · ${day.title} · ${eur.format(total(day))}</summary><ul class="costs">${costRows(day)}</ul></details>`).join('')}</div>`;
}

function render() {
  const route = window.location.hash.slice(1) || '/';
  const index = trips.findIndex(day => route === '/day/' + day.date);
  const active = route.startsWith('/day/') ? '/' : route;
  tabs.forEach(tab => {
    if (tab.hash === '#' + active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  site.innerHTML = (index >= 0) ? daily(trips[index], index)
    : route === '/map' ? heading('Journey map', 'Route overview', 'Select a stop to open its day plan.') + mapMarkup()
    : route === '/stays' ? stays()
    : route === '/budget' ? budget()
    : overview();
  paintLand();
  if (site.querySelector('.map-details')) selectStop(Math.max(0, Math.min(index, stops.length - 1)));
  window.scrollTo(0, 0);
  site.focus({ preventScroll: true });
}

site.addEventListener('click', event => {
  const button = event.target.closest('[data-stop], [data-select]');
  if (!button) return;
  selectStop(Number(button.dataset.stop ?? button.dataset.select));
  if (button.dataset.select && window.innerWidth < 760) site.querySelector('.map-card')?.scrollIntoView({ block: 'start' });
});

site.addEventListener('change', event => {
  if (event.target.id === 'contingency') {
    const base = trips.reduce((sum, current) => sum + total(current), 0);
    document.getElementById('budget-amount').textContent = eur.format(base * (event.target.checked ? 1.1 : 1));
  }
});

document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); site.focus(); });
window.addEventListener('hashchange', render);
render();
