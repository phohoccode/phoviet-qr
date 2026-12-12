-- =============================================================================
-- SCRIPT 1 (ƯU TIÊN — AN TOÀN): CHẨN ĐOÁN, SAO LƯU & DỌN DẸP cron.job_run_details
-- =============================================================================
-- Mục đích:
--   1. Kiểm tra quyền hạn, dependency của pg_cron và sao lưu cấu hình cron hiện tại.
--   2. Giảm lịch quét outbox xuống 1 phút/lần (* * * * *) và bật job tự dọn log mỗi giờ (giữ 24h).
--   3. Xóa dữ liệu cron.job_run_details cũ hơn 24 giờ theo từng lô (batch) để không khóa bảng.
--   4. Chạy VACUUM (không dùng DROP EXTENSION) để thu hồi không gian trống.
--
-- Lưu ý:
--   - KHÔNG chạm vào bất kỳ bảng dữ liệu nghiệp vụ nào trong schema public.
--   - Chạy TỪNG PHẦN (bôi đen từng block) trong Supabase Dashboard -> SQL Editor.
--   - Riêng lệnh VACUUM ở Phần 4 BẮT BUỘC chạy độc lập (không bọc trong BEGIN/COMMIT).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PHẦN 1 (READ-ONLY): KIỂM TRA QUYỀN HẠN, DEPENDENCY, SAO LƯU & DUNG LƯỢNG
-- Chạy phần này trước và lưu lại kết quả "Sao lưu cấu hình cron.job" (Export CSV/JSON).
-- -----------------------------------------------------------------------------

-- 1.1. Kiểm tra role thực thi, phiên bản Postgres và pg_cron
select
  current_database() as database_name,
  current_user as executing_role,
  version() as postgres_version;

select extname, extversion, nspname as ext_schema
from pg_extension e
join pg_namespace n on n.oid = e.extnamespace
where extname = 'pg_cron';

-- 1.2. Kiểm tra chủ sở hữu (tableowner) và quyền hiện tại trên cron.job / cron.job_run_details
select
  schemaname,
  tablename,
  tableowner,
  has_table_privilege(current_user, schemaname || '.' || tablename, 'SELECT') as can_select,
  has_table_privilege(current_user, schemaname || '.' || tablename, 'DELETE') as can_delete,
  has_table_privilege(current_user, schemaname || '.' || tablename, 'TRUNCATE') as can_truncate
from pg_tables
where schemaname = 'cron'
  and tablename in ('job', 'job_run_details')
order by tablename;

-- 1.3. Kiểm tra dependency trên extension pg_cron (xác nhận không có bảng/hàm nghiệp vụ nào phụ thuộc)
select
  d.deptype,
  pg_describe_object(d.classid, d.objid, d.objsubid) as dependent_object
from pg_depend d
join pg_extension e on e.oid = d.refobjid
where e.extname = 'pg_cron'
  and d.deptype <> 'e'
order by dependent_object;

-- 1.4. SAO LƯU CẤU HÌNH CRON HIỆN TẠI (Bắt buộc export/lưu kết quả này trước khi chỉnh sửa!)
select
  jobid,
  jobname,
  schedule,
  command,
  nodename,
  nodeport,
  database,
  username,
  active
from cron.job
order by jobid;

-- 1.5. Đo dung lượng hiện tại của database và bảng cron.job_run_details
select
  pg_size_pretty(pg_database_size(current_database())) as total_database_size,
  pg_size_pretty(pg_relation_size('cron.job_run_details')) as table_heap_size,
  pg_size_pretty(pg_indexes_size('cron.job_run_details')) as indexes_size,
  pg_size_pretty(pg_total_relation_size('cron.job_run_details')) as total_run_details_size,
  (select count(*) from cron.job_run_details) as total_rows;

-- 1.6. Thống kê số dòng log theo từng cron job (kể cả job đã xóa / mồ côi)
select
  r.jobid,
  coalesce(j.jobname, '<orphaned_or_deleted_job>') as jobname,
  coalesce(j.schedule, '-') as schedule,
  count(*) as run_rows,
  min(r.start_time) as oldest_run,
  max(r.end_time) as newest_run
from cron.job_run_details r
left join cron.job j on j.jobid = r.jobid
group by r.jobid, j.jobname, j.schedule
order by run_rows desc;


-- -----------------------------------------------------------------------------
-- PHẦN 2: CẬP NHẬT LỊCH CRON AN TOÀN (1 PHÚT/LẦN + TỰ DỌN LOG MỖI GIỜ GIỮ 24H)
-- (Nếu bạn đã chạy migration 20261212000100_fix_pg_cron_log_bloat.sql thì bước này
-- vẫn an toàn để chạy lại — idempotent.)
-- -----------------------------------------------------------------------------
begin;

-- 2.1. Giảm job quét dự phòng xuống 1 phút/lần (1,440 lần/ngày thay vì 86,400 lần/ngày)
select cron.schedule(
  'pv-realtime-outbox-sweep',
  '* * * * *',
  $job$select public.realtime_publish_batch(250);$job$
);

select cron.alter_job(jobid, active := true)
from cron.job
where jobname = 'pv-realtime-outbox-sweep';

-- 2.2. Tắt job trùng lặp cũ (nếu có) để tránh 2 job cùng quét realtime_publish_batch
do $$
begin
  if exists (select 1 from cron.job where jobname = 'qr-realtime-publish') then
    perform cron.schedule(
      'qr-realtime-publish',
      '* * * * *',
      $job$select public.realtime_publish_batch(100);$job$
    );
    perform cron.alter_job(jobid, active := false)
    from cron.job
    where jobname = 'qr-realtime-publish';
  end if;
end $$;

-- 2.3. Lên lịch dọn log cron mỗi giờ (phút thứ 15), chỉ giữ 24 giờ gần nhất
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

select cron.alter_job(jobid, active := true)
from cron.job
where jobname = 'pv-cron-runlog-cleanup';

-- 2.4. Tắt job dọn 7 ngày cũ (nếu có) vì pv-cron-runlog-cleanup đã bao phủ toàn bộ
do $$
begin
  if exists (select 1 from cron.job where jobname = 'qr-realtime-runlog-cleanup') then
    perform cron.alter_job(jobid, active := false)
    from cron.job
    where jobname = 'qr-realtime-runlog-cleanup';
  end if;
end $$;

commit;


-- -----------------------------------------------------------------------------
-- PHẦN 3: DỌN SẠCH LOG CŨ (> 24 GIỜ) THEO TỪNG LÔ ĐỂ TRÁNH TIMEOUT
-- Chạy block này 1 hoặc vài lần cho tới khi notice báo "deleted=0" (còn lại <= 24h).
-- Mỗi lần chạy xử lý tối đa 10 lô x 50.000 dòng = 500.000 dòng.
-- -----------------------------------------------------------------------------
do $$
declare
  batch_deleted integer;
  total_deleted bigint := 0;
  loops integer := 0;
begin
  loop
    loops := loops + 1;
    delete from cron.job_run_details
    where runid in (
      select runid
      from cron.job_run_details
      where end_time < clock_timestamp() - interval '24 hours'
      order by runid
      limit 50000
    );
    get diagnostics batch_deleted = row_count;
    total_deleted := total_deleted + batch_deleted;
    exit when batch_deleted = 0 or loops >= 10;
  end loop;
  raise notice 'Batch cleanup done: loops=%, total_deleted=%', loops, total_deleted;
end $$;

-- Kiểm tra số dòng còn lại sau Phần 3
select
  count(*) as remaining_rows,
  min(start_time) as oldest_remaining,
  max(end_time) as newest_remaining
from cron.job_run_details;


-- -----------------------------------------------------------------------------
-- PHẦN 4: THU HỒI KHÔNG GIAN TRỐNG (CHẠY ĐỘC LẬP — KHÔNG BÔI ĐEN CÙNG LỆNH KHÁC!)
-- -----------------------------------------------------------------------------
-- Bôi đen DUY NHẤT dòng dưới đây rồi bấm Run:
VACUUM (VERBOSE, ANALYZE) cron.job_run_details;


-- -----------------------------------------------------------------------------
-- PHẦN 5: KIỂM TRA KẾT QUẢ SAU KHI DỌN DẸP
-- -----------------------------------------------------------------------------
select
  pg_size_pretty(pg_database_size(current_database())) as total_database_size,
  pg_size_pretty(pg_relation_size('cron.job_run_details')) as table_heap_size,
  pg_size_pretty(pg_indexes_size('cron.job_run_details')) as indexes_size,
  pg_size_pretty(pg_total_relation_size('cron.job_run_details')) as total_run_details_size,
  (select count(*) from cron.job_run_details) as total_rows;

select jobid, jobname, schedule, active, command
from cron.job
order by jobid;

-- Nếu sau Phần 4 + Phần 5:
--   - VACUUM báo "WARNING: skipping job_run_details --- only table or database owner can vacuum it", HOẶC
--   - total_run_details_size vẫn > 100 MB (do Postgres giữ trang file vật lý của bảng bloat)
-- Khi đó mới xem xét dùng Script 2: supabase/operations/cron_bloat_reclaim_extension_reset.sql
