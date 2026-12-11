from pathlib import Path
from io import BytesIO
import colorsys

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Restaurant
from app.schemas import BrandingUpdate
from app.security import get_current_user

router = APIRouter(
    prefix="/restaurant",
    tags=["Restaurant Branding"]
)

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def get_restaurant(db, restaurant_id):
    restaurant = db.query(Restaurant).filter(
        Restaurant.id == restaurant_id
    ).first()

    if not restaurant:
        raise HTTPException(404, "Restaurant not found")

    return restaurant


def extract_theme(image):
    image.thumbnail((150, 150))

    quantized = image.convert("RGB").quantize(
        colors=8
    ).convert("RGB")

    colours = quantized.getcolors(150 * 150) or []

    colours.sort(reverse=True)

    selected = None

    for count, rgb in colours:
        r, g, b = [channel / 255 for channel in rgb]
        _, saturation, _ = colorsys.rgb_to_hsv(r, g, b)

        if saturation > 0.20:
            selected = rgb
            break

    if selected is None and colours:
        selected = colours[0][1]

    if selected is None:
        selected = (23, 107, 76)

    primary = "#{:02X}{:02X}{:02X}".format(*selected)

    def mix_with_white(rgb, amount):
        return tuple(
            round(channel + (255 - channel) * amount)
            for channel in rgb
        )

    secondary_rgb = mix_with_white(selected, 0.86)

    secondary = "#{:02X}{:02X}{:02X}".format(
        *secondary_rgb
    )

    return {
        "primary_color": primary,
        "secondary_color": secondary,
        "background_color": "#F5F6F3"
    }


@router.get("/branding")
def get_branding(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    restaurant = get_restaurant(
        db, current_user.restaurant_id
    )

    return {
        "restaurant_name": restaurant.name,
        "logo_url": restaurant.logo_path,
        "primary_color": restaurant.primary_color,
        "secondary_color": restaurant.secondary_color,
        "background_color": restaurant.background_color
    }


@router.post("/upload-logo")
async def upload_logo(
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    contents = await file.read(3 * 1024 * 1024 + 1)

    if len(contents) > 3 * 1024 * 1024:
        raise HTTPException(400, "Logo must be 3 MB or smaller")

    try:
        image = Image.open(BytesIO(contents))
        image.verify()

        image = Image.open(BytesIO(contents))
        image.load()

        if image.format not in ["PNG", "JPEG", "WEBP"]:
            raise HTTPException(
                400,
                "Only PNG, JPG and WEBP logos are supported"
            )

        if image.width > 5000 or image.height > 5000:
            raise HTTPException(400, "Image dimensions are too large")

        image = image.convert("RGBA")

    except (UnidentifiedImageError, OSError):
        raise HTTPException(400, "Invalid image file")

    restaurant = get_restaurant(
        db, current_user.restaurant_id
    )

    theme = extract_theme(image.copy())

    restaurant_folder = UPLOAD_DIR / str(restaurant.id)
    restaurant_folder.mkdir(parents=True, exist_ok=True)

    logo_file = restaurant_folder / "logo.webp"

    image.thumbnail((1000, 1000))
    image.save(logo_file, format="WEBP", quality=90)

    restaurant.logo_path = (
        f"/uploads/{restaurant.id}/logo.webp"
    )

    restaurant.primary_color = theme["primary_color"]
    restaurant.secondary_color = theme["secondary_color"]
    restaurant.background_color = theme["background_color"]

    db.commit()
    db.refresh(restaurant)
    

    return {
        "message": "Logo uploaded and theme generated",
        "logo_url": restaurant.logo_path,
        **theme
    }


@router.put("/branding")
def update_branding(
    data: BrandingUpdate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        data.validate_colors()
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    restaurant = get_restaurant(
        db, current_user.restaurant_id
    )

    restaurant.primary_color = data.primary_color
    restaurant.secondary_color = data.secondary_color
    restaurant.background_color = data.background_color

    db.commit()

    return {"message": "Theme updated successfully"}