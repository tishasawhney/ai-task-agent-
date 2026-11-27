import type { ReactNode } from "react";

/**
 * Shows AI replies with light formatting: **bold**, `code`, bullet lists and
 * numbered lists, the same subset the model naturally uses.
 *
 * SAFETY: we build React elements ourselves instead of injecting HTML
 * (no dangerouslySetInnerHTML), so text from the AI or from task titles can
 * never run as code in the page, even if it contains <script> tags.
 */

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((piece, i) => {
    if (piece.startsWith("**") && piece.endsWith("**") && piece.length > 4) {
      return <strong key={i} className="font-semibold">{piece.slice(2, -2)}</strong>;
    }
    if (piece.startsWith("`") && piece.endsWith("`") && piece.length > 2) {
      return (
        <code key={i} className="rounded bg-zinc-900/5 px-1 py-0.5 font-mono text-[0.85em] dark:bg-white/10">
          {piece.slice(1, -1)}
        </code>
      );
    }
    return piece;
  });
}

type Block = { kind: "p"; lines: string[] } | { kind: "ul" | "ol"; items: string[] };

export function FormattedText({ text }: { text: string }) {
  // Group lines into paragraphs and lists.
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const last = blocks.at(-1);

    if (bullet || numbered) {
      const kind = bullet ? "ul" : "ol";
      const item = (bullet ?? numbered)![1];
      if (last && last.kind === kind) last.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (line.trim() === "") {
      blocks.push({ kind: "p", lines: [] }); // blank line = paragraph break
    } else if (last && last.kind === "p" && last.lines.length > 0) {
      last.lines.push(line);
    } else {
      blocks.push({ kind: "p", lines: [line] });
    }
  }

  return (
    <div className="space-y-2 break-words">
      {blocks.map((block, i) => {
        if (block.kind === "p") {
          if (block.lines.length === 0) return null;
          return (
            <p key={i}>
              {block.lines.map((line, j) => (
                <span key={j}>
                  {j > 0 && <br />}
                  {inline(line)}
                </span>
              ))}
            </p>
          );
        }
        const List = block.kind === "ul" ? "ul" : "ol";
        return (
          <List key={i} className={`space-y-1 pl-5 ${block.kind === "ul" ? "list-disc" : "list-decimal"}`}>
            {block.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
