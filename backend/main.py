
import logging
import threading
import re
import time
from pathlib import Path

import boto3
from botocore.exceptions import BotoCoreError, ClientError
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from backend.agents.agent import root_agent
from backend.agents.tools import (
    calculate_service_due,
    explain_warning_light
)

# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("autocare")

APP_NAME = "autocare_ai"
USER_ID = "web_user"
SESSION_ID = "web_session"

AWS_REGION = "ap-south-1"
VEHICLES_TABLE_NAME = "AutoCareVehicles"
BOOKINGS_TABLE_NAME = "AutoCareBookings"

dynamodb = boto3.resource(
    "dynamodb",
    region_name=AWS_REGION
)

vehicles_table = dynamodb.Table(VEHICLES_TABLE_NAME)
bookings_table = dynamodb.Table(BOOKINGS_TABLE_NAME)

session_service = InMemorySessionService()

runner = Runner(
    agent=root_agent,
    app_name=APP_NAME,
    session_service=session_service
)

agent_lock = threading.Lock()

app = FastAPI(
    title="AutoCare AI",
    description="AI-powered Vehicle Care Assistant",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


class VehicleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    number: str = Field(min_length=1, max_length=30)
    model: str = Field(min_length=1, max_length=100)
    currentKm: int = Field(ge=0)
    lastServiceKm: int = Field(ge=0)


class BookingCreate(BaseModel):
    vehicle: str = Field(min_length=1, max_length=30)
    service: str = Field(min_length=1, max_length=100)
    date: str = Field(min_length=10, max_length=10)
    notes: str = Field(default="", max_length=1000)


# --------------------------------------------------
# DATABASE HELPERS
# --------------------------------------------------

def handle_database_error(error):
    logger.exception("DynamoDB operation failed: %s", error)

    raise HTTPException(
        status_code=503,
        detail=(
            "AutoCare cloud storage is temporarily unavailable. "
            "Check AWS credentials, IAM permissions and DynamoDB."
        )
    )


def generate_id():
    return int(time.time() * 1000)


# --------------------------------------------------
# AI LOCAL FALLBACK
# --------------------------------------------------

def local_fallback(message):
    text = message.lower()

    current_match = re.search(
        r"(?:current|driven|travelled|traveled|odometer)[^\d]*(\d{2,})",
        text
    )

    last_match = re.search(
        r"(?:last service|serviced at|service at)[^\d]*(\d{2,})",
        text
    )

    if current_match and last_match:
        result = calculate_service_due(
            current_km=int(current_match.group(1)),
            last_service_km=int(last_match.group(1))
        )

        if "error" in result:
            return result["error"]

        return (
            f"Service Status: {result['status']}\n\n"
            f"Current reading: {result['current_km']} km\n"
            f"Last service: {result['last_service_km']} km\n"
            f"Distance since service: "
            f"{result['distance_since_service']} km\n"
            f"Service interval: {result['service_interval_km']} km\n"
            f"Remaining distance: {result['remaining_km']} km"
        )

    warning_keywords = {
        "check engine": ["check engine", "engine light"],
        "battery": ["battery light", "battery warning"],
        "oil pressure": ["oil pressure", "oil warning"],
        "temperature": [
            "temperature warning",
            "overheating",
            "temperature light"
        ],
        "tyre pressure": [
            "tyre pressure",
            "tire pressure",
            "tpms"
        ]
    }

    for warning, keywords in warning_keywords.items():
        if any(keyword in text for keyword in keywords):
            result = explain_warning_light(warning)

            return (
                f"Warning: {result['warning']}\n\n"
                f"Meaning: {result['meaning']}\n\n"
                f"Recommended action: {result['action']}"
            )

    return (
        "I'm currently running in local assistant mode because "
        "the Gemini service is unavailable.\n\n"
        "I can currently help with:\n"
        "1. Vehicle service calculations\n"
        "2. Dashboard warning light explanations\n\n"
        "Try asking: 'My car has travelled 12000 km "
        "and its last service was at 8000 km.'"
    )


def classify_error(error_text):
    error_text = error_text.upper()

    if any(value in error_text for value in [
        "RESOURCE_EXHAUSTED",
        "QUOTA_EXCEEDED",
        "429"
    ]):
        return 429, "Gemini API usage limit reached."

    if any(value in error_text for value in [
        "DEADLINE_EXCEEDED",
        "TIMEOUT",
        "504"
    ]):
        return 504, "Gemini request timed out."

    return 503, "Gemini service is temporarily unavailable."


# --------------------------------------------------
# STARTUP
# --------------------------------------------------

@app.on_event("startup")
async def startup_event():
    await session_service.create_session(
        app_name=APP_NAME,
        user_id=USER_ID,
        session_id=SESSION_ID
    )

    logger.info("AutoCare ADK session initialized")
    logger.info("DynamoDB configured for region %s", AWS_REGION)


# --------------------------------------------------
# GENERAL ROUTES
# --------------------------------------------------



@app.get("/health")
def health():
    return {
        "status": "healthy",
        "application": "AutoCare AI",
        "agent": "ready"
    }


@app.get("/api/info")
def app_info():
    return {
        "name": "AutoCare AI",
        "description": "Intelligent Vehicle Care Assistant",
        "features": [
            "AI Vehicle Assistant",
            "Vehicle Management",
            "Service Reminders",
            "Service Booking",
            "Dashboard Warning Light Explanation",
            "Local Assistant Fallback",
            "DynamoDB Cloud Storage"
        ]
    }


# --------------------------------------------------
# VEHICLE API
# --------------------------------------------------

@app.get("/api/vehicles")
def get_vehicles():
    try:
        response = vehicles_table.scan()
        items = response.get("Items", [])

        while "LastEvaluatedKey" in response:
            response = vehicles_table.scan(
                ExclusiveStartKey=response["LastEvaluatedKey"]
            )
            items.extend(response.get("Items", []))

        for item in items:
            item.pop("vehicle_id", None)

        items.sort(
            key=lambda item: int(item.get("id", 0)),
            reverse=True
        )

        return {"vehicles": items}

    except (BotoCoreError, ClientError) as error:
        handle_database_error(error)


@app.post("/api/vehicles", status_code=201)
def add_vehicle(vehicle: VehicleCreate):
    if vehicle.lastServiceKm > vehicle.currentKm:
        raise HTTPException(
            status_code=400,
            detail="Last service reading cannot exceed current odometer reading."
        )

    vehicle_data = vehicle.model_dump()
    vehicle_data["number"] = vehicle_data["number"].strip().upper()

    try:
        response = vehicles_table.scan(
            FilterExpression="#number = :number",
            ExpressionAttributeNames={"#number": "number"},
            ExpressionAttributeValues={
                ":number": vehicle_data["number"]
            }
        )

        if response.get("Items"):
            raise HTTPException(
                status_code=409,
                detail="This registration number is already registered."
            )

        vehicle_id = generate_id()

        item = {
            **vehicle_data,
            "id": vehicle_id,
            "vehicle_id": str(vehicle_id)
        }

        vehicles_table.put_item(Item=item)
        item.pop("vehicle_id", None)

        return {
            "message": "Vehicle registered successfully.",
            "vehicle": item
        }

    except HTTPException:
        raise
    except (BotoCoreError, ClientError) as error:
        handle_database_error(error)


@app.delete("/api/vehicles/{vehicle_id}")
def delete_vehicle(vehicle_id: int):
    try:
        key = {"vehicle_id": str(vehicle_id)}
        response = vehicles_table.get_item(Key=key)

        if "Item" not in response:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found."
            )

        vehicles_table.delete_item(Key=key)

        return {"message": "Vehicle removed successfully."}

    except HTTPException:
        raise
    except (BotoCoreError, ClientError) as error:
        handle_database_error(error)


# --------------------------------------------------
# BOOKING API
# --------------------------------------------------

@app.get("/api/bookings")
def get_bookings():
    try:
        response = bookings_table.scan()
        items = response.get("Items", [])

        while "LastEvaluatedKey" in response:
            response = bookings_table.scan(
                ExclusiveStartKey=response["LastEvaluatedKey"]
            )
            items.extend(response.get("Items", []))

        for item in items:
            item.pop("booking_id", None)

        items.sort(
            key=lambda item: int(item.get("id", 0)),
            reverse=True
        )

        return {"bookings": items}

    except (BotoCoreError, ClientError) as error:
        handle_database_error(error)


@app.post("/api/bookings", status_code=201)
def add_booking(booking: BookingCreate):
    booking_data = booking.model_dump()
    booking_data["vehicle"] = booking_data["vehicle"].strip().upper()

    try:
        booking_id = generate_id()

        item = {
            **booking_data,
            "id": booking_id,
            "booking_id": str(booking_id)
        }

        bookings_table.put_item(Item=item)
        item.pop("booking_id", None)

        return {
            "message": "Service request created successfully.",
            "booking": item
        }

    except (BotoCoreError, ClientError) as error:
        handle_database_error(error)


@app.delete("/api/bookings/{booking_id}")
def delete_booking(booking_id: int):
    try:
        key = {"booking_id": str(booking_id)}
        response = bookings_table.get_item(Key=key)

        if "Item" not in response:
            raise HTTPException(
                status_code=404,
                detail="Booking not found."
            )

        bookings_table.delete_item(Key=key)

        return {"message": "Service request deleted successfully."}

    except HTTPException:
        raise
    except (BotoCoreError, ClientError) as error:
        handle_database_error(error)


# --------------------------------------------------
# AI CHAT API
# --------------------------------------------------

@app.post("/api/chat")
def chat(request: ChatRequest):
    message = request.message.strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="Please enter a message."
        )

    try:
        content = types.Content(
            role="user",
            parts=[types.Part(text=message)]
        )

        response_text = ""

        with agent_lock:
            for event in runner.run(
                user_id=USER_ID,
                session_id=SESSION_ID,
                new_message=content
            ):
                if event.error_code or event.error_message:
                    error_text = (
                        f"{event.error_code or ''} "
                        f"{event.error_message or ''}"
                    )

                    logger.warning(
                        "Gemini unavailable: %s",
                        error_text
                    )

                    raise RuntimeError(error_text)

                if event.is_final_response():
                    if event.content and event.content.parts:
                        response_text = "".join(
                            part.text or ""
                            for part in event.content.parts
                        )

                    break

        if response_text.strip():
            return {
                "response": response_text,
                "mode": "gemini"
            }

        raise RuntimeError("Gemini returned an empty response.")

    except Exception as error:
        logger.warning(
            "Switching to local assistant: %s",
            error
        )

        fallback_response = local_fallback(message)

        return {
            "response": fallback_response,
            "mode": "local"
        }


# --------------------------------------------------
# FRONTEND STATIC FILES
# --------------------------------------------------

app.mount(
    "/",
    StaticFiles(
        directory=PROJECT_ROOT / "frontend",
        html=True
    ),
    name="frontend"
)

