
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

from app.database import get_db
from app.models import (
    RestaurantOrder,
    RestaurantTable,
    OrderItem,
    Payment
)
from app.security import get_sales_access


router = APIRouter(
    prefix="/sales",
    tags=["Sales and Reports"]
)

IST = ZoneInfo("Asia/Kolkata")


def get_report_dates(period: str, report_date: date):
    if period == "daily":
        start_date = report_date
        end_date = report_date + timedelta(days=1)

    elif period == "weekly":
        start_date = report_date - timedelta(days=report_date.weekday())
        end_date = start_date + timedelta(days=7)

    elif period == "monthly":
        start_date = report_date.replace(day=1)

        if start_date.month == 12:
            end_date = date(start_date.year + 1, 1, 1)
        else:
            end_date = date(start_date.year, start_date.month + 1, 1)

    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid report period"
        )

    start_ist = datetime.combine(start_date, time.min, tzinfo=IST)
    end_ist = datetime.combine(end_date, time.min, tzinfo=IST)

    return (
        start_date,
        end_date,
        start_ist.astimezone(timezone.utc),
        end_ist.astimezone(timezone.utc)
    )


def get_report_data(
    period: str,
    report_date: date,
    current_user,
    db: Session,
    custom_end_date: date = None
):
    if custom_end_date:
        start_date = report_date
        end_date = custom_end_date + timedelta(days=1)

        start_ist = datetime.combine(
            start_date, time.min, tzinfo=IST
        )
        end_ist = datetime.combine(
            end_date, time.min, tzinfo=IST
        )

        start_utc = start_ist.astimezone(timezone.utc)
        end_utc = end_ist.astimezone(timezone.utc)

    else:
        start_date, end_date, start_utc, end_utc = get_report_dates(
            period,
            report_date
        )

    rows = (
        db.query(
            RestaurantOrder,
            RestaurantTable,
            Payment
        )
        .join(
            Payment,
            and_(
                Payment.order_id == RestaurantOrder.id,
                Payment.restaurant_id == RestaurantOrder.restaurant_id
            )
        )
        .join(
            RestaurantTable,
            and_(
                RestaurantTable.id == RestaurantOrder.table_id,
                RestaurantTable.restaurant_id == RestaurantOrder.restaurant_id
            )
        )
        .filter(
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.status == "settled",
            or_(
                and_(
                    Payment.business_date >= start_date,
                    Payment.business_date < end_date
                ),
                and_(
                    Payment.business_date.is_(None),
                    RestaurantOrder.settled_at >= start_utc,
                    RestaurantOrder.settled_at < end_utc
                )
            )
        )
        .order_by(RestaurantOrder.settled_at.desc())
        .all()
    )

    totals = {
        "Cash": 0.0,
        "UPI": 0.0,
        "Card": 0.0,
        "Other": 0.0
    }

    bills = []
    total_sales = 0.0

    for order, table, payment in rows:
        amount = float(payment.amount or 0)
        method = payment.payment_method

        if method in totals:
            totals[method] += amount

        total_sales += amount

        items = db.query(OrderItem).filter(
            OrderItem.order_id == order.id,
            OrderItem.restaurant_id == current_user.restaurant_id
        ).all()

        settled_at = order.settled_at

        if settled_at and settled_at.tzinfo is None:
            settled_at = settled_at.replace(tzinfo=timezone.utc)

        local_settled_at = (
            settled_at.astimezone(IST)
            if settled_at else None
        )

        bills.append({
            "order_id": order.id,
            "bill_number": order.bill_number,
            "date": (
                payment.business_date.isoformat()
                if payment.business_date
                else (
                    local_settled_at.strftime("%Y-%m-%d")
                    if local_settled_at else None
                )
            ),
            "time": (
                local_settled_at.strftime("%I:%M %p")
                if local_settled_at else None
            ),
            "payment_date": (
                local_settled_at.isoformat()
                if local_settled_at else None
            ),
            "table": table.table_number,
            "items_count": sum(item.quantity for item in items),
            "items_sold": ", ".join(
                f"{item.item_name} x {item.quantity}"
                for item in items
            ),
            "subtotal": float(order.subtotal or 0),
            "discount": float(order.discount or 0),
            "round_off": float(order.round_off or 0),
            "tax": float(order.tax or 0),
            "payment_method": method,
            "total": float(order.total or 0)
        })

    return {
        "period": period,
        "start_date": start_date.isoformat(),
        "end_date": (end_date - timedelta(days=1)).isoformat(),
        "total_sales": round(total_sales, 2),
        "total_bills": len(bills),
        "payment_summary": {
            "cash": round(totals["Cash"], 2),
            "upi": round(totals["UPI"], 2),
            "card": round(totals["Card"], 2),
            "other": round(totals["Other"], 2)
        },
        "bills": bills
    }

@router.get("/reports/{period}")
def get_sales_report(
    period: str,
    report_date: date = Query(default=None),
    current_user=Depends(get_sales_access),
    db: Session = Depends(get_db)
):
    if period not in ["daily", "weekly", "monthly"]:
        raise HTTPException(
            status_code=400,
            detail="Period must be daily, weekly or monthly"
        )

    selected_date = report_date or datetime.now(IST).date()

    return get_report_data(
        period,
        selected_date,
        current_user,
        db
    )


# 1. Custom report FIRST
@router.get("/custom-range")
def get_custom_sales_report(
    start_date: date = Query(...),
    end_date: date = Query(...),
    current_user=Depends(get_sales_access),
    db: Session = Depends(get_db)
):
    if start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be after end date."
        )

    if end_date > datetime.now(IST).date():
        raise HTTPException(
            status_code=400,
            detail="End date cannot be in the future."
        )

    return get_report_data(
        "custom",
        start_date,
        current_user,
        db,
        custom_end_date=end_date
    )


# # 2. Existing daily/weekly/monthly report AFTER
# @router.get("/reports/{period}")
# def get_sales_report(
#     period: str,
#     report_date: date = Query(default=None),
#     current_user=Depends(get_sales_access),
#     db: Session = Depends(get_db)
# ):
#     if period not in ["daily", "weekly", "monthly"]:
#         raise HTTPException(
#             status_code=400,
#             detail="Period must be daily, weekly or monthly"
#         )

#     selected_date = report_date or datetime.now(IST).date()

#     return get_report_data(
#         period,
#         selected_date,
#         current_user,
#         db
#     )

@router.get("/orders/{order_id}")
def get_sales_bill(
    order_id: int,
    current_user=Depends(get_sales_access),
    db: Session = Depends(get_db)
):
    result = (
        db.query(
            RestaurantOrder,
            RestaurantTable,
            Payment
        )
        .join(
            Payment,
            and_(
                Payment.order_id == RestaurantOrder.id,
                Payment.restaurant_id == RestaurantOrder.restaurant_id
            )
        )
        .join(
            RestaurantTable,
            and_(
                RestaurantTable.id == RestaurantOrder.table_id,
                RestaurantTable.restaurant_id == RestaurantOrder.restaurant_id
            )
        )
        .filter(
            RestaurantOrder.id == order_id,
            RestaurantOrder.restaurant_id == current_user.restaurant_id,
            RestaurantOrder.status == "settled"
        )
        .first()
    )

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Settled bill not found"
        )

    order, table, payment = result

    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == current_user.restaurant_id
    ).order_by(OrderItem.id.asc()).all()

    settled_at = order.settled_at

    if settled_at and settled_at.tzinfo is None:
        settled_at = settled_at.replace(tzinfo=timezone.utc)

    local_settled_at = (
        settled_at.astimezone(IST)
        if settled_at else None
    )

    return {
        "order_id": order.id,
        "bill_number": order.bill_number,
        "date": (
            payment.business_date.isoformat()
            if payment.business_date
            else (
                local_settled_at.strftime("%Y-%m-%d")
                if local_settled_at else None
            )
        ),
        "time": (
            local_settled_at.strftime("%I:%M %p")
            if local_settled_at else None
        ),
        "table": table.table_number,
        "status": order.status,
        "items": [
            {
                "item_name": item.item_name,
                "unit_price": float(item.unit_price),
                "quantity": item.quantity,
                "line_total": float(item.line_total)
            }
            for item in items
        ],
        "subtotal": float(order.subtotal or 0),
        "discount": float(order.discount or 0),
        "round_off": float(order.round_off or 0),
        "tax": float(order.tax or 0),
        "total": float(order.total or 0),
        "payment_method": payment.payment_method,
        "payment_amount": float(payment.amount),
        "payment_date": (
            local_settled_at.isoformat()
            if local_settled_at else None
        )
    }
