// Android resolves verified App Links before making an HTTP request.
// A browser reaching these routes should receive only the Google Play redirect.
export const config = {
  matcher: [
    '/app', '/app/index', '/app/index.html',
    '/bhakti/watch', '/bhakti/watch.html',
    '/darshan/view', '/darshan/view.html',
    '/open/content', '/open/content.html',
    '/live/watch', '/live/watch.html',
  ],
};

const store = 'https://play.google.com/store/apps/details?id=com.iskcon.hadapsar.santosh.in';
const pages = new Set([
  'aarti-pustak', 'calendar', 'courses', 'katha', 'daily_darshan', 'global_jap',
  'mantras', 'schedule', 'vaishnav-geet', 'bhakti_tube', 'gallery',
  'daily-reflection', 'kids_class', 'media', 'quizhome', 'game', 'about', 'contact-us',
]);

function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value + 'T00:00:00Z');
  return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === value;
}

// Keep the native install-referrer formats. Do not forward arbitrary query
// parameters, tracking data or duplicate IDs to the store.
function installReferrer(path, query) {
  const unique = (...names) => names.every(name => query.getAll(name).length <= 1);
  const id = query.get('id') || '';

  if (path === '/bhakti/watch') {
    const video = query.get('v') || '';
    const event = query.get('event');
    if (!unique('v', 'event', 't') || !/^[A-Za-z0-9_-]{11}$/.test(video)) return '';
    if (event !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(event)) return '';
    const time = query.get('t') || '';
    const seconds = event === null && /^\d+$/.test(time) ? Math.min(43200, Number(time)) : 0;
    return 'bt_v=' + video + '&bt_t=' + seconds;
  }

  if (path === '/darshan/view' && unique('id') && /^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    return 'dd_id=' + id;
  }

  if (path === '/open/content' && unique('type', 'id', 'date')) {
    const type = query.get('type');
    const date = query.get('date');
    if (type === 'geet' && date === null && /^[A-Za-z0-9_.~-]{1,180}$/.test(id)) {
      return 'rk_type=geet&rk_id=' + id;
    }
    if (type === 'page' && pages.has(id)) {
      if (date !== null && (id !== 'calendar' || !calendarDate(date))) return '';
      return 'rk_type=page&rk_id=' + id + (date ? '&rk_date=' + date : '');
    }
  }

  // An invitation or event-only link has no video ID. Avoid a network lookup.
  return '';
}

export default function middleware(request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '');
  if (!config.matcher.includes(path)) return;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const referrer = installReferrer(path.replace(/\.html$/, ''), url.searchParams);
  const location = referrer ? store + '&referrer=' + encodeURIComponent(referrer) : store;
  return new Response(null, {
    status: 307,
    headers: {
      Location: location,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
    },
  });
}
