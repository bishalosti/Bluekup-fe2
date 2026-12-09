/**
 * Dev-only in-memory backend for preview mode (VITE_AUTH_MODE=preview).
 * Lets every screen be exercised per role without a real API. It follows the SRS shapes and
 * the role scoping the API applies. Never bundled in production: it is loaded with a dynamic
 * import behind `env.previewMode`, which is false outside `import.meta.env.DEV`.
 */
import { ApiError } from "@/api/client";
import type {
  Agency,
  Company,
  CvTemplate,
  Manpower,
  User,
  ApplicantDemand,
  ApplicantDetail,
  ApplicantDemandStatus,
  Demand,
  DemandPosition,
  StatusHistoryEntry,
} from "@/api/types";
import { useSession } from "@/auth/session";

type Q = Record<string, unknown> | undefined;

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysFrom = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
const uid = () => crypto.randomUUID();

/* ---------- Seed ---------- */

const AGENCIES: Agency[] = [
  { agency_id: "preview-agency", name: "Kathmandu Recruiters", country: "NP", email: "ops@ktmrecruiters.example", phone: "+9779801234567", address: "Baneshwor, Kathmandu", description: "Main intake office." },
  { agency_id: "agency-pokhara", name: "Pokhara Manpower", country: "NP", email: "info@pokharamp.example", phone: "+9779856012345" },
  { agency_id: "agency-delhi", name: "Delhi Overseas", country: "IN", email: "hello@delhioverseas.example", phone: "+919811122233", website: "https://delhioverseas.example" },
];
const POSITIONS = [
  { id: "pos-electrician", label: "Electrician" },
  { id: "pos-driver", label: "Heavy Driver" },
  { id: "pos-welder", label: "Welder" },
  { id: "pos-cleaner", label: "Cleaner" },
  { id: "pos-mason", label: "Mason" },
];
const COMPANIES: (Company & { industry?: string | null })[] = [
  { company_id: "preview-company", name: "Gulf Build LLC", country: "AE", email: "hr@gulfbuild.example", phone: "+97145551234", industry: "Construction", address: "Dubai Marina, Dubai" },
  { company_id: "company-qatar", name: "Doha Facilities", country: "QA", email: "jobs@dohafm.example", phone: "+97444112233", industry: "Facility management" },
];

const DEMANDS: Demand[] = [
  {
    demand_id: "demand-1",
    title: "Gulf Build: Electricians 2026",
    company_id: "preview-company",
    country: "United Arab Emirates",
    status: "ACTIVE",
    created_at: daysFrom(-40),
    received_date: daysFrom(-40),
    expired_date: daysFrom(60),
    category: "Construction",
    working_hours: 8,
    email: "hr@gulfbuild.example",
    description: "Electricians for commercial towers in Dubai Marina.",
    requirements: "2 years experience. Basic English.",
    benefits: "Food, accommodation and transport. Overtime paid.",
    agencies: ["preview-agency", "agency-pokhara"],
    positions: [
      { demand_position_id: "dp-1a", position_id: "pos-electrician", position_label: "Electrician", salary: 1800, currency: "AED", open_positions: 20, period_in_months: 24, gender: "MALE", min_age: 21, max_age: 45 },
      { demand_position_id: "dp-1b", position_id: "pos-welder", position_label: null, salary: 1600, currency: "AED", open_positions: 10, period_in_months: 24 },
    ],
  },
  {
    demand_id: "demand-2",
    title: "Doha Facilities: Cleaners",
    company_id: "company-qatar",
    country: "Qatar",
    status: "ACTIVE",
    created_at: daysFrom(-20),
    received_date: daysFrom(-20),
    expired_date: daysFrom(30),
    email: null,
    agencies: ["preview-agency", "agency-delhi"],
    positions: [{ demand_position_id: "dp-2a", position_id: "pos-cleaner", position_label: "Cleaner", salary: 1200, currency: "QAR", open_positions: 30 }],
  },
  {
    demand_id: "demand-3",
    title: "Gulf Build: Drivers",
    company_id: "preview-company",
    country: "United Arab Emirates",
    status: "ACTIVE",
    created_at: daysFrom(-90),
    received_date: daysFrom(-90),
    // Past expiry while ACTIVE: shows the red "Expired" badge (F15).
    expired_date: daysFrom(-3),
    agencies: ["agency-pokhara"],
    positions: [{ demand_position_id: "dp-3a", position_id: "pos-driver", position_label: "Heavy Driver", salary: 2200, currency: "AED", open_positions: 8 }],
  },
  {
    demand_id: "demand-4",
    title: "Gulf Build: Masons 2025",
    company_id: "preview-company",
    country: "Saudi Arabia",
    status: "COMPLETED",
    created_at: daysFrom(-300),
    received_date: daysFrom(-300),
    expired_date: daysFrom(-100),
    agencies: ["preview-agency"],
    positions: [{ demand_position_id: "dp-4a", position_id: "pos-mason", position_label: "Mason", salary: 1500, currency: "SAR", open_positions: 12 }],
  },
];
const EMAIL_LOGS = new Map<string, { email_sent_datetime: string; email_sent_by: string }[]>([
  ["demand-1", [{ email_sent_datetime: new Date(Date.now() - 2 * 86_400_000).toISOString(), email_sent_by: "Ramesh Adhikari" }]],
]);

const FIRST = ["Ram", "Sita", "Hari", "Gita", "Bikash", "Sunita", "Rajesh", "Anita", "Suresh", "Kamala", "Deepak", "Sabina", "Arjun", "Puja", "Manoj"];
const LAST = ["Thapa", "Gurung", "Shrestha", "Tamang", "Rai", "Magar", "Karki", "Sharma", "Yadav", "Singh"];
const STATUSES: ApplicantDemandStatus[] = ["NEW", "PROFILE_CREATED", "DOCUMENTATION_COMPLETED", "OFFER_LETTER_RECEIVED", "VISA_PROCESSING", "VISA_APPROVED", "TICKET_ISSUED", "DEPLOYED"];

const db = {
  applicants: new Map<string, ApplicantDetail>(),
  history: new Map<string, StatusHistoryEntry[]>(),
  created: new Map<string, string>(),
};

function seed() {
  for (let i = 0; i < 46; i++) {
    const id = `app-${String(i + 1).padStart(3, "0")}`;
    const agency = i % 5 === 4 ? null : AGENCIES[i % 3];
    const nat = agency?.agency_id === "agency-delhi" ? "INDIAN" : i % 9 === 0 ? "BANGLADESHI" : "NEPALESE";
    const first = FIRST[i % FIRST.length];
    const last = LAST[(i * 7) % LAST.length];
    const demands: ApplicantDemand[] = [];
    if (i % 3 !== 2) {
      const d = DEMANDS[i % DEMANDS.length];
      const k = Math.floor(i / 4);
      const dp = d.positions[k % d.positions.length];
      demands.push({
        demand_id: d.demand_id,
        demand_title: d.title,
        position_id: dp.position_id,
        demand_position_id: dp.demand_position_id,
        country: d.country,
        status: k % 9 === 8 ? (["VISA_REJECTED", "APPOINTMENT_MISSED", "PCC_EXPIRED"] as const)[i % 3] : STATUSES[(k * 3 + i) % STATUSES.length],
        selection: ([null, "PROCESSING", "SELECTED", "REJECTED", "REVOKED"] as const)[k % 5],
        payment_status: k % 3 === 0 ? "PAID" : k % 3 === 1 ? "UNPAID" : "REFUND",
        trc_status: i % 5 === 0 ? "RECEIVED" : undefined,
        salary: dp.salary,
        currency: dp.currency,
        interview_date: i % 4 === 1 ? daysFrom((i % 10) - 3) : null,
        flight_date: i % 7 === 3 ? daysFrom((i % 20) - 4) : null,
        appointment_date: i % 5 === 2 ? daysFrom((i % 9) - 3) : null,
        pcc_received_date: i % 6 === 1 ? daysFrom((i % 15) - 200) : i % 6 === 4 ? daysFrom(i % 7) : null,
        pcc_apostille_date: i % 8 === 5 ? daysFrom(2 + (i % 5)) : null,
        lt_number: i % 4 === 0 ? `LT-${4000 + i}` : null,
      } as ApplicantDemand);
    }
    db.applicants.set(id, {
      applicant_id: id,
      personal: {
        pp_number: `${nat === "INDIAN" ? "Z" : "PA"}${(1234567 + i * 7919).toString().slice(0, 7)}`,
        first_name: first,
        last_name: last,
        middle_name: i % 4 === 0 ? "Bahadur" : null,
        date_of_birth: daysFrom(-365 * (22 + (i % 20)) - i * 11),
        gender: i % 3 === 1 ? "FEMALE" : "MALE",
        nationality: nat,
        place_of_birth: "Kathmandu",
        pp_issue_date: daysFrom(-365 * 3 - i),
        pp_expiration_date: i % 11 === 0 ? daysFrom(60) : i === 7 ? daysFrom(-10) : daysFrom(365 * 5 - i * 9),
        pp_place_of_issue: "MOFA, Kathmandu",
        pp_type: "P",
        phone_primary: `+97798${String(10000000 + i * 1371).slice(0, 8)}`,
        email: i % 2 ? `${first.toLowerCase()}.${last.toLowerCase()}@example.com` : null,
        address: "Ward 4, Lalitpur",
        father_name: `${FIRST[(i + 3) % FIRST.length]} ${last}`,
        marital_status: i % 2 ? "MARRIED" : "SINGLE",
        height: "5.6",
        weight: "64",
        preferred_position: POSITIONS[i % POSITIONS.length].id,
        preferred_country: i % 2 ? "AE" : "QA",
        agency_id: agency?.agency_id ?? null,
        agency_name: agency?.name ?? null,
        referenced_by: i % 3 ? "Hari Thapa" : null,
        scanned_date: daysFrom(-i * 2),
        scanned_by: "Ramesh Adhikari",
        cancelled: i === 13,
        languages: ["Nepali", "English", ...(i % 3 ? ["Hindi"] : [])],
        educations: i % 2 ? [{ school: "Janata Secondary School", level: "SEE", year: "2014" }] : [],
        work_experiences:
          i % 3 === 0
            ? [{ company: "Sagarmatha Construction", position: "Electrician", country: "NP", start_date: "2018-01-01", end_date: "2021-06-30" }]
            : i % 3 === 1
              ? [
                  { company: "Al Noor Contracting", position: POSITIONS[i % POSITIONS.length].label, country: "AE", start_date: "2019-03-01", end_date: "2022-02-28" },
                  { company: "Everest Builders", position: "Helper", country: "NP", start_date: "2016-05-01", end_date: "2018-12-31" },
                ]
              : [],
        passport_collection_info: i % 4 === 0 ? { passport_status: "COLLECTED", passport_collected_date: daysFrom(-5), passport_collected_by: "Hari Thapa" } : null,
      },
      demands,
      related_files: [],
      related_files_info: [
        ...(i % 4 === 0
          ? [{ file_name: "medical_certificate_2026.pdf", document_name: "medical_certificate", expiry_date: daysFrom(20), created_at: daysFrom(-10), file_size: "240 KB" }]
          : []),
        ...(i % 2 === 0 ? [{ file_name: "profile.JPG", document_name: "profile", created_at: daysFrom(-30), file_size: "60 KB" }] : []),
        // The backend builds this bundle; every 4th applicant has one, the rest exercise the browser zip.
        ...(i % 4 === 0 ? [{ file_name: "download-all.zip", document_name: null, created_at: daysFrom(-2), file_size: "300 KB" }] : []),
      ],
    });
    db.created.set(id, daysFrom(-i * 2));
    for (const d of demands) {
      db.history.set(`${id}:${d.demand_id}`, [
        { status: "NEW", updated_by: "Hari Thapa", updated_at: new Date(Date.now() - 20 * 86_400_000).toISOString() },
        ...(d.status !== "NEW" ? [{ status: d.status as string, remarks: "Documents checked.", updated_by: "Ramesh Adhikari", updated_at: new Date(Date.now() - 3 * 86_400_000).toISOString() }] : []),
      ]);
    }
  }
}
seed();

/* ---------- Scoping ---------- */

function user() {
  const u = useSession.getState().user;
  if (!u) throw new ApiError(401, "unauthorized", "Your session has expired. Sign in again.");
  return u;
}

function visibleApplicants() {
  const u = user();
  const all = [...db.applicants.values()];
  if (u.role === "agency") return all.filter((a) => a.personal.agency_id === u.agencyId);
  // Company: like the current API, any applicant can be read (spec B1 is not enforced server side yet).
  // The frontend guard (F18) is what keeps Company inside its own demands, so the preview tests that guard honestly.
  if (u.role === "super_admin") throw new ApiError(403, "forbidden", "Super Admin cannot access applicants.");
  return all;
}

function scopedDemands() {
  const u = user();
  if (u.role === "agency") return DEMANDS.filter((d) => d.agencies.includes(u.agencyId ?? ""));
  if (u.role === "company") return DEMANDS.filter((d) => d.company_id === u.companyId);
  return DEMANDS;
}

function getApplicant(id: string) {
  const a = visibleApplicants().find((x) => x.applicant_id === id);
  if (!a) throw new ApiError(404, "notFound", "Applicant not found.");
  return a;
}

function pageOf<T>(items: T[], q: Q) {
  const limit = Number(q?.limit ?? 25);
  const start = Number(q?.cursor ?? 0);
  const slice = items.slice(start, start + limit);
  const next = start + limit < items.length ? String(start + limit) : null;
  return { slice, pagination: { next_cursor: next, has_more: Boolean(next), limit } };
}

const name = (a: ApplicantDetail) => [a.personal.first_name, a.personal.middle_name, a.personal.last_name].filter(Boolean).join(" ");
const matches = (a: ApplicantDetail, s?: unknown) => {
  if (!s) return true;
  const t = String(s).toLowerCase();
  return name(a).toLowerCase().includes(t) || a.personal.pp_number.toLowerCase().includes(t);
};

/* ---------- Setup: tenants, CV templates, users, companies, agencies, positions (SRS 6, 9, 10) ---------- */

const NO_ROUTE = Symbol("no-route");
const E164 = /^\+[1-9]\d{6,14}$/;

const MANPOWERS: Manpower[] = [
  { manpower_id: "preview-manpower", name: "Himal Manpower Pvt. Ltd.", email: "admin@example.com", phone: "+97714412345", country: "NP", address: "Putalisadak, Kathmandu", website: "https://himal.example", subscription_type: "Standard", subscription_end_date: daysFrom(200) },
  { manpower_id: "mp-everest", name: "Everest Overseas", email: "owner@everest.example", phone: "+9779801111111", country: "NP", subscription_type: "Basic", subscription_end_date: daysFrom(12) },
  { manpower_id: "mp-lumbini", name: "Lumbini Human Resources", email: "lumbini@hr.example", phone: "+9779802222222", country: "NP", subscription_type: "Standard", subscription_end_date: daysFrom(-20) },
  { manpower_id: "mp-mumbai", name: "Mumbai Global Staffing", email: "admin@mumbaigs.example", phone: "+912233445566", country: "IN", subscription_type: "Premium", subscription_end_date: daysFrom(400) },
  { manpower_id: "mp-chitwan", name: "Chitwan Recruit", email: "info@chitwan.example", phone: "+9779803333333", country: "NP", subscription_type: null, subscription_end_date: null },
  { manpower_id: "mp-janakpur", name: "Janakpur Workforce", email: "hr@janakpur.example", phone: "+9779804444444", country: "NP", subscription_type: "Basic", subscription_end_date: daysFrom(25) },
];
const CV_TEMPLATES = new Map<string, CvTemplate[]>([
  [
    "preview-manpower",
    [
      { cv_id: "cv-standard", cv_name: "Standard CV", created_at: daysFrom(-90), template_format: "<h1>{name}</h1>\n<p>Passport: {pp_number}</p>\n<p>Position: {position}</p>" },
      { cv_id: "cv-gulf", cv_name: "Gulf client format", created_at: daysFrom(-30), template_format: "<div style=\"font-family:sans-serif\"><h2>{name}</h2><table><tr><td>Nationality</td><td>{nationality}</td></tr></table></div>" },
    ],
  ],
]);
const USERS: (User & { manpower_id: string })[] = [
  { manpower_id: "preview-manpower", group: "admin", email: "admin@example.com", name: "Ramesh Adhikari", phone: "+9779801000001", agency_id: "", company_id: "", status: "ACTIVE" },
  { manpower_id: "preview-manpower", group: "super_agency", email: "supervisor@example.com", name: "Sita Gurung", phone: "+9779801000002", agency_id: "", company_id: "", status: "ACTIVE" },
  { manpower_id: "preview-manpower", group: "agency", email: "agent@example.com", name: "Hari Thapa", phone: "+9779801000003", agency_id: "preview-agency", company_id: "", status: "ACTIVE" },
  { manpower_id: "preview-manpower", group: "agency", email: "maya@pokharamp.example", name: "Maya Gurung", phone: "+9779801000004", agency_id: "agency-pokhara", company_id: "", status: "ACTIVE" },
  { manpower_id: "preview-manpower", group: "company", email: "hr@example.com", name: "Ahmed Al-Farsi", phone: "+97145550000", agency_id: "", company_id: "preview-company", status: "ACTIVE" },
  { manpower_id: "preview-manpower", group: "agency", email: "former@ktmrecruiters.example", name: "Bikash Rai", phone: "", agency_id: "preview-agency", company_id: "", status: "INACTIVE" },
];
const ME_EXTRA = new Map<string, { name?: string; phone?: string }>();

type SessionUserLike = ReturnType<typeof user>;

function setupRoutes(method: string, path: string, q: Q, body: Record<string, any>, u: SessionUserLike): unknown { // eslint-disable-line @typescript-eslint/no-explicit-any
  const m = (re: RegExp) => path.match(re);
  let r: RegExpMatchArray | null;
  const deny = () => {
    console.warn(`[mock] forbidden for ${u.role}: ${method} ${path}`);
    throw new ApiError(403, "forbidden", "You do not have permission to do this.");
  };
  const bad = (msg: string) => {
    throw new ApiError(400, "validation", msg);
  };
  const isAdmin = u.role === "admin";
  const isSuper = u.role === "super_admin";
  const tenantOnly = () => isSuper && deny();

  /* Me (SRS 10.5, 10.6) */
  if (path === "/users/me") {
    const row = USERS.find((x) => x.email === u.email);
    const extra = ME_EXTRA.get(u.email) ?? {};
    if (method === "GET")
      return { group: u.role, email: u.email, name: extra.name ?? row?.name ?? u.name, phone: extra.phone ?? row?.phone ?? "", agency_id: u.agencyId ?? "", company_id: u.companyId ?? "", status: "ACTIVE" };
    if (method === "PATCH") {
      if (body.name === undefined && body.phone === undefined) bad("At least one of 'name' or 'phone' is required.");
      if (body.phone !== undefined && !E164.test(body.phone)) bad("'phone' must be in E.164 format, e.g. +9779812345678.");
      ME_EXTRA.set(u.email, { ...extra, ...(body.name !== undefined ? { name: body.name } : {}), ...(body.phone !== undefined ? { phone: body.phone } : {}) });
      if (row) Object.assign(row, body.name !== undefined ? { name: body.name } : {}, body.phone !== undefined ? { phone: body.phone } : {});
      return { message: "User attributes updated successfully" };
    }
  }

  /* Users (SRS 10.1 to 10.4) */
  if (path === "/users") {
    if (method === "GET") {
      tenantOnly();
      const mine = USERS.filter((x) => x.manpower_id === u.manpowerId);
      const list = u.role === "agency" ? mine.filter((x) => x.agency_id === u.agencyId) : u.role === "company" ? mine.filter((x) => x.company_id === u.companyId) : mine;
      return list.map(({ manpower_id: _, ...x }) => x); // eslint-disable-line @typescript-eslint/no-unused-vars
    }
    if (method === "POST") {
      if (!isAdmin) deny();
      if (!body.email) bad("'email' is required.");
      if (!["admin", "super_agency", "agency", "company"].includes(body.group)) bad("'group' must be one of admin, super_agency, agency, company.");
      if (body.group === "agency" && !body.agency_id) bad("'agency_id' is required for agency users.");
      if (body.group === "company" && !body.company_id) bad("'company_id' is required for company users.");
      if (body.phone_number && !E164.test(body.phone_number)) bad("'phone_number' must be in E.164 format.");
      if (USERS.some((x) => x.email.toLowerCase() === String(body.email).toLowerCase())) throw new ApiError(422, "unprocessable", "User with this email already exists.");
      USERS.push({ manpower_id: u.manpowerId!, group: body.group, email: body.email, name: body.name ?? "", phone: body.phone_number ?? "", agency_id: body.group === "agency" ? body.agency_id : "", company_id: body.group === "company" ? body.company_id : "", status: "ACTIVE" });
      return { message: `Invitation sent to ${body.email}` };
    }
    if (method === "DELETE") {
      if (!isAdmin) deny();
      const target = USERS.find((x) => x.email === q?.user_email && x.manpower_id === u.manpowerId);
      if (!target) throw new ApiError(404, "notFound", "User not found.");
      target.status = "INACTIVE";
      return { message: "User disabled successfully" };
    }
  }
  if ((r = m(/^\/users\/([^/]+)$/)) && method === "PATCH") {
    if (!isAdmin) deny();
    const target = USERS.find((x) => x.email === decodeURIComponent(r![1]) && x.manpower_id === u.manpowerId);
    if (!target) throw new ApiError(404, "notFound", "User not found.");
    if (body.agency_id !== undefined && body.agency_id !== target.agency_id) bad("'agency_id' cannot be changed for an existing user.");
    if (body.company_id !== undefined && body.company_id !== target.company_id) bad("'company_id' cannot be changed for an existing user.");
    if (body.phone && !E164.test(body.phone)) bad("'phone' must be in E.164 format.");
    Object.assign(target, { group: body.group ?? target.group, name: body.name ?? target.name, phone: body.phone ?? target.phone });
    return { message: "User updated successfully" };
  }

  /* Companies (SRS 9.1). CompanyResponse has no industry: the mock follows that. */
  const companyOut = ({ industry: _, ...c }: (typeof COMPANIES)[number]) => c; // eslint-disable-line @typescript-eslint/no-unused-vars
  if (path === "/companies") {
    tenantOnly();
    if (method === "GET") return { companies: COMPANIES.map(companyOut) };
    if (method === "POST") {
      if (!isAdmin) deny();
      if (!body.name) bad("'name' is required.");
      const company_id = uid();
      COMPANIES.push({ ...body, company_id });
      return { company_id };
    }
  }
  if ((r = m(/^\/companies\/([^/]+)$/))) {
    tenantOnly();
    const c = COMPANIES.find((x) => x.company_id === r![1]);
    if (!c) throw new ApiError(404, "notFound", "Company not found.");
    if (method === "GET") return companyOut(c);
    if (!isAdmin) deny();
    if (method === "PATCH") return Object.assign(c, body), { message: "Company updated successfully" };
    if (method === "DELETE") return COMPANIES.splice(COMPANIES.indexOf(c), 1), { message: "Company deleted successfully" };
  }

  /* Agencies (SRS 9.2) */
  if (path === "/agencies") {
    tenantOnly();
    if (method === "GET") return { agencies: u.role === "agency" ? AGENCIES.filter((a) => a.agency_id === u.agencyId) : AGENCIES };
    if (method === "POST") {
      if (!isAdmin) deny();
      if (!body.name) bad("'name' is required.");
      const agency_id = uid();
      AGENCIES.push({ ...body, agency_id });
      return { agency_id };
    }
  }
  if ((r = m(/^\/agencies\/([^/]+)$/))) {
    tenantOnly();
    const a = AGENCIES.find((x) => x.agency_id === r![1]);
    if (!a) throw new ApiError(404, "notFound", "Agency not found.");
    if (method === "GET") return { ...a, remarks: a.description, description: undefined };
    if (!isAdmin) deny();
    if (method === "PATCH") return Object.assign(a, body), { message: "Agency updated successfully" };
    if (method === "DELETE") return AGENCIES.splice(AGENCIES.indexOf(a), 1), { message: "Agency deleted successfully" };
  }

  /* Positions (SRS 9.3) */
  const positionList = () => ({
    positions: POSITIONS,
    demands_per_position: POSITIONS.map((p) => ({ position_id: p.id, count: DEMANDS.filter((d) => d.positions.some((x) => x.position_id === p.id)).length })),
  });
  if (path === "/positions") {
    tenantOnly();
    if (method === "GET") return positionList();
    if (!isAdmin) deny();
    if (method === "POST" || method === "PATCH") {
      const labels: string[] = (body.positions ?? []).map((x: string) => String(x).trim()).filter(Boolean);
      if (!labels.length) bad("'positions' must not be empty.");
      for (const label of labels)
        if (!POSITIONS.some((p) => p.label.toLowerCase() === label.toLowerCase())) POSITIONS.push({ id: `pos-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, label });
      return positionList();
    }
    if (method === "DELETE") {
      const i = POSITIONS.findIndex((p) => p.id === q?.id);
      if (i < 0) throw new ApiError(404, "notFound", "Position not found.");
      POSITIONS.splice(i, 1);
      return { message: "position deleted" };
    }
  }
  if ((r = m(/^\/positions\/([^/]+)$/)) && method === "PATCH") {
    if (!isAdmin) deny();
    const p = POSITIONS.find((x) => x.id === r![1]);
    if (!p) throw new ApiError(404, "notFound", "Position not found.");
    if (!String(body.label ?? "").trim()) bad("'label' is required.");
    p.label = String(body.label).trim();
    return { message: "position renamed" };
  }

  /* Tenants (SRS 6) */
  const ownTenant = (id: string) => isSuper || id === u.manpowerId;
  if (path === "/manpowers") {
    if (!isSuper) deny();
    if (method === "GET") return { manpowers: MANPOWERS };
    if (method === "POST") {
      for (const f of ["name", "email", "phone"]) if (!body[f]) bad(`'${f}' is required.`);
      if (MANPOWERS.some((x) => x.email?.toLowerCase() === String(body.email).toLowerCase())) throw new ApiError(422, "unprocessable", "A tenant with this email already exists.");
      const manpower_id = uid();
      MANPOWERS.push({ ...body, manpower_id, subscription_end_date: null });
      return { manpower_id };
    }
  }
  if ((r = m(/^\/manpowers\/([^/]+)$/))) {
    const t = MANPOWERS.find((x) => x.manpower_id === r![1]);
    if (!ownTenant(r[1])) deny();
    if (!t) throw new ApiError(404, "notFound", "Manpower not found.");
    if (method === "GET") return t;
    if (method === "PATCH") {
      if (!isSuper && !isAdmin) deny();
      if (!isSuper && "subscription_end_date" in body) deny();
      Object.assign(t, body);
      return { message: "Manpower updated successfully" };
    }
    if (method === "DELETE") {
      if (!isSuper) deny();
      MANPOWERS.splice(MANPOWERS.indexOf(t), 1);
      return { message: "Manpower deleted successfully" };
    }
  }
  if ((r = m(/^\/manpowers\/([^/]+)\/subscriptions$/)) && method === "PATCH") {
    if (!(isSuper || (isAdmin && r[1] === u.manpowerId))) deny();
    const t = MANPOWERS.find((x) => x.manpower_id === r![1]);
    if (!t) throw new ApiError(404, "notFound", "Manpower not found.");
    if (body.cancel_subscription) {
      t.subscription_end_date = daysFrom(-1);
      return { message: "Subscription cancelled successfully" };
    }
    const days = body.days_extension;
    if (!Number.isInteger(days) || days <= 0) bad("'days_extension' must be a positive integer.");
    const today = iso(new Date());
    const from = t.subscription_end_date && t.subscription_end_date > today ? new Date(t.subscription_end_date) : new Date();
    t.subscription_end_date = iso(new Date(from.getTime() + days * 86_400_000));
    return { message: `Subscription updated successfully. New expiry date: ${t.subscription_end_date}` };
  }
  if ((r = m(/^\/manpowers\/([^/]+)\/cv-templates(?:\/([^/]+))?$/))) {
    const [, mid, cvId] = r;
    if (!ownTenant(mid)) deny();
    const list = CV_TEMPLATES.get(mid) ?? [];
    if (!cvId && method === "GET") return { cv_templates: list.map(({ template_format: _, ...x }) => x) }; // eslint-disable-line @typescript-eslint/no-unused-vars
    if (!cvId && method === "POST") {
      if (!isSuper) deny();
      if (!String(body.cv_name ?? "").trim() || !String(body.template_format ?? "").trim()) bad("'cv_name' and 'template_format' are required.");
      const cv = { cv_id: uid(), cv_name: String(body.cv_name).trim(), template_format: body.template_format, created_at: new Date().toISOString() };
      CV_TEMPLATES.set(mid, [...list, cv]);
      return { cv_id: cv.cv_id, cv_name: cv.cv_name };
    }
    const cv = list.find((x) => x.cv_id === cvId);
    if (!cv) throw new ApiError(404, "notFound", "CV template not found");
    if (method === "GET") return cv;
    if (method === "DELETE") {
      if (!isSuper) deny();
      CV_TEMPLATES.set(mid, list.filter((x) => x !== cv));
      return { message: "CV template deleted successfully" };
    }
  }
  return NO_ROUTE;
}

/* ---------- Router ---------- */

/**
 * Responses are deep copies, as over the network. Returning the stored objects would let React Query's
 * structural sharing see an in-place edit as "unchanged" and skip re-renders the real API would cause.
 */
export async function mockRequest(method: string, path: string, opts: { query?: Q; body?: unknown } = {}): Promise<unknown> {
  const res = await mockRequestRaw(method, path, opts);
  return res === undefined || typeof res === "string" ? res : structuredClone(res);
}

async function mockRequestRaw(method: string, path: string, opts: { query?: Q; body?: unknown } = {}): Promise<unknown> {
  await delay();
  const q = opts.query;
  const body = (opts.body ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const u = user();
  const m = (re: RegExp) => path.match(re);
  let r: RegExpMatchArray | null;

  // Dev aid: every call is recorded so role checks can assert what a screen requested.
  ((globalThis as { __mockCalls?: string[] }).__mockCalls ??= []).push(`${u.role} ${method} ${path}`);
  if (u.role === "company") {
    const forbidden =
      path === "/events" ||
      path.startsWith("/analytics/") ||
      path === "/applicants/searches" ||
      path === "/applicants/report" ||
      /^\/demand\/[^/]+\/email-logs$/.test(path) ||
      path === "/emails" ||
      path === "/scan" ||
      (method !== "GET" && /^\/demands/.test(path)) ||
      (method === "POST" && path.startsWith("/applicants") && !path.includes("/status-history"));
    // The dashboard is allowed but empty for Company; the portal must build Home from demands instead (F12).
    if (path === "/users/me/dashboard") console.warn("[mock] Company called /users/me/dashboard (F12)");
    if (forbidden) {
      console.warn(`[mock] forbidden for company: ${method} ${path}`);
      throw new ApiError(403, "forbidden", "You do not have permission to do this.");
    }
    if (method === "PATCH" && /status-history$/.test(path)) {
      const extra = Object.keys((opts.body ?? {}) as object).filter((k) => k !== "selection");
      if (extra.length) {
        console.warn(`[mock] company sent ${extra.join(", ")} with selection (F7)`);
        throw new ApiError(403, "forbidden", "Company users may only update selection.");
      }
    }
  }

  const setup = setupRoutes(method, path, q, body, u);
  if (setup !== NO_ROUTE) return setup;
  if (method === "GET" && path === "/users/me/dashboard") {
    if (u.role === "company") return { active_demands: 0, cancelled_demands: 0, completed_demands: 0, total_applicants: 0, total_agencies: 0, total_demands: 0, applicant_status_counts: {} };
    const apps = visibleApplicants();
    const ds = scopedDemands();
    const counts: Record<string, number> = {};
    for (const a of apps) for (const d of a.demands) counts[d.status as string] = (counts[d.status as string] ?? 0) + 1;
    return {
      active_demands: ds.filter((d) => d.status === "ACTIVE").length,
      cancelled_demands: ds.filter((d) => d.status === "CANCELLED").length,
      completed_demands: ds.filter((d) => d.status === "COMPLETED").length,
      total_applicants: apps.length,
      total_agencies: AGENCIES.length,
      total_demands: ds.length,
      applicant_status_counts: counts,
    };
  }
  if (method === "GET" && path === "/analytics/agency-status-counts") {
    const groups = new Map<string, { agency_id: string; agency_name: string; status_counts: Record<string, number> }>();
    for (const a of visibleApplicants()) {
      const id = a.personal.agency_id ?? "headquarter";
      const g = groups.get(id) ?? { agency_id: id, agency_name: a.personal.agency_name ?? "Headquarter", status_counts: {} };
      for (const d of a.demands) g.status_counts[d.status as string] = (g.status_counts[d.status as string] ?? 0) + 1;
      groups.set(id, g);
    }
    return { agencies: [...groups.values()] };
  }
  if (method === "GET" && path === "/analytics/applicants-per-user") {
    const groups = new Map<string, { agency_id: string | null; agency_name: string; total_count: number; users: Map<string, number> }>();
    for (const a of visibleApplicants()) {
      const id = a.personal.agency_id ?? "headquarter";
      const g = groups.get(id) ?? { agency_id: a.personal.agency_id ?? null, agency_name: a.personal.agency_name ?? "Headquarter", total_count: 0, users: new Map() };
      g.total_count++;
      const by = a.personal.referenced_by ?? a.personal.scanned_by ?? "Unknown";
      g.users.set(by, (g.users.get(by) ?? 0) + 1);
      groups.set(id, g);
    }
    return { agencies: [...groups.values()].map((g) => ({ ...g, users: [...g.users].map(([referenced_by, count]) => ({ referenced_by, count })) })) };
  }
  if (method === "GET" && path === "/nationalities") return { nationalities: ["NEPALESE", "INDIAN", "BANGLADESHI", "SRILANKAN"] };
  /* Demands */
  const isAdmin = u.role === "admin";
  const forbid = () => {
    throw new ApiError(403, "forbidden", "You do not have permission to do this.");
  };
  const visibleDemands = () => {
    let list = DEMANDS;
    if (u.role === "agency") list = list.filter((d) => d.agencies.includes(u.agencyId!));
    if (u.role === "company") list = list.filter((d) => d.company_id === u.companyId);
    if (u.role === "super_admin") forbid();
    return list;
  };
  const getDemand = (id: string) => {
    const d = visibleDemands().find((x) => x.demand_id === id);
    if (!d) throw new ApiError(404, "notFound", "Demand not found.");
    return d;
  };
  const arr = (v: unknown) => ([] as unknown[]).concat(v ?? []).map(String);

  if (method === "GET" && path === "/demands") {
    let list = visibleDemands();
    if (q?.search) list = list.filter((d) => (d.title ?? "").toLowerCase().includes(String(q.search).toLowerCase()));
    if (q?.status) list = list.filter((d) => arr(q.status).includes(d.status ?? ""));
    if (q?.country) list = list.filter((d) => d.country === q.country);
    if (q?.company_id) list = list.filter((d) => d.company_id === q.company_id);
    if (q?.agency_id) list = list.filter((d) => d.agencies.includes(String(q.agency_id)));
    if (q?.position_id) list = list.filter((d) => d.positions.some((p) => arr(q.position_id).includes(p.position_id)));
    list = [...list].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    const { slice, pagination } = pageOf(list, q);
    return { demands: structuredClone(slice), pagination };
  }
  if (method === "POST" && path === "/demands") {
    if (!isAdmin) forbid();
    if (body.positions) throw new ApiError(400, "validation", "Positions must be added with /demands/{id}/positions");
    const d: Demand = { ...body, demand_id: uid(), positions: [], agencies: body.agencies ?? [], created_at: new Date().toISOString() } as Demand;
    DEMANDS.unshift(d);
    return { demand_id: d.demand_id, positions: [] };
  }
  if ((r = m(/^\/demands\/([^/]+)\/positions$/))) {
    const d = getDemand(r[1]);
    if (method === "GET") return { positions: d.positions };
    if (!isAdmin) forbid();
    // Simulated failure to show partial-save handling: a position with 999 seats fails.
    if (body.open_positions === 999) throw new ApiError(500, "server", "Could not save this position.");
    const label = POSITIONS.find((p) => p.id === body.position_id)?.label ?? null;
    const p = { ...body, demand_position_id: uid(), position_label: label } as DemandPosition;
    d.positions.push(p);
    return p;
  }
  if ((r = m(/^\/demands\/([^/]+)\/positions\/([^/]+)$/))) {
    const d = getDemand(r[1]);
    if (!isAdmin) forbid();
    const i = d.positions.findIndex((p) => p.demand_position_id === r![2]);
    if (i < 0) throw new ApiError(404, "notFound", "Position not found.");
    if (method === "DELETE") {
      d.positions.splice(i, 1);
      return { message: "Demand position deleted successfully" };
    }
    Object.assign(d.positions[i], body, body.position_id ? { position_label: POSITIONS.find((p) => p.id === body.position_id)?.label ?? null } : {});
    return d.positions[i];
  }
  if ((r = m(/^\/demand\/([^/]+)\/email-logs$/))) {
    if (!isAdmin) forbid();
    getDemand(r[1]);
    return EMAIL_LOGS.get(r[1]) ?? [];
  }
  if (method === "POST" && path === "/emails") {
    if (!isAdmin) forbid();
    const d = getDemand(String(q?.demand_id));
    if (!d.email) throw new ApiError(400, "validation", "This demand has no recipient email.");
    EMAIL_LOGS.set(d.demand_id, [...(EMAIL_LOGS.get(d.demand_id) ?? []), { email_sent_datetime: new Date().toISOString(), email_sent_by: u.name }]);
    return { message: "Email sent successfully" };
  }
  if ((r = m(/^\/demands\/([^/]+)$/))) {
    const d = getDemand(r[1]);
    if (method === "GET") {
      const applicants = [...db.applicants.values()]
        .filter((a) => u.role !== "agency" || a.personal.agency_id === u.agencyId)
        .flatMap((a) =>
          a.demands
            .filter((x) => x.demand_id === d.demand_id)
            .map((x) => ({
              applicant_id: a.applicant_id,
              pp_number: a.personal.pp_number,
              name: name(a),
              demand_position_id: x.demand_position_id,
              status: x.status,
              selection: x.selection ?? null,
              payment_status: x.payment_status ?? null,
              cancelled: a.personal.cancelled ?? false,
            })),
        );
      return { ...structuredClone(d), applicants };
    }
    if (method === "DELETE") {
      if (!isAdmin) forbid();
      DEMANDS.splice(DEMANDS.indexOf(d), 1);
      for (const a of db.applicants.values()) a.demands = a.demands.filter((x) => x.demand_id !== d.demand_id);
      return { message: "Demand deleted successfully" };
    }
    if (method === "PATCH") {
      const { applicants: items, ...fields } = body;
      if (u.role === "company") forbid();
      // Super Agency may send applicants only (SRS 8.4).
      if (u.role === "super_agency" && Object.keys(fields).length) forbid();
      Object.assign(d, fields);
      for (const item of (items ?? []) as { applicant_id: string; demand_position_id: string }[]) {
        const a = db.applicants.get(item.applicant_id);
        if (!a) throw new ApiError(404, "notFound", "Applicant not found.");
        if (a.demands.some((x) => x.demand_id === d.demand_id)) continue;
        if ((a.personal.pp_expiration_date ?? "") < iso(new Date())) throw new ApiError(400, "validation", `Passport of ${name(a)} has expired.`);
        const dp = d.positions.find((p) => p.demand_position_id === item.demand_position_id);
        a.demands.push({ demand_id: d.demand_id, demand_title: d.title, demand_position_id: dp?.demand_position_id, position_id: dp?.position_id, country: d.country, status: "NEW", payment_status: "UNPAID", salary: dp?.salary, currency: dp?.currency } as ApplicantDemand);
        db.history.set(`${a.applicant_id}:${d.demand_id}`, [{ status: "NEW", updated_by: u.name, updated_at: new Date().toISOString() }]);
      }
      return { message: "Demand updated successfully" };
    }
  }
  if (method === "GET" && path === "/events") {
    const FIELDS = [
      ["FLIGHT", "flight_date"],
      ["INTERVIEW", "interview_date"],
      ["APPOINTMENT", "appointment_date"],
      ["PCC_RECEIVED", "pcc_received_date"],
      ["PCC_APOSTILLE", "pcc_apostille_date"],
    ] as const;
    const events = visibleApplicants().flatMap((a) =>
      a.demands.flatMap((d) => {
        const dem = DEMANDS.find((x) => x.demand_id === d.demand_id);
        return FIELDS.filter(([, f]) => d[f]).map(([type, f]) => ({
          event_type: type,
          event_date: d[f] as string,
          applicant_id: a.applicant_id,
          name: name(a),
          demand_id: d.demand_id,
          company_id: dem?.company_id ?? null,
          company_name: COMPANIES.find((c) => c.company_id === dem?.company_id)?.name ?? null,
          position: d.position_id ?? null,
          agency_id: a.personal.agency_id ?? null,
        }));
      }),
    )
      .filter((e) => !q?.date || e.event_date === q.date)
      .filter((e) => !q?.from_date || e.event_date >= String(q.from_date))
      .filter((e) => !q?.to_date || e.event_date <= String(q.to_date))
      .filter((e) => !q?.event_type || e.event_type === q.event_type)
      .filter((e) => !q?.company_id || e.company_id === q.company_id)
      .filter((e) => !q?.demand_id || e.demand_id === q.demand_id)
      .sort((x, y) => x.event_date.localeCompare(y.event_date));
    const { slice, pagination } = pageOf(events, q);
    return { events: slice, pagination };
  }

  /* Applicants */
  if (method === "GET" && path === "/applicants") {
    let list = visibleApplicants().filter((a) => matches(a, q?.search));
    if (q?.agency_id) list = list.filter((a) => a.personal.agency_id === q.agency_id);
    list.sort((a, b) => (db.created.get(b.applicant_id) ?? "").localeCompare(db.created.get(a.applicant_id) ?? ""));
    const { slice, pagination } = pageOf(list, q);
    return {
      applicants: slice.map((a) => ({
        applicant_id: a.applicant_id,
        pp_number: a.personal.pp_number,
        name: name(a),
        created_date: db.created.get(a.applicant_id),
        phone: a.personal.phone_primary,
        email: a.personal.email,
        nationality: a.personal.nationality,
        agency_id: a.personal.agency_id,
        agency_name: a.personal.agency_name,
        preferred_position: a.personal.preferred_position,
        preferred_country: a.personal.preferred_country,
        cancelled: a.personal.cancelled,
      })),
      pagination,
    };
  }
  if (method === "POST" && path === "/applicants/report") {
    if (u.role === "company") forbid();
    const ids: string[] = body.demand_ids ?? [];
    const dps: string[] = body.demand_position_ids ?? [];
    const sts: string[] = body.statuses ?? [];
    const later = (st: string, from: string) => STATUSES.indexOf(st as ApplicantDemandStatus) >= STATUSES.indexOf(from as ApplicantDemandStatus);
    const plus = (date: string | null | undefined, days: number) => (date ? iso(new Date(new Date(date).getTime() + days * 86_400_000)) : null);
    const rows = visibleApplicants()
      .filter((a) => !body.agency_id || (a.personal.agency_id ?? "headquarter") === body.agency_id)
      .filter((a) => !body.start_date || (db.created.get(a.applicant_id) ?? "") >= body.start_date)
      .filter((a) => !body.end_date || (db.created.get(a.applicant_id) ?? "") <= body.end_date)
      .flatMap((a) =>
        a.demands
          .filter((d) => !ids.length || ids.includes(d.demand_id))
          .filter((d) => !dps.length || dps.includes(d.demand_position_id ?? ""))
          .filter((d) => !sts.length || sts.includes(d.status as string))
          .filter((d) => !body.selection || d.selection === body.selection)
          .filter((d) => !body.company_id || DEMANDS.find((x) => x.demand_id === d.demand_id)?.company_id === body.company_id)
          .map((d) => {
            const created = db.created.get(a.applicant_id) ?? null;
            const dob = a.personal.date_of_birth;
            return {
              applicant_id: a.applicant_id,
              name: name(a),
              pp_number: a.personal.pp_number,
              position: d.position_id,
              demand_name: d.demand_title,
              phone: a.personal.phone_primary,
              date_of_birth: dob,
              age: dob ? Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 86_400_000)) : null,
              pp_issue_date: a.personal.pp_issue_date,
              pp_expiry_date: a.personal.pp_expiration_date,
              pcc_issue_date: d.pcc_received_date ?? null,
              pcc_expiry_date: plus(d.pcc_received_date, 180),
              father_name: a.personal.father_name,
              marital_status: a.personal.marital_status,
              appointment_date: d.appointment_date ?? null,
              offer_letter_received_date: later(d.status as string, "OFFER_LETTER_RECEIVED") ? plus(created, 10) : null,
              visa_received_date: later(d.status as string, "VISA_APPROVED") ? plus(created, 30) : null,
              flight_date: d.flight_date ?? null,
              refer: a.personal.referenced_by ?? null,
              agency_name: a.personal.agency_name,
            };
          }),
      );
    const { slice, pagination } = pageOf(rows, body);
    return { applicants: slice, pagination };
  }
  if (method === "POST" && path === "/applicants/searches") {
    const rows = visibleApplicants()
      .filter((a) => matches(a, body.search))
      .filter((a) => !body.nationality || a.personal.nationality === body.nationality)
      .filter((a) => !body.agency_id || a.personal.agency_id === body.agency_id)
      .flatMap((a): { a: ApplicantDetail; d: ApplicantDemand | undefined }[] => {
        const ds = a.demands.filter(
          (d) =>
            (!body.status?.length || body.status.includes(d.status)) &&
            (!body.demand_id || d.demand_id === body.demand_id) &&
            (!body.position_id?.length || body.position_id.includes(d.position_id)) &&
            (!body.company_id || DEMANDS.find((x) => x.demand_id === d.demand_id)?.company_id === body.company_id),
        );
        // SRS 7.8: any demand filter makes the results demand applications; otherwise personal profiles.
        if (body.demand_id || body.status?.length || body.position_id?.length || body.company_id) return ds.map((d) => ({ a, d }));
        return [{ a, d: undefined }];
      });
    const { slice, pagination } = pageOf(rows, body);
    return {
      applicants: slice.map(({ a, d }) => ({
        applicant_id: a.applicant_id,
        pp_number: a.personal.pp_number,
        name: name(a),
        phone: a.personal.phone_primary,
        email: a.personal.email ?? null,
        nationality: a.personal.nationality,
        agency_id: a.personal.agency_id,
        agency_name: a.personal.agency_name,
        cancelled: a.personal.cancelled,
        ...(d ? { company_id: DEMANDS.find((x) => x.demand_id === d.demand_id)?.company_id ?? null, company_name: COMPANIES.find((c) => c.company_id === DEMANDS.find((x) => x.demand_id === d.demand_id)?.company_id)?.name ?? null, demand_id: d.demand_id, demand_title: d.demand_title, status: d.status, position: d.position_id, country: d.country, payment_status: d.payment_status, trc_status: d.trc_status ?? null } : {}),
      })),
      pagination,
    };
  }
  if (method === "POST" && path === "/applicants") {
    if (u.role === "company") throw new ApiError(403, "forbidden", "Forbidden");
    const p = body.personal ?? {};
    if ([...db.applicants.values()].some((a) => a.personal.pp_number === p.pp_number))
      throw new ApiError(422, "unprocessable", `Applicant with passport ${p.pp_number} already exists`);
    const id = uid();
    const agency = u.role === "agency" ? AGENCIES.find((a) => a.agency_id === u.agencyId) : null;
    db.applicants.set(id, {
      applicant_id: id,
      personal: { ...p, agency_id: agency?.agency_id ?? null, agency_name: agency?.name ?? null, scanned_by: u.name, scanned_date: iso(new Date()) },
      demands: [],
      related_files: [],
      related_files_info: [],
    });
    db.created.set(id, iso(new Date()));
    for (const d of body.demands ?? []) await mockRequest("PATCH", `/demands/${d.demand_id}`, { body: { applicants: [{ applicant_id: id, demand_position_id: d.demand_position_id }] } });
    return { applicant_id: id };
  }
  if ((r = m(/^\/applicants\/([^/]+)$/))) {
    const a = getApplicant(r[1]);
    if (method === "GET") return structuredClone(a);
    if (method === "PATCH") {
      if (u.role === "company") throw new ApiError(403, "forbidden", "Forbidden");
      Object.assign(a.personal, body.personal ?? {});
      return { message: "Applicant updated" };
    }
    if (method === "DELETE") {
      db.applicants.delete(a.applicant_id);
      return { message: "Applicant deleted" };
    }
  }
  if ((r = m(/^\/applicants\/([^/]+)\/demands\/([^/]+)\/status-history$/))) {
    const a = getApplicant(r[1]);
    const key = `${a.applicant_id}:${r[2]}`;
    if (method === "GET") return db.history.get(key) ?? [];
    const d = a.demands.find((x) => x.demand_id === r![2])!;
    if (body.status) d.status = body.status;
    if (body.selection) d.selection = body.selection;
    db.history.set(key, [...(db.history.get(key) ?? []), { status: d.status as string, selection: body.selection ?? null, remarks: body.remarks || null, updated_by: u.name, updated_at: new Date().toISOString() }]);
    return { message: "Status updated" };
  }
  if (method === "PATCH" && (r = m(/^\/applicants\/([^/]+)\/demands\/([^/]+)\/payment-status$/))) {
    if (u.role !== "admin" && u.role !== "super_admin") throw new ApiError(403, "forbidden", "Forbidden");
    const d = getApplicant(r[1]).demands.find((x) => x.demand_id === r![2])!;
    d.payment_status = body.payment_status;
    return { message: "Payment updated" };
  }
  if (method === "PATCH" && (r = m(/^\/applicants\/([^/]+)\/demands\/([^/]+)$/))) {
    const d = getApplicant(r[1]).demands.find((x) => x.demand_id === r![2])!;
    Object.assign(d, body);
    return { message: "Application updated" };
  }
  if (method === "PATCH" && (r = m(/^\/applicants\/([^/]+)\/document-custody$/))) {
    const a = getApplicant(r[1]);
    const info = { ...(a.personal.passport_collection_info ?? {}) };
    if (body.status === "collected") {
      Object.assign(info, { passport_status: "COLLECTED", passport_collected_date: iso(new Date()), passport_collected_by: u.name });
    } else {
      Object.assign(info, { passport_status: "RELEASED", passport_released_date: iso(new Date()), passport_released_by: u.name });
    }
    a.personal.passport_collection_info = info;
    return { message: "Custody updated" };
  }
  if (method === "GET" && (r = m(/^\/applicants\/([^/]+)\/documents$/))) return getApplicant(r[1]).related_files_info;
  if (method === "DELETE" && (r = m(/^\/applicants\/([^/]+)\/files\/([^/]+)$/))) {
    const a = getApplicant(r[1]);
    const f = decodeURIComponent(r[2]);
    a.related_files_info = a.related_files_info.filter((x) => x.file_name !== f);
    a.related_files = a.related_files.filter((x) => x !== f);
    return { message: "File deleted" };
  }
  if (method === "GET" && (r = m(/^\/applicants\/([^/]+)\/cv$/))) {
    const a = getApplicant(r[1]);
    return `<!doctype html><html><body style="font-family:sans-serif;padding:32px"><h1>${name(a)}</h1><p>Passport ${a.personal.pp_number}</p><p>Template: ${q?.cv_id}</p></body></html>`;
  }
  if (method === "GET" && path === "/file-transfer-links") {
    const stored = mockPhotos.get(`${q?.applicant_id}:${q?.file_name}`);
    if (q?.ops === "download" && stored) return { url: stored, fields: {} };
    if (q?.ops === "upload") {
      // Preview has no S3: record the file as soon as a link is asked for, like the bucket event would.
      const a = getApplicant(String(q?.applicant_id));
      const fn = String(q?.file_name);
      if (!/^profile\./i.test(fn)) {
        a.related_files_info = a.related_files_info.filter((f) => f.file_name !== fn);
        a.related_files_info.push({ file_name: fn, document_name: (q?.document_name as string) ?? null, expiry_date: (q?.expiry_date as string) ?? null, created_at: iso(new Date()), file_size: "120 KB" });
      }
      return { url: "about:blank#mock-upload", fields: { key: `uploads/documents/${q?.applicant_id}/${fn}` } };
    }
    if (q?.ops === "download" && !getApplicant(String(q?.applicant_id)).related_files_info.some((f) => f.file_name === q?.file_name)) {
      throw new ApiError(404, "notFound", "File not found");
    }
    if (q?.ops === "download" && /\.zip$/i.test(String(q?.file_name ?? ""))) return { url: "data:application/zip;base64,UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==", fields: {} };
    if (q?.ops === "download" && /\.(jpe?g|png|webp)$/i.test(String(q?.file_name ?? ""))) {
      const hue = [...String(q?.applicant_id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 360;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="hsl(${hue} 45% 82%)"/><circle cx="48" cy="38" r="17" fill="hsl(${hue} 30% 45%)"/><path d="M14 96c4-22 18-32 34-32s30 10 34 32z" fill="hsl(${hue} 30% 45%)"/></svg>`;
      return { url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, fields: {} };
    }
    return { url: q?.ops === "download" ? "data:application/pdf;base64,JVBERi0xLjQKJcfsj6IKMSAwIG9iago8PD4+CmVuZG9iagp0cmFpbGVyCjw8L1Jvb3QgMSAwIFI+PgolJUVPRgo=" : "about:blank", fields: {} };
  }

  throw new ApiError(404, "notFound", `Preview mock has no handler for ${method} ${path}`);
}

/** Preview mode stand-in for an S3 upload through a presigned link: keeps the image in memory. */
const mockPhotos = new Map<string, string>();
export function mockStorePhoto(applicantId: string, fileName: string, dataUrl: string, bytes: number) {
  mockPhotos.set(`${applicantId}:${fileName}`, dataUrl);
  const a = getApplicant(applicantId);
  a.related_files_info = a.related_files_info.filter((f) => f.file_name !== fileName);
  a.related_files_info.push({ file_name: fileName, document_name: "profile", created_at: new Date().toISOString(), file_size: `${Math.max(1, Math.round(bytes / 1024))} KB` });
}

/** Mock for binary uploads: POST /scan and POST /applicants/{id}/documents. */
export async function mockUpload(path: string, file: Blob, query: Q, onProgress?: (pct: number) => void): Promise<unknown> {
  for (let p = 10; p < 100; p += 30) {
    onProgress?.(p);
    await delay(150);
  }
  const fileName = (file as File).name ?? "";
  if (path === "/scan") {
    if (/dup/i.test(fileName)) {
      const existing = [...db.applicants.values()][0].personal.pp_number;
      throw new ApiError(422, "unprocessable", `Applicant with passport ${existing} already exists`);
    }
    if (/bad|blur/i.test(fileName)) throw new ApiError(400, "validation", "Could not read the passport. Try a clearer photo.");
    const back = query?.sides === "back";
    return {
      pp_number: (query?.pp_number as string) || "PA9876543",
      ...(back
        ? { father_name: "Krishna Bahadur Karki", mother_name: "Laxmi Karki", address: "Ward 7, Bhaktapur" }
        : {
            given_name: "Bishnu Prasad",
            family_name: "Karki",
            nationality: "NPL",
            country_code: "NPL",
            sex: "M",
            date_of_birth: "1995-04-12",
            place_of_birth: "Bhaktapur",
            pp_type: "P",
            pp_place_of_issue: "MOFA, Department of Passports",
            pp_date_of_issue: "2022-02-01",
            pp_date_of_expiry: "2032-01-31",
            ...(query?.sides === "single" ? { father_name: "Krishna Bahadur Karki", address: "Ward 7, Bhaktapur" } : {}),
          }),
    };
  }
  const m = path.match(/^\/applicants\/([^/]+)\/documents$/);
  if (m) {
    const a = getApplicant(m[1]);
    const nm = name(a);
    if (/mismatch|wrong/i.test(fileName)) {
      throw new ApiError(422, "unprocessable", "Document does not match the applicant", {
        verified: false,
        ErrorMessage: "The name on the document does not match this applicant.",
        extracted_full_name: "Someone Else",
        original_full_name: nm,
        extracted_passport_number: "PA0000000",
        original_passport_number: a.personal.pp_number,
      });
    }
    // Police and medical expire 180 days after issue; offer letters carry no expiry (SRS 7.14).
    const expires = query?.type === "police_clearance" || query?.type === "medical_certificate";
    const ext = /png/.test(String(file.type)) ? "png" : /jpe?g/.test(String(file.type)) ? "jpg" : "pdf";
    const info = { file_name: `${query?.type}.${ext}`, document_name: String(query?.type), expiry_date: expires ? daysFrom(170) : null, created_at: iso(new Date()), file_size: "180 KB" };
    a.related_files_info = a.related_files_info.filter((f) => f.file_name !== info.file_name);
    a.related_files_info.push(info);
    return {
      applicant_id: a.applicant_id,
      type: query?.type,
      verified: true,
      creation_date: daysFrom(-10),
      expiry_date: info.expiry_date,
      extracted_full_name: nm.toUpperCase(),
      original_full_name: nm,
      extracted_passport_number: a.personal.pp_number,
      original_passport_number: a.personal.pp_number,
      file_name: info.file_name,
      message: "Document verified and uploaded.",
    };
  }
  throw new ApiError(404, "notFound", `Preview mock has no upload handler for ${path}`);
}
