
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Restaurant,
    RestaurantOrder,
    OrderItem,
    Payment,
    RestaurantTable
)
from app.security import get_current_user


router = APIRouter(
    prefix="/payments",
    tags=["Payments"]
)


class PaymentRequest(BaseModel):
    payment_method: Literal["cash", "upi", "card", "other"]


@router.post("/orders/{order_id}/settle")
def settle_order(
    order_id: int,
    data: PaymentRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    # 1. Find order belonging to the logged-in user's restaurant
    order = db.query(RestaurantOrder).filter(
        RestaurantOrder.id == order_id,
        RestaurantOrder.restaurant_id == current_user.restaurant_id
    ).first()

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    if order.status != "open":
        raise HTTPException(
            status_code=400,
            detail="Order is already settled or closed"
        )

    # 2. Fetch order items
    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id
    ).all()

    if not items:
        raise HTTPException(
            status_code=400,
            detail="Cannot settle an empty order"
        )

    # 3. Calculate total
    total_amount = sum(
    (
        Decimal(str(item.quantity)) *
        Decimal(str(item.unit_price))
    )
    for item in items
)

    if total_amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid payment amount"
        )

    # 4. Check existing payment
    existing_payment = db.query(Payment).filter(
        Payment.order_id == order.id
    ).first()

    if existing_payment:
        raise HTTPException(
            status_code=400,
            detail="Payment already exists for this order"
        )

    # 5. Validate table
    table = db.query(RestaurantTable).filter(
        RestaurantTable.id == order.table_id,
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).first()

    if not table:
        raise HTTPException(
            status_code=404,
            detail="Table not found"
        )

    try:
        # 6. Mark order as settled only if it is still open.
        # This conditional update helps prevent duplicate settlement.
        settlement_time = datetime.now(timezone.utc)

        result = db.execute(
            update(RestaurantOrder)
            .where(
                RestaurantOrder.id == order.id,
                RestaurantOrder.restaurant_id == current_user.restaurant_id,
                RestaurantOrder.status == "open"
            )
            .values(
                status="settled",
                settled_at=settlement_time
            )
        )

        if result.rowcount != 1:
            db.rollback()
            raise HTTPException(
                status_code=400,
                detail="This order has already been settled"
            )

        # 7. Increment this restaurant's bill counter atomically
        counter_result = db.execute(
            update(Restaurant)
            .where(
                Restaurant.id == current_user.restaurant_id
            )
            .values(
                next_bill_number=Restaurant.next_bill_number + 1
            )
        )

        if counter_result.rowcount != 1:
            db.rollback()
            raise HTTPException(
                status_code=404,
                detail="Restaurant not found"
            )

        # 8. Read the updated restaurant counter and prefix
        restaurant = db.query(Restaurant).filter(
            Restaurant.id == current_user.restaurant_id
        ).first()

        if not restaurant or not restaurant.bill_prefix:
            db.rollback()
            raise HTTPException(
                status_code=400,
                detail="Restaurant bill prefix is not configured"
            )

        # Counter was incremented, so subtract 1 for this bill
        generated_bill_number = (
            f"{restaurant.bill_prefix}-"
            f"{restaurant.next_bill_number - 1:06d}"
        )

        # 9. Save bill number and order totals
        order.bill_number = generated_bill_number
        order.subtotal = total_amount
        order.discount = Decimal("0.00")
        order.tax = Decimal("0.00")
        order.total = total_amount
        order.status = "settled"
        order.settled_at = settlement_time

        # 10. Create payment record
        
    # 10. Create payment record

        payment_method = {
                "cash": "Cash",
                "upi": "UPI",
                "card": "Card",
                "other": "Other"
        }[data.payment_method]

        payment = Payment(
            order_id=order.id,
            restaurant_id=current_user.restaurant_id,
            amount=total_amount,
            payment_method=payment_method
        )

        db.add(payment)


      

        # 11. Free the table
        #table.status = "available"

        # 12. Commit everything together
        db.commit()

        db.refresh(order)
        db.refresh(payment)

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        print("PAYMENT SETTLEMENT ERROR:", repr(e))
        raise HTTPException(
            status_code=500,
            detail="Payment settlement failed"
        )

    # 13. Prepare receipt response
    return {
        "message": "Payment settled successfully",
        "bill_number": order.bill_number,
        "order_id": order.id,
        "restaurant_id": order.restaurant_id,
        "table_id": order.table_id,
        "table_number": table.table_number,
        "status": order.status,
        "items": [
            {
                "item_id": item.menu_item_id,
                "quantity": item.quantity,
                "price": float(item.unit_price),
                "total": float(item.line_total)
            }
            for item in items
        ],
        "subtotal": float(order.subtotal),
        "discount": float(order.discount),
        "tax": float(order.tax),
        "total": float(order.total),
        "settled_at": order.settled_at,
        "payment": {
            "id": payment.id,
            "amount": float(payment.amount),
            "payment_method": payment.payment_method,
            "created_at": payment.created_at
        }
    }
