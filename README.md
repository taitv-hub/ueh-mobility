# UEH Mobility — demo độc lập

Demo tiếng Việt; không gọi dịch vụ đặt xe thật, không mở khóa, không thu thông tin sinh viên. Repo tạo mới, không có remote và không sao chép code/giao diện TCH.

## Chạy trên Windows, không cần Node

1. Mở thư mục này trong File Explorer, nhấp đúp **Mo-UEH-Mobility.cmd**. Cho phép cửa sổ PowerShell tiếp tục chạy; ứng dụng sẽ mở tại http://127.0.0.1:4173/.
2. Giữ cửa sổ đó mở khi dùng. Dừng bằng Ctrl+C hoặc đóng cửa sổ. Nếu báo cổng 4173 đang dùng, đóng cửa sổ UEH Mobility đang chạy rồi thử lại.

Có thể chạy từ PowerShell ngay tại thư mục này: `.\Mo-UEH-Mobility.cmd`. Bản đồ OSM và tìm địa chỉ cần Internet. Để bật camera, dùng Chrome hoặc Edge trên chính máy chạy demo tại địa chỉ localhost, rồi cho phép camera khi trình duyệt hỏi. Ứng dụng chỉ đọc khung hình trên thiết bị, không gửi hình ảnh đi. Khi không có camera hoặc từ chối quyền, nhập mã mẫu bằng tay. `localhost` trên điện thoại là chính điện thoại, không tự kết nối đến máy tính; dùng bản in hoặc ảnh chụp mã trên thiết bị thứ hai để quét. Muốn chạy trên điện thoại từ một máy khác cần cấu hình HTTPS và máy chủ phù hợp, chưa có trong bản này.

Tùy chọn cho lập trình viên có Node 18+: `node server.js`; kiểm thử `node --test tests/*.test.js`.

## Bấm thử

Trang chủ là phần giới thiệu và hướng dẫn. **Chạy thử hành trình** mở chuỗi mô phỏng E302 → A.203 tự chạy; **Thử giữ chỗ** và **Thử quét xe** mở trang thao tác tương ứng. Xe, vé và bãi đỗ đều là dữ liệu mẫu. Các chế độ quét camera và nhập mã vẫn có trong phần mở rộng.

* Chọn **Thử hành trình từ phòng E → phòng A**, rồi **Đi thử từ phòng**. Nhân vật đi từ cửa phòng qua CT1 xuống trệt, qua cổng Nguyễn Văn Thủ tới trạm E. Đến cuối cảnh sẽ chuyển sang OSM. Thanh tiến độ cho phép tua nhanh. Chọn xe máy điện để đi ra xe XM-01.
* Xe điện E → A.203: điền hoặc quét QR xe, xác nhận thuê, bấm **Chạy thử Xe máy điện**. Tuyến liền tới cổng xe A-P1 mô phỏng. Thử trả tại bãi khác trước, sau đó chọn A-P1. Khi trả thành công, hướng dẫn tiếp từ cửa đi bộ A-P1 qua sảnh lên phòng.
* FLEX A → E302: chọn điểm đi A, phòng E302 và FLEX. Bật lượt V để ghé trạm V hoặc bỏ chọn để đi thẳng. Giữ một chỗ rồi thử mã sai, mã đúng trên vé và quét lại. Sau khi lên xe mới dùng được **Xác nhận xuống xe** để sang phần chỉ dẫn đến phòng. Chiều E → A luôn đi thẳng.
* Bấm tiêu đề cảnh 3D để thu gọn. Chỉ dẫn chữ vẫn dùng được. Việc chạy thử, tua hoặc đổi góc nhìn không thay đổi trạng thái vé hoặc lượt thuê.
* Kiểm tra trên preview 4173 ở khung desktop và 390 × 844. Cả hai hành trình giữ đúng phòng, từ chối bãi sai, chặn xuống xe khi chưa quét và từ chối mã quét lặp.

## Nguồn và độ tin cậy

* [UEH FLEX](https://www.ueh.edu.vn/cuoc-song-ueh/tin-tuc/ueh-flex-giai-phap-di-chuyen-linh-hoat-mo-rong-ket-noi-giao-thong-xanh-tai-ueh-79176): trạm A đối diện 138B Nguyễn Đình Chiểu, V 115 Trần Quốc Thảo, E 06 Phan Kế Bính. Không nhầm trạm E với địa chỉ sự kiện 54 Nguyễn Văn Thủ. Chưa xác minh tọa độ trạm.
* Cảnh đi bộ được dựng trong Mobility từ dữ liệu phòng, cửa, hành lang, CT1 và cổng tầng trệt trong [floor-rooms.ts](https://github.com/taitv-hub/Tech-Convergence-Hub/blob/6327dd271675796ffd5fc87e929687edcf8a82a0/components/wayfinding/floor-rooms.ts) và [CampusEMap.tsx](https://github.com/taitv-hub/Tech-Convergence-Hub/blob/6327dd271675796ffd5fc87e929687edcf8a82a0/components/wayfinding/CampusEMap.tsx). Chiều cao, dáng đi, đoạn ngoài cổng và cảnh trong nhà A được mô phỏng.
* Nền bản đồ và hình học tuyến © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Các tuyến mẫu lưu trong src/road-samples.js và src/route-library.js lấy qua OSRM với hồ sơ ô tô, gồm hai chiều A–E và điểm ghé V. Đầu E/V là mốc đường xấp xỉ. Đầu A của FLEX dùng vị trí gần ghim trong liên kết UEH công bố. Cổng xe A-P1 là điểm mẫu gần cơ sở A được gắn lên đường. Thứ tự điểm ghé, xe, thời gian, đường đi bộ, bãi và ghế đều mô phỏng. Dữ liệu hình học được lưu cục bộ để có thể chạy thử khi dịch vụ định tuyến không phản hồi. Nền OSM cần Internet.
* Chuyển động nhân vật và xe dùng phối cảnh Three.js, các thành phần dựng mới trong src/scene.js. Giấy phép của Three.js, Leaflet và các thư viện QR nằm trong vendor.
* Cần khảo sát tọa độ trạm/cổng, bãi được phép, lối đi bộ, các tầng và cửa phòng, đồng thời xin quyền dữ liệu và API từ đơn vị vận hành trước khi dùng thực địa.

## Các file của bản cập nhật hành trình

* `src/app.js`, `src/flex.js` xử lý lựa chọn trạm, vé và các bước lên xe, xuống xe, đi tiếp.
* `src/journey.js`, `src/map.js`, `src/route-map.js` nối chặng trong nhà với bản đồ ngoài đường. `src/road-samples.js`, `src/route-library.js` lưu tuyến đường mẫu.
* `src/scene.js`, `index.html`, `extra.css` hiển thị và điều khiển cảnh đi bộ, xe buýt và xe điện. `vendor/three.min.js`, `vendor/LICENSE-three.txt` cung cấp thư viện dựng cảnh và giấy phép.
* `tests/journey.test.js` kiểm tra thứ tự trạm trước và sau khi đặt. `README.md` ghi cách chạy, cách thử và nguồn dữ liệu.
