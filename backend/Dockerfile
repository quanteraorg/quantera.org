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
# garbage collection until the health check failed. At 256 MB the heap grew to its limit and never gave memory back, and
# the container reached 452 of 512 MB. So: a 224 MB heap that shrinks again when it is mostly empty (the FreeRatio flags),
# limits on compiled code and network buffers (their defaults are about 240 MB and the heap size), and two native memory
# pools instead of eight per CPU (MALLOC_ARENA_MAX). Measured with the test suite: 234 MB in use, was 336 MB.
# Serial GC is the cheapest on a fraction of a CPU, and on an OutOfMemoryError the process exits at once so Render
# restarts it cleanly instead of leaving a server with dead threads.
ENV MALLOC_ARENA_MAX=2
CMD ["java", "-Xms64m", "-Xmx224m", "-XX:+UseSerialGC", "-XX:MinHeapFreeRatio=20", "-XX:MaxHeapFreeRatio=40", "-XX:MaxMetaspaceSize=96m", "-XX:ReservedCodeCacheSize=64m", "-XX:MaxDirectMemorySize=32m", "-XX:+ExitOnOutOfMemoryError", "-XX:ActiveProcessorCount=2", "-Djdk.virtualThreadScheduler.parallelism=4", "-Djdk.virtualThreadScheduler.maxPoolSize=64", "-cp", "out", "com.quantera.Main"]
