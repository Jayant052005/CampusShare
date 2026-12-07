-- Phase 3: Row Level Security (RLS) & Safe Public Profile View

-- ============================================================================
-- 1. Enable RLS on Every Exposed Table
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. Profiles & Safe Public Profile View
-- ============================================================================
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Safe public profile projection (exposes only non-sensitive campus fields)
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  id,
  name,
  university,
  major,
  avatar_url,
  verified,
  created_at
FROM public.profiles;

GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- ============================================================================
-- 3. Items
-- ============================================================================
DROP POLICY IF EXISTS "items_select_active_or_owner" ON public.items;
CREATE POLICY "items_select_active_or_owner"
  ON public.items
  FOR SELECT
  TO anon, authenticated
  USING (status = 'active' OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "items_insert_owner" ON public.items;
CREATE POLICY "items_insert_owner"
  ON public.items
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = seller_id);

DROP POLICY IF EXISTS "items_update_owner" ON public.items;
CREATE POLICY "items_update_owner"
  ON public.items
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = seller_id)
  WITH CHECK (auth.uid() = seller_id);

DROP POLICY IF EXISTS "items_delete_owner" ON public.items;
CREATE POLICY "items_delete_owner"
  ON public.items
  FOR DELETE
  TO authenticated
  USING (auth.uid() = seller_id);

-- ============================================================================
-- 4. Wishlist
-- ============================================================================
DROP POLICY IF EXISTS "wishlist_select_own" ON public.wishlist;
CREATE POLICY "wishlist_select_own"
  ON public.wishlist
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "wishlist_insert_own" ON public.wishlist;
CREATE POLICY "wishlist_insert_own"
  ON public.wishlist
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "wishlist_delete_own" ON public.wishlist;
CREATE POLICY "wishlist_delete_own"
  ON public.wishlist
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 5. Conversations
-- ============================================================================
DROP POLICY IF EXISTS "conversations_select_participants" ON public.conversations;
CREATE POLICY "conversations_select_participants"
  ON public.conversations
  FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "conversations_insert_buyer" ON public.conversations;
CREATE POLICY "conversations_insert_buyer"
  ON public.conversations
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_id AND buyer_id <> seller_id);

-- ============================================================================
-- 6. Messages
-- ============================================================================
DROP POLICY IF EXISTS "messages_select_participants" ON public.messages;
CREATE POLICY "messages_select_participants"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "messages_insert_participant_sender" ON public.messages;
CREATE POLICY "messages_insert_participant_sender"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1
      FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

-- Allow participants to mark received messages as read without mutating message body/sender
DROP POLICY IF EXISTS "messages_update_read_state" ON public.messages;
CREATE POLICY "messages_update_read_state"
  ON public.messages
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() <> sender_id
    AND EXISTS (
      SELECT 1
      FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  )
  WITH CHECK (
    auth.uid() <> sender_id
    AND EXISTS (
      SELECT 1
      FROM public.conversations c
      WHERE c.id = conversation_id
        AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.prevent_message_content_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id <> OLD.id
     OR NEW.conversation_id <> OLD.conversation_id
     OR NEW.sender_id <> OLD.sender_id
     OR NEW.body <> OLD.body
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Only is_read may be updated on an existing message';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_message_content_mutation ON public.messages;
CREATE TRIGGER trg_prevent_message_content_mutation
  BEFORE UPDATE ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_message_content_mutation();

-- ============================================================================
-- 7. Transactions
-- ============================================================================
DROP POLICY IF EXISTS "transactions_select_participants" ON public.transactions;
CREATE POLICY "transactions_select_participants"
  ON public.transactions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "transactions_insert_buyer" ON public.transactions;
CREATE POLICY "transactions_insert_buyer"
  ON public.transactions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_id AND buyer_id <> seller_id);

DROP POLICY IF EXISTS "transactions_update_participants" ON public.transactions;
CREATE POLICY "transactions_update_participants"
  ON public.transactions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id)
  WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id);

-- ============================================================================
-- 8. Reviews
-- ============================================================================
DROP POLICY IF EXISTS "reviews_select_public" ON public.reviews;
CREATE POLICY "reviews_select_public"
  ON public.reviews
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "reviews_insert_eligible_reviewer" ON public.reviews;
CREATE POLICY "reviews_insert_eligible_reviewer"
  ON public.reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = reviewer_id
    AND EXISTS (
      SELECT 1
      FROM public.transactions t
      WHERE t.id = transaction_id
        AND t.status = 'completed'
        AND (
          (t.buyer_id = auth.uid() AND t.seller_id = reviewee_id) OR
          (t.seller_id = auth.uid() AND t.buyer_id = reviewee_id)
        )
    )
  );

-- ============================================================================
-- 9. Notifications (Trusted creation only; users read/mark-read their own)
-- ============================================================================
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own_read" ON public.notifications;
CREATE POLICY "notifications_update_own_read"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.prevent_notification_content_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id <> OLD.id
     OR NEW.user_id <> OLD.user_id
     OR NEW.type <> OLD.type
     OR NEW.title <> OLD.title
     OR NEW.message <> OLD.message
     OR NEW.link IS DISTINCT FROM OLD.link
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Only is_read may be updated on an existing notification';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_notification_content_mutation ON public.notifications;
CREATE TRIGGER trg_prevent_notification_content_mutation
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_notification_content_mutation();

-- Trusted trigger: notify seller when a listing is published
CREATE OR REPLACE FUNCTION public.notify_on_item_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (
    NEW.seller_id,
    'listing',
    'Listing Published',
    format('Your listing for "%s" is now active in the campus marketplace.', left(NEW.title, 100)),
    format('item-details.html?id=%s', NEW.id::TEXT)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_item_created ON public.items;
CREATE TRIGGER trg_notify_on_item_created
  AFTER INSERT ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_item_created();
