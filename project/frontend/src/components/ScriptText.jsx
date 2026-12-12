import { isUrduRun, splitScripts } from "../utils/urdu";

/* Text with Arabic-script phrases inside it. Each phrase becomes its own
   isolated run with its own direction and font, so it can't pull the
   surrounding English (or the other way round) into the wrong order.
   `base` is the direction of the paragraph this sits in. */
export default function ScriptText({ text, base = "ltr" }) {
  return splitScripts(text).map((run, i) => {
    if (run.script === "arabic") {
      const urdu = isUrduRun(run.text);
      return (
        <span key={i} className={urdu ? "urdu-run" : "arabic-run"} lang={urdu ? "ur" : "ar"} dir="rtl">
          {run.text}
        </span>
      );
    }
    // In a right-to-left paragraph the Latin text is the odd one out.
    return base === "rtl" ? (
      <span key={i} className="latin-run" lang="en" dir="ltr">
        {run.text}
      </span>
    ) : (
      run.text
    );
  });
}
