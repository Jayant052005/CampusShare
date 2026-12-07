-- Phase 3: Supabase Storage Security Policies (`avatars` & `item-images`)
-- Enforces folder ownership: first path segment MUST equal `auth.uid()::text`.
-- Example valid paths:
--   avatars/<auth.uid()>/avatar_1700000000.jpg
--   item-images/<auth.uid()>/item_1700000000.png

-- Public read access for `avatars` and `item-images`
DROP POLICY IF EXISTS "storage_public_read_campus_buckets" ON storage.objects;
CREATE POLICY "storage_public_read_campus_buckets"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('avatars', 'item-images'));

-- Authenticated upload strictly inside `<auth.uid()>/...`
DROP POLICY IF EXISTS "storage_auth_insert_own_folder" ON storage.objects;
CREATE POLICY "storage_auth_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('avatars', 'item-images')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated update strictly inside `<auth.uid()>/...`
DROP POLICY IF EXISTS "storage_auth_update_own_folder" ON storage.objects;
CREATE POLICY "storage_auth_update_own_folder"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('avatars', 'item-images')
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id IN ('avatars', 'item-images')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated delete strictly inside `<auth.uid()>/...`
DROP POLICY IF EXISTS "storage_auth_delete_own_folder" ON storage.objects;
CREATE POLICY "storage_auth_delete_own_folder"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('avatars', 'item-images')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
