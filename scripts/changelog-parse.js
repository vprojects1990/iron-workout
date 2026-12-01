/**
 * Turns CHANGELOG.md into the list the app shows in Settings → Change Log.
 * Shared by scripts/build-changelog.js and its tests; plain CommonJS, no dependencies.
 */

const KEPT_GROUPS = ['Added', 'Changed', 'Fixed', 'Removed'];
const VERSION_HEADING = /^## \[(\d+\.\d+\.\d+[^\]]*)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/;

/** Markdown to plain text: bold, code and links lose their markup; em dashes become plain punctuation. */
function plain(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+—\s+/g, ', ')
    .replace(/—/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {string} markdown
 * @returns {{ version: string, date: string | null, groups: { title: string, items: { text: string, sub: string[] }[] }[] }[]}
 */
function parseChangelog(markdown) {
  const versions = [];
  let version = null; // current version, or null inside [Unreleased] / the preamble
  let group = null; // current kept group, or null inside a dropped one
  let item = null; // last top-level item, for nested bullets and wrapped lines
  let lastText = null; // { target, key } of the last line written, for wrapped lines

  const finishVersion = () => {
    if (!version) return;
    version.groups = KEPT_GROUPS.map(title => version.groups.find(g => g.title === title)).filter(
      g => g && g.items.length > 0
    );
    if (version.groups.length > 0) versions.push(version);
  };

  for (const raw of markdown.split('\n')) {
    const line = raw.replace(/\s+$/, '');

    if (line.startsWith('## ')) {
      finishVersion();
      const m = VERSION_HEADING.exec(line);
      version = m ? { version: m[1], date: m[2] || null, groups: [] } : null;
      group = null;
      item = null;
      lastText = null;
      continue;
    }
    if (!version) continue;

    if (line.startsWith('### ')) {
      const title = line.slice(4).trim();
      group = KEPT_GROUPS.includes(title) ? { title, items: [] } : null;
      if (group) version.groups.push(group);
      item = null;
      lastText = null;
      continue;
    }
    if (!group) continue;

    const bullet = /^(\s*)(?:[-*+]|\d+\.) (.*)$/.exec(line);
    if (bullet) {
      const nested = bullet[1].length > 0;
      if (nested && item) {
        item.sub.push(bullet[2]);
        lastText = { target: item.sub, key: item.sub.length - 1 };
      } else {
        item = { text: bullet[2], sub: [] };
        group.items.push(item);
        lastText = { target: item, key: 'text' };
      }
      continue;
    }
    if (line.trim() === '') {
      lastText = null;
      continue;
    }
    // A wrapped line continues the previous bullet
    if (lastText) lastText.target[lastText.key] += ` ${line.trim()}`;
  }
  finishVersion();

  return versions.map(v => ({
    ...v,
    groups: v.groups.map(g => ({
      title: g.title,
      items: g.items.map(i => ({ text: plain(i.text), sub: i.sub.map(plain) })),
    })),
  }));
}

module.exports = { parseChangelog, plain, KEPT_GROUPS };
