# Stage 1: Build Spring Boot JAR with Maven
FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace

COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -B dependency:go-offline

COPY src/ src/
RUN ./mvnw -B package -DskipTests

# Stage 2: Lightweight JRE 25 Runtime
FROM eclipse-temurin:25-jre AS runtime
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system appgroup \
    && useradd --system --gid appgroup --home-dir /app --shell /sbin/nologin appuser \
    && mkdir -p /app/uploads \
    && chown -R appuser:appgroup /app

COPY --from=build /workspace/target/chatapp-*.jar /app/app.jar
RUN chown appuser:appgroup /app/app.jar

ENV UPLOAD_DIR=/app/uploads
ENV TZ=Asia/Ho_Chi_Minh

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
    CMD curl -fsS http://localhost:${PORT:-8080}/api/auth/health || exit 1

ENTRYPOINT ["java", "-Duser.timezone=Asia/Ho_Chi_Minh", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/app.jar"]
