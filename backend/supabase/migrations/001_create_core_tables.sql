-- Phase 2: Core Database Schema
-- Creates profiles, items, wishlist, conversations, messages, transactions,
-- reviews, notifications, integrity triggers, and updated_at triggers.

-- ============================================================================
-- 1. Shared updated_at Trigger Function
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. Profiles (1-to-1 with auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Student' CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  university TEXT NOT NULL DEFAULT 'Campus Community' CHECK (char_length(university) <= 160),
  major TEXT NOT NULL DEFAULT 'Student' CHECK (char_length(major) <= 120),
  avatar_url TEXT,
  verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create/sync a public.profiles row when an auth.users row is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_meta JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::JSONB);
  v_name TEXT;
BEGIN
  v_name := COALESCE(
    NULLIF(btrim(v_meta->>'full_name'), ''),
    NULLIF(btrim(v_meta->>'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Student'
  );

  INSERT INTO public.profiles (id, name, university, avatar_url)
  VALUES (
    NEW.id,
    left(v_name, 120),
    COALESCE(NULLIF(btrim(v_meta->>'university'), ''), 'Campus Community'),
    COALESCE(NULLIF(btrim(v_meta->>'avatar_url'), ''), NULLIF(btrim(v_meta->>'picture'), ''))
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 3. Items (Marketplace Listings, INR stored in paise)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 150),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  category TEXT NOT NULL CHECK (
    category IN (
      'Books',
      'Notes',
      'Electronics',
      'Stationery',
      'Lab Equipment',
      'Project Materials',
      'Hostel Items',
      'Bags',
      'Sports',
      'Other'
    )
  ),
  type TEXT NOT NULL CHECK (type IN ('sell', 'lend', 'donate', 'exchange')),
  condition TEXT NOT NULL CHECK (condition IN ('Brand New', 'Like New', 'Good', 'Fair')),
  price_paise BIGINT CHECK (price_paise IS NULL OR price_paise >= 0),
  original_price_paise BIGINT CHECK (original_price_paise IS NULL OR original_price_paise >= 0),
  negotiable BOOLEAN NOT NULL DEFAULT false,
  lend_duration TEXT CHECK (lend_duration IS NULL OR char_length(lend_duration) <= 60),
  deposit_paise BIGINT CHECK (deposit_paise IS NULL OR deposit_paise >= 0),
  exchange_for TEXT CHECK (exchange_for IS NULL OR char_length(exchange_for) <= 300),
  pickup_location TEXT NOT NULL DEFAULT 'Campus Center' CHECK (char_length(btrim(pickup_location)) BETWEEN 1 AND 200),
  images TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'paused', 'reserved', 'sold', 'completed', 'archived')
  ),
  views_count INTEGER NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Enforce price rules per listing type
  CONSTRAINT chk_items_price_by_type CHECK (
    (type = 'sell' AND price_paise IS NOT NULL AND price_paise > 0) OR
    (type = 'donate' AND (price_paise IS NULL OR price_paise = 0)) OR
    (type IN ('lend', 'exchange'))
  )
);

DROP TRIGGER IF EXISTS trg_items_updated_at ON public.items;
CREATE TRIGGER trg_items_updated_at
  BEFORE UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. Wishlist
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.wishlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_wishlist_user_item UNIQUE (user_id, item_id)
);

-- ============================================================================
-- 5. Conversations
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_conversations_distinct_participants CHECK (buyer_id <> seller_id),
  CONSTRAINT uq_conversations_item_buyer UNIQUE (item_id, buyer_id)
);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_conversation_participants()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_item_seller UUID;
BEGIN
  SELECT seller_id INTO v_item_seller
  FROM public.items
  WHERE id = NEW.item_id;

  IF v_item_seller IS NULL THEN
    RAISE EXCEPTION 'Referenced item does not exist';
  END IF;

  IF NEW.seller_id <> v_item_seller THEN
    RAISE EXCEPTION 'Conversation seller_id must match the listing seller_id';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_conversation_participants ON public.conversations;
CREATE TRIGGER trg_validate_conversation_participants
  BEFORE INSERT OR UPDATE OF item_id, seller_id ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_conversation_participants();

-- ============================================================================
-- 6. Messages
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.validate_message_and_touch_conversation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_buyer UUID;
  v_seller UUID;
BEGIN
  SELECT buyer_id, seller_id INTO v_buyer, v_seller
  FROM public.conversations
  WHERE id = NEW.conversation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation does not exist';
  END IF;

  IF NEW.sender_id <> v_buyer AND NEW.sender_id <> v_seller THEN
    RAISE EXCEPTION 'Message sender must be a participant of the conversation';
  END IF;

  UPDATE public.conversations
  SET updated_at = now()
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_message_insert ON public.messages;
CREATE TRIGGER trg_validate_message_insert
  BEFORE INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_message_and_touch_conversation();

-- ============================================================================
-- 7. Transactions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('sell', 'lend', 'donate', 'exchange')),
  amount_paise BIGINT NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_transactions_distinct_participants CHECK (buyer_id <> seller_id)
);

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_transaction_participants()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_item_seller UUID;
BEGIN
  SELECT seller_id INTO v_item_seller
  FROM public.items
  WHERE id = NEW.item_id;

  IF v_item_seller IS NULL THEN
    RAISE EXCEPTION 'Referenced item does not exist';
  END IF;

  IF NEW.seller_id <> v_item_seller THEN
    RAISE EXCEPTION 'Transaction seller_id must match the listing seller_id';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_transaction_participants ON public.transactions;
CREATE TRIGGER trg_validate_transaction_participants
  BEFORE INSERT OR UPDATE OF item_id, seller_id ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_transaction_participants();

-- ============================================================================
-- 8. Reviews
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_reviews_distinct_users CHECK (reviewer_id <> reviewee_id),
  CONSTRAINT uq_reviews_transaction_reviewer UNIQUE (transaction_id, reviewer_id)
);

CREATE OR REPLACE FUNCTION public.validate_review_eligibility()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_tx
  FROM public.transactions
  WHERE id = NEW.transaction_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced transaction does not exist';
  END IF;

  IF v_tx.status <> 'completed' THEN
    RAISE EXCEPTION 'Reviews can only be submitted for completed transactions';
  END IF;

  IF NOT (
    (NEW.reviewer_id = v_tx.buyer_id AND NEW.reviewee_id = v_tx.seller_id) OR
    (NEW.reviewer_id = v_tx.seller_id AND NEW.reviewee_id = v_tx.buyer_id)
  ) THEN
    RAISE EXCEPTION 'Reviewer and reviewee must be the transaction participants';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_review_eligibility ON public.reviews;
CREATE TRIGGER trg_validate_review_eligibility
  BEFORE INSERT ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_review_eligibility();

-- ============================================================================
-- 9. Notifications
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('listing', 'message', 'transaction', 'review', 'system')),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  message TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 500),
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
