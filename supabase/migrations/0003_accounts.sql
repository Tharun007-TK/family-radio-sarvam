-- Optional Google accounts (Prompt 7B). A member can be linked to one Supabase Auth account, so the
-- same person can open their families on a new device. Guests are untouched: the column starts empty
-- for everyone, and guest tokens keep working.
-- Deleting the account clears the link and keeps the member.
alter table members add column auth_user_id uuid references auth.users(id) on delete set null;

-- One account has at most one member in each family. Together with the API's check that a member
-- already linked stays with its account, no one can take another person's place in a family.
create unique index members_family_account on members (family_id, auth_user_id) where auth_user_id is not null;

-- "My families": find every member row of one account quickly.
create index members_account on members (auth_user_id) where auth_user_id is not null;
