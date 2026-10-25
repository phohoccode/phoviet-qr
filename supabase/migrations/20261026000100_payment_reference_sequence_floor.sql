-- Payment provider order codes must never reuse values that may already exist
-- in the merchant's payOS account. The original sequence started at
-- 1000000000000, which collided with older sandbox/payment links and caused
-- recovery to reject the provider response as an amount/reference mismatch.
-- Use the current epoch in milliseconds as a monotonic, safe integer floor.
select setval(
  'public.p4_payment_reference_seq'::regclass,
  greatest(
    (select last_value from public.p4_payment_reference_seq),
    floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  ),
  true
);
