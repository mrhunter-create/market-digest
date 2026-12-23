// Chạy THẬT scripts/build.mjs từ đầu tới cuối, với hai nhà cung cấp LLM giả.
//
// Vì sao cần: 74 test đơn vị đều đạt, `node --check` đều sạch, mà bản tin vẫn vỡ trên
// GitHub — `let llmPing` khai báo SAU chỗ dùng nó, lỗi vùng chết của let. Cú pháp hợp lệ
// nên không công cụ tĩnh nào bắt được; chỉ có chạy thật mới lòi ra. Đây là bài học phải
// trả giá bằng một lần trang ngừng cập nhật.
//
//   node scripts/smoke.mjs      (mất ~1 phút, có gọi mạng để lấy RSS và giá)
//
// Thoát 0 = build chạy được. KHÔNG kiểm chất lượng nội dung: LLM giả trả rỗng nên các
// mục tự chẩn về tiếng Việt và phân tích sẽ báo thiếu, đó là bình thường.
// Chạy trong bản sao của repo, đừng chạy ở thư mục làm việc: nó GHI ĐÈ public/data.

import { createServer } from "node:http";
import { spawn } from "node:child_process";
const mk = async (fn) => { const s = createServer(fn); await new Promise(r => s.listen(0, "127.0.0.1", r));
  s.url = `http://127.0.0.1:${s.address().port}/v1`; return s; };
const reply = (res, txt) => { res.writeHead(200, {"content-type":"application/json"});
  res.end(JSON.stringify({ usage:{prompt_tokens:50,completion_tokens:20},
    choices:[{ message:{ content: txt } }] })); };
// nhà chính: trả JSON rỗng hợp lệ cho mọi lời nhắc -> biên tập chạy nhưng không bịa nội dung
const main = await mk((q,res)=>{ let b=""; q.on("data",d=>b+=d); q.on("end",()=>reply(res,"{}")); });
// nhà dự phòng: sống, nhận json_object
const backup = await mk((q,res)=>{ let b=""; q.on("data",d=>b+=d); q.on("end",()=>reply(res,'{"ok":1}')); });
const env = { ...process.env, LLM_API_KEY:"k", LLM_BASE_URL: main.url,
  CF_ACCOUNT_ID:"acct", CF_API_TOKEN:"tok", CF_BASE_URL: backup.url,
  MODE:"light", FORCE_BUILD:"1", GH_EVENT:"workflow_dispatch", LLM_GAP_MS:"0" };
const p = spawn("node", ["scripts/build.mjs"], { env, stdio:"inherit" });
const code = await new Promise(r => p.on("close", r));
main.close(); backup.close();
console.log("\n=== build thoát với mã", code, "===");
process.exit(code);
