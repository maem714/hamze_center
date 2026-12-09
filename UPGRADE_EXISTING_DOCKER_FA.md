# راهنمای امن جایگزینی نسخه روی Docker فعلی

این راهنما مخصوص پروژه‌ای است که همین حالا با `docker compose` و volume فعلی PostgreSQL اجرا می‌شود.

## پیش از استخراج ZIP جدید

1. در پوشه فعلی پروژه، از فایل `docker-compose.yml` فعلی مقدار `POSTGRES_PASSWORD` را پیدا کن.
2. همان مقدار را در فایل `.env` موجود با نام `POSTGRES_PASSWORD` قرار بده. رمز را تغییر نده؛ volume فعلی PostgreSQL با همان رمز اولیه ساخته شده است.
3. فایل `.env` را نگه دار و روی آن overwrite نکن.
4. در PowerShell یک بکاپ از دیتابیس فعلی بگیر:

```powershell
docker compose exec -T db pg_dump -U hamzeh_user -d hamzeh_db -Fc -f /tmp/hamzeh_before_upgrade.dump
docker compose cp db:/tmp/hamzeh_before_upgrade.dump .\hamzeh_before_upgrade.dump
```

5. بررسی کن فایل `hamzeh_before_upgrade.dump` ساخته شده باشد. این فایل محرمانه است.

## جایگزینی و اجرا

1. ZIP جدید را در پوشه پروژه استخراج کن و فایل‌های کد را جایگزین کن.
2. فایل `.env` فعلی را حفظ کن؛ فقط مطمئن شو متغیر `POSTGRES_PASSWORD` در آن وجود دارد.
3. فایل `.env` نباید داخل ZIP یا در اختیار دیگران قرار بگیرد.
4. در PowerShell اجرا کن:

```powershell
docker compose config
docker compose up -d --build
docker compose ps
```

5. وقتی سرویس `web` در وضعیت `Up` قرار گرفت، بررسی‌ها را اجرا کن:

```powershell
docker compose exec web python manage.py check
docker compose exec web python manage.py test
```

## هشدارهای مهم

- از `docker compose down -v`، `docker volume rm` یا حذف volume دیتابیس استفاده نکن.
- مقدار `POSTGRES_PASSWORD` در `.env` باید با رمز فعلی role دیتابیس یکسان باشد. تغییر متغیر محیطی به‌تنهایی رمز داخل PostgreSQL را تغییر نمی‌دهد.
- اگر اتصال دیتابیس برقرار نشد، سرویس را بارها rebuild نکن و volume را حذف نکن؛ ابتدا لاگ را بررسی کن و از بکاپ استفاده کن.
- بکاپ و فایل `.env` را در چت ارسال نکن؛ ممکن است حاوی اطلاعات محرمانه باشند.
