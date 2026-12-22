import { createElement, memo, useId } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import GithubSlugger from "github-slugger";
import type { Element, ElementContent, Root } from "hast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

const isDigit = (code: number | null) =>
  code !== null && code >= 48 && code <= 57;

const remarkMultiplication: Plugin = function () {
  const data = this.data();
  // A single * between digits is multiplication. Let CommonMark tokenize
  // every other delimiter, including emphasis surrounding an expression.
  (data.micromarkExtensions ??= []).push({
    text: {
      [42]: {
        tokenize(effects, ok, nok) {
          const afterDigit = isDigit(this.previous);
          return (star) => {
            if (!afterDigit) return nok(star);
            effects.enter("data");
            effects.consume(star);
            effects.exit("data");
            return (next) => (isDigit(next) ? ok(next) : nok(next));
          };
        },
      },
    },
  });
};

function headingText(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element" || node.properties.dataFootnoteRef) return "";
  if (node.tagName === "img") return String(node.properties.alt ?? "");
  return node.children.map(headingText).join("");
}

// Number duplicate headings in display order, after GFM moves or omits footnotes.
const rehypeAnswerLinks: Plugin<[string], Root> = (prefix) => (tree) => {
  const slugger = new GithubSlugger();
  const headingPrefix = prefix + "heading-";
  const headings = new Set<string>();
  const links: Element[] = [];
  visit(tree, "element", (node) => {
    if (/^h[1-6]$/.test(node.tagName) && !node.properties.id) {
      const slug = slugger.slug(headingText(node));
      headings.add(slug);
      node.properties.id = headingPrefix + slug;
    } else if (node.tagName === "a") {
      links.push(node);
    }
  });
  for (const link of links) {
    const href = link.properties.href;
    if (typeof href !== "string" || href[0] !== "#" || href.length === 1)
      continue;
    const fragment = href.slice(1);
    try {
      if (headings.has(decodeURIComponent(fragment)))
        link.properties.href = "#" + headingPrefix + fragment;
    } catch {
      // An invalid percent escape cannot target a heading.
    }
  }
};

function wrapBareLatex(segment: string): string {
  // Split around existing $...$ and $$...$$ spans so we never double-wrap.
  const mathSplit = segment.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return mathSplit
    .map((chunk, i) => {
      if (i % 2 === 1) return chunk;
      return chunk.replace(
        /(?:\d+\s*)?\\(?:d|t)?frac\{[^{}]+\}\{[^{}]+\}(?:\s*(?:[+\-=≈]|\\times|\\div|\\cdot|\\approx)\s*(?:\d+\s*)?(?:\\(?:d|t)?frac\{[^{}]+\}\{[^{}]+\}|\d+))*/g,
        (expr) => `$${expr.trim()}$`,
      );
    })
    .join("");
}

function normalizeMathMarkdown(source: string): string {
  const unwrapped = source
    .trim()
    .replace(/^```(?:markdown|md)\s*\n([\s\S]*?)\n```$/i, "$1");
  // Split around fenced code blocks and inline code spans so code stays literal.
  const parts = unwrapped.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      const converted = part
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(
          /\\\[([\s\S]*?)\\\]/g,
          (_m, expr) => `\n$$\n${expr.trim()}\n$$\n`,
        )
        .replace(/\\\(([\s\S]*?)\\\)/g, (_m, expr) => `$${expr.trim()}$`)
        .replace(
          /(^|[^$])(\\begin\{(?:aligned|align\*?)\}[\s\S]*?\\end\{(?:aligned|align\*?)\})/g,
          (_m, lead, env) => `${lead}\n$$\n${env}\n$$\n`,
        );
      return wrapBareLatex(converted);
    })
    .join("");
}

function componentsFor(prefix: string): Components {
  const label = prefix + "footnote-label";
  return {
    // GFM's footnote heading and aria-describedby do not use clobberPrefix.
    h2: ({ node, id, ...props }) =>
      createElement("h2", {
        ...props,
        id: id === "footnote-label" ? label : id,
      }),
    table: ({ node, ...props }) =>
      createElement(
        "div",
        { className: "answer-table-wrap", role: "region", tabIndex: 0 },
        createElement("table", props),
      ),
    // Model output must not load remote images on the student's behalf.
    img: ({ alt }) => alt || null,
    a: ({ node, href, children, ...props }) => {
      if (!href) return children;
      const external = !href.startsWith("#");
      return createElement(
        "a",
        {
          ...props,
          "aria-describedby":
            props["aria-describedby"] === "footnote-label"
              ? label
              : props["aria-describedby"],
          href,
          ...(external && { target: "_blank", rel: "noopener noreferrer" }),
        },
        children,
      );
    },
  };
}

export default memo(function AnswerMarkdown({
  children,
}: {
  children: string;
}) {
  const prefix = "answer-" + useId() + "-";
  const normalized = normalizeMathMarkdown(children);
  return createElement(
    "div",
    { className: "answer-markdown" },
    createElement(Markdown, {
      components: componentsFor(prefix),
      remarkPlugins: [remarkGfm, remarkMath, remarkMultiplication],
      rehypePlugins: [
        [rehypeKatex, { throwOnError: false, strict: false, output: "htmlAndMathml" }],
        [rehypeAnswerLinks, prefix],
      ],
      remarkRehypeOptions: { clobberPrefix: prefix },
      children: normalized,
    }),
  );
});
