-- Christmas Explore event: every stop claim banks a Christmas pack until the
-- event ends (end of 31 Dec 2026, UK time). Was 0.5.
--
-- explore_roll_event_pack still falls back to normal packs once a profile has
-- every Christmas card (owned, or covered by an unopened Christmas pack).

UPDATE public.explore_events
SET pack_chance = 1, updated_at = now()
WHERE slug = 'christmas';
