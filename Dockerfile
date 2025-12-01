# Etapa 1: Construcción (Builder)
# Usamos una imagen de Node.js completa para instalar dependencias y construir el proyecto.
FROM node:20-alpine AS builder

# Establecemos el directorio de trabajo dentro del contenedor
WORKDIR /app

# Copiamos los archivos de manifiesto del proyecto (package.json y package-lock.json)
COPY package*.json ./

# Instalamos las dependencias del proyecto
RUN npm install

# Copiamos el resto del código fuente del proyecto
COPY . .

# Construimos la aplicación de Next.js para producción
RUN npm run build

# Etapa 2: Producción (Runner)
# Usamos una imagen más ligera de Node.js para la versión final.
FROM node:20-alpine

# Establecemos el directorio de trabajo
WORKDIR /app

# Copiamos las dependencias de producción desde la etapa de construcción
COPY --from=builder /app/node_modules ./node_modules
# Copiamos el proyecto construido desde la etapa de construcción
COPY --from=builder /app/.next ./.next
# Copiamos los archivos de configuración de Next.js y el manifiesto
COPY next.config.ts .
COPY package.json .

# Exponemos el puerto 3000, que es el que usa Next.js para ejecutarse
EXPOSE 3000

# El comando para iniciar la aplicación cuando el contenedor se ejecute
CMD ["npm", "start"]
