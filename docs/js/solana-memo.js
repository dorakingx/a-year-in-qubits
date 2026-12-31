// Builds and reads an unsigned legacy Solana transaction with one Memo
// instruction. No wallet, no keys, no network. Works in browsers and Node.
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
/** 32 zero bytes. Nobody's wallet, so the transaction cannot be paid for as it is. */
export const PLACEHOLDER = '1'.repeat(32);
const MAX_TX = 1232; // Solana packet limit in bytes

export function base58Decode(text) {
  let n = 0n;
  for (const ch of text) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('not base58');
    n = n * 58n + BigInt(v);
  }
  const out = [];
  for (; n > 0n; n >>= 8n) out.unshift(Number(n & 255n));
  for (const ch of text) { if (ch !== '1') break; out.unshift(0); }
  return Uint8Array.from(out);
}

export function base58Encode(bytes) {
  let n = 0n, out = '';
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  for (; n > 0n; n /= 58n) out = ALPHABET[Number(n % 58n)] + out;
  for (const b of bytes) { if (b) break; out = '1' + out; }
  return out;
}

const key32 = (text) => {
  const b = base58Decode(text);
  if (b.length !== 32) throw new Error('expected 32 bytes');
  return b;
};

function compact(n) {
  const out = [];
  for (; n > 127; n >>= 7) out.push((n & 127) | 128);
  return [...out, n];
}

export const memoText = (sha256) => `quantum-field-notes-2026/v1 sha256=${sha256}`;

/** Returns the transaction bytes, with its one signature slot left as zeros. */
export function buildUnsignedMemo(memo, { feePayer = PLACEHOLDER, blockhash = PLACEHOLDER } = {}) {
  const data = new TextEncoder().encode(memo);
  const tx = Uint8Array.from([
    1, ...new Uint8Array(64),
    1, 0, 1,
    2, ...key32(feePayer), ...key32(MEMO_PROGRAM),
    ...key32(blockhash),
    1, 1, 0, ...compact(data.length), ...data,
  ]);
  if (tx.length > MAX_TX) throw new Error('transaction is too large');
  return tx;
}

/** Strict parser. Throws unless the bytes are one legacy transaction with one Memo instruction. */
export function readMemoTransaction(bytes) {
  let at = 0;
  const take = (n) => {
    if (at + n > bytes.length) throw new Error('transaction is cut short');
    return bytes.subarray(at, (at += n));
  };
  const len = () => {
    let value = 0;
    for (let shift = 0; shift < 21; shift += 7) {
      const b = take(1)[0];
      value |= (b & 127) << shift;
      if (b < 128) return value;
    }
    throw new Error('bad length');
  };
  const expect = (ok, why) => { if (!ok) throw new Error(why); };
  expect(bytes.length <= MAX_TX, 'transaction is too large');
  const signatures = Array.from({ length: len() }, () => take(64));
  const [required, readonlySigned, readonlyUnsigned] = take(3);
  expect(required < 128, 'not a legacy transaction');
  expect(required === 1 && readonlySigned === 0 && readonlyUnsigned === 1 && signatures.length === 1, 'unexpected header');
  const keys = Array.from({ length: len() }, () => base58Encode(take(32)));
  expect(keys.length === 2, 'unexpected accounts');
  const blockhash = base58Encode(take(32));
  expect(len() === 1, 'expected one instruction');
  const program = keys[take(1)[0]];
  expect(program === MEMO_PROGRAM, 'not the Memo program');
  expect(len() === 0, 'the memo should list no accounts');
  const memo = new TextDecoder('utf-8', { fatal: true }).decode(take(len()));
  expect(at === bytes.length, 'extra bytes at the end');
  return { feePayer: keys[0], blockhash, program, memo, signed: signatures.some((s) => s.some((b) => b)) };
}
