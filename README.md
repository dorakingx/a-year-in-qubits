# A Year in Qubits

[Open the interactive archive](https://quantum-field-notes-2026.doraking.chatgpt.site/) · [Try the experiment](https://quantum-field-notes-2026.doraking.chatgpt.site/#experiment) · [Read the data](docs/data/entries.json)

[![A calendar drawn as a circuit with four tracks](docs/og.png)](https://quantum-field-notes-2026.doraking.chatgpt.site/)

An interactive archive of eleven public records from Doraking's 2026 in quantum software and research. Each note links to its source and says what was measured and what the result does not show.

The site is plain HTML, CSS and JavaScript in `docs/`. It has no build step, loads nothing from other hosts and uses relative URLs, so it can run on GitHub Pages under a subpath.

## Run it

```bash
npm start
```

Then open http://127.0.0.1:8026/. This needs Node 20.6 or later and no packages. Any static file server pointed at `docs/` also works.

## What is in it

| Part | Where |
| --- | --- |
| Notes (the only file to edit by hand) | `docs/data/entries.json` |
| Circuit timeline | `docs/js/circuit.js` |
| Repeated-gate experiment and its formulas | `docs/js/experiment.js`, `docs/js/physics.js` |
| Time capsule and Solana memo | `docs/capsule/`, `docs/js/canonical.js`, `docs/js/solana-memo.js` |
| Local search | `docs/js/search.js` |
| Optional Gemini server | `server/` |
| Optional Snowflake SQL and CSV | `snowflake/` |
| Reproducible chart | `tools/plot.mjs`, `docs/experiment.png` |

After editing the notes, run the following command to refresh the derived files.

```bash
npm run build:data
```

## Tests

```bash
npm install
```

```bash
npm test
```

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:browser
```

`npm test` also works without `npm install`, but then it skips the comparison with the official Solana library. The browser tests need Playwright with Chromium installed. They cover 320 px, phone, tablet and desktop sizes in light and dark mode, with an axe accessibility scan.

## The experiment

One qubit starts in |0⟩ and a faulty X gate is applied *n* times. The readout is compared with ideal X^n. Both errors are matched to an average gate fidelity *F*, with *p* = 3(1 − *F*)/2.

- Independent random flips give P(wrong) = (1 − (1 − 2p)^n) / 2
- Fixed overrotation about X gives P(wrong) = sin²(n · arcsin √p)

At *F* = 0.999 and *n* = 40 these give about 5.66% and 99.95%. They first reach 10% at 75 and 9 gates. Both models are synthetic.

![Probabilities of a wrong readout for two errors of equal fidelity](docs/experiment.png)

## Optional services

The site does not need any of these.

**Solana.** `docs/capsule/memo.json` holds a Memo transaction with the capsule's SHA-256 fingerprint. It was built offline. It is unsigned, has a zero fee payer and a zero blockhash, and was never simulated or sent. To check the capsule file:

```bash
(cd docs/capsule && sha256sum -c capsule.sha256)
```

On macOS use `shasum -a 256 -c capsule.sha256`.

**Gemini.** Copy `.env.example` to `.env`, add your own key, then run:

```bash
node --env-file=.env server/server.mjs
```

An "Ask Gemini" button appears on the local page. Your question and the notes are sent to Google, and API use may be billed to your account. The server listens on 127.0.0.1 only. It rejects answers that cite unknown notes or use numbers that are not in the cited notes. This reduces invented claims but cannot rule them out. The tests use stubbed replies. No live call has been made.

**Snowflake.** In the same worksheet session run `snowflake/01_load.sql`, `snowflake/02_monthly_activity.sql` and `snowflake/03_evidence_gaps.sql`. Your warehouse may incur charges. The script creates the database `QUANTUM_FIELD_NOTES` and schema `ARCHIVE` if absent and uses temporary tables for the notes. The optional stage script compares a CSV import with these tables. The SQL has not been run on Snowflake. Its logic can be checked locally by translating it to DuckDB:

```bash
pip install -r requirements-dev.txt
```

```bash
python tools/check_sql.py
```

## Dates and claims

Dates refer to the linked evidence. GitHub commits and pull requests use UTC. The QHack date is a day during the event (JST). The archive is a selection, so an empty month means no selected record.

## Credits

A project by Doraking. Claude Code and ChatGPT assisted with implementation, writing and checks against the linked sources. Old Standard TT and Alegreya Sans are used under the SIL Open Font License. Their license texts are in `docs/fonts/`.

This repository provides public source for the DEV New Year Challenge. No additional license is granted for the original project code. Third-party packages and fonts keep their respective licenses.
