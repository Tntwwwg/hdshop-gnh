# HD Shop – hướng dẫn cài đặt (khoảng 15 phút)

Gồm 3 phần: `index.html` (trang cho người mua), `admin.html` (trang quản lý, chỉ bạn vào), `Code.gs` (nơi lưu đơn và gửi thông báo, chạy trên Google Sheets).

## 1. Tạo nơi lưu dữ liệu
1. Vào Google Sheets, tạo một bảng tính MỚI (đừng dùng bảng sao lưu của app Hady).
2. Menu **Tiện ích mở rộng → Apps Script**, xoá code mẫu, dán toàn bộ `Code.gs`.
3. Sửa dòng `ADMIN_KEY` thành mã riêng của bạn (ít nhất 12 ký tự, khó đoán). Đây là "chìa khoá" vào trang admin, đừng chia sẻ.

## 2. Bật thông báo đơn mới về điện thoại (Telegram)
1. Trong Telegram, nhắn `@BotFather` → gửi `/newbot` → đặt tên → nhận **token** (dạng `123456:ABC...`).
2. Mở bot vừa tạo, bấm **Start** (bắt buộc, nếu không bot không nhắn được cho bạn).
3. Nhắn `@userinfobot` để lấy **Id** của bạn (một dãy số).
4. Dán token vào `TELEGRAM_BOT_TOKEN`, Id vào `TELEGRAM_CHAT_ID` trong Code.gs. Có thể điền thêm `NOTIFY_EMAIL` nếu muốn nhận cả email.
5. Chọn hàm `testThongBao` ở thanh trên → **Chạy**. Cấp quyền khi Google hỏi. Telegram nhận tin thử là thành công.

Mỗi đơn mới sẽ gửi: mã đơn, **tag game**, danh sách món, tổng tiền, ghi chú.

## 3. Xuất bản backend
1. **Triển khai → Tạo bản triển khai mới → loại Ứng dụng web**.
2. "Thực thi với tư cách": **Tôi**; "Ai có quyền truy cập": **Bất kỳ ai**.
3. Bấm Triển khai, cấp quyền, rồi copy **URL ứng dụng web** (kết thúc bằng `/exec`).
4. Mở `config.js`, dán URL vào thay `DAN_LINK_APPS_SCRIPT_VAO_DAY`.

Về sau mỗi lần sửa Code.gs phải **Triển khai → Quản lý bản triển khai → sửa → Phiên bản mới**, nếu không thay đổi sẽ không có hiệu lực.

## 4. Đưa trang lên mạng (miễn phí)
Đưa 3 file `index.html`, `admin.html`, `config.js` lên GitHub Pages, Netlify hoặc Cloudflare Pages (cùng một thư mục).
- Người mua vào: `https://tên-của-bạn.github.io/hd-shop/`
- Bạn vào admin: `.../admin.html`, nhập `ADMIN_KEY` một lần, thiết bị sẽ nhớ.

## 5. Dùng lần đầu
Vào admin → tab **Sản phẩm** → thêm món (tên, giá, đơn vị, nhóm, emoji hoặc link ảnh) → **Lưu danh sách bán**. Tab **Liên hệ** điền Zalo, Telegram, tag game của shop... → Lưu. Mở trang người mua để kiểm tra, đặt thử một đơn.

## Cách hoạt động và lưu ý
- Không có tài khoản: người mua không cần đăng nhập; admin được bảo vệ bằng `ADMIN_KEY`. Nhập sai 10 lần sẽ bị khoá 10 phút.
- Server tự tính lại tiền theo giá trong Sheet, người mua không sửa giá được. Mỗi tag tối đa 3 đơn chưa xong, có giới hạn chống spam.
- Chuông và thông báo trình duyệt trong admin chỉ hoạt động khi trang đang mở. Thông báo đẩy khi tắt máy là Telegram.
- Đơn nằm trong tab `DonHang` của Google Sheet, bạn có thể xem hoặc xuất ở đó. Hãy giữ Sheet ở chế độ riêng tư.
- Tag Hay Day chỉ gồm các ký tự `0289PYLQGRJCUV`, trang tự kiểm tra và báo lỗi nếu nhập sai.
