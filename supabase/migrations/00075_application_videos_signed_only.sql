-- Application videos are uploaded only through a single-use signed upload URL
-- that prepareVideoUpload issues (after checking the browser owns the
-- application). The signed token bypasses RLS for that one object, so the
-- blanket anon policies from 00037 aren't needed, and they let anyone with
-- the public key upload to or overwrite any object in the bucket.
drop policy if exists "Anon can upload application videos" on storage.objects;
drop policy if exists "Anon can update application videos" on storage.objects;
