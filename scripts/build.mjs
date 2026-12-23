import { writeFile, readFile, mkdir, readdir, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { getMarket, getWatchQuotes } from "./market.mjs";
import { getNews, matchWatchlist, fetchTickerNews, matchThemes, matchMovers } from "./news.mjs";
import { getMovers } from "./movers.mjs";
import { getCalendar } from "./calendar.mjs";
import { computeSignals } from "./signals.mjs";
import { editorialize, analyseMovers, llmEnabled, llmUsage, llmProviders, llmConfigError, pingProviders } from "./llm.mjs";
import { CATEGORIES, FEEDS, TICKER_GROUPS, WATCHLIST, WATCH_GROUPS } from "./sources.mjs";
import { checkHealth } from "./health.mjs";
import { recordCalls, scoreLedger, pruneLedger, scoreboard } from "./predictions.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "public", "data");

const inZone = (d, timeZone) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; }
}

async function main() {
  const now = new Date();
  // Bản tin gắn theo NGÀY PHIÊN Mỹ, không phải ngày chạy ở Đài Loan.
  const sessionDate = inZone(now, "America/New_York");
  // Cuối tuần: không có phiên cổ phiếu, giá cổ phiếu là giá chốt thứ Sáu. Vẫn chạy vì
  // tin không nghỉ, BTC/ETH giao dịch 24/7, và futures mở lại tối Chủ nhật giờ Mỹ.
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(now);
  const weekend = weekday === "Sat" || weekday === "Sun";

  console.log(`Bản tin ${weekend ? "cuối tuần" : "phiên"} ${sessionDate} — chạy lúc ${now.toISOString()}`);

  // Hai lịch cùng chạy: Cloudflare đúng 23:00 UTC, cron GitHub trễ 10-17 tiếng. Giữ cả
  // hai để có dự phòng, nhưng nếu vừa sinh xong trong FRESH_HOURS giờ qua thì bỏ qua —
  // nếu không bản muộn sẽ đè bản buổi sáng, lại còn gán sai ngày phiên vì lúc đó phiên
  // Mỹ của ngày mới chưa đóng cửa. FORCE_BUILD=1 để chạy bất chấp.
  // light = làm mới tin + giá + nhận định phiên, dùng lại phân tích sâu của lần full
  // gần nhất. full = làm tất, tốn ~47k token nên chỉ chạy 1 lần/ngày.
  const MODE = (process.env.MODE || "full").toLowerCase() === "light" ? "light" : "full";
  console.log(`  chế độ: ${MODE}`);

  // Ngưỡng này CHỈ dành cho cron dự phòng của GitHub (event `schedule`), vốn trễ
  // 10-17 tiếng và sẽ đè bản buổi sáng. Lần chạy do Cloudflare hoặc do người bấm
  // (workflow_dispatch) luôn được chạy — trước đây áp cho tất cả, nên một lần chạy
  // thử buổi chiều đã chặn luôn bản tin 07:00 sáng hôm sau.
  const FRESH_HOURS = Number(process.env.FRESH_HOURS || 20);
  const isBackupCron = process.env.GH_EVENT === "schedule";
  if (isBackupCron && !process.env.FORCE_BUILD) {
    const prev = await readJson(join(DATA, "latest.json"), null);
    const prevAt = prev?.generatedAt ? Date.parse(prev.generatedAt) : null;
    if (prevAt) {
      const hours = (now.getTime() - prevAt) / 3600e3;
      if (hours < FRESH_HOURS) {
        console.log(`⏭  Cron dự phòng: bản tin gần nhất mới ${hours.toFixed(1)} giờ trước (ngưỡng ${FRESH_HOURS}h) — bỏ qua.`);
        console.log("   Cloudflare đang chạy bình thường nên không cần sinh lại.");
        return;
      }
    }
  }

  console.log("• Lấy số liệu chốt phiên…");
  const market = await getMarket();
  const okCount = market.filter(m => m.ok).length;
  console.log(`  ${okCount}/${market.length} mã`);

  console.log("• Quét tin…");
  const news = await getNews(now);
  console.log(`  quét ${news.scanned} • trong cửa sổ ${news.kept} • cụm ${news.clustered} • liên quan ${news.relevant} • chọn ${news.stories.length}`);

  const signals = computeSignals(market);
  console.log(`  ${signals.length} tín hiệu suy ra`);

  console.log("• Danh mục theo dõi…");
  const quotes = await getWatchQuotes();
  const matched = matchWatchlist(news.allClusters, WATCHLIST);
  const watch = matched.map(m => ({ ...m, ...(quotes.find(q => q.sym === m.sym) || {}) }));
  const noNews = watch.filter(w => !w.stories.length);
  console.log(`  ${quotes.filter(q => q.ok).length}/${WATCHLIST.length} mã có giá • ${watch.length - noNews.length} mã có tin trong ngày • ${noNews.length} mã tìm tin gần nhất…`);
  // Mã không có tin trong ngày: tìm tin 7 ngày gần nhất theo mã, tuần tự để không bị Yahoo chặn.
  let filled = 0;
  for (const w of noNews) {
    w.stories = await fetchTickerNews(w.sym, w.label, { now });
    if (w.stories.length) filled++;
    await new Promise(r => setTimeout(r, 700));
  }
  console.log(`  ${filled}/${noNews.length} mã có tin gần nhất`);
  // Tin NGÀNH cho từng nhóm — quốc phòng chạy theo tin chiến tranh dù không có tin công ty.
  const groupNews = Object.fromEntries(WATCH_GROUPS.map(g => [g.id, matchThemes(news.allClusters, g.themes)]));
  console.log(`  tin ngành: ${WATCH_GROUPS.map(g => `${g.id} ${groupNews[g.id].length}`).join(", ")}`);

  console.log("• Quét điểm nóng toàn thị trường Mỹ…");
  let movers = await getMovers().catch(e => (console.warn(`  ! điểm nóng: ${e.message}`), null));
  if (movers) {
    // Gộp bốn nhóm, khử trùng mã, rồi khớp tin — một mã có thể vừa tăng mạnh vừa đột biến khối lượng.
    const seen = new Set();
    const pick = [];
    for (const [kind, rows] of [["gainer", movers.gainers], ["loser", movers.losers],
                                ["swing", movers.swing], ["volume", movers.volume],
                                ["extended", movers.extended]]) {
      for (const r of rows) {
        if (seen.has(r.sym)) continue;
        seen.add(r.sym);
        pick.push({ ...r, kind });
      }
    }
    const withNews = matchMovers(news.allClusters, pick);
    const bySym = new Map(withNews.map(m => [m.sym, m]));
    const attach = rows => rows.map(r => bySym.get(r.sym) || r);
    movers = { ...movers, gainers: attach(movers.gainers), losers: attach(movers.losers),
               swing: attach(movers.swing), volume: attach(movers.volume),
               extended: attach(movers.extended), picked: withNews };
    console.log(`  ${movers.scanned} mã • ${movers.session} • ${withNews.length} điểm nóng • ${withNews.filter(m => m.stories.length).length} có tin`);
  }

  console.log("• Lấy lịch phiên tới…");
  const calendar = await getCalendar(now).catch(e => (console.warn(`  ! lịch: ${e.message}`), null));
  console.log(calendar
    ? `  ${calendar.date}: ${calendar.economic.length} sự kiện vĩ mô, ${calendar.earnings.length} báo cáo lợi nhuận`
    : "  (không có lịch)");

  console.log(llmEnabled()
    ? `• Biên tập bằng LLM… (nhà cung cấp: ${llmProviders().join(" → ")})`
    : "• Không có khoá LLM nào — giữ tiêu đề gốc");
  const prevFull = await readJson(join(DATA, "latest.json"), null);
  const edited = await editorialize({
    market, stories: news.stories, calendar, signals, watch,
    groups: MODE === "light" ? [] : WATCH_GROUPS,      // light: bỏ 10 lượt phân tích nhóm
    skipDeep: MODE === "light",                         // light: bỏ lượt liên kết + phân tích sâu
    groupNews, sessionDate, weekend,
    phase: movers?.session || null,
    breadth: movers?.breadth || null,
  });

  // Light: khâu vá phần nặng từ lần full gần nhất, kèm mốc thời gian để người đọc biết
  // phân tích đó có từ bao giờ.
  let analysisFrom = null;
  if (MODE === "light" && prevFull) {
    const src = prevFull.analysisFrom || prevFull.generatedAt;
    analysisFrom = src;
    edited.feature = prevFull.feature || null;
    edited.links = prevFull.links || [];
    edited.watchGroups = prevFull.watchGroups || [];
    if (movers && prevFull.movers) {
      // Giá điểm nóng là của lần này; phần giải thích lấy lại của lần full.
      const prevWhy = new Map();
      for (const k of ["gainers", "losers", "swing", "volume", "extended"])
        for (const r of (prevFull.movers[k] || [])) if (r.why) prevWhy.set(r.sym, { why: r.why, spread: r.spread });
      const add = rows => rows.map(r => ({ ...r, ...(prevWhy.get(r.sym) || {}) }));
      movers = { ...movers, gainers: add(movers.gainers), losers: add(movers.losers),
                 swing: add(movers.swing), volume: add(movers.volume), extended: add(movers.extended) };
    }
    const prevBySym = new Map((prevFull.watch || []).map(w => [w.sym, w]));
    edited.watch = edited.watch.map(w => {
      const o = prevBySym.get(w.sym);
      if (!o) return w;
      // giá và tin là của lần chạy này; phần phân tích lấy lại của lần full
      const { state, whySubjective, position, valuation, risk, outlook, changeView, tone, links } = o;
      return { ...w, state, whySubjective, position, valuation, risk, outlook, changeView, tone, links };
    });
  }

  // Phân tích nhanh từng điểm nóng (một lượt LLM cho cả danh sách).
  // Bản 20:00 giờ Đài Bắc chạy TRƯỚC khi Mỹ mở cửa, nên biến động trước giờ mở cửa
  // chính là nội dung đáng giá nhất của nó — trước đây lại bị bỏ qua vì là chế độ light.
  // Nay cả hai bản đều phân tích điểm nóng; trước phiên chỉ có nhóm "ngoài giờ" nên
  // chỉ tốn 1-2 lượt gọi.
  if (movers?.picked?.length) {
    const { out: why, errors: mErr } = await analyseMovers(movers.picked, movers.session);
    if (why.size) {
      const bySym = new Map(movers.picked.map((m, i) => [m.sym, why.get(i)]).filter(([, v]) => v));
      const add = rows => rows.map(r => ({ ...r, ...(bySym.get(r.sym) || {}) }));
      movers = { ...movers, gainers: add(movers.gainers), losers: add(movers.losers),
                 swing: add(movers.swing), volume: add(movers.volume), extended: add(movers.extended) };
      console.log(`  ${why.size}/${movers.picked.length} điểm nóng có phân tích`);
    }
    if (mErr.length) edited.llmError = [edited.llmError, ...mErr].filter(Boolean).join(" | ").slice(0, 3000);
  }

  // Tin ra SAU giờ đóng cửa Mỹ (16:00 ET) chưa được phản ánh vào giá chốt phiên — đánh dấu để người đọc biết.
  const closeUtc = (() => {
    const s = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" }).format(now);
    const off = Number((s.match(/GMT([+-]\d+)/) || [])[1] || -5);
    return Date.parse(`${sessionDate}T16:00:00${off < 0 ? "-" : "+"}${String(Math.abs(off)).padStart(2, "0")}:00`);
  })();
  for (const st of edited.stories) st.afterClose = !weekend && !!(st.date && Date.parse(st.date) > closeUtc);
  if (edited.llm) console.log(`  ${edited.stories.length} tin sau biên tập (${edited.llm})`);

  // Canary: thử nhẹ các nhà dự phòng để biết chúng CÒN SỐNG trước khi cần tới, thay vì
  // phát hiện ra lúc nhà chính đã chết. Hỏng ở đây không ảnh hưởng gì tới bản tin.
  let llmPing = null;
  if (llmEnabled() && llmProviders().length > 1) {
    llmPing = await pingProviders().catch(e => ({ _error: String(e.message).slice(0, 120) }));
    for (const [id, r] of Object.entries(llmPing)) {
      if (id === "_error") continue;
      console.log(`  canary ${id}: ${r.ok ? `sống (${r.ms}ms${r.json === false ? ", không nhận json_object" : ""})` : `HỎNG — ${r.error}`}`);
    }
  }

  const digest = {
    id: sessionDate,
    sessionDate,
    weekend,
    mode: MODE,
    analysisFrom,   // null khi chạy full; mốc của lần full khi chạy light
    generatedAt: now.toISOString(),
    verdict: edited.verdict,
    chains: edited.chains,
    overlooked: edited.overlooked,
    links: edited.links,
    feature: edited.feature,
    ahead: edited.ahead,
    watchGroups: edited.watchGroups,
    watchGroupDefs: WATCH_GROUPS.map(({ id, label }) => ({ id, label })),
    groupNews: edited.groupNewsVi || Object.fromEntries(Object.entries(groupNews).map(([k, v]) => [k, v.map(c => ({ title: c.title, link: c.link, source: c.source, date: c.date }))])),
    calendar,
    movers: movers ? (({ picked, ...rest }) => rest)(movers) : null,
    market,
    signals,
    tickerGroups: TICKER_GROUPS,
    categories: CATEGORIES.map(({ id, label }) => ({ id, label })),
    stories: edited.stories,
    watch: edited.watch,
    meta: {
      feeds: FEEDS.length,
      scanned: news.scanned,
      inWindow: news.kept,
      clusters: news.clustered,
      relevant: news.relevant,
      published: edited.stories.length,
      llm: edited.llm,
      // Đo thật lượng token tiêu thụ theo từng nhà cung cấp: không đo thì không biết
      // còn cách hạn mức miễn phí bao xa, và tuần trước đã trả giá đúng vì chuyện đó.
      llmUsage: llmUsage(),
      llmProviders: llmProviders(),
      llmConfigError: llmConfigError(),
      llmPing,
      mode: MODE,
      llmError: edited.llmError || null,
      marketOk: okCount,
    },
  };

  // ── Sổ dự đoán ──
  // Chấm trước, ghi sau: nếu ghi trước thì dự đoán vừa tạo cho phiên tới có thể bị chính
  // vòng chấm của lần chạy này ăn mất khi hai mốc trùng nhau.
  const PRED = join(DATA, "predictions.json");
  let ledger = await readJson(PRED, []);
  if (!Array.isArray(ledger)) ledger = [];
  const phase = movers?.session || null;
  const { ledger: scoredLedger, justScored } =
    scoreLedger(ledger, { sessionDate, market, watch: edited.watch, phase });
  ledger = pruneLedger(recordCalls(scoredLedger, {
    madeAt: now.toISOString(), mode: MODE, sessionDate, phase, calls: edited.calls || [],
  }), sessionDate);
  await mkdir(DATA, { recursive: true });
  await writeFile(PRED, JSON.stringify(ledger, null, 2));

  const board = scoreboard(ledger);
  digest.predictions = {
    calls: edited.calls || [],
    target: ledger.find(e => e.madeAt === now.toISOString())?.target || null,
    justScored,
    board,
  };
  if (justScored)
    console.log(`• Chấm dự đoán phiên ${justScored.target}: ${justScored.hits}/${justScored.counted} đúng`);
  if (board)
    console.log(`  thành tích tích luỹ: ${board.rate}% trên ${board.total} dự đoán / ${board.sessions} phiên`);
  console.log(`  ghi ${(edited.calls || []).length} dự đoán mới cho phiên ${digest.predictions.target}`);

  // Tự chẩn: bản tin phải tự biết mình tàn tật, thay vì ra một bản trông như bình thường
  // rồi chờ người đọc phát hiện (đã xảy ra ba lần trong tuần 18-22/12).
  const health = checkHealth(digest, { llmEnabled: llmEnabled(), expectedGroups: WATCH_GROUPS.length });
  digest.meta.health = health;
  console.log(`• Tự chẩn: ${health.ok ? "đạt" : "CÓ VẤN ĐỀ"} ${health.score}`);
  for (const c of health.checks)
    console.log(`  ${c.ok === null ? "–" : c.ok ? "✓" : "✗"} ${c.label}: ${c.got}${c.ok === false ? ` (cần ${c.want})` : ""}`);
  if (!health.ok) {
    // ::error chỉ dán chú thích đỏ lên lần chạy, KHÔNG làm hỏng bước này — bản tin tàn tật
    // vẫn hơn không có bản tin nào. Việc báo động nằm ở bước riêng, sau khi đã lưu xong.
    console.log(`::error title=Bản tin thiếu dữ liệu::${health.problems.map(p => `${p.label} ${p.got} (cần ${p.want})`).join("; ")}`);
  }

  await mkdir(DATA, { recursive: true });
  await writeFile(join(DATA, `${sessionDate}.json`), JSON.stringify(digest, null, 2));
  await writeFile(join(DATA, "latest.json"), JSON.stringify(digest, null, 2));

  // Dọn bản tin quá cũ: trình duyệt chỉ tải đúng file của phiên đang xem nên kho cũ
  // không làm trang chậm, nhưng giữ 30 bản là đủ để xem lại mà repo không phình mãi.
  const KEEP_DAYS = Number(process.env.KEEP_DAYS || 30);
  try {
    const files = (await readdir(DATA)).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    const drop = files.slice(0, Math.max(0, files.length - KEEP_DAYS));
    for (const f of drop) await rm(join(DATA, f), { force: true });
    if (drop.length) console.log(`  dọn ${drop.length} bản tin cũ, giữ lại ${files.length - drop.length}`);
  } catch (e) { console.warn(`  ! dọn bản cũ: ${e.message}`); }

  // index.json: danh sách lưu trữ cho bộ chọn ngày ở frontend.
  const index = await readJson(join(DATA, "index.json"), []);
  const entry = {
    id: sessionDate,
    generatedAt: now.toISOString(),
    headline: edited.stories[0]?.titleVi || edited.stories[0]?.title || null,
    count: edited.stories.length,
  };
  const alive = new Set((await readdir(DATA)).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map(f => f.replace(".json", "")));
  const next = [entry, ...index.filter(e => e.id !== sessionDate)]
    .filter(e => alive.has(e.id))
    .sort((a, b) => b.id.localeCompare(a.id));
  await writeFile(join(DATA, "index.json"), JSON.stringify(next, null, 2));

  console.log(`✓ Đã ghi public/data/${sessionDate}.json (+ latest.json, index.json)`);
}

main().catch(e => { console.error("✗ Build thất bại:", e); process.exit(1); });
