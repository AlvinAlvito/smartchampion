import "server-only";
import { prisma } from "./prisma";
import { getSession } from "./session";

/**
 * Jejak perubahan status pendaftaran & lead (siapa, kapan, dari apa ke apa) — termasuk nominal & tanggal bayar,
 * karena ketiganya menentukan angka pemasukan. Tabel terpisah dari activity_logs: pelakunya bisa sistem (Midtrans)
 * dan isinya tidak boleh ikut KPI kerja admin.
 */
export type StatusLogEntry = {
  entity: "LEAD" | "REGISTRATION";
  action: "CREATE" | "UPDATE" | "DELETE";
  entityId?: number | null;
  label?: string | null;
  code?: string | null;
  fromStatus?: string | null;
  toStatus?: string | null;
  fromNominal?: number | null;
  toNominal?: number | null;
  fromPaidAt?: Date | null;
  toPaidAt?: Date | null;
};

type LeadSnapshot = { id?: number; nama: string; invoiceId: string | null; statusFunnel: string; nominal: number | null; tanggalBayar: Date | null };

const WIB = 7 * 3600_000;
const wibDay = (d: Date | null) => (d ? new Date(d.getTime() + WIB).toISOString().slice(0, 10) : null);
/** dibandingkan per hari WIB: form edit lead hanya menyimpan tanggal, jadi perubahan jam saja bukan perubahan */
export const sameDay = (a: Date | null, b: Date | null) => wibDay(a) === wibDay(b);

/** Entri log perubahan lead; null bila tidak ada yang berubah. Lead baru hanya dicatat bila langsung Paid (menambah pemasukan). */
export function leadChange(before: LeadSnapshot | null, after: LeadSnapshot | null): StatusLogEntry | null {
  const ref = after ?? before;
  if (!ref) return null;
  if (before && after && before.statusFunnel === after.statusFunnel && before.nominal === after.nominal && sameDay(before.tanggalBayar, after.tanggalBayar)) return null;
  if (!before && after?.statusFunnel !== "Paid") return null;
  return {
    entity: "LEAD",
    action: !before ? "CREATE" : !after ? "DELETE" : "UPDATE",
    entityId: ref.id ?? null,
    label: ref.nama,
    code: ref.invoiceId,
    fromStatus: before?.statusFunnel ?? null,
    toStatus: after?.statusFunnel ?? null,
    fromNominal: before?.nominal ?? null,
    toNominal: after?.nominal ?? null,
    fromPaidAt: before?.tanggalBayar ?? null,
    toPaidAt: after?.tanggalBayar ?? null,
  };
}

/**
 * Simpan log; pelaku diambil dari sesi login (tanpa sesi = sistem). "Masuk sebagai" tercatat atas akun aslinya.
 * Tidak pernah menggagalkan aksi utama.
 */
export async function logStatusChanges(entries: (StatusLogEntry | null | undefined)[], source: string) {
  try {
    const rows = entries.filter((e): e is StatusLogEntry => !!e);
    if (!rows.length) return;
    const session = await getSession().catch(() => null);
    const actorId = session ? (session.impersonatorId ?? session.userId) : null;
    const actorName = session ? (session.impersonatorId ? `${session.impersonatorName ?? "Root"} (sebagai ${session.name})` : session.name) : null;
    for (let i = 0; i < rows.length; i += 1000) {
      await prisma.statusLog.createMany({
        data: rows.slice(i, i + 1000).map((e) => ({
          entity: e.entity,
          action: e.action,
          entityId: e.entityId ?? null,
          label: e.label?.slice(0, 160) ?? null,
          code: e.code?.slice(0, 40) ?? null,
          fromStatus: e.fromStatus ?? null,
          toStatus: e.toStatus ?? null,
          fromNominal: e.fromNominal ?? null,
          toNominal: e.toNominal ?? null,
          fromPaidAt: e.fromPaidAt ?? null,
          toPaidAt: e.toPaidAt ?? null,
          actorId,
          actorName: actorName?.slice(0, 120) ?? null,
          source: source.slice(0, 60),
        })),
      });
    }
  } catch (e) {
    console.error("[status-log]", (e as Error).message);
  }
}
