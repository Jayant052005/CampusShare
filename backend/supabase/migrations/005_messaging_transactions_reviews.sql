-- Phase 5: Messaging, Trusted Notifications, Transaction Completion & Realtime

-- ============================================================================
-- 1. Trusted Notification Triggers (Message & Transaction Events)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.notify_on_message_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv public.conversations%ROWTYPE;
  v_recipient UUID;
  v_sender_name TEXT;
BEGIN
  SELECT * INTO v_conv
  FROM public.conversations
  WHERE id = NEW.conversation_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_recipient := CASE
    WHEN NEW.sender_id = v_conv.buyer_id THEN v_conv.seller_id
    ELSE v_conv.buyer_id
  END;

  SELECT name INTO v_sender_name
  FROM public.profiles
  WHERE id = NEW.sender_id;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES (
    v_recipient,
    'message',
    'New Message',
    format('%s: "%s"', COALESCE(v_sender_name, 'Campus Peer'), left(NEW.body, 80)),
    format('messages.html?conv=%s', v_conv.id::TEXT)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_message_created ON public.messages;
CREATE TRIGGER trg_notify_on_message_created
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_message_created();

-- ============================================================================
-- 2. Trusted Transaction Completion Workflow
-- ============================================================================
CREATE OR REPLACE FUNCTION public.complete_transaction(p_transaction_id UUID)
RETURNS public.transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_tx public.transactions%ROWTYPE;
  v_item_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_tx
  FROM public.transactions
  WHERE id = p_transaction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  IF v_uid <> v_tx.buyer_id AND v_uid <> v_tx.seller_id THEN
    RAISE EXCEPTION 'Only transaction participants may complete a transaction';
  END IF;

  IF v_tx.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending transactions can be completed';
  END IF;

  UPDATE public.transactions
  SET status = 'completed', updated_at = now()
  WHERE id = p_transaction_id
  RETURNING * INTO v_tx;

  v_item_status := CASE
    WHEN v_tx.type = 'sell' THEN 'sold'
    ELSE 'completed'
  END;

  UPDATE public.items
  SET status = v_item_status, updated_at = now()
  WHERE id = v_tx.item_id;

  INSERT INTO public.notifications (user_id, type, title, message, link)
  VALUES
    (v_tx.buyer_id, 'transaction', 'Transaction Completed', 'Your campus transaction has been marked completed. You can now leave a review.', 'profile.html'),
    (v_tx.seller_id, 'transaction', 'Transaction Completed', 'Your campus listing transaction has been marked completed.', 'profile.html');

  RETURN v_tx;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_transaction(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_transaction(UUID) TO authenticated;

-- ============================================================================
-- 3. Enable Realtime on RLS-Protected Messaging & Notification Tables
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
