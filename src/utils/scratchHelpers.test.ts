import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySearchQuery,
  formatCompactNumber,
  isValidScratchId,
  isValidScratchUsername,
  parseCommentTokens,
  safeExternalUrl,
} from './scratchHelpers';

test('isValidScratchId validates numeric IDs strictly', () => {
  assert.equal(isValidScratchId('10128407'), true);
  assert.equal(isValidScratchId(60917032), true);
  assert.equal(isValidScratchId('0'), false);
  assert.equal(isValidScratchId('-5'), false);
  assert.equal(isValidScratchId('123abc'), false);
  assert.equal(isValidScratchId(''), false);
});

test('isValidScratchUsername accepts valid Scratch handles and blocks unsafe chars', () => {
  assert.equal(isValidScratchUsername('_Appleup_'), true);
  assert.equal(isValidScratchUsername('griffpatch'), true);
  assert.equal(isValidScratchUsername('user-name_1'), true);
  assert.equal(isValidScratchUsername('../etc/passwd'), false);
  assert.equal(isValidScratchUsername('hello world'), false);
  assert.equal(isValidScratchUsername(''), false);
});

test('safeExternalUrl blocks javascript and data schemes', () => {
  assert.equal(safeExternalUrl('https://scratch.mit.edu/projects/104/'), 'https://scratch.mit.edu/projects/104/');
  assert.equal(safeExternalUrl('http://example.com'), 'http://example.com/');
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(safeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
});

test('classifySearchQuery detects project IDs, URLs, mentions, and free text', () => {
  assert.deepEqual(classifySearchQuery('10128407'), { kind: 'project', id: 10128407 });
  assert.deepEqual(classifySearchQuery('@_Appleup_'), { kind: 'user', username: '_Appleup_' });
  assert.deepEqual(
    classifySearchQuery('https://scratch.mit.edu/projects/60917032/'),
    { kind: 'project', id: 60917032 }
  );
  assert.deepEqual(
    classifySearchQuery('https://scratch.mit.edu/studios/31288111/'),
    { kind: 'studio', id: 31288111 }
  );
  assert.deepEqual(
    classifySearchQuery('https://scratch.mit.edu/users/griffpatch/'),
    { kind: 'user', username: 'griffpatch' }
  );
  assert.deepEqual(classifySearchQuery('minecraft'), { kind: 'query', query: 'minecraft' });
});

test('parseCommentTokens extracts mentions and Scratch project links safely', () => {
  const tokens = parseCommentTokens('Merhaba @griffpatch! Bak: https://scratch.mit.edu/projects/10128407/');
  assert.deepEqual(tokens, [
    { type: 'text', value: 'Merhaba ' },
    { type: 'mention', username: 'griffpatch' },
    { type: 'text', value: '! Bak: ' },
    { type: 'projectLink', id: 10128407, label: 'scratch.mit.edu/projects/10128407' },
  ]);
});

test('formatCompactNumber formats large counts cleanly', () => {
  assert.equal(formatCompactNumber(42), '42');
  assert.equal(formatCompactNumber(1_250_000), '1,3M');
  assert.equal(formatCompactNumber(12_400), '12,4 bin');
});
