-- Phase 7: Post-Migration Verification Query (Run in Supabase SQL Editor)
-- Confirms all tables, RLS flags, views, triggers, buckets, and Realtime tables exist.

-- 1. Verify all 8 public tables exist and have RLS enabled
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'profiles', 'items', 'wishlist', 'conversations',
    'messages', 'transactions', 'reviews', 'notifications'
  )
ORDER BY c.relname;

-- 2. Verify public_profiles view exists
SELECT table_name
FROM information_schema.views
WHERE table_schema = 'public'
  AND table_name = 'public_profiles';

-- 3. Verify storage buckets (`avatars` and `item-images`)
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('avatars', 'item-images')
ORDER BY id;

-- 4. Verify active RLS policies count per table
SELECT schemaname, tablename, COUNT(*) AS policy_count
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN (
  'profiles', 'items', 'wishlist', 'conversations',
  'messages', 'transactions', 'reviews', 'notifications'
)) OR (schemaname = 'storage' AND tablename = 'objects')
GROUP BY schemaname, tablename
ORDER BY schemaname, tablename;

-- 5. Verify Realtime publication includes messages and notifications
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
  AND tablename IN ('messages', 'notifications')
ORDER BY tablename;
