import logging
import threading
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from backend.agents.agent import root_agent


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("autocare")

APP_NAME = "autocare_ai"
USER_ID = "web_user"
SESSION_ID = "web_session"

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


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


def classify_error(error_text):
    error_text = error_text.upper()

    if any(value in error_text for value in [
        "RESOURCE_EXHAUSTED",
        "QUOTA_EXCEEDED",
        "429"
    ]):
        return 429, (
            "AutoCare AI has reached its Gemini API usage limit. "
            "Please wait for your quota to reset before trying again."
        )

    if any(value in error_text for value in [
        "DEADLINE_EXCEEDED",
        "TIMEOUT",
        "504"
    ]):
        return 504, (
            "Gemini is taking too long to respond. "
            "Please try again later."
        )

    return 503, (
        "The AutoCare AI service is temporarily unavailable. "
        "Please try again later."
    )


@app.on_event("startup")
async def startup_event():
    await session_service.create_session(
        app_name=APP_NAME,
        user_id=USER_ID,
        session_id=SESSION_ID
    )

    logger.info("AutoCare ADK session initialized")


@app.get("/")
def home():
    return {
        "message": "Welcome to AutoCare AI",
        "status": "Running"
    }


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
            "Dashboard Warning Light Explanation"
        ]
    }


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

                # Check for errors reported through ADK events.
                if event.error_code or event.error_message:
                    error_text = (
                        f"{event.error_code or ''} "
                        f"{event.error_message or ''}"
                    )

                    logger.error(
                        "ADK event error: %s",
                        error_text
                    )

                    status_code, detail = classify_error(error_text)

                    raise HTTPException(
                        status_code=status_code,
                        detail=detail
                    )

                # Capture the final agent response.
                if event.is_final_response():
                    if event.content and event.content.parts:
                        response_text = "".join(
                            part.text or ""
                            for part in event.content.parts
                        )

                    break

        if not response_text.strip():
            logger.error("ADK returned no final response")

            raise HTTPException(
                status_code=502,
                detail=(
                    "The AI agent did not return a response. "
                    "Please try again later."
                )
            )

        logger.info("Agent response generated successfully")

        return {
            "response": response_text
        }

    except HTTPException:
        raise

    except Exception as error:
        logger.exception("AutoCare agent request failed")

        status_code, detail = classify_error(str(error))

        raise HTTPException(
            status_code=status_code,
            detail=detail
        )
