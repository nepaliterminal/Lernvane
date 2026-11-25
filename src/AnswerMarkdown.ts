import { createElement, memo, useId } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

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
      remarkPlugins: [remarkGfm],
      remarkRehypeOptions: { clobberPrefix: prefix },
      children,
    }),
  );
});
