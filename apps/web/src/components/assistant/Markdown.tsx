import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { externalUrl, internalPath } from '../../lib/links';

/**
 * A deliberately small Markdown renderer for assistant replies: paragraphs,
 * bullet and numbered lists, headings, **bold**, *italic*, `code` and links.
 * It builds React elements (never raw HTML), so model output cannot inject markup.
 * Links to this site use client-side routing; only http(s) links may leave it.
 */
const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text: string, onNavigate?: () => void): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return <strong key={i}>{inline(part.slice(2, -2), onNavigate)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
      return <code key={i}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const [, label, href] = link;
      const internal = internalPath(href);
      if (internal)
        return (
          <Link key={i} to={internal} onClick={onNavigate}>
            {label}
          </Link>
        );
      const external = externalUrl(href);
      if (external)
        return (
          <a key={i} href={external.href} target="_blank" rel="noreferrer noopener">
            {label} <span className="md-domain">({external.host})</span>
          </a>
        );
      return <Fragment key={i}>{label}</Fragment>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2)
      return <em key={i}>{inline(part.slice(1, -1), onNavigate)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'h'; text: string };

function blocks(source: string): Block[] {
  const out: Block[] = [];
  for (const raw of source.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    const last = out[out.length - 1];
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (!line.trim()) {
      out.push({ kind: 'p', lines: [] });
    } else if (heading) {
      out.push({ kind: 'h', text: heading[1] });
    } else if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol';
      const text = (bullet ?? numbered)![1];
      if (last && last.kind === kind) last.items.push(text);
      else out.push({ kind, items: [text] });
    } else if (last && last.kind === 'p') {
      last.lines.push(line);
    } else if (last && (last.kind === 'ul' || last.kind === 'ol') && /^\s{2,}/.test(raw)) {
      // An indented line continues the previous list item.
      last.items[last.items.length - 1] += ` ${line.trim()}`;
    } else {
      out.push({ kind: 'p', lines: [line] });
    }
  }
  return out.filter((b) => b.kind !== 'p' || b.lines.length > 0);
}

export default function Markdown({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  return (
    <>
      {blocks(text).map((b, i) => {
        if (b.kind === 'h')
          return (
            <p key={i} className="md-heading">
              {inline(b.text, onNavigate)}
            </p>
          );
        if (b.kind === 'p')
          return (
            <p key={i}>
              {b.lines.map((line, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  {inline(line, onNavigate)}
                </Fragment>
              ))}
            </p>
          );
        const List = b.kind;
        return (
          <List key={i}>
            {b.items.map((item, j) => (
              <li key={j}>{inline(item, onNavigate)}</li>
            ))}
          </List>
        );
      })}
    </>
  );
}
