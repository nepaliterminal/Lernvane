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
    "<h2>Study plan</h2>",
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

test("each reply's footnotes and backreferences resolve within that reply", () => {
  const reply = "Studying helps.[^1]\n\n[^1]: Class notes.";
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
  assert.equal(ids.length, 6);
  assert.equal(new Set(ids).size, ids.length);
  for (const answer of html.split('<div class="answer-markdown">').slice(1)) {
    const refs = [
      ...answer.matchAll(/(?:href="#|aria-describedby=")([^"]+)"/g),
    ];
    assert.equal(refs.length, 3);
    for (const [, id] of refs) assert.ok(answer.includes(`id="${id}"`));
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
