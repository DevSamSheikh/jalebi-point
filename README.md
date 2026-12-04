# Jalebi Point

A mobile-first shop management app for a Pakistani sweet shop. This version includes the app foundation, navigation, placeholder screens, and Supabase owner authentication.

## Stack

- Next.js (App Router)
- TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase (`@supabase/supabase-js` and `@supabase/ssr`)

## Environment variables

Copy `.env.example` to `.env.local` and set the values for your Supabase project:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

The publishable key is safe for the browser. Protect data with Supabase Row Level Security once tables are added.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You will be redirected to `/login`.

## Owner login

Create the owner account manually in the Supabase dashboard under **Authentication → Users**. There is no public signup page. All app screens require a signed-in session.

## Database

The initial schema is in [`supabase/migrations/20261204120000_create_shop_schema.sql`](./supabase/migrations/20261204120000_create_shop_schema.sql). It creates:

- `products`
- `orders`
- `order_items`
- `expenses`
- `settings`
- the `create_order` function

RLS is enabled on every table, and only authenticated users can read or write. The migration also seeds the default settings row and four starter products.

[`supabase/migrations/20261204130000_enable_products_realtime.sql`](./supabase/migrations/20261204130000_enable_products_realtime.sql) adds `products` to the Supabase Realtime publication so the Products page updates live. Run it after the schema migration.

To apply them in the Supabase SQL editor:

1. Open your project in the Supabase dashboard.
2. Go to **SQL Editor → New query**.
3. Paste the entire schema migration file and click **Run**.
4. Open another new query, paste the Realtime migration, and click **Run**.
5. Check **Table Editor** for the five tables and **Database → Functions** for `create_order`.

The migrations are intended to run once. If you prefer the CLI, link the project and run `supabase db push`.

Example order creation:

```sql
select public.create_order('[
  {"product_name":"Jalebi","price_type":"kg","unit_price":800,"quantity":0.5},
  {"product_name":"Gulab Jamun","price_type":"kg","unit_price":1200,"quantity":0.25}
]'::jsonb);
```

## Available screens

- `/generate-token`
- `/orders`
- `/products`
- `/revenue`
- `/settings`

## Current status

The app shell, top bar, working logout button, and fixed five-tab bottom navigation are in place. The Products screen is live with Supabase-backed add, edit, delete, and active/inactive controls, plus live list updates. The other four screens are still placeholders. No token or order flows exist yet.

Project rules for AI agents live in [AGENTS.md](./AGENTS.md).
