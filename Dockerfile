# === Etapa 1: Definir el Entorno Base ===
# Usamos una imagen oficial de Node.js que incluye un sistema operativo Linux.
# Esto nos da un entorno limpio y predecible.
FROM node:20-slim

# === Etapa 2: Instalar Dependencias del Sistema ===
# Instalamos herramientas básicas como 'wget' para descargar archivos
# y 'unzip' para descomprimirlos. También instalamos librerías
# necesarias para que el navegador que usa WhatsApp Web funcione correctamente.
RUN apt-get update && apt-get install -y \
    wget \
    unzip \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libgbm1 \
    libasound2 \
    --no-install-recommends

# === Etapa 3: Preparar el Directorio de Trabajo ===
# Creamos una carpeta dentro del contenedor donde vivirá nuestra aplicación.
WORKDIR /app

# === Etapa 4: Descargar y Preparar el Puente de WhatsApp ===
# Aquí iría el enlace de descarga directo al programa que proporciona APISPERU.
# NOTA: Esta URL es un EJEMPLO. Deberá ser reemplazada por la URL real.
# Usamos 'wget' para descargarlo y 'unzip' para extraerlo.
# RUN wget -O whatsapp-bridge.zip "https://URL_DE_DESCARGA_DE_APISPERU/bridge.zip" && \
#     unzip whatsapp-bridge.zip && \
#     rm whatsapp-bridge.zip

# === Etapa 5: Exponer el Puerto ===
# La API del puente de WhatsApp necesita un "puerto" para escuchar las peticiones.
# Le decimos a Render que este servicio usará el puerto 3000.
EXPOSE 3000

# === Etapa 6: Comando de Ejecución ===
# Esta es la instrucción final. Le dice a Render qué comando ejecutar para iniciar
# el programa puente de WhatsApp y mantenerlo funcionando 24/7.
# NOTA: 'node index.js' es un EJEMPLO. El comando real dependerá
# de cómo se llame el archivo principal del programa de APISPERU.
# CMD ["node", "index.js"]

# --- Archivo de ejemplo ---
# Como no tenemos el ejecutable real, creamos un servidor simple de ejemplo
# para demostrar que el Dockerfile funciona.
# Esto será reemplazado cuando tengamos el programa de APISPERU.
COPY package.json .
RUN npm install
COPY . .
CMD ["node", "var/www/html/factura.php"]
