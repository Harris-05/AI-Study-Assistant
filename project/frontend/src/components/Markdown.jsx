/* Minimal, dependency-free Markdown renderer for chat answers. Supports
   the subset of Markdown a lecture-chat answer realistically needs:
   paragraphs, line breaks, bold/italic/inline code, fenced code blocks,
   short headings, and bullet/numbered lists. Not a full CommonMark
   implementation -- just enough to make model answers readable without
   pulling in a markdown dependency. All text is escaped before any
   formatting is applied, so this never injects raw HTML. */

import LangText from "./LangText";

function renderBlock(block, key) {
  const lines = block.split("\n").filter((l) => l.length > 0);

  if (lines.length > 0 && lines.every((l) => /^\s*[-*]\s+/.test(l))) {
    return (
      <ul className="md-list" dir="auto" key={key}>
        {lines.map((l, i) => (
          <LangText as="li" key={i} text={l.replace(/^\s*[-*]\s+/, "")} markup />
        ))}
      </ul>
    );
  }

  if (lines.length > 0 && lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
    return (
      <ol className="md-list" dir="auto" key={key}>
        {lines.map((l, i) => (
          <LangText as="li" key={i} text={l.replace(/^\s*\d+[.)]\s+/, "")} markup />
        ))}
      </ol>
    );
  }

  const headingMatch = block.match(/^(#{1,3})\s+(.*)$/);
  if (headingMatch) {
    const level = headingMatch[1].length;
    const Tag = level === 1 ? "h4" : level === 2 ? "h5" : "h6";
    return (
      <LangText as={Tag} className="md-heading" key={key} text={headingMatch[2]} markup />
    );
  }

  return (
    <p className="md-paragraph" key={key}>
      {lines.map((l, i) => (
        <LangText key={i} className="md-line" text={l} markup />
      ))}
    </p>
  );
}

export default function Markdown({ text }) {
  if (!text) return null;

  // Pull fenced code blocks out first so their contents (which may
  // contain blank lines) don't get split apart by the paragraph splitter.
  const codeBlocks = [];
  const withPlaceholders = text.replace(/```(?:\w+)?\n([\s\S]*?)```/g, (_, code) => {
    codeBlocks.push(code.replace(/\n$/, ""));
    return `\u0000CODE_BLOCK_${codeBlocks.length - 1}\u0000`;
  });

  const blocks = withPlaceholders.split(/\n{2,}/).filter((b) => b.trim().length > 0);

  return (
    <div className="md-content">
      {blocks.map((block, i) => {
        const codeMatch = block.trim().match(/^\u0000CODE_BLOCK_(\d+)\u0000$/);
        if (codeMatch) {
          return (
            <pre className="md-code-block" key={i}>
              <code>{codeBlocks[Number(codeMatch[1])]}</code>
            </pre>
          );
        }
        return renderBlock(block, i);
      })}
    </div>
  );
}