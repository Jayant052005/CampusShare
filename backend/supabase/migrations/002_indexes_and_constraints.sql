-- Phase 2: Query Performance Indexes

CREATE INDEX IF NOT EXISTS idx_items_status_created_at
  ON public.items (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_items_category_status_created_at
  ON public.items (category, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_items_type_status_created_at
  ON public.items (type, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_items_seller_created_at
  ON public.items (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wishlist_user_created_at
  ON public.wishlist (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_buyer_updated_at
  ON public.conversations (buyer_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_seller_updated_at
  ON public.conversations (seller_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_at
  ON public.messages (conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_buyer_created_at
  ON public.transactions (buyer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_seller_created_at
  ON public.transactions (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_created_at
  ON public.reviews (reviewee_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created_at
  ON public.notifications (user_id, is_read, created_at DESC);
