import { createElement, memo, useId } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import GithubSlugger from "github-slugger";
import type { Root } from "mdast";
import { toString } from "mdast-util-to-string";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

const isDigit = (code: number | null) =>
  code !== null && code >= 48 && code <= 57;

const remarkAnswer: Plugin<[string], Root> = function (prefix) {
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

  return (tree) => {
    const slugger = new GithubSlugger();
    const headingPrefix = prefix + "heading-";
    const headings = new Set<string>();
    visit(tree, "heading", (node) => {
      const slug = slugger.slug(toString(node, { includeHtml: false }));
      headings.add(slug);
      (node.data ??= {}).hProperties = { id: headingPrefix + slug };
    });
    visit(tree, (node) => {
      if (node.type !== "link" && node.type !== "definition") return;
      if (!node.url.startsWith("#") || node.url.length === 1) return;
      const fragment = node.url.slice(1);
      try {
        if (headings.has(decodeURIComponent(fragment)))
          node.url = "#" + headingPrefix + fragment;
      } catch {
        // An invalid percent escape cannot target a heading.
      }
    });
  };
};

function componentsFor(prefix: string): Components {
  const label = prefix + "footnote-label";
  return {
    // GFM's footnote heading and aria-describedby do not use clobberPrefix.
    h2: ({ node, id, ...props }) =>
      createElement("h2", {
        ...props,
        id: id === "footnote-label" ? label : id,
      }),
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
  return createElement(
    "div",
    { className: "answer-markdown" },
    createElement(Markdown, {
      components: componentsFor(prefix),
      remarkPlugins: [remarkGfm, [remarkAnswer, prefix]],
      remarkRehypeOptions: { clobberPrefix: prefix },
      children,
    }),
  );
});
