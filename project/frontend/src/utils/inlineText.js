import { isUrduRun, splitScripts } from "./urdu.js";

/* Turns a string into pieces a component can lay out. */

const MARKUP = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;

/** Splits light inline markup (`code`, **bold**, *italic*) into tokens:
    { text, kind: "plain" | "code" | "strong" | "em" }. */
export function tokenizeInline(text) {
  const tokens = [];
  let last = 0;
  for (const m of text.matchAll(MARKUP)) {
    if (m.index > last) tokens.push({ text: text.slice(last, m.index), kind: "plain" });
    if (m[1] !== undefined) tokens.push({ text: m[1], kind: "code" });
    else if (m[2] !== undefined) tokens.push({ text: m[2], kind: "strong" });
    else tokens.push({ text: m[3], kind: "em" });
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push({ text: text.slice(last), kind: "plain" });
  return tokens.length ? tokens : [{ text, kind: "plain" }];
}

const HAS_WORD = /[\p{L}\p{N}]/u;

/** Lays tokens out as lines: each Arabic-script phrase and each stretch of
    English gets its own block, in reading order, so the two directions never
    share a line. Punctuation that stands alone joins the block before it.
    Returns [{ script: "arabic" | "latin", urdu, runs: [{ text, kind }] }]. */
export function toBlocks(tokens) {
  const runs = tokens.flatMap((t) => splitScripts(t.text).map((r) => ({ text: r.text, script: r.script, kind: t.kind })));
  const blocks = [];
  let separated = false; // standalone punctuation sat between the last block and now
  let carried = []; // punctuation seen before any block exists

  for (const run of runs) {
    if (run.script === "latin" && !HAS_WORD.test(run.text)) {
      const piece = { text: run.text, kind: run.kind };
      if (blocks.length) blocks[blocks.length - 1].runs.push(piece);
      else carried.push(piece);
      if (run.text.trim()) separated = true;
      continue;
    }
    const piece = { text: run.text, kind: run.kind };
    const last = blocks[blocks.length - 1];
    if (last && last.script === run.script && !separated) {
      last.runs.push(piece);
    } else {
      blocks.push({ script: run.script, runs: [...carried, piece] });
      carried = [];
    }
    separated = false;
  }

  // A full stop, comma or colon that follows Arabic belongs to the Arabic line,
  // not to the start of the English line after it.
  blocks.forEach((block, i) => {
    const prev = blocks[i - 1];
    if (block.script !== "latin" || !prev || prev.script !== "arabic") return;
    const lead = block.runs[0].text.match(/^[.,;:!?]+/);
    if (!lead) return;
    const end = prev.runs.length - 1;
    prev.runs[end] = { ...prev.runs[end], text: prev.runs[end].text + lead[0] };
    block.runs[0] = { ...block.runs[0], text: block.runs[0].text.slice(lead[0].length) };
  });

  for (const block of blocks) {
    block.runs[0] = { ...block.runs[0], text: block.runs[0].text.trimStart() };
    const end = block.runs.length - 1;
    block.runs[end] = { ...block.runs[end], text: block.runs[end].text.trimEnd() };
    block.runs = block.runs.filter((r) => r.text !== "");
    block.urdu = block.script === "arabic" && isUrduRun(block.runs.map((r) => r.text).join(""));
  }
  return blocks.filter((b) => b.runs.length);
}
