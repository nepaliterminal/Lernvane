import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AnswerMarkdown from "../src/AnswerMarkdown.ts";
import { splitWorksheet } from "../src/max/mock-exams/worksheet.ts";

const render = (children) =>
  renderToStaticMarkup(createElement(AnswerMarkdown, { children }));

test("formats an AI study explanation as semantic Markdown", () => {
  const html = render(
    [
      "## Study plan",
      "",
      "Review **terms** and *examples*.",
      "",
      "1. Recall",
      "2. Check",
      "   - Explain `why`",
      "",
      "> Try again tomorrow.",
      "",
      "```js",
      "const focus = true;",
      "```",
      "",
      "| Term | Meaning |",
      "| --- | --- |",
      "| ATP | Energy carrier |",
    ].join("\n"),
  );
  for (const markup of [
    ">Study plan</h2>",
    "<strong>terms</strong>",
    "<em>examples</em>",
    "<ol>",
    "<ul>",
    "<code>why</code>",
    "<blockquote>",
    '<pre><code class="language-js">const focus = true;',
    "<th>Term</th>",
    "<td>Energy carrier</td>",
  ])
    assert.ok(html.includes(markup), markup);
});

test("keeps ordinary multiline answers readable without markup", () => {
  assert.equal(
    render("First line.\nSecond line.\n\nNext paragraph."),
    '<div class="answer-markdown"><p>First line.\nSecond line.</p>\n<p>Next paragraph.</p></div>',
  );
});

test("preserves operators and alignment in a fenced arithmetic exercise", () => {
  const sum = "  123\n+  45\n-----\n  168\n";
  assert.ok(
    render("Add:\n\n```\n" + sum + "```").includes(
      "<pre><code>" + sum + "</code></pre>",
    ),
  );
});

test("digit-to-digit multiplication stays literal without consuming Markdown delimiters", () => {
  const html = render(
    [
      "*Important:* 2*3*4 = 24, and **2*3** = *6*.",
      "",
      "Compare *1.5*2*3* with `2*3*4`.",
      "",
      "```text",
      "*important* 2*3*4",
      "```",
    ].join("\n"),
  );
  assert.match(
    html,
    /<em>Important:<\/em> 2\*3\*4 = 24, and <strong>2\*3<\/strong> = <em>6<\/em>/,
  );
  assert.match(html, /<em>1\.5\*2\*3<\/em> with <code>2\*3\*4<\/code>/);
  assert.match(
    html,
    /<pre><code class="language-text">\*important\* 2\*3\*4\n<\/code><\/pre>/,
  );
});

test("renders study links but treats HTML, unsafe links and remote images as inert text", () => {
  const html = render(
    [
      "[Source](https://example.org/notes)",
      "[Not a source](data:text/plain,hello)",
      "![Figure](https://example.org/figure.png)",
      "<button>Not a control</button>",
    ].join("\n\n"),
  );
  assert.match(html, /href="https:\/\/example\.org\/notes"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /Not a source/);
  assert.match(html, /Figure/);
  assert.match(html, /&lt;button&gt;Not a control&lt;\/button&gt;/);
  assert.doesNotMatch(html, /data:text|<img|figure\.png|<button>/);
});

test("heading links and footnotes resolve within their reply, even with duplicate names", () => {
  const reply = [
    "[First](#chapter) / [Second][again] / [Source](#fn-1)",
    "# Chapter",
    "## *Chapter*",
    "### fn-1",
    "Studying helps.[^1]",
    "",
    "[again]: #chapter-1",
    "[^1]: Class notes.",
  ].join("\n");
  const html = renderToStaticMarkup(
    createElement(
      "main",
      null,
      ...[0, 1].map((key) =>
        createElement(AnswerMarkdown, { key, children: reply }),
      ),
    ),
  );
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, ids.length);
  for (const answer of html.split('<div class="answer-markdown">').slice(1)) {
    const refs = [
      ...answer.matchAll(/(?:href="#|aria-describedby=")([^"]+)"/g),
    ];
    assert.equal(refs.length, 6);
    for (const [, id] of refs) assert.ok(answer.includes(`id="${id}"`));
    for (const [link, heading, contents] of [
      ["First", "h1", "Chapter"],
      ["Second", "h2", "<em>Chapter</em>"],
      ["Source", "h3", "fn-1"],
    ]) {
      const [, target] = answer.match(
        new RegExp(`href="#([^"]+)">${link}</a>`),
      );
      assert.ok(
        answer.includes(`<${heading} id="${target}">${contents}</${heading}>`),
      );
    }
  }
});

test("only fragments matching an answer heading are scoped", () => {
  const html = render(
    "## Café\n\n[Read](#caf%C3%A9) [Main](#main) [Invalid](#%ff)",
  );
  const [, href] = html.match(/href="#([^"]+)">Read/);
  assert.ok(html.includes(`id="${decodeURIComponent(href)}"`));
  assert.match(html, /href="#main">Main/);
  assert.match(html, /href="#%ff">Invalid/);
});

test("footnote definitions cannot claim a body heading's link before it renders", () => {
  for (const cited of [false, true]) {
    const html = render(
      [
        "[^note]: ## Summary",
        "",
        "[Body](#summary)",
        "",
        "# Summary",
        "",
        cited ? "[Footnote heading](#summary-1).[^note]" : "",
      ].join("\n"),
    );
    const [, body] = html.match(/href="#([^"]+)">Body/);
    assert.ok(html.includes(`<h1 id="${body}">Summary</h1>`));
    if (cited) {
      const [, note] = html.match(/href="#([^"]+)">Footnote heading/);
      assert.notEqual(note, body);
      assert.ok(html.includes(`<h2 id="${note}">Summary</h2>`));
    } else {
      assert.doesNotMatch(html, /<h2/);
    }
  }
});

test("worksheet sections resolve shared references without revealing the answer key", () => {
  const { paper, key } = splitWorksheet(
    [
      "Compare [notes][source] with [class].[^context]",
      "",
      "[class]: https://example.org/class",
      "",
      "ANSWER KEY",
      "Private solution.[^context]",
      "",
      "[source]:",
      "  https://example.org/notes",
      "",
      "[^context]: Worked solution from [class].",
      "",
      "```",
      "[example]: https://example.org/example",
      "```",
    ].join("\n"),
  );
  assert.match(render(paper), /href="https:\/\/example.org\/notes"/);
  assert.doesNotMatch(
    paper,
    /Private solution|Worked solution|example.org\/example/,
  );
  assert.match(
    render(key),
    /Worked solution from <a href="https:\/\/example.org\/class"/,
  );
});
