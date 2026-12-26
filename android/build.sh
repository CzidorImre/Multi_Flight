#!/usr/bin/env bash
# Packs dist/public (run "npm run build" first) into an Android app: app/multi-flight-VERSION.apk
#
#   KEYSTORE       the key the app is signed with. A phone only takes an update that has the same key, so keep it.
#                  Made on the first run when the file is not there yet
#   KEYSTORE_PASS  file with the password of that key, also made on the first run
#   GAME_SERVER    address of the game server the app tries first, for example http://192.168.1.20:8480/ (may be empty)
#   OUT            folder for the result, app when empty
#
# "build.sh key" only makes the key.
#
# Everything it needs comes with Debian and Ubuntu, there is no Android Studio and no licence to accept:
#   apt install openjdk-21-jdk-headless aapt dalvik-exchange zipalign apksigner libandroid-23-java zip
# android/docker.sh does the same without installing anything.
set -euo pipefail
cd "$(dirname "$0")/.."
KEYSTORE=${KEYSTORE:-android/app.keystore}; KEYSTORE_PASS=${KEYSTORE_PASS:-$KEYSTORE.password}; GAME_SERVER=${GAME_SERVER:-}; OUT=${OUT:-app}
LIB=${LIB:-/usr/share/java/com.android.android-23.jar}; PKG=io/github/czidorimre/multiflight; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
fail() { echo "build.sh: $*" >&2; exit 1; }

# the key
if [ ! -f "$KEYSTORE" ]; then
  [ ! -e "$KEYSTORE_PASS" ] || fail "$KEYSTORE is gone but its password is still there. Put the key back: with a new one, phones refuse the update"
  (umask 077; mkdir -p "$(dirname "$KEYSTORE")"; head -c 24 /dev/urandom | base64 | tr -d '+/=' >"$KEYSTORE_PASS"
   keytool -genkeypair -keystore "$KEYSTORE" -storetype PKCS12 -storepass:file "$KEYSTORE_PASS" -alias app -keyalg RSA -keysize 4096 -validity 20000 -dname "CN=Multi Flight" 2>/dev/null)
  echo "made a new key: $KEYSTORE"
fi
if [ "${1:-}" = key ]; then exit; fi

for t in javac java aapt2 dalvik-exchange zipalign apksigner zip; do command -v "$t" >/dev/null || fail "$t is missing"; done
[ -f "$LIB" ] || fail "$LIB is missing"; [ -f dist/public/index.html ] || fail "dist/public is missing, run: npm run build"
NAME=$(sed -n 's/^  "version": "\([0-9]*\.[0-9]*\.[0-9]*\)".*/\1/p' package.json); [ -n "$NAME" ] || fail "no version in package.json"
IFS=. read -r A B C <<<"$NAME"; CODE=$((A * 10000 + B * 100 + C)); FILE=$OUT/multi-flight-$NAME.apk
if [ -n "$GAME_SERVER" ]; then [[ $GAME_SERVER =~ ^https?://[A-Za-z0-9.:-]+/?$ ]] || fail "GAME_SERVER has to look like http://192.168.1.20:8480/"; GAME_SERVER=${GAME_SERVER%/}/; fi

# the parts that need no phone get checked first
mkdir -p "$W"/{test,gen,classes,dex,res,res2/values,assets/www} "$OUT"
javac -nowarn -d "$W/test" android/src/$PKG/{Finder,Pages}.java android/test/$PKG/SelfTest.java
java -cp "$W/test" io.github.czidorimre.multiflight.SelfTest

# pictures, texts and the manifest
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="game_server" translatable="false">%s</string></resources>\n' "$GAME_SERVER" >"$W/res2/values/server.xml"
aapt2 compile --dir android/res -o "$W/res/app.zip"; aapt2 compile --dir "$W/res2" -o "$W/res/server.zip"
cp -r dist/public/. "$W/assets/www/"
aapt2 link -o "$W/app.apk" -I "$LIB" --manifest android/AndroidManifest.xml --java "$W/gen" -A "$W/assets" -0 .webp -0 .bin --version-code "$CODE" --version-name "$NAME" "$W/res/app.zip" "$W/res/server.zip"

# the code
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$LIB" -d "$W/classes" $(find android/src android/stubs "$W/gen" -name '*.java')
rm -rf "$W/classes/android" # the stubs were only for the compiler
dalvik-exchange --dex --min-sdk-version=26 --output="$W/dex/classes.dex" "$W/classes"
(cd "$W/dex" && zip -q ../app.apk classes.dex)

# line up, sign, check
rm -f "$FILE"; zipalign -p 4 "$W/app.apk" "$W/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-key-alias app --ks-pass "file:$KEYSTORE_PASS" --v4-signing-enabled false --out "$FILE" "$W/aligned.apk"
apksigner verify --min-sdk-version 26 "$FILE"; zipalign -c -p 4 "$FILE"; chmod 644 "$FILE"
echo "$FILE, version $NAME ($CODE), $(du -k "$FILE" | cut -f1) KB, server ${GAME_SERVER:-not set}"
