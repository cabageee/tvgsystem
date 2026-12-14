# Thiên Vy Global — Hệ thống quản lý học viên

Ứng dụng web nội bộ hỗ trợ quản lý học viên, lớp học, điểm danh, học phí, trợ giảng và công việc. Giao diện được chia thành các trang HTML riêng; dữ liệu chính được lưu trong Google Sheets và xử lý qua Google Apps Script.

## Mục lục

- [Tính năng](#tính-năng)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Yêu cầu](#yêu-cầu)
- [Chạy dự án trên máy cá nhân](#chạy-dự-án-trên-máy-cá-nhân)
- [Cấu hình Google Sheets và Apps Script](#cấu-hình-google-sheets-và-apps-script)
- [Triển khai website và PWA](#triển-khai-website-và-pwa)
- [Các trang trong ứng dụng](#các-trang-trong-ứng-dụng)
- [Tracker công việc](#tracker-công-việc)
- [Avatar học viên](#avatar-học-viên)
- [CSS, thư viện và kiểm thử](#css-thư-viện-và-kiểm-thử)
- [Khắc phục sự cố](#khắc-phục-sự-cố)
- [Bảo mật và giới hạn hiện tại](#bảo-mật-và-giới-hạn-hiện-tại)

## Tính năng

- Quản lý hồ sơ, lớp/cấp độ, trợ giảng và phân công học viên.
- Mã HV mới bắt đầu theo số hồ sơ đang học; mã đã tồn tại trong hồ sơ nghỉ học hoặc Sheet điểm danh sẽ được bỏ qua để tránh trùng dữ liệu.
- Điểm danh, xem tổng kết trong ngày, theo dõi học viên nghỉ học và trạng thái học phí.
- Quản lý gói học, thanh toán và các thông tin liên quan đến buổi học.
- Tracker theo dõi nhiệm vụ, tiến độ, yêu cầu hoàn thành và đơn nghỉ/tăng ca.
- Tải avatar lên Google Drive thông qua Apps Script.
- Thông báo trong ứng dụng, bao gồm nhắc sinh nhật trong 3 ngày tới.
- Giao diện responsive cho máy tính và điện thoại; có thể cài như PWA trên trình duyệt hỗ trợ.
- Menu quản trị nằm cạnh nút Theo dõi công việc trên trang chính; chọn logo hoặc tên Thiên Vy Global để quay lại trang chính.
- Các thao tác cập nhật phản hồi ngay trên giao diện ở những luồng phù hợp; các lần tải lại dữ liệu gần nhau được gộp và thao tác ghi được khóa tuần tự để hạn chế ghi đè khi nhiều người dùng đồng thời.

## Cấu trúc dự án

| Tệp/thư mục | Vai trò |
|---|---|
| `index.html` | Trang chính, đăng nhập và giao diện quản trị/tổng quan |
| `profiles.html` | Hồ sơ học viên |
| `assignments.html` | Phân công học viên cho trợ giảng |
| `attendance.html` | Điểm danh của Giám đốc |
| `daily-summary.html` | Tổng kết điểm danh trong ngày |
| `inactive-students.html` | Danh sách học viên đã nghỉ |
| `teachers.html` | Quản lý trợ giảng |
| `levels.html` | Quản lý cấp độ |
| `teacher-attendance.html` | Điểm danh và khu vực Tracker của trợ giảng |
| `change-password.html` | Đổi mật khẩu |
| `executive-tracker.html` | Giao diện Tracker của Giám đốc, Manager và trợ giảng |
| `app.js` | Logic giao diện, đăng nhập, API và thao tác nghiệp vụ |
| `app.css`, `tailwind.css` | Kiểu giao diện |
| `tailwind.input.css`, `tailwind.config.js` | Đầu vào và cấu hình build Tailwind |
| `tracker-backend.gs.txt` | Mã Google Apps Script cho dữ liệu và Tracker |
| `server.js` | API Node/Express hỗ trợ kết nối cục bộ với Apps Script |
| `service-worker.js`, `manifest.webmanifest` | Cache giao diện và cấu hình PWA |
| `assets/` | Font và tài nguyên tĩnh |

Giữ các trang HTML, `app.js`, CSS, manifest, icon và tài nguyên cần thiết cùng cấu trúc thư mục khi triển khai. `node_modules/` không phải nội dung website để tải lên hosting.

## Yêu cầu

- Trình duyệt hiện đại. HTTPS được yêu cầu để PWA/service worker hoạt động trên hosting; `localhost` được phép khi phát triển.
- Node.js 18 trở lên và npm nếu cần build CSS, chạy kiểm thử hoặc dùng API Node cục bộ.
- Một Google Spreadsheet và một dự án Google Apps Script có quyền truy cập Spreadsheet/Drive tương ứng.

## Chạy dự án trên máy cá nhân

### 1. Cài dependency

Tại thư mục dự án:

```sh
npm install
```

### 2. Mở giao diện qua HTTP

Không mở trực tiếp bằng `file://`: đăng nhập, API và service worker cần một origin HTTP/HTTPS. Có thể dùng Python để phục vụ các tệp tĩnh:

```sh
py -m http.server 8000
```

Mở `http://localhost:8000/` trong trình duyệt. Nếu máy không có lệnh `py`, dùng:

```sh
python -m http.server 8000
```

### 3. (Tuỳ chọn) Chạy API Node cục bộ

Trong một terminal khác:

```sh
node server.js
```

Mặc định API chạy tại `http://127.0.0.1:3002`; kiểm tra máy chủ bằng `http://127.0.0.1:3002/api/health`. Có thể đổi cổng bằng biến môi trường `PORT`. Proxy chỉ lắng nghe trên loopback; CORS mặc định chỉ cho phép origin localhost/127.0.0.1 ở cổng 5500 và 8000. Có thể khai báo thêm origin phát triển bằng danh sách phân tách dấu phẩy trong `TVG_ALLOWED_ORIGINS`. Khi không dùng proxy, trình duyệt gửi POST trực tiếp tới Apps Script; mật khẩu/token nằm trong body, không nằm trong URL.

`server.js` không phục vụ các trang HTML; cần giữ máy chủ tĩnh ở bước trên. Đây chỉ là proxy phát triển, không phải backend production; không đổi bind address ra Internet.

Khi có nhiều người dùng trên các thiết bị khác nhau, mỗi trình duyệt vẫn kết nối cùng deployment Apps Script/Google Sheets. Các thao tác ghi mới được xử lý trực tiếp dưới `ScriptLock`, tránh độ trễ do time trigger và polling; không cần bật API Node trên máy người dùng. Queue/worker cũ vẫn được giữ để hoàn tất yêu cầu từ client phiên bản trước. Dữ liệu học viên chỉ được tải sau đăng nhập và không còn lưu vào `localStorage`; ứng dụng cần kết nối mạng để tải dữ liệu.

## Cấu hình Google Sheets và Apps Script

Ứng dụng hiện sử dụng URL Apps Script được khai báo trực tiếp trong `app.js`, `executive-tracker.html` và `server.js`. Mã backend lấy Spreadsheet ID từ `SPREADSHEET_ID` trong `tracker-backend.gs.txt`. Khi dùng dự án Google của riêng bạn, hãy cập nhật các cấu hình này và bảo đảm URL `/exec` trỏ cùng một deployment.

### Cài đặt lần đầu

1. Tạo hoặc chọn Google Spreadsheet dành cho ứng dụng.
2. Tạo/mở một Apps Script project gắn với Spreadsheet hoặc dùng Spreadsheet ID riêng.
3. Dán nội dung `tracker-backend.gs.txt` vào Apps Script; cập nhật `SPREADSHEET_ID` nếu cần.
4. Chạy hàm `initDatabase` một lần trong trình chỉnh sửa Apps Script và cấp quyền được yêu cầu. Hàm tạo các sheet còn thiếu, không xoá dữ liệu hiện có.
5. Chạy hàm `initializeApiQueue` một lần để tạo sheet hàng đợi ẩn và cấp quyền tạo trigger xử lý nền.
6. Triển khai Apps Script dưới dạng **Web app**, chọn **Execute as: Me**. Chọn phạm vi người dùng có thể truy cập phù hợp với chính sách dữ liệu của tổ chức.
7. Sao chép URL `/exec` của deployment vào cấu hình trong `app.js`, `executive-tracker.html` và `server.js` nếu URL đã thay đổi.
8. Tạo tài khoản trợ giảng trong sheet `TroGiang`, cập nhật cấu hình trong `CauHinh`, rồi kiểm thử đăng nhập và đọc/ghi dữ liệu.
9. Khi cập nhật mã Apps Script đã triển khai, vào **Deploy → Manage deployments → Edit → New version**. Giữ URL deployment hiện tại nếu có thể; nếu URL đổi, cập nhật lại các cấu hình ở bước 7.
10. Sau khi triển khai, đăng nhập bằng mật khẩu đang dùng. Mật khẩu mới cần từ 4 đến 128 ký tự; nếu tài khoản chưa có mật khẩu riêng thì mật khẩu mặc định là `123456`, nên đổi khi bắt đầu sử dụng.

### Các sheet được khởi tạo

`initDatabase` tạo các sheet sau nếu chưa có:

- `ThongTinHocSinh` — hồ sơ học viên.
- `DiemDanh` — đăng ký và tối đa 40 buổi điểm danh.
- `HocVienNghiHoc` — học viên đã nghỉ.
- `TroGiang` — tên tài khoản và mật khẩu trợ giảng.
- `CauHinh` — cấp độ, cấu hình quản trị và Manager Tracker.
- `TrackerTasks` — nhiệm vụ, trạng thái Tracker, lịch lặp hàng tuần và báo cáo tiến độ/vấn đề. Các cột Tracker bổ sung được tự thêm khi tải Tracker.
- `TrackerRequests` — đơn nghỉ/tăng ca.

Không đổi tên sheet hoặc sửa thứ tự cột nếu chưa cập nhật các hàm đọc/ghi tương ứng trong Apps Script. Hãy sao lưu Spreadsheet trước khi thay đổi cấu trúc hoặc triển khai backend mới.

### Lưu trữ và phục hồi dữ liệu học viên

- Thao tác **Nghỉ học** trên website chuyển hồ sơ khỏi `ThongTinHocSinh` sang `HocVienNghiHoc`; không xóa hồ sơ nghỉ học. Dòng điểm danh trong `DiemDanh` được giữ nguyên để khôi phục đủ lịch sử khi học viên quay lại.
- `initDatabase` bảo vệ toàn bộ sheet `DiemDanh`: người chỉnh sửa Spreadsheet không thể sửa/xóa trực tiếp dữ liệu trong tab này; cập nhật điểm danh qua website vẫn hoạt động vì Apps Script chạy bằng tài khoản triển khai. Chạy lại `initDatabase` sau khi cập nhật backend để bật bảo vệ.
- Chỉ tài khoản sở hữu Spreadsheet mới có thể gỡ bảo vệ. Không gỡ bảo vệ hoặc xóa tab `DiemDanh`; nếu dữ liệu đã bị xóa trước khi bật bảo vệ, cần kiểm tra **File → Version history** để phục hồi.

## Triển khai website và PWA

Đưa các tệp giao diện và tài nguyên cần thiết lên hosting tĩnh có HTTPS, ví dụ GitHub Pages hoặc hosting nội bộ hỗ trợ HTTPS. Sau khi triển khai, kiểm tra trang đăng nhập, các URL HTML riêng và kết nối Apps Script.

PWA dùng `manifest.webmanifest`, icon và `service-worker.js`. Service worker cache giao diện để có thể mở lại một số trang sau khi đã tải chúng khi có mạng. Tài nguyên tĩnh đã cache được ưu tiên dùng tại chỗ; các trang điều hướng vẫn thử lấy bản mới từ mạng trước. **Cache trình duyệt không lưu dữ liệu Google Sheets và không cung cấp chế độ ghi offline**; đăng nhập, đồng bộ và các chức năng gọi dịch vụ ngoài vẫn cần Internet.

Khi thêm hoặc đổi tệp giao diện cần cache, cập nhật danh sách `APP_FILES` và `CACHE_NAME` trong `service-worker.js` để trình duyệt nhận bản mới. Sau khi deploy, nếu thiết bị vẫn hiển thị giao diện cũ, đóng/mở lại ứng dụng hoặc xoá cache/site data của website rồi tải lại.

## Các trang trong ứng dụng

- **Giám đốc:** tổng quan, hồ sơ học viên, phân công, điểm danh, tổng kết, học viên nghỉ, quản lý trợ giảng/cấp độ và đổi mật khẩu.
- **Trợ giảng:** danh sách lớp được phân công, điểm danh hôm nay, ghi chú tiến độ và Tracker nhiệm vụ.
- Trong giao diện trợ giảng, nút **Điểm danh hôm nay** ghi ngày hiện tại vào buổi còn trống tiếp theo. Nút không khả dụng nếu học viên đã được điểm danh trong ngày hoặc đã hết buổi học.
- Việc chuyển trang dùng URL HTML riêng. Token phiên có thời hạn 7 ngày được lưu bền trong `ScriptProperties`, còn `CacheService` chỉ tăng tốc truy cập. Trình duyệt giữ token trong `sessionStorage` để đóng tab sẽ kết thúc phiên; đăng xuất thu hồi token ở cả hai nơi.
- Thông báo sinh nhật xuất hiện tối đa một lần mỗi ngày trên trình duyệt đang dùng. Trung tâm thông báo lưu tối đa 30 thông báo gần nhất trong ngày cục bộ; đây là thông báo trong ứng dụng, không phải Web Push.
- Lịch sử ở nút **Thông báo** được làm mới theo ngày. Mỗi lần trợ giảng đăng nhập, popup tổng quan ưu tiên hiển thị số học viên cần chăm sóc và cần gia hạn, sau đó là task cần nhận và thời gian còn lại đến deadline.

## Tracker công việc

Tracker sử dụng cùng Google Apps Script và Spreadsheet với ứng dụng chính. Phiên Tracker được Apps Script cấp khi đăng nhập website, có thời hạn 7 ngày; nếu cache tạm bị dọn, backend đọc lại phiên từ `ScriptProperties`. Người dùng không cần đăng nhập lại ở trang Tracker.

### Vai trò và luồng công việc

- **Giám đốc:** giao nhiệm vụ tuần P1, quản lý quyền Manager, duyệt yêu cầu hoàn thành và duyệt/từ chối đơn nghỉ hoặc tăng ca.
- **Manager:** giao nhiệm vụ tuần P2 cho trợ giảng khác, quản lý task trong Tracker, xem và cập nhật nhiệm vụ được giao trực tiếp cho mình, và duyệt yêu cầu hoàn thành. Manager không có quyền duyệt đơn nghỉ/tăng ca.
- **Trợ giảng:** nhận nhiệm vụ tuần, cập nhật ghi chú, gửi output hoàn thành riêng; có thể tạo việc cá nhân P3/P4 và gửi đơn nghỉ/tăng ca.
- Với task giao nhiều trợ giảng, mỗi người gửi output riêng. Task chỉ chuyển sang chờ duyệt khi tất cả người được giao đã gửi; Giám đốc/Manager xem output và số lượng đã gửi theo từng người rồi duyệt task một lần. Nếu task bị trả lại, mọi người phải gửi lại output.
- Người được giao không thể nhận task không phân công cho mình; khi task đang chờ duyệt, không thể đổi danh sách người được giao. Thay đổi người được giao trước khi chờ duyệt sẽ xóa output cũ để tránh dùng lại kết quả của người đã bị gỡ.
- Khi hết tuần, task tuần đã hoàn thành được lưu trữ; task chưa hoàn thành tiếp tục giữ nguyên để theo dõi. Task bật **Lặp lại hàng tuần** được giao lại ở trạng thái mới, deadline được chuyển thêm một tuần và trợ giảng cần nhận lại.
- Mỗi chu kỳ task lặp bắt đầu với báo cáo tiến độ và vấn đề hỗ trợ trống; output tuần trước không hiển thị như báo cáo của tuần mới.
- Trợ giảng có thể gửi **Báo cáo tiến độ** gồm phần đã làm và vấn đề cần hỗ trợ; Giám đốc/Manager xem báo cáo trong bảng task đã nhận. Báo cáo mới nhất được giữ trên task.
- **Việc cá nhân P3/P4:** P3 là ưu tiên trước, P4 là ưu tiên sau. Người tạo cập nhật ghi chú và tự đánh dấu hoàn thành, không cần Manager/Giám đốc duyệt.
- Trợ giảng chỉ nhận dữ liệu task/đơn thuộc tài khoản của mình. Manager và Giám đốc có trang Tracker riêng theo vai trò; Manager có thể mở cả lối vào **Công việc của tôi** và **Quản lý tiến độ**. Vai trò thực tế luôn lấy từ phiên Apps Script; nếu tài khoản được nhận diện là trợ giảng, trang chỉ hiển thị và cho thao tác trên nhiệm vụ được giao cho tài khoản đó.

### Cập nhật tức thời và đồng bộ

Các thao tác ghi mới được thực hiện đồng bộ và tuần tự bằng `ScriptLock`; giao diện nhận kết quả ngay trong lần gọi API, không phải chờ time trigger hay gọi lặp API để kiểm tra trạng thái. Backend vẫn giữ sheet `ApiRequestQueue` và worker để xử lý các yêu cầu còn lại từ client cũ trong giai đoạn cập nhật. Backend cache nén dữ liệu đọc chung tối đa 8 giây và xóa cache khi website ghi dữ liệu liên quan; nếu dữ liệu vượt giới hạn của cache, backend tự đọc trực tiếp từ Sheet. Vì vậy thay đổi được sửa trực tiếp trong Spreadsheet có thể mất tối đa 8 giây mới xuất hiện. Danh sách tên trợ giảng ở màn hình đăng nhập được cache 30 giây và xóa cache khi thêm/xóa trợ giảng qua website. Việc lưu lại dữ liệu học viên sau các thay đổi được gom theo đợt và giới hạn tối đa một lần tải toàn bộ Sheet mỗi 15 giây; thao tác vẫn cần kết nối mạng cho tới khi được xác nhận.

### Cập nhật Apps Script cho Tracker

Sau khi thay mã backend bằng `tracker-backend.gs.txt`, chạy `initDatabase` nếu cần khởi tạo sheet, sau đó triển khai **New version** của Web app. Các thay đổi quyền và API Tracker chỉ có hiệu lực trên deployment đã cập nhật. Nếu đăng nhập báo chưa cấp quyền Tracker hoặc lỗi thiếu sheet, kiểm tra deployment và chạy khởi tạo database.

## Avatar học viên

Avatar mới được tải lên Google Drive qua Apps Script, không cần máy chủ Node riêng. Chỉ chấp nhận PNG, JPEG hoặc WebP và kích thước tối đa 5 MB.

Trong `tracker-backend.gs.txt`, có thể đặt `AVATAR_FOLDER_ID` để lưu ảnh vào một thư mục Drive cụ thể; để trống thì Apps Script tạo/dùng thư mục của tài khoản triển khai. Khi được yêu cầu, cấp quyền Drive cho Apps Script và triển khai **New version** sau khi cập nhật mã.

Yêu cầu tải ảnh cần token đăng nhập hợp lệ; trợ giảng chỉ được tải ảnh cho học viên được phân công. Ảnh hiện vẫn được chia sẻ bằng liên kết để website có thể hiển thị, vì vậy người có URL có thể xem ảnh. Chưa tải ảnh trẻ em/dữ liệu thật nếu chính sách tổ chức không chấp nhận chia sẻ kiểu này; cần chọn giải pháp lưu trữ ảnh riêng tư trước khi mở rộng sử dụng. Avatar đang dùng URL lưu trữ cũ không được tự động di chuyển; cần tải lại ảnh và cập nhật hồ sơ tương ứng.

## CSS, thư viện và kiểm thử

Tailwind được biên dịch sẵn thành `tailwind.css`; trình duyệt không tải Tailwind CDN khi mở trang. Sau khi thay utility class trong HTML hoặc `app.js`, build lại:

```sh
npm run build:css
```

Thư viện Excel, PDF và PNG được tải khi người dùng gọi chức năng xuất tương ứng, không tải trước trong luồng mở trang.

Chạy bộ kiểm tra cú pháp:

```sh
npm test
```

Bộ test chạy `node --check app.js` và kiểm tra cú pháp các script nội tuyến trên các trang HTML. Kiểm tra cú pháp riêng cho mã Apps Script:

```sh
node -e "new Function(require('fs').readFileSync('tracker-backend.gs.txt','utf8')); console.log('Tracker backend syntax OK')"
```

Kiểm tra cú pháp không thay thế cho việc thử đăng nhập và thao tác trên một Spreadsheet thử nghiệm.

## Khắc phục sự cố

| Hiện tượng | Hướng kiểm tra |
|---|---|
| Không đăng nhập được hoặc báo chưa cấp quyền Tracker | Kiểm tra URL `/exec`, quyền triển khai và phiên bản Apps Script; xác nhận backend có `verifyLogin` và cấp token Tracker. |
| Báo thiếu sheet | Mở Apps Script, chạy `initDatabase`, cấp quyền nếu được hỏi rồi tải lại trang. |
| Trang tải được nhưng dữ liệu không đồng bộ | Kiểm tra Internet, URL Apps Script và quyền truy cập Spreadsheet của tài khoản triển khai. Xem thông báo lỗi trên trang và log Apps Script. |
| API proxy local không hoạt động | Kiểm tra `node server.js`, cổng `3002` hoặc giá trị `PORT`; trình duyệt sẽ gửi POST trực tiếp tới Apps Script. Nếu vẫn không phản hồi, kiểm tra URL `/exec`, quyền triển khai và kết nối mạng. |
| Tracker/website vẫn hiện phiên bản cũ | Kiểm tra deployment đã chọn **New version**; làm mới cache trình duyệt/service worker. |
| PWA không cài được | Dùng HTTPS hoặc `localhost`, kiểm tra manifest, icon và service worker trong DevTools. |
| Avatar tải thất bại | Kiểm tra quyền Drive của Apps Script, giới hạn định dạng/kích thước, deployment mới nhất và dung lượng Drive. |
| CSS mới không xuất hiện | Chạy `npm run build:css`, xác nhận `tailwind.css` được cập nhật và triển khai tệp đó cùng HTML. |

## Lưu ý

- Mật khẩu cần từ 4 đến 128 ký tự và được lưu trực tiếp trong Google Sheet để tiện quản lý nội bộ. Tài khoản đang lưu hash sẽ chuyển sang dạng chữ thường sau lần đăng nhập thành công tiếp theo.
- Ứng dụng dùng nội bộ; chỉ chia sẻ website và Spreadsheet với người cần sử dụng, vì Spreadsheet có thông tin học viên.
- Các thao tác ghi được xử lý lần lượt; cần có Internet để lưu và đồng bộ dữ liệu.
