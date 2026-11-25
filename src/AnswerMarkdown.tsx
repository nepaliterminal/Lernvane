import { lazy, Suspense } from "react";

const MarkdownBody = lazy(() => import("./MarkdownBody"));

export default function AnswerMarkdown({ children }: { children: string }) {
  return (
    <div className="answer-markdown">
      <Suspense fallback="Formatting answer…">
        <MarkdownBody>{children}</MarkdownBody>
      </Suspense>
    </div>
  );
}
