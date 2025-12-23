
-- supabase/migrations/20240715000000_add_image_url_to_products.sql

ALTER TABLE public.products
ADD COLUMN url_imagen TEXT;
