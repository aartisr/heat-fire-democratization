import { useMemo } from "react";
import katex from "katex";

type MathBlockProps = {
  tex: string;
  className?: string;
};

export function MathBlock({ tex, className = "" }: MathBlockProps) {
  const html = useMemo(() => katex.renderToString(tex.slice(0, 2000), {
    displayMode: true,
    throwOnError: false,
    strict: "ignore",
    trust: false,
    maxExpand: 1000,
  }), [tex]);

  return (
    <div className={`math-block-shell ${className}`.trim()}>
      <div data-testid="react-katex" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
