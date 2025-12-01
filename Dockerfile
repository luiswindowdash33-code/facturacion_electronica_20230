# === Fase de Dependencias ===
# Usamos una imagen ligera de Node.js
FROM node:20-alpine AS deps

# Establecemos el directorio de trabajo dentro del contenedor
WORKDIR /app

# Copiamos los archivos de definición de dependencias
COPY package.json ./

# Instalamos solo las dependencias de producción para mantener la imagen ligera
RUN npm install --only=production

# === Fase de Construcción (Builder) ===
# Usamos la misma imagen para construir la aplicación
FROM node:20-alpine AS builder
WORKDIR /app

# Copiamos las dependencias ya instaladas de la fase anterior
COPY --from=deps /app/node_modules ./node_modules
# Copiamos todo el resto del código del proyecto
COPY . .

# Creamos la compilación de producción de Next.js
RUN npm run build

# === Fase Final (Runner) ===
# Usamos una imagen final aún más ligera para ejecutar la aplicación
FROM node:20-alpine AS runner
WORKDIR /app

# Establecemos el entorno a "producción"
ENV NODE_ENV=production

# Copiamos los archivos necesarios para ejecutar la aplicación desde la fase de construcción
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Exponemos el puerto 3000, que es el que Next.js usa por defecto
EXPOSE 3000

# El comando para iniciar la aplicación
CMD ["node", "server.js"]
