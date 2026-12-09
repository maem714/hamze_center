from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers, status
from rest_framework.fields import DateTimeField
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes, authentication_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.authentication import TokenAuthentication, SessionAuthentication
from rest_framework.views import APIView

from .models import Appointment, Client, StaffProfile
from .views import staff_role, profile_for, has_overlap
from .jalali_utils import parse_jalali_datetime


class CounselorSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = StaffProfile
        fields = ("id", "full_name", "specialty")

    def get_full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username


class JalaliDateTimeField(DateTimeField):
    def to_representation(self, value):
        import jdatetime
        from django.utils import timezone
        if timezone.is_aware(value): value = timezone.localtime(value)
        jd = jdatetime.datetime.fromgregorian(datetime=value)
        return jd.strftime("%Y/%m/%d %H:%M")

class AppointmentSerializer(serializers.ModelSerializer):
    starts_at = JalaliDateTimeField(read_only=True)
    created_at = JalaliDateTimeField(read_only=True)
    counselor_name = serializers.SerializerMethodField()
    client_name = serializers.CharField(source="client.full_name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Appointment
        fields = ("id", "starts_at", "duration_minutes", "session_type", "mode",
                  "status", "status_label", "request_note", "decision_note", "counselor",
                  "counselor_name", "client_name", "client_id", "created_at")
        read_only_fields = ("id", "status", "decision_note", "created_at", "counselor_name", "client_name", "client_id")

    def get_counselor_name(self, obj):
        return obj.counselor.user.get_full_name() or obj.counselor.user.username


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def api_token(request):
    username = str(request.data.get("username", "")).strip()
    password = request.data.get("password", "")
    user = authenticate(request, username=username, password=password)
    if not user or not user.is_active:
        return Response({"detail": "نام کاربری یا رمز عبور صحیح نیست."}, status=status.HTTP_400_BAD_REQUEST)

    role = staff_role(user)
    if role is None and hasattr(user, "client_profile"):
        role = "client"
    if role is None:
        return Response({"detail": "این حساب نقش فعال و مجاز برای استفاده از سامانه ندارد."}, status=status.HTTP_403_FORBIDDEN)

    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "username": user.username, "role": role})


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def api_register(request):
    full_name = str(request.data.get("full_name", "")).strip()[:150]
    phone = str(request.data.get("phone", "")).strip()[:20]
    username = str(request.data.get("username", "")).strip()[:150]
    password = request.data.get("password", "")
    if not all((full_name, phone, username, password)):
        return Response({"detail": "تمام فیلدها الزامی هستند."}, status=400)
    if User.objects.filter(username=username).exists():
        return Response({"detail": "این نام کاربری قبلاً ثبت شده است."}, status=400)
    try:
        validate_password(password)
        with transaction.atomic():
            user = User.objects.create_user(username=username, password=password)
            Client.objects.create(user=user, full_name=full_name, phone=phone)
            token = Token.objects.create(user=user)
    except ValidationError as exc:
        return Response({"detail": list(exc.messages)}, status=400)
    return Response({"token": token.key, "username": user.username, "role": "client"}, status=201)


class ApiLogout(APIView):
    authentication_classes = [TokenAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if isinstance(request.auth, Token):
            request.auth.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ApiMe(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        client = getattr(request.user, "client_profile", None)
        profile = getattr(request.user, "staff_profile", None)
        return Response({
            "id": request.user.pk,
            "username": request.user.username,
            "full_name": request.user.get_full_name() or request.user.username,
            "role": staff_role(request.user) or ("client" if client else None),
            "client_id": client.pk if client else None,
            "staff_id": profile.pk if profile else None,
        })


class CounselorList(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = StaffProfile.objects.filter(role="counselor", active=True).select_related("user")
        return Response(CounselorSerializer(rows, many=True).data)


class AppointmentListCreate(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        role = staff_role(request.user)
        qs = Appointment.objects.select_related("client", "counselor__user")
        if role == "counselor":
            qs = qs.filter(counselor=profile_for(request.user))
        elif role in ("manager", "secretary"):
            pass
        else:
            client = getattr(request.user, "client_profile", None)
            if not client:
                return Response({"detail": "دسترسی مجاز نیست."}, status=403)
            qs = qs.filter(client=client)
        return Response(AppointmentSerializer(qs.order_by("-starts_at")[:250], many=True).data)

    def post(self, request):
        client = getattr(request.user, "client_profile", None)
        if not client:
            return Response({"detail": "ثبت درخواست از این حساب مجاز نیست."}, status=403)
        try:
            counselor = get_object_or_404(StaffProfile, pk=request.data.get("counselor"), role="counselor", active=True)
            starts = parse_jalali_datetime(request.data.get("starts_at", ""))
            duration = int(request.data.get("duration_minutes", 50))
            session_type = str(request.data.get("session_type", "individual"))
            mode = str(request.data.get("mode", "in_person"))
            note = str(request.data.get("request_note", "")).strip()[:500]
            if not starts or duration not in (30, 45, 50, 60, 90):
                raise ValueError
            if timezone.is_naive(starts):
                starts = timezone.make_aware(starts)
            if starts <= timezone.now():
                raise ValueError
            if session_type not in dict(Appointment.SESSION) or mode not in dict(Appointment.MODE):
                raise ValueError
            Appointment.objects.create(client=client, counselor=counselor, starts_at=starts,
                duration_minutes=duration, session_type=session_type, mode=mode,
                request_note=note, status="pending")
            return Response({"detail": "درخواست نوبت ثبت شد و در انتظار بررسی است."}, status=201)
        except (ValueError, TypeError):
            return Response({"detail": "اطلاعات درخواست معتبر نیست."}, status=400)


class AppointmentDecision(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if staff_role(request.user) not in ("manager", "secretary"):
            return Response({"detail": "دسترسی مجاز نیست."}, status=403)
        decision = str(request.data.get("decision", ""))
        if decision not in ("approved", "rejected", "cancelled"):
            return Response({"detail": "تصمیم نامعتبر است."}, status=400)
        appt = get_object_or_404(Appointment, pk=pk)
        if decision == "approved" and has_overlap(appt.counselor, appt.starts_at, appt.duration_minutes, appt.pk):
            return Response({"detail": "این زمان با نوبت تأییدشده دیگری تداخل دارد."}, status=409)
        appt.status = decision
        appt.decided_by = request.user
        appt.decision_note = str(request.data.get("decision_note", ""))[:500]
        appt.save(update_fields=("status", "decided_by", "decision_note"))
        return Response({"detail": "وضعیت درخواست به‌روزرسانی شد."})
