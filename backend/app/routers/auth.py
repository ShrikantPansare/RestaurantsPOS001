
from fastapi import APIRouter, Depends, HTTPException, status
from app.utils.prefix_generator import generate_prefix
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Restaurant, User, RestaurantTable
from app.schemas import (
    RegisterRequest,
    LoginRequest,
    AuthResponse
)
from app.security import (
    hash_password,
    verify_password,
    create_token
)

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# REGISTER RESTAURANT AND OWNER
@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED
)
def register(
    data: RegisterRequest,
    db: Session = Depends(get_db)
):
    email = str(data.email).lower()

    # Check whether email already exists
    existing_user = db.query(User).filter(
        User.email == email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    try:
        # Generate restaurant-specific bill prefix
        prefix = generate_prefix(data.restaurant_name)

        # Create restaurant
        restaurant = Restaurant(
            name=data.restaurant_name,
            bill_prefix=prefix,
            next_bill_number=1
        )

        db.add(restaurant)
        db.flush()
        # Automatically create 30 default restaurant tables
        default_tables = [
            RestaurantTable(
                restaurant_id=restaurant.id,
                table_number=str(i)
            )
            for i in range(1, 31)
        ]       

        db.add_all(default_tables)

        # Create owner account
        user = User(
            full_name=data.full_name,
            email=email,
            password_hash=hash_password(data.password),
            role="owner",
            is_active=True,
            restaurant_id=restaurant.id
        )

        db.add(user)
        db.commit()
        db.refresh(user)

        # Generate login token
        access_token = create_token(
            {
                "sub": str(user.id),
                "type": "user"
            },
            60
        )

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user": user
        }

    except Exception:
        db.rollback()
        raise


# USER LOGIN
@router.post(
    "/login",
    response_model=AuthResponse
)
def login(
    data: LoginRequest,
    db: Session = Depends(get_db)
):
    email = str(data.email).lower()

    user = db.query(User).filter(
        User.email == email
    ).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not verify_password(
        data.password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive"
        )

    access_token = create_token(
        {
            "sub": str(user.id),
            "type": "user"
        },
        60
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


# GET CURRENT LOGGED-IN USER
@router.get("/me")
def get_my_profile(
    current_user=Depends(__import__(
        "app.security",
        fromlist=["get_current_user"]
    ).get_current_user)
):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role,
        "restaurant_id": current_user.restaurant_id
    }
