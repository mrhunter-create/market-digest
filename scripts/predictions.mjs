// Sổ dự đoán: ghi lại dự đoán mỗi phiên rồi đối chiếu với kết quả thật.
//
// Vì sao cần: trường "ahead" viết "hôm nay sẽ thế nào" mỗi phiên, nhưng không có chỗ nào
// đối chiếu với kết quả. Một dự đoán không ai chấm điểm thì là giải trí, không phải công
// cụ — và đó cũng là cách DUY NHẤT để biết phần phân tích có đáng đọc hay không.
//
// Vì sao để riêng một file, không nhét trong bản tin: bản trước phiên (20:00 Đài Bắc) và
// bản tổng kết (07:00 hôm sau) có cùng sessionDate theo giờ New York, nên bản sau GHI ĐÈ
// bản trước. Dự đoán nằm trong bản tin sẽ bị xoá trước khi kịp chấm.

// Dưới ngưỡng này coi là đi ngang: không tính đúng cũng không tính sai, vì đoán hướng của
// một phiên gần như không nhúc nhích là chuyện may rủi, chấm vào chỉ làm nhiễu tỷ lệ.
const FLAT = 0.15;
const KEEP = 60;          // giữ 60 bản ghi gần nhất
const EXPIRE_DAYS = 10;   // chưa chấm được sau 10 ngày thì bỏ (phiên đó có thể là ngày nghỉ)

const dnum = s => Date.parse(s + "T00:00:00Z");

// Phiên giao dịch kế tiếp: bỏ thứ Bảy và Chủ nhật. Ngày nghỉ lễ không biết trước được,
// nhưng bản ghi nào không bao giờ chấm được thì sẽ tự hết hạn.
export function nextTradingDay(date) {
  const d = new Date(dnum(date));
  do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

// Phiên mà dự đoán của lần chạy này nói về.
export function targetSession(sessionDate, phase) {
  // Trước giờ mở cửa: phiên hôm nay CHƯA diễn ra, nên dự đoán nói về chính nó.
  // Sau giờ đóng cửa: phiên hôm nay xong rồi, dự đoán nói về phiên kế tiếp.
  return phase === "trước giờ mở cửa" ? sessionDate : nextTradingDay(sessionDate);
}

// Tra biến động thật của một công cụ: trước hết theo nhãn trong market, sau đó theo mã
// trong danh mục. market không có trường id nên phải so theo label.
function actual(on, market = [], watch = []) {
  const key = String(on || "").trim().toLowerCase();
  const m = market.find(x => String(x.label || "").trim().toLowerCase() === key);
  if (m && m.changePct != null) return { pct: m.changePct, label: m.label };
  const w = watch.find(x => String(x.sym || "").trim().toLowerCase() === key);
  if (w && w.changePct != null) return { pct: w.changePct, label: w.sym };
  return null;
}

export function scoreCall(call, market, watch) {
  const a = actual(call.on, market, watch);
  if (!a) return { ...call, result: "không tra được" };
  const pct = Number(a.pct);
  if (!Number.isFinite(pct)) return { ...call, result: "không tra được" };
  if (Math.abs(pct) < FLAT) return { ...call, actualPct: pct, result: "đi ngang" };
  const dir = pct > 0 ? "up" : "down";
  return { ...call, actualPct: pct, result: dir === call.dir ? "đúng" : "sai" };
}

// Chấm mọi bản ghi đang chờ mà phiên đích của nó chính là phiên vừa đóng cửa.
export function scoreLedger(ledger, { sessionDate, market, watch, phase }) {
  // Chỉ chấm sau khi phiên đã đóng — trước giờ mở cửa thì số liệu chưa phải kết quả phiên.
  if (phase === "trước giờ mở cửa") return { ledger, justScored: null };
  let justScored = null;
  const out = ledger.map(e => {
    if (e.scored || e.target !== sessionDate) return e;
    const results = (e.calls || []).map(c => scoreCall(c, market, watch));
    const counted = results.filter(r => r.result === "đúng" || r.result === "sai");
    const hits = counted.filter(r => r.result === "đúng").length;
    const scored = {
      at: new Date().toISOString(),
      hits, counted: counted.length,
      rate: counted.length ? Math.round((hits / counted.length) * 100) : null,
      results,
    };
    justScored = { madeAt: e.madeAt, mode: e.mode, target: e.target, ...scored };
    return { ...e, scored };
  });
  return { ledger: out, justScored };
}

export function recordCalls(ledger, { madeAt, mode, sessionDate, phase, calls }) {
  if (!calls?.length) return ledger;
  const target = targetSession(sessionDate, phase);
  // Mỗi lần chạy một bản ghi; chạy lại cùng chế độ trong cùng phiên thì thay chứ không nhân đôi.
  const without = ledger.filter(e => !(e.sessionDate === sessionDate && e.mode === mode && !e.scored));
  return [{ madeAt, mode, sessionDate, phase: phase || null, target, calls, scored: null }, ...without];
}

export function pruneLedger(ledger, today = new Date().toISOString().slice(0, 10)) {
  const cutoff = dnum(today) - EXPIRE_DAYS * 864e5;
  return ledger
    .filter(e => e.scored || dnum(e.target) >= cutoff)
    .slice(0, KEEP);
}

// Bảng thành tích để hiện lên trang: tỷ lệ gần đây và theo độ tự tin.
export function scoreboard(ledger) {
  const done = ledger.filter(e => e.scored?.counted > 0);
  if (!done.length) return null;
  const all = done.flatMap(e => e.scored.results).filter(r => r.result === "đúng" || r.result === "sai");
  const rate = rs => rs.length ? Math.round((rs.filter(r => r.result === "đúng").length / rs.length) * 100) : null;
  const byConf = {};
  for (const c of ["cao", "vừa", "thấp"]) {
    const rs = all.filter(r => r.conf === c);
    if (rs.length) byConf[c] = { n: rs.length, rate: rate(rs) };
  }
  const recent = done.slice(0, 10).flatMap(e => e.scored.results)
    .filter(r => r.result === "đúng" || r.result === "sai");
  return {
    sessions: done.length,
    total: all.length,
    rate: rate(all),
    recent: { n: recent.length, rate: rate(recent) },
    byConf,
    last: done[0] ? { target: done[0].target, hits: done[0].scored.hits, counted: done[0].scored.counted } : null,
  };
}
