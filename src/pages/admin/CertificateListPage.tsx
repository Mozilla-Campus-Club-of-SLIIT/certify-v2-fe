import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FilePlus2,
  Loader2,
  RotateCcw,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import RevokeCertificateModal, { type RevokeAction } from "../../components/RevokeCertificateModal";
import {
  AdminRequestError,
  fetchAdminCertificates,
  fetchAdminTemplates,
  setCertificateRevoked,
  type AdminCertificate,
  type AdminTemplate,
} from "../../lib/adminCertificates";
import { useAuth } from "../../lib/useAuth";

const font = "font-['Poppins',system-ui,sans-serif]";
const inputClass =
  "h-[34px] bg-white rounded-[6px] border border-[#E0E0E0] px-3 text-[12px] text-[#1E1E1E] outline-none placeholder:text-[#A6A6A6] focus:ring-2 focus:ring-[#F47624] focus:border-transparent";

type ListState =
  | { status: "loading" }
  | { status: "error"; message: string; httpStatus?: number }
  | { status: "ready"; data: AdminCertificate[] };

/** The list result plus the request it answers, so a stale result reads as loading. */
type KeyedList = ListState & { key: string };

type Banner = { kind: "success" | "error"; text: string } | null;

function formatDate(value?: string | null, withTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export default function CertificateListPage() {
  const { promptSignIn } = useAuth();
  // Held in a ref so a change of auth state doesn't refetch the list.
  const promptSignInRef = useRef(promptSignIn);
  useEffect(() => {
    promptSignInRef.current = promptSignIn;
  }, [promptSignIn]);
  const [searchParams, setSearchParams] = useSearchParams();
  const templateId = searchParams.get("template_id") ?? "";
  const recipientEmail = searchParams.get("recipient_email") ?? "";

  const [emailDraft, setEmailDraft] = useState(recipientEmail);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${templateId}|${recipientEmail}|${attempt}`;
  const [result, setResult] = useState<KeyedList>({ status: "loading", key: "" });
  const list: ListState = result.key === requestKey ? result : { status: "loading" };
  const [templates, setTemplates] = useState<AdminTemplate[]>([]);
  const [templatesFailed, setTemplatesFailed] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);
  const [pending, setPending] = useState<{ action: RevokeAction; certificate: AdminCertificate } | null>(
    null,
  );

  // Keep the email box in step with the URL (back/forward, "Clear").
  const [syncedEmail, setSyncedEmail] = useState(recipientEmail);
  if (syncedEmail !== recipientEmail) {
    setSyncedEmail(recipientEmail);
    setEmailDraft(recipientEmail);
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminTemplates(controller.signal)
      .then((data) => setTemplates(data))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setTemplatesFailed(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const key = `${templateId}|${recipientEmail}|${attempt}`;
    fetchAdminCertificates({ templateId, recipientEmail }, controller.signal)
      .then((data) => {
        const sorted = [...data].sort((a, b) =>
          (b.created_at ?? "").localeCompare(a.created_at ?? ""),
        );
        setResult({ status: "ready", data: sorted, key });
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        const httpStatus = err instanceof AdminRequestError ? err.status : undefined;
        if (httpStatus === 401) promptSignInRef.current();
        setResult({
          status: "error",
          key,
          httpStatus,
          message: err instanceof Error ? err.message : "Couldn't load certificates.",
        });
      });
    return () => controller.abort();
  }, [templateId, recipientEmail, attempt]);

  const templateById = useMemo(() => {
    const map = new Map<number, AdminTemplate>();
    for (const t of templates) map.set(t.id, t);
    return map;
  }, [templates]);

  const updateFilters = (next: { template_id?: string; recipient_email?: string }) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    setSearchParams(params, { replace: true });
  };

  const hasFilters = Boolean(templateId || recipientEmail);

  const confirmPending = async (reason: string) => {
    if (!pending) return;
    const { action, certificate } = pending;
    const revoking = action === "revoke";
    try {
      const result = await setCertificateRevoked(certificate.certificate_id, revoking, reason);
      setResult((prev) => {
        if (prev.status !== "ready") return prev;
        return {
          ...prev,
          data: prev.data.map((c) =>
            c.certificate_id === certificate.certificate_id
              ? {
                  ...c,
                  ...(result.certificate ?? {}),
                  revoked: revoking,
                  ...(revoking ? {} : { revoked_at: null, revoked_by: null, revoke_reason: null }),
                }
              : c,
          ),
        };
      });
      setBanner({ kind: "success", text: result.message });
      setPending(null);
    } catch (err) {
      if (err instanceof AdminRequestError && err.status === 404) {
        setResult((prev) =>
          prev.status === "ready"
            ? { ...prev, data: prev.data.filter((c) => c.certificate_id !== certificate.certificate_id) }
            : prev,
        );
        setBanner({ kind: "error", text: err.message });
        setPending(null);
        return;
      }
      if (err instanceof AdminRequestError && err.status === 401) {
        setPending(null);
        promptSignIn();
        return;
      }
      throw err; // shown inside the dialog
    }
  };

  return (
    <div className={`flex-1 bg-[#FAFAFA] px-3 sm:px-6 py-7.5 sm:py-[42px] ${font}`}>
      <div className="max-w-[1200px] mx-auto flex flex-col gap-5 sm:gap-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="m-0 font-semibold text-[24px] sm:text-[38px] leading-[1.2] text-black">
              Issued Certificates
            </h1>
            {list.status === "ready" && (
              <p className="m-0 mt-1 text-[13px] sm:text-[14px] text-[#6D6D6D]">
                {list.data.length} certificate{list.data.length === 1 ? "" : "s"}
                {hasFilters ? " match these filters" : ""}
              </p>
            )}
          </div>
          <Link
            to="/admin/certificates/new"
            className="self-start sm:self-auto flex items-center gap-2 px-4 py-2 rounded-[6px] bg-[#F47624] text-white text-[13px] font-medium no-underline shadow-[0_2px_10px_rgba(244,118,36,0.3)] transition-colors hover:bg-[#E36614]"
          >
            <FilePlus2 size={15} /> Issue certificate
          </Link>
        </header>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-white rounded-[12px] p-3 sm:p-4 shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
          <label className="flex flex-col gap-1 sm:w-[240px]">
            <span className="text-[12px] font-medium text-[#1E1E1E]">Template</span>
            <select
              id="certificate-template-filter"
              value={templateId}
              onChange={(e) => updateFilters({ template_id: e.target.value })}
              className={inputClass}
            >
              <option value="">All templates</option>
              {templates.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.template_name?.trim() || `Template #${t.id}`}
                </option>
              ))}
              {templateId && !templateById.has(Number(templateId)) && (
                <option value={templateId}>Template #{templateId}</option>
              )}
            </select>
            {templatesFailed && (
              <span className="text-[11px] text-[#c0392b]">Couldn't load template names.</span>
            )}
          </label>

          <form
            className="flex flex-col gap-1 flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              updateFilters({ recipient_email: emailDraft.trim() });
            }}
          >
            <label htmlFor="certificate-email-filter" className="text-[12px] font-medium text-[#1E1E1E]">
              Recipient email
            </label>
            <div className="flex gap-2">
              <input
                id="certificate-email-filter"
                type="email"
                value={emailDraft}
                onChange={(e) => setEmailDraft(e.target.value)}
                placeholder="name@example.com"
                className={`${inputClass} flex-1 min-w-0`}
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 h-[34px] px-3 rounded-[6px] border-none bg-[#F47624] text-white text-[12px] font-medium cursor-pointer hover:bg-[#E36614]"
              >
                <Search size={14} /> Search
              </button>
            </div>
          </form>

          {hasFilters && (
            <button
              type="button"
              onClick={() => updateFilters({ template_id: "", recipient_email: "" })}
              className="self-start sm:self-auto h-[34px] px-2 bg-transparent border-none text-[12px] font-medium text-[#6D6D6D] cursor-pointer hover:text-[#F47624]"
            >
              Clear filters
            </button>
          )}
        </div>

        {banner && (
          <div
            role={banner.kind === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 px-3 py-2.5 rounded-[8px] text-[13px] border ${
              banner.kind === "success"
                ? "bg-[#EEF8F0] border-[#BFE3C7] text-[#1E7B34]"
                : "bg-[#fdf0ef] border-[#f5c6c2] text-[#c0392b]"
            }`}
          >
            {banner.kind === "success" ? (
              <CheckCircle2 size={16} className="shrink-0 mt-[1px]" />
            ) : (
              <AlertCircle size={16} className="shrink-0 mt-[1px]" />
            )}
            <span className="flex-1">{banner.text}</span>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setBanner(null)}
              className="p-0 bg-transparent border-none text-current cursor-pointer opacity-70 hover:opacity-100"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {list.status === "loading" && (
          <div className="flex justify-center py-16">
            <Loader2 aria-label="Loading" className="w-7 h-7 animate-spin text-[#F47624]" />
          </div>
        )}

        {list.status === "error" && (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex items-center gap-1.5 text-[14px] text-[#c0392b]">
              <AlertCircle size={16} /> {list.message}
            </span>
            {list.httpStatus === 401 ? (
              <button
                onClick={promptSignIn}
                className="p-0 bg-transparent border-none text-[13px] font-medium text-[#F47624] cursor-pointer hover:opacity-75"
              >
                Sign in
              </button>
            ) : (
              list.httpStatus !== 403 && (
                <button
                  onClick={() => setAttempt((n) => n + 1)}
                  className="flex items-center gap-1 p-0 bg-transparent border-none text-[13px] font-medium text-[#F47624] cursor-pointer hover:opacity-75"
                >
                  <RotateCw size={13} /> Retry
                </button>
              )
            )}
          </div>
        )}

        {list.status === "ready" && list.data.length === 0 && (
          <div className="bg-white rounded-[12px] p-8 text-center shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
            <p className="m-0 text-[14px] text-[#6D6D6D]">
              {hasFilters ? "No certificates match these filters." : "No certificates have been issued yet."}
            </p>
          </div>
        )}

        {list.status === "ready" && list.data.length > 0 && (
          <div className="bg-white rounded-[12px] shadow-[0_4px_12px_rgba(0,0,0,0.08)] overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="bg-[#FAFAFA] text-[#6D6D6D] text-[11px] uppercase tracking-[0.04em]">
                  <th className="px-4 py-3 font-semibold">Certificate ID</th>
                  <th className="px-4 py-3 font-semibold">Recipient</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Template</th>
                  <th className="px-4 py-3 font-semibold">Event</th>
                  <th className="px-4 py-3 font-semibold">Issued</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {list.data.map((c) => {
                  const template = templateById.get(c.template_id);
                  return (
                    <tr key={c.certificate_id} className="text-[#1E1E1E] hover:bg-[#FFFBF8]">
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1.5">
                          <Link
                            to={`/certificates/${encodeURIComponent(c.certificate_id)}`}
                            className="font-mono text-[12px] text-[#F47624] no-underline hover:underline break-all"
                          >
                            {c.certificate_id}
                          </Link>
                          <CopyButton value={c.certificate_id} />
                        </span>
                      </td>
                      <td className="px-4 py-3">{c.recipient_name}</td>
                      <td className="px-4 py-3 text-[#6D6D6D] break-all">{c.recipient_email}</td>
                      <td className="px-4 py-3">
                        {template?.template_name?.trim() || `#${c.template_id}`}
                      </td>
                      <td className="px-4 py-3">{c.event_name || template?.event_name || "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDate(c.created_at)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge certificate={c} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {c.revoked ? (
                          <button
                            type="button"
                            onClick={() => setPending({ action: "restore", certificate: c })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#BFE3C7] bg-white text-[12px] font-medium text-[#1E7B34] cursor-pointer hover:bg-[#EEF8F0]"
                          >
                            <RotateCcw size={13} /> Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPending({ action: "revoke", certificate: c })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#f5c6c2] bg-white text-[12px] font-medium text-[#c0392b] cursor-pointer hover:bg-[#fdf0ef]"
                          >
                            <Ban size={13} /> Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pending && (
        <RevokeCertificateModal
          action={pending.action}
          certificateId={pending.certificate.certificate_id}
          recipientName={pending.certificate.recipient_name}
          onConfirm={confirmPending}
          onClose={() => setPending(null)}
        />
      )}
    </div>
  );
}

function StatusBadge({ certificate }: Readonly<{ certificate: AdminCertificate }>) {
  if (!certificate.revoked) {
    return (
      <span className="inline-flex items-center px-2 py-[2px] rounded-full bg-[#EEF8F0] text-[#1E7B34] text-[11px] font-semibold">
        Active
      </span>
    );
  }
  const details = [
    certificate.revoked_at && `Revoked ${formatDate(certificate.revoked_at, true)}`,
    certificate.revoked_by && `by ${certificate.revoked_by}`,
    certificate.revoke_reason && `Reason: ${certificate.revoke_reason}`,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <span
      title={details || undefined}
      className="inline-flex items-center px-2 py-[2px] rounded-full bg-[#fdf0ef] text-[#c0392b] text-[11px] font-semibold cursor-default"
    >
      Revoked
    </span>
  );
}

function CopyButton({ value }: Readonly<{ value: string }>) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      aria-label={copied ? "Copied" : "Copy certificate ID"}
      title={copied ? "Copied" : "Copy ID"}
      onClick={() => {
        navigator.clipboard
          ?.writeText(value)
          .then(() => setCopied(true))
          .catch(() => undefined);
      }}
      className="p-0.5 bg-transparent border-none text-[#A6A6A6] cursor-pointer hover:text-[#F47624]"
    >
      {copied ? <Check size={13} className="text-[#1E7B34]" /> : <Copy size={13} />}
    </button>
  );
}
