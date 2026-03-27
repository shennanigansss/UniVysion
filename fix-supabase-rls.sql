-- ============================================================
-- UniVysion — REQUIRED SUPABASE RLS FIX
-- Run this entire file in your Supabase SQL Editor:
--   https://supabase.com/dashboard/project/anzcpaptwzfbdfphgvhk/sql/new
-- ============================================================

-- STEP 1: Drop any old conflicting policies
DROP POLICY IF EXISTS "Buyers see own orders" ON orders;
DROP POLICY IF EXISTS "Buyers create orders" ON orders;
DROP POLICY IF EXISTS "Orders access policy" ON orders;
DROP POLICY IF EXISTS "Orders select policy" ON orders;
DROP POLICY IF EXISTS "Orders update policy" ON orders;
DROP POLICY IF EXISTS "Sellers see order_items for their uniforms" ON order_items;
DROP POLICY IF EXISTS "Buyers see own order_items" ON order_items;
DROP POLICY IF EXISTS "Buyers insert order_items" ON order_items;
DROP POLICY IF EXISTS "Order items access policy" ON order_items;
DROP POLICY IF EXISTS "Order items insert policy" ON order_items;
DROP POLICY IF EXISTS "Order items select policy" ON order_items;

-- 1. Create helper functions that bypass RLS to prevent infinite recursion
CREATE OR REPLACE FUNCTION is_order_buyer(ord_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM orders WHERE id = ord_id AND buyer_id = auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION is_order_seller(ord_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM order_items oi
    JOIN uniforms u ON u.id = oi.uniform_id
    WHERE oi.order_id = ord_id AND u.seller_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Enable RLS
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- 3. Solid, non-recursive policies for Orders
CREATE POLICY "Orders insert" ON orders FOR INSERT WITH CHECK (auth.uid() = buyer_id);
CREATE POLICY "Orders select" ON orders FOR SELECT USING (auth.uid() = buyer_id OR is_order_seller(id));
CREATE POLICY "Orders update" ON orders FOR UPDATE USING (auth.uid() = buyer_id OR is_order_seller(id));
CREATE POLICY "Orders delete" ON orders FOR DELETE USING (auth.uid() = buyer_id);

-- 4. Solid, non-recursive policies for Order Items
CREATE POLICY "Order items insert" ON order_items FOR INSERT WITH CHECK (is_order_buyer(order_id));
CREATE POLICY "Order items select" ON order_items FOR SELECT USING (
  is_order_buyer(order_id)
  OR EXISTS (SELECT 1 FROM uniforms WHERE id = uniform_id AND seller_id = auth.uid())
);
CREATE POLICY "Order items update" ON order_items FOR UPDATE USING (is_order_buyer(order_id));
CREATE POLICY "Order items delete" ON order_items FOR DELETE USING (is_order_buyer(order_id));

-- Add missing columns
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location text;

-- Done! All policies are now set up correctly.

