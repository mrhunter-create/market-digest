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
  // Phải thật sự CẮT danh sách thành từng lô rồi lặp, chứ không chỉ có chữ "BATCH"
  // ở đâu đó — bản kiểm lỏng trước đây không bắt được khi tôi thử gỡ chia lô.
  assert.match(fn, /movers\.slice\(/, "phải cắt danh sách thành lô bằng .slice()");
  assert.match(fn, /\+=\s*BATCH/, "phải lặp theo bước BATCH");
  assert.match(fn, /i\s*\+\s*k|\bi \+ Number/, "phải quy đổi id cục bộ trong lô về chỉ số toàn cục");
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

/* ─────────── 8. Hành vi thật của việc chia lô ─────────── */
// Test tĩnh ở trên không bắt được trường hợp BATCH bị đặt bằng cả độ dài danh sách:
// mã vẫn "cắt lô" nhưng một lô chứa tất cả. Phải đo bằng hành vi: dựng một server giả,
// đếm xem analyseMovers gọi bao nhiêu lượt và phủ được bao nhiêu mã.

test("analyseMovers chia 40 mã thành nhiều lượt và phủ đủ 40", async () => {
  const { createServer } = await import("node:http");
  let calls = 0;
  const srv = createServer((req, res) => {
    let body = "";
    req.on("data", d => body += d);
    req.on("end", () => {
      calls++;
      // đếm số mục mô hình được hỏi trong lượt này, trả lời đúng từng ấy
      // prompt đánh số kiểu "[0] SYM ..." chứ không phải "0. "
      const n = (JSON.parse(body).messages.at(-1).content.match(/^\[\d+\]/gm) || []).length;
      const m = Array.from({ length: n }, (_, i) => ({ id: i, why: "lý do", spread: "lan toả" }));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ model: "giả", choices: [{ message: { content: JSON.stringify({ m }) } }] }));
    });
  });
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;

  const movers = Array.from({ length: 40 }, (_, i) => ({
    sym: `M${i}`, name: `Công ty ${i}`, sector: "Tech",
    changePct: 5 + i * 0.1, price: 100, kind: "gainers",
  }));

  const env = { ...process.env };
  Object.assign(process.env, {
    LLM_API_KEY: "test", LLM_BASE_URL: `http://127.0.0.1:${port}/v1`,
    LLM_GAP_MS: "0", LLM_MOVERS_BATCH: "8",
  });
  try {
    const { analyseMovers } = await import(`./llm.mjs?behaviour=${Date.now()}`);
    const out = await analyseMovers(movers, "sau giờ đóng cửa");
    const got = out.out ?? out.movers ?? out;
    const size = got instanceof Map ? got.size : Object.keys(got || {}).length;
    assert.ok(calls >= 4, `chỉ gọi ${calls} lượt cho 40 mã — gửi quá nhiều trong một lượt`);
    assert.equal(size, 40, `chỉ ${size}/40 mã có phân tích (đã xảy ra: 8/40)`);
  } finally {
    srv.close();
    for (const k of ["LLM_API_KEY", "LLM_BASE_URL", "LLM_GAP_MS", "LLM_MOVERS_BATCH"])
      if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k];
  }
});

/* ─────────── 9. Tự chẩn bản tin ─────────── */

import { checkHealth, healthBanner } from "./health.mjs";

// Bản tin khoẻ mạnh tối thiểu, dựng theo đúng hình dạng thật của bản 21/12.
const healthyDigest = () => ({
  mode: "full",
  verdict: "nhận định", ahead: "dự báo", chains: [{}, {}, {}],
  watchGroups: [{}, {}, {}, {}, {}, {}],
  stories: Array.from({ length: 24 }, (_, i) => ({ title: `t${i}`, titleVi: `tv${i}` })),
  movers: { gainers: Array.from({ length: 8 }, () => ({ why: "vì" })), losers: [], extended: [], swing: [], volume: [] },
  meta: { llmError: null, marketOk: 48 },
});

test("bản tin khoẻ thì không báo động", () => {
  const h = checkHealth(healthyDigest());
  assert.ok(h.ok, `báo động giả: ${JSON.stringify(h.problems)}`);
  assert.equal(healthBanner(h), null, "bản khoẻ không được hiện dải cảnh báo");
});

test("bắt được bản tin mất tiếng Việt", () => {
  const d = healthyDigest(); d.stories.forEach(s => delete s.titleVi);
  const h = checkHealth(d);
  assert.ok(!h.ok);
  assert.ok(h.problems.some(p => /tiếng Việt/.test(p.label)));
});

test("bắt được bản tin mất phân tích danh mục", () => {
  const d = healthyDigest(); d.watchGroups = [];
  assert.ok(checkHealth(d).problems.some(p => /danh mục/.test(p.label)));
});

test("bắt được đúng lỗi 8/40 điểm nóng", () => {
  const d = healthyDigest();
  d.movers.gainers = Array.from({ length: 40 }, (_, i) => (i < 8 ? { why: "vì" } : {}));
  const h = checkHealth(d);
  assert.ok(!h.ok, "8/40 mã có phân tích phải bị bắt");
  assert.ok(h.problems.some(p => p.got === "8/40"));
});

test("bắt được lỗi LLM và mất giá thị trường", () => {
  const d = healthyDigest(); d.meta.llmError = "hết hạn mức token/ngày của Groq"; d.meta.marketOk = 3;
  const h = checkHealth(d);
  assert.equal(h.problems.length, 2);
});

test("không có LLM thì bỏ qua các mục cần LLM, không báo động giả", () => {
  const d = healthyDigest();
  d.stories.forEach(s => delete s.titleVi);
  d.watchGroups = []; d.verdict = null; d.ahead = null; d.chains = [];
  const h = checkHealth(d, { llmEnabled: false });
  assert.ok(h.ok, `không có LLM mà vẫn báo động: ${JSON.stringify(h.problems)}`);
});

test("bản light bỏ qua phần dùng lại của bản full", () => {
  const d = healthyDigest();
  d.mode = "light"; d.watchGroups = []; d.chains = [];
  d.stories = d.stories.slice(0, 8);
  const h = checkHealth(d);
  assert.ok(h.ok, `bản light báo động nhầm: ${JSON.stringify(h.problems)}`);
});

test("bản light vẫn phải có nhận định và dự báo phiên tới", () => {
  const d = healthyDigest();
  d.mode = "light"; d.verdict = null; d.ahead = null;
  const h = checkHealth(d);
  assert.ok(!h.ok, "bản trước phiên mất dự báo thì phải báo động");
});

test("dải cảnh báo nêu đủ từng vấn đề", () => {
  const d = healthyDigest(); d.watchGroups = []; d.meta.marketOk = 0;
  const line = healthBanner(checkHealth(d));
  assert.match(line, /danh mục/);
  assert.match(line, /giá/);
});

/* ─────────── 10. Sổ dự đoán ─────────── */

import { nextTradingDay, targetSession, scoreCall, scoreLedger, recordCalls, pruneLedger, scoreboard }
  from "./predictions.mjs";

const MK = [
  { label: "S&P 500", changePct: 0.66 },
  { label: "VIX", changePct: -2.24 },
  { label: "Bitcoin", changePct: -3.68 },
  { label: "Vàng", changePct: 0 },
];
const WT = [{ sym: "NVDA", changePct: 0.16 }];

test("phiên kế tiếp bỏ qua cuối tuần", () => {
  assert.equal(nextTradingDay("2026-12-18"), "2026-12-21", "thứ Sáu -> thứ Hai");
  assert.equal(nextTradingDay("2026-12-21"), "2026-12-22");
});

test("bản trước phiên nhắm chính phiên hôm nay, bản tổng kết nhắm phiên sau", () => {
  assert.equal(targetSession("2026-12-22", "trước giờ mở cửa"), "2026-12-22");
  assert.equal(targetSession("2026-12-21", "sau giờ đóng cửa"), "2026-12-22");
});

test("chấm đúng hướng theo nhãn công cụ và theo mã danh mục", () => {
  assert.equal(scoreCall({ on: "S&P 500", dir: "up" }, MK, WT).result, "đúng");
  assert.equal(scoreCall({ on: "Bitcoin", dir: "up" }, MK, WT).result, "sai");
  assert.equal(scoreCall({ on: "NVDA", dir: "up" }, MK, WT).result, "đúng", "phải tra được cả mã danh mục");
});

test("phiên gần như đứng im tính là đi ngang, không tính sai", () => {
  const r = scoreCall({ on: "Vàng", dir: "up" }, MK, WT);
  assert.equal(r.result, "đi ngang", "đoán hướng của phiên không nhúc nhích là may rủi, chấm vào chỉ làm nhiễu");
});

test("công cụ không tra được thì không bị tính sai oan", () => {
  assert.equal(scoreCall({ on: "Không Tồn Tại", dir: "up" }, MK, WT).result, "không tra được");
});

test("bản trước phiên KHÔNG được chấm — phiên chưa đóng cửa", () => {
  const L = recordCalls([], { madeAt: "a", mode: "full", sessionDate: "2026-12-18",
    phase: "sau giờ đóng cửa", calls: [{ on: "S&P 500", dir: "up", conf: "cao" }] });
  const r = scoreLedger(L, { sessionDate: "2026-12-21", market: MK, watch: WT, phase: "trước giờ mở cửa" });
  assert.equal(r.justScored, null, "chấm trước khi phiên đóng cửa là chấm vào số liệu chưa phải kết quả");
});

test("bản sau đóng cửa chấm MỌI sổ chờ nhắm phiên đó", () => {
  let L = recordCalls([], { madeAt: "a", mode: "full", sessionDate: "2026-12-18",
    phase: "sau giờ đóng cửa", calls: [{ on: "S&P 500", dir: "up", conf: "cao" }] });
  L = recordCalls(L, { madeAt: "b", mode: "light", sessionDate: "2026-12-21",
    phase: "trước giờ mở cửa", calls: [{ on: "VIX", dir: "down", conf: "vừa" }] });
  const r = scoreLedger(L, { sessionDate: "2026-12-21", market: MK, watch: WT, phase: "sau giờ đóng cửa" });
  assert.equal(r.ledger.filter(e => e.scored).length, 2, "cả bản tổng kết hôm trước lẫn bản trước phiên đều nhắm phiên này");
});

test("chạy lại cùng chế độ trong một phiên thì thay, không nhân đôi", () => {
  let L = recordCalls([], { madeAt: "a", mode: "full", sessionDate: "2026-12-21", phase: "sau giờ đóng cửa",
    calls: [{ on: "S&P 500", dir: "up", conf: "cao" }] });
  L = recordCalls(L, { madeAt: "b", mode: "full", sessionDate: "2026-12-21", phase: "sau giờ đóng cửa",
    calls: [{ on: "VIX", dir: "down", conf: "cao" }] });
  assert.equal(L.length, 1);
  assert.equal(L[0].madeAt, "b");
});

test("sổ đã chấm thì không bị chấm đè lần nữa", () => {
  let L = recordCalls([], { madeAt: "a", mode: "full", sessionDate: "2026-12-18",
    phase: "sau giờ đóng cửa", calls: [{ on: "S&P 500", dir: "up", conf: "cao" }] });
  L = scoreLedger(L, { sessionDate: "2026-12-21", market: MK, watch: WT, phase: "sau giờ đóng cửa" }).ledger;
  const first = L[0].scored.at;
  L = scoreLedger(L, { sessionDate: "2026-12-21", market: MK, watch: WT, phase: "sau giờ đóng cửa" }).ledger;
  assert.equal(L[0].scored.at, first);
});

test("sổ chưa chấm được quá hạn thì bỏ, sổ đã chấm thì giữ", () => {
  const old = [{ madeAt: "x", mode: "full", sessionDate: "2026-11-01", target: "2026-11-02", calls: [], scored: null },
               { madeAt: "y", mode: "full", sessionDate: "2026-11-01", target: "2026-11-02", calls: [], scored: { hits: 1, counted: 1 } }];
  const kept = pruneLedger(old, "2026-12-22");
  assert.equal(kept.length, 1);
  assert.ok(kept[0].scored, "sổ đã chấm phải được giữ để tính thành tích");
});

test("bảng thành tích tách theo độ tự tin", () => {
  let L = recordCalls([], { madeAt: "a", mode: "full", sessionDate: "2026-12-18", phase: "sau giờ đóng cửa",
    calls: [{ on: "S&P 500", dir: "up", conf: "cao" }, { on: "VIX", dir: "down", conf: "cao" },
            { on: "Bitcoin", dir: "up", conf: "thấp" }, { on: "Vàng", dir: "up", conf: "vừa" }] });
  L = scoreLedger(L, { sessionDate: "2026-12-21", market: MK, watch: WT, phase: "sau giờ đóng cửa" }).ledger;
  const b = scoreboard(L);
  assert.equal(b.total, 3, "mục đi ngang không được tính vào tổng");
  assert.equal(b.rate, 67);
  assert.equal(b.byConf["cao"].rate, 100);
  assert.equal(b.byConf["thấp"].rate, 0);
});

test("chưa có gì được chấm thì không có bảng thành tích (không bịa số)", () => {
  assert.equal(scoreboard([]), null);
  assert.equal(scoreboard([{ scored: null, calls: [] }]), null);
});

/* ─────────── 11. Phân tán nguồn tin ─────────── */

test("không nhà cung cấp nào nắm quá một phần ba số nguồn", () => {
  const hosts = {};
  for (const f of FEEDS) {
    const h = new URL(f.url).hostname.replace(/^www\./, "");
    hosts[h] = (hosts[h] || 0) + 1;
  }
  const [worst, n] = Object.entries(hosts).sort((a, b) => b[1] - a[1])[0];
  assert.ok(n / FEEDS.length <= 0.34,
    `${worst} nắm ${n}/${FEEDS.length} nguồn — một nhà cung cấp chết là mất quá nhiều`);
});

test("có nguồn tiếng Anh TRỰC TIẾP, không đi vòng qua Google", () => {
  const direct = FEEDS.filter(f => !/news\.google\.com|feedburner/.test(f.url)
    && /dowjones|cnbc|bbci|marketwatch|federalreserve|sec\.gov/.test(f.url));
  assert.ok(direct.length >= 10, `chỉ có ${direct.length} nguồn tiếng Anh trực tiếp`);
});

test("có nguồn tiếng Trung TRỰC TIẾP trên nhiều máy chủ khác nhau", () => {
  const zh = FEEDS.filter(f => /cnyes|udn/.test(f.url));
  const hosts = new Set(zh.map(f => new URL(f.url).hostname));
  assert.ok(hosts.size >= 2,
    "tin tiếng Trung dồn hết vào một máy chủ thì máy đó chết là mất sạch");
});

test("WSJ đi đường trực tiếp, không còn vòng qua Google News", () => {
  assert.ok(FEEDS.some(f => f.id === "wsj-mkt"), "thiếu WSJ trực tiếp");
  assert.ok(!FEEDS.some(f => f.id === "gn-wsj"), "vẫn còn đường vòng gn-wsj");
});

/* ─────────── 12. Chuỗi nhiều nhà cung cấp LLM ─────────── */
// Sự cố tệ nhất từng gặp: hết hạn mức token/NGÀY của Groq -> bản tin treo 6 tiếng rồi ra
// tay trắng, vì chỉ có một chỗ để gọi. Các test dưới đây chứng minh nay nó rơi sang nhà
// cung cấp kế tiếp thay vì chết cả bản tin.

import { createServer } from "node:http";

// Server giả: trả theo kịch bản, đếm số lượt bị gọi, tự đóng khi xong.
async function fakeLLM(handler) {
  const srv = createServer((req, res) => {
    let body = "";
    req.on("data", d => body += d);
    req.on("end", () => { srv.hits++; handler(res, JSON.parse(body || "{}"), srv.hits); });
  });
  srv.hits = 0;
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  srv.url = `http://127.0.0.1:${srv.address().port}/v1`;
  return srv;
}
const okReply = (res, body) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ model: body.model, usage: { prompt_tokens: 120, completion_tokens: 60 },
    choices: [{ message: { content: JSON.stringify({ verdict: "xong", chains: [], overlooked: [], ahead: "x", calls: [] }) } }] }));
};
const quotaReply = res => {
  res.writeHead(429, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: { message: "Rate limit reached: tokens per day (TPD) exceeded" } }));
};

async function withProviders(env, fn) {
  const saved = { ...process.env };
  Object.assign(process.env, env, { LLM_GAP_MS: "0" });
  try { return await fn(await import(`./llm.mjs?p=${Math.random()}`)); }
  finally {
    for (const k of Object.keys(env)) {
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    }
  }
}
const edit = m => m.editorialize({ market: [], stories: [], calendar: { date: "2026-12-24", economic: [], earnings: [] },
  signals: [], watch: [], groups: [], skipDeep: true, groupNews: {}, sessionDate: "2026-12-24" });

test("hết hạn mức ngày ở nhà thứ nhất thì rơi sang nhà thứ hai", async () => {
  const A = await fakeLLM(quotaReply);        // Groq: hết hạn mức ngày
  const B = await fakeLLM(okReply);           // Cloudflare: bình thường
  try {
    const r = await withProviders({
      LLM_API_KEY: "a", LLM_BASE_URL: A.url,
      CF_API_TOKEN: "b", CF_BASE_URL: B.url, CF_ACCOUNT_ID: "acct",
    }, async m => {
      assert.deepEqual(m.llmProviders(), ["groq", "cloudflare"]);
      return edit(m);
    });
    assert.equal(r.verdict, "xong", "phải lấy được kết quả từ nhà thứ hai");
    assert.equal(A.hits, 1, "nhà hết hạn mức chỉ bị gọi MỘT lần rồi bỏ, không thử hết model của nó");
    assert.ok(B.hits >= 1, "nhà thứ hai phải được gọi");
  } finally { A.close(); B.close(); }
});

test("cả hai nhà đều hết hạn mức thì báo lỗi, không treo", async () => {
  const A = await fakeLLM(quotaReply);
  const B = await fakeLLM(quotaReply);
  try {
    const r = await withProviders({
      LLM_API_KEY: "a", LLM_BASE_URL: A.url,
      CF_API_TOKEN: "b", CF_BASE_URL: B.url, CF_ACCOUNT_ID: "acct",
    }, edit);
    assert.equal(r.verdict, null);
    assert.ok(r.llmError, "phải ghi lại lỗi để bộ tự chẩn bắt được");
    assert.equal(A.hits, 1); assert.equal(B.hits, 1);
  } finally { A.close(); B.close(); }
});

test("một nhà hết hạn mức thì KHÔNG bị gọi lại ở các lượt sau", async () => {
  const A = await fakeLLM(quotaReply);
  const B = await fakeLLM(okReply);
  try {
    await withProviders({
      LLM_API_KEY: "a", LLM_BASE_URL: A.url,
      CF_API_TOKEN: "b", CF_BASE_URL: B.url, CF_ACCOUNT_ID: "acct",
    }, async m => {
      // skipDeep:false -> nhiều lượt gọi hơn
      await m.editorialize({ market: [], stories: [{ title: "t", link: "l", source: "s", sourceId: "x", category: "policy", score: 9 }],
        calendar: { date: "2026-12-24", economic: [], earnings: [] }, signals: [], watch: [], groups: [],
        skipDeep: false, groupNews: {}, sessionDate: "2026-12-24" });
    });
    assert.equal(A.hits, 1, `nhà chết bị gọi lại ${A.hits} lần — mỗi lượt phí một vòng chờ`);
    assert.ok(B.hits >= 2, "các lượt sau phải đi thẳng sang nhà còn sống");
  } finally { A.close(); B.close(); }
});

test("đếm được token thực tiêu thụ theo từng nhà cung cấp", async () => {
  const B = await fakeLLM(okReply);
  try {
    const u = await withProviders({ CF_API_TOKEN: "b", CF_BASE_URL: B.url, CF_ACCOUNT_ID: "acct" },
      async m => { await edit(m); return m.llmUsage(); });
    assert.ok(u.cloudflare, "phải ghi lượng dùng cho cloudflare");
    assert.ok(u.cloudflare.out > 0, "không đo thì không biết có vừa hạn mức miễn phí không");
  } finally { B.close(); }
});

test("không có khoá nào thì không có nhà cung cấp nào, bản tin vẫn ra", async () => {
  const r = await withProviders({ LLM_API_KEY: "", GROQ_API_KEY: "", CF_API_TOKEN: "", OPENROUTER_API_KEY: "" },
    async m => { assert.equal(m.llmEnabled(), false); return edit(m); });
  assert.equal(r.verdict, null, "không có LLM thì bản tin vẫn ra, chỉ là không có phân tích");
});

/* ─────────── 13. Tự chẩn phải đo hậu quả, không đo chuỗi lỗi ─────────── */
// Ngày 23/12: một lô tin lỗi JSON rồi hệ thống tự thử lại thành công. Nội dung đầy đủ
// (22/22 tiếng Việt, 24/24 điểm nóng), vậy mà bản tin bị đánh hỏng, bước báo động làm
// đỏ job build, và vì một bước hỏng chặn các bước sau nên CẢ TRANG không được cập nhật.

test("lỗi LLM thoáng qua đã tự khắc phục thì không tính là hỏng", () => {
  const d = healthyDigest();
  d.meta.llmError = "tin 1/3/openai/gpt-oss-120b: Expected ',' or ']' after array element";
  const h = checkHealth(d);
  assert.ok(h.ok, `một lô lỗi rồi tự hồi phục không phải bản tin tàn tật: ${JSON.stringify(h.problems)}`);
});

test("nhưng lỗi hết hạn mức thì vẫn phải báo động", () => {
  const d = healthyDigest();
  d.meta.llmError = "phân tích: bỏ qua — groq: hết hạn mức ngày";
  assert.ok(!checkHealth(d).ok, "hết hạn mức là lỗi hệ thống, phải báo");
});

test("nhiều lượt cùng hỏng thì vẫn phải báo động", () => {
  const d = healthyDigest();
  d.meta.llmError = ["a: hỏng", "b: hỏng", "c: hỏng"].join(" | ");
  assert.ok(!checkHealth(d).ok, "3 lượt hỏng không còn là chuyện ngẫu nhiên");
});

test("nội dung thiếu thật thì vẫn bị bắt, dù không có lỗi LLM nào", () => {
  const d = healthyDigest();
  d.watchGroups = []; d.meta.llmError = null;
  assert.ok(!checkHealth(d).ok, "nới lỏng lỗi LLM không được làm mù các mục đo nội dung");
});

test("bước báo động KHÔNG được nằm trong job build (nó chặn việc đăng trang)", async () => {
  const yml = await import("node:fs").then(m => m.promises.readFile(".github/workflows/digest.yml", "utf8"));
  // Bỏ dòng chú thích trước khi so, nếu không chính lời giải thích đặt ngay trên job
  // alert lại bị tính là một bước nằm trong build.
  const code = yml.split("\n").filter(l => !/^\s*#/.test(l)).join("\n");
  const build = code.slice(code.indexOf("  build:"), code.indexOf("  alert:"));
  assert.ok(!/Báo động|tự chẩn của bản tin/i.test(build),
    "một bước thất bại chặn mọi bước sau nó -> trang không được cập nhật (đã xảy ra 23/12)");
  assert.match(yml, /^  alert:$/m, "phải có job alert riêng");
  assert.match(yml, /needs: build/, "job alert phải chạy sau build");
});

test("nhà cung cấp không nhận json_object thì tự lui về JSON thường", async () => {
  // Tài liệu Cloudflare không nói rõ có hỗ trợ response_format hay không, mà cả hệ thống
  // phụ thuộc vào JSON. Mỗi nơi lại báo lỗi một kiểu, nên phải nhận diện rộng.
  let withJson = 0, withoutJson = 0;
  const srv = await fakeLLM((res, body) => {
    if (body.response_format) {
      withJson++;
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "response_format is not supported by this model" } }));
    } else {
      withoutJson++;
      okReply(res, body);
    }
  });
  try {
    const r = await withProviders({ CF_ACCOUNT_ID: "a", CF_API_TOKEN: "t", CF_BASE_URL: srv.url,
      LLM_API_KEY: "", GROQ_API_KEY: "" }, edit);
    assert.equal(r.verdict, "xong", "phải lấy được kết quả dù không dùng được chế độ JSON");
    assert.ok(withJson >= 1 && withoutJson >= 1, "phải thử json_object trước rồi mới lui");
  } finally { srv.close(); }
});

test("workflow truyền khoá của mọi nhà cung cấp vào bước tổng hợp", async () => {
  const yml = await import("node:fs").then(m => m.promises.readFile(".github/workflows/digest.yml", "utf8"));
  for (const k of ["LLM_API_KEY", "CF_ACCOUNT_ID", "CF_API_TOKEN", "OPENROUTER_API_KEY"])
    assert.match(yml, new RegExp(`${k}:\\s*\\$\\{\\{\\s*secrets\\.${k}`),
      `thiếu ${k} — khai báo secret trên GitHub thôi chưa đủ, phải truyền vào bước chạy`);
});

/* ─────────── 14. Công tắc chọn nhà cung cấp không được thành bẫy ─────────── */
// Ngày 23/12: gõ "Cloudflare" viết hoa vào ô only làm PROVIDERS rỗng -> cả tầng LLM biến
// mất -> bản tin ra không có tiếng Việt, không phân tích, không dự đoán, mà vẫn tự chấm
// "đạt 3/3" vì bộ tự chẩn thấy không có nhà cung cấp thì bỏ qua các mục cần LLM.

test("LLM_ONLY không phân biệt chữ hoa chữ thường", async () => {
  for (const v of ["cloudflare", "Cloudflare", "CLOUDFLARE", " CloudFlare "]) {
    await withProviders({ LLM_API_KEY: "k", CF_ACCOUNT_ID: "a", CF_API_TOKEN: "t", LLM_ONLY: v },
      async m => assert.deepEqual(m.llmProviders(), ["cloudflare"], `"${v}" phải nhận ra`));
  }
});

test("tên không nhận ra thì GIỮ cả chuỗi và kêu to, không tắt sạch", async () => {
  await withProviders({ LLM_API_KEY: "k", CF_ACCOUNT_ID: "a", CF_API_TOKEN: "t", LLM_ONLY: "clouflare" },
    async m => {
      assert.deepEqual(m.llmProviders(), ["groq", "cloudflare"], "gõ sai không được làm mất nhà cung cấp");
      assert.ok(m.llmConfigError(), "phải ghi lại lỗi cấu hình để bộ tự chẩn bắt");
    });
});

test("có khoá mà không nhà cung cấp nào dùng được thì báo lỗi cấu hình", async () => {
  // CF_API_TOKEN có nhưng thiếu CF_ACCOUNT_ID -> base rỗng -> bị loại
  await withProviders({ LLM_API_KEY: "", GROQ_API_KEY: "", CF_API_TOKEN: "t", CF_ACCOUNT_ID: "" },
    async m => {
      assert.deepEqual(m.llmProviders(), []);
      assert.ok(m.llmConfigError(), "có khoá mà không dùng được là cấu hình sai, phải báo");
    });
});

test("không đặt khoá nào thì KHÔNG phải lỗi cấu hình", async () => {
  await withProviders({ LLM_API_KEY: "", GROQ_API_KEY: "", CF_API_TOKEN: "", CF_ACCOUNT_ID: "", OPENROUTER_API_KEY: "" },
    async m => assert.equal(m.llmConfigError(), null, "cố ý không dùng LLM là lựa chọn hợp lệ"));
});

test("bộ tự chẩn phải bắt lỗi cấu hình LLM, không được chấm 'đạt'", () => {
  const d = healthyDigest();
  d.meta.llmConfigError = 'LLM_ONLY="Cloudflare" không khớp nhà cung cấp nào';
  const h = checkHealth(d, { llmEnabled: false });   // đúng tình huống 23/12
  assert.ok(!h.ok, "cấu hình sai mà chấm đạt thì bộ tự chẩn vô dụng");
  assert.ok(h.problems.some(p => /cấu hình/.test(p.label)));
});

/* ─────────── 15. Canary: tự kiểm nhà dự phòng mỗi phiên ─────────── */
// Nhà dự phòng chỉ được gọi khi nhà chính chết, nên nếu nó hỏng thì ta chỉ phát hiện
// đúng vào lúc tệ nhất. Công tắc bấm tay không giải quyết được — nó chỉ kiểm tra khi có
// người nhớ ra mà bấm, và chính nó vừa là nguồn gây lỗi (gõ hoa một chữ là tắt sạch).

test("canary phát hiện nhà dự phòng còn sống hay đã hỏng", async () => {
  const alive = await fakeLLM((res, body) => okReply(res, body));
  const broken = await fakeLLM(res => { res.writeHead(401); res.end("Unauthorized"); });
  try {
    await withProviders({ LLM_API_KEY: "k", CF_ACCOUNT_ID: "a", CF_API_TOKEN: "t", CF_BASE_URL: alive.url,
      OPENROUTER_API_KEY: "o", OR_BASE_URL: broken.url }, async m => {
      const p = await m.pingProviders();
      assert.equal(p.cloudflare.ok, true);
      assert.equal(p.openrouter.ok, false);
      assert.match(p.openrouter.error, /401/);
    });
  } finally { alive.close(); broken.close(); }
});

test("canary KHÔNG thử nhà cung cấp chính (nó vừa được dùng thật rồi)", async () => {
  const srv = await fakeLLM((res, body) => okReply(res, body));
  try {
    await withProviders({ LLM_API_KEY: "k", LLM_BASE_URL: srv.url, CF_API_TOKEN: "", CF_ACCOUNT_ID: "" },
      async m => assert.deepEqual(await m.pingProviders(), {}, "chỉ có một nhà thì không cần canary"));
  } finally { srv.close(); }
});

test("canary nhận ra nhà sống nhưng không hỗ trợ json_object", async () => {
  // Chính là điều chưa xác minh được với Cloudflare: tài liệu không nói rõ.
  const srv = await fakeLLM((res, body) => {
    if (body.response_format) { res.writeHead(400); res.end("response_format not supported"); }
    else okReply(res, body);
  });
  try {
    await withProviders({ LLM_API_KEY: "k", CF_ACCOUNT_ID: "a", CF_API_TOKEN: "t", CF_BASE_URL: srv.url },
      async m => {
        const p = await m.pingProviders();
        assert.equal(p.cloudflare.ok, true, "vẫn phải coi là sống");
        assert.equal(p.cloudflare.json, false, "và phải ghi rõ là không nhận json_object");
      });
  } finally { srv.close(); }
});

test("bộ tự chẩn báo khi nhà dự phòng hỏng", () => {
  const d = healthyDigest();
  d.meta.llmPing = { cloudflare: { ok: false, error: "HTTP 401" } };
  const h = checkHealth(d);
  assert.ok(!h.ok, "dự phòng hỏng phải thấy được TRƯỚC khi cần tới nó");
  assert.ok(h.problems.some(p => /dự phòng/.test(p.label)));
});

test("dự phòng còn sống thì không báo gì", () => {
  const d = healthyDigest();
  d.meta.llmPing = { cloudflare: { ok: true, json: true, ms: 300 } };
  assert.ok(checkHealth(d).ok);
});

/* ─────────── 16. Thứ tự khai báo trong build.mjs ─────────── */
// Lỗi thật 23/12: `let llmPing` đặt SAU `const digest = {...}` dùng nó. Cú pháp hợp lệ,
// node --check sạch, 74 test đơn vị đạt — mà build vỡ ngay trên GitHub vì vùng chết của
// let. Chốt chặn rẻ; chốt chặn thật là scripts/smoke.mjs, chạy build từ đầu tới cuối.
test("biến dùng trong digest phải được khai báo trước khi dựng digest", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("./build.mjs", import.meta.url), "utf8");
  const atDigest = src.indexOf("const digest = {");
  assert.ok(atDigest > 0);
  const head = src.slice(0, atDigest);
  const body = src.slice(atDigest, src.indexOf("\n  };", atDigest));
  for (const name of [...body.matchAll(/^\s{6}(\w+),$/gm)].map(m => m[1])) {
    assert.ok(new RegExp(`\\b(let|const|var|function)\\s+${name}\\b`).test(head),
      `"${name}" dùng trong digest nhưng không khai báo phía trên — vùng chết của let`);
  }
});

/* ─────────── 17. Bản đồ ngành toàn thị trường ─────────── */
// Mỗi phiên đã quét ~2.600 mã và mỗi dòng đã mang sẵn ngành lẫn vốn hoá, nhưng trang chỉ
// hiện 8 mã đầu mỗi bảng. Gom lại thành bức tranh ngành không tốn thêm lượt gọi nào.
// Giá trị thật nằm ở chỗ TRUNG VỊ lệch khỏi GIA QUYỀN: ngành xanh nhờ vài ông lớn trong
// khi đa số cổ phiếu đỏ là tín hiệu hoàn toàn khác với ngành xanh đều.
const mkRows = (n, sector, pct, cap = 1e9) =>
  Array.from({ length: n }, (_, i) => ({ sym: `${sector[0]}${i}`, name: `${sector} ${i}`,
    sector, changePct: typeof pct === "function" ? pct(i) : pct, listCap: cap }));

test("gom đúng số mã tăng giảm và trung vị theo ngành", async () => {
  const { sectorMap } = await import("./movers.mjs");
  const rows = [...mkRows(30, "Technology", i => (i < 9 ? 2 : -1)), ...mkRows(30, "Energy", 1)];
  const b = sectorMap(rows);
  const tech = b.sectors.find(s => s.name === "Technology");
  assert.equal(tech.count, 30);
  assert.equal(tech.up, 9);
  assert.equal(tech.down, 21);
  assert.equal(tech.med, -1, "đa số giảm thì trung vị phải âm");
  assert.equal(b.up, 39);
  assert.equal(b.down, 21);
});

test("gia quyền vốn hoá tách khỏi trung vị khi vài ông lớn gánh ngành", async () => {
  const { sectorMap } = await import("./movers.mjs");
  // 29 mã nhỏ giảm 1%, một mã khổng lồ tăng 10% -> trung vị âm, gia quyền dương.
  const rows = [...mkRows(29, "Technology", -1, 1e9),
    { sym: "BIG", name: "Khổng lồ", sector: "Technology", changePct: 10, listCap: 3e12 },
    ...mkRows(20, "Energy", 0.5)];
  const t = sectorMap(rows).sectors.find(s => s.name === "Technology");
  assert.equal(t.med, -1);
  assert.ok(t.wAvg > 9, `gia quyền phải theo ông lớn, nhận ${t.wAvg}`);
  assert.equal(t.lead.sym, "BIG", "đầu tàu là mã tác động mạnh nhất lên ngành");
});

test("bỏ qua mã thiếu ngành hoặc thiếu biến động, không ném lỗi", async () => {
  const { sectorMap } = await import("./movers.mjs");
  const rows = [...mkRows(60, "Finance", 1),
    { sym: "X", sector: "", changePct: 5, listCap: 1e9 },
    { sym: "Y", sector: "Finance", changePct: null, listCap: 1e9 },
    { sym: "Z", sector: "Finance", changePct: 2, listCap: null }];
  const b = sectorMap(rows);
  assert.equal(b.counted, 61, "chỉ đếm mã có cả ngành lẫn biến động");
  assert.ok(b.sectors.every(s => s.wAvg != null), "vốn hoá rỗng không được làm hỏng gia quyền");
});

test("quá ít mã thì KHÔNG dựng bản đồ — con số sẽ không nói lên gì", async () => {
  const { sectorMap } = await import("./movers.mjs");
  assert.equal(sectorMap(mkRows(20, "Technology", 1)), null);
  assert.equal(sectorMap([]), null);
});

test("ngành quá nhỏ bị loại khỏi bảng, nhưng vẫn tính vào tổng", async () => {
  const { sectorMap } = await import("./movers.mjs");
  const b = sectorMap([...mkRows(60, "Finance", 1), ...mkRows(3, "Miscellaneous", -9)]);
  assert.ok(!b.sectors.some(s => s.name === "Miscellaneous"), "3 mã không đủ để nói về một ngành");
  assert.equal(b.counted, 63, "nhưng vẫn nằm trong độ rộng toàn thị trường");
});

test("độ rộng thị trường phải THỰC SỰ tới được prompt phân tích", async () => {
  // Cùng loại bẫy với listCap và leadWeight: trường bị rơi giữa đường thì không ai báo,
  // prompt vẫn chạy, nội dung vẫn ra — chỉ là nghèo đi mà không ai biết. Bắt bằng cách
  // chặn đúng lượt gọi đầu tiên và đọc những gì thật sự được gửi đi.
  let seen = null;
  const srv = await fakeLLM((res, body) => { seen ??= JSON.stringify(body); okReply(res, body); });
  try {
    await withProviders({ LLM_API_KEY: "k", LLM_BASE_URL: srv.url, CF_API_TOKEN: "", CF_ACCOUNT_ID: "" },
      async m => {
        await m.editorialize({
          market: [{ ok: true, g: "core", label: "S&P 500", changePct: 0.5 }],
          stories: [{ title: "tin thử", sources: ["x"], summary: "" }],
          sessionDate: "2026-12-23", skipDeep: true,
          breadth: { counted: 1800, up: 1100, down: 700, breadth: 0.61, med: 0.3, big5: 20,
            sectors: [{ name: "Technology", count: 300, up: 100, down: 200,
              breadth: 0.33, med: -0.5, wAvg: 0.9, lead: { sym: "ANT", changePct: 10 } }] },
        });
        assert.ok(seen, "phải có lượt gọi");
        assert.match(seen, /ĐỘ RỘNG TOÀN THỊ TRƯỜNG/, "khối độ rộng không tới được prompt");
        assert.match(seen, /1800 mã/);
        assert.match(seen, /Technology/);
        assert.match(seen, /vốn hoá lớn kéo ngành LÊN/, "phải nêu rõ chỗ trung vị lệch khỏi gia quyền");
      });
  } finally { srv.close(); }
});
