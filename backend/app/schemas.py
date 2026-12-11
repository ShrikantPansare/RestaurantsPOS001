from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    restaurant_name: str = Field(min_length=2, max_length=150)
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    restaurant_id: int

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class SalesPasscodeRequest(BaseModel):
    passcode: str = Field(min_length=4, max_length=6)


class SalesAccessResponse(BaseModel):
    sales_access_token: str
    message: str

from pydantic import BaseModel, Field
import re


class BrandingUpdate(BaseModel):
    primary_color: str
    secondary_color: str
    background_color: str

    def validate_colors(self):
        for color in [
            self.primary_color,
            self.secondary_color,
            self.background_color
        ]:
            if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
                raise ValueError("Invalid colour format")