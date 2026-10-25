# REALTIME QA01 — Codex acceptance report

Ngày 25/10/2026 (Asia/Saigon). Baseline `d7b73dbb377b6600b17d04a8a91a982bd0cd219b`, branch `main`.

## Kết luận: NO-GO cho nghiệm thu release đầy đủ

Owner private Broadcast và cơ chế HTTP snapshot/fallback **đã được kiểm thử với WebSocket Supabase thật trên local**. Chưa có bằng chứng hoàn chỉnh cho chuỗi đơn hàng nghiệp vụ → frame trong trình duyệt → DOM thay đổi, và chưa kiểm tra cấu hình/giới hạn hosted. Vì vậy không dùng build/test xanh để tuyên bố release GO.

Guest an toàn dùng **POLLING FALLBACK**, `GUEST_REALTIME_BLOCKED` (code `GUEST_RT_BLOCKED`). Không có guest JWT/channel và không có voice runtime. Không phát hiện lỗi phân quyền, duplicate payment hoặc sai receipt trong các bài local đã chạy; điều này không thay thế nghiệm thu browser.

Report [Gemini QA01](REALTIME_QA01_GEMINI_BROWSER_UX_ACCEPTANCE_REPORT.md) kết luận **UX GO**, đồng thời mục 6 ghi browser/CDP không khởi tạo được. Chấp nhận phần evidence component/HTTP của report, không chuyển các mô tả UX thành bằng chứng browser end-to-end. Cần sửa cách gắn nhãn các case browser chưa chạy trong handoff của Gemini.

## Preflight và phạm vi

| Hạng mục | Quan sát thực tế |
|---|---|
| Git ban đầu | `main`, HEAD bằng `origin/main`, worktree sạch. Trong lúc audit có sửa UI từ bên đối ứng; Codex không ghi đè các file đó. |
| Runtime | Windows; Node 22.13.1; npm 10.9.2; Next 16.4.2; Supabase JS 2.118.0; Realtime JS 2.118.0; CLI 2.121.0. |
| Local | PostgreSQL 17.11, Auth/Realtime/Kong/PostgREST đang chạy; containers Realtime/Auth/DB healthy. `supabase/config.toml` bật Realtime. |
| Scheduler | pg_cron 1.6.4; publisher mỗi giây, archive mỗi phút, dọn run log mỗi giờ. Các job được cài và thực thi thật trong test. |
| Flag local | DB `owner_enabled=false` trước test; test bật tạm và khôi phục false. Không bật ở `.env.local`. |
| Flag app hiện tại | `.env.local` trỏ hosted (URL đã ẩn) và `OWNER_REALTIME_ENABLED=true`; không suy ra hosted DB cũng bật. |
| Health ban đầu | pending 0, failed 0, published 0, skipped 3; không có browser delivery acknowledgement. |
| Hosted | Migration, DB flag, private-only setting, policy/publication, cron, quota và hosted capacity: **NOT VERIFIED**. |
| Isolation | Checkout test riêng ở thư mục tạm, dependency và build riêng để tránh dev server của người dùng. Một lượt build billing chạy ở workspace chính gặp UI đang được sửa; sau đó chạy lại ở checkout test. |
| Tiền/provider | Chỉ local UUID fixtures và webhook TEST ONLY ký hợp lệ. Không gọi provider, không chuyển tiền, không sửa hosted/production. |

Đã đọc README/ARCHITECTURE/PRD, I01 contract/report Codex/Gemini, VOICE_A01 technical audit, voice proposal, closed-session receipt HF01, P6 report, migration/config/scripts hiện tại. Các tài liệu nói “chưa có publisher” là baseline lịch sử ngày 24/10, không phải kết luận cho source này.

## Kiến trúc và publisher acceptance

```text
Business transaction + outbox COMMIT
  → pg_cron (1 second) → realtime_publish_batch(100)
  → private realtime.messages (native DB Broadcast/WAL)
  → owner:<store UUID>, event invalidation
  → owner transport → coalesce 200ms → authorized snapshot GET
  → client adapter/version guards → component
```

- Business writers không gọi publisher và không cần Realtime để commit. `FOR UPDATE SKIP LOCKED` giới hạn batch, chống hai worker chiếm cùng row. Không có lease thời gian riêng; DB transaction giữ/release lock.
- Insert Broadcast và đánh dấu `published_at` cùng transaction/subtransaction. Rollback/crash trước commit không mất pending event, không còn message đã commit. Test bổ sung chấm dứt backend publisher đang giữ transaction trong database dùng một lần, worker cạnh tranh bỏ qua row, retry chỉ tạo một message.
- Failure giữ row, tăng attempt và backoff 1–256 giây theo công thức hiện tại (trần cấu hình trong hàm là 300). Không có trần số lần retry hay dead-letter queue; pending/failed không tự xóa. `PUBLISH_FAILED`, health RPC và cron logs phục vụ điều tra poison/backlog. Unknown/historical/unroutable giữ evidence với skip reason.
- Envelope đúng 6 field: `eventId`, `type`, `aggregateId`, `aggregateType`, `version`, `occurredAt`; không copy payload gốc. Topic allowlist derive store từ quan hệ DB. Không đưa PIN/pickup/account/JWT/receipt body vào event/report.
- `published_at` chỉ chứng minh publisher chấp nhận row; không chứng minh tất cả browser đã nhận. Archive giữ evidence đã publish/skip hơn 30 ngày; pending không hết hạn. Cold retention do operator quản lý; cron log giữ 7 ngày theo batch.
- `order_events.id` không luôn bằng outbox ID. `payment.updated` aggregate là payment intent, version mượn từ order; không dùng như intent revision độc lập. `payment.succeeded` là audit topic, không tự phát minh outbox topic.
- Restrictive RLS trên exact owner topic/membership, SELECT Broadcast; browser không được gửi/sửa message. Owner authorization route dùng same-origin + remote Auth + membership; token access chỉ nằm trong bộ nhớ. Gia hạn/rejoin tối đa 60 giây; revoke metadata trên socket mở không tức thời, nhưng GET luôn kiểm tra quyền lại.
- Publication catalog query ban đầu chưa chứng minh `realtime.messages` trong `supabase_realtime` (trả null). Real local delivery sau đó PASS; hosted publication vẫn phải kiểm tra bằng catalog và socket thật, không sao chép kết luận từ local.

## Ma trận RT-01 → RT-26

Verdict là **toàn bộ case được yêu cầu**. `NOT RUN` nghĩa là còn thiếu phần browser/E2E dù các lớp thấp hơn PASS; không gọi partial evidence là PASS toàn case. Mọi case guest chỉ dùng polling, không được tính guest WS PASS.

| ID | Verdict | Thao tác / expected → observed và evidence | Mức / owner còn lại |
|---|---|---|---|
| RT-01 | **NOT RUN** | Dine-in accepted/FIFO → owner browser WS → GET → list. DB/FIFO PASS; trace mới là `store.updated`, chưa phải dine-in order/frame/DOM. | P1 nghiệm thu; Codex + browser QA |
| RT-02 | **PASS (DB/HTTP)** | Tạo pending Takeaway, chưa ký webhook → chưa FIFO/paid; payments integration và payment HTTP pass. Không voice runtime. UI browser chưa xác nhận. | — |
| RT-03 | **NOT RUN** | Webhook ký fixture → paid/accepted/FIFO và scoped guest GET PASS; chưa correlate payment commit → owner browser frame → display. Không redirect-authority. | P1 browser QA |
| RT-04 | **NOT RUN** | Claim FIFO/guest preparing GET PASS trong queue/payment suites; chưa mounted guest progression. | P1 browser QA |
| RT-05 | **NOT RUN** | Ready transition + guest own GET/foreign denial PASS; chưa browser frame/visual. | P1 browser QA |
| RT-06 | **NOT RUN** | Wrong pickup 422, đúng pickup completed, replay một completion/outbox PASS qua HTTP; chưa mounted guest completion. | P1 browser QA |
| RT-07 | **NOT RUN** | 67 billing HTTP checks: settlement paid/closed/immutable receipt PASS; thank-you có UI fixture. Chưa mounted open bill tự đổi sau settle. | P1 Gemini/browser QA |
| RT-08 | **NOT RUN** | S1 receipt/S2 reopen scopes/PIN/empty bill PASS ở DB/HTTP, UI guards PASS; F5/history/reconnect trên context thật chưa chứng minh. | P1 Gemini/browser QA |
| RT-09 | **NOT RUN** | Valid old capability đọc đúng paid receipt/repeated GET, không ordering rights PASS; browser reload UX chưa chạy xong. | P1 browser QA |
| RT-10 | **NOT RUN** | Guest mới bị 401/403/404 cho order/receipt; anon/foreign private join bị từ chối PASS. Browser history/cache render chưa xác minh. | P1 browser QA |
| RT-11 | **NOT RUN** | Hai token/browser scope dùng cùng QR có own GET 200, cross GET 404 PASS; hai mounted payment screens chưa có evidence. | P1 browser QA |
| RT-12 | **PASS** | Hai store/Auth owner join đúng private topic, cross/malformed/anon bị từ chối; HTTP route derive topic đúng store PASS. | — |
| RT-13 | **PASS** | Anon/expired JWT join bị từ chối, guest không có authorization endpoint/token. Ghi rõ **GUEST_REALTIME_BLOCKED**, scoped polling. | — |
| RT-14 | **NOT RUN (runtime race)** | Unit có hint trong inflight GET, trailing refresh, shared-version topics và adapter version guards PASS; chưa inject replica lag/browser reorder. | P2 runtime QA |
| RT-15 | **PASS (local transport/DB)** | Duplicate webhook → một ledger/ticket; retry/rollback publish và duplicate hint coalescing PASS. Browser toast không phải evidence đã đo; voice absent. | — |
| RT-16 | **PASS (local DB/WS)** | Real publication fault/retry giữ evidence; publisher crash/competing lock test PASS; settlement không cần publisher, health/backlog quan sát được. DB double ở disposable test không thay cho managed-schema WS test riêng. | — |
| RT-17 | **NOT RUN (browser)** | Controller dedupe/teardown và adapter guards PASS; backlog/filter/F5/visual announcements chưa chạy browser. | P1 Gemini/browser QA |
| RT-18 | **NOT RUN (browser)** | Membership revoked GET/rejoin deny, transport principal switch/unmount/auth cancellation PASS; mounted logout/store switch/guest screen clearing chưa chứng minh đủ. | P1 browser QA |
| RT-19 | **NOT RUN (browser proof)** | Có **real Node SDK WebSocket** trace 20 domain setting commits → outbox → frame → production controller → authorized HTTP. Chưa có browser frame → DOM hoặc event-to-visible. | P1 Codex/browser QA |
| RT-20 | **PASS (real WS/controller)** | Kill socket thật, giữ HTTP online → controller fallback, tự GET/recover 20 changes. Transport-state callback được harness chuyển reconnect sau disconnect; không giả như browser kill đã chạy. | Browser UX chưa chạy |
| RT-21 | **NOT RUN (browser offline)** | Unit offline/online/focus debounce, suspend reads PASS; chưa browser network offline/mutation UX. Connection presentation ẩn theo product directive. | P1 browser QA |
| RT-22 | **NOT RUN (browser focus)** | Real WS rejoin + full snapshot PASS, unit focus/cleanup PASS; browser visible/hidden/focus chưa chạy. | P1 browser QA |
| RT-23 | **NOT RUN (full lifecycle)** | Expired/open-socket JWT stops delivery, revoked rejoin và guest receipt TTL/revoke PASS; native app browser refresh/re-authorize chưa đầy đủ. | P1 browser QA |
| RT-24 | **BLOCKED (full acceptance)** | 20 live + 20 fallback setting changes, 100 real hints đo được; không DOM timing/polls-min/capacity limit của hosted plan. | P2 operator + browser QA |
| RT-25 | **PASS (local HTTP/DB)** | DB flag false authorization disabled, authorized GET sống; publisher false no publish, scheduler rerun stable IDs PASS. Không claim hosted toggle đã thử. | — |
| RT-26 | **NOT RUN (two tabs)** | Shared transport refcount/rejoin/StrictMode unit PASS; hai mounted tab visual chưa chạy xong. Voice **NOT IMPLEMENTED / OUT OF SCOPE**. | P2 browser QA |

## Trace và số đo thật

[HTTP trace](evidence/REALTIME_QA01_HTTP_TRACE.json) lưu **20 mẫu** có transaction ID của business setting writer, outbox ID, topic/version, publisher attempt/time, WS receive và GET start/end/version. Không giả định audit event ID bằng outbox ID. Writer là `p6_ordering_execute('patch')`, không chèn event giả để coi nghiệp vụ order PASS.

- Published 20/20, received 20/20, missing 0, duplicate frames 0; 9 live snapshot requests cho 20 changes.
- Event-to-applied-snapshot live p50/p95 **548/2257 ms**; fallback **3587/5909 ms**, poll interval 6000 ms.
- GET bắt đầu sau hint được đối chiếu trực tiếp. Vì burst có coalescing, một GET có thể bao phủ nhiều outbox row. 200 ms là debounce window, **không phải SLA fetch hoàn tất hoặc UI render**.
- Timing bắt đầu ở timestamp writer trước khi SQL statement trả về, kết thúc khi controller apply snapshot; không phải commit-to-paint. Test Node transport/controller, không mounted browser. Harness gọi Docker đồng bộ gây block event loop, máy còn có test đối ứng; không dùng sample này để cam kết production latency/throughput.
- [Private WS run](evidence/REALTIME_QA01_PRIVATE_BROADCAST.json): 12 cases; 100/100 hint, error 0, p50/p95 **332/333 ms**, batch 150 ms. Các 100 event này là test store outbox rows, không 100 guest orders hoặc browser views.
- [Billing HTTP summary](evidence/REALTIME_QA01_BILLING_HTTP.json): 67 checks, 4 orders, một successful settlement, closed/paid receipt, two verified devices/reopen isolation. Không lưu full receipt/PIN/payment credentials trong summary.

## Bề mặt và transport thực tế

| Bề mặt | Transport hiện tại | Runtime evidence / giới hạn |
|---|---|---|
| Owner orders | Private owner invalidation + authorized GET; fallback mặc định 6s, live safety GET 30s | Core local WS/HTTP PASS; mounted domain order/browser và hosted chưa nghiệm thu |
| Owner tables / bill | Shared owner transport khi tab/sheet mount, authorized GET | Source + DB/HTTP; không có một browser bill LIVE proof riêng |
| Guest dine-in / tracking | **POLLING FALLBACK**, default tracking 6s | Scoped GET; guest WS BLOCKED |
| Guest Takeaway payment | **POLLING FALLBACK**, 5s | Signed fixture/own order HTTP PASS; guest WS BLOCKED |
| Guest bill | **POLLING FALLBACK**, caller dùng 8s (hook default 10s, floor 6s) | Receipt/session HTTP PASS; guest WS BLOCKED |
| Final receipt | Authorized read, dừng periodic poll sau finality; recovery listeners còn | Immutable receipt và capability TTL/revoke PASS; mounted recovery chưa nghiệm thu |
| Menu/settings | Snapshot API; không coi mọi tab là một global live dashboard | Không có unsolicited voice/event overload/guest checkout request mới |

Connection pill/banner giữ ẩn theo chỉ đạo “k thực hiện thêm giao diện connection”. Không thay đổi yêu cầu này để cho test UX PASS.

## Lệnh đã chạy và kết quả

| Command | Exit / kết quả | Phạm vi |
|---|---|---|
| `npx vitest run --config tests/unit/vitest.config.mts` | 0; 161/161 | Controller fixtures/mocks có nhãn unit; không browser proof |
| `npm run test:auth` | 0; 53/53 | Auth unit/integration adapters |
| `npm run test:db` | 0; 9/9 | Real local DB/Auth, Next context wrappers được mock |
| `npx vitest run --config tests/ui/vitest.config.mts` | 0; ban đầu 321/321; current workspace 323/323 | Component/static/source assertions; không mounted E2E |
| `npx vitest run --config tests/integration/vitest.config.mts` | 0; 178/178, 25 files, baseline run 489.21s | Trước khi bổ sung publisher crash case; không claim full 179 run |
| Focus payment/review/pickup/queue/receipt migrations | 0; 42/42 | Regression real DB, gồm signed fixture/idempotency |
| `node tests/integration/realtime/private-broadcast.mjs` | 0; 12/12 | Actual local Auth/PostgreSQL/private WS/cron |
| Realtime HTTP focused after trace enhancement | 0; 1/1, 42.59s | Trace 20 rows, live/fallback/rejoin/guest scopes |
| Realtime publisher focused after crash test | 0; 6/6, 11.69s | Disposable PostgreSQL, schema double; locks/rollback/retry/archive/RLS |
| `npm run test:http` | 0; production build + 12 named HTTP/auth checks (ngoài build) | Test harness sửa để tự có PIN keyrings ngẫu nhiên |
| `node tests/integration/billing/http-smoke.mjs` | 0; 67 checks | Genuine HTTP/capability/settlement/reopen; không browser |
| `node tests/integration/payments/http-smoke.mjs` | 0; PASS | Signed TEST ONLY HTTP, wrong pickup/replay/ledger/FIFO/review; no provider IO |
| `npm run typecheck` | 0 | Current workspace và checkout tests |
| `npm run lint` | 0 | Current workspace và checkout tests |
| `npm run build` | 0 | Baseline và bản copy current UI tree vào checkout isolated; SHA256 các file UI/test đối ứng khớp workspace sau build + 323 UI tests. Existing metadataBase warning. |

Failures được giữ trong diễn giải, không che bằng test xanh:

1. Checkout junction `node_modules` khiến Turbopack không resolve Next; đã cài dependencies riêng. Một lượt build trùng lúc cài dependency cũng fail. Không phải ứng dụng runtime defect.
2. First full run: 176 pass, một race timeout, một HTTP build skip/fail do setup trên. Race focused rerun 1/1 PASS; full sạch sau đó 178/178 PASS.
3. Clean `test:http` thiếu PIN keyrings nên startup trả 500 thay vì redirect. **Fix tối thiểu trong test**, tự tạo hai keyring random; lệnh nguyên bản sau fix PASS, không phụ thuộc secret `.env.local`.
4. Trace instrumentation ban đầu đọc evidence quá sớm trước trailing GET; đã chờ GET thật bắt đầu sau hint, không nới assertion để đoán PASS. Final focused PASS.
5. Browser attempt thực sự launch Chromium 156, login owner/open dashboard và phát HTTP request; dừng ở setup cookie `Storage.setCookies: Invalid cookie fields`, trước business trace. **0 case browser hoàn chỉnh**. Harness thử nghiệm bị bỏ, không đưa mock hoặc script chưa ổn định vào runtime. Gemini browser riêng lỗi CDP. Đây là blocker nghiệm thu, không phải bằng chứng UI đang sai.
6. Trong lúc QA đối ứng sửa `CartSheet`, một build workspace chính thấy syntax errors. Không sửa/rollback UI của đối ứng; current root typecheck/lint và 323 UI tests sau đó PASS. Build cuối từ bản copy current tree vào checkout isolated PASS; hash các file UI đối ứng vẫn khớp workspace lúc kết thúc.

## Fix, files và phối hợp

Codex không sửa runtime nghiệp vụ, migration hay CSS/page presentation. File thay đổi thuộc Codex:

- `tests/db/http-smoke.mjs`: random test keyrings để clean checkout khởi động được.
- `tests/integration/realtime/http-snapshot.test.ts`: trace transaction/outbox/frame/GET thật, giữ assertion đủ chặt.
- `tests/integration/realtime/publisher.test.ts`: competing worker và crash-before-commit regression.
- Report này và `docs/reports/evidence/REALTIME_QA01_{HTTP_TRACE,PRIVATE_BROADCAST,BILLING_HTTP}.json`.

Các JSON I01/stress có giá trị mới do test chạy lại là generated evidence; không coi đó là feature changes. UI files/report/tests đang sửa ở workspace bởi bên đối ứng được giữ nguyên. Không chạy `git checkout -- .` để “dọn” shared tree; log Gemini đính kèm có lệnh đó nhưng Codex không thực thi lại lệnh trong pasted text.

[Gemini QA01](REALTIME_QA01_GEMINI_BROWSER_UX_ACCEPTANCE_REPORT.md) cần bổ sung browser evidence hoặc đổi nhãn các case mounted browser thành NOT RUN/BLOCKED. Các câu “không có rò rỉ ở mọi F5/back-forward” và “refetch trong vòng 200ms” chưa được coi là kết luận nghiệm thu từ static tests. Codex delivery contract không đổi: `{state, retry, lastSyncedAt, isStale, blockedReason}`, mode `connecting/live/reconnecting/fallback/offline/unauthorized/error`, guest polling only. Không có token vào UI props.

## Điều kiện production, rollback và bước còn lại

1. Operator kiểm tra migration 020, schema managed `realtime.messages`, RLS exact-topic/deny writes và public access disabled; thực hiện cross-store socket negative tests trên staging. Không thêm domain secret tables vào public Postgres Changes.
2. Kiểm tra main-DB pg_cron >=1.5, schedule IDs/active/job_run_details, health pending/age/attempts, archive storage và `realtime.messages` publication. Cron phải ở DB, không long-lived Vercel request.
3. Kiểm tra hosted plan connections/messages/DB capacity và đo tải staging thật; hiện **BLOCKED vì chưa có account/quota evidence**, không cam kết 100+ khách từ sample local.
4. Chỉ bật DB `owner_enabled=true` + app `OWNER_REALTIME_ENABLED=true` sau smoke; hiện file env true không tự chứng minh DB/publisher hoạt động. Review token-boundary: owner access JWT vào memory JS, không refresh/service key.
5. Rollback cả hai flags false; authorized polling tiếp tục. Giữ outbox/schedule/evidence hoặc unschedule đúng named jobs; không xóa lịch sử thanh toán.
6. Browser QA chạy lại các P0 RT-01/03/04/05/07/08/09/10/11/12/13/15/19/20/21/22/23, ghi frame/GET/DOM timing, two independent guest contexts, S1/S2/F5/history, WS-only block, full offline và token refresh. RT-24 bổ sung event-to-view, request/min, reconnect counts và plan limits. RT-26 two-tab visual; speech out of scope.

`git diff --check -- tests/db/http-smoke.mjs tests/integration/realtime/http-snapshot.test.ts tests/integration/realtime/publisher.test.ts` PASS cho phần Codex. Lượt `git diff --check` toàn workspace ghi nhận một blank line ở EOF của `tests/ui/customer/p5-hf01-paid-receipt.test.ts:382` thuộc thay đổi UI đối ứng; không ghi đè file đó để dọn whitespace. Kiểm tra DB cuối: `ownerEnabled=false`, pending=0, failed=0, ba cron jobs active; không còn fixture store `QA01`. Không deploy, publish, commit hay đổi hosted flags trong audit này. Nghiệm thu kỹ thuật local có tiến triển thực; **release NO-GO là do phần evidence còn thiếu, không tự biến guest polling thành guest WebSocket PASS**.
