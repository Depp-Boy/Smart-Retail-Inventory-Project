from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.dependencies import get_current_user, require_roles
from app.core.security import hash_password
from app.database.session import get_db
from app.models.location import Location
from app.models.user import User
from app.schemas.auth import AdminUserCreateRequest, AdminUserUpdateRequest, UserProfileResponse
from app.services.audit_service import AuditLogService

router = APIRouter()

VALID_ROLES = {"ADMIN", "WAREHOUSE_MANAGER", "WAREHOUSE_WORKER", "SHOP_OWNER"}


@router.get("/", response_model=List[UserProfileResponse], summary="List Users")
def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    role: Optional[str] = None,
    current_user: User = Depends(require_roles("ADMIN", "WAREHOUSE_MANAGER")),
    db: Session = Depends(get_db),
):
    """List system users (restricted to ADMIN and WAREHOUSE_MANAGER)."""
    query = db.query(User)
    if role:
        query = query.filter(User.role == role.upper())
    return query.offset(skip).limit(limit).all()


@router.get("/{user_id}", response_model=UserProfileResponse, summary="Get User by ID")
def get_user_by_id(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve user profile by ID."""
    user = db.query(User).filter(User.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"User {user_id} not found.")
    return user


@router.post("/", response_model=UserProfileResponse, status_code=status.HTTP_201_CREATED, summary="Create User (Admin Only)")
def create_user(
    req: AdminUserCreateRequest,
    current_user: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    """Admin endpoint to create users (such as WAREHOUSE_MANAGER or SHOP_OWNER) and assign location."""
    role = req.role.strip().upper()
    if role not in VALID_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role '{role}'. Must be one of: {', '.join(sorted(VALID_ROLES))}",
        )

    norm_email = req.email.strip().lower()
    existing = db.query(User).filter(User.email == norm_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"A user with email '{req.email}' is already registered.",
        )

    if req.location_id is not None:
        loc = db.query(Location).filter(Location.location_id == req.location_id).first()
        if not loc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Location {req.location_id} does not exist.",
            )

    new_user = User(
        name=req.name.strip(),
        email=norm_email,
        password_hash=hash_password(req.password),
        role=role,
        location_id=req.location_id,
        phone=req.phone.strip() if req.phone else None,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    AuditLogService.log_event(
        event_type="ADMIN_USER_CREATED",
        actor_id=current_user.user_id,
        actor_role=current_user.role,
        entity_type="USER",
        entity_id=new_user.user_id,
        location_id=new_user.location_id,
        details={"created_user_role": role, "email": norm_email},
    )
    return new_user


@router.put("/{user_id}", response_model=UserProfileResponse, summary="Update User (Admin Only)")
def update_user(
    user_id: int,
    req: AdminUserUpdateRequest,
    current_user: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    """Admin endpoint to assign locations or update user details."""
    user = db.query(User).filter(User.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"User {user_id} not found.")

    if req.role is not None:
        role = req.role.strip().upper()
        if role not in VALID_ROLES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid role '{role}'. Must be one of: {', '.join(sorted(VALID_ROLES))}",
            )
        user.role = role

    if req.location_id is not None:
        loc = db.query(Location).filter(Location.location_id == req.location_id).first()
        if not loc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Location {req.location_id} does not exist.",
            )
        user.location_id = req.location_id

    if req.name is not None:
        user.name = req.name.strip()
    if req.phone is not None:
        user.phone = req.phone.strip() if req.phone else None

    db.commit()
    db.refresh(user)

    AuditLogService.log_event(
        event_type="ADMIN_USER_UPDATED",
        actor_id=current_user.user_id,
        actor_role=current_user.role,
        entity_type="USER",
        entity_id=user.user_id,
        location_id=user.location_id,
        details={"updated_fields": [k for k, v in req.model_dump().items() if v is not None]},
    )
    return user
