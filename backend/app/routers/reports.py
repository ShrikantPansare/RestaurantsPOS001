
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import RestaurantOrder, OrderItem, Payment, RestaurantTable
from app.security import get_sales_access
from typing import Optional


router = APIRouter(
    prefix="/reports",
    tags=["Sales History and Reports"]
)


def get_settled_sales_query(
    db: Session,
    restaurant_id: int,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
):
    """
    Returns only settled orders with their payment records,
    restricted to the logged-in user's restaurant.
    """

    query = db.query(
        RestaurantOrder,
        Payment
    ).join(
        Payment,
        (Payment.order_id == RestaurantOrder.id)
        & (Payment.restaurant_id == RestaurantOrder.restaurant_id)
    ).filter(
        RestaurantOrder.restaurant_id == restaurant_id,
        RestaurantOrder.status == "settled"
    )

    if start_date:
        start_datetime = datetime.combine(start_date, time.min)
        query = query.filter(
            RestaurantOrder.settled_at >= start_datetime
        )

    if end_date:
        # Include the entire end date.
        end_datetime = datetime.combine(
            end_date + timedelta(days=1),
            time.min
        )
        query = query.filter(
            RestaurantOrder.settled_at < end_datetime
        )

    return query


def validate_date_range(
    start_date: Optional[date],
    end_date: Optional[date]
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be after end date"
        )


def build_bill_response(order, payment, db):
    items = db.query(OrderItem).filter(
        OrderItem.order_id == order.id,
        OrderItem.restaurant_id == order.restaurant_id
    ).order_by(
        OrderItem.id.asc()
    ).all()

    table = db.query(RestaurantTable).filter(
        RestaurantTable.id == order.table_id,
        RestaurantTable.restaurant_id == order.restaurant_id
    ).first()

    return {
        "order_id": order.id,
        "table_id": order.table_id,
        "table_number": table.table_number if table else None,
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
        "total": float(order.total or 0),
        "settled_at": order.settled_at,
        "payment": {
            "payment_id": payment.id,
            "amount": float(payment.amount),
            "payment_method": payment.payment_method,
            "payment_date": payment.created_at
        }
    }


@router.get("/summary")
def sales_summary(
    start_date:   Optional[date]= Query(default=None),
    end_date:   Optional[date]= Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(get_sales_access)
):
    """
    Overall sales summary for the selected date range.
    """

    validate_date_range(start_date, end_date)

    sales = get_settled_sales_query(
        db,
        current_user.restaurant_id,
        start_date,
        end_date
    ).all()

    total_sales = Decimal("0.00")
    cash_sales = Decimal("0.00")
    upi_sales = Decimal("0.00")

    for order, payment in sales:
        amount = Decimal(str(payment.amount))
        total_sales += amount

        if payment.payment_method == "Cash":
            cash_sales += amount
        elif payment.payment_method == "UPI":
            upi_sales += amount

    total_bills = len(sales)

    average_bill = (
        total_sales / total_bills
        if total_bills > 0
        else Decimal("0.00")
    )

    return {
        "start_date": start_date,
        "end_date": end_date,
        "total_bills": total_bills,
        "total_sales": float(total_sales),
        "cash_sales": float(cash_sales),
        "upi_sales": float(upi_sales),
        "average_bill_value": round(float(average_bill), 2)
    }


@router.get("/sales")
def sales_history(
    start_date:   Optional[date]= Query(default=None),
    end_date:   Optional[date]= Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(get_sales_access)
):
    """
    Paginated history of settled bills.
    """

    validate_date_range(start_date, end_date)

    query = get_settled_sales_query(
        db,
        current_user.restaurant_id,
        start_date,
        end_date
    )

    total_records = query.count()

    sales = query.order_by(
        RestaurantOrder.settled_at.desc()
    ).offset(
        (page - 1) * limit
    ).limit(limit).all()

    bills = []

    for order, payment in sales:
        table = db.query(RestaurantTable).filter(
            RestaurantTable.id == order.table_id,
            RestaurantTable.restaurant_id == current_user.restaurant_id
        ).first()

        bills.append({
            "order_id": order.id,
            "table_number": table.table_number if table else None,
            "total": float(order.total or 0),
            "payment_method": payment.payment_method,
            "payment_amount": float(payment.amount),
            "settled_at": order.settled_at
        })

    return {
        "total_records": total_records,
        "page": page,
        "limit": limit,
        "total_pages": (
            (total_records + limit - 1) // limit
        ),
        "sales": bills
    }


@router.get("/daily")
def daily_sales_report(
    start_date:  Optional[date] = Query(default=None),
    end_date:  Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(get_sales_access)
):
    """
    Groups settled sales by settlement date.
    """

    validate_date_range(start_date, end_date)

    sales = get_settled_sales_query(
        db,
        current_user.restaurant_id,
        start_date,
        end_date
    ).order_by(
        RestaurantOrder.settled_at.asc()
    ).all()

    daily_totals = {}

    for order, payment in sales:
        if not order.settled_at:
            continue

        sale_date = order.settled_at.date().isoformat()

        if sale_date not in daily_totals:
            daily_totals[sale_date] = {
                "date": sale_date,
                "total_bills": 0,
                "total_sales": Decimal("0.00"),
                "cash_sales": Decimal("0.00"),
                "upi_sales": Decimal("0.00")
            }

        amount = Decimal(str(payment.amount))

        daily_totals[sale_date]["total_bills"] += 1
        daily_totals[sale_date]["total_sales"] += amount

        if payment.payment_method == "Cash":
            daily_totals[sale_date]["cash_sales"] += amount
        elif payment.payment_method == "UPI":
            daily_totals[sale_date]["upi_sales"] += amount

    report = []

    for day in daily_totals.values():
        report.append({
            "date": day["date"],
            "total_bills": day["total_bills"],
            "total_sales": float(day["total_sales"]),
            "cash_sales": float(day["cash_sales"]),
            "upi_sales": float(day["upi_sales"])
        })

    return {
        "total_days": len(report),
        "daily_sales": report
    }


@router.get("/sales/{order_id}")
def get_bill_details(
    order_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_sales_access)
):
    """
    Returns one settled bill with its items and payment details.
    """

    result = db.query(
        RestaurantOrder,
        Payment
    ).join(
        Payment,
        (Payment.order_id == RestaurantOrder.id)
        & (Payment.restaurant_id == RestaurantOrder.restaurant_id)
    ).filter(
        RestaurantOrder.id == order_id,
        RestaurantOrder.restaurant_id == current_user.restaurant_id,
        RestaurantOrder.status == "settled"
    ).first()

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Settled bill not found"
        )

    order, payment = result

    return build_bill_response(order, payment, db)
