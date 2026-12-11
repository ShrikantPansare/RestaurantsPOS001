
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models import Expense
from app.security import get_current_user


router = APIRouter(
    prefix="/expenses",
    tags=["Expense Management"]
)


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class ExpenseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    category: str
    amount: Decimal = Field(gt=0)
    payment_method: str = "Cash"
    expense_date: date
    description: str | None = None


class ExpenseUpdate(ExpenseCreate):
    pass


# ==========================================
# VALIDATION
# ==========================================

def validate_payment_method(method):

    if method not in ["Cash", "UPI", "Card", "Other"]:
        raise HTTPException(
            status_code=400,
            detail="Invalid payment method"
        )


# ==========================================
# RESPONSE FORMAT
# ==========================================

def expense_response(expense):

    return {
        "id": expense.id,
        "title": expense.title,
        "category": expense.category,
        "amount": float(expense.amount),
        "payment_method": expense.payment_method,
        "expense_date": expense.expense_date.date().isoformat(),
        "description": expense.description,
        "created_at": expense.created_at
    }


# ==========================================
# GET ALL EXPENSES
# ==========================================

@router.get("/")
def get_expenses(
    category: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    query = db.query(Expense).filter(
        Expense.restaurant_id == current_user.restaurant_id
    )

    if category:
        query = query.filter(
            Expense.category == category
        )

    if start_date:
        query = query.filter(
            Expense.expense_date >= datetime.combine(
                start_date, time.min
            )
        )

    if end_date:
        query = query.filter(
            Expense.expense_date < datetime.combine(
                end_date + timedelta(days=1), time.min
            )
        )

    expenses = query.order_by(
        Expense.expense_date.desc(),
        Expense.id.desc()
    ).all()

    return [expense_response(item) for item in expenses]


# ==========================================
# EXPENSE SUMMARY
# ==========================================

@router.get("/summary")
def expense_summary(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    restaurant_id = current_user.restaurant_id

    today = date.today()

    month_start = datetime.combine(
        today.replace(day=1), time.min
    )

    month_end = datetime.combine(
        today + timedelta(days=1), time.min
    )

    total = db.query(
        func.coalesce(func.sum(Expense.amount), 0)
    ).filter(
        Expense.restaurant_id == restaurant_id
    ).scalar()

    monthly = db.query(
        func.coalesce(func.sum(Expense.amount), 0)
    ).filter(
        Expense.restaurant_id == restaurant_id,
        Expense.expense_date >= month_start,
        Expense.expense_date < month_end
    ).scalar()

    today_total = db.query(
        func.coalesce(func.sum(Expense.amount), 0)
    ).filter(
        Expense.restaurant_id == restaurant_id,
        Expense.expense_date >= datetime.combine(today, time.min),
        Expense.expense_date < month_end
    ).scalar()

    categories = db.query(
        Expense.category,
        func.sum(Expense.amount)
    ).filter(
        Expense.restaurant_id == restaurant_id
    ).group_by(
        Expense.category
    ).all()

    return {
        "total_expenses": float(total),
        "monthly_expenses": float(monthly),
        "today_expenses": float(today_total),
        "category_summary": [
            {
                "category": category,
                "amount": float(amount)
            }
            for category, amount in categories
        ]
    }


# ==========================================
# ADD EXPENSE
# ==========================================

@router.post("/")
def add_expense(
    data: ExpenseCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    validate_payment_method(data.payment_method)

    expense = Expense(
        restaurant_id=current_user.restaurant_id,
        title=data.title.strip(),
        category=data.category,
        amount=data.amount,
        payment_method=data.payment_method,
        expense_date=datetime.combine(
            data.expense_date, time.min
        ),
        description=data.description
    )

    try:
        db.add(expense)
        db.commit()
        db.refresh(expense)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Expense added successfully",
        "expense": expense_response(expense)
    }


# ==========================================
# UPDATE EXPENSE
# ==========================================

@router.put("/{expense_id}")
def update_expense(
    expense_id: int,
    data: ExpenseUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    expense = db.query(Expense).filter(
        Expense.id == expense_id,
        Expense.restaurant_id == current_user.restaurant_id
    ).first()

    if not expense:
        raise HTTPException(
            status_code=404,
            detail="Expense not found"
        )

    validate_payment_method(data.payment_method)

    expense.title = data.title.strip()
    expense.category = data.category
    expense.amount = data.amount
    expense.payment_method = data.payment_method
    expense.expense_date = datetime.combine(
        data.expense_date, time.min
    )
    expense.description = data.description

    try:
        db.commit()
        db.refresh(expense)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Expense updated successfully",
        "expense": expense_response(expense)
    }


# ==========================================
# DELETE EXPENSE
# ==========================================

@router.delete("/{expense_id}")
def delete_expense(
    expense_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    expense = db.query(Expense).filter(
        Expense.id == expense_id,
        Expense.restaurant_id == current_user.restaurant_id
    ).first()

    if not expense:
        raise HTTPException(
            status_code=404,
            detail="Expense not found"
        )

    try:
        db.delete(expense)
        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Expense deleted successfully"
    }
