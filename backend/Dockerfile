FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY src ./src
RUN mkdir out && javac -d out $(find src/main -name "*.java")

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/out ./out
ENV PORT=8080
EXPOSE 8080
USER 10001
# The instance has a fraction of a CPU, so the JVM would run a single virtual-thread carrier: give it a few, so one
# slow blocking call can never stall every request (and the health check) at once.
CMD ["java", "-XX:ActiveProcessorCount=2", "-Djdk.virtualThreadScheduler.parallelism=4", "-Djdk.virtualThreadScheduler.maxPoolSize=64", "-cp", "out", "com.quantera.Main"]
