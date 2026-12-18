# Campus Link

Bản thử nghiệm VI/EN giữa **Campus A ↔ E**, không đặt xe thật, không điều khiển khóa và không thu thông tin sinh viên. [Ghi chú kiểm thử, dữ liệu mẫu và giới hạn](docs/PREVIEW-20261214.md).

## Chạy trên Windows, không cần Node

1. Mở thư mục này trong File Explorer, nhấp đúp **Mo-UEH-Mobility.cmd**. Cho phép cửa sổ PowerShell tiếp tục chạy; ứng dụng sẽ mở tại http://127.0.0.1:4173/.
2. Giữ cửa sổ đó mở khi dùng. Dừng bằng Ctrl+C hoặc đóng cửa sổ. Nếu báo cổng 4173 đang dùng, đóng cửa sổ CampusLink đang chạy rồi thử lại.

Có thể chạy từ PowerShell ngay tại thư mục này: `.\Mo-UEH-Mobility.cmd`. Bản đồ dùng dữ liệu OSM cục bộ; khi không có mạng trình duyệt dùng phông hệ thống. Để bật camera, dùng Chrome hoặc Edge trên chính máy chạy demo tại địa chỉ localhost, rồi cho phép camera khi trình duyệt hỏi. Ứng dụng chỉ đọc khung hình trên thiết bị, không gửi hình ảnh đi. Khi không có camera hoặc từ chối quyền, nhập mã mẫu bằng tay. `localhost` trên điện thoại là chính điện thoại, không tự kết nối đến máy tính; dùng bản in hoặc ảnh chụp mã trên thiết bị thứ hai để quét. Muốn chạy trên điện thoại từ một máy khác cần cấu hình HTTPS và máy chủ phù hợp, chưa có trong bản này.

Tùy chọn cho lập trình viên có Node 18+: `node server.js`; kiểm thử `node --test tests/*.test.js`.

## Phần trình diễn Campus Link

Trang chủ hiển thị giao diện chuyến đi thật trong khung điện thoại dọc. Bấm toàn bộ khung hoặc nhãn **Mở giao diện điện thoại** để xem intro đúng VI/EN, phát tắt tiếng trong điện thoại. Bỏ qua hoặc xem hết sẽ tới chọn phương tiện, điểm đi, phòng đến và bản đồ chuyến. Nếu trình duyệt chặn tự phát hoặc bật giảm chuyển động, dùng **Phát intro** hoặc **Bỏ qua intro**. Hướng dẫn chỉ mở khi bấm.

Mạng cơ sở đầu intro dùng danh sách từ [Kho tri thức UEH](https://hotro.ueh.edu.vn/bai-viet/dia-chi-cac-co-so-cua-ueh-12008). Nền đường và mặt nước từ OpenStreetMap/OpenMapTiles, phân bố nhẹ để đọc trên điện thoại. Chỉ có 144 Phạm Đức Sơn được đánh dấu theo khu vực tuyến phố, không gán tọa độ số nhà. Đây là sơ đồ giới thiệu phạm vi đề xuất, không phải mạng tuyến xe đang hoạt động. [Danh sách điểm đón/trả thí điểm FLEX do DSA công bố](https://dsa.ueh.edu.vn/tin-tuc/ueh-flex-giai-phap-di-chuyen-linh-hoat-mo-rong-ket-noi-giao-thong-xanh-tai-ueh/) là phạm vi riêng tại TP.HCM. Web chỉ mô phỏng đặt xe/các bước thực hiện cho A ↔ E. Xe buýt FLEX và xe đạp điện là hai cách đi, không phải chuyến nhiều phương tiện.

## Bấm thử

Mở khung điện thoại trên trang chủ. Chọn phương tiện trước, rồi chọn điểm đi và phòng đến ở cơ sở kia. Ví dụ **UEH FLEX → E302 → A.201 → Xem chuyến**. Chuyến đang đi được đề nghị tiếp tục.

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

## Xe đạp và bãi xe (18/12/2026)

Chọn Xe đạp điện để xem xe3D trước form. Ba nút Pin / Giá đỡ / Màn hình đưa camera tới đúng bộ phận; Đặt lại góc nhìn trở về toàn xe. Bản đồ trên điện thoại lấy cùng dữ liệu OSM và tuyến đã chọn. Xe Blender107KB không dùng thương hiệu hay asset thương mại. Nếu không có WebGL, ảnh từ cùng mô hình và thông tin vẫn có; `start.html?mode=ebike&webgl=off` kiểm nhánh ảnh thay thế.

Bãi E nằm trong sân trước (thiết kế15ô), tách khỏi FLEX06PhanKếBính. A-P1 đã chuyển ra khuôn viên3Công trường Quốc Tế. Ghim địa điểm không phải cổng/bãi: lối bãi và dãy đỗ được bố trí đề xuất theo M01, chờ xác nhận; sức chứa thiết kế25–30. Các số xe/ô trống chỉ là trạng thái trên thiết bị, không lấy từ hệ thống bãi. Không đặt hoặc mở khóa xe thật.

`src/bay-layout.js` giữ một bộ vị trí/layout, `src/bike-bays.js` cấp snapshot cho map, thẻ và3D. Kiểm trạng thái trên đường dẫn trip bằng `bayCampus=A&bayState=empty|full|unknown` (hoặc E). Unknown không được coi là0; không nhận/trả khi chưa có dữ liệu, không trả khi đầy, không tạo lượt trùng khi tải lại.
