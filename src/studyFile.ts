type Limits = { pages: number; characters: number };
const defaults: Limits = { pages: 200, characters: 150000 };

export async function readStudyFile(file: File, limits = defaults) {
  if (file.size > 10 * 1024 * 1024)
    throw Error("Choose a file no larger than 10 MB.");
  const checkLength = (text: string) => {
    if (text.length > limits.characters)
      throw Error(
        `Choose a shorter section (up to ${limits.characters.toLocaleString()} characters).`,
      );
    return text;
  };
  if (/\.(txt|md)$/i.test(file.name)) return checkLength(await file.text());
  if (!/\.pdf$/i.test(file.name))
    throw Error("Choose a .txt, .md or .pdf file.");
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > limits.pages)
      throw Error(`Choose a PDF of up to ${limits.pages} pages.`);
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text +=
        content.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          )
          .join("") + "\n\n";
      checkLength(text);
      page.cleanup();
    }
    if (!text.trim())
      throw Error(
        "This PDF has no selectable text. Use a text-based PDF or paste the text instead.",
      );
    return text;
  } finally {
    await task.destroy();
  }
}
