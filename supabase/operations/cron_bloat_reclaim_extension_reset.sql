-- =============================================================================
-- SCRIPT 2 (DỰ PHÒNG — CHỈ DÙNG KHI SCRIPT 1 KHÔNG THU NHỎ ĐƯỢC FILE VẬT LÝ)
-- =============================================================================
-- CẢNH BÁO QUAN TRỌNG:
--   - KHÔNG tự ý chạy toàn bộ file này cùng lúc trên Production!
--   - CHỈ dùng khi bạn ĐÃ chạy Script 1 (cron_bloat_diagnostics_and_safe_cleanup.sql),
--     ĐÃ sao lưu toàn bộ danh sách cron.job, nhưng total_run_details_size vẫn còn
--     hàng trăm MB (do quyền role postgres trên Supabase không thể VACUUM FULL
--     bảng cron.job_run_details thuộc sở hữu supabase_admin).
--   - Mọi bảng dữ liệu nghiệp vụ trong schema public (orders, outbox_events,
--     table_sessions, payments...) KHÔNG bị ảnh hưởng.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- BƯỚC 1 (BẮT BUỘC): XÁC MINH LẠI KHÔNG CÓ DEPENDENCY & SAO LƯU CRON.JOB
-- -----------------------------------------------------------------------------
-- 1.1. Phải trả về 0 dòng (không có object nghiệp vụ nào phụ thuộc pg_cron)
select
  d.deptype,
  pg_describe_object(d.classid, d.objid, d.objsubid) as dependent_object
from pg_depend d
join pg_extension e on e.oid = d.refobjid
where e.extname = 'pg_cron'
  and d.deptype <> 'e';

-- 1.2. Xem lại danh sách toàn bộ cron job hiện có (lưu lại nếu có job ngoài dự án)
select jobid, jobname, schedule, command, active
from cron.job
order by jobid;


-- -----------------------------------------------------------------------------
-- BƯỚC 2 (ƯU TIÊN THỬ TRƯỚC — KHÔNG CẦN DROP EXTENSION):
-- Thử TRUNCATE cron.job_run_details. Nếu role hiện tại được cấp quyền TRUNCATE,
-- lệnh này thu hồi NGAY LẬP TỨC toàn bộ ~446 MB mà không đụng tới extension pg_cron!
-- Bôi đen riêng dòng dưới đây để thử:
-- -----------------------------------------------------------------------------
TRUNCATE TABLE cron.job_run_details;

-- Kiểm tra dung lượng ngay sau TRUNCATE:
select
  pg_size_pretty(pg_database_size(current_database())) as total_database_size,
  pg_size_pretty(pg_total_relation_size('cron.job_run_details')) as total_run_details_size,
  (select count(*) from cron.job_run_details) as total_rows;


-- -----------------------------------------------------------------------------
-- BƯỚC 3 (PHƯƠNG ÁN CUỐI — CHỈ CHẠY NẾU BƯỚC 2 BÁO "permission denied / must be owner")
-- Reset sạch extension pg_cron (KHÔNG dùng CASCADE để Postgres tự chặn nếu có dependency).
-- Thời gian gián đoạn cron dự phòng: chỉ ~1-2 giây; Realtime qua HTTP API vẫn chạy bình thường.
-- -----------------------------------------------------------------------------
-- [BỎ COMMENT CÁC DÒNG DƯỚI ĐÂY KHI BẠN CHẮC CHẮN ĐÃ SAO LƯU CRON.JOB VÀ MUỐN THỰC THI]

/*
-- 3.1. Gỡ lịch tất cả job đang tồn tại trước khi drop extension
select cron.unschedule(jobid) from cron.job;

-- 3.2. Gỡ và cài lại extension pg_cron (KHÔNG dùng CASCADE để đảm bảo an toàn tuyệt đối)
drop extension if exists pg_cron;
create extension if not exists pg_cron;

-- 3.3. Khôi phục lại đúng cấu hình cron chuẩn (1 phút/lần + tự dọn log mỗi giờ giữ 24h)
select cron.schedule(
  'pv-realtime-outbox-sweep',
  '* * * * *',
  $job$select public.realtime_publish_batch(250);$job$
);

select cron.schedule(
  'pv-cron-runlog-cleanup',
  '15 * * * *',
  $job$
    delete from cron.job_run_details
    where runid in (
      select r.runid
      from cron.job_run_details r
      where r.end_time < clock_timestamp() - interval '24 hours'
      order by r.runid
      limit 10000
    );
  $job$
);

-- (Tùy chọn) Nếu trước đó bạn có bật job dọn outbox > 30 ngày vào archive:
-- select cron.schedule('qr-realtime-archive', '* * * * *', $job$select public.realtime_archive_batch(1000);$job$);
-- Nếu có bất kỳ cron job tùy chỉnh nào khác trong bản sao lưu Bước 1.2, hãy khôi phục lại tại đây.
*/


-- -----------------------------------------------------------------------------
-- BƯỚC 4: KIỂM TRA HẬU KIỂM (SAU BƯỚC 2 HOẶC BƯỚC 3)
-- -----------------------------------------------------------------------------
select
  pg_size_pretty(pg_database_size(current_database())) as total_database_size,
  pg_size_pretty(pg_total_relation_size('cron.job_run_details')) as total_run_details_size,
  (select count(*) from cron.job_run_details) as total_rows;

select jobid, jobname, schedule, active, command
from cron.job
order by jobid;

-- Xác nhận Realtime & dữ liệu nghiệp vụ hoạt động bình thường
select public.realtime_delivery_health() as realtime_health;
select
  (select count(*) from public.stores) as stores_count,
  (select count(*) from public.orders) as orders_count,
  (select count(*) from public.table_sessions) as sessions_count,
  (select count(*) from public.outbox_events) as outbox_count;
