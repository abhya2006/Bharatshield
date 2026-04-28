from app.schemas import FederatedUpdateRequest, FraudPredictionRequest


CENTRAL_BLOCKED_BENEFICIARIES: set[str] = set()
CENTRAL_BLOCKED_DEVICES: set[str] = set()
CENTRAL_BLOCKED_IP_PREFIXES: set[str] = set()
FEDERATED_EVENTS: list[dict] = []


def register_federated_update(request: FederatedUpdateRequest) -> list[str]:
    propagated: list[str] = []

    for beneficiary in request.suspiciousBeneficiaries:
        CENTRAL_BLOCKED_BENEFICIARIES.add(beneficiary)
        propagated.append(f"beneficiary:{beneficiary}")

    for device in request.suspiciousDevices:
        CENTRAL_BLOCKED_DEVICES.add(device)
        propagated.append(f"device:{device}")

    for prefix in request.suspiciousIpPrefixes:
        CENTRAL_BLOCKED_IP_PREFIXES.add(prefix)
        propagated.append(f"ip_prefix:{prefix}")

    FEDERATED_EVENTS.insert(0, {
        "bankId": request.bankId,
        "modelVersion": request.modelVersion,
        "sampleCount": request.sampleCount or 0,
        "propagatedEntities": propagated,
    })
    del FEDERATED_EVENTS[10:]
    return propagated


def central_intelligence_score(request: FraudPredictionRequest) -> tuple[float, list[str]]:
    score = 0.0
    reasons: list[str] = []

    if request.beneficiaryId in CENTRAL_BLOCKED_BENEFICIARIES:
        score += 0.85
        reasons.append("Central intelligence blocked this beneficiary across banks")

    if request.deviceId in CENTRAL_BLOCKED_DEVICES:
        score += 0.35
        reasons.append("Central intelligence marked this device as cross-bank risky")

    if request.ipAddress and any(request.ipAddress.startswith(prefix) for prefix in CENTRAL_BLOCKED_IP_PREFIXES):
        score += 0.30
        reasons.append("Central intelligence marked this IP range as cross-bank risky")

    return min(score, 0.95), reasons


def central_registry_snapshot() -> dict:
    return {
        "blockedBeneficiaries": sorted(CENTRAL_BLOCKED_BENEFICIARIES),
        "blockedDevices": sorted(CENTRAL_BLOCKED_DEVICES),
        "blockedIpPrefixes": sorted(CENTRAL_BLOCKED_IP_PREFIXES),
        "recentEvents": FEDERATED_EVENTS,
    }
