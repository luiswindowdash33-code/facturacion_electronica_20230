# ---- Base ----
# Esta es la base con las dependencias que no cambian a menudo.
FROM node:20-alpine AS base
WORKDIR /app
COPY package.json ./
COPY package-lock.json ./

# ---- Dependencias ----
# Aquí solo instalamos las dependencias. Si no cambian, Docker usará la caché.
FROM base as deps
RUN npm install

# ---- Builder ----
# En esta etapa, construimos la aplicación.
FROM base as build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Esta variable de entorno es necesaria para el build si hay advertencias de linting
ENV NEXT_LINT_ERRORS_DISABLED=1
RUN npm run build

# ---- Runner ----
# Esta es la etapa final y la única que se usará para ejecutar la aplicación.
# Es muy ligera porque solo contiene los archivos necesarios.
FROM base as runner
WORKDIR /app
ENV NODE_ENV=production

# 1. Copia tu aplicación compilada desde la etapa 'build'.
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

# 2. Copia el archivo ubigeo-peru.json
COPY --from=build /app/src/lib/ubigeo-peru.json ./src/lib/ubigeo-peru.json

# 3. Define el puerto y arranca la aplicación.
EXPOSE 8080
ENV PORT 8080

# Este comando ejecuta el servidor de Next.js en modo standalone.
CMD ["node", "server.js"]
