
-- Habilitar el esquema http
CREATE EXTENSION IF NOT EXISTS http WITH SCHEMA extensions;

-- Habilitar el esquema pg_cron
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;

-- Crear la tabla 'empresas'
CREATE TABLE
  empresas (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    razon_social TEXT,
    ruc TEXT,
    direccion TEXT,
    phone TEXT,
    email TEXT,
    website TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW (),
    district TEXT,
    province TEXT,
    department TEXT,
    serie_prefijo TEXT UNIQUE
  );

-- Crear la tabla 'users'
CREATE TABLE
  users (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    name TEXT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Colaborador',
    created_at TIMESTAMPTZ DEFAULT NOW (),
    tienda_id INTEGER REFERENCES empresas (id) ON DELETE SET NULL
  );

-- Crear la tabla 'sunat_config'
CREATE TABLE
  sunat_config (
    id SERIAL PRIMARY KEY,
    ruc TEXT,
    razon_social TEXT,
    sol_user TEXT,
    sol_pass TEXT,
    certificate_path TEXT,
    environment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW (),
    certificate_pem TEXT,
    logo_base64 TEXT
  );

-- Crear la tabla 'clients'
CREATE TABLE
  clients (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    code TEXT NOT NULL,
    num_doc TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,
    ubigeo TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW (),
    UNIQUE (num_doc)
  );

-- Crear la tabla 'products'
CREATE TABLE
  products (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    code TEXT NOT NULL,
    description TEXT NOT NULL,
    price NUMERIC NOT NULL,
    costo_unitario NUMERIC,
    stock INTEGER,
    igv_type TEXT,
    unit_cod TEXT,
    category TEXT,
    tienda_id INTEGER REFERENCES empresas (id) ON DELETE CASCADE,
    url_imagen TEXT,
    box_units INTEGER,
    box_price NUMERIC,
    UNIQUE (code, tienda_id)
  );

-- Crear la tabla 'product_packages'
CREATE TABLE
  product_packages (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    unit_amount INTEGER NOT NULL,
    price NUMERIC NOT NULL
  );

-- Crear la tabla 'FACTURACION_SUNAT'
CREATE TABLE
  FACTURACION_SUNAT (
    id SERIAL PRIMARY KEY,
    serie_correlativo TEXT UNIQUE,
    fecha_emision TIMESTAMPTZ,
    Ruc TEXT,
    cliente_nombre TEXT,
    total NUMERIC,
    subtotal NUMERIC,
    igv NUMERIC,
    forma_pago TEXT,
    sunat_success BOOLEAN,
    xml_request_base64 TEXT,
    sunat_cdr_zip_base64 TEXT,
    tipo_comprobante TEXT,
    doc_afectado TEXT,
    cliente_ubigeo TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
  );

-- Crear la tabla 'DETALLE_PAGOS'
CREATE TABLE
  DETALLE_PAGOS (
    id SERIAL PRIMARY KEY,
    serie_correlativo_factura TEXT,
    monto NUMERIC,
    metodo_pago TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
  );

-- Crear la tabla 'DETALLE_PRODUCTOS'
CREATE TABLE
  DETALLE_PRODUCTOS (
    id SERIAL PRIMARY KEY,
    serie_correlativo_factura TEXT,
    codigo_producto TEXT,
    descripcion_producto TEXT,
    cantidad NUMERIC,
    valor_unitario NUMERIC,
    total_linea NUMERIC,
    created_at TIMESTAMPTZ DEFAULT now()
  );

-- Crear la tabla 'inventory_movements'
CREATE TABLE
  inventory_movements (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    stock_after_movement INTEGER,
    related_invoice TEXT,
    costo_unitario_al_momento NUMERIC,
    tienda_id INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW ()
  );

-- Crear la tabla 'facturacion_compras'
CREATE TABLE
  facturacion_compras (
    id SERIAL PRIMARY KEY,
    serie_correlativo TEXT UNIQUE NOT NULL,
    proveedor_ruc TEXT NOT NULL,
    proveedor_razon_social TEXT NOT NULL,
    fecha_emision DATE,
    subtotal NUMERIC,
    igv NUMERIC,
    total NUMERIC,
    tienda_id INTEGER REFERENCES empresas (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW ()
  );

-- Crear la tabla 'series_correlativos'
CREATE TABLE
  series_correlativos (
    id SERIAL PRIMARY KEY,
    tipo_documento TEXT NOT NULL,
    serie INTEGER NOT NULL,
    correlativo_actual INTEGER NOT NULL,
    serie_prefijo TEXT NOT NULL,
    sucursal_id INTEGER NOT NULL REFERENCES empresas (id) ON DELETE CASCADE,
    UNIQUE (tipo_documento, serie_prefijo, sucursal_id)
  );

-- Crear la tabla 'log_errores_sunat'
CREATE TABLE IF NOT EXISTS public.log_errores_sunat (
    id SERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    error_details JSONB
);

-- Crear la tabla 'sunat_vencimientos'
CREATE TABLE IF NOT EXISTS public.sunat_vencimientos (
    id SERIAL PRIMARY KEY,
    periodo_tributario TEXT NOT NULL,
    ultimo_digito_ruc CHAR(1) NOT NULL,
    fecha_vencimiento DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (periodo_tributario, ultimo_digito_ruc)
);

-- Comentarios para la nueva tabla
COMMENT ON TABLE public.sunat_vencimientos IS 'Almacena el cronograma de vencimientos mensuales de SUNAT.';
COMMENT ON COLUMN public.sunat_vencimientos.periodo_tributario IS 'El período tributario en formato YYYY-MM (ej: 2024-01 para Enero 2024).';
COMMENT ON COLUMN public.sunat_vencimientos.ultimo_digito_ruc IS 'El último dígito del RUC (0-9).';
COMMENT ON COLUMN public.sunat_vencimientos.fecha_vencimiento IS 'La fecha máxima para la declaración y pago.';


-- Insertar un usuario administrador por defecto
INSERT INTO users (name, username, password, role) 
VALUES ('Administrador', 'admin', 'admin', 'Administrador')
ON CONFLICT (username) DO NOTHING;

-- Función para actualizar correlativo
CREATE OR REPLACE FUNCTION actualizar_correlativo(
    p_tipo_documento TEXT,
    p_serie_prefijo TEXT,
    p_sucursal_id TEXT
)
RETURNS VOID AS $$
BEGIN
    -- Intentar actualizar el correlativo existente
    UPDATE series_correlativos
    SET correlativo_actual = correlativo_actual + 1
    WHERE tipo_documento = p_tipo_documento
      AND serie_prefijo = p_serie_prefijo
      AND sucursal_id = p_sucursal_id::INTEGER;

    -- Si no se actualizó ninguna fila (porque no existía), insertar una nueva
    IF NOT FOUND THEN
        INSERT INTO series_correlativos (tipo_documento, serie, correlativo_actual, serie_prefijo, sucursal_id)
        VALUES (p_tipo_documento, 1, 1, p_serie_prefijo, p_sucursal_id::INTEGER);
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Funciones para gestionar usuarios
CREATE OR REPLACE FUNCTION create_user_with_store(
    p_name TEXT,
    p_username TEXT,
    p_password TEXT,
    p_role TEXT,
    p_tienda_id INTEGER DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
    INSERT INTO users (name, username, password, role, tienda_id)
    VALUES (p_name, p_username, p_password, p_role, p_tienda_id);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_user(
    p_user_id INTEGER,
    p_name TEXT,
    p_username TEXT,
    p_role TEXT,
    p_password TEXT,
    p_tienda_id INTEGER DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
    UPDATE users
    SET
        name = p_name,
        username = p_username,
        role = p_role,
        password = COALESCE(p_password, password), -- Actualiza la contraseña solo si se proporciona una nueva
        tienda_id = p_tienda_id
    WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION delete_user(p_user_id INTEGER)
RETURNS VOID AS $$
BEGIN
    DELETE FROM users WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql;


-- Funciones para gestionar sucursales
CREATE OR REPLACE FUNCTION create_branch(
    p_name TEXT,
    p_direccion TEXT,
    p_district TEXT,
    p_province TEXT,
    p_department TEXT,
    p_phone TEXT,
    p_email TEXT,
    p_serie_prefijo TEXT,
    p_razon_social TEXT,
    p_ruc TEXT
)
RETURNS VOID AS $$
BEGIN
    INSERT INTO empresas (name, direccion, district, province, department, phone, email, serie_prefijo, razon_social, ruc)
    VALUES (p_name, p_direccion, p_district, p_province, p_department, p_phone, p_email, p_serie_prefijo, p_razon_social, p_ruc);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_branch(
    p_id INTEGER,
    p_name TEXT,
    p_direccion TEXT,
    p_district TEXT,
    p_province TEXT,
    p_department TEXT,
    p_phone TEXT,
    p_email TEXT,
    p_serie_prefijo TEXT,
    p_razon_social TEXT,
    p_ruc TEXT
)
RETURNS VOID AS $$
BEGIN
    UPDATE empresas
    SET
        name = p_name,
        direccion = p_direccion,
        district = p_district,
        province = p_province,
        department = p_department,
        phone = p_phone,
        email = p_email,
        serie_prefijo = p_serie_prefijo,
        razon_social = p_razon_social,
        ruc = p_ruc
    WHERE id = p_id;
END;
$$ LANGUAGE plpgsql;

-- Funciones para gestionar clientes
CREATE OR REPLACE FUNCTION create_client(
    p_code TEXT,
    p_num_doc TEXT,
    p_name TEXT,
    p_email TEXT,
    p_phone TEXT,
    p_address TEXT,
    p_ubigeo TEXT
)
RETURNS VOID AS $$
BEGIN
    INSERT INTO clients (code, num_doc, name, email, phone, address, ubigeo)
    VALUES (p_code, p_num_doc, p_name, p_email, p_phone, p_address, p_ubigeo);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_client(
    p_id INTEGER,
    p_code TEXT,
    p_num_doc TEXT,
    p_name TEXT,
    p_email TEXT,
    p_phone TEXT,
    p_address TEXT,
    p_ubigeo TEXT
)
RETURNS VOID AS $$
BEGIN
    UPDATE clients
    SET
        code = p_code,
        num_doc = p_num_doc,
        name = p_name,
        email = p_email,
        phone = p_phone,
        address = p_address,
        ubigeo = p_ubigeo
    WHERE id = p_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION delete_client(p_id INTEGER)
RETURNS VOID AS $$
BEGIN
    DELETE FROM clients WHERE id = p_id;
END;
$$ LANGUAGE plpgsql;

-- Funciones para gestionar productos y paquetes
CREATE OR REPLACE FUNCTION delete_product(p_id INTEGER)
RETURNS VOID AS $$
BEGIN
    DELETE FROM products WHERE id = p_id;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION upsert_product_package(
    p_id INTEGER,
    p_product_id INTEGER,
    p_name TEXT,
    p_unit_amount INTEGER,
    p_price NUMERIC
)
RETURNS VOID AS $$
BEGIN
    IF p_id IS NULL THEN
        INSERT INTO product_packages(product_id, name, unit_amount, price)
        VALUES (p_product_id, p_name, p_unit_amount, p_price);
    ELSE
        UPDATE product_packages
        SET name = p_name, unit_amount = p_unit_amount, price = p_price
        WHERE id = p_id;
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION delete_product_package(p_package_id INTEGER)
RETURNS VOID AS $$
BEGIN
    DELETE FROM product_packages WHERE id = p_package_id;
END;
$$ LANGUAGE plpgsql;
