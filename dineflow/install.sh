#!/usr/bin/env bash
# =====================================================================
#  DineFlow by AL-THAKAA — تنصيب النسخة الكاملة على سيرفر Ubuntu (DigitalOcean)
#  الاستخدام (من كونسول السيرفر كـ root):
#    curl -fsSL https://ali-shibadah.github.io/dineflow/install.sh -o install.sh && bash install.sh
#  يمكن إعادة تشغيله لاحقاً لتحديث النظام — البيانات لا تُحذف.
# =====================================================================
set -euo pipefail
REPO="ali-shibadah/althakaa-dineflow"
APP_DIR="/opt/althakaa-dineflow"
DATA_DIR="/var/lib/dineflow"
ENV_FILE="$APP_DIR/server/.env"

say()  { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }
warn() { printf '\n\033[1;33m⚠ %s\033[0m\n' "$*"; }
[ "$(id -u)" -eq 0 ] || { echo "شغّل السكربت كـ root (sudo bash install.sh)"; exit 1; }

say "أسئلة سريعة قبل البدء"
read -rp "الدومين (مثل dineflowiq.com) — اتركه فارغاً إذا بعدك ما ربطته: " DOMAIN </dev/tty
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"; DOMAIN="${DOMAIN#www.}"
EMAIL=""
if [ -n "$DOMAIN" ]; then read -rp "إيميلك (لشهادة الأمان https): " EMAIL </dev/tty; fi
read -rsp "GitHub token (قراءة فقط لمستودع althakaa-dineflow): " TOKEN </dev/tty; echo
[ -n "$TOKEN" ] || { echo "التوكن مطلوب"; exit 1; }
ADMINPASS=""
if [ ! -f "$ENV_FILE" ]; then
  read -rsp "كلمة مرور الأدمن (8 أحرف أو أكثر): " ADMINPASS </dev/tty; echo
  [ ${#ADMINPASS} -ge 8 ] || { echo "كلمة المرور قصيرة"; exit 1; }
fi

say "1/7 تحديث النظام وتثبيت الأدوات"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git nginx sqlite3 ufw ca-certificates
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
command -v pm2 >/dev/null || npm install -g pm2

say "2/7 تنزيل نظام DineFlow"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull "https://x-access-token:${TOKEN}@github.com/${REPO}.git" main
else
  git clone --depth 1 "https://x-access-token:${TOKEN}@github.com/${REPO}.git" "$APP_DIR"
  git -C "$APP_DIR" remote set-url origin "https://github.com/${REPO}.git"
fi
unset TOKEN
cd "$APP_DIR/server"
npm install --omit=dev --no-audit --no-fund

say "3/7 الإعدادات"
mkdir -p "$DATA_DIR"
if [ -n "$DOMAIN" ]; then URL="https://$DOMAIN"; SECURE=1; else URL="http://$(curl -fsS https://api.ipify.org || hostname -I | awk '{print $1}')"; SECURE=0; fi
if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<ENV
PORT=3000
BASE_URL=$URL
ADMIN_LOGIN=admin
ADMIN_PASSWORD=$ADMINPASS
TRIAL_DAYS=14
TZ_OFFSET_HOURS=3
COOKIE_SECURE=$SECURE
DATA_DIR=$DATA_DIR
ENV
else
  sed -i "s#^BASE_URL=.*#BASE_URL=$URL#; s#^COOKIE_SECURE=.*#COOKIE_SECURE=$SECURE#" "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"

say "4/7 تشغيل النظام بشكل دائم"
pm2 startOrReload ecosystem.config.js --update-env
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

say "5/7 إعداد Nginx والجدار الناري"
NAMES="${DOMAIN:+$DOMAIN www.$DOMAIN}"; NAMES="${NAMES:-_}"
cat > /etc/nginx/sites-available/dineflow <<NGX
server {
  listen 80 default_server;
  server_name $NAMES;
  client_max_body_size 6m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
  }
}
NGX
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/dineflow /etc/nginx/sites-enabled/dineflow
nginx -t && systemctl reload nginx
ufw allow OpenSSH >/dev/null; ufw allow 'Nginx Full' >/dev/null; ufw --force enable >/dev/null

say "6/7 شهادة الأمان https"
if [ -n "$DOMAIN" ]; then
  apt-get install -y certbot python3-certbot-nginx
  if certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect; then
    echo "تم تفعيل https"
  else
    warn "ما تفعّلت الشهادة — غالباً الدومين بعده ما موجّه على هذا السيرفر. بعد ما يتوجّه شغّل:"
    echo "   certbot --nginx -d $DOMAIN -d www.$DOMAIN --redirect"
  fi
else
  warn "بدون دومين: النظام يشتغل على http فقط. شغّل السكربت مرة ثانية بعد ربط الدومين."
fi

say "7/7 النسخ الاحتياطي اليومي"
mkdir -p /var/backups/dineflow
cat > /usr/local/bin/dineflow-backup <<'BK'
#!/usr/bin/env bash
set -e
D=/var/backups/dineflow; T=$(date +%F)
sqlite3 /var/lib/dineflow/dineflow.db ".backup '$D/dineflow-$T.db'"
tar -czf "$D/uploads-$T.tgz" -C /var/lib/dineflow uploads 2>/dev/null || true
find "$D" -type f -mtime +14 -delete
BK
chmod +x /usr/local/bin/dineflow-backup
echo "30 3 * * * root /usr/local/bin/dineflow-backup" > /etc/cron.d/dineflow-backup

sleep 2
if curl -fsS -o /dev/null http://127.0.0.1:3000/api/plans; then STATUS="يعمل ✅"; else STATUS="لم يستجب — شغّل: pm2 logs dineflow"; fi
printf '\n\033[1;32m==============================================\n'
echo " DineFlow: $STATUS"
echo " الرابط:      $URL"
echo " لوحة الأدمن: $URL/admin   (المستخدم: admin)"
echo " السجلات:     pm2 logs dineflow"
echo " النسخ الاحتياطي: /var/backups/dineflow (يومياً 3:30 فجراً)"
printf '==============================================\033[0m\n'
