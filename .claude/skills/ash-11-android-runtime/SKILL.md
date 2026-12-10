---
name: ash-11-android-runtime
description: >
  Full verbatim knowledge of Android Runtime — chapter 11 of the Android Security
  Handbook, kept in the original English. Trigger: runtime concept, class loading, JIT AOT idea, Zygote, ClassLoader hierarchy, hidden API.
---

> Source: Android Security Handbook (FlyPhantomFly), chapter `11-Android-Runtime`. Notion page_id:
> `4319039973708152822fe023fcf282c6` · GitHub: https://github.com/FlyPhantomFly/android-security-handbook/tree/main/11-Android-Runtime

> **Nguồn.** Android Security Handbook (FlyPhantomFly) — thư mục `11-Android-Runtime`. Nội dung CC BY 4.0 · code MIT.
>
> GitHub: [https://github.com/FlyPhantomFly/android-security-handbook/tree/main/11-Android-Runtime](https://github.com/FlyPhantomFly/android-security-handbook/tree/main/11-Android-Runtime)
>
> *(Bản dịch tiếng Việt — giữ nguyên thuật ngữ chuyên môn, code và sơ đồ.)*


# 11 — Android Runtime

| Chương | Thứ nó phụ trách mà chương này sẽ không nhắc lại |
| --- | --- |
| 12 — DEX Internals | Container `.dex` ở mức byte: header, map list, các bảng ID string/type/proto/field/method, các encoded item, và toàn bộ bảng opcode. |
| 13 — ART | Phần triển khai ART: cấu trúc file OAT và VDEX, nội bộ `dex2oat`, các bộ garbage collector, cơ chế dispatch quick/entrypoint, và cơ chế gọi method (method invocation). |
| 14 — Dalvik | Máy ảo Dalvik lịch sử, trace JIT của nó, và so sánh chi tiết bytecode kiểu stack-machine với register-machine. |

Khi chương này cần một trong các sự kiện đó, nó sẽ dẫn link tới chương tương ứng. Hãy theo link khi bạn muốn đào sâu; bạn không cần nó để hoàn thành chương này.

---

## 1. Giới thiệu

### 1.1 Vấn đề mà một runtime giải quyết

Hãy tưởng tượng bạn đã viết một bộ hướng dẫn lắp một cái kệ sách, và bạn muốn bộ hướng dẫn đó dùng được ở mọi quốc gia trên Trái Đất. Bạn không biết người đọc dùng đơn vị đo nào, họ có máy khoan hay chỉ có tua vít, hay gỗ của họ được bán theo độ dày hệ mét hay hệ inch. Bạn có hai lựa chọn. Bạn có thể viết một tờ hướng dẫn khác nhau cho mỗi quốc gia, hoặc bạn có thể viết **một** tờ hướng dẫn trừu tượng và thuê một người phiên dịch ở mỗi nước để chuyển các bước trừu tượng của bạn sang đơn vị và dụng cụ bản địa, ngay tại chỗ.

Một **runtime** chính là người phiên dịch đó. Bạn viết chương trình của mình một lần, ở dạng trừu tượng. Trên mỗi máy khác nhau, một phần mềm đọc dạng trừu tượng đó và biến nó thành các lệnh mà bộ xử lý bản địa thực sự hiểu được. Chương trình không cần biết nó đang chạy trên một ARM Cortex-A53 năm 2014, một ARM Cortex-X4 năm 2024, hay một bộ giả lập (emulator) x86-64 trên laptop của bạn. Runtime biết điều đó, và runtime hấp thụ sự khác biệt.

> **Định nghĩa** — **Runtime** (còn gọi là *managed runtime* hay *virtual machine*). Một phần mềm nạp một chương trình được viết bằng một tập lệnh trừu tượng và thực thi nó — hoặc bằng cách đọc từng lệnh trừu tượng một và thực hiện tác động của nó (*interpretation* — thông dịch), hoặc bằng cách dịch chúng sang tập lệnh thật của bộ xử lý rồi để bộ xử lý chạy (*compilation* — biên dịch). Trong khi chương trình chạy, runtime cũng cung cấp các dịch vụ mà chương trình phụ thuộc: cấp phát bộ nhớ, thu hồi bộ nhớ tự động, kiểm tra kiểu (type checking), xử lý ngoại lệ (exception handling), các hook lập lịch luồng, và reflection.

> **Định nghĩa** — **Android Runtime (ART)**. Runtime cụ thể mà Android đã ship kể từ Android 5.0 Lollipop. Nó nạp DEX bytecode, verify (kiểm chứng) nó, thực thi nó bằng một hỗn hợp của interpretation, just-in-time compilation và ahead-of-time compilation, và quản lý heap của app. Kể từ Android 12 nó được phân phối như một system module cập nhật được (updatable) thay vì bị nung cứng vào image của OS. Phần triển khai của nó là chương 13 — ART; chương này nói về *vai trò* mà nó đảm nhận.

Giờ hãy xét điều gì vỡ nếu runtime không tồn tại. Không có nó, mọi ứng dụng sẽ phải ship machine code đã biên dịch sẵn cho mọi kiến trúc bộ xử lý mà Android từng hỗ trợ: ARMv5, ARMv7, ARM64, x86, x86-64, và MIPS trong những năm đầu. Mỗi app sẽ lớn gấp năm lần khi tải về, hoặc sẽ âm thầm hỏng trên một thiết bị mà nhà phát triển chưa bao giờ test. Tệ hơn, mọi ứng dụng sẽ tự quản lý bộ nhớ bằng machine code thô, nghĩa là mọi ứng dụng đều có khả năng mắc toàn bộ danh mục lỗi memory-corruption — buffer overflow, use-after-free, double free, type confusion — và hệ điều hành sẽ không có cách nào ràng buộc điều đó.

> **Mô hình tư duy** — Hãy coi runtime như một **chuẩn container vận tải (shipping container)**. Trước khi có container, mỗi cảng cần thiết bị khác nhau cho mỗi loại hàng. Sau khi có container, hàng hóa trở nên trừu tượng: một cái hộp có hình dạng đã biết. Các cảng chuyên vào việc di chuyển những cái hộp, chứ không phải di chuyển chuối, xe hơi và thép. DEX bytecode là container vận tải của Android. Runtime là chiếc cần cẩu ở mỗi cảng.

### 1.2 "Runtime" nghĩa là gì, một cách chính xác

Từ "runtime" bị dùng quá tải trong ngành máy tính và bạn sẽ nghe nó được dùng theo ba cách khác nhau. Hãy ghim chặt nghĩa nào đang được nói đến, mỗi lần, bởi người phỏng vấn dùng sự nhập nhằng này như một bộ lọc.

| Cách dùng | Ý nghĩa | Câu ví dụ |
| --- | --- | --- |
| Runtime như một *khoảng thời gian* | Khoảng thời gian trong lúc một chương trình đang thực thi, trái với compile time. | "Kiểu được phân giải tại runtime, không phải tại compile time." |
| Runtime như một *thư viện* | Một thư viện hỗ trợ được link vào chương trình để cung cấp các dịch vụ ngôn ngữ. | "C runtime cung cấp `malloc` và `printf`." |
| Runtime như một *execution engine* | Phần mềm nạp và thực thi một tập lệnh trừu tượng. | "ART là runtime của Android." |

Trong chương này, trừ khi nói rõ khác đi, **runtime nghĩa là execution engine**. Khi bạn đọc "tại runtime", đó là nghĩa khoảng-thời-gian và nó sẽ rõ ràng từ ngữ cảnh.

Còn một cái bẫy thứ tư. `java.lang.Runtime` là một *class*, không phải runtime. Nó là một đối tượng API Java nhỏ phơi bày một nhúm tiện ích: báo cáo kích thước heap, yêu cầu garbage collection, thêm shutdown hook, nạp thư viện native, và — cái quan trọng với bạn — sinh ra tiến trình ở mức hệ điều hành qua `Runtime.getRuntime().exec()`. Phần 3.11 bao quát đầy đủ về nó, vì nó là một trong những method đơn lẻ có hệ quả lớn nhất trong bảo mật ứng dụng Android.

> **Cảnh báo** — Đừng nhầm lẫn "the runtime" (ART, execution engine) với `java.lang.Runtime` (một class có method `exec()`). Một báo cáo non tay viết rằng "app dùng Runtime, vốn nguy hiểm" sẽ bị trả lại. Hãy nói "app gọi `java.lang.Runtime.exec()` với một chuỗi mà nó dựng từ input do kẻ tấn công kiểm soát", và phát hiện (finding) đó mới khả thi để hành động.

### 1.3 Vì sao Android không thể ship một Java SE JVM

Đây là mẩu lịch sử Android bị hiểu sai nhiều nhất, và câu trả lời trung thực có ba luồng độc lập: pháp lý, kỹ thuật, và chiến lược. Cả ba đều chỉ về cùng một hướng.

**Luồng một — bản quyền (licensing).** Trong giai đoạn 2005–2008, Java thuộc sở hữu của Sun Microsystems (Oracle mua lại Sun năm 2010). Sun phân phối nền tảng Java dưới một chế độ cấp phép tách thành ba phiên bản: Java SE cho desktop và server, Java EE cho server, và **Java ME** (Java Micro Edition, trước đây là J2ME) cho điện thoại và thiết bị nhúng. Java ME là con đường được cấp phép, được chúc phúc cho điện thoại di động, và nó đi kèm một mô hình royalty tính theo từng thiết bị cùng một quy trình chứng nhận do Sun và các nhà mạng kiểm soát.

> **Định nghĩa** — **Java ME / J2ME**. Nền tảng Java cắt gọn của Sun cho thiết bị hạn chế, phân tầng thành một *configuration* (CLDC — Connected Limited Device Configuration, định nghĩa VM và các thư viện lõi) cộng với một *profile* (MIDP — Mobile Information Device Profile, định nghĩa UI và mô hình ứng dụng). Ứng dụng được gọi là MIDlet. Nó thống trị phần mềm điện thoại phổ thông từ khoảng 2001 đến 2008.

Google không muốn Java ME. Mô hình ứng dụng của Java ME bị phân mảnh — mỗi hãng điện thoại ship một bản triển khai MIDP hơi khác nhau với kích thước màn hình khác, API tùy chọn khác, và chính sách bảo mật khác, nên "viết một lần, chạy mọi nơi" trên thực tế nghĩa là "viết một lần, debug trên bốn mươi cái điện thoại". Java ME cũng bị khóa bởi nhà mạng (carrier-gated): trên hầu hết các mạng, một MIDlet cần một chứng chỉ (certificate) được ký bởi một CA do nhà mạng phê duyệt để chạm vào mạng hoặc hệ thống file mà không bị hỏi quyền ở mỗi lời gọi. Đó là điều ngược lại với một hệ sinh thái ứng dụng mở.

Cấp phép Java SE cũng kém hấp dẫn không kém. Giấy phép Java SE của Sun chỉ cho phép dùng nền tảng Java trong các bản triển khai vượt qua Technology Compatibility Kit và triển khai đầy đủ đặc tả (specification). Một nền tảng điện thoại triển khai một *tập con* của Java SE và thay thế bộ công cụ đồ họa không phải là thứ mà giấy phép field-of-use của Java SE dự liệu.

Câu trả lời của Google là dựng một nền tảng dùng **ngôn ngữ Java** và một **thư viện class tương thích Java**, mà không cấp phép một VM của Sun hay stack Java ME — và, điều then chốt, không tự gọi mình là Java. Android biên dịch mã nguồn Java bằng một `javac` chuẩn, tạo ra các file `.class` chuẩn chứa JVM bytecode chuẩn, rồi *dịch* các file `.class` đó sang một định dạng hoàn toàn khác, DEX, được thực thi bởi một VM hoàn toàn khác mà Google tự viết từ đầu. Đặc tả ngôn ngữ Java không được sở hữu theo cách ngăn bạn viết một trình biên dịch cho nó; đặc tả JVM là một tài liệu mà bạn được tự do không triển khai.

> **Dưới nắp ca-pô (Under the Hood)** — Quyết định thiết kế này là lý do vì sao bản build của một app Android có hình hài hai giai đoạn kỳ lạ đó. Bạn biên dịch sang các file `.class` JVM mà không thiết bị Android nào sẽ thực thi, thuần túy như một biểu diễn trung gian (intermediate representation), rồi một công cụ thứ hai (`dx` trong lịch sử, `d8` và `r8` ngày nay) dịch bytecode kiểu stack của JVM sang bytecode kiểu register của DEX. Trông có vẻ lãng phí, và đúng là có hơi lãng phí một chút — nhưng nó có nghĩa là Android được tái sử dụng cả thế giới trình biên dịch Java, trình biên dịch Kotlin, annotation processor, và các thư viện thao túng bytecode mà không phải tự viết cái nào.

**Luồng hai — thư viện class.** Một ngôn ngữ chẳng là gì nếu không có thư viện của nó. Mã Java mong đợi `java.lang.String`, `java.util.HashMap`, `java.io.InputStream`, và hàng nghìn class khác tồn tại. Google cần một bản triển khai những class đó mà nó có thể ship tự do. Nó lấy **Apache Harmony**, một bản tái triển khai mã nguồn mở theo kiểu clean-room của thư viện class Java SE, phát triển dưới Apache Software Foundation và cấp phép theo Apache License 2.0 dễ dãi.

> **Định nghĩa** — **Apache Harmony**. Một bản triển khai mã nguồn mở, clean-room của thư viện class Java SE và VM, khởi xướng bởi Apache Software Foundation năm 2005. Sun từ chối cấp cho Harmony giấy phép TCK theo điều khoản chấp nhận được, nên Harmony không bao giờ được chứng nhận là "Java", và dự án bị ngừng năm 2011. Đến lúc đó Android đã fork thư viện class và tiếp tục duy trì nó độc lập dưới tên `libcore`.

Thư viện class của Android nằm trong AOSP tại `libcore/`. Tổ tiên của nó vẫn còn thấy được trong mã nguồn đến tận ngày nay: nhiều file mang header bản quyền của Apache Harmony. Qua các năm Android đã dần thay mã có gốc Harmony bằng mã có gốc OpenJDK (Android 7.0 Nougat là đợt di cư lớn sang `libcore` dựa trên OpenJDK), nhưng luận điểm kiến trúc vẫn đứng vững: thư viện class của Android luôn là một bản triển khai được duy trì riêng, không phải một bản sao của Sun.

Điều này có một hệ quả trực tiếp mà bạn sẽ gặp liên tục trong reverse engineering. `libcore` của Android chứa các class không hề tồn tại trong Java SE, quan trọng nhất là cả gói `dalvik.system`: `dalvik.system.BaseDexClassLoader`, `dalvik.system.DexClassLoader`, `dalvik.system.PathClassLoader`, `dalvik.system.InMemoryDexClassLoader`, `dalvik.system.DexPathList`, `dalvik.system.DexFile`, và `dalvik.system.VMRuntime`. Mỗi cái trong số đó là một cái tên bạn sẽ grep trong một file DEX, và mỗi cái đều đặc thù cho Android.

**Luồng ba — vụ kiện tụng, và vì sao nó không thay đổi phần kỹ thuật.** Oracle kiện Google năm 2010 về các API Java được tái triển khai trong Android. Vụ kiện kéo dài một thập kỷ và kết thúc ở Tòa án Tối cao Hoa Kỳ năm 2021, nơi phán quyết rằng việc Google tái sử dụng các khai báo API Java là fair use. Kết cục đó quan trọng về mặt pháp lý và thú vị về mặt lịch sử, nhưng nó không thay đổi dù chỉ một dòng trong thiết kế của runtime. Các quyết định kỹ thuật đã được đưa ra trong 2005–2008 và bị dẫn dắt bởi những ràng buộc ở tiểu mục kế tiếp.

### 1.4 Khung phần cứng năm 2008

Các quyết định thiết kế trông có vẻ tùy tiện cho đến khi bạn biết cỗ máy mà chúng được tạo ra để phục vụ. HTC Dream (chính là T-Mobile G1), thiết bị Android đầu tiên được ship, chính là cỗ máy mà runtime được thiết kế cho nó.

| Tài nguyên | HTC Dream, 2008 | Một điện thoại tầm trung, 2025 | Tỷ lệ |
| --- | --- | --- | --- |
| RAM | 192 MB | 8 GB | \~44× |
| Flash nội bộ cho app | 256 MB | 128 GB | \~500× |
| CPU | 1 × ARM11 @ 528 MHz, in-order, ARMv6 | 8 × lõi ARMv9 @ 2–3 GHz, out-of-order | Khổng lồ |
| Instruction cache | 16 KB | 64 KB mỗi lõi, cộng L2/L3 lớn | \~4× mỗi lõi |
| Swap space | Không có | Không có (Android vẫn không dùng disk swap; nó dùng ZRAM) | — |
| Pin | 1150 mAh | 5000 mAh | \~4× |

Bốn ràng buộc rơi ra từ bảng đó, và mỗi cái đều định hình runtime.

**Ràng buộc 1 — RAM là tài nguyên khan hiếm nhất, và không có swap.** Trên desktop, khi hết bộ nhớ, kernel ghi các page ít dùng gần đây nhất ra đĩa và chạy tiếp. Android chưa bao giờ làm vậy với bộ nhớ của app, bởi vì ghi vào NAND flash thì chậm và làm mòn flash. Nên khi Android hết RAM, một thứ gì đó phải *chết*: low-memory killer kết liễu một tiến trình nền. Mỗi byte RAM mà runtime dùng cho mỗi app là một byte đẩy một app khác tiến gần hơn tới chỗ bị giết. Đây là lý do runtime chia sẻ bộ nhớ giữa các tiến trình một cách quyết liệt (Zygote, phần 2.4) và vì sao định dạng DEX được thiết kế quanh các constant pool dùng chung, có thể memory-map được, thay vì từng file riêng cho mỗi class.

**Ràng buộc 2 — lưu trữ nhỏ và chậm.** 256 MB flash nội bộ phải chứa system image, mọi app đã cài, và dữ liệu của mọi app. Một định dạng ứng dụng mà nhân bản chuỗi `"java/lang/String"` một lần cho mỗi file class — đúng y những gì một file JAR đầy `.class` làm — là không kham nổi. Việc DEX dùng một string pool dùng chung duy nhất cho mỗi file là một phản ứng trực tiếp. Chương 12 — DEX Internals trình bày bố cục byte đạt được điều đó.

**Ràng buộc 3 — CPU là in-order và single-issue.** Một bộ xử lý **in-order** thực thi các lệnh đúng theo thứ tự chương trình; nếu một lệnh phải chờ dữ liệu từ bộ nhớ, toàn bộ pipeline đình trệ (stall). Một bộ xử lý **out-of-order** hiện đại tìm việc độc lập để làm trong khi chờ. ARM11 trong chiếc G1 là in-order. Điều đó có nghĩa mỗi lệnh có thể tránh được là một chi phí thật, và mỗi nhánh (branch) khó đoán là một lần stall thật. Dispatch của interpreter — nhánh gián tiếp (indirect branch) nhảy tới handler cho bytecode kế tiếp — chính xác là một nhánh khó đoán như vậy. Do đó, giảm *số lượng dispatch* đáng giá rất nhiều trên phần cứng này, và đó chính là toàn bộ lập luận cho một bytecode kiểu register (phần 1.5).

**Ràng buộc 4 — ngân sách pin.** Mỗi lệnh được thực thi tiêu tốn năng lượng. Một runtime thực thi gấp ba số lệnh để làm cùng một việc sẽ rút pin theo tỷ lệ gần như tương ứng. Năm 2008 đây không phải là thứ "có thì tốt"; một chiếc điện thoại trụ được sáu tiếng là một chiếc điện thoại chẳng ai mua.

> **Mô hình tư duy** — Đừng nghĩ về các ràng buộc năm 2008 là "họ có một cái máy tính chậm". Hãy nghĩ về nó như **thiết kế một runtime ngôn ngữ cho một thiết bị có ít bộ nhớ hơn một tab trình duyệt hiện đại, không thể paging ra đĩa, và phải sống sót cả ngày với một viên pin nhỏ hơn một bộ bài tây**. Dưới những ràng buộc đó, "cứ ship một cái JVM" không phải một lựa chọn thận trọng, nó là một ảo tưởng.

### 1.5 Register machine so với stack machine, từ nguyên lý đầu tiên

Đây là quyết định thiết kế mà người ta trích dẫn nhiều nhất và hiểu ít nhất. Đây là phiên bản nguyên lý-đầu-tiên. Phần so sánh opcode-từng-cái chi tiết thuộc về chương 14 — Dalvik; những gì theo sau là phần cốt lõi khái niệm bạn cần để suy luận về nó.

Một **virtual machine** thực thi một tập lệnh trừu tượng. Ở đâu đó nó phải giữ các giá trị nó đang xử lý — các operand. Có hai cách kinh điển để tổ chức kho lưu trữ đó.

> **Định nghĩa** — **Stack machine**. Một virtual machine trong đó các lệnh lấy operand từ, và trả kết quả về, một stack (ngăn xếp) ngầm định kiểu last-in-first-out. Các lệnh không nêu tên operand của chúng; operand là "bất cứ thứ gì đang nằm trên đỉnh stack". JVM là một stack machine.

> **Định nghĩa** — **Register machine**. Một virtual machine trong đó các lệnh nêu tên rõ ràng các vị trí lưu trữ mà chúng đọc và ghi. Những vị trí đó được gọi là *virtual register*, và mỗi method frame có một số lượng cố định các register đó. Dalvik và DEX là register machine. "virtual register" nghĩa là một slot được đánh số trong frame của method, không phải một thanh ghi CPU vật lý; trình biên dịch mới quyết định sau rằng virtual register nào được cấp thanh ghi phần cứng thật.

Xét biểu thức `c = a + b`, với `a`, `b`, và `c` là các biến cục bộ.

Trên một **stack machine**, VM phải trước tiên đưa `a` lên stack, rồi đưa `b` lên stack, rồi thực thi một lệnh add vốn pop hai giá trị và push tổng của chúng, rồi chuyển kết quả ra khỏi stack vào `c`. Đó là bốn lệnh:

```txt
# chuỗi stack-machine mang tính khái niệm — không phải cú pháp JVM bytecode theo nghĩa đen
load  a        # push giá trị của a
load  b        # push giá trị của b
add            # pop hai, push tổng
store c        # pop tổng vào c
```

Trên một **register machine**, các operand vốn đã nằm sẵn trong các slot được đánh số, nên phép cộng nêu tên chúng trực tiếp. Đó là một lệnh:

```txt
# chuỗi register-machine mang tính khái niệm — không phải cú pháp DEX theo nghĩa đen
add  c, a, b   # slot c nhận slot a cộng slot b
```

Giờ là insight then chốt, và nó không phải "ít lệnh hơn thì nhanh hơn" — đó là phiên bản hời hợt.

> **Định nghĩa** — **Dispatch**. Vòng lặp trong cùng của interpreter: nạp lệnh kế tiếp, giải mã (decode) opcode của nó, và nhảy tới khối native code triển khai nó. Trên một CPU thật, cú nhảy đó là một nhánh *gián tiếp* (indirect branch — địa chỉ đích được tính từ opcode, thường qua một jump table), và indirect branch là loại khó nhất để một branch predictor đoán đúng.

Mỗi lệnh VM được thực thi tốn một lần dispatch. Một lần dispatch trên một lõi ARMv6 in-order tốn phần nạp, phần decode, nhánh gián tiếp, và — khi branch predictor đoán sai, điều nó thường làm trên một jump table với hàng chục đích gần như đồng xác suất — một lần flush toàn bộ pipeline. *Công việc* của chính phép cộng là một lệnh ARM. *Chi phí phụ trợ (overhead)* quanh nó mới là phần đắt đỏ.

Vậy nên chiến thắng thật sự của register machine là thế này: **nó làm cùng một công việc với khoảng một phần ba số lần dispatch.** Các phân tích đã công bố về hai thiết kế báo cáo rằng bytecode kiểu register cho cùng một chương trình chứa ít lệnh hơn đáng kể (mỗi lệnh riêng lẻ lớn hơn, vì nó phải mã hóa các số slot operand của mình), và việc giảm số lần dispatch chuyển thành một sự giảm thật về thời gian thực thi khi thông dịch. Bytecode to ra tính theo byte; số vòng quanh vòng lặp interpreter giảm đi. Trên một thiết bị mà interpreter đang làm phần lớn công việc vì chưa có JIT, đánh đổi đó là đúng.

```mermaid
flowchart LR
    subgraph SM["Stack machine — 4 dispatches for c = a + b"]
        S1["fetch/decode<br/>load a"] --> S2["fetch/decode<br/>load b"] --> S3["fetch/decode<br/>add"] --> S4["fetch/decode<br/>store c"]
    end
    subgraph RM["Register machine — 1 dispatch for c = a + b"]
        R1["fetch/decode<br/>add c, a, b"]
    end
    SM --> COST1["4 indirect branches<br/>4 chances to mispredict"]
    RM --> COST2["1 indirect branch<br/>1 chance to mispredict"]
```

Sơ đồ trên đối chiếu hai thiết kế trên đúng cùng một biểu thức nguồn. Hãy đọc nó như một mô hình chi phí, không phải một bản liệt kê code. Mỗi hộp trong hàng stack-machine là một vòng đầy đủ quanh vòng lặp fetch–decode–execute của interpreter, và mỗi vòng kết thúc bằng một indirect branch tới handler cho opcode kế tiếp. Register machine gộp bốn vòng đó thành một, bởi vì các operand chưa bao giờ ở trạng thái di chuyển; chúng ngồi yên trong các slot được đánh số suốt thời gian. Hai hộp bên phải mới là thứ thực sự tốn thời gian trên một lõi in-order: các lần flush pipeline do indirect branch bị đoán sai.

Còn một lợi ích thứ hai, ít được trích dẫn hơn, nhưng cực kỳ quan trọng với bạn trong vai trò reverse engineer. Bởi vì bytecode kiểu register nêu tên operand của nó một cách tường minh, **DEX dễ đọc hơn JVM bytecode**. Khi bạn mở Smali và thấy `add-int v0, v1, v2`, bạn biết chính xác những giá trị nào có liên quan. Trong bytecode kiểu stack bạn phải mô phỏng stack trong đầu để biết `iadd` đang cộng cái gì. Mỗi giờ bạn bỏ ra đọc Smali trong chương 68 — Reverse Engineering là một giờ được làm cho rẻ hơn nhờ một quyết định đưa ra năm 2007.

> **Cảnh báo** — Đừng lặp lại tuyên bố dân gian rằng "register-based thì luôn nhanh hơn". Đó không phải một chân lý phổ quát. Bytecode kiểu register lớn hơn, điều này gây áp lực lên instruction-cache và kích thước tải về, và một khi đã có một trình JIT tốt thì khác biệt ở *interpreter* ít quan trọng hơn nhiều vì mã nóng (hot code) không hề bị thông dịch nữa. Thiết kế đó đúng **cho một chiếc điện thoại năm 2008 không có JIT**. Hãy phát biểu theo cách đó thì bạn sẽ đúng.

### 1.6 "Managed code" thực sự nghĩa là gì

Bạn sẽ đọc thấy "các app Android chạy managed code" ở khắp nơi. Gần như không ai định nghĩa nó. Đây là phiên bản chính xác, phân rã thành bốn thuộc tính độc lập. Chúng độc lập: một runtime có thể có bất kỳ tập con nào trong số đó.

> **Định nghĩa** — **Managed code**. Mã thực thi dưới sự giám sát của một runtime vốn chịu trách nhiệm cấp phát và thu hồi bộ nhớ, thực thi hệ kiểu (type system) tại thời điểm nạp và thực thi, và làm trung gian cho việc truy cập cỗ máy bên dưới. Đối lập với nó là mã *unmanaged* hay *native*, vốn thực thi trực tiếp trên CPU không có người giám sát nào giữa nó và bộ nhớ.

**Thuộc tính 1 — quản lý bộ nhớ tự động (garbage collection).** Chương trình yêu cầu bộ nhớ bằng cách khởi tạo đối tượng và không bao giờ giải phóng chúng một cách tường minh. Một **garbage collector** định kỳ xác định những đối tượng nào vẫn còn với tới được (reachable) từ các tham chiếu sống và thu hồi phần còn lại.

> **Định nghĩa** — **Garbage collection (GC)**. Việc thu hồi tự động bộ nhớ heap mà chương trình không còn với tới được. "Reachable" nghĩa là tồn tại một chuỗi tham chiếu bắt đầu từ một *root* — một biến cục bộ trên stack của một luồng, một static field, một JNI global reference — dẫn tới đối tượng. Các đối tượng không reachable, theo định nghĩa, là những đối tượng chương trình không bao giờ dùng lại được, nên thu hồi chúng là an toàn. Các bộ collector cụ thể của ART được trình bày trong chương 13 — ART.

Hệ quả bảo mật thì lớn và cụ thể: **use-after-free và double-free không tồn tại đối với các đối tượng managed thuần túy.** Bạn không thể free một đối tượng, vì không có free. Bạn không thể dùng một dangling reference, vì chừng nào bạn còn giữ một tham chiếu thì đối tượng, theo định nghĩa, còn reachable và do đó không bị thu hồi. Cả một lớp lỗ hổng memory-corruption bị loại khỏi mã Java hoặc Kotlin của chính app.

**Thuộc tính 2 — memory safety (an toàn bộ nhớ).** Các lần truy cập mảng được kiểm tra biên (bounds-checked). Việc dereference null gây ra `NullPointerException` thay vì đọc địa chỉ 0. Số học con trỏ (pointer arithmetic) không tồn tại trong ngôn ngữ. Bạn không thể bịa ra một tham chiếu tới một địa chỉ tùy ý.

**Thuộc tính 3 — type safety (an toàn kiểu).** Mọi đối tượng có một kiểu tại runtime. Một tham chiếu kiểu `A` không thể bị ép trỏ tới một đối tượng kiểu `B` không liên quan mà không có một cast tường minh, và cast đó được kiểm tra tại runtime, ném `ClassCastException` khi thất bại. Điều này chặn *type confusion*, trong đó kẻ tấn công thuyết phục mã đối xử với các byte như sai loại đối tượng và nhờ đó đọc hoặc ghi bộ nhớ mà hệ kiểu lẽ ra đã cấm.

**Thuộc tính 4 — verification (kiểm chứng).** Trước khi runtime thực thi một method, bytecode đã được kiểm tra về tính đúng đắn cấu trúc: các kiểu operand chảy vào mỗi lệnh nhất quán trên mọi đường đi, các branch rơi vào biên lệnh thật, các slot register được khởi tạo trước khi dùng, và stack (trong trường hợp DEX là register file) nhất quán tại mọi điểm hợp lưu (merge point). Phần 3.12 trình bày chi tiết việc này. Verification là thứ khiến các thuộc tính 2 và 3 trở nên có thể thực thi được — không có nó, bytecode được chế tác bằng tay có thể nói dối về kiểu.

Giờ là phần mà ai cũng bỏ qua.

> **Cảnh báo** — **Managed không có nghĩa là an toàn.** Managed nghĩa là "cái họ lỗi memory-corruption cụ thể này không với tới được từ managed code thuần túy". Nó chẳng nói gì về logic flaw, secret hardcode, crypto hỏng, IPC không an toàn, path traversal, SQL injection, SSRF, insecure deserialization, command injection, hay một `WebView` có `addJavascriptInterface` phơi ra cho một trang từ xa. Trong các engagement Android thực tế, **gần như mọi finding bạn viết sẽ nằm trong một hạng mục mà runtime hoàn toàn không đụng tới.**

Có bốn lỗ hổng cụ thể ngay cả trong tuyên bố về memory-safety, và bạn phải biết cả bốn:

| Lỗ hổng | Vì sao nó tồn tại | Đọc thêm ở đâu |
| --- | --- | --- |
| **JNI và thư viện native** | Managed code có thể gọi vào C/C++ qua JNI. Một khi đã vào trong `libfoo.so`, không thuộc tính nào trong bốn cái áp dụng. Phần lớn các CVE memory-corruption Android thực tế nằm trong native code. | 16 — JNI, 15 — Native Code |
| **Bản thân runtime là native code** | ART được viết bằng C++. Một lỗi trong verifier, trình JIT, GC, hay class linker là một lỗi memory-corruption native có thể với tới từ managed input. | 13 — ART |
| **Reflection và ****`setAccessible`** | Reflection cho phép managed code với tới các field và method private, đánh bại tính đóng gói (encapsulation). Encapsulation chưa bao giờ là một security boundary, nhưng lập trình viên thường mặc định coi nó là vậy. | Phần 3.13, 04 — Java |
| **`sun.misc.Unsafe`**** và tương đương** | Các lối thoát hiểm (escape hatch) cố ý tồn tại cho tác giả thư viện và có thể bị mã app với tới. Chúng thực hiện truy cập bộ nhớ không kiểm tra. | Phần 5 |

> **Ghi chú của Pentester** — Khi một khách hàng nói với bạn "app của chúng tôi viết bằng Kotlin nên nó memory safe", phản hồi đúng là hỏi xem trong `lib/arm64-v8a/` có gì. Chín mươi phần trăm thời gian ở đó có một payments SDK, một analytics SDK, một anti-fraud SDK, và một media codec — tất cả đều native, tất cả đều nằm ngoài các bảo đảm managed, và thường đều được build từ một bản vendored cũ của thứ gì đó có lỗi đã biết. Chương 17 — Libraries là chương về rủi ro SDK.

### 1.7 Vì sao tất cả những điều này quan trọng với một nhà nghiên cứu bảo mật

Sáu lý do cụ thể. Mỗi cái là một việc bạn sẽ thực sự làm.

1. **Mọi Java-level hook bạn từng viết đều phụ thuộc vào interpreter.** Frida, Xposed, và LSPosed hook các managed method bằng cách buộc runtime phải *deoptimize* — ngừng chạy phiên bản đã biên dịch nhanh của một method và quay lại thông dịch nó, nơi một hook có thể được chèn vào tại điểm vào method. Nếu bạn không hiểu cơ chế đó (phần 3.15), thì khi một hook âm thầm không kích hoạt bạn sẽ chẳng có giả thuyết nào để kiểm tra.
2. **Packer và protector sống hoàn toàn trong bộ máy class-loading.** Các protector thương mại ship một APK mà DEX nhìn thấy được gần như chẳng chứa gì, rồi giải mã DEX thật lúc khởi động vào một `ByteBuffer` trao cho một `InMemoryDexClassLoader`. Unpacking là một bài toán class-loading, không phải một bài toán mật mã. Phần 3.10 và chương 40 — Obfuscation.
3. **Trạng thái biên dịch của mục tiêu thay đổi những gì bạn quan sát được.** Một method được AOT-compile hành xử khác dưới instrumentation so với một method bị thông dịch. Biết cách ép một package quay về chế độ interpret-only (phần 7) là khác biệt giữa một hook hoạt động và một buổi chiều mất trắng.
4. **Hidden API enforcement sẽ chặn mã instrumentation của bạn**, và biết ba cách bypass (phần 3.13) cứu bạn mỗi lần bạn cần chạm vào một framework API `@hide` từ một agent được tiêm vào.
5. **Runtime là một bề mặt tấn công native lớn có thể với tới bởi input không đáng tin.** Bất kỳ tiến trình nào parse một file DEX — trình cài đặt, `dex2oat`, verifier — đều đang parse các byte do kẻ tấn công cung cấp. Chương 70 — Vulnerability Research coi nó như một mục tiêu fuzzing.
6. **Kể từ Android 12 runtime cập nhật độc lập với OS.** ART là một Mainline module được phân phối qua Google Play system updates. Điều đó nghĩa là hai thiết bị báo cáo cùng một phiên bản Android có thể đang chạy các runtime khác nhau về bản chất, ảnh hưởng tới cả tuổi thọ của exploit lẫn khả năng tái lập của môi trường test của bạn. Phần 3.5 dành riêng cho các hệ quả này.

---

## 2. Kiến trúc mức cao (High-Level Architecture)

### 2.1 Runtime nằm ở đâu trong ngăn xếp Android

```mermaid
flowchart TD
    subgraph AppLayer["App process — untrusted, per-app UID"]
        APPJ["Your Java / Kotlin code<br/>compiled to DEX bytecode"]
        FW["Android framework classes<br/>Activity, Context, View, Binder proxies"]
        LIBCORE["libcore — java.*, javax.*, dalvik.system.*"]
    end
    subgraph RT["Android Runtime (ART) — same process, native code"]
        CL["Class linker<br/>+ ClassLoaders"]
        VER["Bytecode verifier"]
        INT["Interpreter"]
        JIT["JIT compiler<br/>+ code cache"]
        OATC["AOT code<br/>mmap'd from OAT"]
        GC["Garbage collector<br/>+ heap"]
    end
    subgraph NAT["Native libraries in the same process"]
        BIONIC["Bionic libc"]
        SO["app .so files via JNI"]
    end
    subgraph KERNEL["Kernel space"]
        SYSCALL(["syscalls"])
        BINDERD(["binder driver"])
        MM(["memory manager / mmap"])
    end

    APPJ --> FW --> LIBCORE
    APPJ --> CL
    CL --> VER --> INT
    INT --> JIT --> OATC
    INT --> GC
    LIBCORE -- "JNI" --> BIONIC
    APPJ -- "JNI" --> SO
    SO --> SYSCALL
    BIONIC --> SYSCALL
    GC --> MM
    FW -- "Binder IPC" --> BINDERD
    style APPJ fill:#f9d0d0
    style SO fill:#f9d0d0
```

Hãy đọc sơ đồ đó từ trên xuống dưới như "ai gọi ai", và để ý ba điều khiến người mới ngạc nhiên.

Thứ nhất, **ART không phải là một process riêng.** Không có "ART server" nào mà app của bạn nói chuyện cùng. ART là một tập các thư viện chia sẻ native (chủ yếu là `libart.so`) được map vào *chính process của app bạn*. Mỗi app process chứa bản sao riêng tư của trạng thái runtime: heap riêng, JIT code cache riêng, đồ thị class-loader riêng. Khi người ta nói "the VM", họ muốn nói đến bộ máy in-process này, không phải một daemon.

Thứ hai, **các framework class chỉ là thêm managed code mà thôi.** `android.app.Activity` là một class trong một file DEX y như của bạn. Nó không có đặc quyền. Nó tình cờ được nạp bởi một ClassLoader khác (boot class loader, phần 3.7) và được map từ một file hệ thống đã biên dịch sẵn, dùng chung, nhưng nó tuân theo cùng quy tắc. Đặc quyền nằm ở nơi khác — trong `system_server`, ở phía bên kia của một lời gọi Binder, chạy dưới một UID khác. Xem chương 25 — Binder.

Thứ ba, **các hộp màu hồng là những hộp không đáng tin.** DEX của app bạn và các file `.so` đi kèm là do kẻ tấn công kiểm soát, theo quan điểm của nền tảng: một tác giả app độc hại viết bất cứ gì họ thích ở đó. Không gì trong runtime ngăn một app độc hại làm điều độc hại *bên trong sandbox của chính nó*. Việc của runtime là tính đúng đắn (correctness), không phải sự ngăn chặn (containment). Ngăn chặn là việc của kernel, qua tách biệt UID và SELinux — các chương 21 — App Sandbox và 22 — SELinux.

### 2.2 Vòng đời đầy đủ của code, từ source tới silicon

Đây là sơ đồ cần ghi nhớ. Mỗi mũi tên đều được giải thích bên dưới nó.

```mermaid
flowchart TD
    A["Foo.java / Foo.kt<br/>human-readable source"] -->|"1 · javac or kotlinc"| B["Foo.class<br/>JVM stack-based bytecode"]
    B -->|"2 · D8 desugar + dex, or R8 shrink+optimize+dex"| C["classes.dex, classes2.dex …<br/>DEX register-based bytecode"]
    C -->|"3 · zip + align + sign"| D["app.apk / .aab split<br/>signed container"]
    D -->|"4 · PackageManagerService install"| E["/data/app/~~rand~~/pkg-rand/base.apk"]
    E -->|"5 · dex2oat, filter chosen by install reason"| F["oat/arm64/base.odex (OAT)<br/>oat/arm64/base.vdex (VDEX)"]
    E -.->|"5b · no compilation:<br/>filter = verify or quicken"| F2["base.vdex only<br/>verification results cached"]
    F -->|"6 · Zygote forks; ART mmaps the files"| G["Live app process<br/>ART instance + heap"]
    F2 --> G
    G -->|"7a · cold method"| H["Interpreted<br/>one dispatch per bytecode"]
    G -->|"7b · AOT code present"| I["Runs native code<br/>from the OAT .text"]
    H -->|"8 · hotness threshold crossed"| J["JIT compiles method<br/>into the JIT code cache"]
    J --> K["Runs JIT'd native code"]
    H -.->|"records"| P["Profile written to<br/>/data/misc/profiles/cur/…"]
    K -.->|"records"| P
    P -.->|"9 · bg-dexopt-job when idle+charging"| F
    I -->|"10 · debugger, Frida, or Xposed attaches"| H
    style A fill:#f9d0d0
    style D fill:#f9d0d0
```

**Mũi tên 1 — source tới ****`.class`****.** `javac` (cho Java) hoặc `kotlinc` (cho Kotlin) parse source của bạn, type-check nó, và phát ra các JVM class file: bytecode kiểu stack theo định dạng được định nghĩa trong Java Virtual Machine Specification. Không thiết bị Android nào sẽ thực thi các file này. Chúng tồn tại vì toàn bộ hệ sinh thái công cụ Java nói định dạng này, nên Android được annotation processor, bytecode weaver, coverage instrumenter, và chính Kotlin — miễn phí. Trình biên dịch Kotlin phát ra *cùng* định dạng, đó là lý do Kotlin và Java tương tác hoàn hảo và vì sao, trong một decompiler, Kotlin thường trông như Java hơi lạ với các lời gọi `Intrinsics.checkNotNullParameter` rắc vào.

**Mũi tên 2 — ****`.class`**** tới ****`.dex`****.** Công cụ `d8` (và tập cha tối ưu hóa của nó là `r8`) làm ba việc. Nó **desugar**, viết lại các tính năng ngôn ngữ mới hơn thành các cấu trúc mà API level tối thiểu được hỗ trợ có thể thực thi — lambda trở thành class hoặc các tương đương không dùng invoke-dynamic, default interface method được tạo companion class, và một tập con của `java.time` và `java.util.stream` được backport. Nó **translate** bytecode kiểu stack thành bytecode kiểu register, chạy một register allocator trên cái stack ngầm định. Và nó **merge** nhiều file `.class` thành ít file `.dex` với một constant pool dùng chung duy nhất. Khi bạn chạy R8 thay vì D8 thuần, nó còn shrink (loại bỏ code không với tới được), optimize (inline, devirtualize, gập hằng số), và obfuscate (đổi tên). Các chương 41 — ProGuard và 42 — R8 phụ trách việc đó.

**Mũi tên 3 — ****`.dex`**** vào trong một APK.** Các file DEX, tài nguyên đã biên dịch, `AndroidManifest.xml`, asset, và thư viện native được zip thành một APK, các entry không nén được căn 4-byte (hoặc căn theo page 16 KB trên các mục tiêu hiện đại) để có thể `mmap` trực tiếp, và archive được ký. Chương 10 — APK Internals bao quát container và mọi lược đồ chữ ký.

**Mũi tên 4 — cài đặt.** `PackageManagerService` verify chữ ký, cấp cho app một UID, tạo thư mục dữ liệu của nó với quyền sở hữu và nhãn SELinux đúng, và sao chép APK vào một thư mục đặt tên ngẫu nhiên dưới `/data/app/`. Việc ngẫu nhiên hóa trong đường dẫn (`~~xxxx~~/pkg-yyyy/`) là một biện pháp chống liệt kê; bạn không thể đoán đường dẫn APK của một app khác.

**Mũi tên 5 — ****`dex2oat`****.** Đây là trình biên dịch ahead-of-time. Cho DEX bên trong APK, một kiến trúc đích, và một **compilation filter**, nó tạo ra tối đa hai file đầu ra: một **VDEX** chứa DEX (có thể đã de-quicken) cộng với kết quả verification được cache, và một file **OAT** — một ELF shared object mà section `.text` của nó chứa native code cho các method đã biên dịch và các section dữ liệu chứa các bảng tra cứu của runtime. Cái nào trong số đó được tạo ra phụ thuộc hoàn toàn vào filter, và filter phụ thuộc vào vì sao việc cài đặt xảy ra. Nhánh nét đứt **5b** là trường hợp hiện đại phổ biến: trên một bản cài Play Store bình thường, Android *không* AOT-compile đầy đủ. Nó verify và cache, rồi để JIT cùng với việc biên dịch nền sau này làm phần còn lại. Chương 13 — ART có các định dạng file.

**Mũi tên 6 — khởi động process.** Khi một thứ gì đó launch app của bạn, `system_server` yêu cầu Zygote fork. Process con kết thúc với ART đã được khởi tạo sẵn và framework đã được nạp sẵn (phần 2.4). ART sau đó `mmap` các file VDEX và OAT của app bạn vào process mới. Để ý từ `mmap`: code không bị *đọc* vào bộ nhớ, nó bị *map*, nên các page fault vào theo nhu cầu và các page giống hệt nhau có thể được chia sẻ giữa các process.

**Mũi tên 7a / 7b — lần thực thi đầu tiên.** Bất kỳ method nào có AOT code trong file OAT đều bắt đầu thực thi native code ngay lập tức (7b). Bất kỳ method nào không có AOT code đều bắt đầu trong interpreter (7a). Trong một app hiện đại cả hai đều đúng cùng lúc, method này method kia.

**Mũi tên 8 — JIT.** Runtime đếm số lần gọi và số back-edge của vòng lặp cho các method bị thông dịch. Khi **hotness counter** của một method vượt một ngưỡng, nó được xếp hàng cho trình JIT, trình này biên dịch nó vào JIT code cache của process — một ánh xạ bộ nhớ ẩn danh (anonymous) riêng tư của process này. Các lời gọi tiếp theo chạy phiên bản đã biên dịch.

**Mũi tên 9 — profile và biên dịch nền.** Trong khi thực thi, ART ghi lại method nào nóng và class nào được dùng lúc khởi động, viết một **profile** vào `/data/misc/profiles/cur/<user>/<package>/primary.prof`. Một job được lập lịch (`bg-dexopt-job`) chạy khi thiết bị rảnh và đang sạc, và gọi lại `dex2oat` với profile đó, để *lần launch kế tiếp* của app có AOT code cho đúng các method thực sự quan trọng. Đây là **profile-guided compilation**, phần 3.2.

**Mũi tên 10 — quay lại interpreter.** Khi một debugger, một framework hooking mức Java, hay bất cứ thứ gì cần kiểm soát từng-lời-gọi attach vào, runtime *deoptimize*: nó ngừng dùng AOT và JIT code cho các method bị ảnh hưởng và ép chúng quay lại qua interpreter, nơi mọi điểm vào có thể bị chặn. Phần 3.15. Mũi tên này là mũi tên quan trọng nhất trong sơ đồ đối với một người thực hành, vì nó là lý do các hook của bạn hoạt động.

> **Mô hình tư duy** — Vòng đời là một **nhà máy với một vòng phản hồi (feedback loop)**. Source đi vào một đầu, machine code đi ra đầu kia, và telemetry từ sàn xưởng (profile) được đưa ngược về máy công cụ (`dex2oat`) để lần chạy tuần sau được tinh chỉnh theo đúng những gì nhà máy thực sự sản xuất. Không có gì trong pipeline là một-lần-xong (one-shot).

### 2.3 Mô hình process theo từng app

> **Định nghĩa** — **Process**. Đơn vị cô lập của kernel. Một process có không gian địa chỉ ảo riêng (ánh xạ riêng từ các địa chỉ chương trình dùng tới bộ nhớ vật lý), bảng file descriptor riêng, và một tập thông tin xác thực (credentials) — một user ID (UID), các group ID, và trên Android là một security context SELinux. Một process không thể đọc bộ nhớ của process khác mà không qua một cơ chế được kernel làm trung gian như `ptrace` hoặc `process_vm_readv`, cả hai đều cần quyền.

Trên một hệ Java desktop, một process JVM thường xuyên chứa nhiều ứng dụng logic: một application server chạy hàng chục web application đã triển khai bên trong một JVM, chỉ ngăn cách bởi ClassLoader và, trong lịch sử, bởi một `SecurityManager`. Android hoàn toàn bác bỏ mô hình đó.

**Trên Android, mỗi app có process Linux riêng, UID Linux riêng, và do đó một instance hoàn toàn riêng biệt của runtime.**

```mermaid
flowchart TB
    subgraph P1["Process 12841 — com.bank.app"]
        U1["UID 10241"]
        R1["ART instance<br/>own heap, own JIT cache,<br/>own ClassLoader graph"]
        D1["DEX: bank classes"]
    end
    subgraph P2["Process 12902 — com.evil.game"]
        U2["UID 10318"]
        R2["ART instance<br/>own heap, own JIT cache,<br/>own ClassLoader graph"]
        D2["DEX: game classes"]
    end
    subgraph K["Kernel — the real boundary"]
        KB(["UID/GID checks · SELinux MAC · separate page tables"])
    end
    P1 --- KB
    P2 --- KB
    P1 -. "cannot read P2's heap" .-x P2
    style P2 fill:#f9d0d0
```

Sơ đồ cho thấy sự bất đối xứng then chốt. `com.evil.game` không thể đọc heap của `com.bank.app` không phải vì ART cấm điều đó, mà vì hai cái là hai UID khác nhau trong hai không gian địa chỉ khác nhau và kernel từ chối. Nếu cả hai app chạy bên trong một instance runtime duy nhất chỉ ngăn cách bởi ClassLoader, thì sự cô lập sẽ phụ thuộc vào tính đúng đắn của hàng nghìn dòng mã thư viện Java — và lịch sử dạy rằng sự cô lập dựa trên ClassLoader trong JVM đã bị thoát khỏi nhiều lần.

Bốn hệ quả theo sau, và mỗi cái đều mang tính chịu lực (load-bearing) cho phần còn lại của bộ tài liệu này:

| Hệ quả | Chi tiết |
| --- | --- |
| Runtime không phải là một security boundary chống lại chính app | Code của chính bạn chạy trong process của chính bạn với runtime của chính bạn. Bạn có thể reflect bất cứ gì, hook bất cứ gì, và patch bộ nhớ của chính mình. Đây đúng là lý do Frida, các Xposed module, và tấn công repackaging app hoạt động. |
| Cô lập tốn bộ nhớ, nên phải được làm cho rẻ | Mỗi process cần framework được nạp. Nạp riêng cho từng app sẽ không kham nổi, đó là thứ Zygote giải quyết (2.4). |
| Crash được ngăn chặn (contained) | Một exception không bắt hoặc một segfault native giết một app, không giết cả điện thoại. So với mô hình một-VM lịch sử nơi một tenant tồi làm sập cả server. |
| Shared UID phá vỡ mô hình | Thuộc tính manifest cũ `android:sharedUserId` cho phép hai app đồng ký (co-signed) chia sẻ một UID và, tùy chọn, một process. Điều đó làm sụp đổ ranh giới giữa chúng. Nó đã bị deprecated từ API 29 và bạn nên gắn cờ (flag) nó bất cứ khi nào thấy. Xem chương 32 — Manifest. |

> **Ghi chú của Pentester** — `adb shell ps -A -o PID,USER,NAME | grep <package>` và `adb shell cat /proc/<pid>/status | grep -i uid` là hai lệnh biến điều này thành cụ thể. Hai app chia sẻ một UID sẽ hiện cùng một UID số; đó là một finding đáng viết lên, bởi vì nó có nghĩa là việc xâm nhập app yếu hơn là việc xâm nhập app mạnh hơn.

---

### 2.4 Zygote: preload một lần, fork nhiều lần

Đây là vấn đề mà Zygote giải quyết, phát biểu dưới dạng số học. Framework Android là hàng chục megabyte class. Khởi tạo một runtime nghĩa là cấp phát một heap, nạp và verify và link các class thư viện lõi, khởi tạo hệ thống tài nguyên, và làm nóng ngăn xếp đồ họa. Giả sử việc đó tốn của một thiết bị 300 mili-giây và 12 megabyte bộ nhớ riêng tư. Với hai mươi process đang chạy, đó đã là sáu giây thời gian khởi động và 240 megabyte dữ liệu giống hệt bị nhân bản trên một thiết bị tổng cộng có 192 megabyte.

Giải pháp là làm phần việc tốn kém **một lần**, trước khi có bất kỳ app nào tồn tại, rồi phát ra các bản sao.

> **Định nghĩa** — **Zygote**. Một process được `init` khởi động lúc boot, nó khởi tạo một instance ART, preload (nạp sẵn) các framework class và tài nguyên phổ biến vào heap của nó, rồi block lắng nghe trên một Unix domain socket. Khi cần một app process mới, Zygote `fork()`. Process con kế thừa runtime đã được khởi tạo đầy đủ và cái heap đã được preload mà không phải làm bất kỳ phần việc nào. Cái tên mang tính sinh học: một zygote (hợp tử) là tế bào đơn mà mọi tế bào khác hậu duệ từ đó.

> **Định nghĩa** — **`fork()`**. System call POSIX tạo một process mới bằng cách nhân bản process đang gọi. Process con nhận một bản sao toàn bộ không gian địa chỉ của process cha. Điều then chốt là bản sao đó *lười (lazy)*: kernel đánh dấu mọi page trong cả hai process là read-only và dùng chung, và chỉ tạo một bản sao riêng tư thực sự khi một trong hai ghi vào một page. Cơ chế đó là **copy-on-write**.

```mermaid
sequenceDiagram
    participant Init as init (PID 1)
    participant Zy as Zygote (app_process)
    participant SS as system_server
    participant AMS as ActivityManagerService
    participant Child as New app process

    Init->>Zy: exec app_process --zygote --start-system-server
    Note over Zy: ZygoteInit.main()
    Zy->>Zy: preload() — classes from preloaded-classes,<br/>resources, shared libs, WebView reservation
    Zy->>Zy: gcAndFinalize() then heap is "clean"
    Zy->>SS: forkSystemServer() [fork syscall]
    Note over SS: system_server: AMS, PMS, WMS … as UID 1000
    Zy->>Zy: runSelectLoop() — block on /dev/socket/zygote
    AMS->>Zy: "start com.example.app, uid=10241, seinfo=…" [Unix domain socket]
    Zy->>Child: fork() [fork syscall]
    Note over Child: heap pages shared copy-on-write with Zygote
    Child->>Child: setgroups/setresgid/setresuid → UID 10241 [syscall]
    Child->>Child: selinux_android_setcontext() → untrusted_app domain
    Child->>Child: set seccomp filter, capabilities dropped
    Child->>Child: ActivityThread.main() → bindApplication → Application.onCreate()
    Child-->>AMS: attachApplication [Binder]
```

Hãy đi qua chuỗi và để ý mỗi bước mua được gì.

`init` khởi động Zygote từ binary `app_process` với cờ `--zygote`; `ZygoteInit.main()` trong `frameworks/base/core/java/com/android/internal/os/ZygoteInit.java` chạy. Bước **preload** nạp các tên class liệt kê trong file `preloaded-classes` của nền tảng, preload các drawable và màu phổ biến, mở các shared library, và — trên các thiết bị có cấu hình phù hợp — đặt chỗ (reserve) không gian địa chỉ WebView. Rồi Zygote cố ý chạy một lượt garbage collection và finalization để cái heap nó sắp chia sẻ gọn gàng và không có rác. Từ thời điểm đó heap trên thực tế là read-only: toàn bộ mục đích là để các process con kế thừa nó và không ai làm bẩn nó.

Zygote fork `system_server` trước. Process đó trở thành UID 1000 (`system`) và chứa `ActivityManagerService`, `PackageManagerService`, `WindowManagerService` và hàng chục thứ nữa. Nó là process liên quan nhất đến bảo mật trên thiết bị mà không phải là kernel.

Zygote sau đó vào `runSelectLoop()` và block trên Unix domain socket `/dev/socket/zygote` (và `/dev/socket/zygote_secondary` cho ABI thứ hai). Khi `ActivityManagerService` cần khởi động một app, nó ghi một danh sách tham số vào socket đó: UID và GID cần trở thành, các group bổ sung, phiên bản target SDK, nhãn SELinux `seinfo`, nice name, và class entry-point.

Fork xảy ra. **Rồi, và chỉ khi đó, process con mới hạ đặc quyền (drop privilege).** Process con gọi `setgroups`, `setresgid`, và `setresuid` để trở thành UID của app; cài đặt seccomp filter của nó; chuyển SELinux context của nó sang `untrusted_app` (hoặc `platform_app`, `priv_app`, v.v. tùy theo `seinfo`); và hạ các Linux capability. Chỉ sau tất cả những điều đó nó mới gọi `ActivityThread.main()` và rốt cuộc là `Application.onCreate()` của bạn.

> **Cảnh báo** — Thứ tự ở trên là một bề mặt tấn công thực sự và đã từng là chủ đề của các lỗ hổng nền tảng thật trong quá khứ. Giữa `fork()` và khi hoàn tất việc hạ đặc quyền, process con vẫn đang chạy với credentials của Zygote (root, trong thiết kế kinh điển). Bất kỳ lỗi nào cho phép kẻ tấn công ảnh hưởng tới việc thực thi trong cửa sổ đó đều là một leo thang đặc quyền (privilege escalation). Đây là lý do đường fork được viết phòng thủ, vì sao `Zygote.forkAndSpecialize` thực hiện các bước của nó theo một thứ tự cố định, và vì sao code abort cả process thay vì tiếp tục nếu bất kỳ bước nào thất bại. Hãy mô tả điều này như một *lớp (class)* vấn đề; đừng gắn một số CVE vào nó trừ khi bạn đã kiểm chứng được một cái.

> **Dưới nắp ca-pô** — Zygote cố ý **không** gọi `exec()` sau `fork()`. Việc tạo process Unix thông thường là fork-rồi-exec, thao tác này thay thế không gian địa chỉ. Zygote fork *mà không* exec chính xác là để process con giữ cái heap đã preload. Một tác dụng phụ là ASLR (address space layout randomisation) bị kế thừa: mọi process con của Zygote có cùng bố cục thư viện và heap như Zygote và do đó như mọi process anh em. Android giảm thiểu điều này bằng việc ngẫu nhiên hóa theo từng process ở những nơi có thể, nhưng luận điểm cấu trúc đáng biết — nó là lý do vì sao "địa chỉ của `libart.so` trong một app cho biết rất nhiều về địa chỉ của nó trong một app khác" đã từng hữu ích đối với các nhà phát triển exploit trong lịch sử. Xem chương 19 — Memory.

### 2.5 Copy-on-write và cái giá của nó đối với bạn, kẻ tấn công

> **Định nghĩa** — **Copy-on-write (COW)**. Một tối ưu bộ nhớ trong đó hai process chia sẻ cùng các page frame vật lý, được đánh dấu read-only trong cả hai page table. Một lần đọc từ một trong hai process được phục vụ từ frame dùng chung. Một lần ghi gây ra một page fault; kernel cấp phát một frame mới, sao chép nội dung, remap nó thành riêng tư và ghi được trong process đang ghi, và để lần ghi tiếp tục. Hai process chỉ phân kỳ (diverge) trên các page mà chúng thực sự sửa đổi.

```mermaid
block-beta
    columns 3
    block:Z["Zygote"]:1
        z1["preloaded heap pages<br/>framework classes<br/>(clean, read-only)"]
    end
    block:PHYS["Physical RAM — one copy"]:1
        p1["frame A: java.lang.String class object"]
        p2["frame B: Activity class object"]
        p3["frame C: app-private data"]
    end
    block:C["Child app process"]:1
        c1["same virtual addresses<br/>mapped to the same frames"]
    end
    z1 --> p1
    z1 --> p2
    c1 --> p1
    c1 --> p2
    c1 --> p3
```

Sơ đồ khối cho thấy trạng thái ổn định sau một fork. Frame A và B chứa các đối tượng framework đã preload; cả Zygote và process con đều map chúng, và không bên nào ghi vào chúng, nên tồn tại đúng một bản sao vật lý bất kể bao nhiêu app đang chạy. Frame C là một page mà process con đã làm bẩn — một đối tượng mới nó cấp phát — nên nó là riêng tư của process con.

Ba hệ quả bạn nên phát biểu được ngay lập tức:

**Kế toán bộ nhớ không như người mới tưởng.** `dumpsys meminfo <package>` báo cáo Pss (Proportional Set Size), vốn chia cái giá của mỗi page dùng chung cho số process cùng chia sẻ nó. Một app trông như dùng 60 MB Pss có thể có ít hơn 60 MB nhiều về dữ liệu thực sự riêng tư. Khi bạn đang tìm xem các secret sống ở đâu trong bộ nhớ, **các private dirty page mới là nơi có dữ liệu thú vị**, bởi vì bất cứ gì dùng chung với Zygote, theo định nghĩa, là framework code đã tồn tại trước khi app mục tiêu của bạn ra đời.

**Làm bẩn các page dùng chung tốn kém cho cả thiết bị.** Trong lịch sử, các garbage collector ghi vào object header trong lúc marking sẽ làm bẩn mọi page preload trong mọi process, làm nổ tung tổng bộ nhớ hệ thống. Các collector của ART được thiết kế để tránh chạm vào các page Zygote-shared, và runtime giữ một vùng Zygote "miễn nhiễm (immune)" tường minh. Đó là một chi tiết thiết kế do chương 13 — ART phụ trách, nhưng *lý do* thì ở đây.

**Đối với một kẻ tấn công, vùng dùng chung là vùng nhàm chán.** Nếu bạn đang dump heap của một app để tìm một session token, lọc bỏ vùng Zygote-shared loại trừ ngay một phần lớn khối lượng tìm kiếm. Ngược lại, nếu bạn đang săn một memory-corruption primitive trong chính runtime, vùng dùng chung thú vị chính xác vì một write primitive rơi vào đó ảnh hưởng tới mọi process — mặc dù trên thực tế COW làm cho lần ghi đó thành riêng tư, đây là một trong các lợi ích bảo mật tình cờ của cơ chế.

> **Ghi chú của Pentester** — Lệnh thực tế để thấy sự phân chia, chạy với quyền root trên thiết bị: `adb shell "su -c 'cat /proc/<pid>/smaps_rollup'"` — chú ý dấu nháy **ngoài**, thiếu nó thì `adb shell` sẽ đưa cho thiết bị `su -c cat /proc/<pid>/smaps_rollup` và `cat` đọc stdin thay vì file. So sánh `Private_Dirty` với `Shared_Clean`. Trên một app vừa khởi động, `Shared_Clean` bị chi phối bởi phần kế thừa từ Zygote và các file OAT đã map; `Private_Dirty` là các cấp phát của chính mục tiêu của bạn.

### 2.6 Bản đồ ranh giới tin cậy (trust boundary)

Trước khi đi sâu hơn, hãy ghim vào đầu nơi các ranh giới thực sự nằm. Đây là sơ đồ ngăn bạn viết một finding tồi.

```mermaid
flowchart TB
    subgraph B1["Boundary 1 — REAL. Kernel-enforced."]
        direction LR
        A1["App A process<br/>UID 10241<br/>untrusted_app"]
        A2["App B process<br/>UID 10318<br/>untrusted_app"]
        A3["system_server<br/>UID 1000<br/>system_server domain"]
    end
    subgraph B2["Boundary 2 — REAL but narrow. Runtime-enforced."]
        V["Bytecode verifier:<br/>rejects malformed DEX<br/>before it can corrupt the runtime"]
    end
    subgraph B3["Boundary 3 — NOT a security boundary."]
        N1["private / final / package-private"]
        N2["ClassLoader separation within one process"]
        N3["Hidden API greylists"]
        N4["Root detection, integrity checks, obfuscation"]
    end
    B1 --- KERN(["Kernel: page tables, UID checks, SELinux MAC, seccomp"])
    style A2 fill:#f9d0d0
    style B3 fill:#f9d0d0
```

**Ranh giới 1 là thật.** Hai app không thể chạm vào nhau. Một app không thể chạm vào `system_server`. Điều đó đứng vững vì kernel thực thi nó bằng page table, kiểm tra credentials, mandatory access control, và seccomp filter. Phá vỡ nó là một lỗ hổng nền tảng, và đó là điều các chương 20 đến 23 nói về.

**Ranh giới 2 là thật nhưng hẹp.** Verifier thực sự ngăn một file DEX dị dạng hoặc thù địch làm hỏng trạng thái nội bộ của runtime. Đó là một sự phòng thủ của *runtime* chống lại *bytecode tồi*, điều quan trọng vì runtime là native code xử lý input không đáng tin. Nó không phải là sự phòng thủ logic của app bạn chống lại người dùng của app bạn.

**Ranh giới 3 hoàn toàn không phải là một ranh giới**, và coi nó là một ranh giới là hạng mục phổ biến nhất của finding tồi và lời khuyên khắc phục tồi trong bảo mật di động. `private` là một phép lịch sự tại compile-time mà reflection bỏ qua. Sự tách biệt ClassLoader bên trong một process có thể bị bỏ qua bởi bất cứ ai có code execution trong process đó, điều mà tác giả app có một cách dễ dàng. Hidden API enforcement là một cơ chế *tương thích ứng dụng (application-compatibility)*, và Google nói thẳng như vậy. Root detection và obfuscation là các gờ giảm tốc (speed bump) mà giá trị của chúng là tăng chi phí của các cuộc tấn công tự động hàng loạt, không phải chặn một nhà phân tích quyết tâm đang cầm thiết bị trong tay.

> **Mô hình tư duy** — Runtime là **luật chơi cờ**, không phải **quyền lực của trọng tài**. Nó đảm bảo một con tượng chỉ đi chéo, điều này giữ cho ván cờ mạch lạc. Nó không ngăn người chơi lật bàn cờ, bởi vì người chơi sở hữu bàn cờ.

---

## 3. Hoạt động nội bộ chuyên sâu (Deep Internal Working)

Đây là phần dài nhất. Nó đi qua **cái gì (what)** mỗi cơ chế là, **vì sao (why)** nó tồn tại, **khi nào (when)** nó chạy, **ở đâu (where)** nó sống trên đĩa và trong bộ nhớ, và **như thế nào (how)** runtime triển khai nó — rồi, với mỗi cái, một nhà nghiên cứu bảo mật làm gì với kiến thức đó.

### 3.1 Các chế độ thực thi: interpret, JIT, AOT

Có đúng ba cách để một managed method được thực thi, và một app đang chạy dùng cả ba cùng một lúc, trên các method khác nhau, tại cùng một khoảnh khắc.

#### Chế độ 1 — Interpretation (Thông dịch)

> **Định nghĩa** — **Interpretation**. Thực thi bytecode bằng cách đọc một lệnh mỗi lần và thực hiện tác động của nó trong native code của chính runtime, mà không tạo ra machine code cho chương trình. Interpreter là một vòng lặp: nạp opcode kế tiếp, decode nó, rẽ nhánh (branch) tới một handler, thực thi handler, tiến program counter, lặp lại.

```mermaid
flowchart LR
    PC["DEX PC<br/>points at next instruction"] --> F["Fetch 16-bit code unit"]
    F --> D["Decode opcode<br/>+ operand register numbers"]
    D --> BR{"Indirect branch<br/>to handler"}
    BR --> H1["handler: add-int"]
    BR --> H2["handler: invoke-virtual"]
    BR --> H3["handler: iget-object"]
    BR --> HN["… ~250 handlers"]
    H1 --> ADV["Advance DEX PC"]
    H2 --> ADV
    H3 --> ADV
    HN --> ADV
    ADV --> F
```

Sơ đồ là vòng lặp trong cùng của interpreter, và hộp ghi "Indirect branch to handler" là nơi chi phí nằm. Mỗi một lệnh bytecode mà chương trình thực thi đều đi qua nhánh đó. ART có nhiều hơn một bản triển khai interpreter — một bản C++ khả chuyển (portable) dùng cho tính đúng đắn và debug, và một bản assembly viết tay được tinh chỉnh để cạo bớt chu kỳ (cycle) khỏi vòng lặp này. Bản nào đang hoạt động là một chi tiết triển khai của ART do chương 13 — ART phụ trách, nhưng hình dạng của vòng lặp thì phổ quát.

| Thuộc tính | Giá trị |
| --- | --- |
| Độ trễ khởi động (startup latency) | Tốt nhất. Không có gì để biên dịch; thực thi bắt đầu ngay lập tức. |
| Tốc độ ở trạng thái ổn định | Tệ nhất. Thường chậm hơn code đã biên dịch một bậc độ lớn (order of magnitude). |
| Bộ nhớ | Tốt nhất. Không có code đã biên dịch để giữ. |
| Đĩa | Tốt nhất. Không ghi thêm gì. |
| Pin | Tệ nhất cho công việc chạy lâu, tốt nhất cho code chỉ thực thi một lần. |
| Bề mặt tấn công cho bạn | **Tốt nhất.** Mọi điểm vào method đi qua runtime code mà bạn có thể chặn. Đây là lý do các framework hooking ép deoptimization. |

#### Chế độ 2 — Just-In-Time compilation (JIT)

> **Định nghĩa** — **JIT (just-in-time) compilation**. Biên dịch bytecode thành native machine code *trong lúc chương trình đang chạy*, được kích hoạt bởi bằng chứng rằng code đủ nóng để đáng biên dịch. Đầu ra được viết vào một vùng bộ nhớ thực thi được thuộc sở hữu của process (**JIT code cache**) và các lời gọi tiếp theo nhảy thẳng vào đó.

> **Định nghĩa** — **Hotness counter**. Một bộ đếm theo từng method mà runtime tăng ở mỗi lần gọi và mỗi backward branch (một vòng lặp). Vượt một ngưỡng có thể cấu hình đánh dấu method là một ứng viên JIT. Các backward branch được đếm vì một method chỉ gọi một lần nhưng lặp một triệu lần thì nóng y như một method được gọi một triệu lần.

Lợi thế quyết định của JIT so với AOT là **thông tin (information)**. Tại compile time, một trình biên dịch tĩnh phải giả định mọi subclass đều có thể override một method, nên một virtual call phải đi qua vtable. Một JIT quan sát chương trình đang chạy có thể thấy rằng trong app này, tại khoảnh khắc này, `List` *luôn luôn* là `ArrayList`, và biên dịch một lời gọi trực tiếp với một type guard rẻ tiền, cái này quay về (fall back) nếu giả định đó có lúc nào đó bị phá vỡ. Đó là **speculative optimization** (tối ưu theo suy đoán), và nó là lý do các JIT có thể thắng các trình biên dịch tĩnh trên code hướng-đối-tượng thực tế.

| Thuộc tính | Giá trị |
| --- | --- |
| Độ trễ khởi động | Kém ở lần thực thi đầu — bạn trả giá thông dịch tới khi đạt ngưỡng, rồi trả chi phí biên dịch trên một background thread. |
| Tốc độ ở trạng thái ổn định | Xuất sắc, có tiềm năng tốt hơn AOT nhờ speculative optimization trên các kiểu đã quan sát được. |
| Bộ nhớ | Tốn một code cache (vài trăm KB đến vài MB mỗi process) cộng bộ nhớ làm việc của trình biên dịch. |
| Đĩa | Không lưu bền; mọi công việc mất đi khi process chết. |
| Pin | Biên dịch tốn năng lượng mỗi lần launch, trừ khi profile cho phép AOT tiếp quản. |
| Bề mặt tấn công cho bạn | Code cache là một vùng writable-rồi-executable, đó là lý do W\^X hardening tồn tại (3.14). Sự hiện diện của nó có thể phát hiện từ `/proc/<pid>/maps`. |

#### Chế độ 3 — Ahead-Of-Time compilation (AOT)

> **Định nghĩa** — **AOT (ahead-of-time) compilation**. Biên dịch bytecode thành native machine code *trước khi* chương trình chạy, lưu kết quả vào một file, và nạp file đó lúc khởi động process. Trên Android trình biên dịch là `dex2oat` và đầu ra là một file OAT — một ELF shared object mang code sinh ra cộng với metadata của runtime.

| Thuộc tính | Giá trị |
| --- | --- |
| Độ trễ khởi động | Hành vi ổn định tốt nhất — không biên dịch lúc launch, code được `mmap` và chạy. |
| Tốc độ ở trạng thái ổn định | Rất tốt, nhưng không khai thác được type feedback lúc runtime trừ khi một profile cung cấp nó. |
| Bộ nhớ | Tốt: các page OAT là file-backed và sạch (clean), nên chúng có thể chia sẻ và bị đuổi (evict) khi thiếu bộ nhớ. |
| Đĩa | **Tệ nhất.** Đây là ràng buộc đã giết chết AOT đầy đủ. Code đã biên dịch lớn gấp vài lần so với DEX mà nó sinh ra từ đó. |
| Pin | Tốt nhất lúc chạy. Năng lượng được tiêu một lần, lúc cài đặt hoặc trong một background job lúc rảnh. |
| Bề mặt tấn công cho bạn | Các method đã biên dịch không đi qua interpreter, nên các Java hook ngây thơ bỏ lỡ chúng cho tới khi deoptimization ép chúng quay lại. Ngoài ra, các file OAT trên đĩa là một artefact phân tích tĩnh mà bạn có thể carve (bóc tách). |

#### So sánh, cạnh nhau

| Chiều | Interpreter | JIT | AOT |
| --- | --- | --- | --- |
| Khi nào biên dịch xảy ra | Không bao giờ | Trong lúc thực thi, trên một background thread | Lúc cài đặt hoặc background job lúc rảnh |
| Chi phí trả lúc launch app | Không | Warm-up mỗi lần launch | Không |
| Chi phí trả lúc cài đặt | Không | Không | Vài phút CPU, hàng trăm MB lưu trữ (AOT đầy đủ) |
| Thông lượng đỉnh (peak throughput) | 1× (baseline) | Cao | Cao |
| Lưu bền qua các lần launch | Không áp dụng | Không | Có |
| Dùng runtime type feedback | Không áp dụng | Có, trực tiếp | Chỉ qua một profile đã ghi |
| Chi phí RAM | Thấp nhất | Code cache, private dirty | Các page OAT, file-backed clean |
| Chi phí lưu trữ | Không | Không | Lớn |
| Pin lúc chạy | Cao nhất | Trung bình | Thấp nhất |
| Thấy được trong `/proc/pid/maps` | — | Các ánh xạ code-cache ẩn danh | Các ánh xạ file `base.odex` / `base.vdex` |
| Hook được tại điểm vào method mà không deopt | Có | Không | Không |

```mermaid
flowchart TD
    START["Method is invoked"] --> Q1{"AOT code present<br/>in the OAT file<br/>for this method?"}
    Q1 -- yes --> AOTRUN["Jump to native code<br/>in mmap'd OAT .text"]
    Q1 -- no --> Q2{"JIT code present<br/>in the code cache?"}
    Q2 -- yes --> JITRUN["Jump to native code<br/>in the JIT code cache"]
    Q2 -- no --> INTERP["Interpret it"]
    INTERP --> CNT["Increment hotness counter<br/>on entry and on back-edges"]
    CNT --> Q3{"Threshold crossed?"}
    Q3 -- no --> INTERP
    Q3 -- yes --> ENQ["Enqueue for JIT compilation<br/>on the JIT thread"]
    ENQ --> JITRUN
    AOTRUN --> DEOPT{"Deoptimization requested?<br/>debugger / hook / invalid assumption"}
    JITRUN --> DEOPT
    DEOPT -- yes --> INTERP
    DEOPT -- no --> DONE["Return"]
```

Flowchart là quyết định dispatch được đưa ra cho mỗi lời gọi method. Luận điểm cấu trúc quan trọng là ba chế độ không phải là các lựa chọn thay thế được chọn một lần cho cả app; chúng được chọn **theo từng method**, và một method đơn lẻ có thể di chuyển giữa chúng trong một lần chạy. Phần đáy của sơ đồ là cạnh deoptimization, cơ chế mà mọi framework hooking Java đều phụ thuộc vào (phần 3.15).

> **Mô hình tư duy** — Interpretation là **đọc to công thức nấu ăn trong lúc nấu**. JIT là **ghi nhớ các bước bạn cứ lặp đi lặp lại, giữa chừng bữa ăn**. AOT là **công ty bán bộ kit bữa ăn cắt sẵn mọi thứ trước khi giao hàng**. Một gian bếp hiện đại làm cả ba.

---

### 3.2 Profile-guided compilation và Cloud Profiles

AOT compilation đầy đủ lúc cài đặt là thiết kế của Android 5.0, và nó tạo ra hai vấn đề đủ nghiêm trọng để buộc phải thiết kế lại trong vòng hai bản phát hành.

**Vấn đề một — thời gian cài đặt.** Mọi app phải được biên dịch đầy đủ trước khi nó có thể chạy. Trên một app lớn việc này tốn vài phút. Tệ hơn, một lần nâng cấp OS làm vô hiệu mọi file OAT trên thiết bị, nên lần boot đầu sau một bản cập nhật biên dịch lại *mọi app đã cài*. Màn hình "Android đang nâng cấp… đang tối ưu app 47 trên 212" là một hệ quả trực tiếp, nhìn thấy được, và trên một thiết bị có hàng trăm app nó có thể tốn nửa giờ.

**Vấn đề hai — lưu trữ.** Code đã biên dịch lớn gấp vài lần DEX mà nó được sinh ra từ đó, và AOT đầy đủ biên dịch *mọi method*, kể cả các đường code sẽ không bao giờ thực thi trên thiết bị đó: error handler, nhánh debug, các nhánh A/B-test đã chết, và lượng khổng lồ mã thư viện mà app link nhưng hầu như không chạm.

Android 7.0 Nougat thay thế việc này bằng một mô hình lai (hybrid), và cơ chế ở trung tâm của nó là profile.

> **Định nghĩa** — **ART profile**. Một file nhị phân ghi lại method nào của một app được thực thi thường xuyên và class nào được nạp lúc khởi động, được runtime thu thập trong lúc app chạy. Nó sống dưới `/data/misc/profiles/cur/<userId>/<package>/primary.prof` trong lúc được thu thập, và được merge vào một reference profile dưới `/data/misc/profiles/ref/<package>/`. Nó là input cho phép `dex2oat` biên dịch một tập con nhỏ, giá trị cao thay vì mọi thứ.

```mermaid
sequenceDiagram
    participant U as User
    participant App as App process (ART)
    participant Prof as /data/misc/profiles
    participant Job as bg-dexopt-job (JobScheduler)
    participant D2O as dex2oat
    participant OAT as oat/arm64/base.odex

    U->>App: launches app
    App->>App: interpret cold methods, JIT hot ones
    App->>Prof: record hot methods + startup classes into primary.prof
    Note over U,App: repeat over days of normal use
    Job->>Job: fires when device is idle AND charging
    Job->>Prof: merge primary.prof into the reference profile
    Job->>D2O: dex2oat --profile-file=… --compiler-filter=speed-profile
    D2O->>OAT: write OAT + VDEX containing only profiled methods
    U->>App: next launch
    App->>OAT: mmap#59; hot methods already native
```

Hãy đọc chuỗi này như một vòng lặp với chu kỳ dài. Không có gì xảy ra ngay lập tức; lợi ích tích lũy qua nhiều ngày dùng bình thường. Bản thân việc biên dịch được cố ý lập lịch cho một khoảnh khắc mà nó không tốn gì cho người dùng — thiết bị rảnh và đang cắm sạc — đó là lý do một thiết bị test vừa flash mới hành xử khác với một chiếc điện thoại đã nằm trong túi ai đó cả tháng.

> **Ghi chú của Pentester** — Đây là một nguồn thực sự của sự nhầm lẫn "hôm qua nó chạy mà". Trạng thái biên dịch của app mục tiêu thay đổi qua vòng đời của thiết bị test của bạn. Nếu bạn cần tính xác định (determinism), hãy ghim nó một cách tường minh bằng `cmd package compile` (phần 7) ở đầu mỗi phiên test, và ghi lại trong ghi chú bạn đã ghim nó về trạng thái nào.

**Cloud Profiles và profile do Play phân phối.** Lỗ hổng rõ ràng trong lược đồ trên là một app *vừa cài* không có profile, nên vài ngày dùng đầu tiên bị chậm. Câu trả lời của Google là tổng hợp (aggregate) các profile qua nhiều người dùng và ship cái tổng hợp cùng với app. Khi nhà phát triển upload một Android App Bundle, Play có thể thu thập dữ liệu profile ẩn danh từ người dùng trên các kênh phát hành sớm, merge nó, và phân phối **Cloud Profile** kết quả cùng với app cho những người cài đặt sau, nên một bản cài hoàn toàn mới đã biết method nào quan trọng. Nhà phát triển cũng có thể tự sinh một **Baseline Profile** trong continuous integration và check nó vào app như một build artefact, thứ mà công cụ build nhúng vào để cả lần launch đầu tiên cũng hưởng lợi.

Các quan sát liên quan đến bảo mật:

| Quan sát | Vì sao nó quan trọng |
| --- | --- |
| Một profile là metadata *về* các đường code, suy ra từ hành vi người dùng thật | Profile mô tả method nào người dùng thật thực thi. Đó là một kênh phụ (side channel) hành vi, dù thô. |
| Profile là các file theo từng app trong một thư mục thuộc sở hữu hệ thống | Một app không thể đọc profile của app khác mà không có đặc quyền. Quyền root thì có thể. Trong forensics, một profile là bằng chứng rằng một method *đã được thực thi trên thiết bị này*. |
| Một Baseline Profile được ship là một artefact APK | Nó là một danh sách các method signature mà nhà phát triển cho là nóng. Trong static triage, đọc nó cho bạn biết nhà phát triển coi đâu là các đường chính của app, một trợ giúp định hướng nhanh. |
| Trạng thái biên dịch ảnh hưởng instrumentation | Một method được AOT-compile vì profile nói nó nóng sẽ không bị thông dịch, nên nó hành xử khác dưới một hook ngây thơ. |

> **Dưới nắp ca-pô** — Định dạng profile có đánh phiên bản và mang tính nội bộ, và nó không phải là một public API ổn định. Có công cụ để dump nó (`profman --dump-only --profile-file=…`, trong đó `profman` có sẵn trên thiết bị hoặc trong một bản build AOSP), nhưng đừng xây công cụ quan trọng dựa trên định dạng byte; nó thay đổi giữa các bản phát hành, và kể từ khi ART trở thành một Mainline module nó có thể thay đổi *bên trong* một bản phát hành.

### 3.3 Bảng compilation filter

`dex2oat` nhận một tham số `--compiler-filter` quyết định nó làm bao nhiêu việc. Đây là cái núm (knob) ảnh hưởng nhiều nhất tới những gì bạn thấy khi attach vào một app, nên hãy học các giá trị.

| Filter | Verify? | Compile? | Đầu ra | Dùng điển hình |
| --- | --- | --- | --- | --- |
| `assume-verified` | Không | Không | Tối thiểu | Các đường system code đáng tin, đã verify sẵn. |
| `verify` | Có | Không | VDEX với kết quả verification được cache | Mặc định cho một bản cài bình thường trên Android hiện đại. |
| `quicken` *(lịch sử)* | Có | Viết lại một số bytecode thành dạng nhanh hơn | VDEX | Dùng trong thời kỳ Nougat-đến-Pie; bị bỏ ở các bản sau. |
| `space-profile` | Có | Các method đã profile, tối ưu cho kích thước | OAT + VDEX | Thiết bị bị thiếu lưu trữ. |
| `space` | Có | Mọi thứ, tối ưu cho kích thước | OAT + VDEX | Các bản build bị hạn chế lưu trữ. |
| `speed-profile` | Có | Chỉ các method nêu trong profile | OAT + VDEX | Mục tiêu trạng-thái-ổn-định cho app người dùng sau `bg-dexopt-job`. |
| `speed` | Có | Mọi method, tối ưu cho tốc độ | OAT + VDEX | App hệ thống, benchmarking, và cái *bạn* ép trong lúc test. |
| `everything-profile` | Có | Các method đã profile kể cả những cái thường bị loại trừ | OAT + VDEX | Debug trình biên dịch. |
| `everything` | Có | Tuyệt đối mọi thứ | OAT + VDEX | Debug trình biên dịch. Rất chậm, rất lớn. |

Các núm runtime quan trọng với bạn:

| Thuộc tính | Tác dụng |
| --- | --- |
| `dalvik.vm.usejit` | JIT có được bật hay không. Tắt nó ép thông dịch cho bất cứ gì chưa được AOT-compile. |
| `pm.dexopt.*` | Họ thuộc tính ánh xạ một *lý do cài đặt (install reason)* (cài lần đầu, cài từ Play, boot, background job, shared APK) sang một compilation filter. Đọc chúng bằng `getprop \| grep dexopt`. |
| `dalvik.vm.image-dex2oat-filter` | Filter dùng cho chính boot image. |
| `debug.generate-debug-info` | Khiến `dex2oat` phát ra thông tin debug để các native profiler và debugger có thể quy frame cho các Java method. Cực kỳ hữu ích trong lúc phân tích. |

> **Ghi chú của Pentester** — Hai lệnh bạn sẽ dùng liên tục:
>
> ```bash
> # adb shell — ép một package AOT-compile đầy đủ, để nó hành xử như một bản cài "ấm (warm)"
> cmd package compile -m speed -f com.target.app
> ```
>
> ```bash
> # adb shell — vứt bỏ mọi code đã biên dịch, ép thông dịch (tốt nhất cho Java hook đáng tin cậy)
> cmd package compile --reset com.target.app
> ```
>
> Reset trước một phiên hooking loại bỏ cả một lớp vấn đề "hook của tôi không kích hoạt".

---

### 3.4 Ma trận phiên bản lịch sử (historical version matrix)

Bạn sẽ gặp mọi trạng thái trong số này trên thiết bị thật, trong emulator, và ngoài thực địa. Biết mình đang đứng trên runtime nào cho bạn biết kỹ thuật nào áp dụng được.

| Phiên bản Android | API | Runtime | Mô hình thực thi | Thứ đã thay đổi và vì sao nó quan trọng |
| --- | --- | --- | --- | --- |
| 1.0 – 2.1 (Cupcake–Eclair) | 1–7 | Dalvik | Thông dịch thuần | Không biên dịch gì cả. Thiết kế bytecode kiểu register gánh toàn bộ lập luận về hiệu năng. |
| 2.2 Froyo | 8 | Dalvik | Trace JIT | JIT đầu tiên. Nó biên dịch *trace* — các đường tuyến tính nóng xuyên qua code, không phải cả method — vì một trace JIT cần ít bộ nhớ hơn nhiều so với một method JIT. Chi tiết trong chương 14 — Dalvik. |
| 2.3 – 4.3 | 9–18 | Dalvik | Trace JIT, tinh chỉnh | Tăng dần: concurrent GC trong 2.3, heap lớn hơn, hỗ trợ đa lõi. |
| 4.4 KitKat | 19 | Dalvik mặc định, **ART preview** | Dalvik trace JIT, hoặc ART full AOT | ART ship như một tùy chọn nhà phát triển trong Settings, Developer options, Select runtime. Hai runtime cùng tồn tại, nên app phải chạy được trên cả hai. |
| 5.0 Lollipop | 21 | **Chỉ ART**, bỏ Dalvik | Full AOT lúc cài đặt | Mọi thứ biên dịch lúc cài. Nhanh lúc chạy. Thời gian cài và mức tiêu thụ lưu trữ trở thành vấn đề thật mà người dùng thấy, và cập nhật OS kích hoạt một lần biên dịch lại toàn thiết bị. Cũng là bản làm cho 64-bit thành hiện thực. |
| 6.0 Marshmallow | 23 | ART | Full AOT | Tinh chỉnh mô hình Lollipop. Vấn đề thời-gian-cài vẫn còn. |
| 7.0 Nougat | 24 | ART | **Lai: interpreter + JIT + profile-guided AOT** | Lần thiết kế lại. Cài gần như tức thì vì không biên dịch gì. JIT lo các lần chạy đầu và ghi một profile. `bg-dexopt-job` biên dịch tập con đã profile khi rảnh và đang sạc. Cũng là bản mà `libcore` chuyển đáng kể sang code dựa trên OpenJDK. |
| 8.0 Oreo | 26 | ART | Lai | Concurrent compacting GC theo mặc định. `InMemoryDexClassLoader` trở thành public API — từ đây một packer có thể nạp một DEX từ một byte buffer mà không bao giờ chạm vào hệ thống file. |
| 8.1 | 27 | ART | Lai | `DelegateLastClassLoader` trở thành public API. |
| 9 Pie | 28 | ART | Lai | **Hidden API enforcement** xuất hiện (phần 3.13). Cloud Profiles bắt đầu được phân phối qua Play. |
| 10 | 29 | ART | Lai | `android:sharedUserId` bị deprecated. Siết hidden-API tiếp tục. Project Mainline khởi động, dù ART chưa phải là một module. |
| 11 | 30 | ART | Lai | Nhiều API hơn chuyển từ greylist sang blocklist. |
| **12** | **31** | **ART như một Mainline module (****`com.android.art`**** APEX)** | Lai | Runtime trở nên cập nhật được qua Google Play system updates, độc lập với OS. Phần 3.5. |
| 13 | 33 | ART Mainline | Lai | Module tiếp tục trưởng thành; nhiều phần `libcore` hơn chuyển vào trong module. |
| 14 | 34 | ART Mainline | Lai | Thêm các cải tiến runtime được phân phối ngoài-băng (out-of-band). |
| 15 – 16 | 35–36 | ART Mainline | Lai | Công việc hỗ trợ memory page size 16 KB; tiếp tục phân phối out-of-band. |

> **Cảnh báo** — Đừng viết "Android dùng AOT" hoặc "Android dùng JIT" trong một báo cáo. Kể từ Nougat, cả hai phát biểu đều sai nếu đứng một mình. Câu chính xác là: *"Android dùng một interpreter cho code nguội, một JIT cho code trở nên nóng trong một phiên, và profile-guided AOT compilation do một background job thực hiện cho code nóng xuyên qua nhiều phiên."*

### 3.5 ART Mainline module

> **Định nghĩa** — **Project Mainline**. Chương trình của Google, bắt đầu từ Android 10, đóng gói các thành phần OS được chọn thành các **APEX** module — các container có ký và đánh phiên bản, có thể cập nhật qua Google Play system updates mà không cần một bản cập nhật OS image đầy đủ từ nhà sản xuất thiết bị.

> **Định nghĩa** — **APEX (Android Pony EXpress)**. Định dạng container cho các Mainline module. Một APEX là một file có ký chứa một filesystem image được mount tại một đường dẫn cố định sớm trong lúc boot. ART module mount tại `/apex/com.android.art/` và chứa `libart.so`, `dex2oat`, các boot classpath jar lõi, và các binary hỗ trợ của runtime.

Từ Android 12 trở đi, ART là một trong các module đó. Điều này có các hệ quả vươn xa hơn nhiều so với "runtime được vá nhanh hơn".

**Đối với người phòng thủ, và đối với tuổi thọ của exploit.** Trong lịch sử, một lỗi trong `libart.so` cần một OS security patch từ nhà sản xuất thiết bị, nghĩa là nhiều thiết bị không bao giờ nhận được nó. Là một Mainline module, một bản sửa ART có thể vươn tới đa số đội ngũ thiết bị Android trong vòng vài tuần, qua cùng kênh phân phối Play system updates. Theo góc nhìn tấn công, điều này thu hẹp cửa sổ mà trong đó một lỗi runtime có thể bị khai thác rộng rãi. Một exploit từng có cái đuôi dài nhiều năm trên các thiết bị tầm trung chưa vá giờ có cái đuôi ngắn hơn nhiều — mặc dù các thiết bị không có Google Play services, bao gồm nhiều thiết bị ở một số thị trường và hầu hết các custom ROM phái sinh từ AOSP, hoàn toàn không nhận Mainline update và giữ nguyên cái đuôi dài.

**Đối với môi trường test của bạn.** Đây là điều thực tế, và nó cắn người ta liên tục.

> **Cảnh báo** — **Hai thiết bị báo cùng một ****`ro.build.version.release`**** có thể đang chạy các phiên bản ART khác nhau.** Vì ART module cập nhật độc lập, `Build.VERSION.SDK_INT` không còn xác định hành vi runtime. Khi bạn ghi một finding phụ thuộc vào nội bộ runtime — struct offset, một kỹ thuật hooking, một hành vi deoptimization — hãy ghi cả phiên bản ART module, không chỉ phiên bản Android.

```bash
# adb shell — ghi TẤT CẢ những cái này vào ghi chú engagement, mỗi lần
getprop ro.build.version.release
getprop ro.build.version.sdk
getprop ro.build.version.security_patch
cmd package list packages --apex-only --show-versioncode | grep art
ls -l /apex/com.android.art/
```

**Đối với công cụ (tooling).** Frida, LSPosed, và bất kỳ công cụ nào thò vào các struct C++ nội bộ của ART đều phụ thuộc vào bố cục của các struct đó. Khi ART module cập nhật, các bố cục đó có thể thay đổi, và công cụ hỏng trên các thiết bị đã nhận bản cập nhật — trong khi chạy tốt trên một thiết bị *cùng phiên bản Android* mà chưa nhận. Nếu một framework hooking đột nhiên ngừng hoạt động sau một Play system update và không có gì khác thay đổi, đây là giả thuyết đầu tiên của bạn.

| Câu hỏi | Trả lời trước Android 12 | Trả lời từ Android 12 trở đi |
| --- | --- | --- |
| Làm sao tôi biết một thiết bị có runtime nào? | Phiên bản Android xác định nó. | Phiên bản Android **cộng** phiên bản APEX `com.android.art`. |
| Một lỗi runtime được vá ngoài thực địa nhanh thế nào? | OS security patch; nhiều tháng, hoặc không bao giờ. | Play system update; vài tuần, cho thiết bị có Play services. |
| Một thiết bị có thể nhận runtime mới hơn mà không nâng cấp OS không? | Không. | Có. |
| Nội bộ ART có ổn định trong một bản phát hành Android không? | Nhìn chung là có. | Không — hãy coi chúng như một mục tiêu di động. |
| Các custom ROM phái sinh từ AOSP có nhận cái này không? | Không áp dụng. | Thường là không; chúng ship phiên bản module AOSP và chỉ cập nhật khi ROM cập nhật. |

> **Dưới nắp ca-pô** — Vì các boot classpath jar bản thân chúng sống bên trong APEX, một bản cập nhật ART Mainline cũng có thể thay đổi hành vi thư viện lõi. Đó là lý do boot image (`boot.art`, `boot.oat` và các bạn đồng hành của nó) được sinh lại sau một bản cập nhật ART module: boot image biên dịch sẵn phải khớp với các class mà nó được biên dịch từ đó. Nếu không khớp, runtime quay về biên dịch hoặc thông dịch, và thiết bị cảm thấy chậm cho tới khi background job bắt kịp. Các định dạng file ở trong chương 13 — ART.

---

### 3.6 ClassLoader LÀ cái gì

Hãy bắt đầu từ vấn đề, không phải từ API.

Một chương trình không phải một file. Nó là hàng nghìn class, và runtime không thể nạp hết chúng lúc khởi động; làm vậy sẽ chậm và lãng phí bộ nhớ cho các class không bao giờ được dùng. Nên các class được nạp **lười (lazily)**: lần đầu tiên việc thực thi cần một class chưa có mặt, runtime phải đi tìm nó. Nhưng "đi tìm nó" là một câu hỏi chính sách. Tìm nó *ở đâu*? Trong APK? Trong một file đã tải về? Trong một byte array vừa được giải mã? Qua mạng? Runtime cố ý không hardcode một câu trả lời. Thay vào đó nó ủy quyền chính sách đó cho một đối tượng.

> **Định nghĩa** — **ClassLoader**. Một đối tượng chịu trách nhiệm tạo ra một đối tượng `Class` khi được cho tên một class. Nó đóng gói *các byte đến từ đâu* và *chúng được tìm như thế nào*. `ClassLoader` là một abstract class trong `java.lang`; các subclass cụ thể triển khai các chiến lược lấy nguồn (sourcing) cụ thể. Mỗi class đã nạp ghi nhớ vĩnh viễn ClassLoader nào đã định nghĩa nó, và cặp đó — `(ClassLoader, tên đầy đủ)` — chính là danh tính thật của class bên trong runtime.

Câu cuối đó là câu khiến người ta vấp, nên đây là nó một lần nữa dưới dạng quy tắc, vì nó là gốc rễ của cả một lỗi phổ biến lẫn một cách tấn công hữu ích.

> **Cảnh báo** — **Danh tính của một class là ****`(ClassLoader định nghĩa, tên)`****, không chỉ là tên.** Hai đối tượng `Class` cùng tên `com.example.Session`, được nạp bởi hai ClassLoader khác nhau, là *hai kiểu khác nhau*. Gán một cái cho một biến có kiểu của cái kia sẽ ném `ClassCastException`, và thông báo lỗi khiến người ta phát điên vì nó trông như nói class không thể cast sang chính nó. `instanceof` trả về false. Các static field tách biệt nhau. Nếu bạn từng thấy `java.lang.ClassCastException: com.example.Session cannot be cast to com.example.Session`, đây chính xác là vì sao.

Ba trách nhiệm sống trong một ClassLoader:

| Trách nhiệm | Nó nghĩa là gì |
| --- | --- |
| **Location (Vị trí)** | Quyết định các byte của class sống ở đâu: một APK trên đĩa, một JAR, một byte array thô, một in-memory buffer, một network stream. |
| **Definition (Định nghĩa)** | Trao các byte đó cho runtime để nó tạo cấu trúc class nội bộ, verify bytecode, và link nó. |
| **Namespace (Không gian tên)** | Tạo một phạm vi. Các class được nạp bởi cùng một loader thấy được các thành viên package-private của nhau và chia sẻ static; các class ở các loader khác nhau là các kiểu khác biệt. |

> **Mô hình tư duy** — Một ClassLoader là một **thủ thư với một giá sách cụ thể**. Bạn hỏi mượn một cuốn sách theo tiêu đề. Thủ thư trước tiên hỏi sếp của mình xem sếp có cuốn đó không (parent delegation); chỉ khi sếp không có, thủ thư mới tìm trên giá của chính mình. Hai thủ thư với hai giá có thể mỗi người giữ một cuốn sách cùng tiêu đề — và đó là hai cuốn sách vật lý khác nhau, đó chính xác là vì sao runtime coi chúng là hai kiểu khác nhau.

### 3.7 Phân cấp ClassLoader trên Android

Tập các loader của Android khác với của Java SE. Java SE có các loader bootstrap, platform, và application đọc các file `.class` từ một classpath. Các loader của Android đọc DEX từ APK, JAR, và buffer, và chúng sống trong package `dalvik.system`, package này hoàn toàn không tồn tại trong Java SE.

```mermaid
classDiagram
    class ClassLoader {
        <<abstract>>
        #ClassLoader parent
        +loadClass(String name) Class
        #findClass(String name) Class
        #defineClass() Class
        +getParent() ClassLoader
        +getResourceAsStream(String) InputStream
    }
    class BootClassLoader {
        +loadClass(String name) Class
    }
    class BaseDexClassLoader {
        #DexPathList pathList
        +findClass(String name) Class
        +findLibrary(String name) String
        +addDexPath(String path) void
    }
    class PathClassLoader {
        +PathClassLoader(String dexPath, ClassLoader parent)
    }
    class DexClassLoader {
        +DexClassLoader(String dexPath, String optimizedDirectory, String libSearchPath, ClassLoader parent)
    }
    class InMemoryDexClassLoader {
        +InMemoryDexClassLoader(ByteBuffer[] dexBuffers, ClassLoader parent)
    }
    class DelegateLastClassLoader {
        +DelegateLastClassLoader(String dexPath, ClassLoader parent)
    }
    class DexPathList {
        -Element[] dexElements
        -List~File~ nativeLibraryDirectories
        +findClass(String name, List suppressed) Class
    }
    class Element {
        -DexFile dexFile
        -File path
        +findClass(String name, ClassLoader definingContext, List suppressed) Class
    }
    class DexFile {
        -Object mCookie
        +getName() String
        +entries() Enumeration
    }

    ClassLoader <|-- BootClassLoader
    ClassLoader <|-- BaseDexClassLoader
    BaseDexClassLoader <|-- PathClassLoader
    BaseDexClassLoader <|-- DexClassLoader
    BaseDexClassLoader <|-- InMemoryDexClassLoader
    PathClassLoader <|-- DelegateLastClassLoader
    BaseDexClassLoader *-- DexPathList : pathList
    DexPathList *-- Element : dexElements
    Element *-- DexFile : dexFile
```

Class diagram cho thấy cả cây kế thừa và, quan trọng hơn, thành phần (composition) bên dưới nó. Nhìn ba cạnh đầu-kim-cương ở dưới cùng: mỗi `BaseDexClassLoader` **có một** `DexPathList`, mỗi `DexPathList` **có một mảng** `Element`, và mỗi `Element` **có một** `DexFile` đang mở. Chuỗi đó — `loader.pathList.dexElements[i].dexFile` — là cấu trúc dữ liệu riêng tư quan trọng nhất trong bảo mật ứng dụng Android, bởi vì đi dọc nó cho bạn biết mọi file DEX mà process đã mở, kể cả những cái chưa bao giờ được ghi ra đĩa. Phần 3.9 và script Frida ở phần 7 làm đúng chuyến đi dọc đó.

Giờ là bản thân các loader, theo thứ tự bạn sẽ gặp chúng.

| ClassLoader | Package | Từ | Nạp cái gì | Bạn gặp nó ở đâu |
| --- | --- | --- | --- | --- |
| `BootClassLoader` | `java.lang` (package-private) | 1.0 | `java.*`, `javax.*`, `android.*`, `dalvik.*`, và phần còn lại của boot classpath, từ boot image biên dịch sẵn. | Gốc của mọi chuỗi. `getParent()` của chính nó trả về `null`. |
| `PathClassLoader` | `dalvik.system` | 1.0 | Các file DEX đã cài sẵn trên đĩa: `base.apk`, split APK, và các shared library được khai báo. | Loader của app bạn. `getClass().getClassLoader()` trong code app trả về nó. |
| `DexClassLoader` | `dalvik.system` | 1.0 | Bất kỳ DEX, JAR, hoặc APK nào ở một đường dẫn app đọc được. Trong lịch sử phân biệt bởi việc nhận một `optimizedDirectory`, cái này nay đã deprecated và bị bỏ qua trên Android hiện đại. | Các framework plugin, hệ thống hot-patch, packer, và malware. Thấy nó luôn đáng điều tra. |
| `InMemoryDexClassLoader` | `dalvik.system` | API 26 | Các byte DEX từ một hoặc nhiều `ByteBuffer`. **Không bao giờ tạo file nào.** | Các packer và malware hiện đại. Các byte chỉ tồn tại trong heap. |
| `DelegateLastClassLoader` | `dalvik.system` | API 27 | Cùng nguồn như `PathClassLoader`, nhưng với thứ tự delegation bị đảo ngược. | Các app ship bản riêng của một thư viện cũng tồn tại trên boot classpath — và, như một tác dụng phụ, một kỹ thuật shadowing. |

> **Định nghĩa** — **Boot classpath**. Tập các JAR chứa các class thư viện lõi và framework, được nạp bởi `BootClassLoader` và thường được biên dịch sẵn vào một **boot image** dùng chung để mọi process map cùng các đối tượng class đã link sẵn. Trên Android 12 trở đi nhiều cái trong số này sống bên trong ART APEX.

Một chuỗi cụ thể, như bạn sẽ in nó ra từ bên trong một app đang chạy:

```txt
dalvik.system.PathClassLoader[DexPathList[[zip file "/data/app/~~aB3../com.example.app-Xy7../base.apk"],
    nativeLibraryDirectories=[/data/app/~~aB3../com.example.app-Xy7../lib/arm64, /system/lib64]]]
   parent -> java.lang.BootClassLoader@a1b2c3d
   parent -> null
```

Đó là hình dạng bình thường, nhàm chán, lành mạnh cho một app đơn giản. Khoảnh khắc bạn thấy một loader thứ ba trong chuỗi, hoặc một `DexPathList` với nhiều element hơn số split APK mà app có, là một thứ gì đó đang nạp code một cách động (dynamically) và bạn nên tìm ra nó là gì.

### 3.8 Parent delegation và nó bảo vệ cái gì

> **Định nghĩa** — **Mô hình parent delegation**. Quy ước, được triển khai trong `ClassLoader.loadClass`, rằng một loader khi được hỏi một class trước tiên kiểm tra xem nó đã định nghĩa class đó chưa, rồi hỏi **parent** của nó nạp nó, và chỉ tìm trong các nguồn của chính nó nếu parent không tìm được. Do đó yêu cầu đi lên tới boot loader trước, và class được định nghĩa bởi loader *cao nhất* trong chuỗi có thể tìm thấy nó.

```mermaid
sequenceDiagram
    autonumber
    participant App as App code
    participant PCL as PathClassLoader
    participant BCL as BootClassLoader
    participant DPL as DexPathList
    participant EL as Element[i] wrapping DexFile
    participant ART as ART class linker (native, in-process)

    App->>PCL: loadClass("com.example.Session")
    PCL->>PCL: findLoadedClass(name) — already defined here?
    Note over PCL: no
    PCL->>BCL: parent.loadClass(name)
    BCL->>BCL: search boot classpath / boot image
    BCL-->>PCL: ClassNotFoundException
    PCL->>PCL: findClass(name)
    PCL->>DPL: pathList.findClass(name, suppressed)
    loop over dexElements, in array order
        DPL->>EL: element.findClass(name, definingContext, suppressed)
        EL->>ART: DexFile.defineClassNative(name, loader, cookie, dexFile) [JNI]
        ART->>ART: locate class_def, define, VERIFY, link, resolve supertypes
        ART-->>EL: Class object
    end
    EL-->>DPL: Class
    DPL-->>PCL: Class
    PCL-->>App: Class (defining loader = PCL)
```

Hãy theo các bước được đánh số. Yêu cầu đi **lên** trước và chỉ quay **xuống** khi parent đã thất bại. Để ý bước mà class thực sự được tạo: nó xảy ra trong native code, bên trong class linker của ART, và **verification xảy ra ở đó** — một class được verify như một phần của việc được định nghĩa và link, không phải ở một giai đoạn tách rời sau đó dưới sự kiểm soát của app.

Cũng để ý vòng lặp. `DexPathList.findClass` lặp qua `dexElements` **theo thứ tự mảng** và trả về khớp đầu tiên. Thứ tự đó là cơ chế đằng sau trò hot-patch multidex kinh điển, trong đó một patch DEX được chèn vào chỉ số 0 của mảng để phiên bản class của nó được tìm thấy trước bản gốc. Các framework hot-patch hợp pháp và các loader độc hại dùng chính xác cùng kỹ thuật.

**Parent delegation bảo vệ cái gì.** Thuộc tính nó mua được là **các class lõi không thể bị shadow (che khuất)**. Giả sử một app ship một DEX chứa `java.lang.String` của riêng nó với một `equals()` đã bị sửa. Không có delegation, loader nào tìm trước có thể định nghĩa nó, và mọi mẩu code được nạp bởi loader đó sẽ dùng cái `String` thù địch. Với delegation, yêu cầu đi tới `BootClassLoader` trước, `java.lang.String` thật được tìm thấy ở đó, và bản sao của app không bao giờ được hỏi tới. Android hiện đại chồng thêm một phòng thủ thứ hai, mạnh hơn: runtime từ chối thẳng các nỗ lực định nghĩa class trong các package lõi được bảo vệ từ DEX của app, nên đây là kiểu "thắt lưng kèm dây đai (belt and braces)".

| Mối đe dọa | Được giảm thiểu bởi | Rủi ro còn lại |
| --- | --- | --- |
| Shadow một class lõi như `java.lang.String` | Parent delegation cộng các hạn chế core-package tường minh trong runtime | Về cơ bản không có từ DEX mức app |
| Shadow một class *framework* như `android.webkit.WebView` | Parent delegation, vì `android.*` nằm trên boot classpath | Thấp |
| Shadow một class *của chính app* | **Không có gì.** Delegation không nói gì về các class chỉ app định nghĩa. | Cao — đây là bề mặt hot-patch và repackaging |
| Shadow một class *thư viện bên thứ ba đi kèm* | Không có gì, và `DelegateLastClassLoader` làm nó dễ hơn | Cao |

> **Cảnh báo** — Parent delegation là một cơ chế **tính đúng đắn và tương thích (correctness and compatibility)** có một tác dụng phụ bảo mật hữu ích. Nó không, và chưa bao giờ được thiết kế, như một sự phòng thủ chống lại một kẻ tấn công kiểm soát code của chính app. Một kẻ tấn công có code execution trong process có thể dựng bất kỳ ClassLoader nào họ muốn, theo bất kỳ thứ tự nào họ muốn.

**`DelegateLastClassLoader`**** đảo ngược mô hình.** Được giới thiệu ở API 27, nó tìm theo thứ tự này: boot classpath trước (nên các class lõi vẫn an toàn), rồi **chính nó**, rồi parent của nó. Mục đích hợp pháp là có thật — một app đi kèm một phiên bản mới hơn của một thư viện cũng tồn tại trên boot classpath cần bản sao của chính nó thắng. Nhưng hệ quả là một tên class được định nghĩa ở cả app lẫn trong một delegate-last loader giờ phân giải về phiên bản của delegate-last loader. Như một kỹ thuật để shadow các class của chính app, hoặc để gây rối một nhà phân tích đang đọc call graph, nó hiệu quả và nó trông hoàn toàn hợp pháp.

> **Ghi chú của Pentester** — Khi bạn tìm thấy `DelegateLastClassLoader` trong một mục tiêu, hãy hỏi hai câu. Nó định nghĩa những class nào cũng tồn tại ở nơi khác trong app? Và đường dẫn nó nạp từ đó có ghi được bởi bất cứ gì khác ngoài app không? Một delegate-last loader trỏ tới một thư mục ghi-được-bởi-mọi-người (world-writable) hoặc ghi-được-từ-bên-ngoài là một code-execution primitive: một kẻ tấn công có thể thả một DEX vào đó sẽ có phiên bản class của họ được chọn thay vì bản thật.

---

### 3.9 DexPathList, Element, và findClass

Phóng to vào cấu trúc dữ liệu riêng tư, vì đây là thứ mà công cụ của bạn thao túng.

```txt
BaseDexClassLoader
 └── private final DexPathList pathList
      ├── private Element[] dexElements
      │     ├── Element[0] { DexFile dexFile; File path; }   <- searched first
      │     ├── Element[1] { DexFile dexFile; File path; }
      │     └── Element[n] { ... }
      ├── private final List<File> nativeLibraryDirectories
      ├── private final List<File> systemNativeLibraryDirectories
      └── private IOException[] dexElementsSuppressedExceptions

DexFile
 └── private Object mCookie      <- native handle to the runtime's open DEX
```

Các field này là private và không có tài liệu, điều đó chưa bao giờ ngăn được ai. Các nguồn AOSP liên quan là `libcore/dalvik/src/main/java/dalvik/system/BaseDexClassLoader.java`, `libcore/dalvik/src/main/java/dalvik/system/DexPathList.java`, và `libcore/dalvik/src/main/java/dalvik/system/DexFile.java`.

| Field | Kiểu | Vì sao bạn quan tâm |
| --- | --- | --- |
| `pathList` | `DexPathList` | Điểm vào cho mọi chuyến đi dọc reflective. |
| `dexElements` | `Element[]` | Thứ tự tìm là thứ tự mảng. Chèn thêm một element lên đầu khiến class của bạn thắng. |
| `Element.dexFile` | `DexFile` | `getName()` cho đường dẫn nền, hoặc một thứ gì đó tổng hợp (synthetic) cho một DEX in-memory. `entries()` liệt kê các tên class. |
| `DexFile.mCookie` | `Object` | Một native handle tới cấu trúc DEX đang mở của runtime. |
| `nativeLibraryDirectories` | `List<File>` | Nơi `System.loadLibrary` tìm. Tiêm một thư mục vào đây là một native-code-loading primitive. |
| `dexElementsSuppressedExceptions` | `IOException[]` | Ghi lại các thất bại trong lúc khởi dựng. Thỉnh thoảng để lộ các đường dẫn mà một packer đã thử rồi bỏ. |

Ba thao tác bạn sẽ thực hiện trên cấu trúc này:

**Thao tác 1 — enumerate (liệt kê).** Đi dọc `loader.pathList.dexElements`, và với mỗi element đọc `element.dexFile.getName()`. Cái này cho bạn mọi DEX mà process đã mở, là cách nhanh nhất để phát hiện code được nạp động. Bản triển khai Frida ở phần 7.

**Thao tác 2 — dump.** Cho một `DexFile` bạn có thể hỏi runtime các tên class nó chứa qua `entries()`, và cho một DEX in-memory bạn có thể bắt (capture) `ByteBuffer` lúc khởi dựng và ghi nó ra. Đó là cách bạn unpack một packer không bao giờ chạm vào đĩa.

**Thao tác 3 — inject (tiêm).** Dựng một `Element[]` mới với DEX của bạn ở chỉ số 0, nối mảng gốc sau nó, và gán nó trở lại cho `pathList.dexElements` bằng reflection. Các class của bạn giờ thắng mọi lần tra cứu. Đây là cơ chế đằng sau về cơ bản mọi framework hot-patch Android, và đằng sau một họ các loader độc hại.

> **Dưới nắp ca-pô** — `mCookie` thực sự là một native pointer (trong lịch sử là một `long`, sau này là một đối tượng bọc một mảng chúng) tới phần sổ sách open-DEX của runtime. Ghi đè nó từ Java là một cách thẳng thắn để khiến runtime dereference một giá trị bạn chọn. Nó không phải một lỗ hổng — bạn vốn đã kiểm soát process — nhưng nó là một primitive hữu ích khi viết instrumentation, và nó là một lý do field này không phải public API.

### 3.10 Nạp class động như một kỹ thuật tấn công

Mọi thứ trong 3.6 đến 3.9 tồn tại vì các lý do hợp pháp: kiến trúc plugin, dynamic feature module, hot-patching, và phân phối code A/B. Cùng bộ máy đó là xương sống của cả các protector thương mại lẫn malware Android. Đây là phân loại học (taxonomy).

| Kỹ thuật | Cách nó hoạt động | Vì sao nó được dùng | Cách bạn phát hiện nó |
| --- | --- | --- | --- |
| **DEX từ assets** | DEX đã mã hóa ship bên trong APK dưới `assets/`; giải mã lúc khởi động vào thư mục files riêng tư của app; nạp bằng `DexClassLoader`. | Giữ code thật ra ngoài DEX mà một static analyser thấy. | DEX nhìn thấy được thì nhỏ xíu và hầu như chỉ là code loader. Một asset entropy-cao lớn. Việc dựng `DexClassLoader` với một đường dẫn dưới `getFilesDir()`. |
| **DEX từ mạng** | Payload được tải về lúc chạy, ghi vào lưu trữ riêng tư, nạp. | Cho phép người vận hành đổi payload sau khi cài và sau khi store review. | Một lần fetch mạng theo sau bởi một lần ghi ra file mà sau đó được truyền cho một loader. Tìm cặp ghi-rồi-nạp. |
| **DEX in-memory** | Giải mã vào một `byte[]`, bọc trong một `ByteBuffer`, trao cho `InMemoryDexClassLoader`. Không bao giờ có file nào tồn tại. | Đánh bại việc "cứ lôi DEX đã thả ra khỏi đĩa". | Không có gì trên đĩa. Bạn phải hook constructor hoặc quét heap. Phần 7 làm cái thứ nhất. |
| **Native unpacking** | Một thư viện JNI giải mã và cài đặt DEX bằng cách gọi vào runtime từ C++. | Giữ logic unpacking hoàn toàn ngoài managed code. | Managed code nhỏ tới mức tầm thường; file `.so` lớn và bị obfuscate nặng. `System.loadLibrary` rất sớm trong `Application.attachBaseContext`. |
| **Chèn trước ****`dexElements`** | Một `Element[]` mới với DEX của kẻ tấn công ở đầu, ghi trở lại bằng reflection. | Thay một class mà không thay APK. | Reflection trên `pathList` và `dexElements` trong DEX; một số element không khớp với các split của APK. |
| **ClassLoader hijacking** | Thay `mClassLoader` của một `LoadedApk`, hoặc chèn một loader tùy biến làm parent của loader của app, để các lần tra cứu định tuyến qua code của kẻ tấn công. | Kiểm soát toàn bộ việc phân giải class trong process. | Chuỗi loader của app có một loader trung gian không mong đợi. |
| **Đảo ngược delegation** | Dùng `DelegateLastClassLoader` để bản sao class của kẻ tấn công thắng bản của app. | Shadow mà không chạm vào DEX gốc. | Sự hiện diện của `DelegateLastClassLoader` ở nơi không có lý do library-conflict nào biện minh. |

```mermaid
flowchart TD
    A["APK installed<br/>visible DEX is nearly empty"] --> B["Application.attachBaseContext<br/>runs before anything else"]
    B --> C{"Where does the<br/>real code come from?"}
    C -->|"assets/payload.bin"| D["Read and decrypt in memory"]
    C -->|"HTTPS fetch"| E["Download to<br/>getFilesDir()/x.jar"]
    C -->|"embedded in .so"| F["JNI_OnLoad decrypts<br/>in native memory"]
    D --> G{"Touch disk?"}
    E --> H["DexClassLoader(path, null, null, parent)"]
    F --> I["Native call into the runtime<br/>to define the classes"]
    G -->|no| J["InMemoryDexClassLoader(ByteBuffer[], parent)"]
    G -->|yes| H
    H --> K["loadClass('com.real.MainImpl')"]
    J --> K
    I --> K
    K --> L["Method.invoke — the real app starts"]
    style A fill:#f9d0d0
    style E fill:#f9d0d0
    style L fill:#f9d0d0
```

Flowchart là hình dạng của về cơ bản mọi ứng dụng Android bị đóng gói (packed). Hãy học nhận ra nó, bởi vì sự nhận ra đó biến một việc reverse hai ngày thành một việc hai mươi phút. Quan sát then chốt ở dưới cùng: **dù code đi theo đường nào, cuối cùng nó phải trở thành một class thật trong một ClassLoader thật trong process này, và tại khoảnh khắc đó nó hoàn toàn nhìn thấy được với bạn.** Bạn không cần phá mật mã của packer. Bạn cần có mặt tại khoảnh khắc runtime được trao bản plaintext. Đó là một bài toán hooking, và phần 7 giải nó.

> **Mô hình tư duy** — Unpacking không phải là phá mã, nó là **công việc mai phục (stakeout)**. Người giao hàng cuối cùng sẽ mở chiếc cặp ngay trước mặt runtime, bởi vì runtime là thứ duy nhất có thể thực thi nội dung bên trong. Việc của bạn là đứng ngay đó khi điều đó xảy ra.

> **Ghi chú của Pentester** — Nạp code động từ bất kỳ nguồn nào ngoài APK đã ký là một finding tự thân nó, độc lập với việc code được nạp làm gì, bởi vì nó có nghĩa là artefact đã ship, đã review, đã ký không phải là code thực sự chạy. Hãy kiểm tra các kiểm soát toàn vẹn (integrity controls) của artefact được nạp: nó có được fetch qua TLS với pinning không, nó có được xác minh chữ ký trước khi nạp không, nó có được lưu ở nơi chỉ app ghi được không? Một `DexClassLoader` trỏ tới external storage là một lỗ hổng thực thi mã từ xa (remote code execution) thẳng thắn và luôn luôn là như vậy.

### 3.11 java.lang.Runtime, Runtime.exec, và ProcessBuilder

`java.lang.Runtime` là một đối tượng singleton cho managed code một tay cầm (handle) vào một vài tiện ích mức tiến-trình-và-máy. Hầu hết các method của nó nhàm chán. Một trong số đó thì không.

| Method | Nó làm gì | Liên quan bảo mật |
| --- | --- | --- |
| `Runtime.getRuntime()` | Trả về singleton. | Điểm vào bạn grep. |
| `exec(String)` | **Sinh ra một OS process.** Tách chuỗi theo khoảng trắng bằng một tokenizer và exec kết quả. | Chỗ chứa (sink) command-injection. |
| `exec(String[])` | Sinh ra một OS process với một argument vector tường minh. | An toàn hơn nhiều: không shell, không word splitting. |
| `exec(String, String[], File)` | Như trên, với một environment và một working directory. | Bề mặt environment injection. |
| `load(String)` / `loadLibrary(String)` | Nạp một thư viện native. | Điểm vào native code; xem chương 16 — JNI. |
| `availableProcessors()` | Số lượng CPU. | Dùng trong heuristic phát hiện emulator. |
| `totalMemory()` / `freeMemory()` / `maxMemory()` | Các con số heap. | Dùng trong phát hiện emulator và môi trường phân tích. |
| `gc()` | Yêu cầu một lần collection. | Thỉnh thoảng dùng để cố xóa secret; không đáng tin. |
| `addShutdownHook(Thread)` | Đăng ký dọn dẹp. | Code anti-analysis đôi khi giấu ở đây. |
| `exit(int)` / `halt(int)` | Kết liễu VM. | Đầu cùn của một integrity check thất bại. |

**Vì sao ****`exec(String)`**** là một chỗ chứa command-injection.** Hãy xét mẫu sau, không phải giả định; các biến thể của nó xuất hiện trong app thật và trong các SDK bên thứ ba thật.

```java
// Java — DỄ BỊ TẤN CÔNG (VULNERABLE). Đừng ship cái này.
String host = intent.getStringExtra("host");            // do kẻ tấn công kiểm soát
Process p = Runtime.getRuntime().exec("ping -c 1 " + host);
```

Dạng chuỗi-đơn tokenize theo khoảng trắng, nên một giá trị `host` là `8.8.8.8 -c 100000` thay đổi argument list — đó đã là argument injection. Tệ hơn, khi mẫu là hình dạng cực kỳ phổ biến `exec("sh -c ...")`, input của kẻ tấn công vươn tới một shell, và các ký tự metacharacter của shell cho phép thực thi lệnh tùy ý dưới UID của app, với các quyền của app, thư mục dữ liệu riêng tư của nó, và quyền truy cập mạng của nó.

> **Cảnh báo** — Có một lời đồn dai dẳng rằng "`Runtime.exec` không dùng shell, nên injection là bất khả thi trên Android". Điều đó đúng một nửa và gây hiểu lầm một cách nguy hiểm. `exec(String)` không gọi một shell *tự bản thân nó*, nhưng nó **có** tách theo khoảng trắng, điều đó đã là argument injection; và tuyệt đại đa số các cách dùng thực tế gọi tường minh `sh -c` hoặc `su -c`, cái này khôi phục lại đầy đủ việc diễn giải metacharacter của shell. Hãy test nó; đừng giả định.

**`ProcessBuilder`**** là API hiện đại**, và `Runtime.exec` được triển khai trên nền của nó. Nó nhận một argument vector `List<String>`, cái này vốn an toàn hơn vì không có bước parse nào mà tại đó một argument có thể tách thành hai.

```java
// Java — an toàn hơn: một argument vector tường minh, không shell, không word splitting.
ProcessBuilder pb = new ProcessBuilder("/system/bin/ping", "-c", "1", host);
pb.redirectErrorStream(true);
Process p = pb.start();
```

Ngay cả cái này chỉ an toàn nếu `host` không thể bắt đầu bằng `-` (biến một giá trị thành một flag) và nếu việc gọi binary này ngay từ đầu là chấp nhận được. Cách khắc phục thực sự đúng thường là không sinh ra một process nào cả và dùng một library API thay thế.

**Nơi bạn sẽ thực sự gặp ****`Runtime.exec`**** trên Android**, theo thứ tự tần suất giảm dần:

| Ngữ cảnh | Code điển hình | Ghi chú cho người test |
| --- | --- | --- |
| Root detection | `exec("su")`, `exec("which su")`, `exec(new String[]{"/system/xbin/which","su"})` | Chương 37 — Root Detection. Hook `exec` là cách bypass kinh điển. |
| Phát hiện emulator và môi trường | `exec("getprop ro.kernel.qemu")`, `exec("mount")`, `exec("ps")` | Chương 39 — Emulator Detection. |
| Tamper check | `exec("pm list packages")` tìm các tên package Magisk, Frida, hoặc Xposed | Hook được dễ dàng, và bị đánh bại dễ dàng bằng cách đổi tên. |
| Chẩn đoán hợp pháp | `exec("logcat -d")`, `exec("dumpsys")` | Thường thu thập vào một crash report nhiều hơn dự định rất nhiều. Đó là một finding về quyền riêng tư. |
| Malware | `exec("sh")` với một pipe, hoặc `exec("chmod 755 /data/data/…/payload")` trước khi thực thi một ELF đã thả | Chương 69 — Malware Analysis. |
| Command injection | Dữ liệu do người dùng kiểm soát được nối chuỗi vào bất kỳ cái nào ở trên | Lỗ hổng thực sự. |

> **Ghi chú của Pentester** — `Runtime.exec` và `ProcessBuilder.start` nên nằm trong danh sách hook thường trực của bạn cho *mọi* engagement Android, không chỉ những cái bạn nghi ngờ có injection. Ghi log mọi lệnh một mục tiêu sinh ra, cùng với argument vector đầy đủ và một Java stack trace, thường xuyên để lộ root detection mà bạn chưa tìm thấy bằng phân tích tĩnh, telemetry mà bạn không biết có, và các binary đã thả mà lẽ ra bạn đã bỏ lỡ. Script `scripts/runtime-recon.js` trong chương này làm đúng điều này.

> **Dưới nắp ca-pô** — Trên Android, `ProcessBuilder.start` vươn tới `java.lang.ProcessImpl` rồi native code thực hiện cặp `fork` và `execve` kinh điển qua Bionic. Bởi vì bản thân app process được fork từ Zygote và đã hạ đặc quyền, process con kế thừa UID của app, SELinux domain của nó, và seccomp filter của nó. Đó là lý do `exec("su")` trong một app bình thường trên một thiết bị không root thất bại ở giai đoạn `execve` hoặc tạo ra một process thoát ngay lập tức — và vì sao root detection dựa trên nó có ý nghĩa ngay từ đầu.

---

### 3.12 Bytecode verification

> **Định nghĩa** — **Bytecode verification**. Một phân tích tĩnh mà runtime thực hiện trên bytecode của một method trước khi cho phép nó thực thi, chứng minh các thuộc tính mà interpreter và trình biên dịch sau đó được phép giả định. Verifier thực hiện một abstract interpretation trên control flow graph của method, theo dõi kiểu được giữ trong mỗi virtual register tại mỗi điểm chương trình và merge các kiểu đó nơi dòng điều khiển hợp lưu.

Verifier chứng minh cái gì, và mỗi thuộc tính mua được gì:

| Thuộc tính được chứng minh | Hệ quả nếu nó không được chứng minh |
| --- | --- |
| Mọi branch target là một ranh giới lệnh hợp lệ | Nhảy vào giữa một lệnh sẽ cho kẻ tấn công diễn giải lại các byte operand thành opcode — tương đương bytecode của unaligned code reuse. |
| Kiểu register nhất quán tại mọi merge point | Interpreter có thể bị trao một số nguyên nơi nó mong một object reference và sẽ dereference nó. Đó là một lần đọc hoặc ghi địa chỉ tùy ý. |
| Register chắc chắn được gán trước khi dùng | Đọc một register chưa khởi tạo rò rỉ bất cứ gì trước đó nằm trong slot frame đó. |
| Các lần truy cập field và method khớp với kiểu và signature đã khai báo | Type confusion, và frame corruption do số lượng argument không khớp. |
| Các đối tượng tạo bằng `new` được khởi tạo trước khi dùng | Dùng một đối tượng dựng-dở (half-constructed) bỏ qua các bất biến (invariant) của constructor, kể cả các security check thực hiện trong constructor. |
| Các khoảng exception handler đúng định dạng | Chuyển điều khiển tới code tùy ý khi một exception được ném. |

Bởi vì verification tốn kém và kết quả của nó không đổi trừ khi code đổi, ART cache nó. Đó là mục đích của file **VDEX**: nó lưu kết quả verification để các lần nạp tiếp theo của cùng DEX có thể bỏ qua công việc. Định dạng file thuộc về chương 13 — ART.

**Đây là nơi runtime thực sự là một security boundary.** Verifier bảo vệ *runtime* khỏi *bytecode thù địch*. Không có nó, một DEX được chế tác ác ý có thể tạo ra native memory corruption bên trong `libart.so` chỉ bằng cách được thực thi, và đó là một sandbox-escape primitive. Với nó, bytecode được chứng minh là well-typed trước khi một lệnh đơn chạy.

> **Cảnh báo** — Verification không nói gì về việc *logic* của chương trình có an toàn hay không. Một method đã verify vẫn có thể xóa các file của bạn, rò rỉ token của bạn, và gọi `Runtime.exec` trên input của kẻ tấn công. Verifier chứng minh chương trình là một chương trình đúng-định-dạng, không phải một chương trình hành-xử-tốt.

**Verification và kẻ tấn công.** Bởi vì verifier là C++ native parse input do kẻ tấn công kiểm soát, bản thân nó là một mục tiêu. Trong lịch sử đã có các lỗi trong đường parse và verification DEX, trong cả Dalvik lẫn ART, với hình dạng chung "một DEX được chế tác gây ra một lần đọc ngoài biên (out-of-bounds read) hoặc một trạng thái nội bộ không nhất quán". Hãy mô tả điều này như một lớp khi báo cáo; kiểm chứng một định danh cụ thể trước khi trích dẫn một cái. Insight quan trọng về cấu trúc cho chương 70 — Vulnerability Research là verifier và `dex2oat` có thể với tới được **lúc cài đặt**, trước khi app từng chạy, bởi bất kỳ app nào người dùng cài — và trong một số luồng là bởi một file mà một trình duyệt chỉ đơn thuần tải về.

> **Dưới nắp ca-pô** — Trong lịch sử có hai độ sâu verification. Một số class có thể được verify đầy đủ lúc compile time và được đánh dấu như vậy; các class khác phụ thuộc vào các class không có sẵn lúc compile time và phải được verify lại lúc runtime. Runtime theo dõi điều này như một trạng thái theo từng class, di chuyển một class qua các trạng thái như *not resolved*, *resolved*, *verified*, và *initialised*. Điều này quan trọng về mặt thực tế vì một class có verification bị hoãn đi theo một đường chậm hơn ở lần dùng đầu tiên, và vì "verified lúc compile time" là một trong các giả định mà một hot-patch đổi file DEX có thể làm vô hiệu. Máy trạng thái (state machine) ở trong chương 13 — ART.

### 3.13 Hidden API enforcement

Trước Android 9, một app có thể reflect trên bất kỳ framework class, method, hay field nào, kể cả những cái chưa bao giờ là public API. Nhà phát triển làm vậy một cách hăng hái. Kết quả là Google không thể thay đổi các chi tiết triển khai framework nội bộ mà không phá vỡ một lượng lớn app phổ biến, bởi vì các app đó đã thò vào nội bộ qua reflection. Android 9 Pie giới thiệu một cơ chế để chặn điều đó.

> **Định nghĩa** — **Hidden API enforcement**. Một cơ chế runtime hạn chế quyền truy cập của một app, qua reflection hoặc JNI, tới các framework member không thuộc public SDK. Các member được annotate lúc build time và sắp vào các danh sách; lúc runtime một nỗ lực truy cập được kiểm tra với các danh sách và được cho phép, cho-phép-kèm-cảnh-báo, hoặc bị từ chối với một exception.

Các danh sách, dùng tên hiện đại:

| Danh sách | Tên lịch sử | Hành vi cho một app nhắm một SDK gần đây |
| --- | --- | --- |
| **SDK** | whitelist | Public API. Luôn được phép. |
| **Unsupported** | light greylist | Được phép, nhưng ghi log kèm cảnh báo. Có thể bị hạn chế trong một bản phát hành tương lai. |
| **Max-target-\{X\}** | dark greylist | Chỉ được phép nếu `targetSdkVersion` của app ở hoặc dưới X. Trên mức đó, bị từ chối. Đây là cách Google đưa dần các hạn chế vào mà không phá app cũ. |
| **Blocked** | blacklist | Luôn bị từ chối, bất kể target SDK. Tạo ra `NoSuchMethodException`, `NoSuchFieldException`, hoặc một security exception tùy theo đường truy cập. |

Enforcement áp dụng cho reflection (`Class.getDeclaredMethod`, `getDeclaredField`, `Method.invoke`), cho các lần tra cứu JNI (`GetMethodID`, `GetFieldID`), và cho việc link trực tiếp vào các hidden symbol. Nó áp dụng cho app bình thường và được bỏ qua cho các thành phần platform-signed và một số system component nhất định.

**Kiểm soát nó trong lúc test.** Chính sách enforcement được phơi bày như một global setting.

```bash
# adb shell — tắt hidden API enforcement toàn thiết bị (CHỈ THIẾT BỊ TEST)
settings put global hidden_api_policy 1

# adb shell — đọc giá trị hiện tại; không có giá trị nghĩa là enforcement mặc định
settings get global hidden_api_policy

# adb shell — khôi phục hành vi mặc định
settings delete global hidden_api_policy
```

| Giá trị | Ý nghĩa |
| --- | --- |
| `0` | Tắt — mọi thứ được phép, không ghi log gì. |
| `1` | Chỉ cảnh báo — truy cập được phép và ghi log. |
| `2` | Enforce dark greylist / các danh sách max-target. |
| `3` | Enforce cả greylist lẫn blocklist (nghiêm ngặt nhất). |

> **Cảnh báo** — Thay đổi `hidden_api_policy` thay đổi hành vi của *mọi app trên thiết bị*. Nếu mục tiêu của bạn phát hiện setting đó, hoặc nếu bạn đang đo một hành vi phụ thuộc vào nó, bạn đã thay đổi chính thứ bạn đang đo. Hãy ghi nó trong phương pháp luận của bạn. Đừng bao giờ làm việc này trên một thiết bị chứa dữ liệu người dùng thật.

**Ba cách bypass, và vì sao chúng tồn tại.** Hidden API enforcement kiểm tra **caller (bên gọi)**. Việc kiểm tra dựa trên ClassLoader nào đã định nghĩa class đang gọi: code trên boot classpath được miễn, code app thì không. Thiết kế đó dẫn thẳng tới các cách bypass.

*Bypass 1 — reflection trên reflection, "double reflection".* Nếu app gọi `Class.getDeclaredMethod` trực tiếp, caller là code app và kiểm tra áp dụng. Nếu thay vào đó app dùng reflection để *gọi* `Class.getDeclaredMethod`, thì caller trực tiếp của lần tra cứu bị hạn chế là `java.lang.reflect.Method.invoke`, vốn là code boot classpath và do đó được miễn. Dạng ngây thơ của cái này hoạt động trực tiếp khi enforcement mới ship; các bản phát hành sau thêm các kiểm tra phá vỡ nó, đó là lý do kỹ thuật tiến hóa thành các biến thể mà các thư viện trợ giúp dùng ngày nay.

*Bypass 2 — **`setHiddenApiExemptions`**.* `dalvik.system.VMRuntime` phơi bày một method thêm các tiền tố signature vào một danh sách miễn trừ (exemption list). Gọi nó — bản thân việc này cần bypass 1, vì `VMRuntime` là hidden — với một tiền tố `"L"` sẽ miễn trừ về cơ bản mọi thứ. Đây là cơ chế đằng sau các thư viện trợ giúp kiểu `HiddenApiBypass` được dùng rộng rãi, và đây là hình dạng bạn sẽ thấy trong code instrumentation:

```java
// Java — hình dạng của lời gọi miễn trừ. Để với tới chính VMRuntime cần bypass 1 trước.
Method getRuntime = Class.forName("dalvik.system.VMRuntime")
        .getDeclaredMethod("getRuntime");
Object vmRuntime = getRuntime.invoke(null);
Method setExemptions = vmRuntime.getClass()
        .getDeclaredMethod("setHiddenApiExemptions", String[].class);
setExemptions.invoke(vmRuntime, (Object) new String[]{"L"});
```

*Bypass 3 — đưa code của bạn sang phía được miễn.* Vì kiểm tra dựa trên caller, code được nạp bởi boot ClassLoader được miễn. Một framework hooking tiêm các class của nó sao cho chúng trông như đến từ boot classpath sẽ né được kiểm tra hoàn toàn. Frida hoạt động từ native code và cũng có thể lật trạng thái enforcement của runtime trong bộ nhớ.

> **Cảnh báo** — **Hidden API enforcement không phải là một security boundary, và Google chưa bao giờ tuyên bố nó là.** Nó tồn tại để giữ app khỏi phụ thuộc vào nội bộ, để nền tảng có thể tiến hóa. Viết "ứng dụng bypass các hạn chế hidden API" như một lỗ hổng trong một báo cáo khách hàng là sai. Viết "ứng dụng bypass các hạn chế hidden API để truy cập *API nội bộ cụ thể này*, cho phép nó *tác động liên quan đến bảo mật cụ thể này*" thì rất có thể là một finding — nhưng finding là cái tác động, không phải cái bypass.

> **Ghi chú của Pentester** — Trên thực tế, hidden API enforcement là thứ cản đường *bạn* nhiều hơn là cản kẻ tấn công. Khi Java agent bạn tiêm vào ném `NoSuchMethodException` cho một framework method mà bạn thấy rành rành trong AOSP, đây là lý do. Hãy với lấy lời gọi miễn trừ, hoặc đặt global policy trên thiết bị test của bạn, và đi tiếp.

### 3.14 JIT hardening, W\^X, và CFI

Trình JIT ghi machine code vào bộ nhớ rồi thực thi nó. Nói một cách trừu tượng, đó đúng là điều mà mọi exploit mitigation của hai mươi lăm năm qua đã cố ngăn chặn.

> **Định nghĩa** — **W\^X (write xor execute)**, còn gọi là DEP hoặc NX. Chính sách rằng một memory page có thể writable hoặc executable nhưng không bao giờ cả hai cùng lúc. Nó tồn tại vì kỹ thuật khai thác kinh điển là ghi shellcode vào một writable page và nhảy tới đó; nếu các writable page không bao giờ executable, điều đó thất bại.

Một JIT ngây thơ phá vỡ W\^X theo định nghĩa: nó cần một vùng writable, để phát code ra, và executable, để chạy code. Giải pháp của ART là **dual mapping (ánh xạ kép)**. JIT code cache được hậu thuẫn bởi một đối tượng bộ nhớ nền duy nhất được map hai lần vào process. Một ánh xạ là writable và không executable và được thread biên dịch dùng để phát code; ánh xạ kia là executable và không writable và được dùng để chạy nó. Không có địa chỉ ảo đơn lẻ nào đồng thời là cả hai. Một kẻ tấn công có được một write tùy ý và nhắm nó vào ánh xạ executable thì thấy nó read-only; nhắm vào ánh xạ writable thì khả thi, nhưng địa chỉ đó không executable, và nó không dễ tìm ra một cách tầm thường.

```mermaid
block-beta
    columns 3
    A["Compiler thread"] space B["Executing thread"]
    C["Writable mapping<br/>rw- (no execute)"] space D["Executable mapping<br/>r-x (no write)"]
    E["One backing memory object — the same physical pages, mapped twice"]:3
    A --> C
    B --> D
    C --> E
    D --> E
```

Sơ đồ khối cho thấy dual mapping. Một vùng bộ nhớ vật lý, hai cửa sổ ảo nhìn vào nó với các quyền bảo vệ khác nhau. Trình biên dịch ghi qua cửa sổ trái; CPU thực thi qua cửa sổ phải. Không cửa sổ nào một mình cấp cả hai khả năng, nên một kẻ tấn công kiểm soát một lần ghi qua một trong hai vẫn không thể thực thi thứ họ đã ghi qua chính địa chỉ đó.

> **Ghi chú của Pentester** — Điều này quan sát được trực tiếp. Dump `/proc/<pid>/maps` cho một app đang chạy và tìm các ánh xạ ẩn danh với quyền `rw-p` và `r-xp` cùng kích thước giống nhau một cách đáng ngờ, đôi khi mang một tên có nhắc tới JIT code cache tùy theo bản phát hành. Sự hiện diện của chúng cho bạn biết JIT đã hoạt động trong process này, điều đó lại cho bạn biết app đã chạy đủ lâu để các method trở nên nóng. Nếu bạn đã ép `compile --reset` mà vẫn thấy một code cache được điền đầy, thì app đã làm nóng kể từ đó.

> **Định nghĩa** — **Control Flow Integrity (CFI)**. Một mitigation mức-trình-biên-dịch-và-runtime ràng buộc các lần chuyển điều khiển gián tiếp — indirect call và return — sao cho chúng chỉ có thể nhắm tới các địa chỉ hợp lệ cho call site đó. Nó đánh bại các kỹ thuật khai thác làm hỏng một function pointer hoặc một vtable entry để chuyển hướng việc thực thi tới một địa chỉ do kẻ tấn công chọn.

Android build các phần đáng kể của nền tảng native, bao gồm các thành phần runtime, với các lược đồ CFI của LLVM và với integer-overflow sanitisation trên các thành phần được chọn. Tác động thực tế cho một nhà nghiên cứu là một vtable pointer bị hỏng trong một module bật CFI có xu hướng tạo ra một lần abort tức thì, có chủ đích thay vì một control-flow hijacking hữu ích, điều này thay đổi chiến lược khai thác: bạn tìm các cuộc tấn công data-only, hoặc một module được build không có mitigation. Chương 15 — Native Code bao quát đầy đủ bộ mitigation, và chương 70 — Vulnerability Research bao quát cách vòng tránh chúng.

> **Dưới nắp ca-pô** — Một lần abort CFI có một chữ ký nhận ra được trong `logcat` và trong các tombstone: process abort với một chẩn đoán nêu tên một control-flow check failure, thay vì segfault tại một địa chỉ hoang dại. Khi bạn đang fuzz và thấy điều đó, bạn đã tìm thấy một control-flow corruption mà mitigation bắt được — vẫn là một lỗi đáng báo cáo, và thường vẫn là một denial of service.

---

### 3.15 Deoptimization và vì sao các framework hooking phụ thuộc vào nó

Đây là cơ chế làm cho công việc của bạn trở nên khả thi. Hãy hiểu nó cho đàng hoàng.

Vấn đề: bạn muốn chặn mọi lời gọi tới `com.bank.app.RootCheck.isRooted()`. Nếu method đó đang chạy như AOT-compiled native code từ file OAT, thì không có đường runtime code nào tại điểm vào method để bạn hook — caller nhảy thẳng tới machine code đã biên dịch, và runtime hoàn toàn không được hỏi tới. Tệ hơn, nếu trình JIT hoặc AOT đã **inline** method đó vào ba caller khác nhau, thì không tồn tại một điểm vào đơn lẻ nào để hook.

> **Định nghĩa** — **Deoptimization**. Ép runtime từ bỏ code đã biên dịch cho một method và thực thi nó trong interpreter thay vào đó. Runtime reset điểm vào của method về generic interpreter bridge, loại bỏ hoặc bỏ qua các phiên bản đã biên dịch, và, nơi một frame hiện đang thực thi code đã biên dịch, dựng lại một interpreter frame tương đương để việc thực thi có thể tiếp tục đúng đắn từ cùng điểm đó.

Bản thân runtime vốn đã cần khả năng này vì các lý do của chính nó, đó là lý do nó tồn tại ngay từ đầu:

| Lý do runtime deoptimize | Giải thích |
| --- | --- |
| Một debugger đã attach | Single-stepping, breakpoint, và kiểm tra biến đòi hỏi thực thi thông dịch. |
| Một giả định suy đoán bị làm vô hiệu | JIT đã biên dịch một lời gọi trực tiếp giả định chỉ có một bản triển khai của một interface tồn tại. Một bản triển khai thứ hai được nạp. Mọi method đã biên dịch dựa vào giả định đó phải bị loại bỏ. |
| Một class bị redefine (định nghĩa lại) | Các instrumentation agent và một số framework redefine class lúc runtime. |
| Một đường hiếm khi đi tới bị chạm | Trình biên dịch đôi khi bỏ code cho các đường nguội và deoptimize nếu đường đó bị vào. |

Các framework hooking mức Java tái sử dụng nó:

```mermaid
sequenceDiagram
    participant F as Frida agent / LSPosed module
    participant RT as ART runtime (libart.so, in-process)
    participant M as Target method
    participant C as Calling code

    F->>RT: request instrumentation, deoptimize target
    RT->>RT: mark the method "must be interpreted"
    RT->>M: reset entry point to the interpreter bridge
    RT->>RT: discard or bypass JIT/AOT code for it
    Note over RT: ALSO deoptimize callers that inlined it
    C->>M: invoke isRooted()
    M->>RT: enters the interpreter
    RT->>F: method-entry callback fires
    F->>F: replacement body runs, returns false
    F-->>C: value returned without the original body executing
```

Chuỗi làm rõ bước mà người ta bỏ lỡ: **framework cũng phải xử lý các caller đã inline mục tiêu.** Đây là lý do một hook có thể trông như "không kích hoạt" đối với một số call site và kích hoạt với các cái khác, và vì sao hook một method nhỏ, được gọi thường xuyên — ví dụ một getter một dòng — kém đáng tin hơn hook một method lớn hơn. Nó cũng là lý do ép app vào chế độ interpret-only trước khi attach là một bước khắc phục sự cố hiệu quả đến vậy: một app bị thông dịch không có gì được inline và không có gì được biên dịch.

> **Ghi chú của Pentester** — Checklist thường trực của bạn khi một Java hook không kích hoạt:
>
> 1. Method có thực sự đang được gọi không? Hook caller của nó và xác nhận.
> 2. Class có được nạp bởi một ClassLoader mà công cụ của bạn đang tìm không? Dùng `Java.enumerateClassLoaders` và đặt `Java.classFactory.loader` để nhắm đúng cái. Đây là nguyên nhân số một với các app bị pack.
> 3. Method có bị inline không? Chạy `cmd package compile --reset <pkg>`, force-stop app, và thử lại.
> 4. Signature có đúng không, kể cả các overload và các bridge method do trình biên dịch sinh ra?
> 5. Phần triển khai có thực sự nằm trong native code không, với Java method chỉ là một `native` stub mỏng? Vậy thì bạn cần một native hook, không phải một Java hook. Xem chương 16 — JNI.

> **Dưới nắp ca-pô** — Có hai hương vị. *Full deoptimization* chuyển toàn bộ runtime sang một chế độ thông-dịch-mọi-thứ, cái này đúng nhưng chậm và rất lộ liễu với các anti-analysis dựa trên timing. *Selective deoptimization* chỉ ảnh hưởng các method được nêu tên, cái này nhanh hơn và kín đáo hơn. Framework dùng cái nào phụ thuộc vào thao tác; việc redefine class có xu hướng ép chế độ nặng hơn. Nếu một mục tiêu thực hiện các anti-instrumentation check dựa trên timing, phân biệt đó là khác biệt giữa bị phát hiện và không.

### 3.16 Runtime và sandbox

Khép lại vòng về câu hỏi ranh giới, vì đây là nơi các nhà phân tích non tay viết các finding tồi.

**Runtime thực thi (enforce) cái gì:**

| Được enforce | Chống lại ai |
| --- | --- |
| Bytecode well-typed và hợp lệ về cấu trúc | Chống DEX dị dạng hoặc thù địch làm hỏng runtime |
| An toàn bộ nhớ managed: bounds check, null check, không pointer arithmetic | Chống các lỗi memory-corruption tình cờ trong managed code của chính app |
| Danh tính kiểu xuyên qua các ClassLoader | Chống type confusion tình cờ; nó là một thuộc tính tính đúng đắn |
| Quy tắc truy cập Hidden API | Chống app phụ thuộc vào nội bộ không ổn định — một kiểm soát *tương thích* |

**Runtime KHÔNG enforce cái gì:**

| Không được enforce bởi runtime | Ai enforce nó |
| --- | --- |
| Một app không thể đọc dữ liệu của app khác | Kernel: kiểm tra UID và GID, quyền hệ thống file, SELinux. Xem chương 21 — App Sandbox và 22 — SELinux. |
| Một app không thể thực hiện syscall tùy ý | Kernel: seccomp-bpf filter mà Zygote cài vào process con sau fork. |
| Một app không thể dùng camera mà không có quyền | Các kiểm tra quyền framework trong `system_server`, cộng các hạn chế mức-kernel. Xem chương 23 — Permissions. |
| Các field `private` không thể bị đọc | **Không ai cả.** Reflection đọc chúng. Nó chưa bao giờ là một kiểm soát bảo mật. |
| Code của chính app không thể bị sửa trong bộ nhớ | **Không ai cả.** App sở hữu process của nó. |
| Code chạy là code đã ship | Verified Boot bao phủ hệ thống và APK signing bao phủ artefact đã cài, nhưng cả hai đều không bao phủ DEX được nạp động lúc runtime. |

Một câu duy nhất để nhớ, và để đưa vào báo cáo khi một khách hàng hỏi vì sao obfuscation không chặn được bạn:

> **Mô hình tư duy** — **Runtime thực thi ý định của app; kernel ràng buộc tầm với của app.** Bất kỳ kiểm soát nào được triển khai thuần túy bên trong process của chính app là một kiểm soát mà process của chính app có thể gỡ bỏ. Đó không phải một khuyết điểm trong runtime; nó là một hệ quả của việc process là của app. Các ranh giới thật cần một UID khác ở phía bên kia của chúng.

---

## 4. Đi qua mã nguồn (Source Code Walkthrough — AOSP)

Chương này là tầng khái niệm, nên phần đi qua mã nhắm vào các đường **class-loading và code-loading** thay vì nội bộ trình biên dịch và GC vốn do chương 13 — ART phụ trách.

### 4.1 Các file định nghĩa việc nạp class

| Đường dẫn | Nó định nghĩa cái gì |
| --- | --- |
| `libcore/ojluni/src/main/java/java/lang/ClassLoader.java` | Giao ước (contract) `ClassLoader` và vòng lặp parent-delegation của `loadClass` |
| `libcore/dalvik/src/main/java/dalvik/system/BaseDexClassLoader.java` | Class cơ sở Android mà mọi loader hỗ-trợ-DEX kế thừa |
| `libcore/dalvik/src/main/java/dalvik/system/PathClassLoader.java` | Loader dùng cho APK của chính app |
| `libcore/dalvik/src/main/java/dalvik/system/DexClassLoader.java` | Loader cho DEX ngoài APK — công cụ của packer |
| `libcore/dalvik/src/main/java/dalvik/system/InMemoryDexClassLoader.java` | Nạp DEX từ một `ByteBuffer`, không bao giờ chạm hệ thống file |
| `libcore/dalvik/src/main/java/dalvik/system/DexPathList.java` | Đường tìm kiếm: mảng `Element[]` mà `findClass` đi dọc |
| `libcore/dalvik/src/main/java/dalvik/system/DexFile.java` | Cầu nối từ Java xuống xử lý DEX native |
| `art/runtime/native/dalvik_system_DexFile.cc` | Bản triển khai JNI đằng sau `DexFile` |
| `art/runtime/class_linker.cc` | Nơi một class definition DEX trở thành một `mirror::Class` sống |
| `art/runtime/hidden_api.cc` | Enforcement giao diện non-SDK |
| `art/runtime/verifier/method_verifier.cc` | Bytecode verification |
| `frameworks/base/core/java/android/app/LoadedApk.java` | Cách framework dựng `ClassLoader` của một app |
| `frameworks/base/core/java/android/app/ActivityThread.java` | `main()` — điểm vào của mọi app process |

### 4.2 Trace 1 — ClassLoader của chính một app được dựng như thế nào

Đây là trace giải thích vì sao `Java.use()` đôi khi không tìm thấy một class.

**Bước 1.** Zygote fork. Process con gọi `ActivityThread.main()` (`frameworks/base/core/java/android/app/ActivityThread.java`), method này tạo `ActivityThread`, attach vào `ActivityManagerService` qua Binder, và khởi động `Looper` chính.

**Bước 2.** `handleBindApplication()` nhận `ApplicationInfo` và gọi `getPackageInfo()`, tạo ra một `LoadedApk`.

**Bước 3.** `LoadedApk.getClassLoader()` dựng loader của app:

```java
// Hình dạng mang tính khái niệm của LoadedApk.getClassLoader().
// Method thật cũng xử lý shared library, split APK và một bộ đệm
// loader cache; đây là quyết định quan trọng.
public ClassLoader getClassLoader() {
    synchronized (this) {
        if (mClassLoader == null) {
            // zipPaths: base.apk cộng mọi split APK
            // librarySearchPath: nơi System.loadLibrary tìm
            mClassLoader = ApplicationLoaders.getDefault().getClassLoader(
                    zipPaths,
                    mApplicationInfo.targetSdkVersion,
                    isBundledApp,
                    librarySearchPath,
                    libraryPermittedPath,
                    mBaseClassLoader,     // parent — thường là BootClassLoader
                    classLoaderName,
                    sharedLibraries,
                    nativeSharedLibraries);
        }
        return mClassLoader;
    }
}
```

**Bước 4.** Việc đó cho ra một `PathClassLoader` mà parent là `BootClassLoader`. `DexPathList` của nó giữ một `Element` cho mỗi file DEX trên base APK và mọi split.

**Bước 5.** `makeApplication()` dùng loader đó để khởi tạo subclass `Application` được nêu tên trong manifest, rồi gọi `attachBaseContext()` và `onCreate()`.

> **Ghi chú của Pentester** — Bước 5 là code sớm nhất do app kiểm soát trong process, đó đúng là lý do các packer đặt stub giải mã của chúng trong `Application.attachBaseContext()`. Nó chạy trước bất kỳ Activity nào và rất lâu trước khi bạn có thể thực tế attach bằng `frida -n`. Đây là lý do cụ thể vì sao bạn phải spawn bằng `frida -U -f <pkg>`. Xem `labs/lab-03-dynamic-dex-loading-and-hooking.md`.

### 4.3 Trace 2 — `loadClass` và parent delegation

```java
// libcore/ojluni/src/main/java/java/lang/ClassLoader.java — vòng lặp delegation.
protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
    // 1. Đã được nạp bởi CHÍNH loader này chưa?
    Class<?> c = findLoadedClass(name);
    if (c == null) {
        try {
            if (parent != null) {
                // 2. Hỏi parent TRƯỚC. Đây là parent delegation.
                c = parent.loadClass(name, false);
            } else {
                c = findBootstrapClassOrNull(name);
            }
        } catch (ClassNotFoundException e) {
            // Parent không tìm được — bình thường, đi tiếp xuống.
        }
        if (c == null) {
            // 3. Chỉ bây giờ mới tìm trong DexPathList của chính mình.
            c = findClass(name);
        }
    }
    return c;
}
```

`BaseDexClassLoader.findClass()` sau đó ủy quyền cho `DexPathList.findClass()`, method này đi dọc `Element[]` của nó theo thứ tự và hỏi từng `DexFile` nền.

**Delegation bảo vệ cái gì.** Bởi vì parent trả lời trước, một app không thể định nghĩa `java.lang.String` của riêng nó và khiến nó được dùng — `BootClassLoader` thắng. Điều đó che chắn các platform class khỏi shadowing. Nó không bảo vệ gì về các class của chính app, vì app chính là bên đang nạp chúng.

> **Cảnh báo** — `DelegateLastClassLoader` cố ý **đảo ngược** thứ tự này, tìm chính nó trước parent. Nó tồn tại để giải quyết xung đột phiên bản thư viện, nhưng khi bạn gặp nó trong một mục tiêu, hãy ghi lại: một class trông như đến từ framework có thể đang đến từ app.

### 4.4 Trace 3 — `InMemoryDexClassLoader`, con đường của packer

```java
// libcore/dalvik/src/main/java/dalvik/system/InMemoryDexClassLoader.java
public InMemoryDexClassLoader(ByteBuffer[] dexBuffers, String librarySearchPath,
                              ClassLoader parent) {
    super(dexBuffers, librarySearchPath, parent);
}
```

Constructor buffer của `BaseDexClassLoader` dựng một `DexPathList` từ các buffer, thứ này gọi vào `DexFile` rồi native code trong `art/runtime/native/dalvik_system_DexFile.cc`. DEX được map trực tiếp từ buffer và đăng ký với runtime.

Thuộc tính then chốt: **không bao giờ có file nào được ghi**. Một scanner liệt kê các entry APK, hoặc theo dõi hệ thống file, không thấy gì. Payload chỉ tồn tại trong bộ nhớ process.

> **Dưới nắp ca-pô** — Đó chính xác là vì sao phản-kỹ-thuật là một runtime hook trên constructor thay vì một static scan. `examples/hook-classloaders.js` làm đúng điều đó, và `../13-ART/scripts/dump-loaded-dex.js` là một phiên bản được gia cố (hardened) với một memory-sweep fallback cho các payload lắp ráp trong native code mà không bao giờ đi qua một Java constructor nào cả.

### 4.5 Trace 4 — hidden API enforcement

Khi code reflect trên một framework member, `art/runtime/hidden_api.cc` phân loại nó:

| Danh sách | Hành vi |
| --- | --- |
| SDK (public) | Được phép |
| Blocklist | Bị từ chối — ném exception |
| Conditionally blocked (`max-target-*`) | Chỉ được phép nếu `targetSdk` của app ở hoặc dưới mức được nêu |
| Unsupported (greylist) | Được phép, kèm một cảnh báo ghi log |

Việc phân loại được mang bởi các flag trong `access_flags_` của member — chính field được mô tả trong 13-ART §3.15. Enforcement xảy ra in-process dùng dữ liệu in-process, đó là toàn bộ lý do các thư viện bypass hoạt động: app có thể thò vào và thay đổi câu trả lời.

```bash
# adb shell — nới lỏng enforcement cho nghiên cứu (root; reset lại khi reboot)
settings put global hidden_api_policy 1
# 0 = enforcement mặc định · 1 = cho phép tất cả · 2 = chỉ cảnh báo
```

---

## 5. Góc nhìn bảo mật (Security Perspective)

### 5.1 Runtime thực sự enforce cái gì

Bảng này là thứ hữu ích nhất trong chương cho việc viết báo cáo. Hãy chính xác về việc một kiểm soát sống ở cột nào.

| Thuộc tính | Được enforce bởi | Security boundary? |
| --- | --- | --- |
| Type safety của managed code | Bytecode verifier | **Không** — chỉ tính đúng đắn; bị bypass bởi bất kỳ lời gọi JNI nào |
| Kiểm tra bounds mảng | Runtime | Không — một thuộc tính tính đúng đắn |
| Khả kiến `private` / `internal` | Chỉ trình biên dịch | **Không** — reflection bỏ qua nó |
| Hạn chế Hidden API | ART, in-process | **Không** — dữ liệu in-process, bẻ gãy được in-process |
| App có thể nạp class nào | ClassLoader delegation | Yếu — bảo vệ các platform class khỏi shadowing |
| Cô lập bộ nhớ giữa các app | **Kernel** (UID, page tables) | **Có** |
| Hạn chế syscall | **Kernel** (seccomp-bpf) | **Có** |
| Truy cập file giữa các app | **Kernel** (DAC) + **SELinux** (MAC) | **Có** |
| Enforcement quyền (permission) | `system_server`, chống lại UID gọi | **Có** |

> **Mô hình tư duy** — Mọi thứ trong các hàng "Không" là một tính năng *ngôn ngữ hoặc runtime* giúp nhà phát triển viết code đúng. Mọi thứ trong các hàng "Có" được enforce bởi một thứ mà app không với tới được. Khi một khách hàng hỏi vì sao obfuscation, hạn chế hidden-API hoặc verification không chặn được người test, bảng này là câu trả lời.

### 5.2 Kẻ tấn công lạm dụng runtime như thế nào

**Nạp code động (Dynamic code loading).** Kỹ thuật thống trị. `DexClassLoader` và `InMemoryDexClassLoader` cho phép code tồn tại mà chưa bao giờ ở trong APK, đánh bại mọi đánh giá thuần tĩnh. Xem §3.10 và chương 40 — Obfuscation.

**Reflection để giấu các lời gọi API.** `Class.forName(decrypt("..."))` theo sau bởi `getMethod` và `invoke` phá vỡ static call graph. Phát hiện bằng cách hook các điểm vào reflection, không phải bằng cách đọc code.

**Hidden API bypass.** Xóa các bit phân loại, hoặc reflect qua một bên trung gian được phép. Một kỹ thuật nghiên cứu hợp pháp; cũng được malware dùng để với tới chức năng framework không-export.

**`Runtime.exec`**** và ****`ProcessBuilder`****.** Shell ra ngoài — thường nhất là cho root detection (`which su`), đôi khi là một chỗ chứa command-injection thực sự khi argument bị kẻ tấn công ảnh hưởng.

**Heap inspection (Kiểm tra heap).** Các managed object chỉ là bộ nhớ trong một process mà kẻ tấn công kiểm soát. Liệt kê các instance sống và đọc các field của chúng khôi phục được secret bất kể sự bảo vệ ở mức ngôn ngữ.

### 5.3 Nhà phát triển lạm dụng (misuse) nó như thế nào

| Lạm dụng | Vì sao nó thất bại |
| --- | --- |
| Coi `private` như một kiểm soát bảo mật | `setAccessible(true)` bỏ qua nó |
| Coi verifier như một sandbox | Nó cho type safety, không cho containment |
| Lưu secret trong `String` | Immutable, có thể bị intern, khôi phục được từ heap |
| Nạp DEX từ một nguồn mạng | Tính toàn vẹn của DEX đó giờ là vấn đề của bạn, thường chưa được giải |
| Nạp DEX từ external storage | Bất kỳ app nào có quyền storage đều có thể thay thế nó |
| Dựa vào các hạn chế hidden-API | Enforcement in-process, bypass in-process |
| Integrity check chỉ bằng Java | Một lần patch điểm vào loại bỏ chúng (13-ART §3.17) |

### 5.4 Lớp lỗ hổng quan trọng nhất

**Nạp code động không an toàn (Insecure dynamic code loading).**

```java
// VULNERABLE — DEX sống trên external storage dùng chung.
File dexFile = new File(getExternalFilesDir(null), "plugin.dex");
DexClassLoader loader = new DexClassLoader(
        dexFile.getAbsolutePath(),
        getCodeCacheDir().getAbsolutePath(),
        null,
        getClassLoader());
Class<?> plugin = loader.loadClass("com.example.plugin.Main");
plugin.getMethod("run", Context.class).invoke(null, this);
```

**Vì sao nhà phát triển viết nó.** Một kiến trúc plugin, một bản cập nhật tính năng qua mạng (OTA), hoặc một framework hot-patch để sửa lỗi mà không cần một bản phát hành Play.

**Vì sao nó hỏng.** External storage không riêng tư. Trong lịch sử bất kỳ app nào có `WRITE_EXTERNAL_STORAGE` đều có thể thay thế `plugin.dex`; ngay cả dưới scoped storage, ADB và root vẫn có thể, và các đường import tự-bảo-vệ-kém của chính app cũng vậy. Code bị thay thế sau đó chạy **với UID, quyền và danh tính chữ ký của app nạn nhân** — thực thi mã tùy ý trong ngữ cảnh của app.

**Phát hiện — tĩnh:**

```bash
# host — hai danh sách quan trọng; sự GIAO NHAU của chúng là finding
grep -rn "DexClassLoader\|InMemoryDexClassLoader\|PathClassLoader\|DexFile" out/sources/
grep -rn "getExternalFilesDir\|getExternalStorageDirectory\|/sdcard" out/sources/
```

`scripts/find-dynamic-loading.py` tự động hóa việc đối chiếu chéo.

**Phát hiện — động:** hook các ClassLoader constructor bằng `examples/hook-classloaders.js` và quan sát mọi đường dẫn được trao cho chúng.

**Khai thác:** thay file, launch lại app.

**Sửa:**

```java
// SECURE — lưu trữ riêng tư của app, toàn vẹn được xác minh bằng một public key được pin.
File dexFile = new File(getCodeCacheDir(), "plugin.dex");

// Một hash trần KHÔNG đủ: ai có thể thay DEX thì thường cũng có thể
// thay một hash đã lưu. Hãy verify một chữ ký với một key được pin trong app.
if (!SignatureVerifier.verify(dexFile, PINNED_PUBLIC_KEY)) {
    throw new SecurityException("plugin integrity check failed");
}

DexClassLoader loader = new DexClassLoader(
        dexFile.getAbsolutePath(),
        getCodeCacheDir().getAbsolutePath(),
        null,
        getClassLoader());
```

**Mức nghiêm trọng trung thực.** **High** khi DEX ở trên shared storage hoặc được fetch mà không có bảo vệ toàn vẹn — thực thi mã tùy ý trong ngữ cảnh của app. **Medium** khi app-private nhưng chưa được verify, vì khi đó khai thác cần root hoặc một write primitive riêng. **Informational** khi app-private *và* được verify chữ ký; đó là thiết kế đúng.

### 5.5 Ánh xạ OWASP

| Vùng kiểm soát | Liên quan |
| --- | --- |
| **MASVS-CODE** | Nạp code động và tính toàn vẹn của code được nạp |
| **MASVS-RESILIENCE** | Anti-hooking, anti-debug, obfuscation |
| **MASVS-PLATFORM** | Reflection với tới chức năng framework không-export |
| **MASVS-STORAGE** | Secret khôi phục được từ managed heap |

### 5.6 Malware lạm dụng runtime như thế nào

Áp đảo là **che giấu (concealment)**. Một `Application` stub giải mã một payload từ `assets/` và trao nó cho `InMemoryDexClassLoader`, nên DEX độc hại chỉ tồn tại trong bộ nhớ. Reflection giấu các lời gọi API mà nếu không sẽ kích hoạt static detection. `Runtime.exec` shell ra ngoài cho các environment check. Một số họ malware kiểm tra `/proc/self/maps` và lặng lẽ tắt chức năng thay vì crash — đó là lý do "app chạy nhưng tính năng biến mất" đáng bị nghi ngờ.

### 5.7 Nhà phân tích forensic dùng nó như thế nào

| Artefact | Nó xác lập điều gì |
| --- | --- |
| Các artefact DEX thứ cấp trong thư mục dữ liệu app | Đã có nạp code động |
| Nội dung `code_cache/` | Cái gì đã được nạp và tối ưu |
| Các ART profile | Method nào thực sự đã thực thi — 13-ART §3.11 |
| `logcat -s art` | Các lỗi verification và sự kiện dexopt |

---

## 6. Góc nhìn Reverse Engineering

### 6.1 Các cấu trúc bạn phải nhận ra

| Trong JADX | Ý nghĩa | Ưu tiên |
| --- | --- | --- |
| `DexClassLoader` / `InMemoryDexClassLoader` | Code tồn tại ngoài APK — **tìm nó** | Cao nhất |
| `Class.forName(...)` với một argument không-phải-literal | Reflection đang giấu mục tiêu | Cao |
| `Method.invoke` / `setAccessible(true)` | Reflection bỏ qua khả kiến | Cao |
| `System.loadLibrary` sớm trong `Application` | Native init, có thể là một packer | Cao |
| `Runtime.getRuntime().exec` | Shell ra ngoài; thường là root detection | Trung bình |
| `dalvik.system.VMRuntime` | Hidden-API bypass hoặc tinh chỉnh heap | Trung bình |
| `Debug.isDebuggerConnected` | Anti-debug | Trung bình |
| Đi dọc `ClassLoader.getParent` | Đường ống loader; thường là một packer | Trung bình |

```bash
# host — quét bề mặt runtime trong một lệnh
grep -rnE "DexClassLoader|InMemoryDexClassLoader|PathClassLoader|DexFile|Class\.forName|setAccessible|Method\.invoke|loadLibrary|Runtime\.getRuntime|VMRuntime|isDebuggerConnected" out/sources/ | sort -u
```

### 6.2 Trong Smali

Nạp động có một hình dạng không thể nhầm lẫn:

```javascript
# new InMemoryDexClassLoader(ByteBuffer.wrap(decryptedBytes), parentLoader)
invoke-static {v1}, Ljava/nio/ByteBuffer;->wrap([B)Ljava/nio/ByteBuffer;
move-result-object v2

new-instance v0, Ldalvik/system/InMemoryDexClassLoader;
invoke-direct {v0, v2, v3}, Ldalvik/system/InMemoryDexClassLoader;-><init>(Ljava/nio/ByteBuffer;Ljava/lang/ClassLoader;)V

const-string v4, "com.example.hidden.Payload"
invoke-virtual {v0, v4}, Ldalvik/system/InMemoryDexClassLoader;->loadClass(Ljava/lang/String;)Ljava/lang/Class;
move-result-object v5
```

Cái `byte[]` truyền cho `ByteBuffer.wrap` **chính là payload**, và bất cứ thứ gì tạo ra nó là routine giải mã. Đó là mục tiêu của bạn.

Reflection trông như thế này:

```javascript
const-string v0, "android.os.SystemProperties"
invoke-static {v0}, Ljava/lang/Class;->forName(Ljava/lang/String;)Ljava/lang/Class;
move-result-object v1

const-string v2, "get"
invoke-virtual {v1, v2, v3}, Ljava/lang/Class;->getMethod(Ljava/lang/String;[Ljava/lang/Class;)Ljava/lang/reflect/Method;
move-result-object v4
invoke-virtual {v4, v5, v6}, Ljava/lang/reflect/Method;->invoke(Ljava/lang/Object;[Ljava/lang/Object;)Ljava/lang/Object;
```

Khi chuỗi tên-class là một hằng số, bạn có thể đọc nó. Khi nó là đầu ra của một lời gọi giải mã, bạn phải khôi phục nó lúc runtime — đó là §7.

### 6.3 Nhận ra một packer

`examples/ClassLoaderHijack.smali` là một ví dụ có chú thích. Mẫu chữ ký (signature):

| Tín hiệu | Ý nghĩa |
| --- | --- |
| `classes.dex` nhỏ xíu trong một APK lớn | Chỉ là stub loader |
| File entropy-cao lớn trong `assets/` | Payload đã mã hóa |
| `<application android:name>` là một class khó hiểu | Điểm vào của packer |
| Thư viện native được nạp trong `attachBaseContext` | Giải mã trong native code |
| `apktool` thất bại nhưng app cài được | Anti-decompilation |

---

## 7. Phân tích động (Dynamic Analysis)

### 7.1 Trinh sát runtime (runtime reconnaissance)

`scripts/runtime-recon.js` tự động hóa việc này. Thủ công:

```javascript
// Frida — liệt kê mọi ClassLoader trong process.
Java.perform(function () {
    Java.enumerateClassLoaders({
        onMatch: function (loader) { console.log("[loader] " + loader); },
        onComplete: function () { console.log("[*] done"); }
    });
});
```

Nếu `Java.use()` không tìm thấy một class, nó sống trong một loader khác với loader mặc định. Chuyển sang nó:

```javascript
Java.perform(function () {
    Java.enumerateClassLoaders({
        onMatch: function (loader) {
            try {
                loader.loadClass("com.example.hidden.Payload");
                console.log("[+] found in " + loader);
                Java.classFactory.loader = loader;   // Java.use() về sau dùng cái này
            } catch (e) { /* không ở đây */ }
        },
        onComplete: function () {}
    });
});
```

> **Ghi chú của Pentester** — Đây là cách sửa phổ biến nhất cho `ClassNotFoundException` trong một script Frida, và nó thường xuyên bị chẩn đoán nhầm là anti-hooking. Nếu một class nhìn thấy được trong JADX nhưng không thấy với `Java.use`, gần như chắc chắn đó là một vấn đề ClassLoader, không phải một sự bảo vệ.

### 7.2 Bắt code được nạp động

```bash
# host — SPAWN, đừng attach. Các packer nạp trong lúc attachBaseContext.
frida -U -f com.example.target -l examples/hook-classloaders.js
```

Cho phiên bản được gia cố với một memory-sweep fallback, dùng `../13-ART/scripts/dump-loaded-dex.js`.

### 7.3 Truy vết reflection

```javascript
// Frida — để lộ reflection thực sự đang với tới cái gì.
Java.perform(function () {
    var Class_ = Java.use("java.lang.Class");

    Class_.forName.overload("java.lang.String").implementation = function (name) {
        console.log("[forName] " + name);
        return this.forName(name);
    };

    Class_.getMethod.overload("java.lang.String", "[Ljava.lang.Class;")
        .implementation = function (name, params) {
            console.log("[getMethod] " + this.getName() + "." + name);
            return this.getMethod(name, params);
        };

    var Method = Java.use("java.lang.reflect.Method");
    Method.invoke.overload("java.lang.Object", "[Ljava.lang.Object;")
        .implementation = function (target, args) {
            console.log("[invoke] " + this.getDeclaringClass().getName() +
                        "." + this.getName());
            return this.invoke(target, args);
        };
});
```

Việc này biến một chuỗi reflective bị obfuscate thành một log đọc được về những gì app thực sự làm.

### 7.4 Theo dõi `Runtime.exec`

```javascript
Java.perform(function () {
    var Runtime = Java.use("java.lang.Runtime");
    Runtime.exec.overload("java.lang.String").implementation = function (cmd) {
        console.log("[exec] " + cmd);
        return this.exec(cmd);
    };
    Runtime.exec.overload("[Ljava.lang.String;").implementation = function (cmds) {
        console.log("[exec] " + cmds.join(" "));
        return this.exec(cmds);
    };
});
```

Hầu hết các lần trúng sẽ là root detection — xem chương 37 — Root Detection.

### 7.5 Kiểm tra trạng thái biên dịch

```bash
# adb shell
dumpsys package dexopt | grep -A5 "com.example.target"
cmd package compile -m verify -f com.example.target   # ép interpreter
am force-stop com.example.target
```

`scripts/dexopt-inspect.sh` bọc việc này. Xử lý đầy đủ trong 13-ART §3.9–3.10.

### 7.6 Các kênh khác

| Công cụ | Dùng để |
| --- | --- |
| `logcat -s art` | Lỗi verification, dexopt, GC |
| `dumpsys meminfo <pkg>` | Managed heap so với native heap |
| `am dumpheap <pid> <file>` | `.hprof` cho phân tích heap offline |
| `strace -f -e trace=openat,mmap` | Theo dõi các file DEX đang được mở và map |

---

## 8. Phân tích tĩnh (Static Analysis)

### 8.1 Tìm cái gì

| Artefact | Lệnh | Để lộ |
| --- | --- | --- |
| Manifest | `aapt2 dump xmltree app.apk --file AndroidManifest.xml` | `android:name`, `vmSafeMode`, `debuggable` |
| DEX | `grep -rn "DexClassLoader" out/sources/` | Nạp động |
| Assets | `unzip -l app.apk \| grep assets/` | Các ứng viên payload đã mã hóa |
| Thư viện native | `unzip -l app.apk \| grep '\.so'` | Sự hiện diện của packer hoặc protector |

```bash
# host — tìm các asset entropy-cao, dấu hiệu nhận biết packer
unzip -o app.apk -d /tmp/apk >/dev/null
find /tmp/apk/assets -type f -size +100k -exec sh -c \
  'printf "%-50s " "$1"; ent "$1" 2>/dev/null | head -1' _ {} \;
```

### 8.2 Các thuộc tính manifest thay đổi hành vi runtime

| Thuộc tính | Tác dụng |
| --- | --- |
| `android:name` trên `<application>` | Class có `attachBaseContext` chạy đầu tiên — điểm vào của packer |
| `android:vmSafeMode="true"` | Tắt tối ưu JIT và AOT; mọi thứ bị thông dịch |
| `android:debuggable="true"` | JDWP, CheckJNI, ép thông dịch trong nhiều đường |
| `android:largeHeap="true"` | Nâng trần heap |
| `android:extractNativeLibs="false"` | `.so` được map từ APK thay vì giải nén ra |

> **Ghi chú của Pentester** — Đọc `android:name` trên `<application>` **đầu tiên**. Nếu nó là một class đơn lẻ có tên khó hiểu thay vì một thứ như `com.example.MyApplication`, rất có khả năng bạn đang nhìn vào một stub packer, và toàn bộ cách tiếp cận của bạn thay đổi.

### 8.3 Tự động hóa nó

`scripts/find-dynamic-loading.py` quét một APK đã decode để tìm các mẫu ở §6.1, đối chiếu chéo các điểm nạp-động với việc dùng external-storage, và báo cáo sự giao nhau — đó mới là finding thực sự thay vì một trong hai danh sách đứng riêng.

---

## 9. Ví dụ (Examples)

Mã nguồn đầy đủ trong thư mục `examples/`.

### 9.1 Đơn giản — kiểm tra chuỗi loader

`examples/ClassLoaderInspector.java` đi dọc phân cấp loader hướng lên trên và in mỗi loader cùng danh sách đường dẫn DEX của nó, để cấu trúc ở §3.7 trở nên cụ thể.

```java
ClassLoader loader = getClassLoader();
while (loader != null) {
    Log.d(TAG, loader.getClass().getName() + " : " + loader);
    loader = loader.getParent();
}
// Đầu ra điển hình:
//   dalvik.system.PathClassLoader[DexPathList[[zip file "/data/app/.../base.apk"], ...]]
//   java.lang.BootClassLoader@...
```

### 9.2 Trung bình — nạp DEX động, cả hai cách

`examples/DynamicDexLoader.kt` triển khai việc nạp từ file và từ bộ nhớ, với biến thể không an toàn và an toàn đặt cạnh nhau để khác biệt ở §5.4 trở nên cụ thể.

### 9.3 Nâng cao — hidden API bypass

`examples/HiddenApiBypass.java` với tới một giao diện non-SDK và giải thích vì sao nó hoạt động: enforcement là in-process, được điều khiển bởi các flag trong `access_flags_` của member.

> **Cảnh báo** — Bypass các hạn chế hidden-API là hợp pháp cho nghiên cứu và test, và Google chủ động làm việc để ngăn chặn nó — nên bất kỳ cơ chế cụ thể nào cũng có tuổi thọ hạn chế. Hãy dùng nó để hiểu một mục tiêu, không phải làm nền tảng của một công cụ mà bạn mong giữ cho nó luôn hoạt động.

### 9.4 Ứng dụng thực tế — lạm dụng `Runtime.exec`

`examples/RuntimeExecMisuse.java` cho thấy mẫu dễ bị tấn công (một lệnh shell được dựng từ input bị kẻ tấn công ảnh hưởng) bên cạnh cách sửa, cộng mẫu root-detection mà bạn sẽ gặp liên tục.

### 9.5 Doanh nghiệp — một stub packer, có chú thích

`examples/ClassLoaderHijack.smali` là một `Application` stub thực tế trong Smali, chú thích từng dòng: giải mã từ assets, rồi `InMemoryDexClassLoader`. Hãy đọc nó trước khi thử `labs/lab-04-ctf-the-vanishing-class.md`.

---

## 10. Các câu hỏi phỏng vấn thường gặp

### Người mới (Beginner)

**H: Runtime là gì, và vì sao Android cần một cái?** Nó nạp một chương trình được viết bằng một tập lệnh trừu tượng và thực thi nó, cung cấp quản lý bộ nhớ, type checking và exception handling. Android cần một cái để một APK duy nhất chạy trên mọi kiến trúc CPU nó hỗ trợ, và để các app không mỗi cái tự làm quản lý bộ nhớ bằng machine code.

**H: Khác biệt giữa code đã biên dịch và code bị thông dịch là gì?** Code bị thông dịch được runtime đọc và tác động từng lệnh một. Code đã biên dịch đã được dịch sang các lệnh của chính bộ xử lý và chạy trực tiếp. Android dùng cả hai, cộng just-in-time compilation, được chọn theo từng method.

**H: ClassLoader là gì?** Đối tượng tìm định nghĩa của một class và biến nó thành một `Class` dùng được. Trên Android các class của app đến từ một `PathClassLoader` trên APK, mà parent của nó là `BootClassLoader` giữ framework.

### Trung cấp (Intermediate)

**H: Frida ném ****`ClassNotFoundException`**** cho một class bạn thấy được trong JADX. Vì sao?** Nó được nạp bởi một `ClassLoader` khác với cái mặc định mà `Java.use()` tìm — thường vì app nạp nó động. Liệt kê các loader bằng `Java.enumerateClassLoaders`, tìm cái có thể nạp nó, và đặt `Java.classFactory.loader`. Đây là một vấn đề loader, không phải anti-hooking.

**H: Parent delegation là gì và nó bảo vệ cái gì?** `loadClass` hỏi parent trước khi tự tìm. Nó ngăn một app shadow các platform class — bạn không thể định nghĩa `java.lang.String` của riêng mình và khiến nó được dùng. Nó không bảo vệ gì về các class của chính app. `DelegateLastClassLoader` đảo ngược thứ tự.

**H: Một app nạp một DEX từ ****`/sdcard`****. Vì sao đó là một finding, và nghiêm trọng thế nào?** External storage không riêng tư, nên một app khác hoặc bất cứ ai có quyền truy cập thiết bị đều có thể thay thế DEX. Code bị thay thế sau đó thực thi với UID, quyền và danh tính chữ ký của app nạn nhân — thực thi mã tùy ý trong ngữ cảnh của app. Mức nghiêm trọng High khi file ở trên shared storage hoặc được fetch mà không có bảo vệ toàn vẹn.

**H: Bytecode verifier có phải là một sandbox không?** Không. Nó bảo đảm type safety trong mô hình của runtime — các lần truy cập field khớp kiểu đã khai báo, các cú nhảy rơi vào ranh giới lệnh, các kiểu register khớp nhau. Nó không nói gì về việc app được phép làm gì, và bị bypass hoàn toàn ngay khoảnh khắc app gọi vào thư viện native của chính nó.

### Cao cấp (Senior)

**H: Giải thích runtime enforce và không enforce cái gì, và vì sao nó quan trọng trong một báo cáo.** Hãy chờ đợi bảng ở §5.1: type safety, khả kiến, hạn chế hidden-API và bounds check là các tính năng *tính đúng đắn* được enforce in-process và do đó gỡ bỏ được in-process. Cô lập bộ nhớ, hạn chế syscall, truy cập hệ thống file và kiểm tra quyền được enforce bởi kernel và `system_server` chống lại UID gọi, và đó là các ranh giới thật. Hệ quả cho việc báo cáo là một kiểm soát in-process bị bypass không tự thân nó là finding — cái mà nó bảo vệ mới là.

**H: Vì sao bạn phải spawn thay vì attach đối với một app bị pack?** Việc giải mã và dựng `ClassLoader` của packer xảy ra trong `Application.attachBaseContext()`, code sớm nhất do app kiểm soát trong process. `frida -U -f <pkg>` khởi động process ở trạng thái tạm dừng (suspended) và tiêm trước khi bất kỳ code app nào chạy; `frida -n` đến sau khi payload đã được nạp, nên hook constructor bạn cài không bao giờ kích hoạt.

**H: Thiết kế của Zygote làm yếu ASLR như thế nào, và nó quan trọng tới đâu?** Các app process được `fork` từ Zygote thay vì `exec`, nên chúng kế thừa bố cục không gian địa chỉ của nó. Do đó mọi app có framework và các thư viện của nó tại cùng địa chỉ cho tới khi reboot, nghĩa là một địa chỉ bị rò từ một process có ích để chống lại một process khác. Nó quan trọng cho native exploitation và phần lớn không liên quan tới việc test mức-app. Android đã thêm các mitigation, nhưng thuộc tính này đến từ chính mô hình fork, vốn tồn tại vì tốc độ khởi động và chia sẻ bộ nhớ.

### Staff Engineer

**H: Một team muốn một kiến trúc plugin nạp DEX lúc runtime. Hãy thiết kế nó an toàn.** Hãy chờ đợi: chỉ lưu trữ app-private, không bao giờ dùng chung. Được ký bởi một key được pin trong app và verify trước khi nạp — một hash trần không đủ vì ai có thể thay DEX thì thường cũng có thể thay một hash đã lưu. Khóa ký giữ ở phía server với một câu chuyện xoay vòng (rotation) thật. Plugin chạy ở mức đặc quyền thấp nhất, lý tưởng là trong một `isolatedProcess`. Kiểm tra chính sách Play về việc tải code thực thi được. Và câu hỏi trung thực trước tiên: kiến trúc plugin có thực sự cần thiết không, khi mà nó biến một vấn đề code-integrity mà nền tảng đã giải thành một vấn đề mà team giờ phải tự giải?

**H: Lập luận ủng hộ và phản đối việc runtime enforce thêm các thuộc tính bảo mật.** Ủng hộ: enforcement in-process rẻ, bắt lỗi nhà phát triển sớm, và đồng nhất xuyên các app. Phản đối: bất kỳ kiểm soát in-process nào cũng bẻ gãy được bởi code in-process, nên thêm nhiều hơn có nguy cơ tạo một cảm giác đảm bảo *giả* — các team ngừng xây các kiểm soát phía server vì client "đã kiểm tra rồi". Lập trường mạnh nhất là runtime nên enforce tính đúng đắn một cách quyết liệt trong khi nói rõ rằng nó không enforce gì chống lại một kẻ địch đang cầm thiết bị.

### Principal Engineer

**H: Android chọn một managed runtime với các process theo-từng-app fork từ một template được preload. Hãy đánh giá quyết định đó sau hai mươi năm.** Một câu trả lời mạnh bao gồm: managed runtime mua được sự độc lập kiến trúc, memory safety cho code app và một mô hình bảo mật đồng nhất, với cái giá về thời gian khởi động và bộ nhớ mà mô hình fork của Zygote sau đó phần lớn trả lại. Nó cũng đặt security boundary ở *process* thay vì *runtime*, điều này sạch sẽ hơn về mặt kiến trúc so với một sandbox mức-ngôn-ngữ và đã già đi tốt hơn nhiều so với các cách tiếp cận cố sandbox bên trong một runtime dùng chung. Các điểm yếu còn lại là hệ quả của chính các quyết định đó — bố cục không gian địa chỉ dùng chung do forking, và một runtime in-process mà app có thể lật đổ hoàn toàn. Toàn ngành đã hội tụ về hình dạng này, và vấn đề khó thực sự còn lại — tin tưởng một client mà bạn không kiểm soát — không phải là thứ mà bất kỳ thiết kế runtime nào có thể giải quyết.

---

## 11. Các lỗi thường gặp (Common Mistakes)

### Lỗi của nhà phát triển

- Nạp DEX từ external storage, hoặc qua một kênh không có bảo vệ toàn vẹn.
- Verify code đã nạp bằng một hash đã lưu thay vì một chữ ký với một public key được pin.
- Coi các hạn chế `private`, `internal` hoặc hidden-API như các kiểm soát bảo mật.
- Tin rằng verifier sandbox hóa app.
- Giữ secret trong `String`, vốn immutable và có thể bị intern.
- Ship `android:debuggable="true"`, cái này bật `run-as` và JDWP.
- Để nguyên `android:vmSafeMode="true"` sau khi lỗi mà nó dùng để vòng tránh đã được sửa.

### Lỗi của pentester

- **Chẩn đoán một vấn đề ClassLoader thành anti-hooking.** Lỗi phổ biến nhất khi gặp các app bị pack.
- Attach bằng `-n` thay vì spawn bằng `-f`, bỏ lỡ mọi thứ trong `attachBaseContext`.
- Báo cáo "app dùng reflection" như một finding. Reflection là một kỹ thuật; finding là cái mà nó với tới.
- Báo cáo một kiểm soát in-process bị bypass như chính lỗ hổng thay vì như một điều kiện tiên quyết.
- Chỉ phân tích DEX của APK và bỏ lỡ hoàn toàn code được nạp động.
- Giả định rằng một class được nêu tên trong manifest tồn tại trong `classes.dex` — với một packer thì thường là không.

### Lỗi của reverse engineer

- Đọc class `Application` stub và kết luận app tầm thường.
- Không kiểm tra `<application android:name>` đầu tiên.
- Cố phân giải tĩnh một lời gọi reflective mà tên class được tính lúc runtime, thay vì hook và đọc nó.
- Bỏ lỡ việc `DelegateLastClassLoader` đảo ngược delegation, nên một class trông-như-framework có thể đến từ app.

---

## 12. Lab thực hành (Hands-on Labs)

Tài liệu đầy đủ trong thư mục `labs/`.

| Lab | Mục tiêu | Độ khó |
| --- | --- | --- |
| Lab 01 — Observing the runtime | Quan sát các chế độ thực thi, trạng thái biên dịch và GC trên một thiết bị sống chỉ dùng ADB | Beginner |
| Lab 02 — ClassLoader archaeology | Lập bản đồ phân cấp loader đầy đủ của một app và định vị một class mà `Java.use` không tìm được | Intermediate |
| Lab 03 — Dynamic DEX loading and hooking | Xây một app nạp DEX lúc runtime, rồi bắt DEX đó từ bên ngoài | Advanced |
| Lab 04 — CTF: The vanishing class | Khôi phục một flag từ một class chỉ tồn tại trong bộ nhớ | Advanced |

---

## 13. Tóm tắt (Summary)

### Các điểm chính

- Một runtime tồn tại để một APK chạy trên mọi kiến trúc, và để các app không tự làm quản lý bộ nhớ bằng tay. Đó là một quyết định kỹ thuật có hệ quả bảo mật, không phải một tính năng bảo mật.
- Android chọn bytecode **kiểu register** và **các process theo-từng-app fork từ Zygote** — vì tốc độ khởi động và chia sẻ bộ nhớ, với cái giá là một bố cục không gian địa chỉ dùng chung cho tới khi reboot.
- Runtime enforce **tính đúng đắn (correctness)**: type safety, bounds check, khả kiến, quy tắc hidden-API. Tất cả in-process, do đó tất cả gỡ bỏ được in-process.
- **Kernel** enforce các ranh giới thật: cô lập UID, seccomp, DAC và SELinux — cộng các kiểm tra quyền trong `system_server` chống lại UID gọi.
- **Parent delegation** bảo vệ các platform class khỏi shadowing và không gì khác; `DelegateLastClassLoader` đảo ngược nó.
- **Nạp code động** là kỹ thuật runtime quan trọng nhất cần nhận ra, vừa là bề mặt tấn công vừa là chướng ngại cho phân tích tĩnh.
- Một class nhìn thấy được trong JADX nhưng vô hình với `Java.use()` là một **vấn đề ClassLoader**, không phải một sự bảo vệ.
- Packer chạy trong `Application.attachBaseContext()`, nên hãy **spawn, đừng attach**.
- Nạp DEX từ shared storage hoặc không có xác minh chữ ký là thực thi mã tùy ý trong ngữ cảnh của app.

### Sơ đồ tư duy (Mind map)

Phiên bản đầy đủ trong `mindmap.md`. Rút gọn:

```mermaid
mindmap
  root((Android Runtime))
    Why it exists
      one APK many architectures
      no hand rolled memory management
      register machine chosen for ARM
    Process model
      Zygote preloads then forks
      copy on write sharing
      shared layout weakens ASLR
      ActivityThread main is the entry
    Execution
      interpret then JIT then AOT
      profile guided
      state changes over time
      detail lives in chapter 13
    Class loading
      BootClassLoader
      PathClassLoader for the APK
      DexClassLoader from a file
      InMemoryDexClassLoader from a buffer
      DelegateLastClassLoader inverts order
      delegation protects platform classes only
    What is enforced
      verifier gives type safety not containment
      private is not access control
      hidden API is in process
      kernel gives the real boundaries
    Attack surface
      dynamic code loading
      reflection hiding calls
      Runtime exec for root checks
      heap inspection for secrets
    Tradecraft
      spawn do not attach
      enumerate class loaders
      hook the loader constructors
      force verify to make hooks land
```

### Cheat sheet (bản rút gọn)

Phiên bản đầy đủ trong `cheatsheet.md`. Rút gọn:

| Nhu cầu | Hành động |
| --- | --- |
| Class không tìm được bởi `Java.use` | `Java.enumerateClassLoaders`, rồi đặt `Java.classFactory.loader` |
| Bắt payload của một packer | `frida -U -f <pkg>` với một hook lên ClassLoader-constructor |
| Xem reflection với tới cái gì | Hook `Class.forName`, `getMethod`, `Method.invoke` |
| Làm cho hook đáp đất đáng tin cậy | `cmd package compile -m verify -f <pkg>` |
| Tìm nạp động một cách tĩnh | `grep -rn "DexClassLoader\|InMemoryDexClassLoader"` |
| Nhận diện một packer | `classes.dex` nhỏ xíu • asset entropy-cao lớn + `<application android:name>` khó hiểu |
| Nới lỏng enforcement hidden-API | `settings put global hidden_api_policy 1` |

### Ôn tập nhanh

- Nêu ba thứ mà runtime enforce *không phải* là security boundary, và nói ai enforce các ranh giới thật.
- Parent delegation bảo vệ cái gì, và cái gì đảo ngược nó?
- Vì sao bạn phải spawn thay vì attach đối với một app bị pack?
- Stub giải mã của một packer chạy ở đâu, và vì sao ở đó?
- Điều gì khiến việc nạp DEX từ `/sdcard` là một finding mức High?
- Mục tiêu hook của bạn nhìn thấy được trong JADX nhưng `Java.use` ném exception. Nguyên nhân là gì?
- Vì sao forking từ Zygote làm yếu ASLR?

---

## 14. Tài liệu tham khảo (References)

### Mã nguồn AOSP

- `libcore/ojluni/src/main/java/java/lang/ClassLoader.java` — parent delegation
- `libcore/dalvik/src/main/java/dalvik/system/BaseDexClassLoader.java`
- `libcore/dalvik/src/main/java/dalvik/system/DexPathList.java`
- `libcore/dalvik/src/main/java/dalvik/system/InMemoryDexClassLoader.java`
- `art/runtime/native/dalvik_system_DexFile.cc`
- `art/runtime/class_linker.cc`
- `art/runtime/hidden_api.cc`
- `art/runtime/verifier/method_verifier.cc`
- `frameworks/base/core/java/android/app/LoadedApk.java`
- `frameworks/base/core/java/android/app/ActivityThread.java`
- Android Code Search — [https://cs.android.com/](https://cs.android.com/)

### Tài liệu chính thức

- ART and Dalvik — [https://source.android.com/docs/core/runtime](https://source.android.com/docs/core/runtime)
- Restrictions on non-SDK interfaces — [https://developer.android.com/guide/app-compatibility/restrictions-non-sdk-interfaces](https://developer.android.com/guide/app-compatibility/restrictions-non-sdk-interfaces)
- Configuring ART — [https://source.android.com/docs/core/runtime/configure](https://source.android.com/docs/core/runtime/configure)
- ART Mainline module — [https://source.android.com/docs/core/ota/modular-system/art](https://source.android.com/docs/core/ota/modular-system/art)
- Google Play device and network abuse policy (downloading executable code) — [https://support.google.com/googleplay/android-developer/answer/9888379?hl=en](https://support.google.com/googleplay/android-developer/answer/9888379?hl=en)

### OWASP

- MASVS-CODE — code quality và dynamic code loading — [https://mas.owasp.org/MASVS/](https://mas.owasp.org/MASVS/)
- MASVS-RESILIENCE — anti-tampering và anti-hooking
- MASTG — [https://mas.owasp.org/MASTG/](https://mas.owasp.org/MASTG/)

### Các chương liên quan

- 12-DEX-Internals — định dạng byte mà runtime này tiêu thụ
- 13-ART — phần triển khai: OAT, VDEX, `ArtMethod`, GC, entry point
- 14-Dalvik — tiền thân, và tài liệu tham khảo Smali
- 09-Android-App-Internals — tạo process và danh tính app
- 21-App-Sandbox — các ranh giới mà runtime *không* cung cấp
- 40-Obfuscation — packer và phương pháp luận unpacking
- 53-Frida — instrumentation mà các kỹ thuật này dựa vào
- 65-Hooking — hooking xuyên qua tầng managed và native
- 81-Android-Runtime-Internals — chương capstone nâng cao về runtime và injection, mở rộng tài liệu về zygote, class-loader và `ArtMethod` của chương này

---

## 📄 Cheat Sheet

# 11 — Android Runtime · Cheat Sheet

In ra được. Không văn xuôi. Xem phần README (chương này) để biết vì sao mỗi cái hoạt động. Chi tiết triển khai (OAT, VDEX, `ArtMethod`, GC) ở trong 13-ART.

### Hai lệnh gỡ bí cho bạn nhiều nhất

```bash
# 1. Class thấy trong JADX nhưng Java.use() ném exception? Đó là vấn đề ClassLoader.
#    (Frida REPL — xem snippet dưới mục "Class loading" bên dưới)

# 2. Hook cài được nhưng không bao giờ kích hoạt? Ép interpreter.
adb shell cmd package compile -m verify -f <pkg>
adb shell am force-stop <pkg>
```

### Runtime enforce cái gì — và KHÔNG enforce cái gì

| Thuộc tính | Được enforce bởi | Security boundary? |
| --- | --- | --- |
| Type safety của managed code | Bytecode verifier | chỉ tính đúng đắn |
| Kiểm tra bounds mảng | Runtime | chỉ tính đúng đắn |
| `private` / `internal` | Chỉ trình biên dịch | reflection bỏ qua nó |
| Hạn chế Hidden API | ART, in-process | bypass in-process |
| Shadowing class | ClassLoader delegation | chỉ các platform class |
| Cô lập bộ nhớ | **Kernel** (UID, page tables) |  |
| Hạn chế syscall | **Kernel** (seccomp-bpf) |  |
| Truy cập file giữa các app | **Kernel** DAC + **SELinux** MAC |  |
| Kiểm tra quyền | **system\_server**, so với UID gọi |  |

> Runtime thực thi ý định của app; kernel ràng buộc tầm với của app.

### Class loading

**Phân cấp**

```javascript
BootClassLoader                    framework: java.*, android.*
  └── PathClassLoader              the app's own APK + splits
        └── DexClassLoader         DEX from an arbitrary file path
        └── InMemoryDexClassLoader DEX from a ByteBuffer — no file on disk
        └── DelegateLastClassLoader INVERTS delegation (self before parent)
```

**Parent delegation**

```java
loadClass(name):
  1. findLoadedClass(name)      already loaded by me?
  2. parent.loadClass(name)     ask parent FIRST
  3. findClass(name)            only now search my own DexPathList
```

Bảo vệ các platform class khỏi shadowing. Không bảo vệ gì về các class của chính app.

**Tìm một class trong bất kỳ loader nào (Frida)**

```javascript
Java.perform(function () {
    Java.enumerateClassLoaders({
        onMatch: function (loader) {
            try {
                loader.loadClass("com.example.hidden.Payload");
                console.log("[+] found in " + loader);
                Java.classFactory.loader = loader;   // switch context
            } catch (e) {}
        },
        onComplete: function () {}
    });
});
```

**Liệt kê mọi loader**

```javascript
Java.perform(function () {
    Java.enumerateClassLoaders({
        onMatch: function (l) { console.log(l); },
        onComplete: function () {}
    });
});
```

### Nạp code động

| Class | Nguồn DEX | Để lại file? |
| --- | --- | --- |
| `PathClassLoader` | APK trên đĩa | không áp dụng |
| `DexClassLoader` | đường dẫn file tùy ý | có |
| `InMemoryDexClassLoader` | `ByteBuffer` | **không** |
| `DexFile` (legacy) | đường dẫn file | có |

**Phát hiện tĩnh**

```bash
grep -rn "DexClassLoader\|InMemoryDexClassLoader\|PathClassLoader\|DexFile" out/sources/
grep -rn "getExternalFilesDir\|getExternalStorageDirectory\|/sdcard" out/sources/
# SỰ GIAO NHAU LÀ FINDING
```

**Bắt động**

```bash
frida -U -f <pkg> -l examples/hook-classloaders.js     # SPAWN, không bao giờ attach
# phiên bản gia cố với memory sweep:
frida -U -f <pkg> -l ../13-ART/scripts/dump-loaded-dex.js
```

**Mức nghiêm trọng**

| Tình huống | Mức nghiêm trọng |
| --- | --- |
| DEX trên shared storage, hoặc fetch không có toàn vẹn | **High** — RCE trong ngữ cảnh của app |
| DEX app-private nhưng chưa verify | Medium — cần root hoặc một write primitive |
| DEX app-private **và** verify chữ ký với key được pin | Informational — thiết kế đúng |

Một **hash** đã lưu là không đủ. Ai có thể thay DEX thì có thể thay hash. Hãy verify một **chữ ký** với một public key được pin trong app.

### Reflection

**Truy vết nó (Frida)**

```javascript
Java.perform(function () {
    var C = Java.use("java.lang.Class");
    C.forName.overload("java.lang.String").implementation = function (n) {
        console.log("[forName] " + n); return this.forName(n);
    };
    C.getMethod.overload("java.lang.String", "[Ljava.lang.Class;")
     .implementation = function (n, p) {
        console.log("[getMethod] " + this.getName() + "." + n);
        return this.getMethod(n, p);
    };
    var M = Java.use("java.lang.reflect.Method");
    M.invoke.overload("java.lang.Object", "[Ljava.lang.Object;")
     .implementation = function (t, a) {
        console.log("[invoke] " + this.getDeclaringClass().getName() + "." + this.getName());
        return this.invoke(t, a);
    };
});
```

Reflection là một **kỹ thuật**, không phải một finding. Finding là cái mà nó với tới.

### Runtime.exec

```javascript
Java.perform(function () {
    var R = Java.use("java.lang.Runtime");
    R.exec.overload("java.lang.String").implementation = function (c) {
        console.log("[exec] " + c); return this.exec(c);
    };
    R.exec.overload("[Ljava.lang.String;").implementation = function (c) {
        console.log("[exec] " + c.join(" ")); return this.exec(c);
    };
});
```

Hầu hết các lần trúng = root detection (`which su`, `su -c id`). Xem chương 37 — Root Detection.

### Hidden API

| Danh sách | Hành vi |
| --- | --- |
| SDK | được phép |
| Blocklist | bị từ chối, ném exception |
| `max-target-*` | chỉ được phép nếu `targetSdk` ≤ mức được nêu |
| Unsupported (greylist) | được phép, ghi log một cảnh báo |

```bash
adb shell settings put global hidden_api_policy 1   # 0=enforce 1=cho phép tất cả 2=cảnh báo
```

Enforcement là in-process, điều khiển bởi các bit trong `access_flags_` của member. In-process = bypass được.

### Các thuộc tính manifest thay đổi hành vi runtime

| Thuộc tính | Tác dụng |
| --- | --- |
| `android:name` trên `<application>` | **Kiểm tra cái này đầu tiên.** Class khó hiểu = có khả năng là stub packer |
| `android:vmSafeMode="true"` | Tắt tối ưu JIT + AOT; tất cả bị thông dịch |
| `android:debuggable="true"` | JDWP, CheckJNI, ép thông dịch |
| `android:largeHeap="true"` | Nâng trần heap |
| `android:extractNativeLibs="false"` | `.so` map từ APK, không giải nén ra |

### Nhận diện packer

| Tín hiệu | Ý nghĩa |
| --- | --- |
| `classes.dex` \< 100 KB trong một APK lớn | Chỉ là stub loader |
| File entropy-cao nhiều-MB trong `assets/` | Payload đã mã hóa |
| `<application android:name>` là một class khó hiểu | Điểm vào của packer |
| `.so` được nạp trong `attachBaseContext` | Giải mã native |
| `apktool` thất bại nhưng app cài được | Anti-decompilation |

```bash
unzip -o app.apk -d /tmp/apk >/dev/null
find /tmp/apk/assets -type f -size +100k -exec sh -c \
  'printf "%-50s " "$1"; ent "$1" 2>/dev/null | head -1' _ {} \;
```

### Các chế độ thực thi (tóm tắt — chi tiết ở chương 13)

```javascript
interpreted ──hotness──▶ JIT compiled ──┐
     ▲                                   │ deoptimization
     └───────────────────────────────────┘
AOT compiled ──deoptimization──▶ interpreted
```

```bash
adb shell dumpsys package dexopt | grep -A5 "<pkg>"
adb shell cmd package compile -m verify -f <pkg>   # → interpreter (tốt nhất cho hook)
adb shell cmd package compile -m speed  -f <pkg>   # → full AOT + inlining
adb shell cmd package compile --reset <pkg>
```

### Chẩn đoán (Diagnostics)

| Nhu cầu | Lệnh |
| --- | --- |
| Sự kiện runtime, GC, verification | `adb logcat -s art` |
| Managed vs native heap | `adb shell dumpsys meminfo <pkg>` |
| Heap dump | `adb shell am dumpheap <pid> /data/local/tmp/h.hprof` |
| Chuyển hprof cho MAT | `hprof-conv h.hprof h-std.hprof` |
| Theo dõi DEX đang được map | `strace -f -e trace=openat,mmap -p <pid>` |
| Chuỗi loader từ bên trong app | xem `examples/ClassLoaderInspector.java` |

### Các script của chương

| Script | Dùng để |
| --- | --- |
| `scripts/runtime-recon.js` | Liệt kê loader, class, trạng thái runtime |
| `scripts/find-dynamic-loading.py` | Đối chiếu chéo nạp động với external storage |
| `scripts/dexopt-inspect.sh` | Báo cáo và thay đổi trạng thái biên dịch |
| `examples/hook-classloaders.js` | Bắt DEX được nạp động |

### Quy tắc (Rules)

1. **Spawn (****`-f`****), không bao giờ attach (****`-n`****)**, đối với bất cứ thứ gì có thể bị pack.
2. Kiểm tra `<application android:name>` trước bất kỳ thứ gì khác.
3. `ClassNotFoundException` trong Frida = vấn đề ClassLoader, **không phải** anti-hooking.
4. Reflection là một kỹ thuật; finding là cái mà nó với tới.
5. Một kiểm soát in-process bị bypass là một điều kiện tiên quyết, không phải lỗ hổng.
6. Chỉ phân tích DEX của APK sẽ bỏ lỡ hoàn toàn code được nạp động.
7. Verifier không phải một sandbox. `private` không phải kiểm soát truy cập.
8. Các ranh giới thật cần một UID khác ở phía bên kia.

> Thêm nội dung của chương này trên GitHub (cheatsheet, faq, mindmap, labs, references, code examples): [https://github.com/FlyPhantomFly/android-security-handbook/tree/main/11-Android-Runtime](https://github.com/FlyPhantomFly/android-security-handbook/tree/main/11-Android-Runtime)
