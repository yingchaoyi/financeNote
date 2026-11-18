import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirebaseAuthorizedDomainsUrl,
  isHostnameAuthorized,
  mapAuthErrorMessage,
  pickPreferredAuthorizedOrigins,
} from './authDomain';

const SAMPLE_AUTHORIZED = [
  'crucial-tempest-dd2jw.firebaseapp.com',
  'crucial-tempest-dd2jw.web.app',
  'ais-dev-vy2d4ibtko7wwep4v4e7jn-394993380941.asia-northeast1.run.app',
  'ais-pre-vy2d4ibtko7wwep4v4e7jn-394993380941.asia-northeast1.run.app',
  'ais-mob-vy2d4ibtko7wwep4v4e7jn-394993380941.asia-northeast1.run.app',
];

test('isHostnameAuthorized matches exact domains and subdomains, rejects localhost/unlisted hosts', () => {
  assert.equal(
    isHostnameAuthorized(
      'ais-dev-vy2d4ibtko7wwep4v4e7jn-394993380941.asia-northeast1.run.app',
      SAMPLE_AUTHORIZED
    ),
    true
  );
  assert.equal(
    isHostnameAuthorized('sub.crucial-tempest-dd2jw.web.app', SAMPLE_AUTHORIZED),
    true
  );
  assert.equal(isHostnameAuthorized('localhost', SAMPLE_AUTHORIZED), false);
  assert.equal(isHostnameAuthorized('127.0.0.1', SAMPLE_AUTHORIZED), false);
  assert.equal(
    isHostnameAuthorized('evil-crucial-tempest-dd2jw.web.app', SAMPLE_AUTHORIZED),
    false
  );
  assert.equal(isHostnameAuthorized('127.0.0.1', ['127.0.0.1']), true);
  assert.equal(isHostnameAuthorized('sub.127.0.0.1', ['127.0.0.1']), false);
});

test('pickPreferredAuthorizedOrigins filters internal hosting domains and prioritizes dev/pre/mob', () => {
  const origins = pickPreferredAuthorizedOrigins([
    'crucial-tempest-dd2jw.firebaseapp.com',
    'ais-mob-example.run.app',
    'ais-pre-example.run.app',
    'ais-dev-example.run.app',
    'crucial-tempest-dd2jw.web.app',
  ]);

  assert.equal(origins.length, 3);
  assert.equal(origins[0].url, 'https://ais-dev-example.run.app');
  assert.equal(origins[1].url, 'https://ais-pre-example.run.app');
  assert.equal(origins[2].url, 'https://ais-mob-example.run.app');
});

test('mapAuthErrorMessage flags unauthorized domain even when popup closes manually', () => {
  const res = mapAuthErrorMessage(
    { code: 'auth/popup-closed-by-user', message: 'Firebase: Error (auth/popup-closed-by-user).' },
    'localhost',
    SAMPLE_AUTHORIZED
  );
  assert.equal(res.isDomainUnauthorized, true);
  assert.match(res.message, /localhost/);
  assert.match(res.message, /The requested action is invalid/);
});

test('mapAuthErrorMessage reports user cancellation normally on authorized domain', () => {
  const res = mapAuthErrorMessage(
    { code: 'auth/popup-closed-by-user', message: 'Firebase: Error (auth/popup-closed-by-user).' },
    'ais-dev-vy2d4ibtko7wwep4v4e7jn-394993380941.asia-northeast1.run.app',
    SAMPLE_AUTHORIZED
  );
  assert.equal(res.isDomainUnauthorized, false);
  assert.match(res.message, /登录弹窗已关闭/);
});

test('buildFirebaseAuthorizedDomainsUrl builds expected console settings URL', () => {
  assert.equal(
    buildFirebaseAuthorizedDomainsUrl('crucial-tempest-dd2jw'),
    'https://console.firebase.google.com/project/crucial-tempest-dd2jw/authentication/settings'
  );
});

test('mapAuthErrorMessage handles cancelled-popup-request clearly', () => {
  const res = mapAuthErrorMessage(
    { code: 'auth/cancelled-popup-request', message: 'Firebase: Error (auth/cancelled-popup-request).' },
    'ais-dev-vy2d4ibtko7wwep4v4e7jn-394993380941.asia-northeast1.run.app',
    SAMPLE_AUTHORIZED
  );
  assert.equal(res.isDomainUnauthorized, false);
  assert.match(res.message, /重复点击/);
});

