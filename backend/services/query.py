"""
Query service: fetch orders from DB with optional filters.
Returns list-of-dicts for the computation engine.
"""
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Optional
from datetime import datetime


ALLOWED_FILTERS = {"warehouse", "channel", "client", "operation_type", "zone", "status"}


def _build_where(
    warehouse: Optional[str] = None,
    channel:   Optional[str] = None,
    client:    Optional[str] = None,
    operation_type: Optional[str] = None,
    zone:      Optional[str] = None,
    date_from: Optional[str] = None,
    date_to:   Optional[str] = None,
) -> tuple[str, dict]:
    clauses = ["1=1"]
    params:  dict = {}

    if warehouse:
        clauses.append("warehouse = :warehouse")
        params["warehouse"] = warehouse.upper()
    if channel:
        clauses.append("channel = :channel")
        params["channel"] = channel.upper()
    if client:
        clauses.append("client = :client")
        params["client"] = client.upper()
    if operation_type:
        clauses.append("operation_type = :operation_type")
        params["operation_type"] = operation_type.upper()
    if zone:
        clauses.append("zone = :zone")
        params["zone"] = zone.upper()
    if date_from:
        clauses.append("created_at >= :date_from")
        params["date_from"] = date_from
    if date_to:
        clauses.append("created_at <= :date_to")
        params["date_to"] = date_to

    return " AND ".join(clauses), params


def fetch_orders(
    db: Session,
    warehouse: Optional[str] = None,
    channel:   Optional[str] = None,
    client:    Optional[str] = None,
    operation_type: Optional[str] = None,
    zone:      Optional[str] = None,
    date_from: Optional[str] = None,
    date_to:   Optional[str] = None,
    limit:     Optional[int] = None,
    order_by:  str = "risk_score DESC",
) -> list[dict]:
    where, params = _build_where(warehouse, channel, client, operation_type, zone, date_from, date_to)
    limit_sql = f"LIMIT {limit}" if limit else ""

    sql = text(f"""
        SELECT order_id, warehouse, channel, client, operation_type, status,
               created_at, processed_at, sla_hours, tat_hours, sla_utilization,
               is_in_tat, delay_hours, zone, risk_score, ingested_at
        FROM orders
        WHERE {where}
        ORDER BY {order_by}
        {limit_sql}
    """)

    rows = db.execute(sql, params).fetchall()
    keys = ["order_id","warehouse","channel","client","operation_type","status",
            "created_at","processed_at","sla_hours","tat_hours","sla_utilization",
            "is_in_tat","delay_hours","zone","risk_score","ingested_at"]

    now = datetime.utcnow()
    result = []
    for r in rows:
        d = dict(zip(keys, r))
        # Compute live aging_hours
        if d["created_at"]:
            try:
                ca = datetime.fromisoformat(str(d["created_at"]).replace("Z",""))
                d["aging_hours"] = round((now - ca).total_seconds() / 3600, 2)
            except Exception:
                d["aging_hours"] = None
        else:
            d["aging_hours"] = None
        result.append(d)

    return result


def fetch_filter_options(db: Session) -> dict:
    """Distinct values for all filterable dimensions."""
    opts = {}
    for col in ["warehouse", "channel", "client", "operation_type", "zone"]:
        rows = db.execute(text(f"SELECT DISTINCT {col} FROM orders WHERE {col} IS NOT NULL ORDER BY {col}")).fetchall()
        opts[col] = [r[0] for r in rows]
    return opts


def fetch_trend_data(
    db: Session,
    group_by: str = "date",   # "date" | "hour"
    warehouse: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to:   Optional[str] = None,
) -> list[dict]:
    where_parts = ["1=1"]
    params: dict = {}

    if warehouse:
        where_parts.append("warehouse = :warehouse")
        params["warehouse"] = warehouse.upper()
    if date_from:
        where_parts.append("created_at >= :date_from")
        params["date_from"] = date_from
    if date_to:
        where_parts.append("created_at <= :date_to")
        params["date_to"] = date_to

    where = " AND ".join(where_parts)

    if group_by == "hour":
        trunc = "strftime('%Y-%m-%d %H:00', created_at)"
    else:
        trunc = "strftime('%Y-%m-%d', created_at)"

    sql = text(f"""
        SELECT
            {trunc} as period,
            zone,
            COUNT(*) as cnt
        FROM orders
        WHERE {where}
        GROUP BY period, zone
        ORDER BY period
    """)

    rows = db.execute(sql, params).fetchall()
    from collections import defaultdict
    by_period: dict = defaultdict(lambda: {z: 0 for z in ["SAFE","RISK","CRITICAL","MILD_DELAY","SEVERE_DELAY","EXTREME_DELAY"]})

    for period, zone, cnt in rows:
        if zone:
            by_period[period][zone] = cnt

    result = []
    for period in sorted(by_period.keys()):
        d = by_period[period]
        total = sum(d.values()) or 1
        in_tat  = d["SAFE"] + d["RISK"] + d["CRITICAL"]
        out_tat = d["MILD_DELAY"] + d["SEVERE_DELAY"] + d["EXTREME_DELAY"]
        result.append({
            "period": period,
            "total": total,
            "in_tat_percent":  round(in_tat / total * 100, 2),
            "out_tat_percent": round(out_tat / total * 100, 2),
            "safe_pct":        round(d["SAFE"] / total * 100, 2),
            "risk_pct":        round(d["RISK"] / total * 100, 2),
            "critical_pct":    round(d["CRITICAL"] / total * 100, 2),
            "mild_delay_pct":  round(d["MILD_DELAY"] / total * 100, 2),
            "severe_delay_pct":round(d["SEVERE_DELAY"] / total * 100, 2),
            "extreme_delay_pct":round(d["EXTREME_DELAY"] / total * 100, 2),
            **{z: d[z] for z in d},
        })
    return result
