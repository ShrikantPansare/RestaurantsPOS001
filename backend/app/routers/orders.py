
from decimal import Decimal
from sqlalchemy import or_

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    RestaurantTable,
    RestaurantOrder,
    MenuCategory,
    MenuItem,
    OrderItem,
    KotBatch
)
from app.security import get_current_user


router = APIRouter(prefix="/orders", tags=["Order Management"])
from datetime import datetime
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")

def get_ist_time():
    return datetime.now(IST)


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class OrderItemCreate(BaseModel):
    menu_item_id: int = Field(gt=0)
    quantity: int = Field(default=1, gt=0)


class OrderItemUpdate(BaseModel):
    quantity: int = Field(gt=0)


class OrderBillingUpdate(BaseModel):
    discount: Decimal = Field(default=Decimal("0.00"), ge=0)
    round_off: Decimal = Field(default=Decimal("0.00"), ge=0)


# ==========================================
# HELPERS
# ==========================================

def get_restaurant_order(order_id: int, restaurant_id: int, db: Session):
    order = db.query(RestaurantOrder).filter(
        RestaurantOrder.id == order_id,
        RestaurantOrder.restaurant_id == restaurant_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    return order


def check_open_order(order: RestaurantOrder):
    if order.status != "open":
        raise HTTPException(
            status_code=400,
            detail="This order is already settled or cancelled"
        )


def get_billable_items(order: RestaurantOrder, db: Session):
    cancelled_batch_ids = db.query(KotBatch.id).filter(
        KotBatch.order_id == order.id,
        KotBatch.restaurant_id == order.restaurant_id,
        KotBatch.status == "cancelled"
    ).subquery()

    return db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == order.restaurant_id,
        or_(
            OrderItem.kot_batch_id.is_(None),
            ~OrderItem.kot_batch_id.in_(cancelled_batch_ids)
        )
    ).order_by(OrderItem.id.asc()).all()

def recalculate_order(order: RestaurantOrder, db: Session):
    items = get_billable_items(order, db)

    subtotal = sum(
        (Decimal(str(item.line_total or 0)) for item in items),
        Decimal("0.00")
    )

    order.subtotal = subtotal

    discount = Decimal(str(order.discount or 0))
    round_off = Decimal(str(order.round_off or 0))

    order.discount = min(
        subtotal,
        max(Decimal("0.00"), discount)
    )

    order.round_off = round_off
    order.tax = Decimal("0.00")
    order.total = subtotal - order.discount + order.round_off

    db.flush()


def order_response(order: RestaurantOrder, db: Session):
    # Only billable items are returned to the active Order screen.
    items = get_billable_items(order, db)

    batches = db.query(KotBatch).filter(
        KotBatch.order_id == order.id,
        KotBatch.restaurant_id == order.restaurant_id,
        KotBatch.status == "active"
    ).order_by(KotBatch.kot_number.asc()).all()

    item_data = [
        {
            "id": item.id,
            "bill_number": order.bill_number,
            "menu_item_id": item.menu_item_id,
            "item_name": item.item_name,
            "unit_price": float(item.unit_price),
            "quantity": item.quantity,
            "line_total": float(item.line_total),
            "kot_batch_id": item.kot_batch_id,
            "created_at": (
                item.created_at.isoformat()
                if item.created_at else None
            )
        }
        for item in items
    ]

    batch_data = []

    for batch in batches:
        batch_items = [
            item for item in item_data
            if item["kot_batch_id"] == batch.id
        ]

        batch_data.append({
            "id": batch.id,
            "kot_number": batch.kot_number,
            "status": batch.status,
            "created_at": (
                batch.created_at.isoformat()
                if batch.created_at else None
            ),
            "items": batch_items
        })

    pending_items = [
        item for item in item_data
        if item["kot_batch_id"] is None
    ]

    return {
        "id": order.id,
        "restaurant_id": order.restaurant_id,
        "table_id": order.table_id,
        "status": order.status,
        "items": item_data,
        "kot_batches": batch_data,
        "pending_items": pending_items,
        "subtotal": float(order.subtotal or 0),
        "discount": float(order.discount or 0),
        "round_off": float(order.round_off or 0),
        "tax": float(order.tax or 0),
        "total": float(order.total or 0),
    }


# ==========================================
# CREATE OR GET OPEN ORDER
# ==========================================

@router.post("/table/{table_id}")
def create_or_get_table_order(
    table_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    table = db.query(RestaurantTable).filter(
        RestaurantTable.id == table_id,
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).first()

    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    if not table.is_active:
        raise HTTPException(status_code=400, detail="This table is inactive")

    existing_order = db.query(RestaurantOrder).filter(
        RestaurantOrder.restaurant_id == current_user.restaurant_id,
        RestaurantOrder.table_id == table.id,
        RestaurantOrder.status == "open"
    ).order_by(RestaurantOrder.id.desc()).first()

    if existing_order:
        return {
            "id": existing_order.id,
            "order_id": existing_order.id,
            "message": "Existing open order retrieved",
            "is_existing": True,
            "order": order_response(existing_order, db)
        }

    order = RestaurantOrder(
        restaurant_id=current_user.restaurant_id,
        table_id=table.id,
        status="open",
        subtotal=Decimal("0.00"),
        discount=Decimal("0.00"),
        tax=Decimal("0.00"),
        total=Decimal("0.00")
    )

    try:
        db.add(order)
        db.commit()
        db.refresh(order)
    except Exception:
        db.rollback()
        raise

    return {
        "id": order.id,
        "order_id": order.id,
        "message": "New order created successfully",
        "is_existing": False,
        "order": order_response(order, db)
    }


# ==========================================
# GET ORDER
# ==========================================

@router.get("/{order_id}")
def get_order(
    order_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    return order_response(order, db)


# ==========================================
# UPDATE BILLING
# ==========================================

@router.put("/{order_id}/billing")
def update_order_billing(
    order_id: int,
    data: OrderBillingUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    check_open_order(order)

    recalculate_order(order, db)

    if data.discount > order.subtotal:
        raise HTTPException(
            status_code=400,
            detail="Discount cannot exceed subtotal"
        )

    order.discount = data.discount
    order.round_off = data.round_off
    order.total = order.subtotal - order.discount + order.round_off

    try:
        db.commit()
        db.refresh(order)
    except Exception:
        db.rollback()
        raise

    return {
        "message": "Billing details updated successfully",
        "order": order_response(order, db)
    }


# ==========================================
# ADD ITEM
# ==========================================

@router.post("/{order_id}/items")
def add_order_item(
    order_id: int,
    data: OrderItemCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    check_open_order(order)

    menu_item = db.query(MenuItem).join(
        MenuCategory,
        MenuItem.category_id == MenuCategory.id
    ).filter(
        MenuItem.id == data.menu_item_id,
        MenuItem.restaurant_id == current_user.restaurant_id,
        MenuItem.is_available == True,
        MenuCategory.is_active == True
    ).first()

    if not menu_item:
        raise HTTPException(
            status_code=404,
            detail="Menu item not found or unavailable"
        )

    # Merge only with an existing unsaved item.
    # Saved KOT items are never merged into a new entry.
    existing_item = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id,
        OrderItem.menu_item_id == menu_item.id,
        OrderItem.kot_batch_id.is_(None)
    ).first()

    
    if existing_item:
        existing_item.quantity += data.quantity

        existing_item.line_total = (
            Decimal(str(existing_item.unit_price))
            * existing_item.quantity
        )

    # Update activity timestamp whenever an item is added.
        existing_item.created_at = get_ist_time()

    else:
        unit_price = Decimal(str(menu_item.price))

        db.add(OrderItem(
            restaurant_id=current_user.restaurant_id,
            order_id=order.id,
            menu_item_id=menu_item.id,
            item_name=menu_item.name,
            unit_price=unit_price,
            quantity=data.quantity,
            line_total=unit_price * data.quantity
        ))

    try:
        recalculate_order(order, db)
        db.commit()
        db.refresh(order)
    except Exception:
        db.rollback()
        raise

    return {
        "message": "Item added to order successfully",
        "order": order_response(order, db)
    }


# ==========================================
# SAVE KOT BATCH
# ==========================================

@router.post("/{order_id}/kot")
def save_kot(
    order_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    check_open_order(order)

    pending_items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id,
        OrderItem.kot_batch_id.is_(None)
    ).order_by(OrderItem.id.asc()).all()

    if not pending_items:
        raise HTTPException(
            status_code=400,
            detail="No new items available to save."
        )

    try:
        last_batch = db.query(KotBatch).filter(
            KotBatch.order_id == order.id,
            KotBatch.restaurant_id == current_user.restaurant_id
        ).order_by(KotBatch.kot_number.desc()).first()

        next_kot_number = last_batch.kot_number + 1 if last_batch else 1

        new_batch = KotBatch(
            restaurant_id=current_user.restaurant_id,
            order_id=order.id,
            kot_number=next_kot_number,
            status="active"
        )

        db.add(new_batch)
        db.flush()

        for item in pending_items:
            item.kot_batch_id = new_batch.id

        recalculate_order(order, db)
        db.commit()
        db.refresh(new_batch)
        db.refresh(order)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "KOT saved successfully",
        "kot_number": next_kot_number,
        "created_at": (
            new_batch.created_at.isoformat()
            if new_batch.created_at else None
        ),
        "order": order_response(order, db)
    }


# ==========================================
# CANCEL KOT - KEEP IT IN DATABASE
# ==========================================

@router.post("/{order_id}/kot/{kot_id}/cancel")
def cancel_kot(
    order_id: int,
    kot_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    check_open_order(order)

    batch = db.query(KotBatch).filter(
        KotBatch.id == kot_id,
        KotBatch.order_id == order.id,
        KotBatch.restaurant_id == current_user.restaurant_id
    ).first()

    if not batch:
        raise HTTPException(status_code=404, detail="KOT not found")

    if batch.status == "cancelled":
        raise HTTPException(status_code=400, detail="This KOT is already cancelled")

    try:
        batch.status = "cancelled"

        # Recalculate using pending and active KOT items only.
        recalculate_order(order, db)

        db.commit()
        db.refresh(order)

    except Exception:
        db.rollback()
        raise

    return {
        "message": f"KOT #{batch.kot_number} cancelled successfully",
        "order": order_response(order, db)
    }


# ==========================================
# UPDATE ITEM QUANTITY
# ==========================================

@router.put("/{order_id}/items/{order_item_id}")
def update_order_item(
    order_id: int,
    order_item_id: int,
    data: OrderItemUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    check_open_order(order)

    item = db.query(OrderItem).filter(
        OrderItem.id == order_item_id,
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="Order item not found")

    if item.kot_batch_id is not None:
        batch = db.query(KotBatch).filter(
            KotBatch.id == item.kot_batch_id,
            KotBatch.order_id == order.id,
            KotBatch.status == "active"
        ).first()

        if not batch:
            raise HTTPException(
                status_code=400,
                detail="Items from a cancelled KOT cannot be changed"
            )

    item.quantity = data.quantity
    item.line_total = Decimal(str(item.unit_price)) * data.quantity

    try:
        recalculate_order(order, db)
        db.commit()
        db.refresh(order)
    except Exception:
        db.rollback()
        raise

    return {
        "message": "Quantity updated successfully",
        "order": order_response(order, db)
    }


# ==========================================
# REMOVE ITEM
# ==========================================

@router.delete("/{order_id}/items/{order_item_id}")
def remove_order_item(
    order_id: int,
    order_item_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    order = get_restaurant_order(order_id, current_user.restaurant_id, db)
    check_open_order(order)

    item = db.query(OrderItem).filter(
        OrderItem.id == order_item_id,
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="Order item not found")

    if item.kot_batch_id is not None:
        batch = db.query(KotBatch).filter(
            KotBatch.id == item.kot_batch_id,
            KotBatch.order_id == order.id,
            KotBatch.status == "active"
        ).first()

        if not batch:
            raise HTTPException(
                status_code=400,
                detail="Items from a cancelled KOT cannot be removed"
            )

    try:
        db.delete(item)
        db.flush()
        recalculate_order(order, db)
        db.commit()
        db.refresh(order)
    except Exception:
        db.rollback()
        raise

    return {
        "message": "Item removed successfully",
        "order": order_response(order, db)
    }


# ==========================================
# GET ALL OPEN ORDERS
# ==========================================

@router.get("/")
def get_open_orders(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    orders = db.query(RestaurantOrder).filter(
        RestaurantOrder.restaurant_id == current_user.restaurant_id,
        RestaurantOrder.status == "open"
    ).order_by(RestaurantOrder.created_at.desc()).all()

    return [order_response(order, db) for order in orders]
