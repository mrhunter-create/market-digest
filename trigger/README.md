# Worker bấm nút bản tin

Cron của GitHub Actions trên gói miễn phí xếp hàng theo tải: tháng 9/2026 trễ 1,5–2 tiếng,
tới tháng 12 trễ **10–17 tiếng** — bản tin "buổi sáng" lên vào chiều tối, có hôm nửa đêm.
Cron của Cloudflare chạy đúng giờ và miễn phí (100.000 lần/ngày, ta dùng 1).

Worker này **chỉ gọi `workflow_dispatch`**. Việc tổng hợp vẫn chạy trên GitHub Actions.

## Cài (một lần, ~5 phút)

### 1. Tạo token GitHub cho Worker

<https://github.com/settings/personal-access-tokens/new> — token **fine-grained**:

| Mục | Chọn |
|---|---|
| Repository access | Only select repositories → `market-digest` |
| Permissions → Actions | **Read and write** |
| Expiration | tuỳ, nhớ gia hạn trước khi hết |

Copy token (chỉ hiện một lần).

### 2. Deploy Worker

```bash
cd trigger
npx wrangler login          # mở trình duyệt, đăng nhập Cloudflare (miễn phí)
npx wrangler secret put GH_TOKEN   # dán token ở bước 1
npx wrangler deploy
```

### 3. Chạy thử

Mở `https://market-digest-trigger.<tên-tài-khoản>.workers.dev/run`.
Thấy "Đã yêu cầu GitHub chạy workflow." là xong — kiểm tra tab Actions trên GitHub.

### 4. Tắt cron của GitHub

Sau khi Worker chạy ổn vài ngày, xoá khối `schedule:` trong
`.github/workflows/digest.yml` để khỏi chạy hai lần. Giữ `workflow_dispatch`.

## Gỡ

`npx wrangler delete` trong thư mục này, rồi khôi phục khối `schedule:`.
