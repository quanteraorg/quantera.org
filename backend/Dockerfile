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
# Memory: without -Xmx the JVM takes a quarter of the 512 MB container (123 MB), filled up, and froze for 15-27 s in
# garbage collection until the health check failed. 256 MB of heap plus about 140 MB of non-heap stays under 512 MB.
# Serial GC is the cheapest on a fraction of a CPU, and on an OutOfMemoryError the process exits at once so Render
# restarts it cleanly instead of leaving a server with dead threads.
CMD ["java", "-Xms64m", "-Xmx256m", "-XX:+UseSerialGC", "-XX:MaxMetaspaceSize=96m", "-XX:+ExitOnOutOfMemoryError", "-XX:ActiveProcessorCount=2", "-Djdk.virtualThreadScheduler.parallelism=4", "-Djdk.virtualThreadScheduler.maxPoolSize=64", "-cp", "out", "com.quantera.Main"]
