"""
Core computation engine.
All business logic for derived fields, zone classification,
efficiency scores, risk scores, and decision metrics.
"""
from datetime import datetime
from typing import Optional
import math


# ─── Zone thresholds ──────────────────────────────────────────────────────────
ZONE_SAFE          = (None,  0.5)
ZONE_RISK          = (0.5,   0.9)
ZONE_CRITICAL      = (0.9,   1.0)
ZONE_MILD_DELAY    = (1.0,   1.2)
ZONE_SEVERE_DELAY  = (1.2,   2.0)
ZONE_EXTREME_DELAY = (2.0, None)

ZONE_COLORS = {
    "SAFE":          "#10b981",
    "RISK":          "#f59e0b",
    "CRITICAL":      "#f97316",
    "MILD_DELAY":    "#ef4444",
    "SEVERE_DELAY":  "#dc2626",
    "EXTREME_DELAY": "#7f1d1d",
}

ZONE_ORDER = ["SAFE", "RISK", "CRITICAL", "MILD_DELAY", "SEVERE_DELAY", "EXTREME_DELAY"]

IN_TAT_ZONES  = {"SAFE", "RISK", "CRITICAL"}
OUT_TAT_ZONES = {"MILD_DELAY", "SEVERE_DELAY", "EXTREME_DELAY"}


def classify_zone(sla_utilization: Optional[float]) -> Optional[str]:
    if sla_utilization is None:
        return None
    u = sla_utilization
    if u < 0.5:
        return "SAFE"
    elif u < 0.9:
        return "RISK"
    elif u <= 1.0:
        return "CRITICAL"
    elif u <= 1.2:
        return "MILD_DELAY"
    elif u <= 2.0:
        return "SEVERE_DELAY"
    else:
        return "EXTREME_DELAY"


def compute_derived(
    created_at: datetime,
    processed_at: Optional[datetime],
    sla_hours: float,
    warehouse_load_factor: float = 1.0,
    now: Optional[datetime] = None,
) -> dict:
    now = now or datetime.utcnow()

    # TAT hours: use processed_at if done, otherwise current time (aging)
    if processed_at:
        tat_hours = (processed_at - created_at).total_seconds() / 3600
    else:
        tat_hours = (now - created_at).total_seconds() / 3600

    aging_hours = (now - created_at).total_seconds() / 3600

    if sla_hours and sla_hours > 0:
        sla_utilization = tat_hours / sla_hours
    else:
        sla_utilization = None

    is_in_tat = (sla_utilization is not None and sla_utilization <= 1.0) if processed_at else None
    delay_hours = max(0.0, tat_hours - sla_hours) if sla_hours else 0.0
    zone = classify_zone(sla_utilization)

    # Risk score: higher = more urgent attention needed
    # Active (unprocessed) orders get urgency boost
    if sla_utilization is not None:
        base_risk = sla_utilization * warehouse_load_factor
        if not processed_at:
            # Urgency multiplier for active orders near breach
            base_risk *= 1.2
        risk_score = round(min(base_risk, 10.0), 4)
    else:
        risk_score = None

    return {
        "tat_hours":       round(tat_hours, 3),
        "sla_utilization": round(sla_utilization, 4) if sla_utilization is not None else None,
        "is_in_tat":       is_in_tat,
        "delay_hours":     round(delay_hours, 3),
        "aging_hours":     round(aging_hours, 3),
        "zone":            zone,
        "risk_score":      risk_score,
    }


# ─── Aggregate metrics ────────────────────────────────────────────────────────

def compute_overview_metrics(rows: list[dict]) -> dict:
    """Compute all overview KPIs from a list of order dicts."""
    if not rows:
        return _empty_overview()

    total = len(rows)
    processed  = [r for r in rows if r.get("processed_at") is not None]
    active     = [r for r in rows if r.get("processed_at") is None]

    # Use all rows for zone counts; use processed for in/out TAT
    zone_counts = {}
    for r in rows:
        z = r.get("zone") or "UNKNOWN"
        zone_counts[z] = zone_counts.get(z, 0) + 1

    in_tat_count  = sum(1 for r in rows if r.get("zone") in IN_TAT_ZONES)
    out_tat_count = sum(1 for r in rows if r.get("zone") in OUT_TAT_ZONES)

    safe_count     = zone_counts.get("SAFE", 0)
    risk_count     = zone_counts.get("RISK", 0)
    critical_count = zone_counts.get("CRITICAL", 0)
    mild_count     = zone_counts.get("MILD_DELAY", 0)
    severe_count   = zone_counts.get("SEVERE_DELAY", 0)
    extreme_count  = zone_counts.get("EXTREME_DELAY", 0)

    # Near breach = sla_utilization > 0.8 (RISK zone upper + CRITICAL)
    near_breach = sum(
        1 for r in rows
        if r.get("sla_utilization") is not None and r["sla_utilization"] > 0.8
    )

    # Delay severity index: weighted average of delay zones
    delay_weights = {"MILD_DELAY": 1, "SEVERE_DELAY": 2, "EXTREME_DELAY": 4}
    delay_score = sum(
        delay_weights.get(r.get("zone"), 0)
        for r in rows
    )
    delay_severity_index = round(delay_score / total, 4) if total else 0

    # Efficiency score (overall)
    in_tat_pct   = in_tat_count / total
    safe_pct     = safe_count / total
    out_tat_pct  = out_tat_count / total
    consistency  = _consistency_score(rows)
    efficiency   = round(
        0.4 * in_tat_pct +
        0.3 * safe_pct +
        0.2 * (1 - out_tat_pct) +
        0.1 * consistency, 4
    )

    # System stress indicator
    stress = round(near_breach * (len(active) + 1) / total, 2) if total else 0

    return {
        "total_orders":          total,
        "active_orders":         len(active),
        "processed_orders":      len(processed),
        "in_tat_count":          in_tat_count,
        "out_tat_count":         out_tat_count,
        "in_tat_percent":        round(in_tat_count  / total * 100, 2),
        "out_tat_percent":       round(out_tat_count / total * 100, 2),
        "safe_count":            safe_count,
        "risk_count":            risk_count,
        "critical_count":        critical_count,
        "mild_delay_count":      mild_count,
        "severe_delay_count":    severe_count,
        "extreme_delay_count":   extreme_count,
        "safe_percent":          round(safe_count    / total * 100, 2),
        "risk_percent":          round(risk_count    / total * 100, 2),
        "critical_percent":      round(critical_count / total * 100, 2),
        "near_breach_count":     near_breach,
        "near_breach_percent":   round(near_breach   / total * 100, 2),
        "delay_severity_index":  delay_severity_index,
        "efficiency_score":      round(efficiency * 100, 2),
        "consistency_score":     round(consistency * 100, 2),
        "system_stress":         stress,
        "zone_distribution":     {z: zone_counts.get(z, 0) for z in ZONE_ORDER},
    }


def _consistency_score(rows: list[dict]) -> float:
    """Lower variance in SLA utilization = higher consistency."""
    utils = [r["sla_utilization"] for r in rows if r.get("sla_utilization") is not None]
    if len(utils) < 2:
        return 1.0
    mean = sum(utils) / len(utils)
    variance = sum((u - mean) ** 2 for u in utils) / len(utils)
    std = math.sqrt(variance)
    # Normalize: std=0 → score=1, std=1 → score≈0.37
    return round(math.exp(-std), 4)


def compute_warehouse_metrics(rows: list[dict]) -> list[dict]:
    """Per-warehouse efficiency, zone dist, risk."""
    from collections import defaultdict
    wh_rows: dict[str, list] = defaultdict(list)
    for r in rows:
        wh_rows[r["warehouse"]].append(r)

    # Warehouse load factor = relative order count
    counts = {wh: len(rs) for wh, rs in wh_rows.items()}
    max_count = max(counts.values()) if counts else 1

    results = []
    for wh, rs in wh_rows.items():
        load_factor = counts[wh] / max_count
        m = compute_overview_metrics(rs)
        m["warehouse"] = wh
        m["load_factor"] = round(load_factor, 3)

        # Recompute efficiency with actual load factor
        in_pct  = m["in_tat_percent"]  / 100
        safe_pct = m["safe_percent"]   / 100
        out_pct = m["out_tat_percent"] / 100
        cons    = m["consistency_score"] / 100
        eff = 0.4*in_pct + 0.3*safe_pct + 0.2*(1-out_pct) + 0.1*cons
        m["efficiency_score"] = round(eff * 100, 2)

        results.append(m)

    return sorted(results, key=lambda x: x["efficiency_score"], reverse=True)


def compute_sla_histogram(rows: list[dict], bins: int = 20) -> list[dict]:
    """SLA utilization histogram."""
    utils = [r["sla_utilization"] for r in rows if r.get("sla_utilization") is not None]
    if not utils:
        return []

    min_u = max(0, min(utils))
    max_u = min(4.0, max(utils))
    step  = (max_u - min_u) / bins if max_u > min_u else 0.2

    buckets: list[dict] = []
    for i in range(bins):
        lo = min_u + i * step
        hi = lo + step
        count = sum(1 for u in utils if lo <= u < hi)
        zone  = classify_zone((lo + hi) / 2)
        buckets.append({
            "range_lo": round(lo, 3),
            "range_hi": round(hi, 3),
            "label":    f"{lo:.2f}–{hi:.2f}",
            "count":    count,
            "zone":     zone,
            "color":    ZONE_COLORS.get(zone, "#64748b"),
        })

    return buckets


def compute_delay_histogram(rows: list[dict]) -> list[dict]:
    """Delay hours distribution for breached orders."""
    delays = [r["delay_hours"] for r in rows if r.get("delay_hours", 0) > 0]
    if not delays:
        return []

    brackets = [(0,2,"0–2h"), (2,6,"2–6h"), (6,12,"6–12h"),
                (12,24,"12–24h"), (24,48,"1–2d"), (48,96,"2–4d"), (96,None,">4d")]
    result = []
    for lo, hi, label in brackets:
        if hi is None:
            count = sum(1 for d in delays if d >= lo)
        else:
            count = sum(1 for d in delays if lo <= d < hi)
        result.append({"label": label, "count": count, "lo": lo})
    return result


def compute_aging_buckets(rows: list[dict]) -> list[dict]:
    """Aging buckets for active (unprocessed) orders."""
    active = [r for r in rows if not r.get("processed_at")]
    brackets = [(0,4,"<4h"), (4,12,"4–12h"), (12,24,"12–24h"),
                (24,48,"1–2d"), (48,96,"2–4d"), (96,None,">4d")]
    result = []
    for lo, hi, label in brackets:
        if hi is None:
            count = sum(1 for r in active if (r.get("aging_hours") or 0) >= lo)
        else:
            count = sum(1 for r in active if lo <= (r.get("aging_hours") or 0) < hi)
        result.append({"label": label, "count": count})
    return result


def compute_root_cause(rows: list[dict], group_by: str) -> list[dict]:
    """Root cause breakdown by a dimension."""
    from collections import defaultdict
    groups: dict[str, list] = defaultdict(list)
    for r in rows:
        key = r.get(group_by) or f"(No {group_by})"
        groups[key].append(r)

    results = []
    for key, rs in groups.items():
        m = compute_overview_metrics(rs)
        results.append({
            "segment":         key,
            "total":           m["total_orders"],
            "in_tat_percent":  m["in_tat_percent"],
            "out_tat_percent": m["out_tat_percent"],
            "critical_percent":m["critical_percent"],
            "near_breach_percent": m["near_breach_percent"],
            "efficiency_score":m["efficiency_score"],
            "zone_distribution": m["zone_distribution"],
        })

    return sorted(results, key=lambda x: x["out_tat_percent"], reverse=True)


def compute_alerts(overview: dict) -> list[dict]:
    """Generate operational alerts from metrics."""
    alerts = []
    if overview["critical_percent"] > 30:
        alerts.append({
            "level": "CRITICAL",
            "message": f"CRITICAL orders exceed 30% ({overview['critical_percent']}%). Immediate escalation required.",
            "metric": "critical_percent",
            "value": overview["critical_percent"],
        })
    if overview["near_breach_percent"] > 40:
        alerts.append({
            "level": "HIGH",
            "message": f"{overview['near_breach_count']} orders near SLA breach ({overview['near_breach_percent']}%). Pre-emptive action needed.",
            "metric": "near_breach_percent",
            "value": overview["near_breach_percent"],
        })
    if overview["out_tat_percent"] > 20:
        alerts.append({
            "level": "HIGH",
            "message": f"OUT TAT has crossed 20% ({overview['out_tat_percent']}%). SLA performance degrading.",
            "metric": "out_tat_percent",
            "value": overview["out_tat_percent"],
        })
    if overview["system_stress"] > 50:
        alerts.append({
            "level": "MEDIUM",
            "message": f"System Stress Index is {overview['system_stress']}. Capacity review recommended.",
            "metric": "system_stress",
            "value": overview["system_stress"],
        })
    return alerts


def _empty_overview() -> dict:
    return {
        k: 0 for k in [
            "total_orders", "active_orders", "processed_orders",
            "in_tat_count", "out_tat_count", "in_tat_percent", "out_tat_percent",
            "safe_count", "risk_count", "critical_count",
            "mild_delay_count", "severe_delay_count", "extreme_delay_count",
            "safe_percent", "risk_percent", "critical_percent",
            "near_breach_count", "near_breach_percent",
            "delay_severity_index", "efficiency_score", "consistency_score", "system_stress",
        ]
    } | {"zone_distribution": {z: 0 for z in ZONE_ORDER}}
