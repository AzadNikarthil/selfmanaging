# source scripts/env.sh — Android SDK + Maestro on PATH for this project
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$HOME/.maestro/bin:$PATH"
# Memory limits for Android builds (15 GB laptop OOM-crashed on 15 Dec 2026 building 4 ABIs on 12 cores):
export ORG_GRADLE_PROJECT_reactNativeArchitectures=x86_64   # emulator ABI only; drop for a release build
export GRADLE_OPTS="-Dorg.gradle.workers.max=4 -Dorg.gradle.jvmargs=-Xmx2048m"
export CMAKE_BUILD_PARALLEL_LEVEL=4 NINJAFLAGS=-j4
