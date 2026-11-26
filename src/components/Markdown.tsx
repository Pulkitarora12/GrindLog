import ReactMarkdown from "react-markdown";

/** Renders user-written Markdown (raw HTML is not rendered). */
export default function Markdown({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div className={`md text-gray-800 dark:text-gray-200 ${className}`}>
      <ReactMarkdown
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
