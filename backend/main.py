import os
import cloudinary
import cloudinary.uploader
from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from typing import Optional, List, Literal
from sqlalchemy import create_engine, Column, Integer, String, Float, Boolean, Date, DateTime, JSON, ForeignKey, UniqueConstraint, nullslast, or_, text
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.exc import IntegrityError
from datetime import date, date as DateType, datetime, time, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse
import re
import secrets
import uuid

load_dotenv()

cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
    secure=True,
)

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./marias_clothing.db"
)

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class CategoryDB(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    slug = Column(String(100), unique=True, nullable=False, index=True)


class ProductDB(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    slug = Column(String(200), unique=True, nullable=False, index=True)
    description = Column(String(2000))
    price = Column(Float, nullable=False)
    category_id = Column(Integer)
    sizes = Column(JSON, default=list)
    colors = Column(JSON, default=list)
    images = Column(JSON, default=list)
    availability_note = Column(String(200))
    is_featured = Column(Boolean, default=False)
    is_sold = Column(Boolean, default=False)
    sold_at = Column(Date, nullable=True)
    is_active = Column(Boolean, default=True)
    is_reserved = Column(Boolean, nullable=True, default=False)
    stock_quantity = Column(Integer, nullable=True, default=1)
    cost_price = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class UpcomingProductDB(Base):
    __tablename__ = "upcoming_products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    description = Column(String(2000))
    image_url = Column(String(1000))
    images = Column(JSON, default=list)
    category_id = Column(Integer)
    price = Column(Float, nullable=True)
    expected_arrival_date = Column(Date, nullable=True)
    is_published = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TransactionDB(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    type = Column(String(20), nullable=False)
    amount = Column(Integer, nullable=False)
    category = Column(String(100), nullable=False)
    description = Column(String(1000), nullable=True)
    date = Column(Date, nullable=False)
    payment_method = Column(String(20), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=True, index=True)
    reservation_id = Column(Integer, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class ReservationDB(Base):
    __tablename__ = "reservations"

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False, index=True)
    total_price = Column(Integer, nullable=False)
    deposit_amount = Column(Integer, nullable=False)
    customer_name = Column(String(200), nullable=True)
    note = Column(String(1000), nullable=True)
    hold_until = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default="activa")
    deposit_transaction_id = Column(Integer, nullable=True)
    final_transaction_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)


class RaffleDB(Base):
    __tablename__ = "raffles"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    prize = Column(String(1000), nullable=False)
    status = Column(String(20), nullable=False, default="borrador")
    winners_count = Column(Integer, nullable=False, default=1)
    substitutes_count = Column(Integer, nullable=False, default=0)
    notes = Column(String(1000), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    drawn_at = Column(DateTime, nullable=True)


class RaffleEntryDB(Base):
    __tablename__ = "raffle_entries"
    __table_args__ = (UniqueConstraint("raffle_id", "handle", name="uq_raffle_entries_raffle_handle"),)

    id = Column(Integer, primary_key=True, index=True)
    raffle_id = Column(Integer, ForeignKey("raffles.id", ondelete="CASCADE"), nullable=False, index=True)
    handle = Column(String(30), nullable=False)
    result = Column(String(20), nullable=True)
    position = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


CANONICAL_CATEGORIES = (
    ("Tops", "tops"),
    ("Pantalones", "pantalones"),
    ("Faldas", "faldas"),
    ("Vestidos", "vestidos"),
    ("Conjuntos", "conjuntos"),
    ("Trajes de baño", "trajes-de-bano"),
)
CANONICAL_CATEGORY_SLUGS = {slug for _, slug in CANONICAL_CATEGORIES}


Base.metadata.create_all(bind=engine)


def ensure_schema():
    TransactionDB.__table__.create(bind=engine, checkfirst=True)
    with engine.begin() as connection:
        if engine.dialect.name == "sqlite":
            columns = connection.execute(text("PRAGMA table_info(products)")).fetchall()
            column_names = {column[1] for column in columns}
            if "is_sold" not in column_names:
                connection.execute(text("ALTER TABLE products ADD COLUMN is_sold BOOLEAN DEFAULT 0"))
            if "sold_at" not in column_names:
                connection.execute(text("ALTER TABLE products ADD COLUMN sold_at DATE"))
            if "availability_note" not in column_names:
                connection.execute(text("ALTER TABLE products ADD COLUMN availability_note VARCHAR(200)"))
            if "stock_quantity" not in column_names:
                connection.execute(text("ALTER TABLE products ADD COLUMN stock_quantity INTEGER"))
            if "cost_price" not in column_names:
                connection.execute(text("ALTER TABLE products ADD COLUMN cost_price INTEGER"))
            if "is_reserved" not in column_names:
                connection.execute(text("ALTER TABLE products ADD COLUMN is_reserved BOOLEAN DEFAULT 0"))
            transaction_columns = {column[1] for column in connection.execute(text("PRAGMA table_info(transactions)")).fetchall()}
            if "reservation_id" not in transaction_columns:
                connection.execute(text("ALTER TABLE transactions ADD COLUMN reservation_id INTEGER"))
            upcoming_columns = connection.execute(text("PRAGMA table_info(upcoming_products)")).fetchall()
            upcoming_column_names = {column[1] for column in upcoming_columns}
            if upcoming_columns and "images" not in upcoming_column_names:
                connection.execute(text("ALTER TABLE upcoming_products ADD COLUMN images JSON DEFAULT '[]'"))
        else:
            connection.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS is_sold BOOLEAN DEFAULT FALSE"))
            connection.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS sold_at DATE"))
            connection.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS availability_note VARCHAR(200)"))
            connection.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity INTEGER"))
            connection.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price INTEGER"))
            connection.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS is_reserved BOOLEAN DEFAULT FALSE"))
            connection.execute(text("ALTER TABLE upcoming_products ADD COLUMN IF NOT EXISTS images JSON DEFAULT '[]'"))
            connection.execute(text("ALTER TABLE transactions ADD COLUMN IF NOT EXISTS reservation_id INTEGER"))
    ReservationDB.__table__.create(bind=engine, checkfirst=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_active_reservation_product ON reservations (product_id) WHERE status = 'activa'"))
    RaffleDB.__table__.create(bind=engine, checkfirst=True)
    RaffleEntryDB.__table__.create(bind=engine, checkfirst=True)


ensure_schema()


def validate_product_image_urls(images: List[str]) -> List[str]:
    if len(images) > 8:
        raise ValueError("Un producto puede tener máximo 8 imágenes")
    for image in images:
        if not isinstance(image, str) or not image.strip():
            raise ValueError("Las URLs de imágenes no pueden estar vacías")
    return images


def is_cloudinary_url(value: str) -> bool:
    parsed = urlparse(value)
    hostname = parsed.hostname or ""
    return parsed.scheme in {"http", "https"} and (hostname == "res.cloudinary.com" or hostname == "cloudinary.com" or hostname.endswith(".cloudinary.com"))


class Category(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str


class Product(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: Optional[str] = None
    price: float
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    sizes: List[str] = []
    colors: List[str] = []
    images: List[str] = []
    availability_note: Optional[str] = None
    is_featured: bool = False
    is_sold: bool = False
    is_active: bool = True
    is_reserved: bool = False
    created_at: datetime


class AdminProduct(Product):
    stock_quantity: int
    sold_at: Optional[date] = None
    cost_price: Optional[int] = None
    reservation_id: Optional[int] = None
    reservation_deposit: Optional[int] = None
    reservation_remaining: Optional[int] = None
    reservation_customer_name: Optional[str] = None
    reservation_note: Optional[str] = None
    reservation_hold_until: Optional[date] = None


class ProductAdminCreate(BaseModel):
    name: str
    description: Optional[str] = None
    price: float
    category_id: Optional[int] = None
    sizes: List[str] = []
    colors: List[str] = []
    images: List[str] = []
    availability_note: Optional[str] = None
    is_featured: bool = False
    is_sold: bool = False
    is_active: bool = True
    cost_price: Optional[int] = Field(default=None, ge=0)

    @field_validator("images")
    @classmethod
    def validate_images(cls, value: List[str]) -> List[str]:
        return validate_product_image_urls(value)


class ProductAdminUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    category_id: Optional[int] = None
    sizes: Optional[List[str]] = None
    colors: Optional[List[str]] = None
    images: Optional[List[str]] = None
    availability_note: Optional[str] = None
    is_featured: Optional[bool] = None
    is_sold: Optional[bool] = None
    is_active: Optional[bool] = None
    cost_price: Optional[int] = Field(default=None, ge=0)

    @field_validator("images")
    @classmethod
    def validate_images(cls, value: Optional[List[str]]) -> Optional[List[str]]:
        return None if value is None else validate_product_image_urls(value)


class InventoryUpdate(BaseModel):
    cost_price: Optional[int] = Field(default=None, ge=0)
    is_sold: Optional[bool] = None
    sold_at: Optional[date] = None


class SaleCreate(BaseModel):
    sale_price: int = Field(gt=0)
    payment_method: Literal["efectivo", "SINPE", "otro"]
    create_income: bool = True
    sold_date: Optional[date] = None


class ProductStats(BaseModel):
    published_count: int
    sold_count: int
    sold_without_date_count: int
    available_now: int
    reserved_now: int
    upcoming_count: int


class ReservationCreate(BaseModel):
    product_id: int
    deposit_amount: int
    total_price: Optional[int] = None
    payment_method: Literal["efectivo", "SINPE", "otro"]
    customer_name: Optional[str] = None
    note: Optional[str] = None
    hold_until: Optional[date] = None
    create_income: bool = True


class ReservationComplete(BaseModel):
    amount: Optional[int] = None
    payment_method: Literal["efectivo", "SINPE", "otro"]
    create_income: bool = True


class ReservationCancel(BaseModel):
    deposit_action: Literal["conservar", "devolver"]


class ReservationResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    total_price: int
    deposit_amount: int
    remaining_amount: int
    customer_name: Optional[str] = None
    note: Optional[str] = None
    hold_until: Optional[date] = None
    status: str
    deposit_transaction_id: Optional[int] = None
    final_transaction_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None


class UpcomingProductCreate(BaseModel):
    name: str
    description: Optional[str] = None
    images: List[str] = []
    category_id: Optional[int] = None
    price: Optional[float] = None
    expected_arrival_date: Optional[date] = None
    is_published: bool = True


class UpcomingProductUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    images: Optional[List[str]] = None
    category_id: Optional[int] = None
    price: Optional[float] = None
    expected_arrival_date: Optional[date] = None
    is_published: Optional[bool] = None


class UpcomingProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str] = None
    images: List[str] = []
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    price: Optional[float] = None
    expected_arrival_date: Optional[date] = None
    is_published: bool = True
    created_at: datetime
    updated_at: datetime


class ImageUploadResponse(BaseModel):
    image_url: str


TRANSACTION_TYPES = ("ingreso", "gasto")
PAYMENT_METHODS = ("efectivo", "SINPE", "otro")
INCOME_CATEGORIES = ("Venta", "Abono de apartado", "Saldo de apartado", "Aporte de capital", "Envío cobrado", "Otro")
EXPENSE_CATEGORIES = ("Compra de mercadería", "Envío/transporte", "Empaque", "Publicidad", "Devolución de abono", "Salario / retiro", "Otro")


class TransactionCreate(BaseModel):
    type: Literal["ingreso", "gasto"]
    amount: int
    category: str
    description: Optional[str] = None
    date: date
    payment_method: Literal["efectivo", "SINPE", "otro"]
    product_id: Optional[int] = None

    @model_validator(mode="after")
    def validate_transaction(self):
        if self.amount <= 0:
            raise ValueError("El monto debe ser un entero mayor que 0")
        allowed_categories = INCOME_CATEGORIES if self.type == "ingreso" else EXPENSE_CATEGORIES
        if self.category not in allowed_categories:
            raise ValueError("La categoría no corresponde al tipo de transacción")
        return self


class TransactionUpdate(BaseModel):
    type: Optional[Literal["ingreso", "gasto"]] = None
    amount: Optional[int] = None
    category: Optional[str] = None
    description: Optional[str] = None
    date: Optional[DateType] = None
    payment_method: Optional[Literal["efectivo", "SINPE", "otro"]] = None
    product_id: Optional[int] = None

    @model_validator(mode="after")
    def validate_amount(self):
        if self.amount is not None and self.amount <= 0:
            raise ValueError("El monto debe ser un entero mayor que 0")
        return self


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    amount: int
    category: str
    description: Optional[str] = None
    date: date
    payment_method: str
    product_id: Optional[int] = None
    reservation_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class CategoryBreakdown(BaseModel):
    category: str
    type: str
    total: int


class FinanceSummary(BaseModel):
    total_income: int
    total_expenses: int
    balance: int
    withdrawals_total: int
    store_expenses_total: int
    profit_before_withdrawals: int
    capital_contributions_total: int
    sales_income_total: int
    breakdown: List[CategoryBreakdown]


class TransactionListResponse(BaseModel):
    items: List[TransactionResponse]
    total: int
    page: int
    page_size: int
    pages: int


class RaffleCreate(BaseModel):
    title: str
    prize: str
    winners_count: int = Field(default=1, ge=1)
    substitutes_count: int = Field(default=0, ge=0)
    notes: Optional[str] = None


class RaffleUpdate(BaseModel):
    title: Optional[str] = None
    prize: Optional[str] = None
    winners_count: Optional[int] = Field(default=None, ge=1)
    substitutes_count: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class RaffleEntryCreate(BaseModel):
    handle: str


class RaffleBulkCreate(BaseModel):
    text: str


class RaffleEntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    raffle_id: int
    handle: str
    result: Optional[str] = None
    position: Optional[int] = None
    created_at: datetime
    is_duplicate: bool = False


class RaffleResponse(BaseModel):
    id: int
    title: str
    prize: str
    status: str
    winners_count: int
    substitutes_count: int
    notes: Optional[str] = None
    created_at: datetime
    drawn_at: Optional[datetime] = None
    participants_count: int = 0


class RaffleDetailResponse(RaffleResponse):
    entries: List[RaffleEntryResponse] = []


class RaffleBulkResponse(BaseModel):
    added: int
    added_count: int
    duplicates: int
    duplicates_count: int
    invalid_lines: List[str]
    invalid: List[str]


app = FastAPI(title="Maria's Clothing API", version="1.0.0")

PRODUCT_IMAGES_DIR = Path(__file__).resolve().parent.parent / "ropa"
PRODUCT_IMAGES_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/product-images", StaticFiles(directory=PRODUCT_IMAGES_DIR), name="product-images")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def product_image(filename: str) -> str:
    return f"/product-images/{quote(filename)}"


def normalize_image_url(image: str) -> str:
    parsed = urlparse(image)
    if parsed.hostname in {"www.bing.com", "bing.com"} and parsed.path.startswith("/images/search"):
        query = parse_qs(parsed.query)
        direct_url = query.get("mediaurl") or query.get("cdnurl")
        if direct_url:
            return direct_url[0]
    return image


def require_admin(authorization: Optional[str] = Header(None)):
    admin_token = os.getenv("ADMIN_TOKEN")
    if not admin_token:
        raise HTTPException(status_code=503, detail="El acceso administrativo no está configurado")

    expected = f"Bearer {admin_token}"
    if authorization != expected:
        raise HTTPException(status_code=401, detail="Token administrativo no válido")


CR_TIMEZONE = timezone(timedelta(hours=-6))


def costa_rica_today() -> date:
    return datetime.now(CR_TIMEZONE).date()


def resolve_finance_period(period: Optional[str], date_from: Optional[date], date_to: Optional[date]):
    today = costa_rica_today()
    if period == "hoy":
        return today, today
    if period == "semana":
        return today - timedelta(days=today.weekday()), today
    if period == "mes":
        return today.replace(day=1), today
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=400, detail="La fecha inicial no puede ser posterior a la fecha final")
    return date_from, date_to


def transaction_category_is_valid(transaction_type: str, category: str) -> bool:
    allowed = INCOME_CATEGORIES if transaction_type == "ingreso" else EXPENSE_CATEGORIES
    return category in allowed


def serialize_transaction(transaction: TransactionDB) -> TransactionResponse:
    return TransactionResponse.model_validate(transaction)


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "product"


def safe_upload_filename(filename: str) -> str:
    stem = slugify(Path(filename).stem)
    suffix = Path(filename).suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, WEBP, or GIF images are allowed")
    return f"{stem}-{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}{suffix}"


def unique_slug(db, name: str) -> str:
    base_slug = slugify(name)
    slug = base_slug
    suffix = 2

    while db.query(ProductDB).filter(ProductDB.slug == slug).first():
        slug = f"{base_slug}-{suffix}"
        suffix += 1

    return slug


def validate_upcoming_payload(payload: UpcomingProductCreate | UpcomingProductUpdate):
    if payload.name is not None and not payload.name.strip():
        raise HTTPException(status_code=400, detail="El nombre del próximo ingreso es obligatorio")
    if payload.price is not None and payload.price <= 0:
        raise HTTPException(status_code=400, detail="El precio debe ser un número mayor que 0")
    if payload.images is not None and any(not image.strip() for image in payload.images):
        raise HTTPException(status_code=400, detail="Las URLs de imágenes no pueden estar vacías")
    if payload.images is not None and any(image.strip().lower().startswith("blob:") for image in payload.images):
        raise HTTPException(status_code=422, detail="Las fotos deben terminar de subirse antes de guardar el producto")


def validate_category_id(db, category_id: Optional[int], required: bool = True, existing_category_id: Optional[int] = None):
    if category_id is None:
        if not required and existing_category_id is None:
            return
        if required:
            raise HTTPException(status_code=422, detail="Selecciona una categoría canónica")
        raise HTTPException(status_code=422, detail="La categoría seleccionada ya no es válida")
    category = db.query(CategoryDB).filter(CategoryDB.id == category_id).first()
    if category_id == existing_category_id and category and category.slug not in CANONICAL_CATEGORY_SLUGS:
        return
    if not category or category.slug not in CANONICAL_CATEGORY_SLUGS:
        raise HTTPException(status_code=422, detail="La categoría seleccionada ya no es válida")


def validate_product_payload(payload: ProductAdminCreate | ProductAdminUpdate, db, is_create: bool = False, existing_category_id: Optional[int] = None):
    if payload.name is not None and not payload.name.strip():
        raise HTTPException(status_code=400, detail="El nombre del producto es obligatorio")
    if payload.price is not None and payload.price <= 0:
        raise HTTPException(status_code=400, detail="El precio debe ser un número mayor que 0")
    if payload.images is not None and any(not image.strip() for image in payload.images):
        raise HTTPException(status_code=400, detail="Las URLs de imágenes no pueden estar vacías")
    if payload.images is not None and any(image.strip().lower().startswith("blob:") for image in payload.images):
        raise HTTPException(status_code=422, detail="Las fotos deben terminar de subirse antes de guardar el producto")
    if is_create:
        validate_category_id(db, payload.category_id)
    elif "category_id" in payload.model_fields_set:
        validate_category_id(db, payload.category_id, required=False, existing_category_id=existing_category_id)


def validate_upcoming_category(payload: UpcomingProductCreate | UpcomingProductUpdate, db, is_create: bool = False, existing_category_id: Optional[int] = None):
    if is_create:
        validate_category_id(db, payload.category_id)
    elif "category_id" in payload.model_fields_set:
        validate_category_id(db, payload.category_id, required=False, existing_category_id=existing_category_id)


def clean_image_list(images: List[str], deduplicate: bool = True) -> List[str]:
    cleaned = [normalize_image_url(image.strip()) for image in images if image.strip()]
    if not deduplicate:
        return cleaned
    return list(dict.fromkeys(cleaned))


def serialize_product(db, product: ProductDB) -> Product:
    cat = db.query(CategoryDB).filter(CategoryDB.id == product.category_id).first()
    return Product(
        id=product.id,
        name=product.name,
        slug=product.slug,
        description=product.description,
        price=product.price,
        category_id=product.category_id,
        category_name=cat.name if cat else None,
        sizes=product.sizes or [],
        colors=product.colors or [],
        # Preserve legacy duplicate URLs in responses so the storefront carousel
        # can still render every saved slide. Writes use the deduplicating path.
        images=clean_image_list(product.images or [], deduplicate=False),
        availability_note=product.availability_note,
        is_featured=product.is_featured,
        is_sold=product.is_sold,
        is_active=product.is_active,
        is_reserved=bool(product.is_reserved),
        created_at=product.created_at,
    )


def effective_stock_quantity(product: ProductDB) -> int:
    if product.stock_quantity is not None:
        return product.stock_quantity
    return 0 if product.is_sold else 1


def serialize_admin_product(db, product: ProductDB) -> AdminProduct:
    public_product = serialize_product(db, product)
    reservation = db.query(ReservationDB).filter(ReservationDB.product_id == product.id, ReservationDB.status == "activa").first()
    return AdminProduct(
        **public_product.model_dump(),
        sold_at=product.sold_at,
        stock_quantity=effective_stock_quantity(product),
        cost_price=product.cost_price,
        reservation_id=reservation.id if reservation else None,
        reservation_deposit=reservation.deposit_amount if reservation else None,
        reservation_remaining=(reservation.total_price - reservation.deposit_amount) if reservation else None,
        reservation_customer_name=reservation.customer_name if reservation else None,
        reservation_note=reservation.note if reservation else None,
        reservation_hold_until=reservation.hold_until if reservation else None,
    )


def serialize_reservation(db, reservation: ReservationDB) -> ReservationResponse:
    product = db.query(ProductDB).filter(ProductDB.id == reservation.product_id).first()
    return ReservationResponse(
        id=reservation.id,
        product_id=reservation.product_id,
        product_name=product.name if product else "Producto",
        total_price=reservation.total_price,
        deposit_amount=reservation.deposit_amount,
        remaining_amount=reservation.total_price - reservation.deposit_amount,
        customer_name=reservation.customer_name,
        note=reservation.note,
        hold_until=reservation.hold_until,
        status=reservation.status,
        deposit_transaction_id=reservation.deposit_transaction_id,
        final_transaction_id=reservation.final_transaction_id,
        created_at=reservation.created_at,
        updated_at=reservation.updated_at,
        completed_at=reservation.completed_at,
        cancelled_at=reservation.cancelled_at,
    )


def validate_reservation_amounts(deposit_amount: int, total_price: int):
    if not isinstance(deposit_amount, int) or deposit_amount <= 0 or deposit_amount >= total_price:
        raise HTTPException(status_code=422, detail="El abono debe ser menor al precio. Si ya pagó todo, usa Registrar venta.")


def serialize_upcoming_product(db, product: UpcomingProductDB) -> UpcomingProductResponse:
    cat = db.query(CategoryDB).filter(CategoryDB.id == product.category_id).first()
    images = clean_image_list(product.images or [], deduplicate=False)
    if not images and product.image_url:
        images = clean_image_list([product.image_url], deduplicate=False)
    return UpcomingProductResponse(
        id=product.id,
        name=product.name,
        description=product.description,
        images=images,
        category_id=product.category_id,
        category_name=cat.name if cat else None,
        price=product.price,
        expected_arrival_date=product.expected_arrival_date,
        is_published=product.is_published,
        created_at=product.created_at,
        updated_at=product.updated_at,
    )


RAFFLE_HANDLE_PATTERN = re.compile(r"^[a-z0-9._]{1,30}$")
INSTAGRAM_URL_PATTERN = re.compile(r"instagram\.com/([^/?&#\s]+)", re.IGNORECASE)


def normalize_raffle_handle(raw: str) -> Optional[str]:
    if raw is None:
        return None
    text_value = str(raw).strip()
    if not text_value:
        return None
    url_match = INSTAGRAM_URL_PATTERN.search(text_value)
    candidate = url_match.group(1) if url_match else text_value
    candidate = re.sub(r"\s+", "", candidate.strip())
    if candidate.startswith("@"):
        candidate = candidate[1:]
    candidate = candidate.lower()
    if not RAFFLE_HANDLE_PATTERN.match(candidate):
        return None
    return candidate


def serialize_raffle_entry(entry: RaffleEntryDB, is_duplicate: bool = False) -> RaffleEntryResponse:
    return RaffleEntryResponse(
        id=entry.id,
        raffle_id=entry.raffle_id,
        handle=entry.handle,
        result=entry.result,
        position=entry.position,
        created_at=entry.created_at,
        is_duplicate=is_duplicate,
    )


def serialize_raffle(db, raffle: RaffleDB, participants_count: Optional[int] = None) -> RaffleResponse:
    if participants_count is None:
        participants_count = db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle.id).count()
    return RaffleResponse(
        id=raffle.id,
        title=raffle.title,
        prize=raffle.prize,
        status=raffle.status,
        winners_count=raffle.winners_count,
        substitutes_count=raffle.substitutes_count,
        notes=raffle.notes,
        created_at=raffle.created_at,
        drawn_at=raffle.drawn_at,
        participants_count=participants_count,
    )


def serialize_raffle_detail(db, raffle: RaffleDB) -> RaffleDetailResponse:
    entries = (
        db.query(RaffleEntryDB)
        .filter(RaffleEntryDB.raffle_id == raffle.id)
        .order_by(RaffleEntryDB.created_at.asc(), RaffleEntryDB.id.asc())
        .all()
    )
    base = serialize_raffle(db, raffle, participants_count=len(entries))
    return RaffleDetailResponse(
        **base.model_dump(),
        entries=[serialize_raffle_entry(entry) for entry in entries],
    )


def get_raffle_or_404(db, raffle_id: int) -> RaffleDB:
    raffle = db.query(RaffleDB).filter(RaffleDB.id == raffle_id).first()
    if not raffle:
        raise HTTPException(status_code=404, detail="Sorteo no encontrado")
    return raffle


def require_raffle_draft(raffle: RaffleDB):
    if raffle.status != "borrador":
        raise HTTPException(status_code=409, detail="Este sorteo ya fue sorteado y no se puede modificar la lista de participantes")


def validate_raffle_payload(title: Optional[str], prize: Optional[str]):
    if title is not None and not title.strip():
        raise HTTPException(status_code=422, detail="El título del sorteo es obligatorio")
    if prize is not None and not prize.strip():
        raise HTTPException(status_code=422, detail="El premio del sorteo es obligatorio")


CATALOG_PRODUCTS = [
    {
        "name": "Top strapless",
        "slug": "top-strapless",
        "description": "A bright yellow statement dress for sunny occasions.",
        "price": 7000,
        "category_id": 1,
        "sizes": ["M"],
        "colors": ["Yellow"],
        "images": [product_image("amarilla.jpeg")],
        "is_featured": True,
        "is_sold": True,
    },
    {
        "name": "Top Fruncido",
        "slug": "top-fruncido",
        "description": "A second yellow dress option with a soft feminine finish.",
        "price": 4000,
        "category_id": 1,
        "sizes": ["S"],
        "colors": ["Yellow"],
        "images": [product_image("amarilla2.jpeg")],
        "is_featured": True,
    },
    {
        "name": "Top Floral",
        "slug": "top-floral",
        "description": "A floral top with a fresh, romantic look.",
        "price": 7000,
        "category_id": 1,
        "sizes": ["M"],
        "colors": ["Floral"],
        "images": [product_image("flores.jpeg")],
        "is_featured": True,
        "is_sold": True,
    },
    {
        "name": "Top Strapless blanco",
        "slug": "top-strapless-blanco",
        "description": "A clean white blouse for an effortless everyday outfit.",
        "price": 7000,
        "category_id": 4,
        "sizes": ["S"],
        "colors": ["White"],
        "images": [product_image("blanca.jpeg")],
        "is_featured": True,
    },
    {
        "name": "Top romantico de tirantes",
        "slug": "top-romantico-de-tirantes",
        "description": "A delicate white lace blouse with refined texture.",
        "price": 7000,
        "category_id": 4,
        "sizes": ["M"],
        "colors": ["White"],
        "images": [product_image("blancaencaje.jpeg")],
        "is_featured": False,
    },
    {
        "name": "Top polka dots",
        "slug": "top-polka-dots",
        "description": "A playful blouse with dotted detail.",
        "price": 6500,
        "category_id": 4,
        "sizes": ["S"],
        "colors": ["Pink"],
        "images": [product_image("blusapuntos.jpeg")],
        "is_featured": False,
    },
    {
        "name": "Top picnic",
        "slug": "top-picnic",
        "description": "A checked outfit with a crisp boutique feel.",
        "price": 7000,
        "category_id": 2,
        "sizes": ["S"],
        "colors": ["Checkered"],
        "images": [product_image("decuadros.jpeg")],
        "is_featured": False,
    },
    {
        "name": "Top capri azul",
        "slug": "top-capri-azul",
        "description": "A striped blue outfit with a relaxed shape.",
        "price": 8000,
        "category_id": 2,
        "sizes": ["M"],
        "colors": ["Blue"],
        "images": [product_image("rayaszaul.jpeg")],
        "is_featured": False,
    },
    {
        "name": "top halter",
        "slug": "set-blanco-y-negro",
        "description": "A black and white outfit with classic contrast.",
        "price": 7000,
        "category_id": 2,
        "sizes": ["S"],
        "colors": ["Black", "White"],
        "images": [product_image("blancoynegro.jpeg")],
        "is_featured": False,
        "availability_note": "Only black available",
    },
    {
        "name": "Top negro",
        "slug": "top-negro",
        "description": "A black top with timeless evening appeal.",
        "price": 7000,
        "category_id": 1,
        "sizes": ["M"],
        "colors": ["Black"],
        "images": [product_image("negra.jpeg")],
        "is_featured": False,
    },
    {
        "name": "coquette lace tee",
        "slug": "coquette-lace-tee",
        "description": "A blouse with distinctive sleeve detail.",
        "price": 7000,
        "category_id": 4,
        "sizes": [ "M"],
        "colors": ["Neutral"],
        "images": [product_image("mangas.jpeg")],
        "is_featured": False,
    },
    {
        "name": "Corset top",
        "slug": "corset-top",
        "description": "A structured corset piece for a polished silhouette.",
        "price": 7500,
        "category_id": 4,
        "sizes": ["M"],
        "colors": ["Neutral"],
        "images": [product_image("corset.jpeg")],
        "is_featured": False,
        "is_sold": True,
    },
    {
        "name": "top strapless peplum",
        "slug": "top-strapless-peplum",
        "description": "A long white dress with a graceful silhouette.",
        "price": 7000,
        "category_id": 1,
        "sizes": ["M"],
        "colors": ["White"],
        "images": [product_image("blancalarga.jpeg")],
        "is_featured": False,
    },
]


def seed_data():
    db = SessionLocal()
    if db.query(CategoryDB).count() == 0:
        categories = [
            CategoryDB(id=1, name="Silk Dresses", slug="silk-dresses"),
            CategoryDB(id=2, name="Evening Sets", slug="evening-sets"),
            CategoryDB(id=3, name="Accessories", slug="accessories"),
            CategoryDB(id=4, name="Tops", slug="tops"),
        ]
        db.add_all(categories)
        db.commit()

    # Production-safe category initialization: insert missing canonical rows by
    # slug only. Existing rows and all product assignments remain untouched.
    existing_slugs = {slug for (slug,) in db.query(CategoryDB.slug).filter(CategoryDB.slug.in_(CANONICAL_CATEGORY_SLUGS)).all()}
    missing_categories = [CategoryDB(name=name, slug=slug) for name, slug in CANONICAL_CATEGORIES if slug not in existing_slugs]
    if missing_categories:
        db.add_all(missing_categories)
        db.commit()

    for product_data in CATALOG_PRODUCTS:
        product_data = {"availability_note": None, "is_sold": False, **product_data}
        product = db.query(ProductDB).filter(ProductDB.slug == product_data["slug"]).first()
        if product is None:
            db.add(ProductDB(**product_data, stock_quantity=0 if product_data["is_sold"] else 1))

    db.commit()
    db.close()


@app.on_event("startup")
def startup_event():
    seed_data()


@app.get("/admin/transactions", response_model=TransactionListResponse, dependencies=[Depends(require_admin)])
def admin_list_transactions(
    date_from: Optional[date] = Query(None, alias="from"),
    date_to: Optional[date] = Query(None, alias="to"),
    transaction_type: Optional[Literal["ingreso", "gasto"]] = Query(None, alias="type"),
    category: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    date_from, date_to = resolve_finance_period(None, date_from, date_to)
    if category and category not in INCOME_CATEGORIES + EXPENSE_CATEGORIES:
        raise HTTPException(status_code=400, detail="La categoría no es válida")

    db = SessionLocal()
    try:
        query = db.query(TransactionDB)
        if date_from:
            query = query.filter(TransactionDB.date >= date_from)
        if date_to:
            query = query.filter(TransactionDB.date <= date_to)
        if transaction_type:
            query = query.filter(TransactionDB.type == transaction_type)
        if category:
            query = query.filter(TransactionDB.category == category)

        total = query.count()
        items = query.order_by(TransactionDB.date.desc(), TransactionDB.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
        pages = (total + page_size - 1) // page_size
        return TransactionListResponse(
            items=[serialize_transaction(item) for item in items],
            total=total,
            page=page,
            page_size=page_size,
            pages=pages,
        )
    finally:
        db.close()


@app.post("/admin/transactions", response_model=TransactionResponse, status_code=201, dependencies=[Depends(require_admin)])
def admin_create_transaction(payload: TransactionCreate):
    db = SessionLocal()
    try:
        transaction = TransactionDB(
            type=payload.type,
            amount=payload.amount,
            category=payload.category,
            description=payload.description.strip() if payload.description else None,
            date=payload.date,
            payment_method=payload.payment_method,
            product_id=payload.product_id,
        )
        db.add(transaction)
        db.commit()
        db.refresh(transaction)
        return serialize_transaction(transaction)
    finally:
        db.close()


@app.get("/admin/transactions/{transaction_id}", response_model=TransactionResponse, dependencies=[Depends(require_admin)])
def admin_get_transaction(transaction_id: int):
    db = SessionLocal()
    try:
        transaction = db.query(TransactionDB).filter(TransactionDB.id == transaction_id).first()
        if not transaction:
            raise HTTPException(status_code=404, detail="Transacción no encontrada")
        return serialize_transaction(transaction)
    finally:
        db.close()


@app.patch("/admin/transactions/{transaction_id}", response_model=TransactionResponse, dependencies=[Depends(require_admin)])
def admin_update_transaction(transaction_id: int, payload: TransactionUpdate):
    db = SessionLocal()
    try:
        transaction = db.query(TransactionDB).filter(TransactionDB.id == transaction_id).first()
        if not transaction:
            raise HTTPException(status_code=404, detail="Transacción no encontrada")
        if transaction.reservation_id:
            raise HTTPException(status_code=409, detail="Las transacciones de un apartado no se pueden editar")

        updates = payload.model_dump(exclude_unset=True)
        next_type = updates.get("type", transaction.type)
        next_category = updates.get("category", transaction.category)
        if not transaction_category_is_valid(next_type, next_category):
            raise HTTPException(status_code=400, detail="La categoría no corresponde al tipo de transacción")
        if "description" in updates and updates["description"]:
            updates["description"] = updates["description"].strip()
        for field, value in updates.items():
            setattr(transaction, field, value)
        transaction.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(transaction)
        return serialize_transaction(transaction)
    finally:
        db.close()


@app.delete("/admin/transactions/{transaction_id}", response_model=TransactionResponse, dependencies=[Depends(require_admin)])
def admin_delete_transaction(transaction_id: int):
    db = SessionLocal()
    try:
        transaction = db.query(TransactionDB).filter(TransactionDB.id == transaction_id).first()
        if not transaction:
            raise HTTPException(status_code=404, detail="Transacción no encontrada")
        if transaction.reservation_id:
            raise HTTPException(status_code=409, detail="No puedes eliminar esta transacción. Usa Cancelar apartado")
        result = serialize_transaction(transaction)
        db.delete(transaction)
        db.commit()
        return result
    finally:
        db.close()


@app.get("/admin/finance/summary", response_model=FinanceSummary, dependencies=[Depends(require_admin)])
def admin_finance_summary(
    period: Optional[Literal["hoy", "semana", "mes"]] = Query(None),
    date_from: Optional[date] = Query(None, alias="from"),
    date_to: Optional[date] = Query(None, alias="to"),
):
    date_from, date_to = resolve_finance_period(period, date_from, date_to)
    db = SessionLocal()
    try:
        query = db.query(TransactionDB)
        if date_from:
            query = query.filter(TransactionDB.date >= date_from)
        if date_to:
            query = query.filter(TransactionDB.date <= date_to)
        transactions = query.all()
        total_income = sum(item.amount for item in transactions if item.type == "ingreso")
        total_expenses = sum(item.amount for item in transactions if item.type == "gasto")
        withdrawals_total = sum(item.amount for item in transactions if item.type == "gasto" and item.category == "Salario / retiro")
        store_expenses_total = total_expenses - withdrawals_total
        capital_contributions_total = sum(item.amount for item in transactions if item.type == "ingreso" and item.category == "Aporte de capital")
        sales_income_total = total_income - capital_contributions_total
        profit_before_withdrawals = sales_income_total - store_expenses_total
        grouped: dict[tuple[str, str], int] = {}
        for item in transactions:
            key = (item.type, item.category)
            grouped[key] = grouped.get(key, 0) + item.amount
        breakdown = [
            CategoryBreakdown(category=category, type=transaction_type, total=total)
            for (transaction_type, category), total in sorted(grouped.items())
        ]
        return FinanceSummary(
            total_income=total_income,
            total_expenses=total_expenses,
            balance=total_income - total_expenses,
            withdrawals_total=withdrawals_total,
            store_expenses_total=store_expenses_total,
            profit_before_withdrawals=profit_before_withdrawals,
            capital_contributions_total=capital_contributions_total,
            sales_income_total=sales_income_total,
            breakdown=breakdown,
        )
    finally:
        db.close()


@app.get("/")
@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "marias-clothing-api"}


@app.get("/categories", response_model=List[Category])
def get_categories():
    db = SessionLocal()
    by_slug = {category.slug: category for category in db.query(CategoryDB).filter(CategoryDB.slug.in_(CANONICAL_CATEGORY_SLUGS)).all()}
    categories = [by_slug[slug] for _, slug in CANONICAL_CATEGORIES if slug in by_slug]
    db.close()
    return categories


@app.get("/admin/products", response_model=List[AdminProduct], dependencies=[Depends(require_admin)])
def admin_get_products():
    db = SessionLocal()
    products = db.query(ProductDB).order_by(ProductDB.created_at.desc()).all()
    result = [serialize_admin_product(db, product) for product in products]
    db.close()
    return result


@app.get("/admin/products/stats", response_model=ProductStats, dependencies=[Depends(require_admin)])
def admin_product_stats(
    period: Optional[Literal["hoy", "semana", "mes"]] = Query(None),
    date_from: Optional[date] = Query(None, alias="from"),
    date_to: Optional[date] = Query(None, alias="to"),
):
    date_from, date_to = resolve_finance_period(period, date_from, date_to)

    def in_period(value: date) -> bool:
        if date_from and value < date_from:
            return False
        if date_to and value > date_to:
            return False
        return True

    # created_at is stored in UTC: convert the CR period dates to UTC bounds
    # [start of first day, start of the day after the last day) before comparing.
    published_from = None
    published_until = None
    if date_from:
        published_from = datetime.combine(date_from, time.min, tzinfo=CR_TIMEZONE).astimezone(timezone.utc).replace(tzinfo=None)
    if date_to:
        published_until = datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=CR_TIMEZONE).astimezone(timezone.utc).replace(tzinfo=None)

    db = SessionLocal()
    try:
        products = db.query(ProductDB).filter(ProductDB.is_active == True).all()
        published_count = 0
        for product in products:
            if not product.created_at:
                continue
            if isinstance(product.created_at, datetime):
                created_at = product.created_at
                if created_at.tzinfo is not None:
                    created_at = created_at.astimezone(timezone.utc).replace(tzinfo=None)
            elif isinstance(product.created_at, date):
                created_at = datetime.combine(product.created_at, time.min, tzinfo=CR_TIMEZONE).astimezone(timezone.utc).replace(tzinfo=None)
            else:
                continue
            if published_from and created_at < published_from:
                continue
            if published_until and created_at >= published_until:
                continue
            published_count += 1
        return ProductStats(
            published_count=published_count,
            sold_count=sum(1 for product in products if product.is_sold and product.sold_at and in_period(product.sold_at)),
            sold_without_date_count=sum(1 for product in products if product.is_sold and not product.sold_at),
            available_now=sum(1 for product in products if not product.is_sold and not product.is_reserved),
            reserved_now=sum(1 for product in products if product.is_reserved and not product.is_sold),
            upcoming_count=db.query(UpcomingProductDB).filter(UpcomingProductDB.is_published == True).count(),
        )
    finally:
        db.close()


@app.get("/admin/upcoming-products", response_model=List[UpcomingProductResponse], dependencies=[Depends(require_admin)])
def admin_get_upcoming_products():
    db = SessionLocal()
    products = db.query(UpcomingProductDB).order_by(nullslast(UpcomingProductDB.expected_arrival_date.asc())).all()
    result = [serialize_upcoming_product(db, product) for product in products]
    db.close()
    return result


@app.post("/admin/upload-image", response_model=ImageUploadResponse, dependencies=[Depends(require_admin)])
async def admin_upload_image(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="El archivo debe ser una imagen válida")

    contents = await file.read()
    max_size = 8 * 1024 * 1024

    if len(contents) > max_size:
        raise HTTPException(status_code=400, detail="La imagen debe pesar menos de 8 MB")

    if not all(
        [
            os.getenv("CLOUDINARY_CLOUD_NAME"),
            os.getenv("CLOUDINARY_API_KEY"),
            os.getenv("CLOUDINARY_API_SECRET"),
        ]
    ):
        raise HTTPException(status_code=503, detail="El almacenamiento de imágenes no está configurado. Avisa al administrador.")

    try:
        upload = cloudinary.uploader.upload(
            contents,
            folder="marias-clothing",
            resource_type="image",
            public_id=f"producto-{uuid.uuid4().hex}",
            overwrite=False,
        )
    except Exception as error:
        raise HTTPException(status_code=502, detail="No se pudo subir la foto. Inténtalo de nuevo.") from error

    image_url = upload.get("secure_url", "")
    if not is_cloudinary_url(image_url):
        raise HTTPException(status_code=502, detail="Cloudinary devolvió una URL de imagen no válida")
    return ImageUploadResponse(image_url=image_url)


@app.post("/admin/products", response_model=AdminProduct, dependencies=[Depends(require_admin)])
def admin_create_product(payload: ProductAdminCreate):
    db = SessionLocal()
    validate_product_payload(payload, db, is_create=True)
    product = ProductDB(
        name=payload.name.strip(),
        slug=unique_slug(db, payload.name),
        description=payload.description.strip() if payload.description else None,
        price=payload.price,
        category_id=payload.category_id,
        sizes=payload.sizes,
        colors=payload.colors,
        images=clean_image_list(payload.images),
        availability_note=payload.availability_note.strip() if payload.availability_note else None,
        is_featured=payload.is_featured,
        is_sold=payload.is_sold,
        is_active=payload.is_active,
        stock_quantity=0 if payload.is_sold else 1,
        cost_price=payload.cost_price,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    result = serialize_admin_product(db, product)
    db.close()
    return result


@app.patch("/admin/products/{product_id}", response_model=AdminProduct, dependencies=[Depends(require_admin)])
def admin_update_product(product_id: int, payload: ProductAdminUpdate):
    db = SessionLocal()
    product = db.query(ProductDB).filter(ProductDB.id == product_id).first()
    if not product:
        db.close()
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    validate_product_payload(payload, db, existing_category_id=product.category_id)
    active_reservation = db.query(ReservationDB).filter(ReservationDB.product_id == product.id, ReservationDB.status == "activa").first()
    if active_reservation and (payload.is_active is False or payload.is_sold is not None):
        db.close()
        raise HTTPException(status_code=409, detail="Cancela el apartado antes de cambiar la disponibilidad del producto")

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    if "description" in updates and updates["description"]:
        updates["description"] = updates["description"].strip()
    if "availability_note" in updates and updates["availability_note"]:
        updates["availability_note"] = updates["availability_note"].strip()
    if "images" in updates and updates["images"] is not None:
        updates["images"] = clean_image_list(updates["images"])
    if "is_sold" in updates:
        updates["stock_quantity"] = 0 if updates["is_sold"] else 1
        if updates["is_sold"]:
            if not product.is_sold:
                updates["sold_at"] = costa_rica_today()
        else:
            updates["sold_at"] = None

    for field, value in updates.items():
        setattr(product, field, value)

    db.commit()
    db.refresh(product)
    result = serialize_admin_product(db, product)
    db.close()
    return result


@app.delete("/admin/products/{product_id}", response_model=AdminProduct, dependencies=[Depends(require_admin)])
def admin_delete_product(product_id: int):
    db = SessionLocal()
    product = db.query(ProductDB).filter(ProductDB.id == product_id).first()
    if not product:
        db.close()
        raise HTTPException(status_code=404, detail="Producto no encontrado")

    if db.query(ReservationDB).filter(ReservationDB.product_id == product.id, ReservationDB.status == "activa").first():
        db.close()
        raise HTTPException(status_code=409, detail="Cancela el apartado antes de retirar el producto")
    product.is_active = False
    db.commit()
    db.refresh(product)
    result = serialize_admin_product(db, product)
    db.close()
    return result


@app.patch("/admin/inventory/{product_id}", response_model=AdminProduct, dependencies=[Depends(require_admin)])
def admin_update_inventory(product_id: int, payload: InventoryUpdate):
    db = SessionLocal()
    try:
        product = db.query(ProductDB).filter(ProductDB.id == product_id, ProductDB.is_active == True).first()
        if not product:
            raise HTTPException(status_code=404, detail="Producto no encontrado")

        updates = payload.model_dump(exclude_unset=True)
        if product.is_reserved and "is_sold" in updates:
            raise HTTPException(status_code=409, detail="Completa el pago o cancela el apartado antes de cambiar la disponibilidad")
        next_is_sold = updates.get("is_sold", product.is_sold)
        if updates.get("sold_at") is not None:
            if not next_is_sold:
                raise HTTPException(status_code=422, detail="Solo puedes editar la fecha de venta de un producto vendido")
            if updates["sold_at"] > costa_rica_today():
                raise HTTPException(status_code=422, detail="La fecha de venta no puede ser futura")
        if "is_sold" in updates:
            updates["stock_quantity"] = 0 if updates["is_sold"] else 1
            if updates["is_sold"]:
                if not product.is_sold and "sold_at" not in updates:
                    updates["sold_at"] = costa_rica_today()
            else:
                updates["sold_at"] = None
        for field, value in updates.items():
            setattr(product, field, value)
        db.commit()
        db.refresh(product)
        return serialize_admin_product(db, product)
    finally:
        db.close()


@app.post("/admin/inventory/{product_id}/sale", response_model=AdminProduct, dependencies=[Depends(require_admin)])
def admin_register_sale(product_id: int, payload: SaleCreate):
    sold_date = payload.sold_date or costa_rica_today()
    if sold_date > costa_rica_today():
        raise HTTPException(status_code=422, detail="La fecha de venta no puede ser futura")
    db = SessionLocal()
    try:
        updated = (
            db.query(ProductDB)
            .filter(
                ProductDB.id == product_id,
                ProductDB.is_active == True,
                or_(ProductDB.is_sold == False, ProductDB.is_sold.is_(None)),
                or_(ProductDB.is_reserved == False, ProductDB.is_reserved.is_(None)),
            )
            .update({"is_sold": True, "stock_quantity": 0, "sold_at": sold_date}, synchronize_session=False)
        )
        if updated == 0:
            product = db.query(ProductDB).filter(ProductDB.id == product_id).first()
            if not product:
                raise HTTPException(status_code=404, detail="Producto no encontrado")
            if product.is_reserved:
                raise HTTPException(status_code=409, detail="El producto está apartado. Usa Completar pago")
            raise HTTPException(status_code=409, detail="El producto ya fue vendido")

        product = db.query(ProductDB).filter(ProductDB.id == product_id).first()
        if payload.create_income:
            db.add(TransactionDB(
                type="ingreso",
                amount=payload.sale_price,
                category="Venta",
                description=product.name,
                date=sold_date,
                payment_method=payload.payment_method,
                product_id=product.id,
            ))
        db.commit()
        db.refresh(product)
        return serialize_admin_product(db, product)
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/reservations", response_model=ReservationResponse, status_code=201, dependencies=[Depends(require_admin)])
def admin_create_reservation(payload: ReservationCreate):
    db = SessionLocal()
    try:
        product = db.query(ProductDB).filter(ProductDB.id == payload.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="Producto no encontrado")
        total_price = payload.total_price if payload.total_price is not None else round(product.price)
        validate_reservation_amounts(payload.deposit_amount, total_price)
        updated = db.query(ProductDB).filter(
            ProductDB.id == payload.product_id,
            ProductDB.is_active == True,
            or_(ProductDB.is_sold == False, ProductDB.is_sold.is_(None)),
            or_(ProductDB.is_reserved == False, ProductDB.is_reserved.is_(None)),
        ).update({"is_reserved": True}, synchronize_session=False)
        if updated != 1:
            if product.is_sold:
                raise HTTPException(status_code=409, detail="El producto ya fue vendido")
            if product.is_reserved:
                raise HTTPException(status_code=409, detail="El producto ya está apartado")
            raise HTTPException(status_code=409, detail="El producto no está disponible")
        reservation = ReservationDB(
            product_id=product.id,
            total_price=total_price,
            deposit_amount=payload.deposit_amount,
            customer_name=payload.customer_name.strip() if payload.customer_name else None,
            note=payload.note.strip() if payload.note else None,
            hold_until=payload.hold_until,
            status="activa",
        )
        db.add(reservation)
        db.flush()
        if payload.create_income:
            transaction = TransactionDB(
                type="ingreso",
                amount=payload.deposit_amount,
                category="Abono de apartado",
                description=f"Abono de apartado: {product.name}",
                date=costa_rica_today(),
                payment_method=payload.payment_method,
                product_id=product.id,
                reservation_id=reservation.id,
            )
            db.add(transaction)
            db.flush()
            reservation.deposit_transaction_id = transaction.id
        db.commit()
        db.refresh(reservation)
        return serialize_reservation(db, reservation)
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="El producto ya está apartado") from error
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.get("/admin/reservations", response_model=List[ReservationResponse], dependencies=[Depends(require_admin)])
def admin_list_reservations(status: Optional[Literal["activa", "completada", "cancelada"]] = Query(None)):
    db = SessionLocal()
    try:
        query = db.query(ReservationDB)
        if status:
            query = query.filter(ReservationDB.status == status)
        return [serialize_reservation(db, item) for item in query.order_by(ReservationDB.created_at.desc()).all()]
    finally:
        db.close()


@app.post("/admin/reservations/{reservation_id}/complete", response_model=ReservationResponse, dependencies=[Depends(require_admin)])
def admin_complete_reservation(reservation_id: int, payload: ReservationComplete):
    db = SessionLocal()
    try:
        reservation = db.query(ReservationDB).filter(ReservationDB.id == reservation_id).first()
        if not reservation:
            raise HTTPException(status_code=404, detail="Apartado no encontrado")
        if reservation.status != "activa":
            raise HTTPException(status_code=409, detail="Este apartado ya no está activo")
        product = db.query(ProductDB).filter(ProductDB.id == reservation.product_id).first()
        if not product or not product.is_reserved:
            raise HTTPException(status_code=409, detail="El producto ya no tiene un apartado activo")
        amount = payload.amount if payload.amount is not None else reservation.total_price - reservation.deposit_amount
        if not isinstance(amount, int) or amount <= 0:
            raise HTTPException(status_code=422, detail="El saldo debe ser un entero mayor que 0")
        if payload.create_income:
            transaction = TransactionDB(
                type="ingreso", amount=amount, category="Saldo de apartado",
                description=f"Saldo de apartado: {product.name}", date=costa_rica_today(),
                payment_method=payload.payment_method, product_id=product.id, reservation_id=reservation.id,
            )
            db.add(transaction)
            db.flush()
            reservation.final_transaction_id = transaction.id
        product.is_reserved = False
        product.is_sold = True
        product.sold_at = costa_rica_today()
        product.stock_quantity = 0
        reservation.status = "completada"
        reservation.completed_at = datetime.utcnow()
        reservation.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(reservation)
        return serialize_reservation(db, reservation)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/reservations/{reservation_id}/cancel", response_model=ReservationResponse, dependencies=[Depends(require_admin)])
def admin_cancel_reservation(reservation_id: int, payload: ReservationCancel):
    db = SessionLocal()
    try:
        reservation = db.query(ReservationDB).filter(ReservationDB.id == reservation_id).first()
        if not reservation:
            raise HTTPException(status_code=404, detail="Apartado no encontrado")
        if reservation.status != "activa":
            raise HTTPException(status_code=409, detail="Este apartado ya no está activo")
        product = db.query(ProductDB).filter(ProductDB.id == reservation.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail="Producto no encontrado")
        if payload.deposit_action == "devolver" and reservation.deposit_transaction_id:
            db.add(TransactionDB(
                type="gasto", amount=reservation.deposit_amount, category="Devolución de abono",
                description=f"Devolución de abono: {product.name}", date=costa_rica_today(),
                payment_method="otro", product_id=product.id, reservation_id=reservation.id,
            ))
        product.is_reserved = False
        product.is_sold = False
        product.stock_quantity = 1
        reservation.status = "cancelada"
        reservation.cancelled_at = datetime.utcnow()
        reservation.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(reservation)
        return serialize_reservation(db, reservation)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.get("/api/upcoming-products", response_model=List[UpcomingProductResponse])
def get_upcoming_products():
    db = SessionLocal()
    products = (
        db.query(UpcomingProductDB)
        .filter(UpcomingProductDB.is_published == True)
        .order_by(nullslast(UpcomingProductDB.expected_arrival_date.asc()))
        .all()
    )
    result = [serialize_upcoming_product(db, product) for product in products]
    db.close()
    return result


@app.get("/api/upcoming-products/{product_id}", response_model=UpcomingProductResponse)
def get_upcoming_product(product_id: int):
    db = SessionLocal()
    product = (
        db.query(UpcomingProductDB)
        .filter(UpcomingProductDB.id == product_id, UpcomingProductDB.is_published == True)
        .first()
    )
    if not product:
        db.close()
        raise HTTPException(status_code=404, detail="Upcoming product not found")

    result = serialize_upcoming_product(db, product)
    db.close()
    return result


@app.post("/api/upcoming-products", response_model=UpcomingProductResponse, dependencies=[Depends(require_admin)])
def create_upcoming_product(payload: UpcomingProductCreate):
    db = SessionLocal()
    validate_upcoming_payload(payload)
    validate_upcoming_category(payload, db, is_create=True)
    product = UpcomingProductDB(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        images=clean_image_list(payload.images),
        category_id=payload.category_id,
        price=payload.price,
        expected_arrival_date=payload.expected_arrival_date,
        is_published=payload.is_published,
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    result = serialize_upcoming_product(db, product)
    db.close()
    return result


@app.put("/api/upcoming-products/{product_id}", response_model=UpcomingProductResponse, dependencies=[Depends(require_admin)])
def update_upcoming_product(product_id: int, payload: UpcomingProductUpdate):
    db = SessionLocal()
    product = db.query(UpcomingProductDB).filter(UpcomingProductDB.id == product_id).first()
    if not product:
        db.close()
        raise HTTPException(status_code=404, detail="Próximo ingreso no encontrado")
    validate_upcoming_payload(payload)
    validate_upcoming_category(payload, db, existing_category_id=product.category_id)

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    if "description" in updates and updates["description"]:
        updates["description"] = updates["description"].strip()
    if "images" in updates and updates["images"] is not None:
        updates["images"] = clean_image_list(updates["images"])

    updates["updated_at"] = datetime.utcnow()
    for field, value in updates.items():
        setattr(product, field, value)

    db.commit()
    db.refresh(product)
    result = serialize_upcoming_product(db, product)
    db.close()
    return result


@app.delete("/api/upcoming-products/{product_id}", response_model=UpcomingProductResponse, dependencies=[Depends(require_admin)])
def delete_upcoming_product(product_id: int):
    db = SessionLocal()
    product = db.query(UpcomingProductDB).filter(UpcomingProductDB.id == product_id).first()
    if not product:
        db.close()
        raise HTTPException(status_code=404, detail="Próximo ingreso no encontrado")

    result = serialize_upcoming_product(db, product)
    db.delete(product)
    db.commit()
    db.close()
    return result


@app.get("/products", response_model=List[Product])
def get_products(
    category: Optional[str] = Query(None, description="Filter by category slug"),
    min_price: Optional[float] = Query(None),
    max_price: Optional[float] = Query(None),
    featured: Optional[bool] = Query(None),
    limit: int = Query(50, le=100),
):
    db = SessionLocal()
    query = db.query(ProductDB).filter(ProductDB.is_active == True)

    if category:
        if category not in CANONICAL_CATEGORY_SLUGS:
            db.close()
            return []
        query = query.join(CategoryDB, ProductDB.category_id == CategoryDB.id).filter(
            CategoryDB.slug == category
        )
    if min_price is not None:
        query = query.filter(ProductDB.price >= min_price)
    if max_price is not None:
        query = query.filter(ProductDB.price <= max_price)
    if featured is not None:
        query = query.filter(ProductDB.is_featured == featured)

    products = query.order_by(ProductDB.created_at.desc()).limit(limit).all()

    result = [serialize_product(db, product) for product in products]
    db.close()
    return result


@app.get("/products/{slug}", response_model=Product)
def get_product(slug: str):
    db = SessionLocal()
    product = db.query(ProductDB).filter(ProductDB.slug == slug, ProductDB.is_active == True).first()
    if not product:
        db.close()
        raise HTTPException(status_code=404, detail="Product not found")

    result = serialize_product(db, product)
    db.close()
    return result


@app.get("/admin/raffles", response_model=List[RaffleResponse], dependencies=[Depends(require_admin)])
def admin_list_raffles():
    db = SessionLocal()
    try:
        raffles = db.query(RaffleDB).order_by(RaffleDB.created_at.desc(), RaffleDB.id.desc()).all()
        return [serialize_raffle(db, raffle) for raffle in raffles]
    finally:
        db.close()


@app.post("/admin/raffles", response_model=RaffleDetailResponse, status_code=201, dependencies=[Depends(require_admin)])
def admin_create_raffle(payload: RaffleCreate):
    validate_raffle_payload(payload.title, payload.prize)
    db = SessionLocal()
    try:
        raffle = RaffleDB(
            title=payload.title.strip(),
            prize=payload.prize.strip(),
            status="borrador",
            winners_count=payload.winners_count,
            substitutes_count=payload.substitutes_count,
            notes=payload.notes.strip() if payload.notes else None,
        )
        db.add(raffle)
        db.commit()
        db.refresh(raffle)
        return serialize_raffle_detail(db, raffle)
    finally:
        db.close()


@app.get("/admin/raffles/{raffle_id}", response_model=RaffleDetailResponse, dependencies=[Depends(require_admin)])
def admin_get_raffle(raffle_id: int):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        return serialize_raffle_detail(db, raffle)
    finally:
        db.close()


@app.patch("/admin/raffles/{raffle_id}", response_model=RaffleDetailResponse, dependencies=[Depends(require_admin)])
@app.put("/admin/raffles/{raffle_id}", response_model=RaffleDetailResponse, dependencies=[Depends(require_admin)])
def admin_update_raffle(raffle_id: int, payload: RaffleUpdate):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        require_raffle_draft(raffle)
        validate_raffle_payload(payload.title, payload.prize)
        updates = payload.model_dump(exclude_unset=True)
        if "title" in updates and updates["title"] is not None:
            updates["title"] = updates["title"].strip()
        if "prize" in updates and updates["prize"] is not None:
            updates["prize"] = updates["prize"].strip()
        if "notes" in updates and updates["notes"]:
            updates["notes"] = updates["notes"].strip()
        for field, value in updates.items():
            setattr(raffle, field, value)
        db.commit()
        db.refresh(raffle)
        return serialize_raffle_detail(db, raffle)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.delete("/admin/raffles/{raffle_id}", response_model=RaffleResponse, dependencies=[Depends(require_admin)])
def admin_delete_raffle(raffle_id: int):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        result = serialize_raffle(db, raffle)
        db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle.id).delete(synchronize_session=False)
        db.delete(raffle)
        db.commit()
        return result
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/raffles/{raffle_id}/entries/bulk", response_model=RaffleBulkResponse, dependencies=[Depends(require_admin)])
def admin_add_raffle_entries_bulk(raffle_id: int, payload: RaffleBulkCreate):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        require_raffle_draft(raffle)
        existing_handles = {
            handle for (handle,) in db.query(RaffleEntryDB.handle).filter(RaffleEntryDB.raffle_id == raffle_id).all()
        }
        added = 0
        duplicates = 0
        invalid_lines: List[str] = []
        seen_in_text = set()
        segments = re.split(r"[\n,;]+", payload.text or "")
        for segment in segments:
            raw_line = segment.strip()
            if not raw_line:
                continue
            normalized = normalize_raffle_handle(raw_line)
            if normalized is None:
                invalid_lines.append(raw_line)
                continue
            if normalized in existing_handles or normalized in seen_in_text:
                duplicates += 1
                continue
            seen_in_text.add(normalized)
            db.add(RaffleEntryDB(raffle_id=raffle_id, handle=normalized))
            added += 1
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(status_code=409, detail="Algunos usuarios ya estaban en la lista. Inténtalo de nuevo.")
        return RaffleBulkResponse(
            added=added,
            added_count=added,
            duplicates=duplicates,
            duplicates_count=duplicates,
            invalid_lines=invalid_lines,
            invalid=invalid_lines,
        )
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/raffles/{raffle_id}/entries", response_model=RaffleEntryResponse, dependencies=[Depends(require_admin)])
def admin_add_raffle_entry(raffle_id: int, payload: RaffleEntryCreate):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        require_raffle_draft(raffle)
        normalized = normalize_raffle_handle(payload.handle)
        if normalized is None:
            raise HTTPException(status_code=422, detail="Usuario de Instagram no válido. Usa solo letras, números, punto o guion bajo (máximo 30 caracteres).")
        existing = db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle_id, RaffleEntryDB.handle == normalized).first()
        if existing:
            return serialize_raffle_entry(existing, is_duplicate=True)
        entry = RaffleEntryDB(raffle_id=raffle_id, handle=normalized)
        db.add(entry)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            existing = db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle_id, RaffleEntryDB.handle == normalized).first()
            if existing:
                return serialize_raffle_entry(existing, is_duplicate=True)
            raise HTTPException(status_code=409, detail="Este usuario ya está en la lista")
        db.refresh(entry)
        return serialize_raffle_entry(entry)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.delete("/admin/raffles/{raffle_id}/entries/{entry_id}", dependencies=[Depends(require_admin)])
def admin_delete_raffle_entry(raffle_id: int, entry_id: int):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        require_raffle_draft(raffle)
        entry = db.query(RaffleEntryDB).filter(RaffleEntryDB.id == entry_id, RaffleEntryDB.raffle_id == raffle_id).first()
        if not entry:
            raise HTTPException(status_code=404, detail="Participante no encontrado")
        result = serialize_raffle_entry(entry)
        db.delete(entry)
        db.commit()
        return result
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/raffles/{raffle_id}/draw", response_model=RaffleDetailResponse, dependencies=[Depends(require_admin)])
def admin_draw_raffle(raffle_id: int):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        if raffle.status == "sorteado":
            raise HTTPException(status_code=409, detail="Este sorteo ya fue sorteado")
        participants_count = db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle_id).count()
        if participants_count < raffle.winners_count:
            raise HTTPException(
                status_code=422,
                detail=f"No hay participantes suficientes: se necesitan al menos {raffle.winners_count} ganadores y hay {participants_count} participantes.",
            )
        drawn_at_cr = datetime.now(CR_TIMEZONE).replace(tzinfo=None)
        claimed = (
            db.query(RaffleDB)
            .filter(RaffleDB.id == raffle_id, RaffleDB.status == "borrador")
            .update({"status": "sorteado", "drawn_at": drawn_at_cr}, synchronize_session=False)
        )
        if claimed != 1:
            db.rollback()
            current = db.query(RaffleDB).filter(RaffleDB.id == raffle_id).first()
            if not current:
                raise HTTPException(status_code=404, detail="Sorteo no encontrado")
            raise HTTPException(status_code=409, detail="Este sorteo ya fue sorteado")
        db.flush()
        entries = db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle_id).all()
        total_to_draw = min(len(entries), raffle.winners_count + raffle.substitutes_count)
        if total_to_draw < raffle.winners_count:
            db.rollback()
            raise HTTPException(
                status_code=422,
                detail=f"No hay participantes suficientes: se necesitan al menos {raffle.winners_count} ganadores y hay {len(entries)} participantes.",
            )
        sampled = secrets.SystemRandom().sample(entries, total_to_draw)
        for index, entry in enumerate(sampled):
            if index < raffle.winners_count:
                entry.result = "ganador"
                entry.position = index + 1
            else:
                entry.result = "suplente"
                entry.position = index - raffle.winners_count + 1
        db.commit()
        drawn = db.query(RaffleDB).filter(RaffleDB.id == raffle_id).first()
        return serialize_raffle_detail(db, drawn)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/raffles/{raffle_id}/redraw", response_model=RaffleDetailResponse, dependencies=[Depends(require_admin)])
def admin_redraw_raffle(raffle_id: int):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        if raffle.status == "borrador":
            return serialize_raffle_detail(db, raffle)
        updated = (
            db.query(RaffleDB)
            .filter(RaffleDB.id == raffle_id, RaffleDB.status == "sorteado")
            .update({"status": "borrador", "drawn_at": None}, synchronize_session=False)
        )
        if updated != 1:
            db.rollback()
            current = get_raffle_or_404(db, raffle_id)
            return serialize_raffle_detail(db, current)
        db.query(RaffleEntryDB).filter(RaffleEntryDB.raffle_id == raffle_id).update(
            {"result": None, "position": None}, synchronize_session=False
        )
        db.commit()
        reset_raffle = db.query(RaffleDB).filter(RaffleDB.id == raffle_id).first()
        return serialize_raffle_detail(db, reset_raffle)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@app.post("/admin/raffles/{raffle_id}/entries/{entry_id}/discard", response_model=RaffleDetailResponse, dependencies=[Depends(require_admin)])
def admin_discard_raffle_winner(raffle_id: int, entry_id: int):
    db = SessionLocal()
    try:
        raffle = get_raffle_or_404(db, raffle_id)
        entry = db.query(RaffleEntryDB).filter(RaffleEntryDB.id == entry_id, RaffleEntryDB.raffle_id == raffle_id).first()
        if not entry:
            raise HTTPException(status_code=404, detail="Participante no encontrado")
        if entry.result != "ganador":
            raise HTTPException(status_code=409, detail="Solo se puede descartar a un ganador de este sorteo")
        substitutes = (
            db.query(RaffleEntryDB)
            .filter(RaffleEntryDB.raffle_id == raffle_id, RaffleEntryDB.result == "suplente")
            .order_by(RaffleEntryDB.position.asc(), RaffleEntryDB.id.asc())
            .all()
        )
        if not substitutes:
            raise HTTPException(status_code=409, detail="No quedan suplentes para reemplazar a este ganador")
        discarded_position = entry.position
        updated = (
            db.query(RaffleEntryDB)
            .filter(RaffleEntryDB.id == entry_id, RaffleEntryDB.raffle_id == raffle_id, RaffleEntryDB.result == "ganador")
            .update({"result": "descartado", "position": None}, synchronize_session=False)
        )
        if updated != 1:
            db.rollback()
            raise HTTPException(status_code=409, detail="Este participante ya no es ganador")
        db.flush()
        promoted = substitutes[0]
        promoted.result = "ganador"
        promoted.position = discarded_position
        for index, substitute in enumerate(substitutes[1:], start=1):
            substitute.position = index
        db.commit()
        drawn = db.query(RaffleDB).filter(RaffleDB.id == raffle_id).first()
        return serialize_raffle_detail(db, drawn)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
