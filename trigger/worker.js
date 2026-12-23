/**
 * Cloudflare Worker: bấm nút chạy workflow GitHub đúng giờ.
 *
 * Vì sao cần: cron của GitHub Actions trên gói miễn phí xếp hàng theo tải — tháng 9/2026
 * trễ 1,5–2 tiếng, tới tháng 12 trễ 10–17 tiếng, nên bản tin "buổi sáng" lên vào chiều
 * tối hoặc nửa đêm. Cron của Cloudflare chạy đúng giờ và miễn phí.
 *
 * Worker này chỉ gọi workflow_dispatch. Toàn bộ việc tổng hợp vẫn chạy trên GitHub
 * Actions như cũ — không có gì phải chuyển hạ tầng.
 */

const OWNER = "mrhunter-create";
const REPO = "market-digest";
const WORKFLOW = "digest.yml";

async function dispatch(env, mode, only = "") {
  const r = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.GH_TOKEN}`,
        accept: "application/vnd.github+json",
        "user-agent": "market-digest-trigger",
        "content-type": "application/json",
      },
      body: JSON.stringify({ ref: "main", inputs: { mode, only } }),
    },
  );
  // 204 = đã nhận. Mọi mã khác đều là lỗi cần biết.
  if (r.status !== 204) throw new Error(`GitHub trả ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

export default {
  // Hai lịch mỗi ngày (giờ UTC trong wrangler.toml):
  //   23:00 UTC = 07:00 Đài Bắc -> full: tổng hợp trọn phiên Mỹ vừa đóng cửa
  //   12:00 UTC = 20:00 Đài Bắc -> light: tin mới trước giờ Mỹ mở cửa (07:00 New York)
  async scheduled(event, env, ctx) {
    const mode = event.cron.startsWith("0 12") ? "light" : "full";
    ctx.waitUntil(dispatch(env, mode).catch(e => console.error(`dispatch ${mode} lỗi:`, e.message)));
  },

  // Gọi tay để kiểm tra: mở URL của Worker trên trình duyệt
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname !== "/run") {
      return new Response("Worker bấm nút bản tin.\n/run                     chạy đầy đủ\n/run?mode=light          chỉ làm mới tin và giá\n/run?only=cloudflare     ép dùng một nhà cung cấp LLM (groq/cloudflare/openrouter)\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    const mode = url.searchParams.get("mode") === "light" ? "light" : "full";
    // Ép một nhà cung cấp LLM: để kiểm chứng nhà mới (chạy thường thì nhà đầu còn khoẻ
    // nên nhà sau không bao giờ được gọi), hoặc để né khi một nhà đang chập chờn.
    const only = ["groq", "cloudflare", "openrouter"].includes(url.searchParams.get("only"))
      ? url.searchParams.get("only") : "";
    try {
      await dispatch(env, mode, only);
      return new Response(`Đã yêu cầu GitHub chạy workflow (${mode}${only ? `, chỉ ${only}` : ""}).\n`, {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    } catch (e) {
      return new Response(`Lỗi: ${e.message}\n`, {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  },
};
