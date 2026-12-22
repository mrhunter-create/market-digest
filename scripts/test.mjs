// Kiểm thử — chạy bằng `node --test scripts/test.mjs`, không cần cài gì.
//
// Vì sao có file này: mọi lỗi của tuần 18-22/12 đều thuộc cùng một kiểu — HỎNG TRONG IM
// LẶNG. Không exception, không log, chỉ là kết quả rỗng trông như bình thường:
//
//   - tokens() trả tập rỗng với chữ Hán  -> jaccard luôn 0 -> một bài hiện 3 lần
//   - leadWeight không đi theo từng dòng -> bộ lọc nguồn sơ cấp khớp 0 tin
//   - listCap không đi theo từng dòng    -> y hệt, 3 ngày sau, bộ lọc vốn hoá khớp 0 mã
//   - gửi 40 mã một lượt                 -> mô hình cắt cụt, 32 mã mất phân tích
//   - bảng chấm điểm thiếu "anthropic"   -> 33/34 tin bị loại
//
// Không có test thì kiểu lỗi này chỉ lộ ra khi người đọc tự phát hiện. Các test dưới đây
// đều THUẦN — không gọi mạng, chạy trong mili giây.

import { test } from "node:test";
import assert from "node:assert/strict";

import { tokens, jaccard, cleanGoogleTitle, parseFeed, stripTags } from "./lib.mjs";
import { hasTerm, keywordScore, categorize, isJunk, cluster } from "./news.mjs";
import { FEEDS, KEYWORDS, WATCHLIST, BLOCK_TITLE } from "./sources.mjs";

/* ─────────── 1. Gom cụm tiếng Trung ─────────── */

test("tokens() tách được chữ Hán (trước đây trả tập rỗng)", () => {
  const t = tokens("聯準會看跌選擇權不靈了高盛警告");
  assert.ok(t.size > 0, "chữ Hán phải sinh ra token, nếu không jaccard luôn bằng 0");
  assert.ok(t.has("聯準"), "phải có bigram ký tự");
});

test("hai tiêu đề Hán giống hệt nhau thì gom được cụm", () => {
  const a = "「聯準會看跌選擇權」不靈了！高盛警告：通膨未明顯降溫前 Fed難降息撐美股";
  assert.equal(jaccard(tokens(a), tokens(a)), 1, "bản sao y hệt phải đạt 1.0");
});

test("hai tiêu đề Hán khác nhau thì KHÔNG gom nhầm", () => {
  const a = "聯準會看跌選擇權不靈了高盛警告通膨";
  const b = "日銀總裁未來仍根據每次會議時數據審視";
  assert.ok(jaccard(tokens(a), tokens(b)) < 0.38, "phải dưới ngưỡng gom cụm 0.38");
});

test("cluster() loại được bản sao tiếng Trung", () => {
  const title = "美股連二揚！輝達飆近12％領軍半導體強彈 費半重返萬點";
  const mk = (id, src) => ({ title, link: `https://x/${id}`, summary: "", date: new Date().toISOString(), source: src, sourceId: src, sourceWeight: 5 });
  const out = cluster([mk(1, "a"), mk(2, "b"), mk(3, "c")]);
  assert.equal(out.length, 1, "ba bản sao phải gom thành một cụm");
});

test("tiếng Anh vẫn gom cụm như cũ", () => {
  assert.ok(jaccard(tokens("Federal Reserve holds interest rates steady"),
                    tokens("Federal Reserve holds interest rate steady")) >= 0.38);
});

/* ─────────── 2. Chấm điểm từ khoá ─────────── */

test("hasTerm() khớp chữ Hán (không có ranh giới từ như tiếng Anh)", () => {
  assert.ok(hasTerm("川普會開除Fed理事庫克嗎？聯準會調查報告", "聯準會"));
  assert.ok(hasTerm("美股連二揚！輝達飆近12％", "輝達"));
});

test("hasTerm() không khớp nhầm giữa một từ tiếng Anh", () => {
  assert.ok(!hasTerm("the pineapple is ripe", "apple"), "'apple' không được khớp trong 'pineapple'");
});

test("hasTerm() vẫn nhận số nhiều", () => {
  assert.ok(hasTerm("Treasury Yields climb", "treasury yield"));
});

test("Anthropic phải nằm trong bảng CHẤM ĐIỂM, không chỉ bảng chuyên mục", () => {
  const all = KEYWORDS.flatMap(([, words]) => words);
  for (const name of ["anthropic", "claude"])
    assert.ok(all.includes(name), `thiếu "${name}" -> tin về nó bị loại (đã xảy ra: 1/34 được đăng)`);
});

test("tin về Anthropic đạt điểm đủ cao để được đăng", () => {
  const s = keywordScore("Anthropic slumps on first day in Nasdaq 100 as index support fades").score;
  assert.ok(s >= 6, `chỉ được ${s} điểm — dưới ngưỡng đăng`);
});

test("mỗi nhóm từ khoá đều có cả tiếng Anh lẫn tiếng Trung ở tầng điểm cao", () => {
  const top = KEYWORDS.filter(([w]) => w >= 9).flatMap(([, ws]) => ws);
  assert.ok(top.some(w => /[\u4e00-\u9fff]/.test(w)), "tầng điểm cao phải có từ khoá tiếng Trung");
  assert.ok(top.some(w => /^[a-z ]+$/.test(w)), "tầng điểm cao phải có từ khoá tiếng Anh");
});

/* ─────────── 3. Lọc rác ─────────── */

test("chặn bài báo giá tự sinh của 鉅亨網", () => {
  assert.ok(isJunk({ title: "盤中速報 - 康卡斯特(CMCSA-US)大漲5.01%，報26.82美元", link: "https://x/1" }));
});

test("chặn kết quả xổ số lẫn trong mục tài chính 中央社", () => {
  assert.ok(isJunk({ title: "今彩539第115305期 頭獎4注中獎", link: "https://x/2" }));
});

test("KHÔNG chặn nhầm tin có chữ 台股 nhưng nói về thị trường Mỹ", () => {
  assert.ok(!isJunk({ title: "輝達暫時過關激勵台美股齊揚，挑戰月線差一步", link: "https://x/3" }),
    'chặn theo cụm cụ thể, không được chặn cả chữ "台股"');
});

test("chặn bản tin thị trường Đài Loan nội địa", () => {
  assert.ok(isJunk({ title: "【1218台股盤後】三大法人買超208億元", link: "https://x/4" }));
});

/* ─────────── 4. Các trường phải đi theo từng dòng ─────────── */
// Kiểu lỗi đã lặp lại HAI LẦN: trường bị rơi âm thầm, bộ lọc dựa vào nó khớp 0 phần tử
// mà không báo lỗi gì.

test("cụm tin giữ sourceId — bộ lọc nguồn sơ cấp đọc trường này", async () => {
  // cluster() chỉ trả nhóm thô {tokens, items}; trường sourceId được dựng ở bước map
  // trong getNews, không export ra được, nên kiểm trên mã nguồn như với listCap.
  const src = await import("node:fs").then(m => m.promises.readFile("scripts/news.mjs", "utf8"));
  assert.ok(/sourceId:\s*lead\.sourceId/.test(src),
    "mất sourceId -> suất dành riêng cho nguồn sơ cấp khớp 0 tin (đã xảy ra: Fed 0/28)");
  assert.ok(/OFFICIAL[\s\S]{0,200}sourceId/.test(src),
    "bộ lọc nguồn sơ cấp phải lọc theo sourceId, không theo leadWeight (trường đó bị lược mất)");
});

test("movers.mjs có mang listCap theo từng dòng", async () => {
  const src = await import("node:fs").then(m => m.promises.readFile("scripts/movers.mjs", "utf8"));
  assert.ok(/listCap:\s*u\.listCap/.test(src),
    "bộ lọc vốn hoá lớn đọc r.listCap — không gán thì khớp 0 mã mà không báo lỗi");
});

/* ─────────── 5. Chia lô ─────────── */

test("phân tích điểm nóng phải chia lô, không gửi cả danh sách một lượt", async () => {
  const src = await import("node:fs").then(m => m.promises.readFile("scripts/llm.mjs", "utf8"));
  const fn = src.slice(src.indexOf("export async function analyseMovers"),
                       src.indexOf("/* ---------------- Hạ tầng gọi"));
  assert.ok(/LLM_MOVERS_BATCH|BATCH/.test(fn),
    "gửi 40 mã một lượt thì mô hình cắt cụt ở ~8 mục (đã xảy ra: 8/40)");
});

test("id cục bộ trong lô quy đổi đúng về chỉ số toàn cục", () => {
  // mô phỏng đúng phép tính trong analyseMovers
  const BATCH = 8, total = 40, out = new Map();
  for (let i = 0; i < total; i += BATCH)
    for (let k = 0; k < Math.min(BATCH, total - i); k++) out.set(i + k, k);
  assert.equal(out.size, 40);
  assert.equal(Math.min(...out.keys()), 0);
  assert.equal(Math.max(...out.keys()), 39);
});

/* ─────────── 6. Cấu hình không được hỏng ─────────── */

test("mọi nguồn tin đều có id, tên và url hợp lệ", () => {
  const ids = new Set();
  for (const f of FEEDS) {
    assert.ok(f.id && f.name && /^https?:\/\//.test(f.url), `nguồn hỏng: ${JSON.stringify(f)}`);
    assert.ok(!ids.has(f.id), `id trùng: ${f.id}`);
    ids.add(f.id);
  }
});

test("danh mục 30 mã, không trùng, có đủ nhóm", () => {
  const syms = WATCHLIST.map(w => w.sym);
  assert.equal(new Set(syms).size, syms.length, "có mã trùng trong danh mục");
  for (const w of WATCHLIST) assert.ok(w.grp, `${w.sym} thiếu nhóm`);
});

test("có nguồn sơ cấp để giữ suất riêng", () => {
  for (const id of ["fed", "sec"])
    assert.ok(FEEDS.some(f => f.id === id), `thiếu nguồn sơ cấp "${id}"`);
});

test("có nguồn tiếng Trung phồn thể", () => {
  assert.ok(FEEDS.filter(f => /cnyes|cna-fin|tvbs/.test(f.id)).length >= 3);
});

/* ─────────── 7. Phân tích RSS ─────────── */

test("parseFeed đọc được RSS có CDATA (nguồn tiếng Trung dùng kiểu này)", () => {
  const xml = `<rss><channel><item>
    <title><![CDATA[聯準會維持利率不變]]></title>
    <link>https://example.com/a</link>
    <pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate>
  </item></channel></rss>`;
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "聯準會維持利率不變");
});

test("cleanGoogleTitle cắt đuôi tên báo", () => {
  assert.equal(cleanGoogleTitle("美股連二揚！輝達飆近12％ - Yahoo股市"), "美股連二揚！輝達飆近12％");
});

test("stripTags bỏ thẻ HTML", () => {
  assert.equal(stripTags("<p>xin <b>chào</b></p>").trim(), "xin chào");
});
