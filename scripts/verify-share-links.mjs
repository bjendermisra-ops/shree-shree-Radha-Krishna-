import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import middleware, { config } from '../middleware.js';

const site = 'https://www.srisriradhakrishnachandra.online';
const play = 'https://play.google.com/store/apps/details?id=com.iskcon.hadapsar.santosh.in';
const route = (path, method = 'GET') => middleware(new Request(site + path, { method }));

function check(path, referrer = '', method) {
  const response = route(path, method);
  assert.equal(response.status, 307, path);
  assert.equal(response.body, null);
  assert.equal(response.headers.get('location'), play + (referrer ? '&referrer=' + encodeURIComponent(referrer) : ''), path);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
}

test('app invitations with and without a trailing slash bypass the legacy waiting page', () => {
  for (const path of ['/app', '/app/', '/app/index', '/app/index.html', '/app?id=other&referrer=other']) check(path);
});

test('new live shares and videos retain the video and start time', () => {
  check('/bhakti/watch?v=hWvf_MFjypo', 'bt_v=hWvf_MFjypo&bt_t=0');
  check('/bhakti/watch?v=1pLgOaRIyo4&t=125', 'bt_v=1pLgOaRIyo4&bt_t=125');
  check('/bhakti/watch?v=1pLgOaRIyo4&event=katha-1&t=200', 'bt_v=1pLgOaRIyo4&bt_t=0');
  check('/bhakti/watch?v=1pLgOaRIyo4&t=99999', 'bt_v=1pLgOaRIyo4&bt_t=43200');
  check('/bhakti/watch?v=1pLgOaRIyo4&t=-42', 'bt_v=1pLgOaRIyo4&bt_t=0');
  check('/live/watch?event=old&lang=hi');
  check('/live/watch');
});

test('daily darshan, pages, calendar dates and songs retain their typed IDs', () => {
  check('/darshan/view?id=d_12-3', 'dd_id=d_12-3');
  check('/open/content?type=page&id=katha', 'rk_type=page&rk_id=katha');
  check('/open/content?type=page&id=quizhome', 'rk_type=page&rk_id=quizhome');
  check('/open/content?type=page&id=calendar&date=2028-02-29', 'rk_type=page&rk_id=calendar&rk_date=2028-02-29');
  check('/open/content?type=geet&id=abc.A_1-~', 'rk_type=geet&rk_id=abc.A_1-~');
});

test('untrusted links never change the package, add arbitrary tracking or choose a target', () => {
  check('/bhakti/watch?v=1pLgOaRIyo4&id=wrong&referrer=other&lang=hi&url=https://example.org', 'bt_v=1pLgOaRIyo4&bt_t=0');
  for (const path of [
    '/bhakti/watch?v=1pLgOaRIyo4&v=1pLgOaRIyo4',
    '/bhakti/watch?v=1pLgOaRIyo4&event=bad%20id',
    '/bhakti/watch?v=invalid', '/darshan/view?id=foo%26id%3Dbar',
    '/darshan/view?id=a&id=b', '/open/content?type=page&id=donate',
    '/open/content?type=geet&id=a%2Fb', '/open/content?type=geet&id=abc&date=2028-02-29',
    '/open/content?type=page&id=calendar&date=2027-02-29',
    '/open/content?type=page&id=calendar&date=2026-12-27&date=2026-12-28',
    '/open/content?type=page&id=schedule&date=2026-12-27',
  ]) check(path);
});

test('only share routes redirect, including HEAD requests and old HTML aliases', () => {
  for (const path of ['/', '/visit', '/.well-known/assetlinks.json', '/seva/dono/pay', '/api/donations', '/bhakti/watch/something']) {
    assert.equal(route(path), undefined);
  }
  for (const path of config.matcher) {
    check(path, '', 'HEAD');
    assert.equal(route(path, 'POST').status, 405);
  }
  check('/bhakti/watch/?v=1pLgOaRIyo4', 'bt_v=1pLgOaRIyo4&bt_t=0');
  check('/darshan/view.html?id=abc', 'dd_id=abc');
});

test('plain static hosting also has no web player or script delay', () => {
  for (const path of config.matcher.filter(p => p.endsWith('.html') && !p.startsWith('/app/'))) {
    const html = readFileSync(new URL('../public' + path, import.meta.url), 'utf8');
    assert.ok(html.includes('content="0;url=' + play + '"'));
    assert.doesNotMatch(html, /<script|iframe|continue in browser|youtube\.com/i);
  }
});
