import { escapeAttrValue, FilterXSS, safeAttrValue } from "xss";

/**
 * Sanitizes Tebex-authored rich text (see `components/tebex-html.tsx`).
 *
 * Deliberately a string-based allowlist filter (`xss`) and not a DOM-based one
 * (DOMPurify): DOMPurify needs a DOM on the server, which means jsdom, whose
 * HTML parser (`parse5`) is ESM-only from version 8 and breaks `require()` on
 * Node versions without `require(esm)` (< 20.19, and 22.0–22.11). Nothing on
 * the server path may depend on jsdom again.
 */

// Tags the Tebex rich-text editor produces. No `iframe`, `object`, `embed`,
// `form`, `svg`, `math`, `video`, `audio`, `style`, `script`, `base`, `meta`
// or `link`.
const TAGS = [
  "a",
  "abbr",
  "b",
  "blockquote",
  "br",
  "caption",
  "code",
  "col",
  "colgroup",
  "dd",
  "del",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "ins",
  "li",
  "mark",
  "ol",
  "p",
  "pre",
  "s",
  "small",
  "span",
  "strike",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
];

const ATTRIBUTES: Record<string, string[]> = {
  a: ["href", "title", "target"],
  img: ["src", "alt", "title", "width", "height"],
  td: ["colspan", "rowspan", "align"],
  th: ["colspan", "rowspan", "align"],
  col: ["span"],
  ol: ["start", "type"],
};

const whiteList: Record<string, string[]> = {};
for (const tag of TAGS) {
  whiteList[tag] = [...(ATTRIBUTES[tag] ?? []), "class", "style"];
}

// Only the visual properties the editor writes. `xss` parses and filters each
// declaration, and drops any value containing `url(`, `expression(` or
// `javascript:`.
const css = {
  whiteList: {
    color: true,
    "background-color": true,
    "text-align": true,
    "text-decoration": true,
    "font-weight": true,
    "font-style": true,
    "font-size": true,
    "font-family": true,
    "line-height": true,
    "margin-left": true,
    "padding-left": true,
    "list-style-type": true,
    width: true,
    height: true,
  },
};

// Only http(s) images; `xss` already limits links to http, https, ftp, mailto,
// tel, `/` and `#`.
const SAFE_IMAGE_SRC = /^(https?:)?\/\//i;

const filter = new FilterXSS({
  whiteList,
  css,
  stripIgnoreTag: true,
  stripIgnoreTagBody: ["script", "style", "iframe", "object", "noscript"],
  allowCommentTag: false,
  safeAttrValue(tag, name, value, cssFilter) {
    if (tag === "img" && name === "src") {
      return SAFE_IMAGE_SRC.test(value.trim()) ? escapeAttrValue(value) : "";
    }
    return safeAttrValue(tag, name, value, cssFilter);
  },
  onTagAttr(tag, name, value) {
    // A new tab must not get a handle on this page.
    if (tag === "a" && name === "target") {
      return value === "_blank"
        ? 'target="_blank" rel="noopener noreferrer"'
        : "";
    }
    return undefined;
  },
});

export function sanitizeHtml(html: string): string {
  return filter.process(html);
}

const textFilter = new FilterXSS({
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: ["script", "style", "iframe", "object", "noscript"],
  allowCommentTag: false,
});

/** Strips every tag, keeping the text: for `<meta description>` and the like. */
export function htmlToText(html: string): string {
  return textFilter.process(html);
}
