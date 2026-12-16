import { useId, useState } from 'react';
import { RichText } from './RichText.jsx';
import { IMPART_HEADER } from './IntroHeader.jsx';
import impartLogo from './assets/impart-logo.png';

/** "About the author" text: a blank line starts a new paragraph. */
const paragraphs = (text) => String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
/** Bibliography: one source per line. */
const entries = (text) => String(text || '').split(/\n+/).map((p) => p.trim()).filter(Boolean);

function PlusMinus({ open }) {
  return (
    <svg className="sp-after-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M4 12h16" />
      <path d="M12 4v16" className={open ? 'is-hidden' : ''} />
    </svg>
  );
}

function Section({ title, open, onToggle, children }) {
  const id = useId();
  return (
    <section className={`sp-after-item${open ? ' is-open' : ''}`}>
      <h2 className="sp-after-heading">
        <button type="button" className="sp-after-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span>{title}</span>
          <PlusMinus open={open} />
        </button>
      </h2>
      <div id={id} className="sp-after-panel" role="region" aria-label={title} inert={!open}>
        <div className="sp-after-body">{children}</div>
      </div>
    </section>
  );
}

/** Whether a story has anything to show after it. */
export const hasAfterword = (story) => Boolean(String(story?.aboutAuthor || '').trim() || String(story?.bibliography || '').trim());

const EMPTY_HINT = 'Nothing here yet. Add it in the story editor: Information → After the story. (Visitors don’t see empty sections.)';

/**
 * Shown below the story, reached by scrolling on: "About the author" and "Bibliography",
 * each opening and closing on click (+ / −). Text supports *italics* and [links](https://…).
 * Empty sections are left out (all of it when both are empty); with `showEmpty` (the admin
 * preview) they are shown with a hint saying where to write them.
 */
export function StoryAfterword({ aboutAuthor, bibliography, showEmpty = false, logoUrl }) {
  const about = paragraphs(aboutAuthor);
  const sources = entries(bibliography);
  const hint = <p className="sp-after-empty">{EMPTY_HINT}</p>;
  // One section open at a time: opening one closes the other.
  const [open, setOpen] = useState(null);
  const toggle = (key) => () => setOpen((cur) => (cur === key ? null : key));

  if (!showEmpty && !about.length && !sources.length) return null;
  return (
    <div className="sp-after">
      <div className="sp-after-sections">
      {(about.length > 0 || showEmpty) && (
        <Section title="About the author" open={open === 'about'} onToggle={toggle('about')}>
          {about.length ? about.map((p, i) => <p key={i}><RichText text={p} liveLinks /></p>) : hint}
        </Section>
      )}
      {(sources.length > 0 || showEmpty) && (
        <Section title="Bibliography" open={open === 'bib'} onToggle={toggle('bib')}>
          {sources.length ? sources.map((p, i) => <p key={i}><RichText text={p} liveLinks /></p>) : hint}
        </Section>
      )}
      </div>
      {/* Site footer: logo on the left (the same one as the header), copyright on the right. */}
      <footer className="sp-after-footer">
        <a className="sp-after-logo" href={IMPART_HEADER.homeUrl} target="_blank" rel="noopener noreferrer" aria-label={`${IMPART_HEADER.name} home (opens in a new tab)`}>
          <img src={logoUrl || impartLogo} alt="" draggable={false} />
        </a>
        <p className="sp-after-copy">© {new Date().getFullYear()} {IMPART_HEADER.name}. All rights reserved.</p>
      </footer>
    </div>
  );
}
