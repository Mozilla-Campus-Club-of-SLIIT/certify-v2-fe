import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FilePlus2,
  Loader2,
  RotateCcw,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import authFetch from "../../lib/authFetch";
import { useAuth } from "../../lib/useAuth";
import RevokeCertificateModal, {
  type RevokeAction,
} from "../../components/RevokeCertificateModal";
import type { RevokeResult } from "../../lib/revokeCertificate";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;
const font = "font-['Poppins',system-ui,sans-serif]";

/** Row shape of GET /admin/certificates. */
interface Certificate {
  certificate_id: string;
  created_at?: string;
  template_id?: number;
  recipient_name?: string;
  recipient_email?: string;
  issuer_name?: string | null;
  revoked?: boolean | null;
  revoked_at?: string | null;
  revoked_by?: string | null;
  revoke_reason?: string | null;
}

interface Template {
  id: number;
  template_name?: string | null;
  event_name?: string | null;
}

type State =
  | { status: "loading" }
  | { status: "error"; code: number }
  | { status: "ready"; data: Certificate[] };

type Notice = { tone: "success" | "error"; text: string };

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function CertificateListPage() {
  const { promptSignIn } = useAuth();
  const [params, setParams] = useSearchParams();
  const templateFilter = params.get("template_id") ?? "";
  const emailFilter = params.get("recipient_email") ?? "";

  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [emailInput, setEmailInput] = useState(emailFilter);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<{ cert: Certificate; action: RevokeAction } | null>(
    null,
  );

  // Templates fill the filter dropdown and the template/event columns.
  // A failure here only leaves those blank, so it isn't shown as an error.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await authFetch(`${API}/admin/templates`);
        if (!res.ok) return;
        const body = (await res.json()) as { templates?: unknown };
        if (!cancelled && Array.isArray(body.templates)) setTemplates(body.templates as Template[]);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setState({ status: "loading" });
      const query = new URLSearchParams();
      if (templateFilter) query.set("template_id", templateFilter);
      if (emailFilter) query.set("recipient_email", emailFilter);
      const qs = query.toString();

      try {
        const res = await authFetch(`${API}/admin/certificates${qs ? `?${qs}` : ""}`);
        if (!res.ok) {
          if (!cancelled) setState({ status: "error", code: res.status });
          return;
        }
        const body = (await res.json()) as { certificates?: unknown };
        if (!Array.isArray(body.certificates)) throw new Error("No certificates list");
        const sorted = [...(body.certificates as Certificate[])].sort(
          (a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""),
        );
        if (!cancelled) setState({ status: "ready", data: sorted });
      } catch {
        if (!cancelled) setState({ status: "error", code: 0 });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [templateFilter, emailFilter, attempt]);

  // authFetch drops the token on 401, which sends ProtectedRoute back to its
  // sign-in gate; open the sign-in modal straight away as well.
  useEffect(() => {
    if (state.status === "error" && state.code === 401) promptSignIn();
  }, [state, promptSignIn]);

  const templateById = new Map(templates.map((t) => [t.id, t]));

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const updateRow = (id: string, patch: Partial<Certificate>) => {
    setState((s) =>
      s.status === "ready"
        ? {
            ...s,
            data: s.data.map((c) => (c.certificate_id === id ? { ...c, ...patch } : c)),
          }
        : s,
    );
  };

  const handleSuccess = (cert: Certificate, action: RevokeAction, result: RevokeResult) => {
    const revoked = action === "revoke";
    const returned = result.certificate;
    updateRow(cert.certificate_id, {
      revoked: returned?.revoked ?? revoked,
      revoked_at: returned ? returned.revoked_at : undefined,
      revoked_by: returned ? returned.revoked_by : undefined,
      revoke_reason: returned ? returned.revoke_reason : undefined,
    });
    setNotice({ tone: "success", text: result.message });
    setPending(null);
  };

  const handleNotFound = (cert: Certificate, message: string) => {
    setState((s) =>
      s.status === "ready"
        ? { ...s, data: s.data.filter((c) => c.certificate_id !== cert.certificate_id) }
        : s,
    );
    setNotice({ tone: "error", text: `${cert.certificate_id}: ${message}` });
    setPending(null);
  };

  const filtersActive = Boolean(templateFilter || emailFilter);

  return (
    <div className={`flex-1 bg-[#FAFAFA] px-3 sm:px-6 py-7.5 sm:py-[42px] ${font}`}>
      <div className="max-w-[1200px] mx-auto flex flex-col gap-5 sm:gap-7">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="m-0 font-semibold text-[24px] sm:text-[38px] leading-[1.2] text-black">
              Certificates
            </h1>
            {state.status === "ready" && (
              <p className="m-0 mt-1 text-[13px] sm:text-[14px] text-[#6D6D6D]">
                {state.data.length} certificate{state.data.length === 1 ? "" : "s"}
                {filtersActive ? " match the filters" : " issued"}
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
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <select
            aria-label="Filter by template"
            value={templateFilter}
            onChange={(e) => updateFilter("template_id", e.target.value)}
            className="h-[38px] px-3 rounded-[6px] border border-[#D9D9D9] bg-white text-[13px] text-[#1E1E1E] outline-none focus:border-[#F47624] sm:w-[240px]"
          >
            <option value="">All templates</option>
            {templates.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.template_name?.trim() || `Template #${t.id}`}
              </option>
            ))}
          </select>
          <form
            className="flex flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              updateFilter("recipient_email", emailInput.trim());
            }}
          >
            <input
              type="email"
              aria-label="Filter by recipient email"
              placeholder="Recipient email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="flex-1 min-w-0 h-[38px] px-3 rounded-[6px] border border-[#D9D9D9] bg-white text-[13px] text-[#1E1E1E] outline-none focus:border-[#F47624]"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 h-[38px] px-4 rounded-[6px] border-none bg-[#F47624] text-white text-[13px] font-medium cursor-pointer transition-colors hover:bg-[#E36614]"
            >
              <Search size={14} /> Search
            </button>
            {filtersActive && (
              <button
                type="button"
                onClick={() => {
                  setEmailInput("");
                  setParams(new URLSearchParams(), { replace: true });
                }}
                className="h-[38px] px-3 rounded-[6px] border border-[#D9D9D9] bg-white text-[13px] text-[#4A4A4A] cursor-pointer hover:border-[#B3B3B3]"
              >
                Clear
              </button>
            )}
          </form>
        </div>

        {notice && (
          <div
            role="status"
            className={`flex items-start gap-2 px-4 py-2.5 rounded-[8px] text-[13px] border ${
              notice.tone === "success"
                ? "bg-[#EEF8F0] border-[#BFE3C7] text-[#1E7B34]"
                : "bg-[#fdf0ef] border-[#F5C6C2] text-[#c0392b]"
            }`}
          >
            {notice.tone === "success" ? (
              <CheckCircle2 size={16} className="shrink-0 mt-[1px]" />
            ) : (
              <AlertCircle size={16} className="shrink-0 mt-[1px]" />
            )}
            <span className="flex-1 break-words">{notice.text}</span>
            <button
              onClick={() => setNotice(null)}
              aria-label="Dismiss"
              className="shrink-0 p-0 bg-transparent border-none text-current opacity-70 cursor-pointer hover:opacity-100"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {state.status === "loading" && (
          <div className="flex justify-center py-16">
            <Loader2 aria-label="Loading" className="w-7 h-7 animate-spin text-[#F47624]" />
          </div>
        )}

        {state.status === "error" && (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex items-center gap-1.5 text-[14px] text-[#c0392b]">
              <AlertCircle size={16} />
              {state.code === 401
                ? "Your session has expired. Sign in again to continue."
                : state.code === 403
                  ? "Your account isn't allowed to view certificates."
                  : "Couldn't load certificates."}
            </span>
            {state.code === 401 ? (
              <button
                onClick={promptSignIn}
                className="p-0 bg-transparent border-none text-[13px] font-medium text-[#F47624] cursor-pointer hover:opacity-75"
              >
                Sign in
              </button>
            ) : state.code !== 403 ? (
              <button
                onClick={() => setAttempt((n) => n + 1)}
                className="flex items-center gap-1 p-0 bg-transparent border-none text-[13px] font-medium text-[#F47624] cursor-pointer hover:opacity-75"
              >
                <RotateCw size={13} /> Retry
              </button>
            ) : null}
          </div>
        )}

        {state.status === "ready" && state.data.length === 0 && (
          <div className="bg-white rounded-[12px] p-8 text-center shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
            <p className="m-0 text-[14px] text-[#6D6D6D]">
              {filtersActive
                ? "No certificates match these filters."
                : "No certificates have been issued yet."}
            </p>
          </div>
        )}

        {state.status === "ready" && state.data.length > 0 && (
          <div className="bg-white rounded-[12px] shadow-[0_4px_12px_rgba(0,0,0,0.08)] overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#F0F0F0] text-[11px] uppercase tracking-[0.04em] text-[#8C8C8C]">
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
                {state.data.map((cert) => {
                  const template =
                    cert.template_id != null ? templateById.get(cert.template_id) : undefined;
                  return (
                    <tr key={cert.certificate_id} className="hover:bg-[#FFF8F3] transition-colors">
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1.5">
                          <Link
                            to={`/certificates/${encodeURIComponent(cert.certificate_id)}`}
                            title={cert.certificate_id}
                            className="font-mono text-[12px] text-[#1E1E1E] no-underline hover:text-[#F47624] max-w-[140px] truncate"
                          >
                            {cert.certificate_id}
                          </Link>
                          <CopyButton value={cert.certificate_id} />
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#1E1E1E]">{cert.recipient_name || "—"}</td>
                      <td className="px-4 py-3 text-[#6D6D6D] break-all">
                        {cert.recipient_email || "—"}
                      </td>
                      <td className="px-4 py-3 text-[#1E1E1E]">
                        {template?.template_name?.trim() ||
                          (cert.template_id != null ? `#${cert.template_id}` : "—")}
                      </td>
                      <td className="px-4 py-3 text-[#6D6D6D]">{template?.event_name || "—"}</td>
                      <td className="px-4 py-3 text-[#6D6D6D] whitespace-nowrap">
                        {formatDate(cert.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge cert={cert} />
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex items-center justify-end gap-2">
                          <Link
                            to={`/certificates/${encodeURIComponent(cert.certificate_id)}`}
                            className="flex items-center gap-1 text-[12px] text-[#6D6D6D] no-underline hover:text-[#F47624]"
                          >
                            View <ExternalLink size={12} />
                          </Link>
                          {cert.revoked ? (
                            <button
                              onClick={() => setPending({ cert, action: "restore" })}
                              className="flex items-center gap-1 h-[28px] px-2.5 rounded-[6px] border border-[#F47624] bg-white text-[12px] font-medium text-[#F47624] cursor-pointer transition-colors hover:bg-[#FFF8F3]"
                            >
                              <RotateCcw size={12} /> Restore
                            </button>
                          ) : (
                            <button
                              onClick={() => setPending({ cert, action: "revoke" })}
                              className="flex items-center gap-1 h-[28px] px-2.5 rounded-[6px] border border-[#E8B4AE] bg-white text-[12px] font-medium text-[#c0392b] cursor-pointer transition-colors hover:bg-[#fdf0ef]"
                            >
                              <Ban size={12} /> Revoke
                            </button>
                          )}
                        </span>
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
          key={`${pending.cert.certificate_id}-${pending.action}`}
          certificateId={pending.cert.certificate_id}
          recipientName={pending.cert.recipient_name}
          action={pending.action}
          onClose={() => setPending(null)}
          onSuccess={(result) => handleSuccess(pending.cert, pending.action, result)}
          onNotFound={(message) => handleNotFound(pending.cert, message)}
        />
      )}
    </div>
  );
}

function StatusBadge({ cert }: Readonly<{ cert: Certificate }>) {
  if (!cert.revoked) {
    return (
      <span className="inline-block px-2 py-[2px] rounded-full bg-[#EEF8F0] text-[#1E7B34] text-[11px] font-semibold">
        Active
      </span>
    );
  }
  const details = [
    cert.revoked_at && `Revoked ${formatDate(cert.revoked_at)}`,
    cert.revoked_by && `by ${cert.revoked_by}`,
    cert.revoke_reason && `Reason: ${cert.revoke_reason}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <span
      title={details || undefined}
      className="inline-block px-2 py-[2px] rounded-full bg-[#fdf0ef] text-[#c0392b] text-[11px] font-semibold cursor-default"
    >
      Revoked
    </span>
  );
}

function CopyButton({ value }: Readonly<{ value: string }>) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <button
      type="button"
      aria-label={copied ? "Copied" : "Copy certificate ID"}
      title={copied ? "Copied" : "Copy ID"}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => setCopied(true));
      }}
      className="shrink-0 p-0.5 bg-transparent border-none rounded text-[#A6A6A6] cursor-pointer hover:text-[#F47624]"
    >
      {copied ? <Check size={13} className="text-[#1E7B34]" /> : <Copy size={13} />}
    </button>
  );
}
