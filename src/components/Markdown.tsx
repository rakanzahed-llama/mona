import { Fragment, type ReactNode } from 'react'

/** Small, safe Markdown: paragraphs, "- " lists and **bold**. Never renders HTML. */
export function renderMarkdown(text: string): ReactNode {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <b key={i}>{part.slice(2, -2)}</b> : part))
  return text
    .trim()
    .split(/\n{2,}/)
    .map((block, i) => {
      const lines = block.split('\n')
      if (lines.every((l) => /^\s*[-*•]\s+/.test(l)))
        return (
          <ul key={i} className={`list-disc pl-5 ${i ? 'mt-2' : ''}`}>
            {lines.map((l, j) => (
              <li key={j}>{inline(l.replace(/^\s*[-*•]\s+/, ''))}</li>
            ))}
          </ul>
        )
      return (
        <p key={i} className={i ? 'mt-2' : ''}>
          {lines.map((l, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {inline(l)}
            </Fragment>
          ))}
        </p>
      )
    })
}
