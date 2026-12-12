import { useOutletContext } from "react-router-dom";
import ScriptText from "./ScriptText";
import { tokenizeInline, toBlocks } from "../utils/inlineText";
import { describeParagraph } from "../utils/urdu";

function Styled({ kind, children }) {
  if (kind === "strong") return <strong>{children}</strong>;
  if (kind === "em") return <em>{children}</em>;
  if (kind === "code") return <code className="md-inline-code">{children}</code>;
  return children;
}

/* Arabic-script phrases and English never share a line. Each gets its own
   block: Arabic reads right to left from the right edge, English left to
   right from the left, so neither can drag the other out of order. A run may
   carry a ready-made `node` (the transcript uses this for search highlights). */
export function Lines({ blocks }) {
  return blocks.map((block, i) => {
    const arabic = block.script === "arabic";
    const cls = arabic ? (block.urdu ? "lang-line lang-line-ur" : "lang-line lang-line-ar") : "lang-line lang-line-en";
    return (
      <span key={i} className={cls} dir={arabic ? "rtl" : "ltr"} lang={arabic ? (block.urdu ? "ur" : "ar") : "en"}>
        {block.runs.map((run, j) => (
          <Styled key={j} kind={run.kind}>
            {run.node ?? run.text}
          </Styled>
        ))}
      </span>
    );
  });
}

/* A piece of lecture text that may mix scripts. Picks the paragraph's
   direction and font from its content and the lecture's language, and lays
   mixed English and Arabic out on separate lines. `markup` also understands
   **bold**, *italic* and `code`. */
export default function LangText({ text, as: Tag = "span", className = "", markup = false, ...rest }) {
  const language = useOutletContext()?.lecture?.output_language;
  if (!text) return <Tag className={className} {...rest} />;

  const layout = describeParagraph(text, language);
  const tokens = markup ? tokenizeInline(text) : [{ text, kind: "plain" }];
  const cls = [className, layout.cls].filter(Boolean).join(" ");

  if (layout.runs && layout.dir === "ltr") {
    return (
      <Tag dir="ltr" className={cls} {...rest}>
        <Lines blocks={toBlocks(tokens)} />
      </Tag>
    );
  }

  return (
    <Tag dir={layout.dir} className={cls} {...rest}>
      {tokens.map((tok, i) => (
        <Styled key={i} kind={tok.kind}>
          {layout.runs ? <ScriptText text={tok.text} base={layout.dir} /> : tok.text}
        </Styled>
      ))}
    </Tag>
  );
}
