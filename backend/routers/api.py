from fastapi import APIRouter, UploadFile, File, Depends, Query, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import Optional
import io

from models.database import get_db
from services.ingest import parse_file, ingest
from services.query import fetch_orders, fetch_filter_options, fetch_trend_data
from core.engine import (
    compute_overview_metrics, compute_warehouse_metrics,
    compute_sla_histogram, compute_delay_histogram, compute_aging_buckets,
    compute_root_cause, compute_alerts, ZONE_COLORS, ZONE_ORDER,
)

router = APIRouter(prefix="/api")


# ─── Shared filter params ─────────────────────────────────────────────────────

def common_filters(
    warehouse:      Optional[str] = Query(None),
    channel:        Optional[str] = Query(None),
    client:         Optional[str] = Query(None),
    operation_type: Optional[str] = Query(None),
    date_from:      Optional[str] = Query(None),
    date_to:        Optional[str] = Query(None),
):
    return dict(warehouse=warehouse, channel=channel, client=client,
                operation_type=operation_type, date_from=date_from, date_to=date_to)


# ─── Upload ───────────────────────────────────────────────────────────────────

@router.post("/upload")
async def upload(file: UploadFile = File(...), db: Session = Depends(get_db)):
    content = await file.read()
    fname = file.filename or "upload"
    try:
        df = parse_file(content, fname)
    except Exception as e:
        raise HTTPException(400, detail=f"Cannot parse file: {e}")

    result = ingest(df, fname)
    return result


# ─── Metrics: Overview ────────────────────────────────────────────────────────

@router.get("/metrics/overview")
def metrics_overview(filters: dict = Depends(common_filters), db: Session = Depends(get_db)):
    rows = fetch_orders(db, **filters)
    overview = compute_overview_metrics(rows)
    alerts = compute_alerts(overview)
    return {**overview, "alerts": alerts, "zone_colors": ZONE_COLORS}


# ─── Metrics: Warehouse ───────────────────────────────────────────────────────

@router.get("/metrics/warehouse")
def metrics_warehouse(filters: dict = Depends(common_filters), db: Session = Depends(get_db)):
    rows = fetch_orders(db, **filters)
    wh_metrics = compute_warehouse_metrics(rows)
    return {"warehouses": wh_metrics, "zone_colors": ZONE_COLORS}


# ─── Metrics: Distribution ────────────────────────────────────────────────────

@router.get("/metrics/distribution")
def metrics_distribution(
    bins: int = Query(20, ge=5, le=50),
    filters: dict = Depends(common_filters),
    db: Session = Depends(get_db),
):
    rows = fetch_orders(db, **filters)
    return {
        "sla_histogram":   compute_sla_histogram(rows, bins),
        "delay_histogram": compute_delay_histogram(rows),
        "aging_buckets":   compute_aging_buckets(rows),
        "zone_colors":     ZONE_COLORS,
    }


# ─── Metrics: Trends ──────────────────────────────────────────────────────────

@router.get("/metrics/trends")
def metrics_trends(
    group_by:  str = Query("date", pattern="^(date|hour)$"),
    warehouse: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to:   Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    trend = fetch_trend_data(db, group_by=group_by, warehouse=warehouse,
                             date_from=date_from, date_to=date_to)
    return {"trend": trend, "zone_colors": ZONE_COLORS, "zone_order": ZONE_ORDER}


# ─── Metrics: Root Cause ─────────────────────────────────────────────────────

@router.get("/metrics/root-cause")
def metrics_root_cause(
    group_by: str = Query("warehouse", pattern="^(warehouse|channel|operation_type|client)$"),
    filters: dict = Depends(common_filters),
    db: Session = Depends(get_db),
):
    rows = fetch_orders(db, **filters)
    segments = compute_root_cause(rows, group_by)
    return {"group_by": group_by, "segments": segments, "zone_colors": ZONE_COLORS}


# ─── Risk: Orders ─────────────────────────────────────────────────────────────

@router.get("/risk/orders")
def risk_orders(
    limit:     int = Query(50, ge=1, le=500),
    filters:   dict = Depends(common_filters),
    db: Session = Depends(get_db),
):
    rows = fetch_orders(db, **filters, limit=limit, order_by="risk_score DESC NULLS LAST")
    return {
        "orders": [
            {
                "order_id":       r["order_id"],
                "warehouse":      r["warehouse"],
                "client":         r["client"],
                "channel":        r["channel"],
                "operation_type": r["operation_type"],
                "status":         r["status"],
                "sla_hours":      r["sla_hours"],
                "tat_hours":      r["tat_hours"],
                "sla_utilization":r["sla_utilization"],
                "delay_hours":    r["delay_hours"],
                "aging_hours":    r["aging_hours"],
                "zone":           r["zone"],
                "risk_score":     r["risk_score"],
                "zone_color":     ZONE_COLORS.get(r["zone"] or "", "#64748b"),
            }
            for r in rows
        ]
    }


# ─── Filter options ───────────────────────────────────────────────────────────

@router.get("/filters")
def get_filters(db: Session = Depends(get_db)):
    return fetch_filter_options(db)


# ─── Export ───────────────────────────────────────────────────────────────────

@router.get("/export")
def export_csv(filters: dict = Depends(common_filters), db: Session = Depends(get_db)):
    import pandas as pd
    rows = fetch_orders(db, **filters)
    df = pd.DataFrame(rows)
    buf = io.BytesIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=tat_export.csv"},
    )


# ─── Health ───────────────────────────────────────────────────────────────────

@router.get("/health")
def health(db: Session = Depends(get_db)):
    from sqlalchemy import text
    count = db.execute(text("SELECT COUNT(*) FROM orders")).scalar()
    return {"status": "ok", "total_orders": count}
