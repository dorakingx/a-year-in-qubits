import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { canonicalize, capsuleBytes, sha256 } from '../docs/js/canonical.js';
import { base58Decode, base58Encode, buildUnsignedMemo, readMemoTransaction, memoText, MEMO_PROGRAM, PLACEHOLDER } from '../docs/js/solana-memo.js';
import { verifyCapsule } from '../docs/js/capsule.js';

const file = (p) => fs.readFileSync(new URL(`../docs/${p}`, import.meta.url));
const archive = JSON.parse(file('data/entries.json'));
const memo = JSON.parse(file('capsule/memo.json'));
const bytes = new Uint8Array(file('capsule/capsule.json'));
const published = file('capsule/capsule.sha256').toString().slice(0, 64);
const tx = new Uint8Array(Buffer.from(memo.transaction_base64, 'base64'));

test('SHA-256 matches the standard test vector and Node', async () => {
  assert.equal(await sha256(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), published);
});

test('canonical JSON ignores key order and refuses unsafe values', () => {
  assert.equal(canonicalize({ b: [1, null, true], a: 'é"\n' }), '{"a":"é\\"\\n","b":[1,null,true]}');
  assert.equal(canonicalize({ a: 1, b: 2 }), canonicalize({ b: 2, a: 1 }));
  assert.throws(() => canonicalize({ a: 0.1 }));
  assert.throws(() => canonicalize({ a: undefined }));
  assert.deepEqual(capsuleBytes(archive), bytes);
});

test('base58 round trip', () => {
  assert.equal(base58Decode(PLACEHOLDER).length, 32);
  assert.equal(base58Encode(base58Decode(MEMO_PROGRAM)), MEMO_PROGRAM);
  assert.equal(base58Encode(new Uint8Array(32)), PLACEHOLDER);
  assert.throws(() => base58Decode('0OIl'));
});

test('the committed transaction is one unsigned memo with the capsule hash', () => {
  assert.deepEqual(readMemoTransaction(tx), { feePayer: PLACEHOLDER, blockhash: PLACEHOLDER, program: MEMO_PROGRAM, memo: memoText(published), signed: false });
});

test('the parser rejects damaged transactions', () => {
  assert.throws(() => readMemoTransaction(tx.subarray(0, tx.length - 1)));
  assert.throws(() => readMemoTransaction(Uint8Array.from([...tx, 0])));
  const wrong = tx.slice();
  wrong[1 + 64 + 3 + 1 + 32] ^= 1; // first byte of the Memo program id
  assert.throws(() => readMemoTransaction(wrong), /Memo/);
  const signed = tx.slice();
  signed[5] = 1;
  assert.equal(readMemoTransaction(signed).signed, true);
  assert.throws(() => buildUnsignedMemo('x'.repeat(1200)), /too large/);
});

test('verification passes for the capsule and fails after one changed byte', async () => {
  assert.ok((await verifyCapsule(bytes, archive, published, tx)).every(([ok]) => ok));
  const bad = bytes.slice();
  bad[100] ^= 1;
  assert.deepEqual((await verifyCapsule(bad, archive, published, tx)).map(([ok]) => ok), [false, false, false, true]);
});

test('bytes equal the official Solana library', async (t) => {
  let web3;
  try { web3 = (await import('@solana/web3.js')).default ?? (await import('@solana/web3.js')); } catch { return t.skip('run npm install for this check'); }
  const t1 = new web3.Transaction({ feePayer: new web3.PublicKey(PLACEHOLDER), recentBlockhash: PLACEHOLDER })
    .add(new web3.TransactionInstruction({ programId: new web3.PublicKey(MEMO_PROGRAM), keys: [], data: Buffer.from(memoText(published)) }));
  assert.deepEqual(new Uint8Array(t1.serialize({ requireAllSignatures: false, verifySignatures: false })), tx);
  assert.equal(web3.Transaction.from(tx).instructions[0].data.toString(), memoText(published));
});
