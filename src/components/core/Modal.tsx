import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  bare?: boolean;
  className?: string;
}

/** Scroll-safe dialog with focus containment, Escape dismissal and focus restoration. */
export function Modal({ title, eyebrow, onClose, children, wide, bare, className }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = panel.current;
    const selector = 'button:not(:disabled), input:not(:disabled), select, a[href], [tabindex="0"]';
    (node?.querySelector(selector) as HTMLElement | null)?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); }
      if (event.key !== 'Tab' || !node) return;
      const focusable = Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(el => el.getClientRects().length);
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => { document.removeEventListener('keydown', handleKey, true); previous?.focus(); };
  }, []);
  const classes = [
    'race-dialog',
    wide ? 'race-dialog--wide' : '',
    bare ? 'race-dialog--bare' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="dialog-backdrop" data-lenis-prevent="true">
      <div ref={panel} className={classes} role="dialog" aria-modal="true" aria-label={title}>
        {!bare && (
          <header className="dialog-heading">
            <div>
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <h2>{title}</h2>
            </div>
            <button type="button" className="icon-button" onClick={onClose} aria-label={`Close ${title}`}>
              <X size={20} />
            </button>
          </header>
        )}
        {children}
      </div>
    </div>
  );
}
