-- DEPÓSITO | Esquema SQL para Supabase
-- Ejecutar TODO este archivo en una sola consulta del SQL Editor.
-- Acceso compartido sin inicio de sesión: quien tenga acceso a la app podrá leer y modificar los datos.
-- No guardar información personal ni sensible.

create extension if not exists pgcrypto;

-- 1. Colectas
create table if not exists public.collections (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    collection_date date,
    status text not null default 'activa'
        check (status in ('activa', 'finalizada')),
    created_at timestamptz not null default now()
);

-- 2. Catálogo general de productos
create table if not exists public.products (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    created_at timestamptz not null default now()
);

-- 3. Productos y Objetivo de cada colecta
create table if not exists public.collection_items (
    id uuid primary key default gen_random_uuid(),
    collection_id uuid not null
        references public.collections(id) on delete cascade,
    product_id uuid not null
        references public.products(id) on delete restrict,
    objective numeric(12, 2) not null default 0
        check (objective >= 0),
    created_at timestamptz not null default now(),
    constraint collection_items_collection_product_unique
        unique (collection_id, product_id)
);

-- 4. Declaraciones que se acumulan para calcular Listo
create table if not exists public.declarations (
    id uuid primary key default gen_random_uuid(),
    collection_item_id uuid not null
        references public.collection_items(id) on delete cascade,
    quantity numeric(12, 2) not null
        check (quantity >= 0),
    note text,
    created_at timestamptz not null default now()
);

-- 5. Bultos de cada colecta
create table if not exists public.bales (
    id uuid primary key default gen_random_uuid(),
    collection_id uuid not null
        references public.collections(id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now()
);

-- 6. Productos y cantidades contenidos en cada bulto
create table if not exists public.bale_items (
    id uuid primary key default gen_random_uuid(),
    bale_id uuid not null
        references public.bales(id) on delete cascade,
    product_id uuid not null
        references public.products(id) on delete restrict,
    quantity numeric(12, 2) not null default 0
        check (quantity >= 0),
    created_at timestamptz not null default now(),
    constraint bale_items_bale_product_unique
        unique (bale_id, product_id)
);

-- Índices para acelerar las consultas de la aplicación
create index if not exists idx_collection_items_collection
    on public.collection_items (collection_id);

create index if not exists idx_declarations_collection_item
    on public.declarations (collection_item_id);

create index if not exists idx_bales_collection
    on public.bales (collection_id);

create index if not exists idx_bale_items_bale
    on public.bale_items (bale_id);

-- Activar Row Level Security (RLS) en las seis tablas
alter table public.collections enable row level security;
alter table public.products enable row level security;
alter table public.collection_items enable row level security;
alter table public.declarations enable row level security;
alter table public.bales enable row level security;
alter table public.bale_items enable row level security;

-- Políticas de acceso compartido para las tres personas del depósito.
-- IMPORTANTE: estas políticas son públicas para los roles anon y authenticated.
drop policy if exists deposito_shared_collections on public.collections;
create policy deposito_shared_collections
    on public.collections
    for all
    to anon, authenticated
    using (true)
    with check (true);

drop policy if exists deposito_shared_products on public.products;
create policy deposito_shared_products
    on public.products
    for all
    to anon, authenticated
    using (true)
    with check (true);

drop policy if exists deposito_shared_collection_items on public.collection_items;
create policy deposito_shared_collection_items
    on public.collection_items
    for all
    to anon, authenticated
    using (true)
    with check (true);

drop policy if exists deposito_shared_declarations on public.declarations;
create policy deposito_shared_declarations
    on public.declarations
    for all
    to anon, authenticated
    using (true)
    with check (true);

drop policy if exists deposito_shared_bales on public.bales;
create policy deposito_shared_bales
    on public.bales
    for all
    to anon, authenticated
    using (true)
    with check (true);

drop policy if exists deposito_shared_bale_items on public.bale_items;
create policy deposito_shared_bale_items
    on public.bale_items
    for all
    to anon, authenticated
    using (true)
    with check (true);

-- Permisos SQL explícitos. Se otorgan tabla por tabla para evitar ambigüedad.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.collections to anon, authenticated;
grant select, insert, update, delete on table public.products to anon, authenticated;
grant select, insert, update, delete on table public.collection_items to anon, authenticated;
grant select, insert, update, delete on table public.declarations to anon, authenticated;
grant select, insert, update, delete on table public.bales to anon, authenticated;
grant select, insert, update, delete on table public.bale_items to anon, authenticated;

-- Habilitar Realtime para las seis tablas si la publicación existe.
-- Si alguna tabla ya estaba agregada, no se vuelve a agregar.
do $deposito$
declare
    v_table_name text;
begin
    if exists (
        select 1
        from pg_publication
        where pubname = 'supabase_realtime'
    ) then
        foreach v_table_name in array array[
            'collections',
            'products',
            'collection_items',
            'declarations',
            'bales',
            'bale_items'
        ]
        loop
            if not exists (
                select 1
                from pg_publication_tables as p
                where p.pubname = 'supabase_realtime'
                  and p.schemaname = 'public'
                  and p.tablename = v_table_name
            ) then
                execute format(
                    'alter publication supabase_realtime add table public.%I',
                    v_table_name
                );
            end if;
        end loop;
    else
        raise notice 'No existe la publicación supabase_realtime. Las tablas se crearon, pero hay que habilitar Realtime desde Supabase.';
    end if;
end;
$deposito$;

-- Fin del esquema DEPÓSITO.
