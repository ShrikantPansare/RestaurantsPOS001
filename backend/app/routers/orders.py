
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    RestaurantTable,
    RestaurantOrder,
    MenuCategory,
    MenuItem,
    OrderItem
)
from app.security import get_current_user


router = APIRouter(
    prefix="/orders",
    tags=["Order Management"]
)


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class OrderItemCreate(BaseModel):
    menu_item_id: int = Field(gt=0)
    quantity: int = Field(default=1, gt=0)


class OrderItemUpdate(BaseModel):
    quantity: int = Field(gt=0)


# ==========================================
# HELPER: GET RESTAURANT ORDER
# ==========================================

def get_restaurant_order(
    order_id: int,
    restaurant_id: int,
    db: Session
):
    order = db.query(RestaurantOrder).filter(
        RestaurantOrder.id == order_id,
        RestaurantOrder.restaurant_id == restaurant_id
    ).first()

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    return order


# ==========================================
# HELPER: CHECK ORDER IS OPEN
# ==========================================

def check_open_order(order: RestaurantOrder):

    if order.status != "open":
        raise HTTPException(
            status_code=400,
            detail="This order is already settled or cancelled"
        )


# ==========================================
# HELPER: RECALCULATE ORDER TOTAL
# ==========================================

def recalculate_order(order: RestaurantOrder, db: Session):

    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == order.restaurant_id
    ).all()

    subtotal = sum(
        (item.line_total for item in items),
        Decimal("0.00")
    )

    order.subtotal = subtotal

    # No discounts or taxes in this POS.
    order.discount = Decimal("0.00")
    order.tax = Decimal("0.00")
    order.total = subtotal

    db.flush()


# ==========================================
# HELPER: FORMAT ORDER RESPONSE
# ==========================================

def order_response(order: RestaurantOrder, db: Session):

    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == order.restaurant_id
    ).order_by(OrderItem.id.asc()).all()

    return {
        "id": order.id,
        "restaurant_id": order.restaurant_id,
        "table_id": order.table_id,
        "status": order.status,
        "items": [
            {
                "id": item.id,
                "bill_number": order.bill_number,
                "menu_item_id": item.menu_item_id,
                "item_name": item.item_name,
                "unit_price": float(item.unit_price),
                "quantity": item.quantity,
                "line_total": float(item.line_total)
            }
            for item in items
        ],
        "subtotal": float(order.subtotal or 0),
        "total": float(order.total or 0),
        "created_at": order.created_at
    }


# ==========================================
# CREATE OR GET OPEN ORDER FOR TABLE
# ==========================================

@router.post("/table/{table_id}")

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
        raise HTTPException(
            status_code=404,
            detail="Table not found"
        )

    if not table.is_active:
        raise HTTPException(
            status_code=400,
            detail="This table is inactive"
        )

    existing_order = db.query(RestaurantOrder).filter(
        RestaurantOrder.restaurant_id == current_user.restaurant_id,
        RestaurantOrder.table_id == table.id,
        RestaurantOrder.status == "open"
    ).order_by(RestaurantOrder.id.desc()).first()

    if existing_order:
        order_data = order_response(existing_order, db)

        return {
            "id": existing_order.id,
            "order_id": existing_order.id,
            "message": "Existing open order retrieved",
            "is_existing": True,
            "order": order_data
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

    order_data = order_response(order, db)

    return {
        "id": order.id,
        "order_id": order.id,
        "message": "New order created successfully",
        "is_existing": False,
        "order": order_data
    }

 

# ==========================================
# GET ORDER DETAILS / BILL
# ==========================================

@router.get("/{order_id}")
def get_order(
    order_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    order = get_restaurant_order(
        order_id,
        current_user.restaurant_id,
        db
    )

    return order_response(order, db)


# ==========================================
# ADD ITEM TO ORDER
# ==========================================

@router.post("/{order_id}/items")
def add_order_item(
    order_id: int,
    data: OrderItemCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    order = get_restaurant_order(
        order_id,
        current_user.restaurant_id,
        db
    )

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

    # If the same item already exists, increase its quantity.
    existing_item = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id,
        OrderItem.menu_item_id == menu_item.id
    ).first()

    if existing_item:

        existing_item.quantity += data.quantity

        existing_item.line_total = (
            Decimal(str(existing_item.unit_price))
            * existing_item.quantity
        )

    else:

        unit_price = Decimal(str(menu_item.price))

        order_item = OrderItem(
            restaurant_id=current_user.restaurant_id,
            order_id=order.id,
            menu_item_id=menu_item.id,
            item_name=menu_item.name,
            unit_price=unit_price,
            quantity=data.quantity,
            line_total=unit_price * data.quantity
        )

        db.add(order_item)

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

    order = get_restaurant_order(
        order_id,
        current_user.restaurant_id,
        db
    )

    check_open_order(order)

    item = db.query(OrderItem).filter(
        OrderItem.id == order_item_id,
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Order item not found"
        )

    item.quantity = data.quantity

    item.line_total = (
        Decimal(str(item.unit_price))
        * data.quantity
    )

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
# REMOVE ITEM FROM ORDER
# ==========================================

@router.delete("/{order_id}/items/{order_item_id}")
def remove_order_item(
    order_id: int,
    order_item_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    order = get_restaurant_order(
        order_id,
        current_user.restaurant_id,
        db
    )

    check_open_order(order)

    item = db.query(OrderItem).filter(
        OrderItem.id == order_item_id,
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Order item not found"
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
    ).order_by(
        RestaurantOrder.created_at.desc()
    ).all()

    return [
        order_response(order, db)
        for order in orders
    ]
