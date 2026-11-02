import "server-only";
import type { RegistrationStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { leadChange, logStatusChanges } from "./status-log";

/**
 * Terapkan status pembayaran ke pendaftaran dan sinkronkan ke Master Lead
 * (lead terhubung lewat invoiceId = kode pendaftaran). `source` = asal perubahan untuk Log Status.
 */
export async function applyRegistrationStatus(registrationId: number, status: RegistrationStatus, paymentType: string | null | undefined, source: string) {
  const reg = await prisma.registration.findUnique({ where: { id: registrationId } });
  if (!reg) return null;
  // Jangan turunkan status yang sudah lunas
  if (reg.status === "PAID" && status !== "PAID") return reg;

  const updated = await prisma.registration.update({
    where: { id: reg.id },
    data: {
      status,
      paymentType: paymentType ?? reg.paymentType,
      paidAt: status === "PAID" ? (reg.paidAt ?? new Date()) : reg.paidAt,
    },
  });

  const leadData =
    status === "PAID"
      ? { statusFunnel: "Paid", statusBayar: "Paid", kategori: "Customer Baru", nextAction: "Kirim info grup kelas & jadwal", tanggalBayar: updated.paidAt }
      : status === "PENDING"
        ? { statusFunnel: "Pending", statusBayar: "Pending" }
        : { statusFunnel: "Lost", statusBayar: "Belum Ada", objection: `Pembayaran ${status.toLowerCase()}`, tanggalBayar: null };

  const leadsBefore = await prisma.lead.findMany({ where: { invoiceId: reg.code } });
  await prisma.lead.updateMany({ where: { invoiceId: reg.code }, data: { ...leadData, lastContact: new Date() } });
  await logStatusChanges(
    [
      reg.status === status
        ? null
        : { entity: "REGISTRATION", action: "UPDATE", entityId: reg.id, label: reg.fullName, code: reg.code, fromStatus: reg.status, toStatus: status, fromNominal: reg.amount, toNominal: reg.amount, fromPaidAt: reg.paidAt, toPaidAt: updated.paidAt },
      ...leadsBefore.map((l) => leadChange(l, { ...l, ...leadData })),
    ],
    source,
  );
  return updated;
}

export function generateRegistrationCode() {
  const d = new Date(Date.now() + 7 * 3600_000);
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `COC-${ymd}-${rand}`;
}
