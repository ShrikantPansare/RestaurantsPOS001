
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field
from typing import Optional

from app.database import get_db
from app.models import RestaurantTable, RestaurantOrder, OrderItem
from app.security import get_current_user


router = APIRouter(
    prefix="/tables",
    tags=["Table Management"]
)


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

@router.get("/")
def get_tables(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    tables = db.query(RestaurantTable).filter(
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).order_by(RestaurantTable.id.asc()).all()

    result = []

    for table in tables:

        # Only orders containing at least one item
        # should make a table occupied.
        active_order = db.query(RestaurantOrder).join(
            OrderItem,
            OrderItem.order_id == RestaurantOrder.id
        ).filter(
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.table_id == table.id,
            RestaurantOrder.status == "open",
            OrderItem.restaurant_id == current_user.restaurant_id
        ).order_by(
            RestaurantOrder.id.desc()
        ).first()

        status = "Occupied" if active_order else "Available"

        result.append({
            "id": table.id,
            "table_number": table.table_number,
            "is_active": table.is_active,
            "status": status,
            "active_order_id": active_order.id if active_order else None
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

    # Prevent deactivation when an unsettled bill exists.
    if updates.get("is_active") is False:

        active_order = db.query(RestaurantOrder).filter(
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.table_id == table.id,
            RestaurantOrder.status == "open"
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

    has_orders = db.query(RestaurantOrder).filter(
        RestaurantOrder.restaurant_id == current_user.restaurant_id,
        RestaurantOrder.table_id == table.id
    ).first()

    if has_orders:
        raise HTTPException(
            400,
            "This table has order history. Deactivate it instead."
        )

    db.delete(table)
    db.commit()

    return {
        "message": "Table deleted successfully"
    }
