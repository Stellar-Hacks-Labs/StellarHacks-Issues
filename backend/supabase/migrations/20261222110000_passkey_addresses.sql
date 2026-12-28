-- Passkey wallets are contracts, so a participant address is no longer only a
-- classic `G…` key. The domain is widened rather than replaced: every table
-- that already stores a participant, a voter or a prize recipient keeps its
-- type, and a `C…` address is now a legal value of that type.
--
-- Organizer and judge columns use the same domain. They stay classic keys in
-- practice, because this change does not offer passkeys to those roles.

alter domain public.stellar_address drop constraint stellar_address_check;

alter domain public.stellar_address add constraint stellar_address_check
  check (value ~ '^[GC][A-Z2-7]{55}$');

alter table public.wallet_challenges drop constraint wallet_challenges_address_shape;
alter table public.wallet_challenges add constraint wallet_challenges_address_shape
  check (address ~ '^[GC][A-Z2-7]{55}$');

alter table public.wallet_links drop constraint wallet_links_address_shape;
alter table public.wallet_links add constraint wallet_links_address_shape
  check (address ~ '^[GC][A-Z2-7]{55}$');
