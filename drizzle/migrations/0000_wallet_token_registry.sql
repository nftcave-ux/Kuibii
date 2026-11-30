CREATE TABLE public.wallet_tokens (
 campaign_id uuid PRIMARY KEY REFERENCES public.campaigns(id) ON DELETE CASCADE,
 contract_address text NOT NULL UNIQUE,
 creator_address text NOT NULL,
 transaction_hash text NOT NULL UNIQUE,
 name text NOT NULL,
 symbol text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT wallet_tokens_contract_format CHECK (contract_address ~ '^0x[0-9a-f]{40}$'),
 CONSTRAINT wallet_tokens_creator_format CHECK (creator_address ~ '^0x[0-9a-f]{40}$')
);
GRANT SELECT ON public.wallet_tokens TO anon, authenticated;
GRANT ALL ON public.wallet_tokens TO service_role;
ALTER TABLE public.wallet_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public blockchain token details" ON public.wallet_tokens FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX wallet_tokens_creator_idx ON public.wallet_tokens(creator_address);