-- 022_bulletin_sample_authors.sql
-- Two of migration 017's seeded demo posts were credited to real musicians from
-- the catalog (Kaare Norge and Petteri Sariola), with invented quotes, albums and
-- play counts, and a third named one of them. Made-up words under a real
-- person's name are a false endorsement, so those posts move to invented
-- artists. 017 itself now seeds the invented names; this updates databases that
-- ran the old version. Safe to re-run.

UPDATE bulletin_posts
SET seed_author = '{"name":"Lowtide Atlas","handle":"lowtideatlas","isArtist":true,"hue":200}'
WHERE seed_key = 'mock-10';

UPDATE bulletin_posts
SET seed_author = '{"name":"Juniper Fret","handle":"juniperfret","isArtist":true,"hue":60}'
WHERE seed_key = 'mock-12';

UPDATE bulletin_posts
SET body = replace(body, 'Kaare Norge', 'Lowtide Atlas')
WHERE seed_key = 'mock-11';
