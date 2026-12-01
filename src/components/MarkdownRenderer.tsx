import React, {useState} from 'react';
import {Check, Copy} from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[Source \d+\]|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-stone-900 dark:text-stone-100">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[13px] text-stone-800 dark:text-stone-200"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[Source ')) {
      const num = token.replace('[Source ', '').replace(']', '');
      parts.push(
        <span
          key={key++}
          className="mx-0.5 inline-block rounded bg-emerald-950/5 dark:bg-emerald-900/40 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#1B4D3E] dark:text-emerald-300 border border-stone-200 dark:border-emerald-800/60"
        >
          Ref {num}
        </span>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function CodeBlock({language, code}: {language: string; code: string}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-950 text-stone-100">
      <div className="flex items-center justify-between border-b border-stone-800 bg-stone-900/90 px-3.5 py-2 text-xs text-stone-400">
        <span className="font-mono">{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-stone-300 hover:bg-stone-800 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({content}) => {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      elements.push(<CodeBlock key={key++} language={lang} code={codeLines.join('\n')} />);
      i++;
      continue;
    }

    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().match(/^\|[\s:-]+\|/)
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      elements.push(
        <div key={key++} className="my-3 overflow-x-auto rounded-lg border border-stone-200 dark:border-stone-800">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-stone-100/70 dark:bg-stone-900">
              <tr>
                {headers.map((h, idx) => (
                  <th
                    key={idx}
                    className="border-b border-stone-200 dark:border-stone-800 px-3.5 py-2 font-semibold text-stone-900 dark:text-stone-100"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="border-b last:border-b-0 border-stone-200 dark:border-stone-800/80">
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2 text-stone-700 dark:text-stone-300">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        elements.push(
          <h2 key={key++} className="mt-4 mb-2 text-lg font-semibold text-stone-900 dark:text-stone-100">
            {renderInline(text)}
          </h2>,
        );
      } else if (level === 2) {
        elements.push(
          <h3 key={key++} className="mt-3.5 mb-1.5 text-base font-semibold text-stone-900 dark:text-stone-100">
            {renderInline(text)}
          </h3>,
        );
      } else {
        elements.push(
          <h4 key={key++} className="mt-3 mb-1 text-sm font-semibold text-stone-900 dark:text-stone-100">
            {renderInline(text)}
          </h4>,
        );
      }
      i++;
      continue;
    }

    if (line.match(/^\s*([-*•●▪◦])\s+/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^\s*([-*•●▪◦])\s+/)) {
        items.push(lines[i].replace(/^\s*([-*•●▪◦])\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={key++} className="my-2 ml-5 list-disc space-y-1 text-stone-700 dark:text-stone-300">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (line.match(/^\s*\d+\.\s+/)) {
      const items: string[] = [];
      while (i < lines.length && lines[i].match(/^\s*\d+\.\s+/)) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={key++} className="my-2 ml-5 list-decimal space-y-1 text-stone-700 dark:text-stone-300">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].match(/^#{1,3}\s+/) &&
      !lines[i].match(/^\s*([-*•●▪◦])\s+/) &&
      !lines[i].match(/^\s*\d+\.\s+/)
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    elements.push(
      <p key={key++} className="my-2 leading-relaxed text-stone-700 dark:text-stone-300">
        {renderInline(paraLines.join(' '))}
      </p>,
    );
  }

  return <div className="text-[15px] leading-relaxed">{elements}</div>;
};
