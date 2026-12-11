
from pathlib import Path
from io import BytesIO
from decimal import Decimal
from uuid import uuid4

from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form
)
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Optional

from app.database import get_db
from app.models import MenuCategory, MenuItem, OrderItem
from app.security import get_current_user


router = APIRouter(
    prefix="/menu",
    tags=["Menu Management"]
)


# ==========================================
# IMAGE CONFIGURATION
# ==========================================

UPLOAD_DIR = (
    Path(__file__).resolve().parent.parent.parent
    / "uploads"
    / "menu_items"
)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_IMAGE_SIZE = 5 * 1024 * 1024

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp"
}


def save_menu_image(file: UploadFile) -> str:

    contents = file.file.read()

    if not contents:
        raise HTTPException(400, "Image file is empty")

    if len(contents) > MAX_IMAGE_SIZE:
        raise HTTPException(
            400,
            "Image size must not exceed 5 MB"
        )

    try:
        image = Image.open(BytesIO(contents))
        image_format = image.format
        image.verify()

    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(
            400,
            "Please upload a valid JPG, PNG or WEBP image"
        )

    if image_format not in ALLOWED_FORMATS:
        raise HTTPException(
            400,
            "Only JPG, PNG and WEBP images are allowed"
        )

    extension = ALLOWED_FORMATS[image_format]
    filename = f"{uuid4().hex}{extension}"

    file_path = UPLOAD_DIR / filename
    file_path.write_bytes(contents)

    return f"/uploads/menu_items/{filename}"


def remove_menu_image(image_path: Optional[str]):

    if not image_path:
        return

    filename = Path(image_path).name

    if not filename:
        return

    file_path = (UPLOAD_DIR / filename).resolve()

    if file_path.parent == UPLOAD_DIR.resolve() and file_path.is_file():
        file_path.unlink()


def validate_category(
    category_id: int,
    restaurant_id: int,
    db: Session
):
    category = db.query(MenuCategory).filter(
        MenuCategory.id == category_id,
        MenuCategory.restaurant_id == restaurant_id
    ).first()

    if not category:
        raise HTTPException(
            404,
            "Menu category not found"
        )

    if not category.is_active:
        raise HTTPException(
            400,
            "Cannot add food items to an inactive category"
        )

    return category


def menu_item_response(item: MenuItem):

    return {
        "id": item.id,
        "category_id": item.category_id,
        "name": item.name,
        "description": item.description,
        "price": float(item.price),
        "image_path": item.image_path,
        "is_available": item.is_available
    }


# ==========================================
# MENU CATEGORIES
# ==========================================

class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    sort_order: int = 0


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=100
    )
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None


# ==========================================
# ADD CATEGORY
# ==========================================

@router.post("/categories")
def create_category(
    data: CategoryCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    category_name = data.name.strip()

    if not category_name:
        raise HTTPException(400, "Category name cannot be empty")

    existing = db.query(MenuCategory).filter(
        MenuCategory.restaurant_id == current_user.restaurant_id,
        func.lower(MenuCategory.name) == category_name.lower()
    ).first()

    if existing:
        raise HTTPException(400, "This category already exists")

    category = MenuCategory(
        restaurant_id=current_user.restaurant_id,
        name=category_name,
        sort_order=data.sort_order
    )

    db.add(category)
    db.commit()
    db.refresh(category)

    return {
        "message": "Category created successfully",
        "category": {
            "id": category.id,
            "name": category.name,
            "sort_order": category.sort_order,
            "is_active": category.is_active
        }
    }

# ==========================================
# GET ALL CATEGORIES
# ==========================================

@router.get("/categories")
def get_categories(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    categories = db.query(MenuCategory).filter(
        MenuCategory.restaurant_id == current_user.restaurant_id
    ).order_by(
        MenuCategory.sort_order.asc(),
        MenuCategory.id.asc()
    ).all()

    return [
        {
            "id": category.id,
            "name": category.name,
            "sort_order": category.sort_order,
            "is_active": category.is_active
        }
        for category in categories
    ]


# ==========================================
# UPDATE CATEGORY
# ==========================================

@router.put("/categories/{category_id}")
def update_category(
    category_id: int,
    data: CategoryUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    category = db.query(MenuCategory).filter(
        MenuCategory.id == category_id,
        MenuCategory.restaurant_id == current_user.restaurant_id
    ).first()

    if not category:
        raise HTTPException(404, "Category not found")

    updates = data.model_dump(
        exclude_unset=True,
        exclude_none=True
    )

    if "name" in updates:
        new_name = updates["name"].strip()

        if not new_name:
            raise HTTPException(400, "Category name cannot be empty")

        existing = db.query(MenuCategory).filter(
            MenuCategory.restaurant_id == current_user.restaurant_id,
            func.lower(MenuCategory.name) == new_name.lower(),
            MenuCategory.id != category_id
        ).first()

        if existing:
            raise HTTPException(400, "This category already exists")

        updates["name"] = new_name

    for key, value in updates.items():
        setattr(category, key, value)

    db.commit()
    db.refresh(category)

    return {
        "message": "Category updated successfully",
        "category": {
            "id": category.id,
            "name": category.name,
            "sort_order": category.sort_order,
            "is_active": category.is_active
        }
    }


# ==========================================
# DELETE CATEGORY
# ==========================================

@router.delete("/categories/{category_id}")
def delete_category(
    category_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    category = db.query(MenuCategory).filter(
        MenuCategory.id == category_id,
        MenuCategory.restaurant_id == current_user.restaurant_id
    ).first()

    if not category:
        raise HTTPException(404, "Category not found")

    associated_items = db.query(MenuItem).filter(
        MenuItem.restaurant_id == current_user.restaurant_id,
        MenuItem.category_id == category.id
    ).first()

    if associated_items:
        raise HTTPException(
            400,
            "Cannot delete category because menu items are associated with it. Deactivate the category instead."
        )

    db.delete(category)
    db.commit()

    return {"message": "Category deleted successfully"}


# ==========================================
# ADD MENU ITEM
# ==========================================

@router.post("/items")
def create_menu_item(
    category_id: int = Form(..., gt=0),
    name: str = Form(..., min_length=1, max_length=150),
    price: Decimal = Form(..., ge=0),
    description: Optional[str] = Form(None),
    image: Optional[UploadFile] = File(None),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    item_name = name.strip()

    if not item_name:
        raise HTTPException(400, "Food item name cannot be empty")

    validate_category(
        category_id,
        current_user.restaurant_id,
        db
    )

    image_path = None

    if image and image.filename:
        image_path = save_menu_image(image)

    item = MenuItem(
        restaurant_id=current_user.restaurant_id,
        category_id=category_id,
        name=item_name,
        description=description.strip() if description else None,
        price=price,
        image_path=image_path
    )

    try:
        db.add(item)
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()
        remove_menu_image(image_path)
        raise

    return {
        "message": "Menu item created successfully",
        "item": menu_item_response(item)
    }


# ==========================================
# GET MENU ITEMS
# ==========================================

@router.get("/items")
def get_menu_items(
    category_id: Optional[int] = None,
    include_inactive: bool = False,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(MenuItem).join(
        MenuCategory,
        MenuItem.category_id == MenuCategory.id
    ).filter(
        MenuItem.restaurant_id == current_user.restaurant_id
    )

    if not include_inactive:
        query = query.filter(
            MenuItem.is_available == True,
            MenuCategory.is_active == True
        )

    if category_id is not None:
        query = query.filter(
            MenuItem.category_id == category_id
        )

    items = query.order_by(MenuItem.id.asc()).all()

    return [
        menu_item_response(item)
        for item in items
    ]


# ==========================================
# GET SINGLE MENU ITEM
# ==========================================

@router.get("/items/{item_id}")
def get_menu_item(
    item_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    item = db.query(MenuItem).filter(
        MenuItem.id == item_id,
        MenuItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(404, "Menu item not found")

    return menu_item_response(item)


# ==========================================
# UPDATE MENU ITEM
# ==========================================

@router.put("/items/{item_id}")
def update_menu_item(
    item_id: int,
    category_id: Optional[int] = Form(None, gt=0),
    name: Optional[str] = Form(None, min_length=1, max_length=150),
    price: Optional[Decimal] = Form(None, ge=0),
    description: Optional[str] = Form(None),
    is_available: Optional[bool] = Form(None),
    image: Optional[UploadFile] = File(None),
    remove_image: bool = Form(False),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    item = db.query(MenuItem).filter(
        MenuItem.id == item_id,
        MenuItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(404, "Menu item not found")

    if category_id is not None:
        validate_category(
            category_id,
            current_user.restaurant_id,
            db
        )
        item.category_id = category_id

    if name is not None:
        new_name = name.strip()

        if not new_name:
            raise HTTPException(400, "Food item name cannot be empty")

        item.name = new_name

    if price is not None:
        item.price = price

    if description is not None:
        item.description = description.strip() or None

    if is_available is not None:
        item.is_available = is_available

    old_image_path = item.image_path
    new_image_path = None

    if image and image.filename:
        new_image_path = save_menu_image(image)
        item.image_path = new_image_path

    elif remove_image:
        item.image_path = None

    try:
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()
        remove_menu_image(new_image_path)
        raise

    if new_image_path or remove_image:
        remove_menu_image(old_image_path)

    return {
        "message": "Menu item updated successfully",
        "item": menu_item_response(item)
    }


# ==========================================
# DELETE MENU ITEM
# ==========================================

@router.delete("/items/{item_id}")
def delete_menu_item(
    item_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    item = db.query(MenuItem).filter(
        MenuItem.id == item_id,
        MenuItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(404, "Menu item not found")

    # Preserve old bills using their saved item name and price.
    historical_items = db.query(OrderItem).filter(
        OrderItem.restaurant_id == current_user.restaurant_id,
        OrderItem.menu_item_id == item.id
    ).all()

    for old_item in historical_items:
        old_item.menu_item_id = None

    old_image_path = item.image_path

    try:
        db.delete(item)
        db.commit()

    except Exception:
        db.rollback()
        raise

    remove_menu_image(old_image_path)

    return {
        "message": "Menu item deleted successfully. Previous bill records are preserved."
    }
