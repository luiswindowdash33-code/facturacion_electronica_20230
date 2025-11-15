# Usamos una imagen base ligera de Linux
FROM debian:bullseye-slim

# Establecemos el directorio de trabajo dentro del contenedor
WORKDIR /app

# Actualizamos la lista de paquetes e instalamos wget y ca-certificates para poder descargar archivos de forma segura
RUN apt-get update && \
    apt-get install -y wget ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Descargamos el ejecutable de WhatsApp desde la URL proporcionada
RUN wget -O whatsapp-linux-amd64 "https://github.com/apis-net-pe/whatsapp-client/releases/download/v1.0.0/whatsapp-linux-amd64"

# Le damos permisos de ejecución al archivo descargado
RUN chmod +x whatsapp-linux-amd64

# El comando final que se ejecutará cuando el contenedor inicie.
# Este comando inicia el puente de WhatsApp.
# Las credenciales (usuario, contraseña, número) se proporcionarán como
# variables de entorno directamente en la configuración del servicio de Render.
CMD ["./whatsapp-linux-amd64"]
