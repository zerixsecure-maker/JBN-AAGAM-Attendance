import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { normalizeKey } from '../lib/google.js';

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const ok = (k) => assert.doesNotThrow(() => crypto.createSign('RSA-SHA256').update('x').sign(normalizeKey(k)));

test('private key accepted in all pasted forms', () => {
  ok(pem);                                           // real line breaks
  ok(pem.replace(/\n/g, '\\n'));                     // \n as in the JSON file
  ok(`"${pem.replace(/\n/g, '\\n')}"`);              // with quotes
  ok(`"${pem.replace(/\n/g, '\\n')}",`);             // with quotes and comma
  ok(pem.replace(/\n/g, ' '));                       // line breaks turned into spaces
  ok(JSON.stringify({ private_key: pem }));          // whole JSON
  assert.equal(normalizeKey('abc'), '');
});
