
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.utils.prefix_generator import generate_prefix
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
    create_token,
    get_current_user
)

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# ==========================================
# REGISTER RESTAURANT AND OWNER
# ==========================================

@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED
)
def register(
    data: RegisterRequest,
    db: Session = Depends(get_db)
):
    email = str(data.email).strip().lower()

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

        # Create 30 default restaurant tables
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

        # Generate JWT token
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


# ==========================================
# USER LOGIN
# ==========================================

@router.post(
    "/login",
    response_model=AuthResponse
)
def login(
    data: LoginRequest,
    db: Session = Depends(get_db)
):
    email = str(data.email).strip().lower()

    # Find user
    user = db.query(User).filter(
        User.email == email
    ).first()

    # Diagnostic: User not found
    if not user:
        print("DEBUG: USER NOT FOUND")
        print("DEBUG: LOGIN EMAIL:", repr(email))

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )


    # Diagnostic: Password hash format
    if user.password_hash:
        if "$" in user.password_hash:
            hash_parts = user.password_hash.split("$")
            hash_type = hash_parts[1] if len(hash_parts) > 1 else "Unknown"
        else:
            hash_type = "Other format"

        print("DEBUG: PASSWORD HASH TYPE:", hash_type)

    # Verify password
    try:
        password_valid = verify_password(
            data.password,
            user.password_hash
        )
    except Exception as e:
        print("DEBUG: PASSWORD VERIFICATION ERROR:", type(e).__name__)

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    print("DEBUG: PASSWORD VALID:", password_valid)

    if not password_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Check account status
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive"
        )

    # Generate JWT token
    access_token = create_token(
        {
            "sub": str(user.id),
            "type": "user"
        },
        60
    )

    print("DEBUG: LOGIN SUCCESSFUL")

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


# ==========================================
# GET CURRENT LOGGED-IN USER
# ==========================================

@router.get("/me")
def get_my_profile(
    current_user: User = Depends(get_current_user)
):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role,
        "restaurant_id": current_user.restaurant_id
    }
