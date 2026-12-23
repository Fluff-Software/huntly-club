-- "Things you might need" shown to parents in the weekly mission preparation email.
ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS email_needed_items text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.activities.email_needed_items IS
  'Short list of things a family might need for this mission, listed in the preparation email.';
