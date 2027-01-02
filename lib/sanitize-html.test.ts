import { describe, expect, it } from "vitest";
import { htmlToText, sanitizeHtml } from "./sanitize-html";

describe("sanitizeHtml — keeps what the Tebex editor writes", () => {
  it("keeps basic formatting, lists and tables", () => {
    const html =
      "<h2>Title</h2><p>a <strong>b</strong> <em>c</em></p><ul><li>x</li></ul><table><tbody><tr><td>1</td></tr></tbody></table>";
    expect(sanitizeHtml(html)).toBe(html);
  });

  it("keeps https links and images", () => {
    expect(sanitizeHtml('<a href="https://example.com">a</a>')).toBe(
      '<a href="https://example.com">a</a>',
    );
    expect(sanitizeHtml('<img src="https://example.com/a.png" alt="a">')).toBe(
      '<img src="https://example.com/a.png" alt="a">',
    );
  });

  it("keeps mailto links and harmless inline styles", () => {
    expect(sanitizeHtml('<a href="mailto:a@b.c">m</a>')).toContain("mailto:");
    expect(sanitizeHtml('<p style="text-align:center">x</p>')).toContain(
      "text-align:center",
    );
  });

  it("adds rel to links that open a new tab", () => {
    expect(
      sanitizeHtml('<a href="https://a.b" target="_blank">x</a>'),
    ).toContain('rel="noopener noreferrer"');
  });
});

const ATTACKS: [string, string][] = [
  ["script tag", "<script>alert(1)</script>"],
  ["split script tag", "<scr<script>ipt>alert(1)</scr</script>ipt>"],
  ["svg with script", "<svg><script>alert(1)</script></svg>"],
  ["svg onload", "<svg onload=alert(1)></svg>"],
  ["math/style mutation", "<math><mtext><style><img src=x onerror=alert(1)>"],
  [
    "noscript breakout",
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  ],
  ["onerror, upper case", "<IMG SRC=x ONERROR=alert(1)>"],
  ["onerror, no space", "<img src=x onerror=alert(1)//>"],
  ["onclick", '<p onclick="alert(1)">x</p>'],
  ["javascript: link", '<a href="javascript:alert(1)">x</a>'],
  ["javascript: link, mixed case", '<a href="JaVaScRiPt:alert(1)">x</a>'],
  ["javascript: link, leading space", '<a href=" javascript:alert(1)">x</a>'],
  [
    "javascript: link, encoded tab",
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
  ],
  [
    "javascript: link, encoded colon",
    '<a href="javascript&colon;alert(1)">x</a>',
  ],
  ["vbscript: link", '<a href="vbscript:msgbox(1)">x</a>'],
  ["data: link", '<a href="data:text/html,<script>alert(1)</script>">x</a>'],
  ["data: image", '<img src="data:image/svg+xml,<svg onload=alert(1)>">'],
  ["javascript: image", '<img src="javascript:alert(1)">'],
  ["iframe", '<iframe src="https://evil.example"></iframe>'],
  ["iframe srcdoc", '<iframe srcdoc="<script>alert(1)</script>"></iframe>'],
  ["object", '<object data="https://evil.example/x.swf"></object>'],
  ["embed", '<embed src="https://evil.example/x.swf">'],
  [
    "form with formaction",
    "<form action=javascript:alert(1)><button formaction=javascript:alert(1)>x</button></form>",
  ],
  [
    "meta refresh",
    '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  ],
  ["base", '<base href="https://evil.example/">'],
  ["style tag", "<style>body{background:url(javascript:alert(1))}</style>"],
  ["style url()", '<p style="background:url(javascript:alert(1))">x</p>'],
  ["style expression()", '<p style="width:expression(alert(1))">x</p>'],
  ["conditional comment", "<!--[if IE]><script>alert(1)</script><![endif]-->"],
  ["video onerror", "<video src=x onerror=alert(1)></video>"],
];

describe("sanitizeHtml — attacks", () => {
  it.each(ATTACKS)("neutralizes %s", (_name, html) => {
    const out = sanitizeHtml(html);
    expect(out).not.toMatch(
      /<script|<iframe|<object|<embed|<svg|<math|<style|<meta|<base|<form|<video/i,
    );
    expect(out).not.toMatch(/\son[a-z]+\s*=/i);
    expect(out).not.toMatch(/(javascript|vbscript|data)\s*:/i);
    expect(out).not.toMatch(/expression\s*\(|url\s*\(/i);
  });

  it.each(
    ATTACKS,
  )("leaves nothing a parser would run for %s", (_name, html) => {
    const box = document.createElement("div");
    box.innerHTML = sanitizeHtml(html);
    expect(
      box.querySelector(
        "script, iframe, object, embed, svg, math, style, form, meta, base",
      ),
    ).toBeNull();
    for (const el of box.querySelectorAll("*")) {
      for (const attr of el.getAttributeNames()) {
        expect(attr.startsWith("on")).toBe(false);
      }
    }
  });

  it("keeps an encoded angle bracket as text", () => {
    expect(sanitizeHtml("1 &lt; 2")).toBe("1 &lt; 2");
  });
});

describe("htmlToText", () => {
  it("drops tags and keeps the text", () => {
    expect(htmlToText("<p>Hello <strong>world</strong></p>")).toBe(
      "Hello world",
    );
  });

  it("drops script content", () => {
    expect(htmlToText("a<script>alert(1)</script>b")).not.toContain("alert");
  });
});
