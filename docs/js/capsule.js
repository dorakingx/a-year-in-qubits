import { capsuleBytes, sha256 } from './canonical.js';
import { memoText, readMemoTransaction, PLACEHOLDER } from './solana-memo.js';

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const get = async (name) => {
  const res = await fetch(new URL(`../capsule/${name}`, import.meta.url));
  if (!res.ok) throw new Error(`${name} did not load`);
  return res;
};

export async function verifyCapsule(bytes, archive, published, txBytes) {
  const hash = await sha256(bytes);
  const tx = readMemoTransaction(txBytes);
  return [
    [hash === published, 'The file has the published fingerprint', `The file has a different fingerprint: ${hash}`],
    [same(bytes, capsuleBytes(archive)), 'The notes on this page are the notes in the file', 'The notes on this page differ from the file'],
    [tx.memo === memoText(hash), 'The Solana memo carries this fingerprint', 'The Solana memo carries another fingerprint'],
    [!tx.signed && tx.feePayer === PLACEHOLDER && tx.blockhash === PLACEHOLDER, 'The transaction is unsigned and names no wallet', 'The transaction is not the unsigned placeholder'],
  ];
}

export function setupCapsule(root, archive) {
  const $ = (s) => root.querySelector(s);
  const out = $('#checks');
  const say = (rows) => out.replaceChildren(...rows.map(([ok, yes, no]) => {
    const li = document.createElement('li');
    li.className = ok ? 'ok' : 'bad';
    li.textContent = ok ? yes : no;
    const tag = document.createElement('b');
    tag.textContent = ok ? 'Pass' : 'Fail';
    li.prepend(tag, ' ');
    return li;
  }));
  $('#cap-controls').hidden = false;
  async function run(change) {
    try {
      if (!globalThis.crypto?.subtle) throw new Error('This browser only hashes on https or localhost. Use the command instead.');
      const [file, memo] = await Promise.all([get('capsule.json').then((r) => r.arrayBuffer()), get('memo.json').then((r) => r.json())]);
      const bytes = new Uint8Array(file);
      if (change) {
        // "6 of 6" becomes "5 of 6". One byte in a copy, in memory only.
        const at = new TextDecoder('latin1').decode(bytes).indexOf('6 of 6');
        bytes[at] = '5'.charCodeAt(0);
      }
      const tx = Uint8Array.from(atob(memo.transaction_base64), (c) => c.charCodeAt(0));
      say(await verifyCapsule(bytes, archive, $('#hash').textContent.trim(), tx));
    } catch (err) {
      say([[false, '', err.message]]);
    }
  }
  $('#verify').addEventListener('click', () => run(false));
  $('#tamper').addEventListener('click', () => run(true));
}
