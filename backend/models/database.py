from sqlalchemy import (
    create_engine, Column, Integer, String, Float, DateTime,
    Boolean, Text, UniqueConstraint, Index
)
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime

DATABASE_URL = "sqlite:///./tat_engine.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class Order(Base):
    __tablename__ = "orders"

    id           = Column(Integer, primary_key=True, autoincrement=True)
    order_code   = Column(String, index=True)
    tat_date     = Column(DateTime, nullable=False, index=True)
    warehouse    = Column(String, nullable=False, index=True)
    channel      = Column(String, nullable=True)
    client       = Column(String, nullable=True)
    operation_type = Column(String, nullable=False)
    status       = Column(String, nullable=False)
    remarks      = Column(String, nullable=True)
    units        = Column(Integer, default=1)

    created_at   = Column(DateTime, default=datetime.utcnow) # record created time
    processed_at = Column(DateTime, nullable=True)
    sla_hours    = Column(Float, nullable=False)

    # Derived
    tat_hours         = Column(Float, nullable=True)
    sla_utilization   = Column(Float, nullable=True)
    is_in_tat         = Column(Boolean, nullable=True)
    delay_hours       = Column(Float, nullable=True)
    aging_hours       = Column(Float, nullable=True)
    zone              = Column(String, nullable=True)
    risk_score        = Column(Float, nullable=True)

    upload_id    = Column(Integer, nullable=True)
    updated_at   = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        Index("ix_orders_warehouse_zone", "warehouse", "zone"),
        Index("ix_orders_zone", "zone"),
        Index("ix_orders_tat_date", "tat_date"),
    )


class UploadBatch(Base):
    __tablename__ = "upload_batches"

    batch_id     = Column(String, primary_key=True)
    file_name    = Column(String)
    total_rows   = Column(Integer)
    inserted     = Column(Integer)
    skipped      = Column(Integer)
    error_rows   = Column(Integer, default=0)
    status       = Column(String)
    uploaded_at  = Column(DateTime, default=datetime.utcnow)


def create_tables():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
