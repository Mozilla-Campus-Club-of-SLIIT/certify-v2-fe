import { BadgeCheck, Ban } from "lucide-react";
import type { CertificateVerification } from "../lib/certificateVerification";

/** Formats an ISO date/datetime for display; returns the raw string if it can't be parsed. */
function formatDate(value: string | null, withTime = false): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

function DetailRow({ label, value }: Readonly<{ label: string; value: string | null }>) {
  return (
    <div className="flex flex-col sm:flex-row sm:gap-3 py-2 border-b border-[#F0F0F0] last:border-b-0">
      <dt className="sm:w-[150px] shrink-0 text-[12px] sm:text-[13px] text-[#8C8C8C]">{label}</dt>
      <dd className="m-0 text-[13px] sm:text-[14px] text-[#1a1a1a] break-words">{value || "—"}</dd>
    </div>
  );
}

function CertificateVerificationPanel({
  certificate,
}: Readonly<{ certificate: CertificateVerification }>) {
  const { revoked } = certificate;
  const courseOrEvent = certificate.course_name || certificate.event_name;

  return (
    <div
      id="certificate-verification-panel"
      className="w-full bg-white rounded-[10px] shadow-[0_4px_12px_rgba(0,0,0,0.08)] px-4 sm:px-6 py-4 sm:py-5"
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="m-0 text-[15px] sm:text-[18px] font-semibold text-black">
          Verification details
        </h2>
        {revoked ? (
          <span
            id="certificate-status-badge"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDF0EF] border border-[#F5C6C2] text-[#C0392B] text-[12px] sm:text-[13px] font-semibold"
          >
            <Ban size={14} /> Revoked
          </span>
        ) : (
          <span
            id="certificate-status-badge"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF8F0] border border-[#BFE3C7] text-[#1E7B34] text-[12px] sm:text-[13px] font-semibold"
          >
            <BadgeCheck size={14} /> Valid
          </span>
        )}
      </div>

      <dl className="m-0">
        <DetailRow label="Certificate ID" value={certificate.certificate_id} />
        <DetailRow label="Recipient" value={certificate.recipient_name} />
        <DetailRow
          label={certificate.course_name ? "Course" : "Event"}
          value={courseOrEvent}
        />
        <DetailRow label="Event date" value={formatDate(certificate.event_date)} />
        <DetailRow label="Issued by" value={certificate.issuer_name} />
      </dl>

      {revoked && (
        <div
          role="alert"
          className="mt-4 px-4 py-3 rounded-[6px] bg-[#FDF0EF] border border-[#F5C6C2] text-[#C0392B] text-[13px]"
        >
          <p className="m-0 font-semibold">This certificate has been revoked and is no longer valid.</p>
          {certificate.revoked_at && (
            <p className="m-0 mt-1">Revoked on {formatDate(certificate.revoked_at, true)}</p>
          )}
          {certificate.revoke_reason && (
            <p className="m-0 mt-1 break-words">Reason: {certificate.revoke_reason}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default CertificateVerificationPanel;