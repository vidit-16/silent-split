// Builds the "live page + checklist" docs version: the live Run an Experiment page with every SDK tab
// kept (as an upstream change would leave it), and the shipped checklist inserted before
// "## Instrument your application", where agent_ready puts it.
// Usage: node scripts/build-live-checklist.mjs pilot/docs/checklist_v3.md
import { readFileSync, writeFileSync } from 'node:fs';

const checklist = readFileSync(process.argv[2], 'utf8').trim();
const page = readFileSync('pilot/docs/control.md', 'utf8');
const marker = '## Instrument your application';
if (!page.includes(marker)) throw new Error(`marker not found: ${marker}`);
writeFileSync('pilot/docs/live_checklist.md', page.replace(marker, `${checklist}\n\n${marker}`));
console.log(`pilot/docs/live_checklist.md built from ${process.argv[2]}`);
