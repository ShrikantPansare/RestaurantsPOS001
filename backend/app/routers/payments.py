from datetime import datetime, date, timezone
from zoneinfo import ZoneInfo
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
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

IST = ZoneInfo("Asia/Kolkata")


class PaymentRequest(BaseModel):
    payment_method: Literal["cash", "upi", "card", "other"]
    discount: Decimal = Field(default=Decimal("0.00"), ge=0)
    round_off: Decimal = Field(default=Decimal("0.00"), ge=0)
    business_date: date | None = None


def calculate_round_off(amount: Decimal) -> Decimal:
    last_digit = amount % Decimal("10")

    if last_digit == Decimal("0") or last_digit == Decimal("5"):
        return Decimal("0.00")

    if last_digit < Decimal("5"):
        return Decimal("5.00") - last_digit

    return Decimal("10.00") - last_digit


@router.post("/orders/{order_id}/settle")
def settle_order(
    order_id: int,
    data: PaymentRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):

    order = db.query(RestaurantOrder).filter(
        RestaurantOrder.id == order_id,
        RestaurantOrder.restaurant_id == current_user.restaurant_id
    ).first()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if order.status != "open":
        raise HTTPException(
            status_code=400,
            detail="Order is already settled or closed"
        )

    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id
    ).all()

    if not items:
        raise HTTPException(
            status_code=400,
            detail="Cannot settle an empty order"
        )

    subtotal = sum(
        Decimal(str(item.quantity)) * Decimal(str(item.unit_price))
        for item in items
    )

    if subtotal <= 0:
        raise HTTPException(status_code=400, detail="Invalid payment amount")

    discount = data.discount.quantize(Decimal("0.01"))

    if discount > subtotal:
        raise HTTPException(
            status_code=400,
            detail="Discount cannot exceed subtotal"
        )

    amount_after_discount = subtotal - discount
    round_off = data.round_off.quantize(Decimal("0.01"))

    final_total = (
        amount_after_discount + round_off
    ).quantize(Decimal("0.01"))

    if final_total <= 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid final payment amount"
        )

    existing_payment = db.query(Payment).filter(
        Payment.order_id == order.id
    ).first()

    if existing_payment:
        raise HTTPException(
            status_code=400,
            detail="Payment already exists for this order"
        )

    table = db.query(RestaurantTable).filter(
        RestaurantTable.id == order.table_id,
        RestaurantTable.restaurant_id == current_user.restaurant_id
    ).first()

    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    try:
        # Actual settlement timestamp remains the real current time.
        settlement_time = datetime.now(timezone.utc)

        # Reporting date is separate from the actual settlement timestamp.
        selected_business_date = (
            data.business_date
            or datetime.now(IST).date()
        )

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

        counter_result = db.execute(
            update(Restaurant)
            .where(Restaurant.id == current_user.restaurant_id)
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

        restaurant = db.query(Restaurant).filter(
            Restaurant.id == current_user.restaurant_id
        ).first()

        if not restaurant or not restaurant.bill_prefix:
            db.rollback()
            raise HTTPException(
                status_code=400,
                detail="Restaurant bill prefix is not configured"
            )

        generated_bill_number = (
            f"{restaurant.bill_prefix}-"
            f"{restaurant.next_bill_number - 1:06d}"
        )

        order.bill_number = generated_bill_number
        order.subtotal = subtotal
        order.discount = discount
        order.round_off = round_off
        order.tax = Decimal("0.00")
        order.total = final_total
        order.settled_at = settlement_time

        payment_method = {
            "cash": "Cash",
            "upi": "UPI",
            "card": "Card",
            "other": "Other"
        }[data.payment_method]

        payment = Payment(
            order_id=order.id,
            restaurant_id=current_user.restaurant_id,
            amount=final_total,
            payment_method=payment_method,
            business_date=selected_business_date
        )

        db.add(payment)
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
                "item_name": item.item_name,
                "quantity": item.quantity,
                "price": float(item.unit_price),
                "total": float(item.line_total)
            }
            for item in items
        ],
        "subtotal": float(order.subtotal),
        "discount": float(order.discount),
        "round_off": float(order.round_off),
        "tax": float(order.tax),
        "total": float(order.total),
        "settled_at": order.settled_at,
        "business_date": payment.business_date,
        "payment": {
            "id": payment.id,
            "amount": float(payment.amount),
            "payment_method": payment.payment_method,
            "created_at": payment.created_at
        }
    }
