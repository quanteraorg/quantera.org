#!/bin/sh
# Compile everything and run the 108 checks against fake provider servers (no keys, no internet)
set -e
rm -rf out && mkdir out
javac -d out $(find src -name "*.java")
java -Xmx224m -XX:+UseSerialGC -XX:MinHeapFreeRatio=20 -XX:MaxHeapFreeRatio=40 -XX:ReservedCodeCacheSize=64m -XX:MaxDirectMemorySize=32m -cp out com.quantera.TestMain  # the production heap, so a memory regression fails here
