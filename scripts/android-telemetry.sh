#!/data/data/com.termux/files/usr/bin/bash
set -u
OUT="${1:-$HOME/organoids-android-telemetry-$(date +%Y%m%d-%H%M%S).txt}"
{
  echo "Organoids Android telemetry"
  date -Is
  echo
  echo "=== DEVICE ==="
  getprop ro.product.manufacturer 2>/dev/null
  getprop ro.product.model 2>/dev/null
  getprop ro.build.version.release 2>/dev/null
  getprop ro.build.version.sdk 2>/dev/null
  echo
  echo "=== BATTERY ==="
  if command -v termux-battery-status >/dev/null 2>&1; then termux-battery-status 2>&1; else echo "termux-api unavailable"; fi
  echo
  echo "=== THERMAL SERVICE ==="
  if command -v dumpsys >/dev/null 2>&1; then dumpsys thermalservice 2>&1 | head -100; else echo "dumpsys unavailable in Termux"; fi
  echo
  echo "=== THERMAL ZONES ==="
  for z in /sys/class/thermal/thermal_zone*; do
    [ -r "$z/temp" ] || continue
    printf '%s type=' "$z"; cat "$z/type" 2>/dev/null
    printf 'temp='; cat "$z/temp" 2>/dev/null
  done
  echo
  echo "=== CPU FREQUENCIES ==="
  for f in /sys/devices/system/cpu/cpu[0-9]*/cpufreq/scaling_cur_freq; do
    [ -r "$f" ] && printf '%s %s kHz\n' "$f" "$(cat "$f" 2>/dev/null)"
  done
  echo
  echo "=== MEMORY ==="
  grep -E 'MemTotal|MemAvailable|MemFree|SwapTotal|SwapFree' /proc/meminfo 2>/dev/null
  echo
  echo "=== PROCESS / SYSTEM ==="
  uptime 2>&1
  echo
  echo "=== NOTES ==="
  echo "Capture immediately before and after the 60-second browser profiling run."
  echo "Unavailable values are Android permission or kernel exposure limits, not zero."
} > "$OUT"
echo "Saved: $OUT"
