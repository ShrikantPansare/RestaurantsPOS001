
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from pydantic import BaseModel, Field
from typing import Optional
import re

from app.database import get_db
from app.models import (
    RestaurantTable,
    RestaurantOrder,
    OrderItem,
    KotBatch
)
from app.security import get_current_user


router = APIRouter(
    prefix="/tables",
    tags=["Table Management"]
)

def natural_table_sort_key(value):
    parts = re.split(r"(\d+)", str(value).strip().casefold())

    return [
        (0, int(part)) if part.isdigit() else (1, part)
        for part in parts
    ]

# ==========================================
# REQUEST SCHEMAS
# ==========================================

class TableCreate(BaseModel):
    table_number: str = Field(min_length=1, max_length=50)


class TableUpdate(BaseModel):
    table_number: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=50
    )
    is_active: Optional[bool] = None


# ==========================================
# ADD TABLE
# ==========================================

@router.post("/")
def create_table(
    data: TableCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    table_number = data.table_number.strip()

    if not table_number:
        raise HTTPException(400, "Table number cannot be empty")

    existing = db.query(RestaurantTable).filter(
        RestaurantTable.restaurant_id == current_user.restaurant_id,
        func.lower(RestaurantTable.table_number) == table_number.lower()
    ).first()

    if existing:
        raise HTTPException(400, "This table already exists")

    table = RestaurantTable(
        restaurant_id=current_user.restaurant_id,
        table_number=table_number
    )

    db.add(table)
    db.commit()
    db.refresh(table)

    return {
        "message": "Table created successfully",
        "table": {
            "id": table.id,
            "table_number": table.table_number,
            "is_active": table.is_active
        }
    }


# ==========================================
# GET ALL TABLES WITH LIVE STATUS
# ==========================================

@router.get("/")
def get_tables(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    tables = db.query(RestaurantTable).filter(
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).all()

    tables = sorted(
        tables,
        key=lambda table: (
            natural_table_sort_key(table.table_number),
            table.id
        )
    )

    result = []

    for table in tables:

        # Find the latest open order that has at least one
        # billable item (pending or belonging to an active KOT).

        active_order = db.query(RestaurantOrder).filter(
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.table_id == table.id,
            RestaurantOrder.status == "open",
            db.query(OrderItem.id).filter(
                OrderItem.order_id == RestaurantOrder.id,
                OrderItem.restaurant_id == current_user.restaurant_id,
                or_(
                    # Pending items must remain billable.
                    OrderItem.kot_batch_id.is_(None),

                    # Items in non-cancelled KOT batches are billable.
                    ~OrderItem.kot_batch_id.in_(
                        db.query(KotBatch.id).filter(
                            KotBatch.order_id == RestaurantOrder.id,
                            KotBatch.restaurant_id == current_user.restaurant_id,
                            KotBatch.status == "cancelled"
                        )
                    )
                )
            ).exists()
        ).order_by(
            RestaurantOrder.id.desc()
        ).first()

        status = "Occupied" if active_order else "Available"

        result.append({
            "id": table.id,
            "table_number": table.table_number,
            "is_active": table.is_active,
            "status": status,
            "active_order_id": active_order.id if active_order else None,

            # Saved billing details
            "discount": float(active_order.discount or 0) if active_order else 0,
            "round_off": float(active_order.round_off or 0) if active_order else 0
        })

    return result


# ==========================================
# UPDATE TABLE
# ==========================================

@router.put("/{table_id}")
def update_table(
    table_id: int,
    data: TableUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    table = db.query(RestaurantTable).filter(
        RestaurantTable.id == table_id,
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).first()

    if not table:
        raise HTTPException(404, "Table not found")

    updates = data.model_dump(
        exclude_unset=True,
        exclude_none=True
    )

    if "table_number" in updates:
        new_number = updates["table_number"].strip()

        if not new_number:
            raise HTTPException(400, "Table number cannot be empty")

        existing = db.query(RestaurantTable).filter(
            RestaurantTable.restaurant_id == current_user.restaurant_id,
            func.lower(RestaurantTable.table_number) == new_number.lower(),
            RestaurantTable.id != table_id
        ).first()

        if existing:
            raise HTTPException(400, "This table number already exists")

        updates["table_number"] = new_number

    # Prevent deactivation when an unsettled order has billable items.
    if updates.get("is_active") is False:

        active_order = db.query(RestaurantOrder).filter(
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.table_id == table.id,
            RestaurantOrder.status == "open"
        ).filter(
            db.query(OrderItem.id).filter(
                OrderItem.order_id == RestaurantOrder.id,
                OrderItem.restaurant_id == current_user.restaurant_id,
                or_(
                    OrderItem.kot_batch_id.is_(None),
                    ~OrderItem.kot_batch_id.in_(
                        db.query(KotBatch.id).filter(
                            KotBatch.order_id == RestaurantOrder.id,
                            KotBatch.restaurant_id == current_user.restaurant_id,
                            KotBatch.status == "cancelled"
                        )
                    )
                )
            ).exists()
        ).first()

        if active_order:
            raise HTTPException(
                400,
                "Cannot deactivate a table with an unsettled bill"
            )

    for key, value in updates.items():
        setattr(table, key, value)

    db.commit()
    db.refresh(table)

    return {
        "message": "Table updated successfully",
        "id": table.id,
        "table_number": table.table_number,
        "is_active": table.is_active
    }


# ==========================================
# DELETE TABLE
# ==========================================

# ==========================================
# DELETE TABLE
# ==========================================

@router.delete("/{table_id}")
def delete_table(
    table_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    table = db.query(RestaurantTable).filter(
        RestaurantTable.id == table_id,
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).first()

    if not table:
        raise HTTPException(404, "Table not found")

    try:
        # Get all orders associated with this table
        orders = db.query(RestaurantOrder).filter(
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.table_id == table.id
        ).all()

        order_ids = [order.id for order in orders]

        if order_ids:
            # Check whether any order has items
            has_items = db.query(OrderItem.id).filter(
                OrderItem.restaurant_id == current_user.restaurant_id,
                OrderItem.order_id.in_(order_ids)
            ).first()

            if has_items:
                raise HTTPException(
                    status_code=400,
                    detail="This table has order history. Deactivate it instead."
                )

            # Delete KOT batches belonging to empty orders
            db.query(KotBatch).filter(
                KotBatch.restaurant_id == current_user.restaurant_id,
                KotBatch.order_id.in_(order_ids)
            ).delete(synchronize_session=False)

            # Delete empty orders
            db.query(RestaurantOrder).filter(
                RestaurantOrder.restaurant_id == current_user.restaurant_id,
                RestaurantOrder.id.in_(order_ids)
            ).delete(synchronize_session=False)

        # Delete table
        db.delete(table)
        db.commit()

        return {
            "message": "Table deleted successfully"
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Unable to delete table: {str(e)}"
        ) 