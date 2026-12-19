import { useEffect, useRef } from 'react';
import { useStore } from '../../store';

/** Status toast. Lives in the top layer (popover) so it also shows above open sheets. */
export function Toast() {
  const t = useStore((s) => s.session.toast);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el?.showPopover) return;
    try {
      if (el.matches(':popover-open')) el.hidePopover?.();
      if (t) el.showPopover();
    } catch {
      /* popover unsupported: falls back to fixed positioning */
    }
  }, [t]);
  return (
    <div ref={ref} className="toast-region" role="status" aria-live="polite" popover="manual">
      {t && (
        <div className="toast" key={t.id}>
          {t.text}
        </div>
      )}
    </div>
  );
}
