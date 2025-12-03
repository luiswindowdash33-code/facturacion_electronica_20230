# 1. Etapa de Instalación de Dependencias
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install

# 2. Etapa de Construcción
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# 3. Etapa Final de Producción
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/public ./public
# Copia la aplicación standalone
COPY --from=builder /app/.next/standalone ./
# Copia los assets estáticos
COPY --from=builder /app/.next/static ./.next/static

# Expone el puerto que la aplicación usará
EXPOSE 8080

# El comando para iniciar la aplicación. Next.js usará el puerto del package.json.
CMD ["npm", "start"]
