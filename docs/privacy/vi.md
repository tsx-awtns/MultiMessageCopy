# MultiMessageCopy: Chính sách quyền riêng tư

Phiên bản 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Tài liệu này giải thích MultiMessageCopy làm việc với dữ liệu nào, dữ liệu đó đi đâu và bạn xóa chúng như thế nào. Nó mô tả những gì mã nguồn đã công bố thực hiện.

## Phạm vi của tài liệu này

MultiMessageCopy là dự án mã nguồn mở do Eiris công bố trên GitHub. Dự án gồm hai phần: plugin chạy trong Discord, Vesktop, Equibop hoặc trình duyệt của bạn, và trình cài đặt cho Windows cùng các tập lệnh PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git và kho npm thuộc về bên khác. Họ xử lý dữ liệu theo quy tắc riêng, và tài liệu này không nói thay cho họ.

MultiMessageCopy không có máy chủ riêng và không có tài khoản riêng. Nó không chứa quảng cáo, phân tích hay theo dõi, và không gửi tin nhắn hoặc cài đặt của bạn cho dự án.

## Plugin đọc gì trong Discord

Plugin chỉ làm việc với những tin nhắn mà tài khoản Discord của bạn vốn đã xem được. Nó đọc chúng khi bạn chọn, sao chép, lưu thành ảnh hoặc xuất, hoặc khi bạn mở một trong các cửa sổ này. Có thể bao gồm:

- nội dung tin nhắn, thời gian, chỉnh sửa, câu trả lời, tin nhắn chuyển tiếp, tin nhắn ghim và liên kết
- tên, tên hiển thị, biệt danh trên máy chủ, ID người dùng và ảnh đại diện của những người trong cuộc trò chuyện
- tên và ID của cuộc trò chuyện hoặc kênh, máy chủ và các vai trò được nhắc đến
- tệp đính kèm, hình ảnh, video, nhãn dán, emoji và bản xem trước liên kết
- biểu cảm cùng số lượng, và bình chọn cùng câu trả lời và số phiếu. Plugin không đọc ai đã bày tỏ cảm xúc hoặc bình chọn.
- ID người dùng của chính bạn, để đánh dấu tin nhắn của bạn trong bản xuất

Tin nhắn cũ hơn được tải qua ứng dụng Discord bằng phiên đăng nhập Discord thông thường của bạn. Plugin không đọc hoặc lưu mật khẩu hay mã đăng nhập của bạn.

Mục đích luôn là chức năng mà bạn đã khởi động. Tin nhắn đã chọn nằm trong bộ nhớ cho đến khi bạn thoát lựa chọn, đóng cửa sổ hoặc tắt ứng dụng.

## Những gì được lưu trên thiết bị của bạn

- Cài đặt plugin: các lựa chọn của bạn, ví dụ định dạng, màu sắc, ngôn ngữ và việc có ẩn tên hay không. Bản mod ứng dụng, Vencord hoặc Equicord, lưu chúng cùng với các cài đặt khác. Những từ bạn nhập để ẩn không được lưu.
- Lần xuất gần nhất: với mỗi cuộc trò chuyện bạn đã xuất toàn bộ, gồm ID kênh, ID tin nhắn mới nhất và thời gian. Nhờ đó có tính năng "Mới từ". Không có nội dung tin nhắn nào được lưu ở đó.
- Bảng nhớ tạm: nội dung bạn sao chép được đưa vào bảng nhớ tạm của hệ thống. Windows có thể giữ lịch sử bảng nhớ tạm hoặc đồng bộ nếu bạn đã bật.
- Tệp đã xuất: được lưu ở nơi bạn chọn. MultiMessageCopy không giữ danh sách và không bao giờ xóa chúng.
- Tệp tạm trên máy tính: mỗi lần xuất trước tiên được ghi vào một thư mục có tên bắt đầu bằng mmc-work-export. Thư mục này có thể chứa tin nhắn, phương tiện và các tệp hoàn chỉnh của lần xuất đó ở dạng đọc được. Thư mục bị xóa khi bạn đóng lần xuất đã xong, khi bạn hủy và khi xuất thất bại. Sau sự cố, lần xuất tiếp theo sẽ xóa thư mục. Dữ liệu đã xóa có thể vẫn còn trên ổ đĩa cho đến khi bị ghi đè. Trình cập nhật PowerShell cũ dùng một thư mục bắt đầu bằng mmc-update.

## Khi nào dữ liệu rời khỏi thiết bị của bạn

Không phải mọi thứ đều diễn ra cục bộ. Có các kết nối sau:

- Discord (discord.com): tải tin nhắn cũ hơn cho "Chọn tất cả" và cho việc xuất. Discord thấy kênh nào được yêu cầu, giống như khi bạn cuộn lên trong cuộc trò chuyện.
- Máy chủ phương tiện của Discord (cdn.discordapp.com, media.discordapp.net và tương tự): tải tệp nếu bạn bật tải phương tiện, và tải hình ảnh để tạo PDF và ảnh.
- GitHub (github.com, api.github.com, raw.githubusercontent.com và các máy chủ tải xuống của nó): kiểm tra cập nhật khi ứng dụng khởi động, nếu được bật, và luôn kiểm tra khi bạn mở cài đặt plugin hoặc tìm bản cập nhật. Các bản cập nhật và trình cài đặt cũng được tải từ đó.

Mọi máy chủ bạn kết nối đều thấy địa chỉ IP, thời gian và các chi tiết kỹ thuật như tên chương trình. MultiMessageCopy không thêm tên, nội dung tin nhắn hay mã định danh riêng vào các yêu cầu gửi tới GitHub. GitHub cho dự án biết một tệp đã được tải bao nhiêu lần, nhưng không cho biết ai đã tải.

Tệp HTML đã xuất cũng có thể liên hệ với Discord: nếu bạn không tải phương tiện, trình duyệt sẽ tải ảnh từ máy chủ của Discord khi ai đó mở tệp. Tệp PDF, Word và Excel, cùng các bản xuất có phương tiện đã tải, chứa sẵn hình ảnh hoặc chỉ chứa liên kết.

## Tin nhắn của người khác

Bản xuất hoặc bản sao thường chứa dữ liệu cá nhân của người khác. Bạn quyết định lưu gì, giữ ở đâu và đưa cho ai, và bạn chịu trách nhiệm về điều đó. Tùy nơi bạn sống và mục đích sử dụng, luật bảo vệ dữ liệu, bản quyền, tính bảo mật và điều khoản của Discord có thể được áp dụng.

- Chỉ xuất những gì bạn cần và xóa khi không còn cần nữa.
- Hãy hỏi những người liên quan trước khi bạn chuyển hoặc công bố tin nhắn của họ.
- Bản xuất không được bảo vệ bằng mật khẩu. Tệp HTML được mã hóa để phát hiện thay đổi, nhưng khóa nằm ngay trong tệp. Bất kỳ ai có tệp đều có thể đọc.

## Ẩn tên

"Ẩn tên" thay thế các tên đã biết, ID, ảnh đại diện, liên kết Discord và tên tệp, cùng những từ bạn thêm vào. Nó hoạt động trên thiết bị của bạn, trước khi bất cứ thứ gì được sao chép hoặc lưu.

Đây là công cụ hỗ trợ, không phải bảo đảm ẩn danh. Biệt danh mà plugin không biết, tên rất ngắn, văn phong, thời gian, hình ảnh, các liên kết khác và chính nội dung vẫn có thể cho thấy ai là ai. Hãy luôn kiểm tra kết quả trước khi chia sẻ.

## Trình cài đặt và cập nhật

Trình cài đặt và các tập lệnh không đọc tin nhắn Discord. Chúng tìm Discord, Vesktop, Equibop, trình duyệt, thư mục mã nguồn và công cụ dựng trên máy tính của bạn: trong các thư mục đã biết, các chương trình đang chạy và danh sách chương trình đã cài của Windows. Kết quả ở lại trên máy tính của bạn.

- GitHub: phiên bản mới nhất của MultiMessageCopy và các tệp của nó, mã nguồn của Vencord hoặc Equicord, kể cả khi bạn để trình cài đặt lấy phiên bản mới nhất của chúng, và chương trình mà các dự án này dùng để kết nối Discord với bản dựng của họ.
- Kho npm (registry.npmjs.org): pnpm và các gói mà Vencord hoặc Equicord cần để dựng. Bản thân quá trình dựng có thể tải thêm các tệp khác mà những dự án này yêu cầu.
- nodejs.org và GitHub: bản sao riêng của Node.js và Git, chỉ khi chúng thiếu hoặc không phù hợp và chỉ sau khi bạn đồng ý.
- GitHub và nodejs.org: các phiên bản mới nhất của Vencord, Equicord, Vesktop, Equibop, Git và Node.js, khi trình cài đặt khởi động, khi bạn tìm lại hoặc thêm thư mục, và sau khi hoàn tất một tác vụ, ví dụ sau khi cập nhật thành công. Trình cài đặt chỉ tra cứu những gì tìm thấy trên máy tính này.

Trình cài đặt giữ dữ liệu của nó trong thư mục MultiMessageCopy ở %APPDATA% và %LOCALAPPDATA%:

- các thư mục mã nguồn, đích và phiên bản mà nó đã cài, cùng cài đặt trình cài đặt của bạn
- trình duyệt bạn đã xác nhận trong phần thiết lập trình duyệt, cùng mã kiểm tra của bản dựng đó. Trình cài đặt không đọc dữ liệu trình duyệt nào
- nhật ký gồm các bước, đường dẫn thư mục và kết quả của công cụ dựng. Đường dẫn có thể chứa tên người dùng Windows của bạn. Nhật ký cũ hơn 30 ngày sẽ bị xóa vào lần chạy trình cài đặt tiếp theo.
- bản sao lưu của thư mục plugin và của tệp cài đặt nơi Vesktop hoặc Equibop giữ thư mục đã chọn. Theo mặc định, 10 bản sao lưu plugin mới nhất của mỗi lần cài đặt được giữ lại.
- bản sao của các tệp do chính bạn thay đổi trong thư mục Vencord hoặc Equicord, được tạo trước khi cập nhật thư mục đó. Theo mặc định, 10 bản sao mới nhất của mỗi thư mục được giữ lại.
- bản ghi của mỗi thay đổi: thư mục, các commit cùng tên và checksum của các tệp bị thay đổi. Cùng với bản sao của bản build trước, nó được dùng để hoàn tác một thay đổi bị gián đoạn. Bản sao của bản build bị xóa khi thay đổi hoàn tất hoặc được hoàn tác. Với các thay đổi đã hoàn tất, mặc định giữ 20 bản ghi mới nhất.
- báo cáo chẩn đoán, chỉ khi bạn lưu. Tên người dùng, đường dẫn thư mục, địa chỉ và tên các tệp bạn đã sửa được lược bỏ. Việc chẩn đoán hỏi GitHub về phiên bản mới nhất và không gửi gì khác.
- một bản sao của trình cài đặt để plugin có thể khởi động nó, và các công cụ dựng riêng

Nhật ký và bản sao lưu không chứa tin nhắn Discord, và không có gì trong số này được tải lên.

## Máy tính và trình duyệt

Trên máy tính, việc tải phương tiện, PDF, ảnh và trình cài đặt dùng một thành phần hỗ trợ chạy bên ngoài trang Discord. Nó chỉ chấp nhận địa chỉ là máy chủ phương tiện của Discord và GitHub.

Trong trình duyệt không có thành phần hỗ trợ này. Cài đặt và lần xuất gần nhất được giữ trong bộ nhớ trình duyệt của discord.com hoặc bởi tiện ích mở rộng, tệp được lưu như tải xuống thông thường, còn PDF, tạo ảnh và trình cài đặt không khả dụng. Xóa dữ liệu trình duyệt của discord.com sẽ xóa bộ nhớ này.

## Dữ liệu được giữ bao lâu và cách xóa

- "Quyền riêng tư và dữ liệu" trong cài đặt plugin cho thấy những gì được lưu. Tại đó bạn có thể xóa các lần xuất gần nhất, nhật ký, bản sao lưu và tệp tạm.
- "Quyền riêng tư và dữ liệu" trong trình cài đặt cũng làm như vậy với nhật ký, bản sao lưu, tệp tạm và công cụ dựng riêng.
- Bản ghi thay đổi và báo cáo chẩn đoán cũng có thể xóa trong trình cài đặt. Bản ghi và bản sao lưu của thay đổi chưa hoàn tất vẫn còn cho đến khi bạn quyết định.
- Tệp đã xuất, bảng nhớ tạm và tệp tải xuống được giữ cho đến khi bạn xóa chúng.
- Việc gỡ cài đặt sẽ xóa thư mục plugin và dựng lại bản mod ứng dụng mà không có plugin. Cài đặt plugin, các lần xuất gần nhất, dữ liệu trình cài đặt và thư mục mã nguồn được giữ lại để bạn có thể quay lại. Sau đó bạn có thể xóa %APPDATA%\MultiMessageCopy và %LOCALAPPDATA%\MultiMessageCopy.
- Nếu bạn đã bật đồng bộ đám mây trong Vencord hoặc Equicord, cài đặt plugin có thể nằm trong đó. Bạn kiểm soát điều này trong bản mod ứng dụng.

## Câu hỏi và thay đổi

Dự án không nhận tin nhắn, cài đặt hay bản xuất của bạn, nên không thể tra cứu, sửa hoặc xóa chúng thay bạn. Với dữ liệu do Discord, GitHub hoặc bên khác nắm giữ, hãy liên hệ với họ.

Câu hỏi về MultiMessageCopy có thể được đặt trên trang vấn đề của dự án trên GitHub. Trang đó là công khai, vì vậy đừng đăng dữ liệu riêng tư hoặc tin nhắn ở đó.

Tài liệu này là một phần của plugin và thay đổi cùng với nó. Phiên bản và ngày được hiển thị ở đầu trang, và các phiên bản trước có thể đọc trong lịch sử của kho mã.

---

Tệp này được tạo từ `privacy/vi.json`. Cùng nội dung này có trong plugin và trình cài đặt, có thể đọc ở đó mà không cần internet.
