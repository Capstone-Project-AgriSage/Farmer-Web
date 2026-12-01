ARG NODE_IMAGE=node:24-alpine
ARG NGINX_IMAGE=nginx:stable-alpine
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM ${NGINX_IMAGE}
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx/api-proxy.conf.template /etc/nginx/agrisage/api-proxy.conf.template
COPY deploy/nginx/40-agrisage-api-proxy.sh /docker-entrypoint.d/40-agrisage-api-proxy.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-agrisage-api-proxy.sh && chmod +x /docker-entrypoint.d/40-agrisage-api-proxy.sh
COPY --from=build /app/dist /usr/share/nginx/html
ENV API_UPSTREAM=
EXPOSE 8080
