-- Live bank connections: the provider's access token for each connection.
-- Server-only, like plus_codes: she can't read it (a token is a key to her bank data,
-- so it never reaches a browser, hers or a trusted helper's). The server reads it with
-- the service role after verifiedUserId(). Deleted with the connection, and with her.

create table bank_connection_secrets (
  connection_id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  access_token text not null,
  created_at timestamptz not null default now(),
  foreign key (connection_id, user_id) references bank_connections (id, user_id) on delete cascade
);
alter table bank_connection_secrets enable row level security;
revoke all on bank_connection_secrets from anon, authenticated;
grant select, insert, update, delete on bank_connection_secrets to service_role;

-- One connection per bank login: the provider's item id, so she can't add the same bank twice.
create unique index bank_connections_provider_ref_key on bank_connections (user_id, provider, provider_ref) where provider_ref is not null;
