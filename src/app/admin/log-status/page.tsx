import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ArrowRight, Filter, History, RotateCcw, Search } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireSuperadmin } from "@/lib/session";
import { sameDay } from "@/lib/status-log";
import { REG_STATUS_LABEL } from "@/lib/constants";
import { formatDate, formatRupiah, parseWibDate } from "@/lib/utils";
import { Badge, EmptyState, PageTitle, statusTone } from "@/components/ui";
import { Pagination, readPage } from "@/components/pagination";

export const metadata = { title: "Log Status" };
export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = { CREATE: "Dibuat", UPDATE: "Diubah", DELETE: "Dihapus" };
const MONTH = new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit", timeZone: "Asia/Jakarta" });
const monthOf = (d: Date | null) => (d ? MONTH.format(d) : "");
const signed = (n: number) => `${n > 0 ? "+" : "−"}${formatRupiah(Math.abs(n))}`;

/** Dampak ke pemasukan (dihitung dari lead Paid menurut bulan tanggal bayar). Tanpa dampak → null. */
function revenueImpact(l: { entity: string; fromStatus: string | null; toStatus: string | null; fromNominal: number | null; toNominal: number | null; fromPaidAt: Date | null; toPaidAt: Date | null }) {
  if (l.entity !== "LEAD") return null;
  const before = l.fromStatus === "Paid" ? (l.fromNominal ?? 0) : 0;
  const after = l.toStatus === "Paid" ? (l.toNominal ?? 0) : 0;
  const fromMonth = l.fromStatus === "Paid" ? monthOf(l.fromPaidAt) : "";
  const toMonth = l.toStatus === "Paid" ? monthOf(l.toPaidAt) : "";
  // pindah bulan: pemasukan keluar dari bulan lama & masuk ke bulan baru
  if (fromMonth && toMonth && fromMonth !== toMonth) return { text: `${signed(-before)} ${fromMonth} · ${signed(after)} ${toMonth}`, down: after < before };
  const delta = after - before;
  if (!delta) return null;
  return { text: `${signed(delta)} (${toMonth || fromMonth || "tanpa tanggal"})`, down: delta < 0 };
}

const statusText = (entity: string, s: string | null) => (s == null ? "—" : entity === "REGISTRATION" ? (REG_STATUS_LABEL[s] ?? s) : s);

/** Jejak audit perubahan status pendaftaran & lead. Khusus Root & Superadmin. */
export default async function StatusLogPage({ searchParams }: PageProps<"/admin/log-status">) {
  await requireSuperadmin();
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = get("q").slice(0, 100);
  const jenis = get("jenis") === "LEAD" || get("jenis") === "REGISTRATION" ? get("jenis") : "";
  const pelaku = get("pelaku").slice(0, 120);
  const pemasukan = get("pemasukan") === "1";
  const from = parseWibDate(get("from"));
  const toStart = parseWibDate(get("to"));
  const { page, skip, take } = readPage(sp);

  const where: Prisma.StatusLogWhereInput = {
    ...(jenis ? { entity: jenis } : {}),
    ...(pelaku === "Sistem" ? { actorName: null } : pelaku ? { actorName: pelaku } : {}),
    ...(from || toStart ? { createdAt: { ...(from ? { gte: from } : {}), ...(toStart ? { lt: new Date(toStart.getTime() + 86_400_000) } : {}) } } : {}),
    AND: [
      ...(q ? [{ OR: [{ label: { contains: q } }, { code: { contains: q } }, { actorName: { contains: q } }] }] : []),
      ...(pemasukan ? [{ entity: "LEAD", OR: [{ fromStatus: "Paid" }, { toStatus: "Paid" }] }] : []),
    ],
  };
  const [total, rows, actors] = await Promise.all([
    prisma.statusLog.count({ where }),
    prisma.statusLog.findMany({ where, orderBy: { id: "desc" }, skip, take }),
    prisma.statusLog.findMany({ where: { actorName: { not: null } }, distinct: ["actorName"], select: { actorName: true }, orderBy: { actorName: "asc" } }),
  ]);

  return (
    <div className="space-y-5">
      <PageTitle icon={History} title="Log Status" subtitle="Jejak perubahan status pendaftaran & lead: siapa, kapan, dari apa ke apa, dan dampaknya ke pemasukan." />
      <form action="/admin/log-status" className="card flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-52 flex-1 text-xs font-semibold text-navy-500">
          Cari
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
            <input name="q" type="search" defaultValue={q} placeholder="Nama, kode pendaftaran, atau admin…" className="input pl-9" />
          </span>
        </label>
        <label className="text-xs font-semibold text-navy-500">
          Jenis
          <select name="jenis" defaultValue={jenis} className="input mt-1">
            <option value="">Semua</option>
            <option value="LEAD">Lead</option>
            <option value="REGISTRATION">Pendaftaran</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-navy-500">
          Pelaku
          <select name="pelaku" defaultValue={pelaku} className="input mt-1">
            <option value="">Semua</option>
            <option value="Sistem">Sistem (otomatis)</option>
            {actors.map((a) => (
              <option key={a.actorName} value={a.actorName ?? ""}>
                {a.actorName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-navy-500">
          Dari
          <input name="from" type="date" defaultValue={get("from")} className="input mt-1" />
        </label>
        <label className="text-xs font-semibold text-navy-500">
          Sampai
          <input name="to" type="date" defaultValue={get("to")} className="input mt-1" />
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-sm font-semibold text-navy-600">
          <input name="pemasukan" type="checkbox" value="1" defaultChecked={pemasukan} /> Hanya yang memengaruhi pemasukan
        </label>
        <button className="btn-primary">
          <Filter className="h-4 w-4" /> Terapkan
        </button>
        <Link href="/admin/log-status" className="btn-ghost">
          <RotateCcw className="h-4 w-4" /> Reset
        </Link>
      </form>

      {rows.length ? (
        <div className="card overflow-x-auto p-0!">
          <table className="table min-w-[1080px]">
            <thead>
              <tr>
                <th>Waktu (WIB)</th>
                <th>Data</th>
                <th>Perubahan status</th>
                <th>Dampak pemasukan</th>
                <th>Pelaku</th>
                <th>Dari mana</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const impact = revenueImpact(l);
                const nominalChanged = l.action === "UPDATE" && l.fromNominal !== l.toNominal;
                const paidChanged = l.action === "UPDATE" && !sameDay(l.fromPaidAt, l.toPaidAt);
                return (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-sm">{formatDate(l.createdAt, true)}</td>
                    <td>
                      <p className="font-semibold text-navy-800">{l.label ?? "-"}</p>
                      <p className="text-xs text-navy-400">
                        {l.entity === "LEAD" ? `Lead${l.entityId ? ` #${l.entityId}` : ""}` : "Pendaftaran"}
                        {l.code ? ` · ${l.code}` : ""} · {ACTION_LABEL[l.action] ?? l.action}
                      </p>
                    </td>
                    <td>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={statusTone(l.fromStatus)}>{statusText(l.entity, l.fromStatus)}</Badge>
                        <ArrowRight className="h-3.5 w-3.5 text-navy-300" />
                        <Badge tone={statusTone(l.toStatus)}>{l.action === "DELETE" ? "Dihapus" : statusText(l.entity, l.toStatus)}</Badge>
                      </span>
                      {nominalChanged && (
                        <p className="mt-1 text-xs text-navy-500">
                          Nominal: {formatRupiah(l.fromNominal)} → {formatRupiah(l.toNominal)}
                        </p>
                      )}
                      {paidChanged && (
                        <p className="mt-1 text-xs text-navy-500">
                          Tgl bayar: {formatDate(l.fromPaidAt)} → {formatDate(l.toPaidAt)}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-sm font-bold">{impact ? <span className={impact.down ? "text-rose-600" : "text-emerald-600"}>{impact.text}</span> : <span className="font-normal text-navy-300">—</span>}</td>
                    <td className="text-sm font-semibold text-navy-700">{l.actorName ?? <span className="font-normal text-navy-400">Sistem</span>}</td>
                    <td className="text-xs text-navy-500">{l.source}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon={History} title="Belum ada log" desc="Perubahan status pendaftaran & lead akan tercatat di sini sejak fitur ini aktif." />
      )}
      <Pagination basePath="/admin/log-status" searchParams={sp} page={page} total={total} noun="log" />
    </div>
  );
}
