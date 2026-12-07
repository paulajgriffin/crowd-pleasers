import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';

/**
 * A modal dialog on the native <dialog> element: focus is trapped, Escape and
 * a tap on the backdrop close it. `placement="top"` holds it near the top of
 * the screen instead of centring it, for content that grows (search results).
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  placement = 'center',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  placement?: 'center' | 'top';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={['cp-dialog', wide && 'cp-dialog--wide', placement === 'top' && 'cp-dialog--top']
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // React passes a nested dialog's cancel up the tree: handle only our own.
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the <dialog> itself (not its content) is the backdrop.
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="cp-dialog__inner">
          <h2 id={titleId} className="cp-dialog__title">
            {title}
          </h2>
          {children != null && <div className="cp-dialog__body">{children}</div>}
          {footer && <div className="cp-dialog__footer">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** "Are you sure?" with the consequence spelled out. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} busy={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message}
    </Dialog>
  );
}

/**
 * A full sheet in a modal (the day rating sheet on desktop): a tall panel at
 * reading width that brings its own header and scrolls inside. Open while
 * mounted. Escape and a click on the backdrop call `onClose`.
 */
export function ModalSheet({
  label,
  onClose,
  children,
}: {
  /** Accessible name, e.g. the sheet's title. */
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // Before the content's effects run, so they can scroll inside an open dialog.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="cp-dialog cp-modal-sheet"
      aria-label={label}
      onCancel={(e) => {
        // React passes a nested dialog's cancel up the tree: handle only our own.
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the <dialog> itself (not its content) is the backdrop.
        if (e.target === ref.current) onClose();
      }}
    >
      {/* The scroller is inside, so a click on its scrollbar is not the backdrop. */}
      <div className="cp-modal-sheet__scroll">{children}</div>
    </dialog>
  );
}
