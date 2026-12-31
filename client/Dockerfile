FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# Vite writes these into the bundle, so they are needed at build time.
ARG VITE_API_URL=""
ARG VITE_GOOGLE_CLIENT_ID=""
RUN npm run build

FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
