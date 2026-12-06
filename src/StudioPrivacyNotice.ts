import { createElement } from "react";

export default function StudioPrivacyNotice() {
  return createElement(
    "p",
    { className: "notice small" },
    "When you use Lernvane AI, your notes, messages (including recent tutor chat), and text from imported files can leave Lernvane. ",
    createElement(
      "a",
      {
        href: "https://freemodel.in/privacy",
        target: "_blank",
        rel: "noopener noreferrer",
      },
      "FreeModel (freemodel.in)",
    ),
    " sends this text to a model provider. We haven’t verified whether the model provider stores it, uses it for training, or honors deletion requests. Don’t include names, email addresses, student IDs, or other details that could identify you or another student. Check AI answers against your sources.",
  );
}
