// Tự chẩn bản tin: bản tin phải tự biết mình có tàn tật hay không.
//
// Vì sao cần: ba lần trong tuần 18-22/12 bản tin ra trong tình trạng tàn tật — không có
// phân tích, không có tiếng Việt, treo 6 tiếng — và KHÔNG có cơ chế nào báo động. Lần nào
// cũng là người đọc mở trang rồi hỏi "trang sao rồi". Workflow chỉ báo lỗi khi không đẩy
// được file; nó hoàn toàn hài lòng với một bản tin 0/30 mã có phân tích.
//
// Các mốc dưới đây lấy từ bản full khoẻ mạnh thật (21/12): 24 tin, 24/24 tiếng Việt,
// 6/6 nhóm danh mục, 40/40 điểm nóng có phân tích, 48 mã giá, không lỗi LLM.

const KINDS = ["gainers", "losers", "extended", "swing", "volume"];

export function checkHealth(digest, { llmEnabled = true, expectedGroups = 6 } = {}) {
  const light = digest.mode === "light";
  const st = digest.stories || [];
  const mv = digest.movers || {};
  const movers = KINDS.flatMap(k => mv[k] || []);
  const checks = [];

  // ok=false là có vấn đề; ok=null là không áp dụng cho lần chạy này (bỏ qua, không tính điểm)
  const add = (label, ok, got, want) => checks.push({ label, ok, got: String(got), want });

  // --- Tin ---
  const minStories = light ? 6 : 12;
  add("số tin đăng", st.length >= minStories, st.length, `>= ${minStories}`);

  // --- Tiếng Việt: chỉ xét khi có LLM, vì không có khoá thì giữ tiêu đề gốc là đúng ---
  if (llmEnabled && st.length) {
    const vi = st.filter(s => s.titleVi).length;      // tên trường là titleVi, KHÔNG phải title_vi
    add("tin có tiếng Việt", vi / st.length >= 0.8, `${vi}/${st.length}`, ">= 80%");
  } else {
    add("tin có tiếng Việt", null, "—", "không có LLM");
  }

  // --- Phân tích nhóm danh mục: bản light cố ý dùng lại của bản full nên không xét ---
  if (!light && llmEnabled) {
    const g = (digest.watchGroups || []).length;
    add("nhóm danh mục phân tích", g >= expectedGroups, `${g}/${expectedGroups}`, "đủ");
  } else {
    add("nhóm danh mục phân tích", null, "—", light ? "dùng lại bản full" : "không có LLM");
  }

  // --- Điểm nóng: đây chính là chỗ đã hỏng 8/40 mà không báo gì ---
  if (llmEnabled && movers.length) {
    const why = movers.filter(m => m.why).length;
    add("điểm nóng có phân tích", why / movers.length >= 0.8, `${why}/${movers.length}`, ">= 80%");
  } else {
    add("điểm nóng có phân tích", null, "—", movers.length ? "không có LLM" : "không có mã nào");
  }

  // --- Nhận định và mạch liên kết ---
  if (llmEnabled) {
    add("nhận định tổng quan", !!digest.verdict, digest.verdict ? "có" : "KHÔNG", "có");
    add("dự báo phiên tới", !!digest.ahead, digest.ahead ? "có" : "KHÔNG", "có");
    if (!light) {
      const n = (digest.chains || []).length;
      add("mạch liên kết", n >= 1, n, ">= 1");
    } else {
      add("mạch liên kết", null, "—", "dùng lại bản full");
    }
  } else {
    for (const l of ["nhận định tổng quan", "dự báo phiên tới", "mạch liên kết"])
      add(l, null, "—", "không có LLM");
  }

  // --- Hạ tầng ---
  // Đo HẬU QUẢ, không đo sự tồn tại của chuỗi lỗi. Ngày 23/12 một lô tin lỗi JSON rồi
  // hệ thống tự thử lại thành công; các mục trên đều đạt, nội dung đầy đủ — vậy mà bản
  // tin bị đánh là hỏng và cả trang không được cập nhật. Một lỗi thoáng qua đã được khắc
  // phục là chuyện bình thường, không phải bản tin tàn tật.
  // Chỉ báo động khi lỗi mang tính HỆ THỐNG: hết hạn mức, hết thời gian, hoặc nhiều lượt
  // cùng hỏng (3 lượt trở lên nghĩa là không còn là chuyện ngẫu nhiên).
  const err = digest.meta?.llmError;
  const nErr = err ? String(err).split(" | ").filter(Boolean).length : 0;
  const systemic = err && /hạn mức|quota|hết thời gian|không có nhà cung cấp/i.test(String(err));
  if (!err) add("lỗi LLM", true, "không", "không");
  else if (systemic || nErr >= 3) add("lỗi LLM", false, `${nErr} lượt — ${String(err).slice(0, 70)}`, "không");
  else add("lỗi LLM", null, `${nErr} lượt, đã tự khắc phục`, "bỏ qua nếu nội dung vẫn đủ");
  // Cấu hình LLM sai thì PHẢI báo, kể cả khi mọi mục khác bỏ qua. Ngày 23/12 gõ
  // "Cloudflare" viết hoa làm cả tầng LLM biến mất, bản tin vẫn tự chấm "đạt 3/3" vì
  // không có nhà cung cấp nào thì các mục cần LLM đều được bỏ qua. Im lặng kiểu đó
  // nguy hiểm hơn hẳn một bản tin thiếu vài mục.
  const cfg = digest.meta?.llmConfigError;
  if (cfg) add("cấu hình LLM", false, String(cfg).slice(0, 90), "đúng");

  // Nhà dự phòng chết thì chưa ảnh hưởng bản tin hôm nay, nhưng phải thấy được — nếu
  // không thì tới lúc nhà chính hết hạn mức mới biết là đã quá muộn.
  const ping = digest.meta?.llmPing;
  if (ping && !ping._error) {
    const broken = Object.entries(ping).filter(([, r]) => !r.ok).map(([id]) => id);
    const names = Object.keys(ping);
    if (names.length) add("nhà cung cấp dự phòng", broken.length === 0,
      broken.length ? `${broken.join(", ")} hỏng` : `${names.join(", ")} còn sống`, "còn sống");
  }

  const mk = digest.meta?.marketOk ?? 0;
  add("mã lấy được giá", mk >= 40, mk, ">= 40");

  const scored = checks.filter(c => c.ok !== null);
  const problems = scored.filter(c => !c.ok);
  return {
    ok: problems.length === 0,
    score: `${scored.length - problems.length}/${scored.length}`,
    problems: problems.map(({ label, got, want }) => ({ label, got, want })),
    checks,
  };
}

// Một dòng gọn cho người đọc trên trang, chỉ sinh ra khi có vấn đề.
export function healthBanner(h) {
  if (!h || h.ok) return null;
  return `Bản tin này thiếu dữ liệu: ${h.problems.map(p => `${p.label} ${p.got} (cần ${p.want})`).join(" · ")}`;
}
