# ---- 构建阶段：Maven 多模块打包 ----
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

# 先拷贝父 pom 与各模块，利用 Docker 层缓存
COPY pom.xml .
COPY chat-common chat-common
COPY chat-model chat-model
COPY chat-mapper chat-mapper
COPY chat-service chat-service
COPY chat-web chat-web

# -pl chat-web -am：只构建 chat-web 及其依赖模块；跳过测试
RUN mvn -q -pl chat-web -am clean package -DskipTests

# ---- 运行阶段：仅 JRE 21 ----
FROM eclipse-temurin:21-jre
WORKDIR /app

# 以非 root 用户运行
RUN groupadd -r app && useradd -r -g app app

COPY --from=build /build/chat-web/target/chat-web-*.jar app.jar

USER app
EXPOSE 8080

ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_OPTS="-Xms512m -Xmx1g"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
