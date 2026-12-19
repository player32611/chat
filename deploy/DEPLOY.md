# 部署到阿里云服务器

本项目前后端分离：后端 Spring Boot 3（Java 21）+ MySQL 8 + Redis + 阿里云 OSS/SMS，前端 uni-app（H5 / 小程序 / App）。这里提供两种后端部署方式，任选其一：

- **方式 A：Docker Compose 一键部署**（推荐，含 MySQL/Redis 容器，自包含）
- **方式 B：systemd 单 jar 部署**（无 Docker，连接自建或阿里云 RDS/云 Redis）

> 无论哪种方式，**上线前必须解决两件事**：① 接入真实阿里云短信（当前 `AliyunSmsSender` 只是占位，见下文）；② 轮换已泄露到仓库里的阿里云 OSS AccessKey / JWT 密钥。

---

## 0. 前置准备

1. 阿里云 ECS（Linux，建议 2C4G 起，Alibaba Cloud Linux / Ubuntu 22.04）。
2. 安全组放行：22（SSH）、80/443（Nginx）。**3306/6379/8080 只对内网/本机开，不要对公网开放**。
3. **域名 + ICP 备案**（大陆服务器用域名必须备案，周期最长，提前启动）。
4. 可选：阿里云 RDS MySQL、云数据库 Redis（替代自建，方式 B 更省事）。
5. 阿里云 OSS 已开通；短信需完成签名 + 模板审核（见 §5）。

---

## 1. 方式 A：Docker Compose 一键部署

### 1.1 安装 Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo systemctl enable --now docker
# 安装 compose 插件（新版 docker 自带，验证）
docker compose version
```

### 1.2 拉代码并填密钥

```bash
cd /opt
git clone <你的仓库地址> chat
cd chat
cp .env.example .env
vim .env   # 填写 MySQL/Redis/JWT/OSS 真实值（.env 已被 gitignore）
```

### 1.3 启动

```bash
docker compose up -d --build
docker compose ps        # 四个容器：chat-mysql / chat-redis / chat-backend / chat-frontend
docker compose logs -f backend   # 看后端日志
```

- 首次启动会自动用 `backend/sql/schema.sql` 建库建表（挂载到 mysql 的 `/docker-entrypoint-initdb.d/`）。
- 前端容器监听 **80** 端口，反代 `/api` 和 `/ws` 到后端；浏览器访问 `http://服务器IP` 即可（正式环境请接域名 + HTTPS，见 §4）。

### 1.4 升级

```bash
git pull
docker compose up -d --build
```

---

## 2. 方式 B：systemd 单 jar 部署（无 Docker）

### 2.1 安装运行时

```bash
# JDK 21（以 Ubuntu 为例）
sudo apt install -y openjdk-21-jre-headless
# MySQL 8 + Redis（或用阿里云 RDS/云 Redis，则跳过）
sudo apt install -y mysql-server redis-server
# 建库建表
mysql -u root -p < backend/sql/schema.sql
```

### 2.2 打包并部署

```bash
cd backend
mvn clean package -DskipTests
# 产物：chat-web/target/chat-web-1.0.0.jar
```

> 注意：本地 `mvn package` 会把 `application-dev.yml`（含本地密钥）一起打进 jar。**正式发布请用 Docker 构建出的 jar**（backend/.dockerignore 已排除 dev yml），或打包前先轮换 dev yml 里的密钥。

```bash
# 放到服务器
sudo mkdir -p /opt/chat
sudo cp chat-web/target/chat-web-1.0.0.jar /opt/chat/chat-backend.jar
sudo cp ../deploy/chat-backend.env.example /opt/chat/chat-backend.env
sudo vim /opt/chat/chat-backend.env   # 填写 DB/Redis/JWT/OSS 真实值
sudo useradd -r -s /usr/sbin/nologin chat   # 运行用户
sudo chown -R chat:chat /opt/chat
```

### 2.3 注册 systemd 服务

```bash
sudo cp ../deploy/chat-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now chat-backend
systemctl status chat-backend
journalctl -u chat-backend -f   # 看日志
```

若 MySQL/Redis 是同机 systemd 服务，取消 `chat-backend.service` 中 `After/Wants` 的注释。

### 2.4 前端 H5 + Nginx

```bash
cd frontend
yarn install
yarn build:h5    # 产物在 dist/build/h5
# 拷贝到服务器
scp -r dist/build/h5 root@服务器:/opt/chat/h5
# 服务器上配置 Nginx
sudo cp deploy/nginx-chat.conf /etc/nginx/conf.d/chat.conf
sudo vim /etc/nginx/conf.d/chat.conf   # 把 chat.example.com 换成你的域名
sudo nginx -t && sudo systemctl reload nginx
```

---

## 3. 前端地址如何配置

后端地址通过 Vite 环境变量注入，已提交两个环境文件：

- [frontend/.env.development](../frontend/.env.development)：开发环境，指向本机 8080，无需改动。
- [frontend/.env.production](../frontend/.env.production)：
  - **H5 同源部署**（本方案默认）：两个值都**留空**，运行时自动按当前域名推导 `https://域名` 和 `wss://域名/ws`。
  - **小程序 / App**：打包前把两个值改成正式域名，例如 `https://chat.example.com` 和 `wss://chat.example.com/ws`；小程序还需在微信后台配置 request/socket 合法域名（必须是备案过的 https 域名）。

代码入口：[frontend/src/utils/constants.ts](../frontend/src/utils/constants.ts)（`BASE_URL` / `WS_URL`）。

---

## 4. HTTPS（生产必做）

H5 要能用 `wss`，必须上 HTTPS。申请阿里云免费 SSL 证书后：

- **Docker 方式**：把证书挂进 `frontend` 容器，替换 `frontend/nginx.conf` 为带 443 的配置，并把 `docker-compose.yml` 中 frontend 端口改为 `443:443`。
- **systemd 方式**：`deploy/nginx-chat.conf` 已给出带注释的 443 配置，取消注释填证书路径即可。

---

## 5. ⚠️ 上线前必须处理

1. **接入真实短信**：`AliyunSmsSender`（非 dev 环境生效）目前只打日志不真发短信（[AliyunSmsSender.java](../backend/chat-service/src/main/java/com/chat/service/sms/AliyunSmsSender.java)）。不接好，生产环境用户收不到验证码、无法登录。需接入 `dysmsapi20170525` SDK（依赖已在 pom 里）+ 阿里云控制台完成短信签名与模板审核。
2. **轮换泄露密钥**：仓库内曾出现真实 OSS AccessKey / JWT 密钥，请在阿里云控制台**禁用并重新生成** AccessKey，同时换一个新的 JWT_SECRET。
3. **收窄 CORS**：后端 [WebConfig.java](../backend/chat-web/src/main/java/com/chat/web/config/WebConfig.java) 目前 `allowedOriginPatterns("*")`、[WebSocketConfig.java](../backend/chat-web/src/main/java/com/chat/web/config/WebSocketConfig.java) `setAllowedOrigins("*")`。同域反代后可改为白名单域名。

---

## 6. 已知限制

- **单实例部署**：在线状态与 WS 会话是内存实现（`WsSessionManager`），不能负载均衡水平扩容。要扩需先改造为 Redis pub/sub + 共享会话。
- **上传大小**：后端限 10MB，Nginx 已配 `client_max_body_size 20m` 兜底，保持一致。
- **数据库/Redis 备份**：正式上线后配置 MySQL 定时备份（`mysqldump` + crontab），Redis 数据（验证码/黑名单）可接受丢失。
