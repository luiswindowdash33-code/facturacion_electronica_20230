# 1. Usar una imagen base ligera con Node.js
# Esto nos da un entorno Linux listo para ejecutar aplicaciones basadas en JavaScript/Node.
FROM node:20-slim

# 2. Crear un directorio de trabajo dentro del contenedor
# Aquí es donde vivirá y se ejecutará nuestra aplicación.
WORKDIR /app

# 3. Instalar herramientas necesarias para descargar y descomprimir
# wget: para descargar archivos desde una URL.
# unzip: para descomprimir archivos .zip.
RUN apt-get update && apt-get install -y wget unzip

# 4. Descargar el ejecutable del puente de WhatsApp para Linux desde la URL oficial
# Reemplazar "URL_DEL_EJECUTABLE_LINUX" con el enlace de descarga real proporcionado por APISPERU.
# La opción -O lo guarda con un nombre específico para que sea fácil de encontrar.
RUN wget -O whatsapp-bridge.zip "https://URL_DEL_EJECUTABLE_LINUX_DE_APISPERU"

# 5. Descomprimir el archivo descargado
RUN unzip whatsapp-bridge.zip

# 6. Comando final para ejecutar el programa
# Render ejecutará este comando para iniciar el servicio y lo mantendrá corriendo.
# Reemplazar "nombre-del-ejecutable" con el nombre real del archivo después de descomprimirlo.
# Los valores como el token se pasarán como variables de entorno seguras en Render, no directamente aquí.
CMD ["./nombre-del-ejecutable-linux", "--alguna-opcion-necesaria"]
