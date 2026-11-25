// Convert a downloaded docs page to markdown the way an agent's web-fetch tool would:
// keep the main article (all SDK tabs included), drop navigation and page chrome.
// Usage: node scripts/html-to-md.mjs <in.html> <out.md> <sourceUrl> [onlyTab]
//   onlyTab (e.g. "Node.js"): keep only that SDK tab in every tab group; nothing else is changed.
import { readFileSync, writeFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const [input, output, source, onlyTab] = process.argv.slice(2);
const $ = cheerio.load(readFileSync(input, 'utf8'));
const article = $('article').first();
article.find('nav, .theme-doc-footer, .pagination-nav, .theme-doc-toc-mobile, button, .hash-link').remove();

// Docusaurus renders each code line as its own element: rebuild plain text with newlines.
article.find('pre').each((_, pre) => {
  const lines = $(pre).find('.token-line');
  const text = lines.length ? lines.map((__, l) => $(l).text()).get().join('\n') : $(pre).text();
  $(pre).text(text);
});

// Label each tab panel with its tab name so the markdown keeps "which SDK is this" context.
article.find('.tabs-container').each((_, container) => {
  const labels = $(container).find('[role="tab"]').map((__, t) => $(t).text().trim()).get();
  $(container)
    .find('[role="tabpanel"]')
    .each((i, panel) => {
      if (onlyTab && labels[i] !== onlyTab) {
        $(panel).remove();
        return;
      }
      if (labels[i]) $(panel).prepend(`<p><strong>${labels[i]}</strong></p>`);
    });
  $(container).find('[role="tablist"]').remove();
});

const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
td.use(gfm);
td.addRule('codeblocks', {
  filter: (node) => node.nodeName === 'PRE',
  replacement: (_c, node) => `\n\`\`\`\n${node.textContent.replace(/\n$/, '')}\n\`\`\`\n`,
});

const md = `Source: ${source}\n\n` + td.turndown(article.html() ?? '').replace(/\n{3,}/g, '\n\n');
writeFileSync(output, md);
console.log(`${output}: ${md.split(/\s+/).length} words`);
