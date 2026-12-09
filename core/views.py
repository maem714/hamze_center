from datetime import timedelta, datetime
from calendar import monthrange
from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Sum, Q
from django.shortcuts import render, redirect, get_object_or_404
from django.http import HttpResponseForbidden
from django.utils import timezone
from django.utils.dateparse import parse_datetime, parse_date
from django.views.decorators.http import require_POST
from .models import Client, Appointment, Payment, StaffProfile, CaseNote, SessionReport
import jdatetime
from .jalali_utils import parse_jalali_datetime, parse_jalali_date, jalali_date_string


def staff_role(user):
    if not user.is_authenticated: return None
    if user.is_superuser: return "manager"
    try:
        profile = user.staff_profile
        return profile.role if profile.active else None
    except StaffProfile.DoesNotExist:
        return None


def is_staff(user): return staff_role(user) in ("manager", "secretary", "counselor")
def is_manager(user): return staff_role(user) in ("manager", "secretary")
def can_manage(user): return staff_role(user) in ("manager", "secretary")
def can_finance(user): return staff_role(user) in ("manager", "secretary")
def is_counselor(user): return staff_role(user) == "counselor"


def profile_for(user):
    try: return user.staff_profile
    except StaffProfile.DoesNotExist: return None


def client_for(user):
    try: return user.client_profile
    except Client.DoesNotExist: return None


def dashboard(request):
    if not request.user.is_authenticated: return redirect("login")
    role = staff_role(request.user)
    if role == "counselor":
        profile = profile_for(request.user)
        appointments = Appointment.objects.filter(counselor=profile).select_related("client").order_by("starts_at")
        today = timezone.localdate()
        return render(request, "core/dashboard.html", {
            "role": role, "client_count": appointments.values("client_id").distinct().count(),
            "pending_count": appointments.filter(status="pending").count(),
            "today_appointments": appointments.filter(starts_at__date=today, status="approved"),
            "recent_requests": appointments.filter(status="pending")[:8],
        })
    if role in ("manager", "secretary"):
        today = timezone.localdate()
        qs = Appointment.objects.all()
        return render(request, "core/dashboard.html", {
            "role": role, "client_count": Client.objects.count(),
            "pending_count": qs.filter(status="pending").count(),
            "today_appointments": qs.filter(starts_at__date=today, status="approved").select_related("client", "counselor__user"),
            "recent_requests": qs.filter(status="pending").select_related("client", "counselor__user")[:8],
            "income": Payment.objects.filter(paid_at__date=today).aggregate(v=Sum("amount"))["v"] or 0,
        })
    client = client_for(request.user)
    if client:
        return redirect("client_portal")
    messages.error(request, "حساب کاربری شما به نقش معتبری متصل نیست.")
    return redirect("login")


def register_client(request):
    if request.user.is_authenticated: return redirect("dashboard")
    if request.method == "POST":
        name = request.POST.get("full_name", "").strip()
        phone = request.POST.get("phone", "").strip()
        username = request.POST.get("username", "").strip()
        password = request.POST.get("password", "")
        if not all((name, phone, username, password)):
            messages.error(request, "همه فیلدها الزامی هستند.")
        elif User.objects.filter(username=username).exists():
            messages.error(request, "این نام کاربری قبلاً ثبت شده است.")
        else:
            try:
                validate_password(password)
            except ValidationError as exc:
                messages.error(request, " ".join(exc.messages))
                return render(request, "core/register.html")
            with transaction.atomic():
                user = User.objects.create_user(username=username, password=password)
                client = Client.objects.create(user=user, full_name=name, phone=phone)
            login(request, user)
            return redirect("client_portal")
    return render(request, "core/register.html")


@login_required
def client_portal(request):
    client = client_for(request.user)
    if not client: return redirect("dashboard")
    rows = Appointment.objects.filter(client=client).select_related("counselor__user").order_by("-starts_at")
    if request.method == "POST":
        counselor_id = request.POST.get("counselor")
        starts_raw = request.POST.get("starts_at", "")
        try:
            counselor = get_object_or_404(StaffProfile, pk=counselor_id, role="counselor", active=True)
            starts = parse_jalali_datetime(starts_raw)
            if starts is None: raise ValueError
            if timezone.is_naive(starts): starts = timezone.make_aware(starts)
            if starts <= timezone.now(): raise ValueError
            duration = int(request.POST.get("duration_minutes", 50))
            session_type = request.POST.get("session_type", "individual")
            mode = request.POST.get("mode", "in_person")
            request_note = request.POST.get("request_note", "").strip()
            if duration not in (30, 45, 50, 60, 90): raise ValueError
            if session_type not in dict(Appointment.SESSION) or mode not in dict(Appointment.MODE): raise ValueError
            if len(request_note) > 500: raise ValueError
            Appointment.objects.create(client=client, counselor=counselor, starts_at=starts,
                duration_minutes=duration, session_type=session_type,
                mode=mode, request_note=request_note, status="pending")
            messages.success(request, "درخواست نوبت ثبت شد و پس از بررسی اعلام نتیجه می‌شود.")
            return redirect("client_portal")
        except (ValueError, TypeError): messages.error(request, "اطلاعات درخواست معتبر نیست.")
    return render(request, "core/client_portal.html", {
        "client": client, "rows": rows, "counselors": StaffProfile.objects.filter(role="counselor", active=True)
    })


@login_required
def staff_create(request):
    if not is_manager(request.user):
        messages.error(request, "فقط مدیر می‌تواند حساب کارکنان را ایجاد کند.")
        return redirect("dashboard")
    if request.method == "POST":
        username = request.POST.get("username", "").strip()
        password = request.POST.get("password", "")
        first_name = request.POST.get("first_name", "").strip()
        last_name = request.POST.get("last_name", "").strip()
        phone = request.POST.get("phone", "").strip()
        specialty = request.POST.get("specialty", "").strip()
        role = request.POST.get("role", "counselor")
        if not all((username, password, first_name, last_name)) or role not in ("counselor", "secretary"):
            messages.error(request, "اطلاعات الزامی یا نقش انتخاب‌شده معتبر نیست.")
        elif User.objects.filter(username=username).exists():
            messages.error(request, "این نام کاربری قبلاً استفاده شده است.")
        else:
            try:
                validate_password(password)
                with transaction.atomic():
                    user = User.objects.create_user(username=username, password=password,
                        first_name=first_name, last_name=last_name)
                    StaffProfile.objects.create(user=user, role=role, phone=phone, specialty=specialty)
                messages.success(request, "حساب کارمند با موفقیت ایجاد شد.")
                return redirect("staff_create")
            except ValidationError as exc:
                messages.error(request, " ".join(exc.messages))
    staff = StaffProfile.objects.select_related("user").order_by("role", "user__first_name")
    return render(request, "core/staff.html", {"staff": staff})


@login_required
def clients(request):
    role = staff_role(request.user)
    if role not in ("manager", "secretary", "counselor"): return redirect("client_portal")
    q = request.GET.get("q", "").strip()
    if role == "counselor":
        rows = Client.objects.filter(appointments__counselor=profile_for(request.user)).distinct()
    else: rows = Client.objects.all()
    if q: rows = rows.filter(Q(full_name__icontains=q) | Q(phone__icontains=q))
    return render(request, "core/clients.html", {"rows": rows[:200], "q": q, "role": role})


@login_required
def client_create(request):
    # Only manager and secretary may create client records.
    # Counselors have read-only access to the clients assigned to them.
    if not can_manage(request.user):
        return HttpResponseForbidden("شما اجازه ثبت مراجع جدید را ندارید.")
    if request.method == "POST":
        name = request.POST.get("full_name", "").strip(); phone = request.POST.get("phone", "").strip()
        if not name or not phone: messages.error(request, "نام و شماره تماس الزامی است.")
        else:
            try:
                birth_raw = request.POST.get("birth_year", "").strip()
                birth_year = int(birth_raw) if birth_raw else None
                if birth_year is not None and not 1300 <= birth_year <= 1500:
                    raise ValueError
                Client.objects.create(full_name=name[:150], phone=phone[:20], birth_year=birth_year,
                    notes=request.POST.get("notes", "")[:5000], created_by=request.user)
                messages.success(request, "مراجع ثبت شد.")
                return redirect("clients")
            except (ValueError, TypeError):
                messages.error(request, "سال تولد معتبر نیست؛ سال شمسی را بین ۱۳۰۰ تا ۱۵۰۰ وارد کنید.")
    return render(request, "core/client_form.html")


@login_required
def client_detail(request, pk):
    role = staff_role(request.user)
    client = get_object_or_404(Client, pk=pk)
    if role == "counselor":
        profile = profile_for(request.user)
        if not Appointment.objects.filter(client=client, counselor=profile).exists(): return redirect("dashboard")
        notes = CaseNote.objects.filter(client=client, counselor=profile).select_related("appointment")
        appointments = Appointment.objects.filter(client=client, counselor=profile).order_by("-starts_at")
    elif role in ("manager", "secretary"):
        notes = CaseNote.objects.filter(client=client).select_related("counselor__user", "appointment")
        appointments = Appointment.objects.filter(client=client).select_related("counselor__user").order_by("-starts_at")
    else:
        own = client_for(request.user)
        if own != client: return redirect("client_portal")
        # مراجع فقط سوابق نوبت خودش را می‌بیند؛ یادداشت درمانی محرمانه است.
        notes = CaseNote.objects.none()
        appointments = Appointment.objects.filter(client=client).select_related("counselor__user").order_by("-starts_at")

    # اطلاعات مالی فقط برای مدیر و منشی قابل مشاهده است.
    payment_rows = Payment.objects.filter(client=client).select_related("appointment").order_by("-paid_at") if role in ("manager", "secretary") else Payment.objects.none()
    return render(request, "core/client_detail.html", {
        "client": client,
        "notes": notes,
        "appointments": appointments,
        "payments": payment_rows,
        "session_reports": SessionReport.objects.filter(client=client).select_related("appointment", "counselor__user") if role in ("manager", "secretary") else SessionReport.objects.filter(client=client, counselor=profile_for(request.user)).select_related("appointment") if role == "counselor" else SessionReport.objects.none(),
        "role": role,
    })


@login_required
@require_POST
def case_note_create(request, pk):
    profile = profile_for(request.user)
    if not profile or profile.role != "counselor": return redirect("dashboard")
    client = get_object_or_404(Client, pk=pk)
    if not Appointment.objects.filter(client=client, counselor=profile).exists(): return redirect("dashboard")
    body = request.POST.get("body", "").strip(); appointment_id = request.POST.get("appointment") or None
    if body and len(body) <= 10000:
        appt = get_object_or_404(Appointment, pk=appointment_id, client=client, counselor=profile) if appointment_id else None
        CaseNote.objects.create(client=client, counselor=profile, appointment=appt, body=body)
        messages.success(request, "یادداشت محرمانه ثبت شد.")
    elif body:
        messages.error(request, "متن یادداشت بیش از حد طولانی است.")
    return redirect("client_detail", pk=pk)


@login_required
@require_POST
def case_note_edit(request, pk, note_pk):
    profile = profile_for(request.user)
    if not profile or profile.role != "counselor":
        return HttpResponseForbidden("فقط مشاور ثبت‌کننده می‌تواند یادداشت خود را ویرایش کند.")
    client = get_object_or_404(Client, pk=pk)
    note = get_object_or_404(CaseNote, pk=note_pk, client=client, counselor=profile)
    body = request.POST.get("body", "").strip()
    if not body:
        messages.error(request, "متن یادداشت نمی‌تواند خالی باشد.")
    elif len(body) > 10000:
        messages.error(request, "متن یادداشت بیش از حد طولانی است.")
    else:
        note.body = body
        note.save(update_fields=["body"])
        messages.success(request, "یادداشت با موفقیت ویرایش شد.")
    return redirect("client_detail", pk=pk)


@login_required
@require_POST
def session_report_save(request, pk, appointment_pk):
    profile = profile_for(request.user)
    if not profile or profile.role != "counselor":
        return HttpResponseForbidden("فقط مشاور مسئول جلسه می‌تواند گزارش تخصصی ثبت کند.")
    client = get_object_or_404(Client, pk=pk)
    appointment = get_object_or_404(Appointment, pk=appointment_pk, client=client, counselor=profile, status="done")
    fields = ("session_summary", "interventions", "client_response", "homework", "next_session_plan")
    values = {field: request.POST.get(field, "").strip() for field in fields}
    if any(len(value) > 10000 for value in values.values()):
        messages.error(request, "یکی از بخش‌های گزارش بیش از حد طولانی است.")
        return redirect("client_detail", pk=pk)
    if not any(values.values()):
        messages.error(request, "حداقل یکی از بخش‌های گزارش را تکمیل کنید.")
        return redirect("client_detail", pk=pk)
    report, created = SessionReport.objects.get_or_create(appointment=appointment, defaults={
        "client": client, "counselor": profile, **values
    })
    if not created:
        if report.counselor_id != profile.pk:
            return HttpResponseForbidden("اجازه ویرایش این گزارش را ندارید.")
        for field, value in values.items():
            setattr(report, field, value)
        report.save()
    messages.success(request, "گزارش تخصصی جلسه ذخیره شد.")
    return redirect("client_detail", pk=pk)


def appointments(request):
    role = staff_role(request.user)
    if role not in ("manager", "secretary", "counselor"): return redirect("client_portal")
    rows = Appointment.objects.select_related("client", "counselor__user")
    if role == "counselor": rows = rows.filter(counselor=profile_for(request.user))
    status = request.GET.get("status", "")
    if status: rows = rows.filter(status=status)
    return render(request, "core/appointments.html", {"rows": rows[:250], "status": status, "role": role})


def has_overlap(counselor, starts, duration, exclude=None):
    end = starts + timedelta(minutes=duration)
    qs = Appointment.objects.filter(counselor=counselor, status="approved", starts_at__lt=end,
                                    starts_at__gt=starts-timedelta(days=1))
    if exclude: qs = qs.exclude(pk=exclude)
    for other in qs:
        other_end = other.starts_at + timedelta(minutes=other.duration_minutes)
        if starts < other_end and other.starts_at < end: return True
    return False


@login_required
def appointment_create(request):
    if not can_manage(request.user): return redirect("dashboard")
    if request.method == "POST":
        try:
            client = get_object_or_404(Client, pk=request.POST.get("client"))
            counselor = get_object_or_404(StaffProfile, pk=request.POST.get("counselor"), role="counselor", active=True)
            starts = parse_jalali_datetime(request.POST.get("starts_at", ""))
            if not starts: raise ValueError
            if timezone.is_naive(starts): starts = timezone.make_aware(starts)
            duration = int(request.POST.get("duration_minutes", 50))
            session_type = request.POST.get("session_type", "individual")
            mode = request.POST.get("mode", "in_person")
            request_note = request.POST.get("request_note", "").strip()
            if duration < 15 or duration > 180 or has_overlap(counselor, starts, duration): raise ValueError
            if session_type not in dict(Appointment.SESSION) or mode not in dict(Appointment.MODE): raise ValueError
            if len(request_note) > 500: raise ValueError
            Appointment.objects.create(client=client, counselor=counselor, starts_at=starts,
                duration_minutes=duration, session_type=session_type,
                mode=mode, request_note=request_note,
                status="approved", decided_by=request.user)
            messages.success(request, "نوبت ثبت شد."); return redirect("appointments")
        except (ValueError, TypeError): messages.error(request, "اطلاعات نامعتبر است یا زمان با نوبت دیگری تداخل دارد.")
    return render(request, "core/appointment_form.html", {"clients": Client.objects.all(), "counselors": StaffProfile.objects.filter(role="counselor", active=True)})


@login_required
@require_POST
def appointment_decision(request, pk, decision):
    if not can_manage(request.user) or decision not in ("approved", "rejected", "cancelled"): return redirect("appointments")
    appt = get_object_or_404(Appointment, pk=pk)
    if decision == "approved" and has_overlap(appt.counselor, appt.starts_at, appt.duration_minutes, appt.pk):
        messages.error(request, "این زمان با نوبت تأییدشده دیگری تداخل دارد."); return redirect("appointments")
    appt.status = decision; appt.decided_by = request.user; appt.decision_note = request.POST.get("decision_note", "")[:500]
    appt.save(update_fields=["status", "decided_by", "decision_note"])
    messages.success(request, "وضعیت درخواست تغییر کرد."); return redirect("appointments")


@login_required
def calendar_view(request):
    role = staff_role(request.user)
    if role not in ("manager", "secretary", "counselor"): return redirect("client_portal")
    today_g = timezone.localdate()
    today_j = jdatetime.date.fromgregorian(date=today_g)
    try:
        year = int(request.GET.get("year", today_j.year)); month = int(request.GET.get("month", today_j.month))
        if not 1300 <= year <= 1500 or not 1 <= month <= 12: raise ValueError
        first_j = jdatetime.date(year, month, 1)
    except (ValueError, TypeError):
        year, month = today_j.year, today_j.month
        first_j = jdatetime.date(year, month, 1)
    next_j = first_j + timedelta(days= jdatetime.j_days_in_month[month-1])
    first_g = first_j.togregorian()
    next_g = next_j.togregorian()
    first_dt = timezone.make_aware(datetime.combine(first_g, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(next_g, datetime.min.time()))
    qs = Appointment.objects.filter(starts_at__gte=first_dt, starts_at__lt=end_dt).exclude(status__in=("rejected", "cancelled"))
    if role == "counselor": qs = qs.filter(counselor=profile_for(request.user))
    days = {}
    for appt in qs.select_related("client", "counselor__user").order_by("starts_at"):
        jd = jdatetime.date.fromgregorian(date=timezone.localtime(appt.starts_at).date())
        days.setdefault(jd.day, []).append(appt)
    first_weekday = (first_g.weekday() + 2) % 7
    cells = ([None] * first_weekday) + [{"number": d, "appointments": days.get(d, [])} for d in range(1, next_j.day)]
    while len(cells) % 7: cells.append(None)
    weeks = [cells[i:i+7] for i in range(0, len(cells), 7)]
    prev_j = first_j - timedelta(days=1)
    prev_j = jdatetime.date(prev_j.year, prev_j.month, 1)
    next_month_j = next_j
    return render(request, "core/calendar.html", {"year": year, "month": month, "weeks": weeks,
        "prev_year": prev_j.year, "prev_month": prev_j.month,
        "next_year": next_month_j.year, "next_month": next_month_j.month})


@login_required
def payments(request):
    if not can_finance(request.user): return redirect("dashboard")
    rows = Payment.objects.select_related("client", "appointment").order_by("-paid_at")[:250]
    total = Payment.objects.aggregate(v=Sum("amount"))["v"] or 0
    return render(request, "core/payments.html", {"rows": rows, "total": total, "all_clients": Client.objects.all().order_by("full_name")})


@login_required
@require_POST
def payment_create(request):
    if not can_finance(request.user): return redirect("dashboard")
    try:
        client = get_object_or_404(Client, pk=request.POST.get("client"))
        amount = int(request.POST.get("amount", "0"))
        method = request.POST.get("method", "cash")
        if amount <= 0 or method not in dict(Payment.METHOD): raise ValueError
        appt_id = request.POST.get("appointment") or None
        appt = get_object_or_404(Appointment, pk=appt_id, client=client) if appt_id else None
        paid_raw = request.POST.get("paid_at", "").strip()
        paid_at = parse_jalali_datetime(paid_raw) if paid_raw else timezone.now()
        if paid_at is None: raise ValueError
        if timezone.is_naive(paid_at): paid_at = timezone.make_aware(paid_at)
        Payment.objects.create(client=client, appointment=appt, amount=amount, method=method,
            reference=request.POST.get("reference", "").strip()[:100], paid_at=paid_at, recorded_by=request.user)
        messages.success(request, "پرداخت ثبت شد.")
    except (ValueError, TypeError): messages.error(request, "اطلاعات پرداخت معتبر نیست.")
    return redirect("payments")


@login_required
def financial_report(request):
    if not is_manager(request.user): return redirect("dashboard")
    start = parse_jalali_date(request.GET.get("start", "")) or timezone.localdate().replace(day=1)
    end = parse_jalali_date(request.GET.get("end", "")) or timezone.localdate()
    if end < start:
        start, end = end, start
    start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end + timedelta(days=1), datetime.min.time()))
    qs = Payment.objects.filter(paid_at__gte=start_dt, paid_at__lt=end_dt)
    total = qs.aggregate(v=Sum("amount"))["v"] or 0
    return render(request, "core/financial_report.html", {"rows": qs.select_related("client").order_by("-paid_at"), "total": total, "start": start, "end": end, "start_j": jalali_date_string(start), "end_j": jalali_date_string(end)})
