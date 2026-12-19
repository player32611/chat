# ---- 构建阶段：编译 H5 ----
FROM node:20-alpine AS build
WORKDIR /build

COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

COPY . .

# 可被 docker-compose 的 build.args 覆盖；默认留空 = H5 同源部署
ARG VITE_API_BASE_URL=
ARG VITE_WS_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_WS_URL=${VITE_WS_URL}

RUN yarn build:h5

# ---- 运行阶段：Nginx 托管静态资源并反代后端 ----
FROM nginx:1.27-alpine

COPY --from=build /build/dist/build/h5 /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
