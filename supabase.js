// ============================================================
// SUPABASE CONFIG — Replace with your actual project credentials
// ============================================================
const SUPABASE_URL = 'https://anzcpaptwzfbdfphgvhk.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFuemNwYXB0d3pmYmRmcGhndmhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0MTgwMTAsImV4cCI6MjA4OTk5NDAxMH0.dDrHLFH1f2BfMeYZcPmkh5yFu50oA39e2zC_eDiCGUk';

const { createClient } = supabase;
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================
// AUTH HELPERS
// ============================================================
async function getCurrentUser() {
  const { data: { user } } = await sb.auth.getUser();
  return user;
}

async function getUserRole(userId) {
  const { data, error } = await sb.from('profiles').select('role').eq('id', userId).single();
  if (error) return null;
  return data?.role;
}

async function requireRole(expectedRole) {
  const user = await getCurrentUser();
  if (!user) { window.location.href = 'index.html'; return null; }
  const role = await getUserRole(user.id);
  if (role !== expectedRole) { window.location.href = 'index.html'; return null; }
  return { user, role };
}

async function signOut() {
  await sb.auth.signOut();
  window.location.href = 'index.html';
}

// ============================================================
// SUPABASE SCHEMA (run in your Supabase SQL editor)
// ============================================================
/*
-- profiles table (extends auth.users)
create table profiles (
  id uuid references auth.users primary key,
  full_name text,
  role text check (role in ('buyer','seller','admin')) default 'buyer',
  avatar_url text,
  created_at timestamptz default now()
);

-- uniforms table
create table uniforms (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references profiles(id),
  title text not null,
  description text,
  price numeric(10,2) not null,
  size text,
  condition text check (condition in ('new','like_new','good','fair')),
  category text,
  image_url text,
  stock int default 1,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- orders table
create table orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references profiles(id),
  total numeric(10,2),
  status text check (status in ('pending','confirmed','shipped','delivered','cancelled')) default 'pending',
  shipping_address jsonb,
  created_at timestamptz default now()
);

-- order_items table
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id),
  uniform_id uuid references uniforms(id),
  quantity int default 1,
  price_at_purchase numeric(10,2)
);

-- cart table
create table cart (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references profiles(id),
  uniform_id uuid references uniforms(id),
  quantity int default 1,
  created_at timestamptz default now(),
  unique(buyer_id, uniform_id)
);

-- RLS Policies
alter table profiles enable row level security;
alter table uniforms enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table cart enable row level security;

create policy "Public profiles readable" on profiles for select using (true);
create policy "Own profile editable" on profiles for update using (auth.uid() = id);

create policy "Active uniforms readable" on uniforms for select using (is_active = true);
create policy "Sellers manage own uniforms" on uniforms for all using (auth.uid() = seller_id);

create policy "Buyers see own orders" on orders for select using (auth.uid() = buyer_id);
create policy "Buyers create orders" on orders for insert with check (auth.uid() = buyer_id);

create policy "Buyers see own cart" on cart for all using (auth.uid() = buyer_id);

-- ⚠️ REQUIRED FOR SELLER ORDERS TO WORK:
-- Run these additional policies in your Supabase SQL editor

create policy "Sellers see order_items for their uniforms" on order_items
  for select using (
    exists (
      select 1 from uniforms
      where uniforms.id = order_items.uniform_id
      and uniforms.seller_id = auth.uid()
    )
  );

create policy "Buyers see own order_items" on order_items
  for select using (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id
      and orders.buyer_id = auth.uid()
    )
  );

create policy "Buyers insert order_items" on order_items
  for insert with check (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id
      and orders.buyer_id = auth.uid()
    )
  );

create policy "Sellers see orders for their uniforms" on orders
  for select using (
    auth.uid() = buyer_id
    or exists (
      select 1 from order_items
      join uniforms on uniforms.id = order_items.uniform_id
      where order_items.order_id = orders.id
      and uniforms.seller_id = auth.uid()
    )
  );

create policy "Sellers update order status" on orders
  for update using (
    exists (
      select 1 from order_items
      join uniforms on uniforms.id = order_items.uniform_id
      where order_items.order_id = orders.id
      and uniforms.seller_id = auth.uid()
    )
  );

-- Also add phone and address columns to profiles if not present:
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists address text;
alter table profiles add column if not exists bio text;
alter table profiles add column if not exists location text;

-- Trigger to create profile on signup
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into profiles (id, full_name, role)
  values (new.id, new.raw_user_meta_data->>'full_name', coalesce(new.raw_user_meta_data->>'role','buyer'));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();
*/
