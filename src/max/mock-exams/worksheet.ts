import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import remarkGfm from "remark-gfm";
import { visit, SKIP } from "unist-util-visit";

const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkStringify);

export const teacherLimits = { pages: 40, characters: 60000 };

export function worksheetRequest(count: number) {
  return `Briefly describe the style you observed, then write ${count} original, numbered practice questions in that style. Include all material needed to answer them. Use Markdown. Put column arithmetic and other spacing-sensitive work in fenced code blocks. Keep footnotes in the same section as their citations. Do not give solutions beside the questions. After the last question, write ANSWER KEY on a line by itself, followed by numbered worked answers or a marking guide.`;
}

// Share link destinations only. Footnote bodies may contain worked solutions.
function withDefinitions(section: string, other: string) {
  if (!section.includes("[") || !other.includes("]:")) return section;
  const tree = markdown.parse(other);
  const definitions: typeof tree.children = [];
  visit(tree, (node) => {
    if (node.type === "footnoteDefinition") return SKIP;
    if (node.type === "definition") {
      definitions.push(node);
      return SKIP;
    }
  });
  return definitions.length
    ? section +
        "\n\n" +
        markdown.stringify({ type: "root", children: definitions })
    : section;
}

export function splitWorksheet(text: string) {
  let tree = markdown.parse(text);
  const [wrapper] = tree.children;
  if (
    tree.children.length === 1 &&
    wrapper.type === "code" &&
    /^(?:md|markdown|text)?$/i.test(wrapper.lang || "")
  ) {
    text = wrapper.value;
    tree = markdown.parse(text);
  }
  const candidates = Array.from(
    text.matchAll(
      /^[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*)?answer key\b[ \t:*#]*\r?$/gim,
    ),
  );
  const code: [number, number][] = [];
  visit(tree, "code", ({ position }) => {
    if (
      position?.start.offset !== undefined &&
      position.end.offset !== undefined
    )
      code.push([position.start.offset, position.end.offset]);
  });
  // If the model forgot a closing fence, hide the possible key rather than spoil it.
  const key =
    candidates.find(
      (match) =>
        !code.some(
          ([start, end]) => match.index! >= start && match.index! < end,
        ),
    ) ?? candidates[0];
  if (!key) return { paper: text.trim(), key: "" };
  const paper = text.slice(0, key.index).trim();
  const answers = text.slice(key.index + key[0].length).trim();
  return {
    paper: withDefinitions(paper, answers),
    key: withDefinitions(answers, paper),
  };
}
