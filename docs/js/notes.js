import { createExperiment } from './experiment.js';
import { setupAsk } from './ask.js';
import { setupCapsule } from './capsule.js';

const $ = (s) => document.querySelector(s);
createExperiment($('#experiment'));
const archive = await (await fetch(new URL('../data/entries.json', import.meta.url))).json();
setupAsk($('#ask'), archive);
setupCapsule($('#capsule'), archive);
