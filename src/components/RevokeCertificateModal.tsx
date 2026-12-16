import { useEffect, useId, useRef, useState } from "react";
import { Ban, Loader2, RotateCcw, X } from "lucide-react";

const font = "font-['Poppins',system-ui,sans-serif]";
const REASON_MAX = 500;

export type RevokeAction = "revoke" | "restore";

/**
 * In-page confirmation dialog for revoking or restoring a certificate.
 * `onConfirm` should throw with a readable message on failure; the error is
 * shown inside the dialog and the dialog stays open.
 */
export default function RevokeCertificateModal({
  action,
  certificateId,
  recipientName,
  onConfirm,
  onClose,
}: Readonly<{
  action: RevokeAction;
  certificateId: string;
  recipientName?: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}>) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLTextAreaElement | HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const reasonId = useId();
  const isRevoke = action === "revoke";

  // Remember what had focus, focus the dialog, and give focus back on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    firstFieldRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      // Keep Tab focus inside the dialog.
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), textarea:not([disabled]), [href], input:not([disabled])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const handleConfirm = async () => {
    setError("");
    setBusy(true);
    try {
      await onConfirm(reason);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 ${font}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative w-full max-w-[440px] bg-white rounded-[14px] shadow-[0_10px_30px_rgba(0,0,0,0.2)] p-5 sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="absolute top-3 right-3 p-1 bg-transparent border-none text-[#8C8C8C] cursor-pointer hover:text-[#1E1E1E] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2.5 mb-2">
          <span
            className={`flex items-center justify-center w-9 h-9 rounded-full ${
              isRevoke ? "bg-[#fdf0ef] text-[#c0392b]" : "bg-[#EEF8F0] text-[#1E7B34]"
            }`}
          >
            {isRevoke ? <Ban size={17} /> : <RotateCcw size={17} />}
          </span>
          <h2 id={titleId} className="m-0 text-[17px] font-semibold text-[#0F172A]">
            {isRevoke ? "Revoke certificate?" : "Restore certificate?"}
          </h2>
        </div>

        <p id={descriptionId} className="m-0 text-[13px] text-[#6D6D6D] leading-relaxed">
          {isRevoke
            ? "The certificate will show as revoked to anyone who verifies it, and its PDF can no longer be downloaded."
            : "The certificate will be valid again, and the revocation reason will be cleared."}
        </p>

        <p className="m-0 mt-3 px-3 py-2 rounded-[6px] bg-[#F5F5F5] text-[12px] text-[#1E1E1E] break-all">
          <span className="text-[#8C8C8C]">ID</span> {certificateId}
          {recipientName && (
            <>
              <br />
              <span className="text-[#8C8C8C]">Recipient</span> {recipientName}
            </>
          )}
        </p>

        {isRevoke && (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor={reasonId} className="text-[12px] font-medium text-[#1E1E1E]">
              Reason <span className="text-[#8C8C8C] font-normal">(optional)</span>
            </label>
            <textarea
              id={reasonId}
              ref={firstFieldRef as React.RefObject<HTMLTextAreaElement>}
              rows={3}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
              placeholder="e.g. Issued to the wrong recipient"
              className="w-full bg-[#F5F5F5] rounded-[6px] border-none px-3 py-2 text-[12px] text-[#1E1E1E] outline-none resize-y focus:ring-2 focus:ring-[#F47624] disabled:opacity-60"
            />
            <span className="self-end text-[11px] text-[#A6A6A6]">
              {reason.length}/{REASON_MAX}
            </span>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="m-0 mt-3 px-3 py-2 rounded-[6px] bg-[#fdf0ef] border border-[#f5c6c2] text-[#c0392b] text-[12px]"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            ref={isRevoke ? undefined : (firstFieldRef as React.RefObject<HTMLButtonElement>)}
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 rounded-[6px] border border-[#D9D9D9] bg-white text-[13px] font-medium text-[#0F172A] cursor-pointer hover:bg-[#F5F5F5] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-[6px] border-none text-[13px] font-medium text-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              isRevoke ? "bg-[#c0392b] hover:bg-[#a93226]" : "bg-[#1E7B34] hover:bg-[#186a2c]"
            }`}
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {isRevoke ? (busy ? "Revoking…" : "Revoke") : busy ? "Restoring…" : "Restore"}
          </button>
        </div>
      </div>
    </div>
  );
}
