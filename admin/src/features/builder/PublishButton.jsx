import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Rocket } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { cx } from '../../lib/utils.js';

/**
 * Publish story / Update story (CR2, plan decision D10).
 * While the publish check finds problems the button is muted, shows their count where the
 * rocket goes, and does nothing on click; hovering it (or tabbing to it) shows the list.
 * The count or the rocket pops once when the number changes, never on its own.
 */
export default function PublishButton({ published, issues, loading, disabled, disabledReason, onPublish }) {
  const count = issues.length;
  const blocked = !disabled && count > 0;
  const iconKey = blocked ? `n${count}` : 'rocket';

  // Animate only changes after the first show: a new key remounts the icon, then the class is added.
  const [animate, setAnimate] = useState(false);
  const shownKey = useRef(iconKey);
  useEffect(() => {
    if (shownKey.current === iconKey) return;
    shownKey.current = iconKey;
    setAnimate(true);
  }, [iconKey]);

  const label = published ? 'Update story' : 'Publish story';
  const icon = blocked ? (
    <span key={iconKey} className={cx('grid h-5 min-w-5 place-items-center rounded-full bg-amber-400/20 px-1.5 text-xs font-bold text-amber-300 tabular-nums', animate && 'anim-badge')}>
      {count}
    </span>
  ) : (
    <Rocket key={iconKey} className={cx('size-4', animate && 'anim-badge')} />
  );

  return (
    <div className="group relative">
      <Button
        size="md"
        variant={blocked ? 'secondary' : 'primary'}
        onClick={blocked ? undefined : onPublish}
        loading={loading}
        disabled={disabled}
        aria-disabled={blocked || undefined}
        aria-label={blocked ? `${label}, ${count} to fix` : label}
        aria-describedby={blocked ? 'publish-issues' : undefined}
        title={disabled ? disabledReason : undefined}
        className={cx(blocked && 'cursor-default text-ink-300 hover:border-ink-600/80 hover:bg-ink-750 active:translate-y-0')}
      >
        {!loading && icon}
        <span className="hidden sm:inline">{label}</span>
      </Button>
      {blocked && (
        // pt-2 (not a margin) keeps the mouse inside the group on its way down to a long list.
        <div className="invisible absolute top-full right-0 z-50 w-80 pt-2 opacity-0 transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
          <div id="publish-issues" role="tooltip" className="rounded-xl border border-ink-700 bg-ink-850 p-3 shadow-pop">
            <p className="mb-2 text-xs font-semibold text-white">Fix these before {published ? 'updating' : 'publishing'}</p>
            <ul className="max-h-72 space-y-1.5 overflow-y-auto">
              {issues.map((e, i) => (
                <li key={`${e.path}-${i}`} className="flex items-start gap-2 text-[13px] leading-snug text-ink-100">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-400" />
                  {e.message}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
