import { openUrl } from "@tauri-apps/plugin-opener";
import { ExternalLink } from "lucide-react";
import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { inApp } from "@/lib/host";

const openLink = (url: string) =>
  inApp ? void openUrl(url) : void window.open(url, "_blank", "noopener");

/** Links öffnen immer im Browser des PCs, nie im App-Fenster. Bilder aus dem Netz lädt die App nicht. */
const COMPONENTS: Components = {
  a: ({ href, children }) =>
    href?.startsWith("https://") ? (
      <button
        type="button"
        title={href}
        onClick={() => openLink(href)}
        className="cursor-pointer text-primary underline-offset-4 hover:underline"
      >
        {children}
        <ExternalLink className="ml-0.5 inline size-3" />
      </button>
    ) : (
      <span>{children}</span>
    ),
  img: ({ alt }) => <span className="text-muted-foreground">[Bild: {alt || "ohne Titel"}]</span>,
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

const STYLE = [
  "grid grid-cols-[minmax(0,1fr)] gap-3 leading-relaxed break-words",
  "[&_p]:whitespace-pre-line [&_strong]:font-semibold",
  "[&_:is(h1,h2,h3,h4)]:font-semibold",
  "[&_:is(ul,ol)]:grid [&_:is(ul,ol)]:gap-1 [&_:is(ul,ol)]:pl-5 [&_ul]:list-disc [&_ol]:list-decimal [&_li]:marker:text-muted-foreground",
  "[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em]",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:bg-card [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_table]:text-left [&_:is(th,td)]:border [&_:is(th,td)]:px-2 [&_:is(th,td)]:py-1",
].join(" ");

const PLUGINS = [remarkGfm];

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className={STYLE} data-selectable>
      <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
