
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models import InventoryItem, InventoryCategory
from app.security import get_current_user


router = APIRouter(
    prefix="/inventory",
    tags=["Inventory Management"]
)


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class InventoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    category: str
    quantity: Decimal = Field(ge=0)
    unit: str
    min_stock: Decimal = Field(default=Decimal("5"), ge=0)
    purchase_price: Decimal = Field(default=Decimal("0"), ge=0)
    supplier: str | None = None
    description: str | None = None


class InventoryUpdate(InventoryCreate):
    pass


class StockUpdate(BaseModel):
    quantity: Decimal = Field(gt=0)

class InventoryCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class InventoryCategoryUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)    


def validate_inventory_category(db, restaurant_id, category_name):
    category = db.query(InventoryCategory).filter(
        InventoryCategory.restaurant_id == restaurant_id,
        func.lower(InventoryCategory.name) == category_name.strip().lower()
    ).first()

    if not category:
        raise HTTPException(
            status_code=400,
            detail="Please select a valid inventory category."
        )

    return category.name    

# ==========================================
# RESPONSE FORMAT
# ==========================================

def inventory_response(item):

    quantity = Decimal(str(item.quantity))
    minimum = Decimal(str(item.min_stock))

    return {
        "id": item.id,
        "name": item.name,
        "category": item.category,
        "quantity": float(quantity),
        "unit": item.unit,
        "min_stock": float(minimum),
        "purchase_price": float(item.purchase_price),
        "total_value": float(
            quantity * Decimal(str(item.purchase_price))
        ),
        "supplier": item.supplier,
        "description": item.description,
        "stock_status": (
            "Low Stock" if quantity <= minimum else "In Stock"
        ),
        "created_at": item.created_at,
        "updated_at": item.updated_at
    }


# ==========================================
# INVENTORY CATEGORY MANAGEMENT
# ==========================================

def category_response(category, db):
    item_count = db.query(InventoryItem).filter(
        InventoryItem.restaurant_id == category.restaurant_id,
        InventoryItem.category == category.name
    ).count()

    return {
        "id": category.id,
        "name": category.name,
        "item_count": item_count
    }


# GET ALL CATEGORIES
@router.get("/categories")
def get_inventory_categories(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    restaurant_id = current_user.restaurant_id

    # Preserve categories from existing inventory records.
    existing_names = db.query(
        InventoryItem.category
    ).filter(
        InventoryItem.restaurant_id == restaurant_id
    ).distinct().all()

    for (name,) in existing_names:
        if not name or not name.strip():
            continue

        exists = db.query(InventoryCategory).filter(
            InventoryCategory.restaurant_id == restaurant_id,
            func.lower(InventoryCategory.name) == name.strip().lower()
        ).first()

        if not exists:
            db.add(
                InventoryCategory(
                    restaurant_id=restaurant_id,
                    name=name.strip()
                )
            )

    db.commit()

    categories = db.query(InventoryCategory).filter(
        InventoryCategory.restaurant_id == restaurant_id
    ).order_by(
        InventoryCategory.name.asc()
    ).all()

    return [
        category_response(category, db)
        for category in categories
    ]


# ADD CATEGORY
@router.post("/categories")
def add_inventory_category(
    data: InventoryCategoryCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    name = data.name.strip()

    if not name:
        raise HTTPException(400, "Category name is required.")

    existing = db.query(InventoryCategory).filter(
        InventoryCategory.restaurant_id == current_user.restaurant_id,
        func.lower(InventoryCategory.name) == name.lower()
    ).first()

    if existing:
        raise HTTPException(400, "Category already exists.")

    category = InventoryCategory(
        restaurant_id=current_user.restaurant_id,
        name=name
    )

    try:
        db.add(category)
        db.commit()
        db.refresh(category)
    except Exception:
        db.rollback()
        raise HTTPException(500, "Unable to create category.")

    return {
        "message": "Category added successfully.",
        **category_response(category, db)
    }


# EDIT CATEGORY
@router.put("/categories/{category_id}")
def update_inventory_category(
    category_id: int,
    data: InventoryCategoryUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    name = data.name.strip()

    if not name:
        raise HTTPException(400, "Category name is required.")

    category = db.query(InventoryCategory).filter(
        InventoryCategory.id == category_id,
        InventoryCategory.restaurant_id == current_user.restaurant_id
    ).first()

    if not category:
        raise HTTPException(404, "Category not found.")

    duplicate = db.query(InventoryCategory).filter(
        InventoryCategory.restaurant_id == current_user.restaurant_id,
        func.lower(InventoryCategory.name) == name.lower(),
        InventoryCategory.id != category_id
    ).first()

    if duplicate:
        raise HTTPException(400, "Category already exists.")

    old_name = category.name

    try:
        # Update all existing inventory items using this category.
        db.query(InventoryItem).filter(
            InventoryItem.restaurant_id == current_user.restaurant_id,
            InventoryItem.category == old_name
        ).update(
            {"category": name},
            synchronize_session=False
        )

        category.name = name

        db.commit()
        db.refresh(category)

    except Exception:
        db.rollback()
        raise HTTPException(500, "Unable to update category.")

    return {
        "message": "Category updated successfully.",
        **category_response(category, db)
    }


# DELETE CATEGORY
@router.delete("/categories/{category_id}")
def delete_inventory_category(
    category_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    category = db.query(InventoryCategory).filter(
        InventoryCategory.id == category_id,
        InventoryCategory.restaurant_id == current_user.restaurant_id
    ).first()

    if not category:
        raise HTTPException(404, "Category not found.")

    item_count = db.query(InventoryItem).filter(
        InventoryItem.restaurant_id == current_user.restaurant_id,
        InventoryItem.category == category.name
    ).count()

    if item_count > 0:
        raise HTTPException(
            400,
            f"Cannot delete this category. {item_count} inventory item(s) are using it."
        )

    try:
        db.delete(category)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(500, "Unable to delete category.")

    return {
        "message": "Category deleted successfully."
    }
# ==========================================
# GET INVENTORY SUMMARY
# ==========================================

@router.get("/summary")
def inventory_summary(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    restaurant_id = current_user.restaurant_id

    items = db.query(InventoryItem).filter(
        InventoryItem.restaurant_id == restaurant_id
    ).all()

    total_items = len(items)

    low_stock = sum(
        1 for item in items
        if Decimal(str(item.quantity)) <= Decimal(str(item.min_stock))
    )

    total_quantity_value = sum(
        (
            Decimal(str(item.quantity))
            * Decimal(str(item.purchase_price))
            for item in items
        ),
        Decimal("0.00")
    )

    return {
        "total_items": total_items,
        "low_stock_items": low_stock,
        "in_stock_items": total_items - low_stock,
        "total_inventory_value": float(total_quantity_value)
    }


# ==========================================
# GET ALL INVENTORY
# ==========================================

@router.get("/")
def get_inventory(
    category: str | None = None,
    status: str | None = None,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    query = db.query(InventoryItem).filter(
        InventoryItem.restaurant_id == current_user.restaurant_id
    )

    if category:
        query = query.filter(
            InventoryItem.category == category
        )

    items = query.order_by(
        InventoryItem.name.asc()
    ).all()

    result = [inventory_response(item) for item in items]

    if status == "low":
        result = [
            item for item in result
            if item["stock_status"] == "Low Stock"
        ]

    elif status == "available":
        result = [
            item for item in result
            if item["stock_status"] == "In Stock"
        ]

    return result


# ==========================================
# ADD INVENTORY ITEM
# ==========================================

@router.post("/")
def add_inventory_item(
    data: InventoryCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    category_name = validate_inventory_category(
        db,
        current_user.restaurant_id,
        data.category
    )

    item = InventoryItem(
        restaurant_id=current_user.restaurant_id,
        name=data.name.strip(),
        category=category_name,
        quantity=data.quantity,
        unit=data.unit,
        min_stock=data.min_stock,
        purchase_price=data.purchase_price,
        supplier=data.supplier,
        description=data.description
    )

    try:
        db.add(item)
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Inventory item added successfully",
        "item": inventory_response(item)
    }


# ==========================================
# UPDATE INVENTORY ITEM
# ==========================================

@router.put("/{item_id}")
def update_inventory_item(
    item_id: int,
    data: InventoryUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    category_name = validate_inventory_category(
    db,
    current_user.restaurant_id,
    data.category
)

    item = db.query(InventoryItem).filter(
        InventoryItem.id == item_id,
        InventoryItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found"
        )

    item.name = data.name.strip()
    item.category = category_name
    item.quantity = data.quantity
    item.unit = data.unit
    item.min_stock = data.min_stock
    item.purchase_price = data.purchase_price
    item.supplier = data.supplier
    item.description = data.description

    try:
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Inventory item updated successfully",
        "item": inventory_response(item)
    }


# ==========================================
# STOCK IN
# ==========================================

@router.post("/{item_id}/stock-in")
def stock_in(
    item_id: int,
    data: StockUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    item = db.query(InventoryItem).filter(
        InventoryItem.id == item_id,
        InventoryItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found"
        )

    item.quantity = (
        Decimal(str(item.quantity)) + data.quantity
    )

    try:
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Stock added successfully",
        "item": inventory_response(item)
    }


# ==========================================
# STOCK OUT
# ==========================================

@router.post("/{item_id}/stock-out")
def stock_out(
    item_id: int,
    data: StockUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    item = db.query(InventoryItem).filter(
        InventoryItem.id == item_id,
        InventoryItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found"
        )

    current_quantity = Decimal(str(item.quantity))

    if data.quantity > current_quantity:
        raise HTTPException(
            status_code=400,
            detail="Insufficient stock available"
        )

    item.quantity = current_quantity - data.quantity

    try:
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Stock removed successfully",
        "item": inventory_response(item)
    }


# ==========================================
# DELETE INVENTORY ITEM
# ==========================================

@router.delete("/{item_id}")
def delete_inventory_item(
    item_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):

    item = db.query(InventoryItem).filter(
        InventoryItem.id == item_id,
        InventoryItem.restaurant_id == current_user.restaurant_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found"
        )

    try:
        db.delete(item)
        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Inventory item deleted successfully"
    }
