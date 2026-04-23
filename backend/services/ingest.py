"""
Ingest service: parse CSV/Excel → validate → compute derived fields → bulk insert.
"""
import pandas as pd
import numpy as np
import io
import uuid
from datetime import datetime
from typing import Tuple

from models.database import Order, UploadBatch, SessionLocal
from core.engine import compute_derived, classify_zone

REQUIRED_COLS = {"order_id", "warehouse", "operation_type", "status", "created_at", "sla_hours"}

# Default warehouse load factors — updated after each ingest
_warehouse_load_cache: dict[str, float] = {}


def _safe_str(val) -> str | None:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    s = str(val).strip()
    return None if s in ("", "#N/A", "N/A", "nan", "NaN", "None") else s.upper()


def _parse_dt(val) -> datetime | None:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    try:
        if isinstance(val, datetime):
            return val
        if isinstance(val, pd.Timestamp):
            return val.to_pydatetime()
        return pd.to_datetime(str(val)).to_pydatetime()
    except Exception:
        return None


def _load_warehouse_factors(db) -> dict[str, float]:
    from sqlalchemy import text
    rows = db.execute(text("SELECT warehouse, COUNT(*) as cnt FROM orders GROUP BY warehouse")).fetchall()
    if not rows:
        return {}
    counts = {r[0]: r[1] for r in rows}
    max_c = max(counts.values())
    return {wh: c / max_c for wh, c in counts.items()}


def parse_file(content: bytes, filename: str) -> pd.DataFrame:
    if filename.lower().endswith(".csv"):
        return pd.read_csv(io.BytesIO(content))
    return pd.read_excel(io.BytesIO(content))


def ingest(df: pd.DataFrame, filename: str) -> dict:
    """Full ingest pipeline. Returns summary."""
    # Normalize columns
    df.columns = [c.strip().lower() for c in df.columns]

    missing = REQUIRED_COLS - set(df.columns)
    if missing:
        return {
            "status": "FATAL",
            "message": f"Missing required columns: {', '.join(sorted(missing))}",
            "inserted": 0, "skipped": 0, "errors": 0,
        }

    batch_id = str(uuid.uuid4())[:8]
    now = datetime.utcnow()
    db = SessionLocal()

    # Mapping logic for flexible headers
    def get_val(keys):
        for k in keys:
            if k in df.columns:
                return row[k]
        return None

    try:
        wh_factors = _load_warehouse_factors(db)
        # Get existing order IDs for dedup
        from sqlalchemy import text
        existing_ids = {r[0] for r in db.execute(text("SELECT order_id FROM orders")).fetchall()}

        records = []
        skipped = []
        errors  = []

        for idx, row in df.iterrows():
            row_num = idx + 2
            err_reasons = []

            order_id = _safe_str(get_val(["display order code", "order_id", "order_code", "order id"]))
            if not order_id:
                err_reasons.append("order_id missing")

            warehouse = _safe_str(get_val(["warehouse name", "warehouse", "wh", "node"]))
            if not warehouse:
                err_reasons.append("warehouse missing")

            op_type = _safe_str(get_val(["parameter", "operation_type", "op_type", "operation"]))
            if not op_type:
                err_reasons.append("operation_type missing")

            status = _safe_str(get_val(["status"]))
            if not status:
                err_reasons.append("status missing")

            created_at = _parse_dt(get_val(["fulfillment tat date", "tat_date", "created_at", "order_date", "date"]))
            if created_at is None:
                err_reasons.append(f"date invalid: {get_val(['fulfillment tat date', 'tat_date', 'created_at'])}")
            elif created_at > now:
                err_reasons.append("date is in the future")

            processed_at = _parse_dt(get_val(["processed_at", "completion_date", "shipped_at"]))

            try:
                raw_sla = get_val(["sla_hours", "sla"])
                sla_hours = float(raw_sla if raw_sla is not None else 24.0)
                if sla_hours <= 0:
                    err_reasons.append(f"sla_hours must be > 0, got {sla_hours}")
            except (TypeError, ValueError):
                err_reasons.append(f"sla_hours invalid: {get_val(['sla_hours', 'sla'])}")
                sla_hours = None

            if err_reasons:
                errors.append({"row": row_num, "reason": "; ".join(err_reasons)})
                continue

            if order_id in existing_ids:
                skipped.append(order_id)
                continue

            existing_ids.add(order_id)

            channel = _safe_str(get_val(["channel name/type", "channel", "source"]))
            client  = _safe_str(get_val(["client name", "client", "customer", "merchant"]))
            remarks = _safe_str(get_val(["remarks", "comment"]))
            try:
                units = int(get_val(["count", "units", "qty", "quantity"]) or 1)
            except:
                units = 1

            load_factor = wh_factors.get(warehouse, 1.0)
            derived = compute_derived(created_at, processed_at, sla_hours, load_factor, now)

            records.append(Order(
                order_code     = order_id,
                tat_date       = created_at,
                warehouse      = warehouse,
                channel        = channel,
                client         = client,
                operation_type = op_type,
                status         = status,
                remarks        = remarks,
                units          = units,
                processed_at   = processed_at,
                sla_hours      = sla_hours,
                tat_hours      = derived["tat_hours"],
                sla_utilization = derived["sla_utilization"],
                is_in_tat      = derived["is_in_tat"],
                delay_hours    = derived["delay_hours"],
                aging_hours    = derived["aging_hours"],
                zone           = derived["zone"],
                risk_score     = derived["risk_score"],
                upload_id      = batch_id,
            ))

        db.bulk_save_objects(records)

        batch = UploadBatch(
            batch_id  = batch_id,
            file_name = filename,
            total_rows = len(df),
            inserted  = len(records),
            skipped   = len(skipped),
            error_rows = len(errors),
            status    = "SUCCESS" if records else "EMPTY",
        )
        db.add(batch)
        db.commit()

        return {
            "status":    "SUCCESS",
            "batch_id":  batch_id,
            "total":     len(df),
            "inserted":  len(records),
            "skipped":   len(skipped),
            "errors":    len(errors),
            "error_detail": errors[:20],
            "message":   f"{len(records)} orders ingested, {len(skipped)} duplicates skipped, {len(errors)} errors.",
        }

    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()
