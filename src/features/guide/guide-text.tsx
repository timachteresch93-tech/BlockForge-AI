import Markdown from "react-markdown";

export function GuideText({ children }: { children: string }) {
  return (
    <div
      data-selectable
      className="text-muted-foreground leading-relaxed [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-foreground [&_code]:text-xs [&_strong]:font-medium [&_strong]:text-foreground"
    >
      <Markdown>{children}</Markdown>
    </div>
  );
}
