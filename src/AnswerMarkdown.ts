import { createElement, memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const components: Components = {
  // Model output must not load remote images on the student's behalf.
  img: ({ alt }) => alt || null,
  a: ({ node, href, children, ...props }) => {
    if (!href) return children;
    const external = !href.startsWith("#");
    return createElement(
      "a",
      {
        ...props,
        href,
        ...(external && { target: "_blank", rel: "noopener noreferrer" }),
      },
      children,
    );
  },
};

export default memo(function AnswerMarkdown({ children }: { children: string }) {
  return createElement(
    "div",
    { className: "answer-markdown" },
    createElement(Markdown, { components, remarkPlugins: [remarkGfm], children }),
  );
});
