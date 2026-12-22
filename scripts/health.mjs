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
  const err = digest.meta?.llmError;
  add("lỗi LLM", !err, err ? String(err).slice(0, 80) : "không", "không");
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
