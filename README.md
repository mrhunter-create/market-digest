# Bản tin Thị trường Mỹ

Mỗi sáng tự tổng hợp một trang những tin có thể ảnh hưởng tới thị trường chứng khoán Mỹ,
kèm số liệu chốt phiên hôm trước. Chạy hoàn toàn trên hạ tầng miễn phí.

## Cách hoạt động

```
GitHub Actions (23:00 UTC, T2–T6)
        │
        ├─ 24 nguồn RSS  ──►  khử trùng lặp  ──►  chấm điểm ảnh hưởng  ──►  phân nhóm
        ├─ Nasdaq calendar ─►  lịch số liệu vĩ mô + báo cáo lợi nhuận phiên tới
        ├─ CNBC quote API ─►  34 mã: chỉ số, lợi suất, hàng hoá, cổ phiếu lớn,
        │                     nhóm ngành, thị trường thế giới
        ├─ tín hiệu suy ra ─►  6 chênh lệch tính bằng công thức cố định
        └─ LLM (tuỳ chọn) ─►  2 lượt gọi độc lập:
             • phân tích: kết luận phiên, chuỗi suy luận, thứ dễ bị bỏ qua
             • tin: dịch tiêu đề, tóm tắt, ẩn ý & hệ quả
        │
        └─► public/data/YYYY-MM-DD.json  ──►  GitHub Pages
```

**23:00 UTC hằng ngày = 07:00 sáng giờ Đài Bắc**, kích hoạt bằng **Cloudflare Worker**
(`trigger/`) chứ không phải cron của GitHub: cron GitHub trên gói miễn phí xếp hàng theo
tải và tới tháng 12/2026 đã trễ **10–17 tiếng**, khiến bản tin buổi sáng lên vào chiều tối.
Cron Cloudflare chạy đúng giờ, miễn phí, và chỉ làm một việc là gọi `workflow_dispatch` —
toàn bộ tổng hợp vẫn chạy trên GitHub Actions. Hướng dẫn cài trong `trigger/README.md`.

### Hai phiên mỗi ngày

| Giờ Đài Bắc | Giờ UTC | Chế độ | Nội dung |
|---|---|---|---|
| **07:00** | 23:00 | `full` | Tổng hợp trọn phiên Mỹ vừa đóng cửa — tin, 30 mã, phân tích sâu |
| **20:00** | 12:00 | `light` | Tin mới trước giờ Mỹ mở cửa (07:00 New York) — làm mới tin, giá, nhận định |

Bản `light` bỏ 13 lượt nặng nhất (phân tích 30 mã, mạch liên kết, bài phân tích sâu) và
**dùng lại kết quả của lần `full` gần nhất**, có ghi mốc trên masthead: *"phân tích sâu từ
bản 07:12"*. Giá và tin vẫn là của lần chạy đó.

| | Lượt gọi | Token |
|---|---|---|
| `full` | 23 | ~57.000 |
| `light` | 11 | ~24.000 |

Hai phiên một ngày ≈ **81.000 / 200.000 token** (40% hạn mức miễn phí).

**Cron GitHub vẫn giữ làm dự phòng.** Nếu Worker hỏng hoặc token hết hạn, lịch cũ của
GitHub vẫn sinh được bản tin — muộn, nhưng còn hơn im lặng. Để nó không đè bản buổi sáng,
ngưỡng `FRESH_HOURS` (mặc định 20) **chỉ áp cho cron dự phòng** (`github.event_name ==
"schedule"`):

| Nguồn gọi | Ngưỡng áp dụng? | Kết quả |
|---|---|---|
| Cloudflare (`workflow_dispatch`) | không | **luôn chạy** |
| Bấm tay từ tab Actions | không | **luôn chạy** |
| Cron GitHub (`schedule`) | có | bỏ qua nếu bản gần nhất < 20h; chạy nếu Cloudflare đã chết |

⚠️ Trước đây ngưỡng này áp cho **mọi** lần chạy full. Hậu quả thật: một lần chạy thử lúc
17:33 UTC đã chặn luôn bản tin 23:00 UTC (07:00 sáng Đài Bắc) hôm sau — Cloudflare gọi
đúng giờ, workflow báo success, nhưng không sinh gì cả và trang đứng im cả ngày.

Điều này cũng giữ mức tiêu thụ ở một lần chạy/ngày: khoảng **47.000 token** trên hạn mức
miễn phí 200.000 token/ngày của Groq (~23%), thay vì gấp đôi nếu cả hai lịch cùng sinh. **Cuối tuần vẫn chạy**: tin không nghỉ,
Bitcoin/Ether giao dịch 24/7, và hợp đồng tương lai mở lại 18:00 ET Chủ nhật — đúng
23:00 UTC. Bản cuối tuần được gắn cờ `weekend`: giá cổ phiếu là giá chốt thứ Sáu (trang
ghi rõ), prompt được báo để tập trung vào tin định hướng phiên thứ Hai và phản ứng của crypto. Cửa sổ nhìn là từ sáng hôm trước tới lúc chạy: phiên
Mỹ đã đóng, tin sau giờ đóng cửa (được gắn cờ), phiên châu Á đang chạy, và hợp đồng tương
lai — đủ để trả lời "hôm nay sẽ thế nào".

## Cài đặt

Repo **công khai**, GitHub Actions chạy job mỗi sáng, GitHub Pages host trang.
Miễn phí toàn bộ, máy cá nhân không cần bật.

### 1. Đưa code lên GitHub

Tạo repo mới (để **Public** — gói Free chỉ cho GitHub Pages chạy từ repo công khai),
rồi:

```bash
git remote add origin https://github.com/<tài-khoản>/market-digest.git
git push -u origin main
```

### 2. Bật Pages và quyền ghi

- **Settings → Pages → Source: GitHub Actions**
- **Settings → Actions → General → Workflow permissions: Read and write permissions**
  (workflow cần quyền này để commit file bản tin)

Sau lần chạy đầu, trang nằm ở `https://<tài-khoản>.github.io/market-digest/`.

### 3. Bật tóm tắt tiếng Việt (tuỳ chọn)

Lấy khoá miễn phí tại <https://console.groq.com/keys>, rồi vào
**Settings → Secrets and variables → Actions**:

- Secret `LLM_API_KEY` — khoá Groq
- Variable `LLM_MODEL` — mặc định `llama-3.3-70b-versatile`
- Variable `LLM_BASE_URL` — mặc định `https://api.groq.com/openai/v1`

Đặt khoá ở **Secrets**, không bao giờ viết thẳng vào code — repo công khai nên
bất kỳ ai cũng đọc được file trong đó, còn Secrets thì không.

Không có `LLM_API_KEY` thì trang vẫn chạy bình thường, chỉ là giữ tiêu đề tiếng Anh
gốc và tự phân tầng mức tác động theo điểm — mất phần tiếng Việt và phần phân tích.

Hai lượt gọi LLM độc lập nhau: lượt phân tích lỗi thì vẫn còn tin đã dịch, và ngược
lại. Lỗi của từng lượt được ghi vào `meta.llmError` và hiện ở chân trang.

Vì dùng giao thức OpenAI-compatible nên đổi `LLM_BASE_URL` là chạy được với Cerebras,
Together, hoặc vLLM tự host — không khoá vào nhà cung cấp nào.

### 4. Chạy thử

Tab **Actions → Bản tin thị trường → Run workflow**. Không cần đợi tới sáng mai.

## Chạy tại máy

```bash
npm run build     # tổng hợp -> public/data/
npm run serve     # xem tại http://localhost:4321
```

Muốn thử nhánh tóm tắt tiếng Việt: `LLM_API_KEY=... npm run build`

## Kiểm trước khi đẩy

```bash
node --test scripts/test.mjs     # 81 test, ~1 giây, không gọi mạng
```

**Nếu bạn sửa `scripts/build.mjs` thì test đơn vị KHÔNG đủ.** Ngày 23/12 cả 74 test
đều xanh, `node --check` sạch, mà bản tin vẫn vỡ trên GitHub: một biến khai báo sau
chỗ dùng nó (vùng chết của `let`). Cú pháp hợp lệ nên không công cụ tĩnh nào bắt được.
Phải chạy build thật:

```bash
node scripts/smoke.mjs
```

Nó chạy trọn `build.mjs` với hai nhà cung cấp LLM giả, mất khoảng một phút, thoát 0 là
chạy được. **Chạy trong một bản sao repo** — nó ghi đè `public/data`. Nó không kiểm chất
lượng nội dung: LLM giả trả rỗng nên các mục tự chẩn về tiếng Việt sẽ báo thiếu, bình thường.

## Lưu ý khi sửa code

Workflow tự commit bản tin vào `public/data/` mỗi ngày, nên máy cá nhân sẽ luôn
đi sau GitHub. Trước khi push:

```bash
git pull --rebase && git push
```

Nếu `git pull --rebase` báo xung đột ở `public/data/*.json` thì đó là file do máy
sinh ra, không phải code — cứ lấy bản trên GitHub rồi đi tiếp:

```bash
git checkout --ours public/data && git add public/data && git rebase --continue
```

Muốn tránh hẳn: sau khi chạy `npm run build` ở máy, đừng commit thư mục
`public/data` (chạy `git checkout -- public/data` trước khi commit) — để duy nhất
workflow ghi vào đó.

## Các trang

| Trang | File | Nội dung |
|---|---|---|
| **Tổng quan** | `index.html` | Kết luận phiên, 4 thẻ dẫn (tin nóng, phân tích sâu, danh mục, tín hiệu & lịch), chuỗi suy luận |
| **Tin** | `news.html` | Tin nóng đánh số + các tin còn lại theo nhóm |
| **Danh mục** | `watchlist.html` | 30 mã riêng: đánh giá, tầng hai, nối vào mạch, tin kèm |
| **Phân tích** | `analysis.html` | Bài phân tích sâu, mạch liên kết trong ngày, chuỗi suy luận, dễ bị bỏ qua, tín hiệu đủ |
| **Thị trường** | `market.html` | Tín hiệu gọn, bảng 34 mã, lịch phiên tới đầy đủ |

CSS và JS dùng chung ở `app.css` / `app.js`; mỗi file HTML chỉ là khung + `Page.mount("<trang>")`.
Chọn phiên cũ ở ô chọn trên masthead → `?d=YYYY-MM-DD`, giữ nguyên khi chuyển trang.

## Phân tích sâu & mạch liên kết

Lượt LLM thứ ba nhận ~26 tin của ngày cùng số liệu, và làm hai việc **không cần nhớ
gì qua ngày**:

1. **Mạch liên kết** — gom tin thành 2–4 mạch, mỗi mạch là nhóm tin cùng kể một
   chuyện lớn hơn từng tin đơn lẻ, kèm mã trong danh mục chịu ảnh hưởng
2. **Bài phân tích sâu** cho mạch quan trọng nhất, theo tầng bắt buộc:
   - Chuyện gì đã xảy ra — *chỉ sự kiện*
   - Lý do bề nổi
   - **Vì sao — suy luận gốc rễ** — động cơ các bên, ai được lợi, *đánh dấu là giả thuyết*
   - Vì sao lúc này — nối với lịch bầu cử, chính sách, chu kỳ
   - Bằng chứng ủng hộ **và** ngược chiều
   - Kịch bản: "nếu ngày mai có X…" / "nếu không…", mỗi kịch bản kèm *vì sao*
   - Chỉ báo để biết kịch bản nào đang thắng
   - Mức tin cậy 1–5 (prompt yêu cầu suy luận chính trị hiếm khi quá 3)
   - Bài này sai khi

Mã trong danh mục được nối vào mạch: mỗi mã có "tầng hai" (nếu mạch diễn biến theo
luận đề thì mã hưởng lợi hay chịu áp lực qua cơ chế nào) và "đổi cách nhìn khi".

Mười lượt LLM (phân tích, tin, liên kết, 6 nhóm danh mục, tin nóng sâu) chạy **tuần tự** có giãn cách (`LLM_GAP_MS`, mặc định 15 giây) và tự
chờ khi dính 429, vì gói Groq miễn phí chỉ 8.000 token/phút. Muốn phân tích sâu
hơn với nhiều tin hơn, đổi `LLM_BASE_URL` sang nhà cung cấp có hạn mức lớn hơn.

## Điểm nóng hôm nay

`scripts/movers.mjs` quét **toàn bộ S&P 500** mỗi lần chạy để tìm mã biến động mạnh nhất.

Không dùng API "top gainers" của bên nào: Yahoo screener chặn IP (429), Nasdaq movers
treo (timeout), stockanalysis trả 404. Thay vào đó lấy danh sách mã niêm yết Mỹ từ
[rreichel3/US-Stock-Symbols](https://github.com/rreichel3/US-Stock-Symbols) (NASDAQ +
NYSE + AMEX, ~7.300 mã) rồi **tự tính** bằng CNBC quote API — thứ đã chạy ổn định nhiều
tháng.

Lọc trước khi quét: vốn hoá ≥ 1 tỷ USD (`MOVERS_MIN_CAP`) → còn ~2.600 mã, chia 24 lô,
tổng **~15 giây**. Lọc tiếp bằng dữ liệu live: giá ≥ 1 USD và khối lượng ≥ 100.000, nếu
không top tăng sẽ toàn cổ phiếu hào bị bơm thổi. Nguồn rộng hỏng thì tự lui về S&P 500.

Vì sao không dừng ở S&P 500: những cú tăng 30–50% hay xảy ra ở nhóm vốn hoá vừa và nhỏ.
Lần chạy thử đầu tiên với rổ rộng bắt ngay Wolfspeed +36,7% và MillerKnoll −21,5%, cả hai
đều ngoài S&P 500.

Bốn nhóm:

| Nhóm | Tiêu chí |
|---|---|
| Tăng mạnh nhất | top 6 theo `% thay đổi` phiên chính |
| Giảm sâu nhất | bottom 6 theo `% thay đổi` phiên chính |
| Biến động ngoài giờ | `ExtendedMktQuote`, lọc ≥1% — phiên đêm / trước giờ mở cửa |
| Khối lượng đột biến | khối lượng ≥1,5× trung bình 10 phiên **và** giá động ≥1% |

Hai điểm cần biết khi đọc code:

- `curmktstatus` cho biết đang ở `PRE_MKT` / `REG_MKT` / `POST_MKT`. Khối lượng đột biến
  chỉ tính khi phiên chính đã chạy — trước giờ mở cửa khối lượng luôn gần 0 nên tỷ lệ vô
  nghĩa, nhóm này sẽ rỗng.
- `pcttendayvol` của CNBC **không phải** tỷ lệ khối lượng (trả `2.0E-4` khi tỷ lệ thật là
  0,65). Tự tính `volume / tendayavgvol`.

Mỗi điểm nóng được khớp tin (`matchMovers`, theo tên công ty đã bỏ hậu tố pháp lý) và đi
qua một lượt LLM (`analyseMovers`) viết *vì sao biến động* và *riêng công ty hay cả ngành*.
Bản `light` dùng lại phần giải thích của lần `full`, giá thì vẫn là của lần chạy đó.

Hiện ở trang **Tổng quan** (rút gọn, 3 mã mỗi nhóm) và trang **Thị trường** (đầy đủ).

## Toàn cảnh thị trường

Mỗi phiên đã quét ~2.600 mã để tìm điểm nóng, và mỗi dòng mang sẵn ngành lẫn vốn hoá.
Thay vì vứt đi sau khi lấy 8 mã đầu, ta gom lại thành bức tranh ngành — **không tốn thêm
một lượt gọi mạng hay LLM nào**, chỉ là phép cộng trên dữ liệu đã có.

Mỗi ngành bốn con số: số mã tăng trên tổng, **trung vị**, **gia quyền vốn hoá**, đầu tàu.

Giá trị nằm ở khoảng cách giữa hai số giữa. Trung vị cho thấy cổ phiếu *thường* ra sao;
gia quyền cho thấy tiền thật đi đâu. Lệch từ 0,5 điểm trở lên được gắn nhãn *ông lớn gánh*:
ngành xanh nhờ vài mã khổng lồ trong khi đa số cổ phiếu đỏ là tín hiệu rất khác với ngành
xanh đều — và bảng 30 mã không bao giờ cho thấy điều đó.

Khối này cũng đi vào prompt phân tích để phần nhận định nói được về cả thị trường.

## Danh mục theo dõi — phân tích theo nhóm ngành

`WATCHLIST` + `WATCH_GROUPS` trong `scripts/sources.mjs   cấu hình: nguồn, mã, từ khoá, nhóm, blocklist
scripts/lib.mjs       fetch, parse RSS, tách từ, so trùng
scripts/market.mjs    giá chốt phiên (CNBC chính, Yahoo dự phòng)
scripts/movers.mjs    quét ~2.600 mã: điểm nóng + bản đồ ngành toàn thị trường
scripts/news.mjs      gom tin, khử trùng lặp, chấm điểm, lọc
scripts/calendar.mjs  lịch số liệu vĩ mô + earnings phiên tới (Nasdaq API)
scripts/llm.mjs       biên tập tiếng Việt; chuỗi nhiều nhà cung cấp + canary
scripts/health.mjs    tự chẩn bản tin, nuôi dải cảnh báo và job báo động
scripts/predictions.mjs  sổ dự đoán: ghi, chấm lại, thành tích
scripts/build.mjs     ghép lại và ghi JSON
scripts/test.mjs      81 test, chạy bằng node --test, không gọi mạng
scripts/smoke.mjs     chạy build thật với LLM giả — BẮT BUỘC trước khi đẩy build.mjs
public/*.html         5 trang, dùng chung app.js + app.css, không cần build
public/app.js         toàn bộ giao diện; mỗi trang gọi Page.mount("<tên>")
public/data/          bản tin theo ngày + latest.json + index.json + predictions.json
```

Không có dependency ngoài nào — chỉ cần Node 20+.

## Lưu ý

Bản tin tự động, chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.
Nội dung tin do các hãng tin giữ bản quyền; trang này chỉ hiển thị tiêu đề, tóm tắt ngắn
và link về bài gốc.
