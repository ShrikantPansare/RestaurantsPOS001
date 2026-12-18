
from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    ForeignKey,
    DateTime,
    Date,
    Numeric,
    Text,
    CheckConstraint,
    UniqueConstraint,
    Index
)
from sqlalchemy.sql import func
from datetime import datetime
from zoneinfo import ZoneInfo
from sqlalchemy.orm import relationship

from app.database import Base
def get_ist_time():
    return datetime.now(ZoneInfo("Asia/Kolkata"))


# ==========================================
# RESTAURANT
# ==========================================

class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String(150), nullable=False)
    #capacity = Column(Integer, nullable=True)

    logo_path = Column(String(300), nullable=True)

    primary_color = Column(String(20), default="#176B4C")

    secondary_color = Column(String(20), default="#E3F2E9")

    background_color = Column(String(20), default="#F5F6F3")

    sales_passcode_hash = Column(String(255), nullable=True)

    bill_prefix = Column(String(10), nullable=False)

    next_bill_number = Column(Integer, default=1, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        default=get_ist_time,
    )

    users = relationship(
        "User",
        back_populates="restaurant",
        cascade="all, delete-orphan"
    )


# ==========================================
# USER
# ==========================================

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    full_name = Column(String(150), nullable=False)

    email = Column(
        String(150),
        unique=True,
        index=True,
        nullable=False
    )

    password_hash = Column(String(255), nullable=False)

    role = Column(String(30), default="owner")

    is_active = Column(Boolean, default=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id"),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    restaurant = relationship(
        "Restaurant",
        back_populates="users"
    )


# ==========================================
# MENU CATEGORY
# ==========================================

class MenuCategory(Base):
    __tablename__ = "menu_categories"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    name = Column(String(100), nullable=False)

    sort_order = Column(Integer, default=0)

    is_active = Column(Boolean, default=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "restaurant_id",
            "name",
            name="uq_category_restaurant_name"
        ),
    )


# ==========================================
# MENU ITEM
# ==========================================

class MenuItem(Base):
    __tablename__ = "menu_items"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    category_id = Column(
        Integer,
        ForeignKey("menu_categories.id"),
        nullable=False,
        index=True
    )

    name = Column(String(150), nullable=False)

    description = Column(Text, nullable=True)

    price = Column(Numeric(10, 2), nullable=False)

    image_path = Column(String(500), nullable=True)

    is_available = Column(Boolean, default=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint("price >= 0", name="ck_menu_item_price"),
        Index("ix_menu_item_restaurant_category", "restaurant_id", "category_id"),
    )



# ==========================================
# RESTAURANT TABLES
# ==========================================

class RestaurantTable(Base):
    __tablename__ = "restaurant_tables"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    table_number = Column(String(50), nullable=False)

    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "restaurant_id",
            "table_number",
            name="uq_table_restaurant_number"
        ),
    )


# ==========================================
# ORDERS
# ==========================================

class RestaurantOrder(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    bill_number = Column(String(30), nullable=True, unique=False)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    table_id = Column(
        Integer,
        ForeignKey("restaurant_tables.id"),
        nullable=False,
        index=True
    )

    status = Column(
        String(30),
        default="open",
        nullable=False
    )

    subtotal = Column(
        Numeric(10, 2),
        default=0,
        nullable=False
    )
    
    discount = Column(
        Numeric(10, 2),
        default=0,
        nullable=False
    )

    round_off = Column(
        Numeric(10, 2),
        default=0,
        server_default="0.00",
        nullable=False
    )

    tax = Column(
        Numeric(10, 2),
        default=0,
        nullable=False
    )

    total = Column(
        Numeric(10, 2),
        default=0,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    settled_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint(
            "status IN ('open', 'settled', 'cancelled')",
            name="ck_order_status"
        ),
        CheckConstraint("subtotal >= 0", name="ck_order_subtotal"),
        CheckConstraint("discount >= 0", name="ck_order_discount"),
        CheckConstraint("tax >= 0", name="ck_order_tax"),
        CheckConstraint("total >= 0", name="ck_order_total"),
        Index("ix_order_restaurant_status", "restaurant_id", "status"),
    )



# ==========================================
# KOT BATCHES
# ==========================================


class KotBatch(Base):
    __tablename__ = "kot_batches"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    order_id = Column(
        Integer,
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    kot_number = Column(Integer, nullable=False)

    status = Column(
        String(20),
        nullable=False,
        default="active",
        server_default="active"
    )

    created_at = Column(
        DateTime(timezone=True),
        default=get_ist_time,
        nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "order_id",
            "kot_number",
            name="uq_kot_order_number"
        ),
    )

# ==========================================
# ORDER ITEMS
# ==========================================

class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    order_id = Column(
        Integer,
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    menu_item_id = Column(
        Integer,
        ForeignKey("menu_items.id", ondelete="SET NULL"),
        nullable=True
    )

    kot_batch_id = Column(
        Integer,
        ForeignKey("kot_batches.id"),
        nullable=True,
        index=True
    )


    # Keep the original item name and price for old bills.
    item_name = Column(String(150), nullable=False)

    unit_price = Column(Numeric(10, 2), nullable=False)

    quantity = Column(Integer, nullable=False, default=1)

    line_total = Column(Numeric(10, 2), nullable=False)

    notes = Column(Text, nullable=True)

    kot_status = Column(
        String(30),
        default="pending",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        default=get_ist_time,
    )

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_item_quantity"),
        CheckConstraint("unit_price >= 0", name="ck_order_item_price"),
        CheckConstraint("line_total >= 0", name="ck_order_item_total"),
        CheckConstraint(
            "kot_status IN ('pending', 'preparing', 'ready', 'served')",
            name="ck_order_item_kot_status"
        ),
    )


# ==========================================
# PAYMENTS
# ==========================================

class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    order_id = Column(
        Integer,
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    amount = Column(Numeric(10, 2), nullable=False)


    payment_method = Column(
        String(30),
        nullable=False
    )
    
    business_date = Column(
        Date,
        nullable=True,
        index=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_payment_amount"),
        CheckConstraint(
            "payment_method IN ('Cash', 'UPI', 'Card', 'Other')",
            name="ck_payment_method"
        ),
    )


# ==========================================
# EXPENSES
# ==========================================

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    title = Column(String(150), nullable=False)

    category = Column(String(100), nullable=False)

    amount = Column(Numeric(10, 2), nullable=False)

    payment_method = Column(
        String(30),
        nullable=False,
        default="Cash"
    )

    expense_date = Column(DateTime(timezone=True), nullable=False)

    description = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_expense_amount"),
        CheckConstraint(
            "payment_method IN ('Cash', 'UPI', 'Card', 'Other')",
            name="ck_expense_payment_method"
        ),
        Index("ix_expense_restaurant_date", "restaurant_id", "expense_date"),
    )

# ==========================================
# INVENTORY CATEGORY
# ==========================================

class InventoryCategory(Base):
    __tablename__ = "inventory_categories"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    name = Column(String(100), nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "restaurant_id",
            "name",
            name="uq_inventory_category_restaurant_name"
        ),
    )
# ==========================================
# INVENTORY
# ==========================================

class InventoryItem(Base):
    __tablename__ = "inventory_items"

    id = Column(Integer, primary_key=True, index=True)

    restaurant_id = Column(
        Integer,
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    name = Column(String(150), nullable=False)

    category = Column(String(100), nullable=False)

    quantity = Column(Numeric(10, 2), nullable=False, default=0)

    unit = Column(String(30), nullable=False)

    min_stock = Column(Numeric(10, 2), nullable=False, default=5)

    purchase_price = Column(Numeric(10, 2), nullable=False, default=0)

    supplier = Column(String(150), nullable=True)

    description = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now()
    )

    __table_args__ = (
        CheckConstraint("quantity >= 0", name="ck_inventory_quantity"),
        CheckConstraint("min_stock >= 0", name="ck_inventory_min_stock"),
        CheckConstraint("purchase_price >= 0", name="ck_inventory_price"),
        Index("ix_inventory_restaurant_name", "restaurant_id", "name"),
    )
