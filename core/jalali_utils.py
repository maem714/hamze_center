"""Jalali input parsing helpers. Database values remain Gregorian/UTC."""
import re
from datetime import datetime, time
import jdatetime
from django.utils import timezone
from django.utils.dateparse import parse_datetime, parse_date

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

def _normalize(value):
    return str(value or "").translate(_DIGITS).strip().replace("-", "/").replace("٫", ".")

def parse_jalali_date(value):
    raw = _normalize(value)
    if not raw:
        return None
    # Accept both Jalali yyyy/mm/dd and ISO Gregorian yyyy-mm-dd for API compatibility.
    if re.fullmatch(r"\d{4}/\d{1,2}/\d{1,2}", raw):
        y, m, d = map(int, raw.split("/"))
        if y >= 1700:
            return datetime.strptime(raw.replace('/', '-'), "%Y-%m-%d").date()
        return jdatetime.date(y, m, d).togregorian()
    return parse_date(raw.replace("/", "-"))

def parse_jalali_datetime(value):
    raw = _normalize(value).replace("T", " ")
    if not raw:
        return None
    match = re.fullmatch(r"(\d{4})/(\d{1,2})/(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?", raw)
    if match:
        y, m, d, hh, mm, ss = (int(x or 0) for x in match.groups())
        if y >= 1700:
            dt = datetime(y, m, d, hh, mm, ss)
        else:
            gd = jdatetime.datetime(y, m, d, hh, mm, ss).togregorian()
            dt = gd
        return timezone.make_aware(dt) if timezone.is_naive(dt) else dt
    # Preserve compatibility with clients sending ISO/Gregorian timestamps.
    dt = parse_datetime(raw.replace("/", "-"))
    if dt and timezone.is_naive(dt):
        dt = timezone.make_aware(dt)
    return dt

def jalali_date_string(value):
    if not value:
        return ""
    return jdatetime.date.fromgregorian(date=value).strftime("%Y/%m/%d")
