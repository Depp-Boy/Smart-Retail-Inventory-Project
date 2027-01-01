from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.dependencies import get_current_user, require_roles
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import UserProfileResponse
from app.schemas.common import MessageResponse
from app.schemas.worker_task import WorkerCreateRequest, WorkerTaskResponse, WorkerUpdateRequest
from app.services.worker_task_service import WorkerTaskService

router = APIRouter()


@router.post("/", response_model=UserProfileResponse, status_code=status.HTTP_201_CREATED, summary="Create Warehouse Worker")
def create_worker(
    req: WorkerCreateRequest,
    current_user: User = Depends(require_roles("ADMIN", "WAREHOUSE_MANAGER")),
    db: Session = Depends(get_db),
):
    """
    Securely create a WAREHOUSE_WORKER account.
    - ADMIN: can create a worker for any valid warehouse.
    - WAREHOUSE_MANAGER: can create a worker only for their own warehouse.
    - SHOP_OWNER and WAREHOUSE_WORKER: forbidden (403).
    """
    service = WorkerTaskService(db)
    return service.create_worker(req, actor=current_user)


@router.get("/", response_model=List[UserProfileResponse], summary="List Warehouse Workers")
def list_workers(
    warehouse_id: Optional[int] = Query(None, description="Filter workers by warehouse location"),
    current_user: User = Depends(require_roles("ADMIN", "WAREHOUSE_MANAGER")),
    db: Session = Depends(get_db),
):
    query = db.query(User).filter(User.role == "WAREHOUSE_WORKER")
    if current_user.role == "WAREHOUSE_MANAGER":
        if current_user.location_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Warehouse manager is not assigned to a warehouse.",
            )
        if warehouse_id is not None and warehouse_id != current_user.location_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Warehouse managers can only list workers belonging to their own warehouse.",
            )
        query = query.filter(User.location_id == current_user.location_id)
    elif warehouse_id is not None:
        query = query.filter(User.location_id == warehouse_id)
    return query.all()


@router.delete("/{worker_id}", response_model=MessageResponse, summary="Delete Warehouse Worker")
def delete_worker(
    worker_id: int,
    current_user: User = Depends(require_roles("ADMIN", "WAREHOUSE_MANAGER")),
    db: Session = Depends(get_db),
):
    """
    Delete a WAREHOUSE_WORKER account.
    - ADMIN: can delete any warehouse worker without dependent historical records.
    - WAREHOUSE_MANAGER: can only delete workers belonging to their own warehouse.
    - SHOP_OWNER and WAREHOUSE_WORKER: forbidden (403).
    """
    service = WorkerTaskService(db)
    result = service.delete_worker(worker_id, actor=current_user)
    return MessageResponse(message=result["message"])


@router.put("/{worker_id}", response_model=UserProfileResponse, summary="Update Warehouse Worker")
def update_worker(
    worker_id: int,
    req: WorkerUpdateRequest,
    current_user: User = Depends(require_roles("ADMIN", "WAREHOUSE_MANAGER")),
    db: Session = Depends(get_db),
):
    """
    Update a WAREHOUSE_WORKER account (name, email, phone).
    - ADMIN: can update any warehouse worker.
    - WAREHOUSE_MANAGER: can only update workers belonging to their own warehouse.
    """
    service = WorkerTaskService(db)
    return service.update_worker(worker_id, req, actor=current_user)


@router.get("/{worker_id}/tasks", response_model=List[WorkerTaskResponse], summary="List Tasks for Worker")
def list_worker_tasks(
    worker_id: int,
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service = WorkerTaskService(db)
    return service.list_tasks_for_worker(worker_id, actor=current_user, status=status_filter)


@router.get("/warehouse/{warehouse_id}/tasks", response_model=List[WorkerTaskResponse], summary="List Tasks for Warehouse")
def list_warehouse_tasks(
    warehouse_id: int,
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(require_roles("ADMIN", "WAREHOUSE_MANAGER")),
    db: Session = Depends(get_db),
):
    service = WorkerTaskService(db)
    return service.list_tasks_for_warehouse(warehouse_id, actor=current_user, status=status_filter)
