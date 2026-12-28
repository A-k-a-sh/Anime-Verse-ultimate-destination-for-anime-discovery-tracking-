/**
 * Strict allowlist HTML sanitizer for Pulse rich-text content (TipTap output).
 * Removes script/style/iframe/object/svg containers, event handlers, javascript: URIs,
 * HTML comments, and any tag or attribute not explicitly permitted.
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'sub', 'sup',
  'code', 'pre', 'blockquote',
  'ul', 'ol', 'li',
  'a', 'img', 'span', 'div', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);

const DROP_CONTENT_TAGS = [
  'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed',
  'applet', 'noscript', 'noembed', 'svg', 'math', 'template',
  'textarea', 'title', 'xmp', 'form'
];

const ALLOWED_ATTRS = {
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title', 'width', 'height', 'loading']),
  span: new Set(['class']),
  div: new Set(['class']),
  p: new Set(['class']),
  blockquote: new Set(['class']),
  pre: new Set(['class']),
  code: new Set(['class']),
  h1: new Set(['class']),
  h2: new Set(['class']),
  h3: new Set(['class']),
  h4: new Set(['class']),
  h5: new Set(['class']),
  h6: new Set(['class']),
  ul: new Set(['class']),
  ol: new Set(['class', 'start']),
  li: new Set(['class']),
  th: new Set(['colspan', 'rowspan']),
  td: new Set(['colspan', 'rowspan'])
};

const decodeHtmlEntities = (value) => {
  if (!value) return '';
  return String(value)
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
};

const escapeAttr = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const isSafeUrl = (rawValue, allowMailto = false) => {
  if (!rawValue) return false;
  // Decode entities and strip ASCII control chars & whitespace before scheme inspection
  const decoded = decodeHtmlEntities(rawValue).replace(/[\u0000-\u0020\u007f]/g, '').trim();
  if (!decoded) return false;

  // Safe relative paths and hash anchors
  if (decoded.startsWith('/') && !decoded.startsWith('//')) return true;
  if (decoded.startsWith('#') || decoded.startsWith('./') || decoded.startsWith('../')) return true;

  try {
    const parsed = new URL(decoded);
    const allowedProtocols = allowMailto ? ['http:', 'https:', 'mailto:'] : ['http:', 'https:'];
    return allowedProtocols.includes(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
};

const sanitizeAttributes = (tagName, rawAttrs) => {
  const allowed = ALLOWED_ATTRS[tagName];
  if (!allowed || !rawAttrs) return '';

  const kept = new Map();
  // Match double-quoted, single-quoted, or unquoted attribute values
  const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const attrName = match[1].toLowerCase();
    if (!allowed.has(attrName) || attrName.startsWith('on')) continue;

    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';

    if (attrName === 'href') {
      if (!isSafeUrl(rawVal, true)) continue;
      kept.set('href', decodeHtmlEntities(rawVal).trim());
      continue;
    }

    if (attrName === 'src') {
      if (!isSafeUrl(rawVal, false)) continue;
      kept.set('src', decodeHtmlEntities(rawVal).trim());
      continue;
    }

    if (attrName === 'target') {
      const targetVal = rawVal.toLowerCase().trim();
      if (targetVal === '_blank' || targetVal === '_self') {
        kept.set('target', targetVal);
      }
      continue;
    }

    if (attrName === 'class') {
      const safeClasses = rawVal
        .split(/\s+/)
        .filter((cls) => /^[a-zA-Z0-9_-]+$/.test(cls))
        .join(' ');
      if (safeClasses) kept.set('class', safeClasses);
      continue;
    }

    if (attrName === 'colspan' || attrName === 'rowspan' || attrName === 'start' || attrName === 'width' || attrName === 'height') {
      const numVal = String(rawVal).trim();
      if (/^\d{1,5}$/.test(numVal)) {
        kept.set(attrName, numVal);
      }
      continue;
    }

    if (attrName === 'loading') {
      const loadVal = rawVal.toLowerCase().trim();
      if (loadVal === 'lazy' || loadVal === 'eager') {
        kept.set('loading', loadVal);
      }
      continue;
    }

    kept.set(attrName, decodeHtmlEntities(rawVal));
  }

  if (tagName === 'a' && kept.get('target') === '_blank') {
    kept.set('rel', 'noopener noreferrer');
  }

  if (kept.size === 0) return '';
  return ' ' + Array.from(kept.entries()).map(([k, v]) => `${k}="${escapeAttr(v)}"`).join(' ');
};

/**
 * Sanitizes rich-text HTML string using a strict allowlist.
 * @param {string} input
 * @returns {string}
 */
const sanitizePulseHtml = (input) => {
  if (!input || typeof input !== 'string') return '';

  let html = input;

  // 1. Remove HTML comments and declarations/processing instructions
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<!DOCTYPE[^>]*>/gi, '');
  html = html.replace(/<\?[\s\S]*?\?>/g, '');

  // 2. Remove dangerous tags along with their inner content (repeat to catch nested payloads)
  for (const tag of DROP_CONTENT_TAGS) {
    const pairedRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    let prev;
    do {
      prev = html;
      html = html.replace(pairedRegex, '');
    } while (html !== prev);

    // Also strip unclosed/self-closing occurrences
    const singleRegex = new RegExp(`<\\/?${tag}\\b[^>]*\\/?>`, 'gi');
    html = html.replace(singleRegex, '');
  }

  // 3. Process remaining tags against allowlist
  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g, (fullMatch, closingSlash, rawTagName, rawAttrs) => {
    const tagName = rawTagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tagName)) {
      return '';
    }

    if (closingSlash) {
      if (VOID_TAGS.has(tagName)) return '';
      return `</${tagName}>`;
    }

    const safeAttrs = sanitizeAttributes(tagName, rawAttrs);
    if (VOID_TAGS.has(tagName)) {
      return `<${tagName}${safeAttrs} />`;
    }
    return `<${tagName}${safeAttrs}>`;
  });

  return html;
};

module.exports = { sanitizePulseHtml };
