import jdatetime
from django import template
from django.utils import timezone
from datetime import datetime, date

register = template.Library()
_PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")

@register.filter
def jalali(value, fmt="%Y/%m/%d"):
    if value in (None, ""):
        return "—"
    try:
        if isinstance(value, datetime):
            if timezone.is_aware(value):
                value = timezone.localtime(value)
            jdate = jdatetime.date.fromgregorian(date=value.date())
            # jdatetime.date has no time component; format date and time separately.
            date_fmt = fmt.replace(" %H:%M", "").replace(" %H:%M:%S", "")
            result = jdate.strftime(date_fmt)
            if "%H" in fmt or "%I" in fmt:
                result += value.strftime(" %H:%M")
            return result.translate(_PERSIAN_DIGITS)
        if isinstance(value, date):
            return jdatetime.date.fromgregorian(date=value).strftime(fmt).translate(_PERSIAN_DIGITS)
        return str(value)
    except Exception:
        return str(value)

@register.filter
def fa_digits(value):
    return str(value).translate(_PERSIAN_DIGITS)
