/**
 * Allowlist HTML sanitizer for rich question content (stems, explanations, tables).
 *
 * Parses with the browser's inert DOMParser (nothing executes), keeps only known formatting
 * tags and attributes, and serializes the result. Script-capable elements are removed with
 * their contents; other unknown elements are unwrapped so their text survives. Event-handler
 * attributes are never kept, and links/images only keep safe URL schemes. Inline styles,
 * tables (colspan/rowspan), images, sub/sup and data-* attributes are preserved so authored
 * content renders exactly as in the editor.
 *
 * On the server (no DOM) it returns "", so unsanitized HTML is never emitted.
 */

const ALLOWED_TAGS = new Set([
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
  "p", "div", "span", "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "code", "pre",
  "mark", "small", "sub", "sup", "ul", "ol", "li", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6",
  "a", "img", "blockquote", "figure", "figcaption", "font", "label", "abbr", "dl", "dt", "dd",
]);

// Removed together with everything inside them.
const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "template",
  "noscript", "noembed", "noframes", "svg", "math", "link", "meta", "base", "form", "input",
  "button", "textarea", "select", "option", "video", "audio", "source", "track", "canvas",
  "portal", "xmp", "plaintext", "title", "head",
]);

const GLOBAL_ATTRS = new Set(["class", "style", "title", "dir", "lang", "align", "valign"]);
const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height"]),
  table: new Set(["border", "cellpadding", "cellspacing", "width"]),
  th: new Set(["colspan", "rowspan", "width", "scope"]),
  td: new Set(["colspan", "rowspan", "width"]),
  col: new Set(["span", "width"]),
  colgroup: new Set(["span", "width"]),
  ol: new Set(["start", "type", "reversed"]),
  font: new Set(["color", "size", "face"]),
};

const SAFE_HREF = /^(https?:|mailto:|tel:|#|\/(?!\/)|\.{0,2}\/)/i;
const SAFE_SRC = /^(https?:|\/(?!\/)|\.{0,2}\/|data:image\/(png|jpe?g|gif|webp);base64,)/i;
const UNSAFE_STYLE = /(expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import)/i;

function cleanUrl(value: string, pattern: RegExp): string | null {
  // Strip characters browsers ignore inside URL schemes (e.g. "java\tscript:").
  const v = value.replace(/[\u0000-\u0020\u007f-\u009f]/g, "");
  if (!v) return null;
  // Relative URLs without a scheme are fine; anything with a scheme must match the pattern.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v) && !v.startsWith("//")) return value.trim();
  return pattern.test(v) ? value.trim() : null;
}

function sanitizeElement(el: Element) {
  // Iterate over a static copy because we mutate children.
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 8 /* comment */) {
      child.remove();
      continue;
    }
    if (child.nodeType !== 1 /* element */) continue;
    const node = child as Element;
    const tag = node.tagName.toLowerCase();

    if (DROP_WITH_CONTENT.has(tag)) {
      node.remove();
      continue;
    }

    sanitizeElement(node);

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap: keep the (already sanitized) children, drop the element itself.
      node.replaceWith(...Array.from(node.childNodes));
      continue;
    }

    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      const allowed =
        GLOBAL_ATTRS.has(name) || TAG_ATTRS[tag]?.has(name) || /^data-[a-z0-9_.-]+$/.test(name);
      if (!allowed || name.startsWith("on")) {
        node.removeAttribute(attr.name);
        continue;
      }
      if (name === "href" || name === "src") {
        const safe = cleanUrl(attr.value, name === "href" ? SAFE_HREF : SAFE_SRC);
        if (safe === null) node.removeAttribute(attr.name);
      } else if (name === "style" && UNSAFE_STYLE.test(attr.value)) {
        node.removeAttribute(attr.name);
      }
    }

    if (tag === "a" && node.getAttribute("target") === "_blank") {
      node.setAttribute("rel", "noopener noreferrer");
    }
  }
}

export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") return "";
  try {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    sanitizeElement(doc.body);
    return doc.body.innerHTML;
  } catch {
    return "";
  }
}
