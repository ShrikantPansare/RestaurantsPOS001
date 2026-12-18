import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# from app.database import Base, engine
from app import models

from app.routers import auth, sales_security
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from app.routers import branding, tables, menu, orders, payments, reports
from app.routers import sales
from app.routers import expenses, inventory
from app.routers import settings

# Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Restaurant Management System",
    version="1.0.0"
)

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads"
)

# CORS configuration
allowed_origins = ["http://localhost:5173"]

frontend_url = os.getenv("FRONTEND_URL", "").strip()

if frontend_url:
    allowed_origins.append(frontend_url.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(branding.router)
app.include_router(auth.router)
app.include_router(sales_security.router)
app.include_router(tables.router)
app.include_router(menu.router)
app.include_router(orders.router)
app.include_router(payments.router)
app.include_router(reports.router)
app.include_router(sales.router)
app.include_router(expenses.router)
app.include_router(inventory.router)
app.include_router(settings.router)

@app.get("/")
def home():
    return {
        "message": "Restaurant Management API is running"
    }