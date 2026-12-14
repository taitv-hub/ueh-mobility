# CampusLink — đề xuất kết nối các cơ sở UEH

Bản thử nghiệm VI/EN giữa **Campus A ↔ E**, không đặt xe thật, không điều khiển khóa và không thu thông tin sinh viên. [Ghi chú kiểm thử, dữ liệu mẫu và giới hạn](docs/PREVIEW-20261214.md).

## Chạy trên Windows, không cần Node

1. Mở thư mục này trong File Explorer, nhấp đúp **Mo-UEH-Mobility.cmd**. Cho phép cửa sổ PowerShell tiếp tục chạy; ứng dụng sẽ mở tại http://127.0.0.1:4173/.
2. Giữ cửa sổ đó mở khi dùng. Dừng bằng Ctrl+C hoặc đóng cửa sổ. Nếu báo cổng 4173 đang dùng, đóng cửa sổ CampusLink đang chạy rồi thử lại.

Có thể chạy từ PowerShell ngay tại thư mục này: `.\Mo-UEH-Mobility.cmd`. Bản đồ dùng dữ liệu OSM cục bộ; khi không có mạng trình duyệt dùng phông hệ thống. Để bật camera, dùng Chrome hoặc Edge trên chính máy chạy demo tại địa chỉ localhost, rồi cho phép camera khi trình duyệt hỏi. Ứng dụng chỉ đọc khung hình trên thiết bị, không gửi hình ảnh đi. Khi không có camera hoặc từ chối quyền, nhập mã mẫu bằng tay. `localhost` trên điện thoại là chính điện thoại, không tự kết nối đến máy tính; dùng bản in hoặc ảnh chụp mã trên thiết bị thứ hai để quét. Muốn chạy trên điện thoại từ một máy khác cần cấu hình HTTPS và máy chủ phù hợp, chưa có trong bản này.

Tùy chọn cho lập trình viên có Node 18+: `node server.js`; kiểm thử `node --test tests/*.test.js`.

## Phần trình diễn CampusLink

Trang chủ chiếu intro một lần mỗi phiên. Chọn VI hoặc EN rồi bấm xem để mở phiên bản cùng ngôn ngữ, kể cả trên trang video. Nút **Xem intro** luôn tồn tại, kể cả sau khi đã xem hoặc khi dùng khung điện thoại. Nếu bật giảm chuyển động hay trình duyệt không phát được bản tương tác, nút mở trang MP4 có nút phát và hỗ trợ phát trong trang trên điện thoại. Trang đích, vé đã lưu và tên thư mục GitHub không đổi.

Mạng cơ sở đầu intro dùng danh sách từ [Kho tri thức UEH](https://hotro.ueh.edu.vn/bai-viet/dia-chi-cac-co-so-cua-ueh-12008). Nền đường và mặt nước từ OpenStreetMap/OpenMapTiles, phân bố nhẹ để đọc trên điện thoại. Chỉ có 144 Phạm Đức Sơn được đánh dấu theo khu vực tuyến phố, không gán tọa độ số nhà. Đây là sơ đồ giới thiệu phạm vi đề xuất, không phải mạng tuyến xe đang hoạt động. [Danh sách điểm đón/trả thí điểm FLEX do DSA công bố](https://dsa.ueh.edu.vn/tin-tuc/ueh-flex-giai-phap-di-chuyen-linh-hoat-mo-rong-ket-noi-giao-thong-xanh-tai-ueh/) là phạm vi riêng tại TP.HCM. Web chỉ mô phỏng đặt xe/các bước thực hiện cho A ↔ E. Xe buýt FLEX và xe đạp điện là hai cách đi, không phải chuyến nhiều phương tiện.

## Bấm thử

Mở **Tìm chuyến** hoặc **Khung điện thoại**. Chọn phương tiện trước, rồi chọn điểm đi và phòng đến ở cơ sở kia. Ví dụ **UEH FLEX → E302 → A.201 → Xem chuyến**. **Hướng dẫn** chỉ hiện khi bấm; chuyến đang đi được đề nghị tiếp tục.

* **FLEX:** chọn xe và ghế trống trên sơ đồ mẫu. Ghế A/D sát cửa sổ; B/C cạnh lối đi. Giữ ghế, quét vé mẫu hoặc nhập mã, xác nhận xuống xe để xem đường vào phòng.
* **Xe đạp điện:** chọn xe còn pin, đi bộ ra bãi, dùng mã mẫu hoặc nhập mã, sau đó trả đúng bãi đích. Lượt thuê chỉ kết thúc khi trả thành công.
* **Trên xe FLEX:** bản đồ tự hiện khi xác nhận vé. Biểu tượng xe cam chạy theo tuyến mô phỏng; đoạn đã đi màu cam, đoạn còn lại màu xanh. `Theo xe` có thể bật/tắt. Vị trí xe và quãng đường còn lại không phải GPS thật.
* **Trong nhà:** chọn 3D để xem mô hình cơ sở. Kéo để xoay, chụm hai ngón hoặc dùng nút phóng/thu, bấm **Toàn cảnh** để thấy toàn khối. Nếu không tải được, app trở về 2D mà không mất vé hoặc phòng đến.

## Nguồn và độ tin cậy

* [UEH FLEX](https://www.ueh.edu.vn/cuoc-song-ueh/tin-tuc/ueh-flex-giai-phap-di-chuyen-linh-hoat-mo-rong-ket-noi-giao-thong-xanh-tai-ueh-79176): trạm A đối diện 138B Nguyễn Đình Chiểu, V 115 Trần Quốc Thảo, E 06 Phan Kế Bính. Không nhầm trạm E với địa chỉ sự kiện 54 Nguyễn Văn Thủ. Chưa xác minh tọa độ trạm.
* Cảnh đi bộ được dựng trong CampusLink từ dữ liệu phòng, cửa, hành lang, CT1 và cổng tầng trệt trong [floor-rooms.ts](https://github.com/taitv-hub/Tech-Convergence-Hub/blob/6327dd271675796ffd5fc87e929687edcf8a82a0/components/wayfinding/floor-rooms.ts) và [CampusEMap.tsx](https://github.com/taitv-hub/Tech-Convergence-Hub/blob/6327dd271675796ffd5fc87e929687edcf8a82a0/components/wayfinding/CampusEMap.tsx). Chiều cao, dáng đi, đoạn ngoài cổng và cảnh trong nhà A được mô phỏng.
* Nền bản đồ và hình học tuyến © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Các tuyến mẫu lưu trong src/road-samples.js và src/route-library.js lấy qua OSRM với hồ sơ ô tô, gồm hai chiều A–E và điểm ghé V. Đầu E/V là mốc đường xấp xỉ. Đầu A của FLEX dùng vị trí gần ghim trong liên kết UEH công bố. Cổng xe A-P1 là điểm mẫu gần cơ sở A được gắn lên đường. Thứ tự điểm ghé, xe, thời gian, đường đi bộ, bãi và ghế đều mô phỏng. Dữ liệu hình học được lưu cục bộ để có thể chạy thử khi dịch vụ định tuyến không phản hồi. Các tuyến không phải chỉ dẫn đạp xe ngoài thực tế.
* Chuyển động nhân vật và xe dùng phối cảnh Three.js, các thành phần dựng mới trong src/scene.js. Giấy phép của Three.js, Leaflet và các thư viện QR nằm trong vendor.
* Cần khảo sát tọa độ trạm/cổng, bãi được phép, lối đi bộ, các tầng và cửa phòng, đồng thời xin quyền dữ liệu và API từ đơn vị vận hành trước khi dùng thực địa.

## Các file của bản cập nhật hành trình

* `src/app.js`, `src/mobility.js` xử lý lựa chọn trạm, vé và các bước lên xe, xuống xe, đi tiếp.
* `src/journey.js`, `src/map.js`, `src/route-map.js` nối chặng trong nhà với bản đồ ngoài đường. `src/road-samples.js`, `src/route-library.js` lưu tuyến đường mẫu.
* `src/scene.js`, `index.html`, `extra.css` hiển thị và điều khiển cảnh đi bộ, xe buýt và xe điện. `vendor/three.min.js`, `vendor/LICENSE-three.txt` cung cấp thư viện dựng cảnh và giấy phép.
* `tests/journey.test.js` kiểm tra thứ tự trạm trước và sau khi đặt. `README.md` ghi cách chạy, cách thử và nguồn dữ liệu.
