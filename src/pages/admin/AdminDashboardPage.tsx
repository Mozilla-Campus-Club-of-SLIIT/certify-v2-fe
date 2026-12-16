import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  AlertCircle,
  ArrowRight,
  FilePlus2,
  FileText,
  FileSpreadsheet,
  ImagePlus,
  LayoutGrid,
  Loader2,
  RotateCw,
  Upload,
} from "lucide-react";
import authFetch from "../../lib/authFetch";
import { displayName } from "../../lib/auth";
import { useAuth } from "../../lib/useAuth";

const API = import.meta.env.VITE_PUBLIC_BACKEND_API;

/** Page size of GET /admin/badges. Its `total` is the length of this page, not the overall count. */
const BADGE_PAGE_LIMIT = 50;
const RECENT_LIMIT = 8;

interface Certificate {
  certificate_id: string;
  created_at: string;
  template_id: number;
  recipient_name: string;
  recipient_email: string;
  revoked?: boolean;
}

interface Badge {
  badge_id: string;
  created_at: string;
  template_id: number;
  recipient_name: string;
  recipient_email: string;
}

interface Template {
  id: number;
  template_name?: string;
}

type Resource<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: T };

/**
 * Loads one admin list endpoint. Each resource has its own state so a
 * failing request only affects the tiles that depend on it.
 */
function useAdminList<T>(path: string, key: string): [Resource<T[]>, () => void] {
  const [state, setState] = useState<Resource<T[]>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setState({ status: "loading" });
      try {
        const res = await authFetch(`${API}${path}`);
        if (!res.ok) throw new Error(`${path} returned ${res.status}`);
        const body = (await res.json()) as Record<string, unknown>;
        const list = body[key];
        if (!Array.isArray(list)) throw new Error(`${path} has no "${key}" list`);
        if (!cancelled) setState({ status: "ready", data: list as T[] });
      } catch {
        if (!cancelled) setState({ status: "error" });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [path, key, attempt]);

  return [state, () => setAttempt((n) => n + 1)];
}

const QUICK_ACTIONS = [
  {
    to: "/admin/certificates",
    label: "Issued Certificates",
    description: "Search, revoke or restore certificates.",
    icon: FileText,
  },
  {
    to: "/admin/certificates/new",
    label: "Issue Certificate",
    description: "Generate a certificate for a recipient.",
    icon: FilePlus2,
  },
  {
    to: "/admin/certificates/bulk",
    label: "Bulk Issue Certificates",
    description: "Issue certificates to many recipients from a CSV.",
    icon: FileSpreadsheet,
  },
  {
    to: "/admin/badges/new",
    label: "Issue Badge",
    description: "Award a digital badge to a recipient.",
    icon: Award,
  },
  {
    to: "/admin/templates/new",
    label: "Upload Certificate Template",
    description: "Add a new certificate design.",
    icon: Upload,
  },
  {
    to: "/admin/badges/templates/new",
    label: "Upload Badge Template",
    description: "Add a new badge design.",
    icon: ImagePlus,
  },
  {
    to: "/admin/templates",
    label: "Certificate Templates",
    description: "Browse uploaded certificate designs.",
    icon: LayoutGrid,
  },
  {
    to: "/admin/badges/templates",
    label: "Badge Templates",
    description: "Browse uploaded badge designs.",
    icon: LayoutGrid,
  },
  // TODO: add the badge list (#38) page here once that route exists.
];

const font = "font-['Poppins',system-ui,sans-serif]";

export default function AdminDashboardPage() {
  const { user } = useAuth();

  const [certificates, retryCertificates] = useAdminList<Certificate>(
    "/admin/certificates",
    "certificates",
  );
  const [templates, retryTemplates] = useAdminList<Template>("/admin/templates", "templates");
  const [badgeTemplates, retryBadgeTemplates] = useAdminList<Template>(
    "/admin/badge-templates",
    "badge_templates",
  );
  const [badges, retryBadges] = useAdminList<Badge>(
    `/admin/badges?limit=${BADGE_PAGE_LIMIT}&offset=0`,
    "badges",
  );

  return (
    <div className={`flex-1 bg-[#FAFAFA] px-3 sm:px-6 py-7.5 sm:py-[42px] ${font}`}>
      <div className="max-w-[1100px] mx-auto flex flex-col gap-7 sm:gap-9">
        <header>
          <h1 className="m-0 font-semibold text-[24px] sm:text-[38px] leading-[1.2] text-black">
            Admin Dashboard
          </h1>
          <p className="m-0 mt-1 text-[13px] sm:text-[14px] text-[#6D6D6D]">
            Welcome back, {displayName(user)}.
          </p>
        </header>

        {/* Overview stats */}
        <Section title="Overview">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            <StatTile
              label="Certificates issued"
              resource={certificates}
              value={(list) => list.length}
              onRetry={retryCertificates}
            />
            <StatTile
              label="Revoked certificates"
              resource={certificates}
              value={(list) => list.filter((c) => c.revoked).length}
              onRetry={retryCertificates}
            />
            <StatTile
              label="Badges issued"
              resource={badges}
              value={(list) =>
                list.length >= BADGE_PAGE_LIMIT ? `${BADGE_PAGE_LIMIT}+` : list.length
              }
              onRetry={retryBadges}
            />
            <StatTile
              label="Certificate templates"
              resource={templates}
              value={(list) => list.length}
              onRetry={retryTemplates}
            />
            <StatTile
              label="Badge templates"
              resource={badgeTemplates}
              value={(list) => list.length}
              onRetry={retryBadgeTemplates}
            />
          </div>
        </Section>

        {/* Quick actions */}
        <Section title="Quick actions">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {QUICK_ACTIONS.map(({ to, label, description, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="group flex sm:flex-col items-center sm:items-start gap-3 bg-white rounded-[12px] p-4 sm:p-5 no-underline shadow-[0_4px_12px_rgba(0,0,0,0.08)] border border-transparent transition-all duration-200 hover:border-[#F47624] hover:-translate-y-[1px]"
              >
                <span className="flex items-center justify-center shrink-0 w-10 h-10 rounded-full bg-[rgba(244,118,36,0.1)] text-[#F47624]">
                  <Icon size={20} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1 font-semibold text-[14px] text-[#0F172A] group-hover:text-[#F47624] transition-colors">
                    {label}
                    <ArrowRight
                      size={14}
                      className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all"
                    />
                  </span>
                  <span className="block mt-0.5 text-[12px] text-[#6D6D6D]">{description}</span>
                </span>
              </Link>
            ))}
          </div>
        </Section>

        {/* Recent activity */}
        <Section title="Recent activity">
          <RecentActivity
            certificates={certificates}
            badges={badges}
            templates={templates}
            badgeTemplates={badgeTemplates}
          />
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section>
      <h2 className="m-0 mb-3 sm:mb-4 font-semibold text-[16px] sm:text-[18px] text-[#0F172A]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function StatTile<T>({
  label,
  resource,
  value,
  onRetry,
}: Readonly<{
  label: string;
  resource: Resource<T[]>;
  value: (list: T[]) => number | string;
  onRetry: () => void;
}>) {
  return (
    <div className="bg-white rounded-[12px] p-4 sm:p-5 shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col gap-1 min-h-[96px]">
      <span className="text-[12px] text-[#6D6D6D] leading-snug">{label}</span>
      {resource.status === "loading" && (
        <Loader2
          aria-label="Loading"
          className="w-5 h-5 mt-2 animate-spin text-[#F47624]"
        />
      )}
      {resource.status === "error" && (
        <div className="flex flex-col items-start gap-1 mt-1">
          <span className="flex items-center gap-1 text-[12px] text-[#c0392b]">
            <AlertCircle size={13} /> Couldn't load
          </span>
          <button
            onClick={onRetry}
            className="flex items-center gap-1 p-0 bg-transparent border-none text-[12px] font-medium text-[#F47624] cursor-pointer hover:opacity-75"
          >
            <RotateCw size={12} /> Retry
          </button>
        </div>
      )}
      {resource.status === "ready" && (
        <span className="text-[26px] sm:text-[30px] font-semibold text-[#0F172A] leading-none mt-1">
          {value(resource.data)}
        </span>
      )}
    </div>
  );
}

interface ActivityItem {
  kind: "certificate" | "badge";
  id: string;
  recipient: string;
  email: string;
  template?: string;
  createdAt: string;
  revoked?: boolean;
}

function templateNames(resource: Resource<Template[]>): Map<number, string> {
  const map = new Map<number, string>();
  if (resource.status === "ready") {
    for (const t of resource.data) if (t.template_name) map.set(t.id, t.template_name);
  }
  return map;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function RecentActivity({
  certificates,
  badges,
  templates,
  badgeTemplates,
}: Readonly<{
  certificates: Resource<Certificate[]>;
  badges: Resource<Badge[]>;
  templates: Resource<Template[]>;
  badgeTemplates: Resource<Template[]>;
}>) {
  const certNames = templateNames(templates);
  const badgeNames = templateNames(badgeTemplates);

  const items: ActivityItem[] = [];
  if (certificates.status === "ready") {
    for (const c of certificates.data) {
      items.push({
        kind: "certificate",
        id: c.certificate_id,
        recipient: c.recipient_name,
        email: c.recipient_email,
        template: certNames.get(c.template_id),
        createdAt: c.created_at,
        revoked: c.revoked,
      });
    }
  }
  if (badges.status === "ready") {
    for (const b of badges.data) {
      items.push({
        kind: "badge",
        id: b.badge_id,
        recipient: b.recipient_name,
        email: b.recipient_email,
        template: badgeNames.get(b.template_id),
        createdAt: b.created_at,
      });
    }
  }
  items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const recent = items.slice(0, RECENT_LIMIT);

  const loading = certificates.status === "loading" || badges.status === "loading";
  const failed = [
    certificates.status === "error" && "certificates",
    badges.status === "error" && "badges",
  ].filter(Boolean);

  return (
    <div className="bg-white rounded-[12px] shadow-[0_4px_12px_rgba(0,0,0,0.08)] overflow-hidden">
      {failed.length > 0 && (
        <p className="m-0 px-4 sm:px-5 py-2.5 bg-[#fdf0ef] text-[#c0392b] text-[12px] flex items-center gap-1.5">
          <AlertCircle size={13} className="shrink-0" />
          Couldn't load recent {failed.join(" and ")}.
        </p>
      )}

      {loading && recent.length === 0 && (
        <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[#6D6D6D]">
          <Loader2 className="w-4 h-4 animate-spin text-[#F47624]" /> Loading activity…
        </div>
      )}

      {!loading && recent.length === 0 && failed.length < 2 && (
        <p className="m-0 py-10 text-center text-[13px] text-[#6D6D6D]">
          Nothing issued yet. Use a quick action above to get started.
        </p>
      )}

      {recent.length > 0 && (
        <ul className="m-0 p-0 list-none divide-y divide-[#F0F0F0]">
          {recent.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <Link
                to={
                  item.kind === "certificate"
                    ? `/certificates/${encodeURIComponent(item.id)}`
                    : "/badges/verify"
                }
                state={item.kind === "badge" ? { badgeId: item.id } : undefined}
                className="flex items-center gap-3 px-4 sm:px-5 py-3 no-underline transition-colors hover:bg-[#FFF8F3]"
              >
                <span className="flex items-center justify-center shrink-0 w-8 h-8 rounded-full bg-[rgba(244,118,36,0.1)] text-[#F47624]">
                  {item.kind === "certificate" ? <FilePlus2 size={15} /> : <Award size={15} />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2 text-[13px] font-medium text-[#0F172A]">
                    <span className="truncate">{item.recipient}</span>
                    {item.revoked && (
                      <span className="shrink-0 px-1.5 py-[1px] rounded-full bg-[#fdf0ef] text-[#c0392b] text-[10px] font-semibold uppercase tracking-[0.04em]">
                        Revoked
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-[11px] sm:text-[12px] text-[#8C8C8C]">
                    {item.kind === "certificate" ? "Certificate" : "Badge"}
                    {item.template ? ` · ${item.template}` : ""}
                    <span className="hidden sm:inline"> · {item.email}</span>
                  </span>
                </span>
                <span className="shrink-0 text-[11px] sm:text-[12px] text-[#8C8C8C]">
                  {formatDate(item.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
