/**
 * Collaborative Class: kelas kerja sama dengan instansi (sekolah, dinas pendidikan, dll.).
 * Harga per jam untuk satu kelas (maks. `maxQuota` peserta): luring = `price`, daring = `onlinePrice`.
 * Total biaya tergantung jam, peserta & lokasi → tidak dibayar online; calon mitra menghubungi admin.
 */
export type CollabPricing = {
  /** harga daring per jam */
  onlinePrice: number | null;
  /** harga normal (tampil dicoret); kosong = tanpa coretan */
  offlineNormal: number | null;
  onlineNormal: number | null;
  /** biaya tambahan per peserta di atas kapasitas kelas */
  extraPerStudent: number | null;
  /** catatan biaya, mis. akomodasi di luar kota */
  note: string | null;
};

export const COLLAB_MAX_STUDENTS = 10;
export const COLLAB_DEFAULT_NOTE = "Biaya di atas di luar akomodasi narasumber dan 1 tim operasional Smart Champion untuk pelatihan di luar kota Medan.";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : null);

export function readCollabPricing(raw: unknown): CollabPricing {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    onlinePrice: num(o.onlinePrice),
    offlineNormal: num(o.offlineNormal),
    onlineNormal: num(o.onlineNormal),
    extraPerStudent: num(o.extraPerStudent),
    note: typeof o.note === "string" && o.note.trim() ? o.note.trim().slice(0, 300) : null,
  };
}

/** Pilihan harga yang ditawarkan (luring/daring), masing-masing dengan harga coret bila lebih mahal */
export function collabOptions(p: { price: number; collabPricing?: unknown }) {
  const c = readCollabPricing(p.collabPricing);
  const strike = (normal: number | null, price: number) => (normal && normal > price ? normal : null);
  return [
    { key: "offline", label: "Luring (offline)", price: p.price, normal: strike(c.offlineNormal, p.price) },
    ...(c.onlinePrice ? [{ key: "online", label: "Daring (online)", price: c.onlinePrice, normal: strike(c.onlineNormal, c.onlinePrice) }] : []),
  ];
}

/** Harga termurah, untuk "mulai Rp…" di katalog */
export const collabFromPrice = (p: { price: number; collabPricing?: unknown }) => Math.min(...collabOptions(p).map((o) => o.price));

/** Link WhatsApp admin dengan pesan pembuka tentang kelas ini */
export function collabContactUrl(productName: string) {
  const text = `Halo Admin, saya ingin konsultasi Collaborative Class "${productName}" untuk instansi kami.`;
  return `https://wa.me/6282276994359?text=${encodeURIComponent(text)}`;
}
