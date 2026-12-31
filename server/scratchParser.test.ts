import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeHtmlEntities,
  extractCookieValue,
  isScratchRateLimited,
  normalizeProjectDetail,
  normalizeUserProfile,
  parseSiteApiCommentsHtml,
} from './scratchParser';

test('isScratchRateLimited catches HTTP 429 and Scratch HTTP 200 JSON rate limit payload', () => {
  assert.equal(isScratchRateLimited(429, ''), true);
  assert.equal(isScratchRateLimited(200, '{  "response": "Too many requests"}'), true);
  assert.equal(isScratchRateLimited(200, '{"id":104,"title":"Weekend"}'), false);
});

test('extractCookieValue extracts named cookies and ignores quoted empty values', () => {
  const headers = [
    'scratchcsrftoken=abc123token; Path=/; Secure',
    'scratchsessionsid="sess_xyz_999"; HttpOnly; Path=/',
    'emptycookie=""; Path=/',
  ];
  assert.equal(extractCookieValue(headers, 'scratchcsrftoken'), 'abc123token');
  assert.equal(extractCookieValue(headers, 'scratchsessionsid'), 'sess_xyz_999');
  assert.equal(extractCookieValue(headers, 'emptycookie'), null);
});

test('decodeHtmlEntities decodes safe text entities', () => {
  assert.equal(decodeHtmlEntities('A &amp; B &lt;3 &quot;ok&quot; &#39;hi&#39;'), 'A & B <3 "ok" \'hi\'');
});

test('parseSiteApiCommentsHtml extracts parent comments and replies cleanly without scripts', () => {
  const html = `
    <li class="top-level-reply">
      <div id="comments-1001" class="comment" data-comment-id="1001">
        <a href="/users/YusfernBackk/"><img class="avatar" src="//cdn2.scratch.mit.edu/get_image/user/181366173_60x60.png"></a>
        <div class="content">hapi krismıs</div>
        <span class="time" title="2026-12-24">1 saat önce</span>
      </div>
      <div id="comments-1002" class="comment" data-comment-id="1002">
        <a href="/users/_Appleup_/"><img class="avatar" src="//cdn2.scratch.mit.edu/get_image/user/177438081_60x60.png"></a>
        <div class="content">@YusfernBackk &amp; selam!</div>
        <span class="time" title="2026-12-24">30 dk önce</span>
      </div>
    </li>
  `;
  const parsed = parseSiteApiCommentsHtml(html);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].author, 'YusfernBackk');
  assert.equal(parsed[0].authorId, 181366173);
  assert.equal(parsed[0].content, 'hapi krismıs');
  assert.equal(parsed[0].replies.length, 1);
  assert.equal(parsed[0].replies[0].author, '_Appleup_');
  assert.equal(parsed[0].replies[0].content, '@YusfernBackk & selam!');
});

test('normalizeProjectDetail and normalizeUserProfile map Scratch API fields accurately', () => {
  const proj = normalizeProjectDetail(
    {
      id: 10128407,
      title: 'Paper Minecraft',
      instructions: 'WASD',
      description: 'Credits',
      comments_allowed: true,
      is_published: true,
      author: { id: 1882674, username: 'griffpatch', scratchteam: false },
      stats: { views: 1000, loves: 200, favorites: 150, remixes: 50 },
    },
    'trampoline'
  );
  assert.equal(proj?.id, 10128407);
  assert.equal(proj?.author, 'griffpatch');
  assert.equal(proj?.views, 1000);
  assert.equal(proj?.thumbnail, '/api/media/thumbnail/10128407');

  const user = normalizeUserProfile(
    {
      id: 177438081,
      username: '_Appleup_',
      scratchteam: false,
      history: { joined: '2026-09-28T12:45:03.000Z' },
      profile: { country: 'Andorra', bio: 'Ben appleup', status: 'yarışma' },
    },
    'trampoline'
  );
  assert.equal(user?.username, '_Appleup_');
  assert.equal(user?.country, 'Andorra');
  assert.equal(user?.avatarUrl, '/api/media/avatar/177438081');
});
