-- Store bank transfer settings for self-generated dine-in VietQR codes
begin;

alter table public.stores
  add column if not exists bank_bin text,
  add column if not exists bank_account_number text,
  add column if not exists bank_account_name text;

alter table public.stores
  drop constraint if exists stores_bank_bin_format_check,
  add constraint stores_bank_bin_format_check
    check (bank_bin is null or bank_bin ~ '^[0-9]{6}$');

alter table public.stores
  drop constraint if exists stores_bank_account_number_format_check,
  add constraint stores_bank_account_number_format_check
    check (bank_account_number is null or bank_account_number ~ '^[A-Za-z0-9]{4,32}$');

alter table public.stores
  drop constraint if exists stores_bank_account_name_length_check,
  add constraint stores_bank_account_name_length_check
    check (bank_account_name is null or char_length(btrim(bank_account_name)) between 1 and 120);

commit;
