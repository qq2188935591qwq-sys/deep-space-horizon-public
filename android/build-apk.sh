#!/usr/bin/env bash
#
# 《Deep Space: Horizon》— 从零构建可安装的签名 APK
# ---------------------------------------------------------------------------
# 不依赖 Gradle / Capacitor / AndroidX，只用最小工具链：
#   node(打包 Web 资源) + aapt2(资源) + javac(编译) + d8(转 dex)
#   + zipalign(对齐) + apksigner(签名)
#
# 用法：
#   android/build-apk.sh                # 正常构建（工具链缺失时报错并给出安装命令）
#   android/build-apk.sh --bootstrap    # 先自动安装缺失的工具链，再构建
#   android/build-apk.sh --clean        # 先清空 build/ 再构建
#
# 产物：<项目根>/build/deep-space-horizon-1.0.11.apk
#
# 本机（aarch64 Debian trixie / Android proot）的三个特殊点，脚本已自动处理：
#   1. 无 root：JDK / qemu / amd64 sysroot 全部用 `apt-get download` + `dpkg-deb -x`
#      解包到 /opt 下，不写系统目录。
#   2. build-tools 里的 aapt2 / zipalign 只有 x86_64 ELF，用 qemu-x86_64-static
#      + amd64 sysroot 透明代理（见 run_aapt2 / run_zipalign）。
#   3. build-tools 34.0.0 自带的 d8(R8 8.2.2) 在 JDK21 javac 生成的匿名内部类上会
#      抛 NPE，因此优先使用独立的 r8.jar（8.7.18），缺失时自动下载。
#
set -euo pipefail

# ---------------------------------------------------------------------------
# 0. 路径与可调参数
# ---------------------------------------------------------------------------
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$PROJECT_ROOT/android"
BUILD_DIR="${HORIZON_BUILD_DIR:-$PROJECT_ROOT/build}"
RES_DIR="$ANDROID_DIR/res"
ASSETS_DIR="$ANDROID_DIR/assets"          # aapt2 link -A 直接吃这个目录 → assets/www/**
MANIFEST="$ANDROID_DIR/AndroidManifest.xml"
JAVA_SRC="$ANDROID_DIR/java/com/deepspace/horizon/MainActivity.java"
KEYSTORE="$ANDROID_DIR/keystore/deepspace.keystore"
KEY_ALIAS="deepspace"
KEY_PASS="android"
STORE_PASS="android"

APP_NAME="deep-space-horizon"
# ⚠️ 这两个值只用于【APK 文件名】。包内真正的 versionCode/versionName 来自
#    android/AndroidManifest.xml —— aapt2 link 的 --version-code 盖不住它。
#    改版本号时两处都要改，否则装上去还是旧版号、覆盖安装会被系统拦。
VERSION_NAME="1.0.11"
VERSION_CODE="12"
MIN_SDK="24"
TARGET_SDK="34"
BT_VERSION="34.0.0"

APK_OUT="$BUILD_DIR/${APP_NAME}-${VERSION_NAME}.apk"

# 工具链位置（可用环境变量覆盖）
JDK_HOME="${JAVA_HOME:-/opt/jdk21/usr/lib/jvm/java-21-openjdk-arm64}"
JDK_PREFIX="${HORIZON_JDK_PREFIX:-/opt/jdk21}"   # JDK deb 解包根
SDK="${ANDROID_SDK_ROOT:-/opt/android-sdk}"
QEMU_BIN="${QEMU_X86_64:-/opt/qemu/usr/bin/qemu-x86_64-static}"
SYSROOT="${AMD64_SYSROOT:-/opt/amd64-root}"
DL_DIR="${HORIZON_DL_DIR:-/tmp/horizon-dl}"
QEMU_PREFIX="${HORIZON_QEMU_PREFIX:-/opt/qemu}"
R8_VERSION="8.7.18"
R8_JAR="$SDK/r8/r8-$R8_VERSION.jar"

CMDLINE_TOOLS_ZIP="commandlinetools-linux-11076708_latest.zip"
PLATFORM_ZIP="platform-34-ext7_r03.zip"
BUILD_TOOLS_ZIP="build-tools_r34-linux.zip"
REPO_BASE="https://dl.google.com/android/repository"
MAVEN_R8_BASE="https://dl.google.com/dl/android/maven2/com/android/tools/r8"

BT_DIR="$SDK/build-tools/$BT_VERSION"
PLATFORM_DIR="$SDK/platforms/android-$TARGET_SDK"
ANDROID_JAR="$PLATFORM_DIR/android.jar"

DO_BOOTSTRAP=0
DO_CLEAN=0
for arg in "$@"; do
  case "$arg" in
    --bootstrap) DO_BOOTSTRAP=1 ;;
    --clean)     DO_CLEAN=1 ;;
    -h|--help)   sed -n '2,26p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "未知参数: $arg（可用：--bootstrap --clean）" >&2; exit 2 ;;
  esac
done

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m  ! %s\033[0m\n' "$*" >&2; }
die()  { printf '\033[1;31m  ✗ %s\033[0m\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------------------
# 1. 工具链自举（--bootstrap）——全部无需 root
# ---------------------------------------------------------------------------
apt_get_deb() {  # apt_get_deb <目标目录> <包名...>
  local dest="$1"; shift
  mkdir -p "$dest"
  ( cd "$dest" && DEBIAN_FRONTEND=noninteractive apt-get download "$@" )
}

fix_jdk_symlinks() {  # Debian 的 JDK 里有指向 /etc/... 的绝对符号链接，解包后需要落地
  local link target cand fixed=0
  while IFS= read -r link; do
    target="$(readlink "$link")"
    cand="$JDK_PREFIX$target"
    if [ -e "$cand" ]; then
      rm -f "$link"; cp -L "$cand" "$link"; fixed=$((fixed + 1))
    fi
  done < <(find "$JDK_PREFIX" -xtype l 2>/dev/null || true)
  [ "$fixed" -gt 0 ] && echo "  修复 JDK 内部符号链接 $fixed 个"
  return 0
}

bootstrap_jdk() {
  log "安装 JDK 21（apt-get download + dpkg-deb -x，无需 root）"
  local d="$DL_DIR/jdk-debs"
  apt_get_deb "$d" openjdk-21-jdk-headless openjdk-21-jre-headless
  mkdir -p "$JDK_PREFIX"
  local f
  for f in "$d"/openjdk-21-*headless_*.deb; do dpkg-deb -x "$f" "$JDK_PREFIX"; done
  fix_jdk_symlinks
}

bootstrap_sdk() {
  log "安装 Android SDK 组件到 $SDK"
  mkdir -p "$DL_DIR" "$SDK/cmdline-tools" "$SDK/platforms" "$SDK/build-tools"
  local z
  for z in "$CMDLINE_TOOLS_ZIP" "$PLATFORM_ZIP" "$BUILD_TOOLS_ZIP"; do
    [ -s "$DL_DIR/$z" ] || curl -fSL --retry 3 -o "$DL_DIR/$z" "$REPO_BASE/$z"
  done
  rm -rf "$DL_DIR/x-cmdline" "$DL_DIR/x-platform" "$DL_DIR/x-bt"
  unzip -q -o "$DL_DIR/$CMDLINE_TOOLS_ZIP" -d "$DL_DIR/x-cmdline"
  unzip -q -o "$DL_DIR/$PLATFORM_ZIP"      -d "$DL_DIR/x-platform"
  unzip -q -o "$DL_DIR/$BUILD_TOOLS_ZIP"   -d "$DL_DIR/x-bt"
  rm -rf "$SDK/cmdline-tools/latest" "$PLATFORM_DIR" "$BT_DIR"
  mv "$DL_DIR/x-cmdline/cmdline-tools" "$SDK/cmdline-tools/latest"
  mv "$DL_DIR"/x-platform/android-* "$PLATFORM_DIR"
  mv "$DL_DIR"/x-bt/android-* "$BT_DIR"        # zip 内目录名是 android-14，统一改成 34.0.0
}

bootstrap_qemu() {
  log "安装 qemu-user-static（x86_64 模拟）到 $QEMU_PREFIX"
  local d="$DL_DIR/qemu-debs"
  apt_get_deb "$d" qemu-user-static:arm64 qemu-user:arm64
  mkdir -p "$QEMU_PREFIX"
  local f
  for f in "$d"/qemu-user*.deb; do dpkg-deb -x "$f" "$QEMU_PREFIX"; done
}

bootstrap_sysroot() {
  log "安装 amd64 运行库 sysroot 到 $SYSROOT"
  dpkg --add-architecture amd64 || true
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
  local d="$DL_DIR/amd64-debs"
  apt_get_deb "$d" libc6:amd64 libstdc++6:amd64 zlib1g:amd64 libgcc-s1:amd64
  mkdir -p "$SYSROOT"
  local f
  for f in "$d"/*.deb; do dpkg-deb -x "$f" "$SYSROOT"; done
  # qemu 会去找 /lib64/ld-linux-x86-64.so.2，而 Debian 13 是 merged-usr 布局
  mkdir -p "$SYSROOT/lib64" "$SYSROOT/lib"
  cp -f "$SYSROOT/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2" "$SYSROOT/lib64/" 2>/dev/null || true
  ln -sfn ../usr/lib/x86_64-linux-gnu "$SYSROOT/lib/x86_64-linux-gnu"
}

bootstrap_r8() {
  log "下载独立 R8 $R8_VERSION（替代 build-tools 自带的 d8）"
  mkdir -p "$(dirname "$R8_JAR")"
  curl -fSL --retry 3 -o "$R8_JAR" "$MAVEN_R8_BASE/$R8_VERSION/r8-$R8_VERSION.jar"
}

# ---------------------------------------------------------------------------
# 2. 工具链检查（缺失时可 --bootstrap 自动补齐）
# ---------------------------------------------------------------------------
missing=""
add_missing() { case " $missing " in *" $1 "*) ;; *) missing="$missing $1" ;; esac; }
[ -x "$JDK_HOME/bin/javac" ]       || add_missing jdk
[ -f "$ANDROID_JAR" ]              || add_missing platform
[ -x "$BT_DIR/aapt2" ]             || add_missing build-tools
[ -x "$BT_DIR/zipalign" ]          || add_missing build-tools
[ -f "$BT_DIR/lib/apksigner.jar" ] || add_missing build-tools

if [ -n "${missing// /}" ] && [ "$DO_BOOTSTRAP" = "1" ]; then
  case " $missing " in *" jdk "*)                          bootstrap_jdk ;; esac
  case " $missing " in *" platform "*|*" build-tools "*)   bootstrap_sdk ;; esac
  missing=""
fi

# 独立 R8：不是硬依赖（缺失时退回 build-tools 自带的 d8.jar），但自带的那个
# 在匿名内部类上会 NPE，所以 --bootstrap 时一并装上
if [ ! -f "$R8_JAR" ] && [ "$DO_BOOTSTRAP" = "1" ]; then
  bootstrap_r8
fi

# qemu / sysroot 只在需要模拟 x86_64 时才是硬依赖，下面探测到再说

if [ -n "${missing// /}" ]; then
  cat >&2 <<EOF

  ✗ 工具链不完整，缺少:${missing}

  请任选其一：
    a) 直接自举（无需 root，约 250 MB 下载）：
         android/build-apk.sh --bootstrap
    b) 手工安装（本机为 aarch64 + 无 root，故用 deb 解包而非 apt-get install）：
         # JDK 21
         mkdir -p $DL_DIR/jdk-debs && cd $DL_DIR/jdk-debs
         apt-get download openjdk-21-jdk-headless openjdk-21-jre-headless
         for f in *.deb; do dpkg-deb -x "\$f" $JDK_PREFIX; done
         # Android SDK
         curl -O $REPO_BASE/$CMDLINE_TOOLS_ZIP
         curl -O $REPO_BASE/$PLATFORM_ZIP
         curl -O $REPO_BASE/$BUILD_TOOLS_ZIP
         # 解压 cmdline-tools → $SDK/cmdline-tools/latest
         # 解压 platform-34-*.zip → $PLATFORM_DIR
         # 解压 build-tools_r34-linux.zip（内含 android-14/）→ $BT_DIR
   详见 android/README.md

EOF
  exit 1
fi

JAVA="$JDK_HOME/bin/java"
JAVAC="$JDK_HOME/bin/javac"
KEYTOOL="$JDK_HOME/bin/keytool"
NODE_BIN="${NODE_BIN:-$(command -v node)}"

command -v "$NODE_BIN" >/dev/null || die "找不到 node（打包 Web 资源需要）"

# ---------------------------------------------------------------------------
# 3. aapt2 / zipalign：arch 探测 + qemu 透明代理
# ---------------------------------------------------------------------------
elf_machine() {  # 读 ELF e_machine（偏移 18，2 字节小端）
  local m
  m="$(od -An -tx1 -j18 -N2 "$1" | tr -d ' \n')"
  case "$m" in
    3e00) echo "x86_64" ;;
    b700) echo "aarch64" ;;
    *)    echo "unknown($m)" ;;
  esac
}

HOST_ARCH="$(uname -m)"
NEED_QEMU=0
for tool in "$BT_DIR/aapt2" "$BT_DIR/zipalign"; do
  [ "$(elf_machine "$tool")" = "$HOST_ARCH" ] || NEED_QEMU=1
done

if [ "$NEED_QEMU" = "1" ]; then
  if [ ! -x "$QEMU_BIN" ] || [ ! -e "$SYSROOT/lib64/ld-linux-x86-64.so.2" ]; then
    if [ "$DO_BOOTSTRAP" = "1" ]; then
      [ -x "$QEMU_BIN" ] || bootstrap_qemu
      [ -e "$SYSROOT/lib64/ld-linux-x86-64.so.2" ] || bootstrap_sysroot
    else
      die "build-tools 的 aapt2/zipalign 是 x86_64 ELF，需要 qemu 模拟：
       apt-get download qemu-user-static:arm64 qemu-user:arm64 && for f in *.deb; do dpkg-deb -x \$f /opt/qemu; done
       dpkg --add-architecture amd64 && apt-get update
       apt-get download libc6:amd64 libstdc++6:amd64 zlib1g:amd64 libgcc-s1:amd64
       for f in *.deb; do dpkg-deb -x \$f $SYSROOT; done
       mkdir -p $SYSROOT/lib64 && cp $SYSROOT/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2 $SYSROOT/lib64/
      （或直接：android/build-apk.sh --bootstrap）"
    fi
  fi
fi

run_aapt2() {
  if [ "$NEED_QEMU" = "1" ]; then "$QEMU_BIN" -L "$SYSROOT" "$BT_DIR/aapt2" "$@"
  else "$BT_DIR/aapt2" "$@"; fi
}
run_zipalign() {
  if [ "$NEED_QEMU" = "1" ]; then "$QEMU_BIN" -L "$SYSROOT" "$BT_DIR/zipalign" "$@"
  else "$BT_DIR/zipalign" "$@"; fi
}

# ---------------------------------------------------------------------------
# 4. d8：优先独立 r8.jar（见文件头说明 3）
# ---------------------------------------------------------------------------
D8_JAR=""
for cand in "$R8_JAR" "$SDK/r8/r8.jar" "$BT_DIR/lib/d8.jar"; do
  [ -f "$cand" ] && D8_JAR="$cand" && break
done
if [ "$D8_JAR" = "$BT_DIR/lib/d8.jar" ]; then
  warn "使用 build-tools 自带的 d8.jar（R8 8.2.2）：若源码里含匿名内部类会 NPE，建议下载独立 r8"
  warn "  curl -o $R8_JAR $MAVEN_R8_BASE/$R8_VERSION/r8-$R8_VERSION.jar"
fi
[ -n "$D8_JAR" ] || die "找不到 d8.jar / r8.jar"

# ---------------------------------------------------------------------------
# 5. 开始构建
# ---------------------------------------------------------------------------
log "工具链"
echo "  项目根        : $PROJECT_ROOT"
echo "  JAVA_HOME     : $JDK_HOME"
echo "  Android SDK   : $SDK (platform $TARGET_SDK / build-tools $BT_VERSION)"
echo "  aapt2         : $BT_DIR/aapt2 [$(elf_machine "$BT_DIR/aapt2")]$([ "$NEED_QEMU" = 1 ] && echo " → qemu 模拟")"
echo "  zipalign      : $BT_DIR/zipalign [$(elf_machine "$BT_DIR/zipalign")]$([ "$NEED_QEMU" = 1 ] && echo " → qemu 模拟")"
echo "  d8            : $D8_JAR"
"$JAVA" -version 2>&1 | sed 's/^/  java          : /'

if [ "$DO_CLEAN" = "1" ]; then rm -rf "$BUILD_DIR"; fi
mkdir -p "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/gen"

# --- 5.1 Web 资源 → android/assets/www/ ------------------------------------
log "1/8 同步 Web 资源 (node tools/build-android.mjs)"
( cd "$PROJECT_ROOT" && "$NODE_BIN" tools/build-android.mjs )
[ -f "$ASSETS_DIR/www/index.html" ] || die "android/assets/www/index.html 不存在，Web 资源同步失败"

# --- 5.2 图标各密度 ---------------------------------------------------------
log "2/8 生成各密度图标"
if [ "$ANDROID_DIR/tools/gen-icons.mjs" -nt "$RES_DIR/mipmap-mdpi/ic_launcher.png" ] 2>/dev/null \
   || [ ! -f "$RES_DIR/mipmap-mdpi/ic_launcher.png" ] \
   || [ ! -f "$RES_DIR/mipmap-xxxhdpi/ic_launcher.png" ]; then
  ( cd "$PROJECT_ROOT" && "$NODE_BIN" android/tools/gen-icons.mjs )
else
  echo "  已是最新，跳过（删除 res/mipmap-*/ic_launcher.png 可强制重建）"
fi

# --- 5.3 签名密钥 -----------------------------------------------------------
log "3/8 准备签名密钥"
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  "$KEYTOOL" -genkeypair -v \
    -keystore "$KEYSTORE" -storetype PKCS12 \
    -alias "$KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$STORE_PASS" -keypass "$KEY_PASS" \
    -dname "CN=DeepSpaceHorizon, OU=Dev, O=DeepSpaceHorizon, C=CN" >/dev/null
  echo "  已生成 $KEYSTORE（alias=$KEY_ALIAS, storepass/keypass=$KEY_PASS）"
else
  echo "  复用已有 $KEYSTORE"
fi

# --- 5.4 aapt2 compile ------------------------------------------------------
log "4/8 aapt2 compile（资源 → res.zip）"
run_aapt2 compile --dir "$RES_DIR" -o "$BUILD_DIR/res.zip"
unzip -l "$BUILD_DIR/res.zip" | tail -3

# --- 5.5 aapt2 link ---------------------------------------------------------
log "5/8 aapt2 link（资源 + manifest + assets → base.apk）"
# 注意：编译好的 res.zip 必须作为「位置参数」传入（主资源集）；
#      用 -R 会被当成 overlay，报 "does not override an existing resource"。
run_aapt2 link \
  -o "$BUILD_DIR/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$MANIFEST" \
  "$BUILD_DIR/res.zip" \
  --java "$BUILD_DIR/gen" \
  -A "$ASSETS_DIR" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME"
echo "  base.apk 内含 $(unzip -l "$BUILD_DIR/base.apk" | tail -1 | awk '{print $2}') 个条目"

# --- 5.6 javac + d8 ---------------------------------------------------------
log "6/8 javac + d8（Java → classes.dex）"
mapfile -t JAVA_FILES < <(printf '%s\n' "$JAVA_SRC"; find "$BUILD_DIR/gen" -name '*.java')
"$JAVAC" -encoding UTF-8 -source 8 -target 8 -Xlint:-options \
  -bootclasspath "$ANDROID_JAR" -cp "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" "${JAVA_FILES[@]}"

mapfile -t CLASS_FILES < <(find "$BUILD_DIR/classes" -name '*.class' | sort)
[ "${#CLASS_FILES[@]}" -gt 0 ] || die "javac 没有产出任何 class"
rm -rf "$BUILD_DIR/dex"; mkdir -p "$BUILD_DIR/dex"
"$JAVA" -cp "$D8_JAR" com.android.tools.r8.D8 \
  --release --lib "$ANDROID_JAR" --min-api "$MIN_SDK" \
  --output "$BUILD_DIR/dex" "${CLASS_FILES[@]}"
echo "  classes.dex $(stat -c%s "$BUILD_DIR/dex/classes.dex") 字节"
strings "$BUILD_DIR/dex/classes.dex" 2>/dev/null | grep -q 'MainActivity' \
  || grep -aq 'MainActivity' "$BUILD_DIR/dex/classes.dex" \
  || die "classes.dex 里找不到 MainActivity，dex 生成异常"

# --- 5.7 classes.dex 合并进 base.apk（保留各条目原有压缩方式） --------------
log "7/8 合并 classes.dex → APK"
python3 - "$BUILD_DIR/base.apk" "$BUILD_DIR/dex/classes.dex" "$BUILD_DIR/unsigned.apk" <<'PY'
import sys, zipfile
base, dex, out = sys.argv[1], sys.argv[2], sys.argv[3]
with zipfile.ZipFile(base) as zin, zipfile.ZipFile(out, "w") as zout:
    for item in zin.infolist():
        zi = zipfile.ZipInfo(item.filename, date_time=item.date_time)
        zi.compress_type = item.compress_type      # resources.arsc / png 保持 Stored
        zi.external_attr = item.external_attr
        zi.internal_attr = item.internal_attr
        zi.create_system = item.create_system
        zout.writestr(zi, zin.read(item.filename))
    zi = zipfile.ZipInfo("classes.dex", date_time=(1980, 1, 1, 0, 0, 0))
    zi.compress_type = zipfile.ZIP_DEFLATED
    zi.external_attr = 0o644 << 16
    zout.writestr(zi, open(dex, "rb").read())
print("  合并完成：%s (%d 字节)" % (out, __import__("os").path.getsize(out)))
PY

# --- 5.8 zipalign + apksigner ----------------------------------------------
log "8/8 zipalign + apksigner"
run_zipalign -f -p 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"
rm -f "$APK_OUT"
"$JAVA" -jar "$BT_DIR/lib/apksigner.jar" sign \
  --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$STORE_PASS" --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$APK_OUT" "$BUILD_DIR/aligned.apk"
echo "  签名通过：$(stat -c%s "$APK_OUT") 字节"

# ---------------------------------------------------------------------------
# 6. 验证
# ---------------------------------------------------------------------------
log "验证"

echo "--- apksigner verify ---"
"$JAVA" -jar "$BT_DIR/lib/apksigner.jar" verify --verbose --print-certs "$APK_OUT"

echo
echo "--- aapt2 dump badging（关键行）---"
run_aapt2 dump badging "$APK_OUT" | grep -E "^(package|application-label|application-icon-|launchable-activity|sdkVersion|targetSdkVersion|uses-permission|uses-feature)" || true

echo
echo "--- APK 内容抽查 ---"
for entry in classes.dex AndroidManifest.xml resources.arsc assets/www/index.html; do
  if unzip -l "$APK_OUT" | grep -q " $entry\$"; then echo "  ✓ $entry"; else die "APK 缺少 $entry"; fi
done

# Web 资源完整性：APK 里的 assets/www/** 必须和 android/assets/www/** 一一对应
# （Web 端由另一个人并行开发，文件清单随时会变，所以这里动态比对而不是写死文件名）
python3 - "$APK_OUT" "$ASSETS_DIR/www" <<'PY'
import os, sys, zipfile
apk, srcdir = sys.argv[1], sys.argv[2]
names = {n for n in zipfile.ZipFile(apk).namelist()
         if n.startswith("assets/www/") and not n.endswith("/")}
want = set()
for root, _dirs, files in os.walk(srcdir):
    for f in files:
        rel = os.path.relpath(os.path.join(root, f), srcdir).replace(os.sep, "/")
        want.add("assets/www/" + rel)
missing, extra = sorted(want - names), sorted(names - want)
print("  assets/www: 源目录 %d 个文件，APK 内 %d 个" % (len(want), len(names)))
if missing:
    print("  ✗ APK 中缺失 %d 个：" % len(missing))
    for m in missing[:10]:
        print("      " + m)
    sys.exit(1)
if extra:
    print("  ! APK 中多出 %d 个（源目录已删除？）：%s" % (len(extra), extra[:5]))
print("  ✓ 全部 Web 资源已打包进 assets/www/")
PY

echo
echo "--- zip 对齐检查 ---"
run_zipalign -c -v 4 "$APK_OUT" | tail -3

echo
printf '\033[1;32m  APK 构建成功 → %s (%s 字节 / %s)\033[0m\n' \
  "$APK_OUT" "$(stat -c%s "$APK_OUT")" "$(du -h "$APK_OUT" | cut -f1)"
echo "  安装：adb install -r \"$APK_OUT\""
