import { fetchText } from "./lib.mjs";

// "Điểm nóng hôm nay": quét toàn bộ S&P 500 để tìm mã tăng/giảm mạnh nhất và mã có
// khối lượng bất thường. Không dùng API "top gainers" của ai cả — Yahoo chặn IP,
// Nasdaq treo, stockanalysis 404. Thay vào đó lấy danh sách S&P 500 rồi tự tính bằng
// CNBC quote API, thứ đã chạy ổn định: 120 mã / request, ~0,9 giây.

// Rổ quét: toàn bộ cổ phiếu niêm yết Mỹ (NASDAQ + NYSE + AMEX, ~7.300 mã), lọc theo vốn
// hoá. S&P 500 là quá hẹp — Moderna lọt rổ nhưng những cú tăng 30-50% hay xảy ra ở nhóm
// vốn hoá vừa và nhỏ, vốn nằm ngoài S&P 500.
const EXCHANGES = ["nasdaq", "nyse", "amex"];
const UNIVERSE = ex => `https://raw.githubusercontent.com/rreichel3/US-Stock-Symbols/main/${ex}/${ex}_full_tickers.json`;
const FALLBACK = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv";
const MIN_CAP = Number(process.env.MOVERS_MIN_CAP || 1e9);   // dưới 1 tỷ USD: quá mỏng, nhiễu
const MIN_PRICE = 1;                                          // bỏ cổ phiếu hào
const MIN_VOLUME = 100_000;                                   // bỏ mã thanh khoản quá thấp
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

// CNBC dùng dấu gạch ngang cho lớp cổ phiếu: BRK/B và BRK.B đều thành BRK-B.
const normSym = s => String(s || "").trim().toUpperCase().replace(/[./]/g, "-");

const cleanName = n => String(n || "")
  .replace(/\s+(Common Stock|Class [A-Z]( Common Stock)?|American Depositary Shares?|Ordinary Shares?|Depositary Shares?)\b.*$/i, "")
  .replace(/\s*\(.*?\)\s*$/, "").trim();

/** Rổ quét chính: NASDAQ + NYSE + AMEX, lọc theo vốn hoá. */
async function universeWide() {
  const out = new Map();
  for (const ex of EXCHANGES) {
    let rows;
    try { rows = JSON.parse(await fetchText(UNIVERSE(ex), { tries: 2, timeout: 40000 })); }
    catch (e) { console.warn(`  ! danh sách ${ex}: ${e.message}`); continue; }
    for (const r of rows) {
      const cap = parseFloat(r.marketCap);
      if (!Number.isFinite(cap) || cap < MIN_CAP) continue;
      const sym = normSym(r.symbol);
      if (!sym || out.has(sym)) continue;
      out.set(sym, { sym, name: cleanName(r.name) || sym, sector: r.sector || "", listCap: cap });
    }
  }
  return [...out.values()];
}

/** Dự phòng khi nguồn rộng hỏng: S&P 500. */
async function universeSP500() {
  const csv = await fetchText(FALLBACK, { tries: 2 });
  const [head, ...lines] = csv.trim().split("\n");
  const cols = head.split(",");
  const iSym = cols.indexOf("Symbol"), iName = cols.indexOf("Security"), iSec = cols.indexOf("GICS Sector");
  return lines.map(l => {
    const cells = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, "").replace(/^"|"$/g, ""));
    const sym = cells[iSym];
    return sym ? { sym: normSym(sym), name: cells[iName] || sym, sector: cells[iSec] || "" } : null;
  }).filter(Boolean);
}

async function universe() {
  const wide = await universeWide();
  if (wide.length >= 500) return wide;
  console.warn(`  ! rổ rộng chỉ có ${wide.length} mã — lui về S&P 500`);
  return universeSP500();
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
// ── Bản đồ toàn thị trường ────────────────────────────────────────────────────────
// Trang vốn chỉ soi 30 mã trong khi mỗi phiên đã quét sẵn ~2.600 mã, và MỖI dòng đã
// mang theo ngành lẫn vốn hoá — ta vứt hết, chỉ giữ 8 mã đầu mỗi bảng. Gom lại thành
// bức tranh ngành thì không tốn thêm một lượt gọi mạng hay LLM nào: chỉ là phép cộng
// trên dữ liệu đã có trong tay.
const median = xs => { if (!xs.length) return null; const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

export function sectorMap(liquid) {
  const rows = liquid.filter(r => r.changePct != null && r.sector);
  if (rows.length < 50) return null;          // quá ít thì con số không nói lên gì
  const by = new Map();
  for (const r of rows) {
    if (!by.has(r.sector)) by.set(r.sector, []);
    by.get(r.sector).push(r);
  }
  const sectors = [...by.entries()].map(([name, rs]) => {
    const up = rs.filter(r => r.changePct > 0).length;
    const down = rs.filter(r => r.changePct < 0).length;
    const capSum = rs.reduce((t, r) => t + (r.listCap || 0), 0);
    // Bình quân gia quyền theo vốn hoá mới phản ánh tiền thật; trung vị cho thấy mã
    // thường ra sao. Hai số lệch nhau nhiều = vài ông lớn kéo cả ngành, đáng chú ý.
    const wAvg = capSum ? rs.reduce((t, r) => t + r.changePct * (r.listCap || 0), 0) / capSum : null;
    const lead = rs.filter(r => r.listCap).sort((a, b) =>
      Math.abs(b.changePct * b.listCap) - Math.abs(a.changePct * a.listCap))[0] || null;
    return {
      name, count: rs.length, up, down,
      breadth: up + down ? up / (up + down) : null,
      med: median(rs.map(r => r.changePct)),
      wAvg,
      lead: lead ? { sym: lead.sym, name: lead.name, changePct: lead.changePct } : null,
    };
  }).filter(s => s.count >= 8).sort((a, b) => (b.wAvg ?? -99) - (a.wAvg ?? -99));

  const up = rows.filter(r => r.changePct > 0).length;
  const down = rows.filter(r => r.changePct < 0).length;
  return {
    counted: rows.length,
    up, down, flat: rows.length - up - down,
    breadth: up + down ? up / (up + down) : null,
    med: median(rows.map(r => r.changePct)),
    // Bao nhiêu mã đi xa khỏi mốc: phiên "cả thị trường động" khác hẳn phiên "vài mã động"
    big5: rows.filter(r => Math.abs(r.changePct) >= 5).length,
    sectors,
  };
}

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
      // Phải mang theo: bộ lọc vốn hoá lớn ở dưới đọc trường này. Thiếu nó thì bộ lọc
      // khớp 0 mã mà không báo lỗi gì — đúng cái bẫy đã gặp với leadWeight ở news.mjs.
      listCap: u.listCap || null,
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

  // Lọc thanh khoản bằng dữ liệu LIVE (vốn hoá trong danh sách có thể cũ): bỏ cổ phiếu
  // hào và mã khớp lệnh quá mỏng, nếu không top tăng sẽ toàn mã bơm thổi.
  const liquid = shaped.filter(r =>
    (r.price ?? 0) >= MIN_PRICE && (bulk(r.volume) ?? 0) >= MIN_VOLUME);
  const withPct = liquid.filter(r => r.changePct != null);
  const byPct = [...withPct].sort((a, b) => b.changePct - a.changePct);
  // Khối lượng đột biến: chỉ có nghĩa khi phiên chính đã chạy — trước giờ mở cửa thì
  // khối lượng luôn gần 0 nên tỷ lệ vô dụng. Lọc thêm mã phải nhúc nhích đáng kể.
  const regularOpen = status === "REG_MKT" || status === "POST_MKT" || status === "CLOSED";
  const byVol = !regularOpen ? [] : liquid
    .filter(r => r.volRatio != null && r.volRatio >= 1.5 && Math.abs(r.changePct ?? 0) >= 1)
    .sort((a, b) => b.volRatio - a.volRatio);
  const byExt = liquid.filter(r => r.extPct != null && Math.abs(r.extPct) >= 1)
    .sort((a, b) => Math.abs(b.extPct) - Math.abs(a.extPct));

  // Dao động dữ dội: biên độ đỉnh-đáy lớn, và cách xa mức đóng cửa — tức mã đã vọt lên
  // hoặc rơi sâu rồi quay đầu. Loại mã nào đã nằm trong top tăng/giảm để khỏi trùng.
  const topSyms = new Set([...byPct.slice(0, top), ...byPct.slice(-top)].map(r => r.sym));
  const swingOk = r => r.swing != null && !topSyms.has(r.sym)
    && Math.max(Math.abs((r.peakPct ?? 0) - (r.changePct ?? 0)),
                Math.abs((r.troughPct ?? 0) - (r.changePct ?? 0))) >= 5;
  const swingAll = !regularOpen ? [] : liquid.filter(swingOk).sort((a, b) => b.swing - a.swing);
  // Xếp thuần theo biên độ thì mã tí hon nuốt hết chỗ: phiên 21/12 Anthropic (ANT, vốn
  // hoá 2 nghìn tỷ, vừa vào Nasdaq-100) rơi tới -11,9% trong phiên rồi hồi về -4,2% sau
  // tin hạn chế dịch vụ AI — biên độ 9,1% — mà bị tám mã biến động 14-17% đẩy ra ngoài.
  // Một đại công ty rơi 11% đáng chú ý hơn một mã vi mô dao động 16%. Giữ 3 suất cho
  // nhóm vốn hoá lớn, với ngưỡng biên độ thấp hơn.
  const BIG_CAP = Number(process.env.MOVERS_BIG_CAP || 1e11);   // 100 tỷ USD
  const big = swingAll.filter(r => (r.listCap || 0) >= BIG_CAP && r.swing >= 6).slice(0, 3);
  const bigSyms = new Set(big.map(r => r.sym));
  const bySwing = [...big, ...swingAll.filter(r => r.swing >= 8 && !bigSyms.has(r.sym))];

  return {
    marketStatus: status,
    session: SESSION[status] || null,
    scanned: shaped.length,
    liquid: liquid.length,
    breadth: sectorMap(liquid),
    gainers: byPct.slice(0, top),
    losers: byPct.slice(-top).reverse(),
    volume: byVol.slice(0, top),
    extended: byExt.slice(0, top),
    swing: bySwing.slice(0, top),
  };
}
