
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    RestaurantOrder,
    OrderItem,
    Payment,
    MenuItem,
    MenuCategory,
)
from app.security import get_current_user


router = APIRouter(
    prefix="/settings",
    tags=["Settings"]
)

# Use the same upload folder as menu.py
UPLOAD_DIR = (
    Path(__file__).resolve().parent.parent.parent
    / "uploads"
    / "menu_items"
)


def remove_menu_image(image_path):
    """Safely remove an image belonging to a menu item."""

    if not image_path:
        return

    filename = Path(image_path).name

    if not filename:
        return

    file_path = (UPLOAD_DIR / filename).resolve()

    if file_path.parent == UPLOAD_DIR.resolve() and file_path.is_file():
        file_path.unlink()


# ==========================================
# RESET ALL SALES
# ==========================================

@router.delete("/reset-sales")
def reset_all_sales(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    restaurant_id = current_user.restaurant_id

    try:
        # Find all orders belonging to this restaurant.
        order_ids = [
            row[0]
            for row in db.query(RestaurantOrder.id).filter(
                RestaurantOrder.restaurant_id == restaurant_id
            ).all()
        ]

        if not order_ids:
            return {
                "message": "There are no sales records to reset.",
                "deleted_orders": 0,
                "deleted_order_items": 0,
                "deleted_payments": 0
            }

        # Delete payment records first.
        deleted_payments = db.query(Payment).filter(
            Payment.restaurant_id == restaurant_id,
            Payment.order_id.in_(order_ids)
        ).delete(synchronize_session=False)

        # Delete order items.
        deleted_order_items = db.query(OrderItem).filter(
            OrderItem.restaurant_id == restaurant_id,
            OrderItem.order_id.in_(order_ids)
        ).delete(synchronize_session=False)

        # Delete orders last.
        deleted_orders = db.query(RestaurantOrder).filter(
            RestaurantOrder.restaurant_id == restaurant_id,
            RestaurantOrder.id.in_(order_ids)
        ).delete(synchronize_session=False)

        db.commit()

        return {
            "message": "All sales records have been reset successfully.",
            "deleted_orders": deleted_orders,
            "deleted_order_items": deleted_order_items,
            "deleted_payments": deleted_payments
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to reset sales records. Please try again."
        )


# ==========================================
# RESET ALL MENU ITEMS
# ==========================================

@router.delete("/reset-menu")
def reset_all_menu_items(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    restaurant_id = current_user.restaurant_id

    try:
        # Get this restaurant's menu items and their image paths.
        menu_items = db.query(MenuItem).filter(
            MenuItem.restaurant_id == restaurant_id
        ).all()

        item_ids = [item.id for item in menu_items]
        image_paths = [item.image_path for item in menu_items]

        # Preserve historical bills:
        # item_name and unit_price remain unchanged.
        # Only the reference to the deleted menu item is cleared.
        if item_ids:
            db.query(OrderItem).filter(
                OrderItem.restaurant_id == restaurant_id,
                OrderItem.menu_item_id.in_(item_ids)
            ).update(
                {OrderItem.menu_item_id: None},
                synchronize_session=False
            )

        # Delete menu items before deleting their categories.
        deleted_items = db.query(MenuItem).filter(
            MenuItem.restaurant_id == restaurant_id
        ).delete(synchronize_session=False)

        deleted_categories = db.query(MenuCategory).filter(
            MenuCategory.restaurant_id == restaurant_id
        ).delete(synchronize_session=False)

        db.commit()

        # Remove uploaded images after the database transaction succeeds.
        for image_path in image_paths:
            try:
                remove_menu_image(image_path)
            except OSError:
                # Database deletion has succeeded; an image cleanup
                # failure should not undo the database operation.
                pass

        return {
            "message": "All menu items and categories have been reset successfully.",
            "deleted_menu_items": deleted_items,
            "deleted_categories": deleted_categories
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to reset menu items. Please try again."
        )
