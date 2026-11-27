def calculate_service_due(
    current_km: int,
    last_service_km: int,
    service_interval_km: int = 5000
) -> dict:
    """
    Calculate whether a vehicle is due for routine servicing.

    Args:
        current_km: Current vehicle odometer reading.
        last_service_km: Odometer reading at the last service.
        service_interval_km: Recommended service interval in kilometres.

    Returns:
        Service status and remaining kilometres.
    """

    if current_km < 0 or last_service_km < 0:
        return {"error": "Kilometre readings cannot be negative."}

    if service_interval_km <= 0:
        return {"error": "Service interval must be positive."}

    if last_service_km > current_km:
        return {"error": "Last service reading cannot exceed current reading."}

    distance = current_km - last_service_km
    remaining = service_interval_km - distance

    if remaining <= 0:
        status = "Service due"
    elif remaining <= 500:
        status = "Service approaching"
    else:
        status = "Service not yet due"

    return {
        "current_km": current_km,
        "last_service_km": last_service_km,
        "distance_since_service": distance,
        "service_interval_km": service_interval_km,
        "remaining_km": max(0, remaining),
        "status": status
    }


def explain_warning_light(warning_name: str) -> dict:
    """
    Explain common vehicle dashboard warning lights.

    Args:
        warning_name: Name of the dashboard warning light.

    Returns:
        General explanation and recommended next action.
    """

    warnings = {
        "check engine": {
            "meaning": "The engine management system has detected a fault.",
            "action": "Arrange a diagnostic scan. If the light is flashing or the vehicle runs abnormally, stop safely and seek professional assistance."
        },
        "battery": {
            "meaning": "There may be a problem with the charging system.",
            "action": "Have the battery and charging system checked. If the warning appears while driving, stop safely if the vehicle shows signs of electrical failure."
        },
        "oil pressure": {
            "meaning": "Engine oil pressure may be too low.",
            "action": "Stop the engine as soon as it is safe. Check the owner's manual and seek professional assistance before driving again."
        },
        "temperature": {
            "meaning": "The engine may be overheating.",
            "action": "Stop safely, switch off the engine and allow it to cool. Never open a hot radiator cap."
        },
        "tyre pressure": {
            "meaning": "One or more tyres may have incorrect pressure.",
            "action": "Check tyre pressures when safe and compare them with the manufacturer's recommended values."
        }
    }

    key = warning_name.strip().lower()

    if key not in warnings:
        return {
            "warning": warning_name,
            "meaning": "This warning is not in the assistant's reference list.",
            "action": "Check your vehicle owner's manual or consult a qualified mechanic."
        }

    return {
        "warning": warning_name,
        **warnings[key]
    }
