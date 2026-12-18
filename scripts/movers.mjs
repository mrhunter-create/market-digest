import { fetchText } from "./lib.mjs";

// "Điểm nóng hôm nay": quét toàn bộ S&P 500 để tìm mã tăng/giảm mạnh nhất và mã có
// khối lượng bất thường. Không dùng API "top gainers" của ai cả — Yahoo chặn IP,
// Nasdaq treo, stockanalysis 404. Thay vào đó lấy danh sách S&P 500 rồi tự tính bằng
// CNBC quote API, thứ đã chạy ổn định: 120 mã / request, ~0,9 giây.

const UNIVERSE = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv";
const BATCH = 110;

/** "1.9M" / "2.99B" / "1,927,223" -> số */
const bulk = v => {
  if (v == null) return null;
  const m = /^([\d.,]+)\s*([KMBT])?$/i.exec(String(v).trim());
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n * ({ K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] || "").toUpperCase()] || 1) : null;
};

const num = v => {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s || s === "UNCH" || s === "-") return null;        // CNBC dùng UNCH cho "không đổi"
  const n = parseFloat(s.replace(/[,%$+\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** Danh sách S&P 500 kèm tên công ty và ngành. */
async function universe() {
  const csv = await fetchText(UNIVERSE, { tries: 2 });
  const [head, ...lines] = csv.trim().split("\n");
  const cols = head.split(",");
  const iSym = cols.indexOf("Symbol"), iName = cols.indexOf("Security"), iSec = cols.indexOf("GICS Sector");
  return lines.map(l => {
    // CSV có dấu phẩy trong ngoặc kép -> tách thủ công
    const cells = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, "").replace(/^"|"$/g, ""));
    const sym = cells[iSym];
    return sym ? { sym: sym.replace(/\./g, "-"), name: cells[iName] || sym, sector: cells[iSec] || "" } : null;
  }).filter(Boolean);
}

async function quoteBatch(symbols) {
  const url = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(symbols.join("|"))}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`;
  const j = JSON.parse(await fetchText(url, { tries: 2, timeout: 40000 }));
  return j?.FormattedQuoteResult?.FormattedQuote || [];
}

/**
 * Trả về { marketStatus, session, gainers, losers, volume, extended, scanned }.
 * - gainers/losers: biến động phiên chính
 * - volume: khối lượng vượt trung bình 10 phiên nhiều nhất (dấu hiệu "đột biến")
 * - extended: biến động mạnh nhất NGOÀI GIỜ (phiên đêm / trước giờ mở cửa)
 */
export async function getMovers({ top = 8 } = {}) {
  let list;
  try { list = await universe(); }
  catch (e) { console.warn(`  ! danh sách S&P 500: ${e.message}`); return null; }

  const byName = new Map(list.map(u => [u.sym, u]));
  const rows = [];
  for (let i = 0; i < list.length; i += BATCH) {
    const chunk = list.slice(i, i + BATCH).map(u => u.sym);
    try { rows.push(...(await quoteBatch(chunk))); }
    catch (e) { console.warn(`  ! lô ${i / BATCH + 1}: ${e.message}`); }
  }

  const status = rows.find(q => q.curmktstatus)?.curmktstatus || null;
  const SESSION = { PRE_MKT: "trước giờ mở cửa", REG_MKT: "trong phiên", POST_MKT: "sau giờ đóng cửa", CLOSED: "đã đóng cửa" };

  const shaped = rows.filter(q => q.code === 0).map(q => {
    const u = byName.get(q.symbol) || {};
    const ext = q.ExtendedMktQuote || null;
    // Chỉ so giá đóng cửa là bỏ sót phần kịch tính nhất: Moderna 17/12 nhảy gap +18,7%
    // lúc mở cửa, chạm +27,9% trong phiên, rồi đóng +9,6% — xếp hạng 7 nên rớt top 6.
    // Trước giờ mở cửa CNBC trả open/high/low = 0.00 (phiên chưa chạy). Coi 0 là KHÔNG CÓ,
    // nếu không công thức ra -100% và lọt vào prompt thành "mở cửa nhảy -100%".
    const prev = num(q.previous_day_closing);
    const pos = v => (v != null && v > 0 ? v : null);
    const rel = v => (prev && pos(v) != null ? ((v - prev) / prev) * 100 : null);
    const peakPct = rel(num(q.high)), troughPct = rel(num(q.low)), gapPct = rel(num(q.open));
    return {
      sym: q.symbol, name: u.name || q.shortName || q.symbol, sector: u.sector || "",
      price: num(q.last), changePct: num(q.change_pct), change: num(q.change),
      gapPct, peakPct, troughPct,
      swing: peakPct != null && troughPct != null ? peakPct - troughPct : null,
      // pcttendayvol của CNBC KHÔNG phải tỷ lệ (trả 2.0E-4 khi volume/TB = 0,65) -> tự tính
      volRatio: (() => { const v = bulk(q.volume), a = bulk(q.tendayavgvol); return v && a ? v / a : null; })(),
      volume: q.volume_alt || null, avgVolume: q.tendayavgvol || null,
      marketCap: q.mktcapView || null,
      extPct: ext ? num(ext.change_pct) : null,
      extType: ext?.type === "PRE_MKT" ? "trước giờ mở cửa" : ext?.type === "POST_MKT" ? "sau giờ đóng cửa" : null,
    };
  });

  const withPct = shaped.filter(r => r.changePct != null);
  const byPct = [...withPct].sort((a, b) => b.changePct - a.changePct);
  // Khối lượng đột biến: chỉ có nghĩa khi phiên chính đã chạy — trước giờ mở cửa thì
  // khối lượng luôn gần 0 nên tỷ lệ vô dụng. Lọc thêm mã phải nhúc nhích đáng kể.
  const regularOpen = status === "REG_MKT" || status === "POST_MKT" || status === "CLOSED";
  const byVol = !regularOpen ? [] : shaped
    .filter(r => r.volRatio != null && r.volRatio >= 1.5 && Math.abs(r.changePct ?? 0) >= 1)
    .sort((a, b) => b.volRatio - a.volRatio);
  const byExt = shaped.filter(r => r.extPct != null && Math.abs(r.extPct) >= 1)
    .sort((a, b) => Math.abs(b.extPct) - Math.abs(a.extPct));

  // Dao động dữ dội: biên độ đỉnh-đáy lớn, và cách xa mức đóng cửa — tức mã đã vọt lên
  // hoặc rơi sâu rồi quay đầu. Loại mã nào đã nằm trong top tăng/giảm để khỏi trùng.
  const topSyms = new Set([...byPct.slice(0, top), ...byPct.slice(-top)].map(r => r.sym));
  const bySwing = !regularOpen ? [] : shaped
    .filter(r => r.swing != null && r.swing >= 8 && !topSyms.has(r.sym))
    .filter(r => Math.max(Math.abs((r.peakPct ?? 0) - (r.changePct ?? 0)),
                          Math.abs((r.troughPct ?? 0) - (r.changePct ?? 0))) >= 5)
    .sort((a, b) => b.swing - a.swing);

  return {
    marketStatus: status,
    session: SESSION[status] || null,
    scanned: shaped.length,
    gainers: byPct.slice(0, top),
    losers: byPct.slice(-top).reverse(),
    volume: byVol.slice(0, top),
    extended: byExt.slice(0, top),
    swing: bySwing.slice(0, top),
  };
}
