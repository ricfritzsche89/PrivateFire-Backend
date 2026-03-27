#!/bin/bash
# ═══════════════════════════════════════════════
# PrivateFire – USB-Storage Erkennung & Mount
# Automatisches Erkennen und Mounten von USB-Festplatten
# Unterstützt: ext4, NTFS, exFAT, FAT32
# ═══════════════════════════════════════════════

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

MOUNT_BASE="/mnt/usb-storage"

log_info() { echo -e "  ${BLUE}[USB]${NC} $1"; }
log_ok()   { echo -e "  ${GREEN}[USB]${NC} $1"; }
log_warn() { echo -e "  ${YELLOW}[USB]${NC} $1"; }
log_err()  { echo -e "  ${RED}[USB]${NC} $1"; }

# Benötigte Pakete installieren
install_dependencies() {
  log_info "Installiere USB-Dateisystem-Unterstützung..."
  apt-get install -y -qq ntfs-3g exfat-fuse exfat-utils util-linux usbutils > /dev/null 2>&1 || {
    # Für neuere Debian/Ubuntu Versionen
    apt-get install -y -qq ntfs-3g exfatprogs util-linux usbutils > /dev/null 2>&1 || true
  }
  log_ok "Dateisystem-Unterstützung installiert."
}

# USB-Geräte erkennen
detect_usb_devices() {
  log_info "Suche nach USB-Speichergeräten..."
  echo ""

  # Alle Block-Geräte auflisten (nur removable/USB)
  USB_DEVICES=()

  for device in /sys/block/sd*; do
    [ -d "$device" ] || continue
    DEVNAME=$(basename "$device")

    # Prüfen ob removable
    REMOVABLE=$(cat "$device/removable" 2>/dev/null || echo "0")
    # Oder USB-Pfad prüfen
    DEVPATH=$(readlink -f "$device" 2>/dev/null || echo "")

    if [[ "$REMOVABLE" == "1" ]] || [[ "$DEVPATH" == *"usb"* ]]; then
      SIZE_BYTES=$(cat "$device/size" 2>/dev/null || echo "0")
      SIZE_GB=$(echo "scale=1; $SIZE_BYTES * 512 / 1073741824" | bc 2>/dev/null || echo "?")

      # Partitionen finden
      for part in /dev/${DEVNAME}*; do
        if [[ "$part" == *[0-9] ]]; then
          FSTYPE=$(blkid -s TYPE -o value "$part" 2>/dev/null || echo "unbekannt")
          LABEL=$(blkid -s LABEL -o value "$part" 2>/dev/null || echo "")
          echo -e "    ${GREEN}►${NC} $part  |  ${FSTYPE}  |  ${SIZE_GB}GB  |  ${LABEL:-kein Label}"
          USB_DEVICES+=("$part")
        fi
      done

      # Falls keine Partitionen, Gesamtgerät
      if [ ${#USB_DEVICES[@]} -eq 0 ]; then
        PART="/dev/$DEVNAME"
        FSTYPE=$(blkid -s TYPE -o value "$PART" 2>/dev/null || echo "unbekannt")
        echo -e "    ${GREEN}►${NC} $PART  |  ${FSTYPE}  |  ${SIZE_GB}GB"
        USB_DEVICES+=("$PART")
      fi
    fi
  done

  if [ ${#USB_DEVICES[@]} -eq 0 ]; then
    log_warn "Keine USB-Speichergeräte gefunden."
    log_info "Erstelle lokales Datenverzeichnis als Fallback..."
    mkdir -p "$MOUNT_BASE"
    chmod 777 "$MOUNT_BASE"
    log_ok "Lokales Verzeichnis $MOUNT_BASE erstellt."
    return
  fi

  echo ""
}

# USB-Gerät mounten
mount_usb() {
  if [ ${#USB_DEVICES[@]} -eq 0 ]; then
    return
  fi

  # Erstes USB-Gerät verwenden
  USB_DEVICE="${USB_DEVICES[0]}"
  FSTYPE=$(blkid -s TYPE -o value "$USB_DEVICE" 2>/dev/null || echo "")

  log_info "Mounte $USB_DEVICE ($FSTYPE) nach $MOUNT_BASE..."

  # Mount-Verzeichnis erstellen
  mkdir -p "$MOUNT_BASE"

  # Prüfen ob bereits gemountet
  if mountpoint -q "$MOUNT_BASE" 2>/dev/null; then
    log_ok "$MOUNT_BASE ist bereits gemountet."
    return
  fi

  # Mount-Optionen je nach Dateisystem
  case "$FSTYPE" in
    ext4|ext3|ext2)
      mount -o defaults,noatime "$USB_DEVICE" "$MOUNT_BASE"
      ;;
    ntfs|ntfs-3g)
      mount -t ntfs-3g -o defaults,noatime,big_writes,permissions "$USB_DEVICE" "$MOUNT_BASE"
      ;;
    exfat)
      mount -t exfat -o defaults,noatime "$USB_DEVICE" "$MOUNT_BASE"
      ;;
    vfat|fat32)
      mount -o defaults,noatime,uid=1000,gid=1000 "$USB_DEVICE" "$MOUNT_BASE"
      ;;
    *)
      log_warn "Unbekanntes Dateisystem: $FSTYPE. Versuche automatischen Mount..."
      mount "$USB_DEVICE" "$MOUNT_BASE" || {
        log_err "Mount fehlgeschlagen. Bitte manuell mounten."
        return
      }
      ;;
  esac

  # Berechtigungen setzen
  chmod 777 "$MOUNT_BASE"

  log_ok "USB-Gerät $USB_DEVICE erfolgreich nach $MOUNT_BASE gemountet."

  # MinIO-Datenverzeichnis erstellen
  mkdir -p "$MOUNT_BASE/minio-data"
  chmod 777 "$MOUNT_BASE/minio-data"
}

# fstab-Eintrag für Persistenz
add_fstab_entry() {
  if [ ${#USB_DEVICES[@]} -eq 0 ]; then
    return
  fi

  USB_DEVICE="${USB_DEVICES[0]}"
  UUID=$(blkid -s UUID -o value "$USB_DEVICE" 2>/dev/null || echo "")
  FSTYPE=$(blkid -s TYPE -o value "$USB_DEVICE" 2>/dev/null || echo "auto")

  if [ -z "$UUID" ]; then
    log_warn "UUID konnte nicht ermittelt werden. Kein fstab-Eintrag."
    return
  fi

  # Prüfen ob Eintrag bereits existiert
  if grep -q "$UUID" /etc/fstab 2>/dev/null; then
    log_ok "fstab-Eintrag existiert bereits."
    return
  fi

  # Mount-Optionen je nach Dateisystem
  MOUNT_OPTS="defaults,noatime,nofail,x-systemd.automount 0 2"
  case "$FSTYPE" in
    ntfs|ntfs-3g)
      MOUNT_OPTS="defaults,noatime,nofail,big_writes,x-systemd.automount 0 0"
      FSTYPE="ntfs-3g"
      ;;
    exfat)
      MOUNT_OPTS="defaults,noatime,nofail,x-systemd.automount 0 0"
      ;;
  esac

  echo "" >> /etc/fstab
  echo "# PrivateFire USB-Storage" >> /etc/fstab
  echo "UUID=$UUID $MOUNT_BASE $FSTYPE $MOUNT_OPTS" >> /etc/fstab

  log_ok "fstab-Eintrag hinzugefügt (UUID=$UUID)."
}

# ── Hauptprogramm ───────────────────────────────

main() {
  if [ "$EUID" -ne 0 ]; then
    echo -e "${RED}Bitte als root ausführen: sudo bash scripts/setup-usb.sh${NC}"
    exit 1
  fi

  install_dependencies
  detect_usb_devices
  mount_usb
  add_fstab_entry

  echo ""
  log_ok "USB-Storage Einrichtung abgeschlossen."
  echo ""
}

main "$@"
