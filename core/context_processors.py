def user_role(request):
    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return {"current_role": None}
    if user.is_superuser:
        return {"current_role": "manager"}
    try:
        profile = user.staff_profile
        return {"current_role": profile.role if profile.active else None}
    except Exception:
        try:
            user.client_profile
            return {"current_role": "client"}
        except Exception:
            return {"current_role": None}
