import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, Ban, Loader2, RotateCcw, X } from "lucide-react";
import {
    RevokeError,
    setCertificateRevoked,
    type RevokeResult,
} from "../lib/revokeCertificate";

const REASON_MAX = 500;

export type RevokeAction = "revoke" | "restore";

interface Props {
    certificateId: string;
    /** Shown in the body so the admin can check they picked the right row. */
    recipientName?: string;
    action: RevokeAction;
    onClose: () => void;
    /** Called after the backend accepts the change. */
    onSuccess: (result: RevokeResult) => void;
    /** Called when the backend answers 404, so the caller can drop or mark the row. */
    onNotFound?: (message: string) => void;
}

/**
 * In-page confirmation dialog for revoking or restoring a certificate.
 * Revoking takes an optional reason; restoring sends `revoked: false`.
 */
export default function RevokeCertificateModal({
    certificateId,
    recipientName,
    action,
    onClose,
    onSuccess,
    onNotFound,
}: Readonly<Props>) {
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const titleId = useId();
    const reasonId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);

    const revoking = action === "revoke";

    // Give focus back to the button that opened the dialog when it closes.
    // The first field takes focus on open through autoFocus.
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        return () => previous?.focus?.();
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" && !submitting) {
                e.stopPropagation();
                onClose();
                return;
            }
            // Keep Tab inside the dialog.
            if (e.key === "Tab" && dialogRef.current) {
                const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
                    "button:not([disabled]), textarea:not([disabled])",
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
            }
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose, submitting]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        setError("");
        try {
            const result = await setCertificateRevoked(
                certificateId,
                revoking,
                revoking ? reason : undefined,
            );
            onSuccess(result);
        } catch (err) {
            const message =
                err instanceof Error ? err.message : "Something went wrong. Please try again.";
            if (err instanceof RevokeError && err.status === 404 && onNotFound) {
                onNotFound(message);
                return;
            }
            setError(message);
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center px-3 bg-[rgba(15,23,42,0.45)] font-['Poppins',system-ui,sans-serif]"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget && !submitting) onClose();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="w-full max-w-[440px] bg-white rounded-[12px] shadow-[0_12px_40px_rgba(0,0,0,0.2)]"
            >
                <form onSubmit={handleSubmit}>
                    <div className="flex items-start gap-3 px-5 pt-5">
                        <span
                            className={`flex items-center justify-center shrink-0 w-10 h-10 rounded-full ${
                                revoking
                                    ? "bg-[#fdf0ef] text-[#c0392b]"
                                    : "bg-[rgba(244,118,36,0.1)] text-[#F47624]"
                            }`}
                        >
                            {revoking ? <Ban size={20} /> : <RotateCcw size={20} />}
                        </span>
                        <div className="flex-1 min-w-0">
                            <h2 id={titleId} className="m-0 font-semibold text-[17px] text-[#0F172A]">
                                {revoking ? "Revoke certificate?" : "Restore certificate?"}
                            </h2>
                            <p className="m-0 mt-1 text-[13px] text-[#6D6D6D] break-words">
                                {recipientName ? (
                                    <>
                                        <span className="text-[#1E1E1E] font-medium">{recipientName}</span>
                                        {" · "}
                                    </>
                                ) : null}
                                <span className="font-mono text-[12px]">{certificateId}</span>
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            aria-label="Close"
                            className="shrink-0 p-1 -mr-1 bg-transparent border-none rounded text-[#8C8C8C] cursor-pointer hover:text-[#1E1E1E] disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <div className="px-5 pt-4 flex flex-col gap-3">
                        <p className="m-0 text-[13px] text-[#4A4A4A] leading-relaxed">
                            {revoking
                                ? "The certificate will show as revoked to anyone who verifies it, and its preview will no longer be available. You can restore it later."
                                : "The certificate will be valid again, and the revocation reason will be cleared."}
                        </p>

                        {revoking && (
                            <div className="flex flex-col gap-1">
                                <label htmlFor={reasonId} className="text-[12px] font-medium text-[#1E1E1E]">
                                    Reason <span className="font-normal text-[#8C8C8C]">(optional)</span>
                                </label>
                                <textarea
                                    id={reasonId}
                                    autoFocus
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                    maxLength={REASON_MAX}
                                    rows={3}
                                    disabled={submitting}
                                    placeholder="e.g. Issued to the wrong recipient"
                                    className="w-full resize-y px-3 py-2 rounded-[6px] border border-[#D9D9D9] text-[13px] text-[#1E1E1E] outline-none transition-colors focus:border-[#F47624] disabled:bg-[#F5F5F5]"
                                />
                                <span className="self-end text-[11px] text-[#A6A6A6]">
                                    {reason.length}/{REASON_MAX}
                                </span>
                            </div>
                        )}

                        {error && (
                            <p
                                role="alert"
                                className="m-0 flex items-start gap-1.5 px-3 py-2 rounded-[6px] bg-[#fdf0ef] border border-[#F5C6C2] text-[12px] text-[#c0392b]"
                            >
                                <AlertCircle size={14} className="shrink-0 mt-[1px]" />
                                {error}
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 px-5 py-4 mt-1">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            autoFocus={!revoking}
                            className="h-[36px] px-4 rounded-[6px] bg-white border border-[#D9D9D9] text-[13px] font-medium text-[#4A4A4A] cursor-pointer transition-colors hover:border-[#B3B3B3] disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className={`flex items-center gap-1.5 h-[36px] px-4 rounded-[6px] border-none text-[13px] font-medium text-white cursor-pointer transition-colors disabled:opacity-70 disabled:cursor-wait ${
                                revoking ? "bg-[#c0392b] hover:bg-[#a93226]" : "bg-[#F47624] hover:bg-[#E36614]"
                            }`}
                        >
                            {submitting && <Loader2 size={14} className="animate-spin" />}
                            {revoking
                                ? submitting
                                    ? "Revoking…"
                                    : "Revoke"
                                : submitting
                                  ? "Restoring…"
                                  : "Restore"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
