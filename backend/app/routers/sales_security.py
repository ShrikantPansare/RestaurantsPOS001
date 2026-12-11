import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Restaurant
from app.schemas import (
    SalesPasscodeRequest,
    SalesAccessResponse
)
from app.security import (
    get_current_user,
    hash_password,
    verify_password,
    create_token
)

router = APIRouter(
    prefix="/sales-security",
    tags=["Sales Security"]
)


@router.post("/set-passcode")
def set_sales_passcode(
    data: SalesPasscodeRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.role != "owner":
        raise HTTPException(
            status_code=403,
            detail="Only the owner can set the sales passcode"
        )

    if not re.fullmatch(r"\d{4,6}", data.passcode):
        raise HTTPException(
            status_code=400,
            detail="Passcode must contain 4 to 6 digits"
        )

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == current_user.restaurant_id
    ).first()

    restaurant.sales_passcode_hash = hash_password(data.passcode)

    db.commit()

    return {"message": "Sales passcode saved successfully"}


@router.post("/unlock", response_model=SalesAccessResponse)
def unlock_sales(
    data: SalesPasscodeRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == current_user.restaurant_id
    ).first()

    if not restaurant or not restaurant.sales_passcode_hash:
        raise HTTPException(
            status_code=400,
            detail="Please set a sales passcode first"
        )

    if not verify_password(
        data.passcode,
        restaurant.sales_passcode_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect sales passcode"
        )

    sales_token = create_token(
        {
            "sub": str(current_user.id),
            "restaurant_id": current_user.restaurant_id,
            "type": "sales"
        },
        10
    )

    return {
        "sales_access_token": sales_token,
        "message": "Sales access granted for 10 minutes"
    }