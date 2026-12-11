
from sqlalchemy.orm import Session
from app.models import Restaurant


def generate_bill_number(db: Session, restaurant_id: int):

    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id
    ).with_for_update().first()

    if not restaurant:
        raise ValueError("Restaurant not found")

    prefix = restaurant.bill_prefix
    number = restaurant.next_bill_number

    bill_number = f"{prefix}-{number:06d}"

    restaurant.next_bill_number += 1

    db.flush()

    return bill_number
